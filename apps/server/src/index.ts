import { createServer } from "node:http";
import { Server, Room, type Client } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  GAME_CONSTANTS,
  type GameState,
  type MatchResult,
  type TurnAction,
  type TurnActionType,
  type TurnResolutionEvent,
} from "@game-hub/shared";
import { persistMatchResult, updateMatchCatchphrase } from "./supabase.js";

const VALID_ACTION_TYPES = new Set<TurnActionType>(["shoot", "move", "special", "skip"]);

function parseTurnAction(
  playerId: string,
  turn: number,
  payload: unknown
): TurnAction | null {
  if (!payload || typeof payload !== "object") return null;
  const raw = payload as Record<string, unknown>;

  if (typeof raw.type !== "string" || !VALID_ACTION_TYPES.has(raw.type as TurnActionType)) {
    return null;
  }
  const type = raw.type as TurnActionType;

  if (type === "skip") {
    return { playerId, turn, type, aimAngleDeg: 0, power: 0 };
  }

  const aimAngleDeg = raw.aimAngleDeg ?? 0;
  const power = raw.power ?? 0;
  if (
    typeof aimAngleDeg !== "number" ||
    !Number.isFinite(aimAngleDeg) ||
    typeof power !== "number" ||
    !Number.isFinite(power)
  ) {
    return null;
  }

  return {
    playerId,
    turn,
    type,
    aimAngleDeg,
    power: Math.max(0, Math.min(100, power)),
  };
}

class BrawlRoom extends Room {
  private matchState!: GameState;
  private submittedActions = new Map<string, TurnAction>();
  private damageDealt = new Map<string, number>();
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private turnDurationSec: number = GAME_CONSTANTS.DEFAULT_TURN_DURATION_SEC;
  private settingsFrozen = false;
  private lastResult: MatchResult | null = null;
  private resultPersisted = false;
  private persistPromise: Promise<void> | null = null;

  onCreate(options: { roomId?: string; turnDurationSec?: number }) {
    this.matchState = {
      roomId: options.roomId ?? this.roomId,
      turn: 1,
      phase: "planning",
      players: {},
    };

    const requestedDuration = options.turnDurationSec;
    this.turnDurationSec =
      typeof requestedDuration === "number" &&
      Number.isFinite(requestedDuration) &&
      requestedDuration >= 3 &&
      requestedDuration <= 120
        ? requestedDuration
        : GAME_CONSTANTS.DEFAULT_TURN_DURATION_SEC;

    this.onMessage("turn_action", (client: Client, payload: unknown) => {
      if (this.matchState.phase !== "planning") return;
      const player = this.matchState.players[client.sessionId];
      if (!player || player.eliminated) return;

      if (this.submittedActions.has(client.sessionId)) {
        client.send("action_rejected", { reason: "duplicate_action", turn: this.matchState.turn });
        return;
      }

      const action = parseTurnAction(client.sessionId, this.matchState.turn, payload);
      if (!action) {
        client.send("action_rejected", { reason: "invalid_payload", turn: this.matchState.turn });
        return;
      }

      this.submittedActions.set(client.sessionId, action);
      client.send("action_locked", { turn: this.matchState.turn, type: action.type });

      if (this.allActivePlayersSubmitted()) {
        this.resolveCurrentTurn();
      }
    });

    this.onMessage("set_catchphrase", (client: Client, payload: unknown) => {
      if (this.matchState.phase !== "finished" || !this.lastResult) return;
      if (this.lastResult.winnerId !== client.sessionId) return;
      if (!payload || typeof payload !== "object") return;

      const raw = (payload as Record<string, unknown>).catchphrase;
      if (typeof raw !== "string") return;

      const trimmed = raw.trim().slice(0, 120);
      this.lastResult = { ...this.lastResult, catchphrase: trimmed || undefined };
      this.broadcast("match_finished", this.lastResult);

      if (trimmed) {
        void this.ensurePersisted().then(() =>
          updateMatchCatchphrase(this.matchState.roomId, trimmed)
        );
      }
    });

    this.setMetadata({
      maxHealth: GAME_CONSTANTS.MAX_HEALTH,
      bounds: GAME_CONSTANTS.MAP_BOUNDS,
      phase: this.matchState.phase,
      turnDurationSec: this.turnDurationSec,
    });

    this.startPlanningTimer(this.turnDurationSec);
  }

