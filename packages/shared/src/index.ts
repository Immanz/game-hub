export * from './contract.ts';
export * from './messages.ts';
export * from './phrases.ts';
export * from './profile.ts';
// The names used in the team's setup document.
export type {
  State as GameState,
  Bot as PlayerState,
  Choice as TurnAction,
  GameEvent as TurnResolutionEvent,
} from './scrapfall/types.ts';
