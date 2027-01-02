// What the phones and the match server say to each other in a Scrapfall room.
import type { Avatar } from './profile.ts';
import type { BotId, Choice, State } from './scrapfall/types.ts';

/** Sent when joining a room. */
export type JoinOptions = { name: string; avatar: Avatar; bot: BotId };

/** One seat in the lobby. Everyone in the room can see this. */
export type LobbyPlayer = {
  name: string;
  avatar: Avatar;
  bot: BotId;
  ready: boolean;
  /** False while the server holds the seat of someone whose internet dropped. */
  connected: boolean;
};

/** Phone to server. Each one is safe to send twice: it says what you want, not "switch it". */
export type ClientMessages = {
  /** Starts the match once everyone is ready. After a match, this is also how you ask for a rematch. */
  ready: { ready: boolean };
  /** Change bot in the lobby. Only works while you are not ready. */
  pickBot: { bot: BotId };
  /** The chosen move. The server keeps it secret until everyone has chosen. */
  lockIn: { round: number; choice: Choice };
  /** Proof of the Supabase guest login, so that wins are saved for the right player. Playing works without. */
  login: { token: string };
};

/** What the server adds to each turn: about 1 s to show the moves, and 1.5 s for the last explosions. */
export const SHOW_SECONDS = 2.5;

/** Everyone's moves, and the battle after them. Phones play the moves, then copy this state exactly. */
export type TurnResult = { round: number; choices: (Choice | null)[]; state: State };

export type MatchStart = {
  /** New for every match, and a UUID, so it is also the id in the database. */
  matchId: string;
  /** Which bot in state.bots is yours. Every phone gets its own number. */
  seat: number;
  /** The players' room ids (sessionId), in the same order as state.bots. */
  players: string[];
  /** The battle now. When you come back during a match, this is not the first round. */
  state: State;
  /** The turn before this one, in case the phone missed it. */
  last: TurnResult | null;
  /** Seconds left to choose a move. */
  secondsLeft: number;
};

export type MatchOver = {
  matchId: string;
  winners: number[];
  rounds: number;
  /** True when it ended because somebody left. Then there is no last turn to watch. */
  left: boolean;
};

/** Server to phones. */
export type ServerMessages = {
  /** At the start of a match, and again to a phone that comes back during one. */
  matchStart: MatchStart;
  turnResult: TurnResult;
  /** Sent together with the last turnResult. The room is a lobby again, and nobody is ready. */
  matchOver: MatchOver;
};

export const MAX_PLAYERS = 2;
export const TURN_SECONDS = 30;
/** Used when a player runs out of time: a tiny hop that changes almost nothing. */
export const DEFAULT_CHOICE: Choice = { w: 'jump', a: -Math.PI / 2, p: 0.08 };