  onJoin(client: Client) {
    if (!this.settingsFrozen && Object.keys(this.matchState.players).length >= 2) {
      this.settingsFrozen = true;
    }

    const index = Object.keys(this.matchState.players).length;
    this.matchState.players[client.sessionId] = {
      id: client.sessionId,
      x: index === 0 ? 240 : 960,
      y: 350,
      hp: GAME_CONSTANTS.MAX_HEALTH,
      eliminated: false,
    };
    this.damageDealt.set(client.sessionId, 0);
  }

  async onDrop(client: Client) {
    if (this.matchState.phase === "finished") return;

    try {
      await this.allowReconnection(client, 15);
    } catch {
      const player = this.matchState.players[client.sessionId];
      if (!player) return;

      this.submittedActions.delete(client.sessionId);

      if (this.settingsFrozen) {
        player.eliminated = true;
        const remaining = Object.values(this.matchState.players).filter((p) => !p.eliminated);
        if (remaining.length <= 1) {
          this.finishMatch(remaining[0]?.id ?? null);
          return;
        }
      } else {
        delete this.matchState.players[client.sessionId];
      }

      if (this.matchState.phase === "planning" && this.allActivePlayersSubmitted()) {
        this.resolveCurrentTurn();
      }
    }
  }

  onDispose() {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    if (this.lastResult && !this.resultPersisted) {
      void this.ensurePersisted();
    }
  }

  private ensurePersisted(): Promise<void> {
    if (!this.lastResult || this.resultPersisted) {
      return this.persistPromise ?? Promise.resolve();
    }
    if (this.persistPromise) {
      return this.persistPromise;
    }

    const snapshot = this.lastResult;
    this.persistPromise = persistMatchResult(snapshot)
      .then((ok) => {
        if (ok) {
          this.resultPersisted = true;
        }
      })
      .finally(() => {
        this.persistPromise = null;
      });
    return this.persistPromise;
  }

  private finishMatch(winnerId: string | null) {
    if (this.lastResult) return;
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }

    this.matchState.phase = "finished";
    const allIds = Object.keys(this.matchState.players);
    const placements = allIds
      .map((id) => ({
        playerId: id,
        damageDealt: this.damageDealt.get(id) ?? 0,
      }))
      .sort((a, b) => {
        if (winnerId !== null) {
          if (a.playerId === winnerId) return -1;
          if (b.playerId === winnerId) return 1;
        }
        return b.damageDealt - a.damageDealt;
      })
      .map((entry, idx) => ({
        playerId: entry.playerId,
        rank: winnerId === null ? 1 : entry.playerId === winnerId ? 1 : idx + 1,
        damageDealt: entry.damageDealt,
      }));

    const result: MatchResult = {
      roomId: this.matchState.roomId,
      winnerId,
      placements,
    };

