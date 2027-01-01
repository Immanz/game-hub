export interface PlayerSummary {
  id: string;
  nickname: string;
  avatar?: string;
  ready?: boolean;
}

export interface MatchSettings {
  mapId: string;
  maxPlayers: number;
  turnDurationSec: number;
}

export interface MatchResult {
  roomId: string;
  winnerId: string | null;
  catchphrase?: string;
  placements: Array<{ playerId: string; rank: number; damageDealt: number }>;
}

export interface HubGameProps {
  roomId: string;
  players: PlayerSummary[];
  settings: MatchSettings;
  onGameEnd: (results: MatchResult) => void;
}

export type TurnActionType = 'shoot' | 'move' | 'special' | 'skip';

export interface TurnAction {
  playerId: string;
  turn: number;
  type: TurnActionType;
  aimAngleDeg: number;
  power: number;
}

export interface PlayerState {
  id: string;
  x: number;
  y: number;
  hp: number;
  eliminated: boolean;
}

export interface GameState {
  roomId: string;
  turn: number;
  phase: 'planning' | 'resolving' | 'playback' | 'finished';
  players: Record<string, PlayerState>;
}

export interface TurnResolutionEvent {
  turn: number;
  projectilePath: Array<{ x: number; y: number }>;
  hits: Array<{ targetId: string; damage: number; knockbackX: number; knockbackY: number }>;
  eliminations: string[];
}

export const GAME_CONSTANTS = {
  MAP_BOUNDS: { minX: 0, maxX: 1200, minY: 0, maxY: 700 },
  MAX_HEALTH: 100,
  DEFAULT_TURN_DURATION_SEC: 20,
} as const;
