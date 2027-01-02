import { createServer } from "node:http";
import { Server, Room, type Client } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  GAME_CONSTANTS,
  type GameState,
  type TurnAction,
  type TurnResolutionEvent,
} from "@game-hub/shared";

class BrawlRoom extends Room {
  private matchState!: GameState;
  private submittedActions = new Map<string, TurnAction>();
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private settingsFrozen = false;

  onCreate(options: { roomId?: string; turnDurationSec?: number }) {
    this.matchState = {
      roomId: options.roomId ?? this.roomId,
      turn: 1,
      phase: "planning",
      players: {},
    };

    const turnDurationSec =
      options.turnDurationSec ?? GAME_CONSTANTS.DEFAULT_TURN_DURATION_SEC;

    this.onMessage("turn_action", (client: Client, payload: Partial<TurnAction>) => {
      if (this.matchState.phase !== "planning") return;
      const player = this.matchState.players[client.sessionId];
      if (!player || player.eliminated) return;

      // Duplicate-action guard for the current turn
      if (this.submittedActions.has(client.sessionId)) {
        client.send("action_rejected", { reason: "duplicate_action", turn: this.matchState.turn });
        return;
      }

      const action: TurnAction = {
        playerId: client.sessionId,
        turn: this.matchState.turn,
        type: payload.type ?? "skip",
        aimAngleDeg: typeof payload.aimAngleDeg === "number" ? payload.aimAngleDeg : 0,
        power: typeof payload.power === "number" ? Math.max(0, Math.min(100, payload.power)) : 0,
      };

      this.submittedActions.set(client.sessionId, action);
      client.send("action_locked", { turn: this.matchState.turn, type: action.type });

      if (this.allActivePlayersSubmitted()) {
        this.resolveCurrentTurn();
      }
    });

    this.setMetadata({
      maxHealth: GAME_CONSTANTS.MAX_HEALTH,
      bounds: GAME_CONSTANTS.MAP_BOUNDS,
      phase: this.matchState.phase,
      turnDurationSec,
    });

    this.startPlanningTimer(turnDurationSec);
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
  }

  async onDrop(client: Client) {
    try {
      await this.allowReconnection(client, 15);
    } catch {
      delete this.matchState.players[client.sessionId];
      this.submittedActions.delete(client.sessionId);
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

  private resolveCurrentTurn() {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }

    this.matchState.phase = "resolving";
    const actions = Array.from(this.submittedActions.values());
    this.submittedActions.clear();

    const event: TurnResolutionEvent = {
      turn: this.matchState.turn,
      projectilePath: [],
      hits: [],
      eliminations: [],
    };

    this.matchState.phase = "playback";
    this.broadcast("turn_resolved", { actions, event, state: this.matchState });

    this.matchState.turn += 1;
    this.matchState.phase = "planning";
    this.setMetadata({
      ...(this.metadata ?? {}),
      phase: this.matchState.phase,
    });
    this.startPlanningTimer(GAME_CONSTANTS.DEFAULT_TURN_DURATION_SEC);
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