    this.lastResult = result;
    this.setMetadata({
      ...(this.metadata ?? {}),
      phase: this.matchState.phase,
    });
    this.broadcast("match_finished", result);
    void this.ensurePersisted();
  }

  private allActivePlayersSubmitted(): boolean {
    const activeIds = Object.values(this.matchState.players)
      .filter((p) => !p.eliminated)
      .map((p) => p.id);
    if (activeIds.length === 0) return false;
    return activeIds.every((id) => this.submittedActions.has(id));
  }

  private startPlanningTimer(durationSec: number) {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => {
      if (this.matchState.phase !== "planning") return;
      for (const player of Object.values(this.matchState.players)) {
        if (!player.eliminated && !this.submittedActions.has(player.id)) {
          this.submittedActions.set(player.id, {
            playerId: player.id,
            turn: this.matchState.turn,
            type: "skip",
            aimAngleDeg: 0,
            power: 0,
          });
        }
      }
      this.resolveCurrentTurn();
    }, durationSec * 1000);
  }

  private isOutOfBounds(x: number, y: number): boolean {
    const { minX, maxX, minY, maxY } = GAME_CONSTANTS.MAP_BOUNDS;
    return x < minX || x > maxX || y < minY || y > maxY;
  }

  private resolveCurrentTurn() {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }

    this.matchState.phase = "resolving";
    const actions = Array.from(this.submittedActions.values());
    this.submittedActions.clear();

    const projectilePath: Array<{ x: number; y: number }> = [];
    const hits: TurnResolutionEvent["hits"] = [];
    const eliminations: string[] = [];

    // 1. Movement phase
    for (const action of actions) {
      const actor = this.matchState.players[action.playerId];
      if (!actor || actor.eliminated || action.type !== "move") continue;

      const rad = (action.aimAngleDeg * Math.PI) / 180;
      const dist = (action.power / 100) * 140;
      actor.x += Math.cos(rad) * dist;
      actor.y += Math.sin(rad) * dist;

      if (this.isOutOfBounds(actor.x, actor.y)) {
        actor.eliminated = true;
        eliminations.push(actor.id);
      }
    }

    // 2. Attack / Special projectile resolution
    for (const action of actions) {
      const actor = this.matchState.players[action.playerId];
      if (!actor || actor.eliminated) continue;
      if (action.type !== "shoot" && action.type !== "special") continue;

      const isSpecial = action.type === "special";
      const rad = (action.aimAngleDeg * Math.PI) / 180;
      const speed = (action.power / 100) * (isSpecial ? 22 : 18);
      const baseDamage = isSpecial ? 32 : 22;
      const knockbackMag = isSpecial ? 85 : 55;

      let px = actor.x;
      let py = actor.y;
      let vx = Math.cos(rad) * speed;
      let vy = Math.sin(rad) * speed - (isSpecial ? 2 : 4);
      const gravity = 0.35;

      for (let step = 0; step < 60; step++) {
        px += vx;
        py += vy;
        vy += gravity;
        projectilePath.push({ x: Math.round(px), y: Math.round(py) });

        if (this.isOutOfBounds(px, py)) break;

        let hitTarget = false;
        for (const target of Object.values(this.matchState.players)) {
          if (target.id === actor.id || target.eliminated) continue;
          const dx = target.x - px;
          const dy = target.y - py;
          if (dx * dx + dy * dy <= 36 * 36) {
            const kbX = Math.cos(rad) * knockbackMag;
            const kbY = Math.sin(rad) * knockbackMag;

            target.hp = Math.max(0, target.hp - baseDamage);
            target.x += kbX;
            target.y += kbY;

            this.damageDealt.set(
              actor.id,
              (this.damageDealt.get(actor.id) ?? 0) + baseDamage
            );

            hits.push({
              targetId: target.id,
              damage: baseDamage,
              knockbackX: Math.round(kbX),
              knockbackY: Math.round(kbY),
            });

            if (target.hp <= 0 || this.isOutOfBounds(target.x, target.y)) {
              target.eliminated = true;
              if (!eliminations.includes(target.id)) {
                eliminations.push(target.id);
              }
            }

            hitTarget = true;
            break;
          }
        }
        if (hitTarget) break;
      }
    }

    const event: TurnResolutionEvent = {
      turn: this.matchState.turn,
      projectilePath,
      hits,
      eliminations,
    };

    // 3. Playback broadcast
    this.matchState.phase = "playback";
    this.broadcast("turn_resolved", { actions, event, state: this.matchState });

    // 4. Check win / finish condition
    const remaining = Object.values(this.matchState.players).filter((p) => !p.eliminated);
    if (remaining.length <= 1) {
      this.finishMatch(remaining[0]?.id ?? null);
      return;
    }

    // 5. Advance to next planning turn
    this.matchState.turn += 1;
    this.matchState.phase = "planning";
    this.setMetadata({
      ...(this.metadata ?? {}),
      phase: this.matchState.phase,
    });
    this.startPlanningTimer(this.turnDurationSec);
  }
}

const port = Number(process.env.PORT ?? 2567);
const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "brawl-hub-server" }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer.define("brawl_room", BrawlRoom);

httpServer.listen(port, () => {
  console.log(`[brawl-hub server] Listening on ws://localhost:${port}`);
});
