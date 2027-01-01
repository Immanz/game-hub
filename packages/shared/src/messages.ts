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

/** Phone to server. Sending "ready" or "pickBot" twice is safe: they say what you want, not "switch it". */
export type ClientMessages = {
  ready: { ready: boolean };
  /** Change bot in the lobby. Only works while you are not ready. */
  pickBot: { bot: BotId };
  /** The chosen move. The server keeps it secret until everyone has chosen. */
  lockIn: { round: number; choice: Choice };
};

/** Server to phones. */
export type ServerMessages = {
  matchStart: { state: State };
  /** Everyone's moves, and the battle after them. Phones play the moves, then copy this state exactly. */
  turnResult: { round: number; choices: (Choice | null)[]; state: State };
  matchOver: { winners: number[]; rounds: number };
};

export const MAX_PLAYERS = 2;
export const TURN_SECONDS = 30;
/** Used when a player runs out of time: a tiny hop that changes almost nothing. */
export const DEFAULT_CHOICE: Choice = { w: 'jump', a: -Math.PI / 2, p: 0.08 };
