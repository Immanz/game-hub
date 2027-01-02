import { setTimeout as pause } from 'node:timers/promises';
import { Room, type Client, type Delayed } from 'colyseus';
import {
  MAX_PLAYERS,
  SHOW_SECONDS,
  TURN_SECONDS,
  cleanAvatar,
  cleanName,
  type JoinOptions,
  type MatchStart,
} from '@game-hub/shared';
import { BOTS, type BotId } from '@game-hub/shared/scrapfall';
import { findPlayerId, persistMatchResult } from '../supabase.ts';
import { Match } from './match.ts';
import { Player, ScrapfallState } from './state.ts';

/** At zero a phone locks in by itself. Slow internet gets this much longer to deliver that. */
const GRACE_SECONDS = 5;
const SAVE_TRIES = 4;

export class ScrapfallRoom extends Room<{ state: ScrapfallState }> {
  maxClients = MAX_PLAYERS;
  maxMessagesPerSecond = 20;
  state = new ScrapfallState();
  autoDispose = false;
  /**
   * How long an empty room stays open. Switching apps to send the invite link can drop a phone's
   * connection, and the link must still work afterwards.
   */
  keepEmptyMs = 10 * 60 * 1000;
  /** How long a player who lost their internet can come back to the same seat. */
  holdSeatMs = 60 * 1000;
  /** How long one second of a turn takes. Tests make it shorter. */
  secondMs = 1000;
  /** The pause before trying to save a result again. */
  saveAgainMs = 5000;
  /**
   * The secret each player shows to get their seat back. Colyseus makes a new one after every
   * reconnect, but on bad internet the phone may never hear the new one, so we keep the first.
   * Never put these in the room state.
   */
  private tokens = new Map<string, string>();
  /** Supabase ids, checked with Supabase itself. Also never in the room state. */
  private playerIds = new Map<string, string>();
  private checkingLogin = new Set<string>();
  /** The match being played, or the last one, for a phone that missed the end. */
  private match: Match | null = null;
  private turnTimer: Delayed | null = null;
  private turnEndsAt = 0;
  private closing: Delayed | null = null;
  private shuttingDown = false;

  messages = {
    ready: (client: Client, message: unknown) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || this.state.phase !== 'lobby') return;
      player.ready = (message as { ready?: unknown } | null)?.ready === true;
      this.startWhenReady();
    },
    pickBot: (client: Client, message: unknown) => {
      const player = this.state.players.get(client.sessionId);
      const bot = (message as { bot?: unknown } | null)?.bot;
      if (player && !player.ready && this.state.phase === 'lobby' && isBot(bot)) player.bot = bot;
    },
    lockIn: (client: Client, message: unknown) => {
      const { match } = this;
      const seat = match?.players.indexOf(client.sessionId) ?? -1;
      if (!match || seat < 0) return;
      const { round, choice } = (message ?? {}) as { round?: unknown; choice?: unknown };
      // The phone did not hear the answer, so it asked again.
      if (match.last && round === match.last.round) client.send('turnResult', match.last);
      else if (match.choose(seat, round, choice) && match.everyoneChose) this.playTurn(match);
    },
    login: (client: Client, message: unknown) =>
      this.checkLogin(client.sessionId, (message as { token?: unknown } | null)?.token),
    // Anything else, for example from a newer app. Without this, Colyseus closes the connection.
    _: () => {},
  };

  onCreate() {
    this.closeWhenUnused();
  }

  // Never trust what a phone sends: check every value.
  onJoin(client: Client, options?: Partial<JoinOptions>) {
    this.closing?.clear();
    const player = new Player();
    player.name = cleanName(options?.name);
    player.avatar = cleanAvatar(options?.avatar);
    player.bot = isBot(options?.bot) ? options.bot : 'scythe';
    this.state.players.set(client.sessionId, player);
    this.tokens.set(client.sessionId, client.reconnectionToken);
  }

  /** The server stops, for example for an update. That throws everyone out, but nobody lost. */
  onBeforeShutdown() {
    this.shuttingDown = true;
    super.onBeforeShutdown();
  }

  /** The connection broke. Nobody pressed Back, so keep the seat for a while. */
  onDrop(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    player.connected = false;
    // The phone says "ready" again when it is back. Until then it may have changed its mind.
    player.ready = false;
    if (client.userData?.cameBack) {
      // Dropped again halfway through coming back. Colyseus would refuse to hold the seat of a
      // client that never finished joining, but this player did join earlier.
      (client as unknown as { _enqueuedMessages?: unknown })._enqueuedMessages = undefined;
    }
    // When the time is up, or the player never finished joining, Colyseus calls onLeave.
    this.allowReconnection(client, this.holdSeatMs / 1000).catch(() => {});
  }

  /** Colyseus keeps what we send here until the phone can receive it, right after the room state. */
  onReconnect(client: Client) {
    client.reconnectionToken = this.tokens.get(client.sessionId)!;
    client.userData = { cameBack: true };
    this.state.players.get(client.sessionId)!.connected = true;

    const { match } = this;
    const seat = match?.players.indexOf(client.sessionId) ?? -1;
    if (!match || seat < 0) return;
    if (!match.over) return this.sendStart(client, match, seat);
    // The match ended, maybe while this phone was away.
    if (match.last) client.send('turnResult', match.last);
    client.send('matchOver', match.over);
  }

  /** The seat is free again: the player pressed Back, or did not return in time. */
  onLeave(client: Client) {
    const { match } = this;
    this.state.players.delete(client.sessionId);
    // Being ready was for playing against the one who left.
    for (const player of this.state.players.values()) player.ready = false;
    if (match && !match.over && match.players.includes(client.sessionId)) {
      const stayed = match.players.flatMap((id, seat) => (this.state.players.has(id) ? [seat] : []));
      match.end(stayed, true);
      this.finish(match);
    }
    this.tokens.delete(client.sessionId);
    this.playerIds.delete(client.sessionId);
    if (this.state.players.size === 0) this.closeWhenUnused();
  }

  onDispose() {
    this.turnTimer?.clear();
  }

  private startWhenReady() {
    const seats = [...this.state.players];
    if (seats.length < MAX_PLAYERS || !seats.every(([, p]) => p.ready && p.connected)) return;
    const match = new Match(
      seats.map(([id]) => id),
      seats.map(([, p]) => p.bot as BotId),
    );
    this.match = match;
    this.state.phase = 'playing';
    void this.lock();
    this.waitForMoves(match, 0);
    for (const client of this.clients) this.sendStart(client, match, match.players.indexOf(client.sessionId));
  }

  private sendStart(client: Client, match: Match, seat: number) {
    const left = (this.turnEndsAt - Date.now()) / this.secondMs - GRACE_SECONDS;
    client.send('matchStart', {
      matchId: match.id,
      seat,
      players: match.players,
      state: match.state,
      last: match.last,
      secondsLeft: Math.max(1, Math.min(TURN_SECONDS, Math.floor(left))),
    } satisfies MatchStart);
  }

  /** Give everyone time to watch the turn that was just played, and then to choose. */
  private waitForMoves(match: Match, watchSeconds: number) {
    const ms = (watchSeconds + SHOW_SECONDS + TURN_SECONDS + GRACE_SECONDS) * this.secondMs;
    this.turnEndsAt = Date.now() + ms;
    this.turnTimer?.clear();
    this.turnTimer = this.clock.setTimeout(() => this.playTurn(match), ms);
  }

  private playTurn(match: Match) {
    const seconds = match.play();
    this.broadcast('turnResult', match.last);
    if (match.over) this.finish(match);
    else this.waitForMoves(match, seconds);
  }

  /** Tell everyone who won, and make the room a lobby again. Pressing ready again is a rematch. */
  private finish(match: Match) {
    this.turnTimer?.clear();
    this.broadcast('matchOver', match.over);
    this.state.phase = 'lobby';
    for (const player of this.state.players.values()) player.ready = false;
    void this.unlock();
    // With nobody here, there is no fair winner to remember.
    const somebodyHere = [...this.state.players.values()].some((player) => player.connected);
    if (somebodyHere && !this.shuttingDown) void this.save(match);
  }

  /** Runs beside the room, which never waits for it. Only matches between two logged-in players are saved. */
  private async save({ id, over, players }: Match) {
    const ids = players.flatMap((player) => this.playerIds.get(player) ?? []);
    if (!over?.winners.length || new Set(ids).size < players.length) return;
    const result = { matchId: id, winnerIds: over.winners.map((seat) => ids[seat]!), rounds: over.rounds };
    for (let tries = 1; !(await persistMatchResult('scrapfall', result, ids)); tries++) {
      if (tries === SAVE_TRIES) return;
      await pause(this.saveAgainMs);
    }
  }

  /** One check at a time for each player. Once an id is known it stays for as long as they have the seat. */
  private async checkLogin(seat: string, token: unknown) {
    if (!this.state.players.has(seat) || this.playerIds.has(seat) || this.checkingLogin.has(seat)) return;
    this.checkingLogin.add(seat);
    const id = await findPlayerId(token);
    this.checkingLogin.delete(seat);
    if (id && this.state.players.has(seat)) this.playerIds.set(seat, id);
  }

  private closeWhenUnused() {
    this.closing?.clear();
    this.closing = this.clock.setTimeout(() => void this.disconnect(), this.keepEmptyMs);
  }
}

function isBot(id: unknown): id is BotId {
  return typeof id === 'string' && Object.hasOwn(BOTS, id);
}
