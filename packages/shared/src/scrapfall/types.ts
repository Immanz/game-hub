// The shapes of everything in a Scrapfall battle.

export type WeaponKey =
  | 'jump'
  | 'missile'
  | 'pounce'
  | 'fan'
  | 'dome'
  | 'mortar'
  | 'orb'
  | 'repulse'
  | 'cluster'
  | 'fireball'
  | 'blink'
  | 'ghosts'
  | 'rail'
  | 'burst';
export type BotId = 'scythe' | 'bastion' | 'volt' | 'cinder' | 'wraith' | 'longshot';
export type CrateKind = 'repair' | 'recharge' | 'power' | 'armor';
export type Level = 'rookie' | 'pro' | 'champion';
export type Point = [x: number, y: number];
/** x and y are the top left corner. */
export type Rect = { x: number; y: number; w: number; h: number };
export type ArenaId = 'foundry' | 'bridge' | 'basin';
export type Arena = {
  name: string;
  /** Floors, platforms and pillars that never break. The side walls are in WALLS. */
  solids: Rect[];
  /** Pieces that break. State.blocks holds the damage of each one, in the same order. */
  blocks: Rect[];
  /** Where the two bots start. */
  spawns: [Point, Point];
};

export type Weapon = {
  name: string;
  /** How it behaves. */
  kind: 'jump' | 'shot' | 'dome' | 'repulse' | 'ghosts' | 'rail' | 'burst';
  text: string;
  /** 1 if the player has to aim it. */
  aim?: 1;
  /** Blast size, damage and push. */
  R?: number;
  dmg?: number;
  knock?: number;
  /** How many shots, and how far apart they spread. */
  count?: number;
  spread?: number;
  bounce?: 1;
  /** Seconds until it explodes by itself. */
  fuse?: number;
  hops?: number;
  split?: number;
  /** Damage of the lightning that jumps to nearby bots. */
  chain?: number;
  blink?: 1;
  pounce?: 1;
};

export type BotInfo = {
  name: string;
  hp: number;
  mass: number;
  /** Aim guide length, 0 to 1. */
  acc: number;
  /** The two special weapons. */
  sp: [WeaponKey, WeaponKey];
  role: string;
};

/** What a player picks for a turn: a weapon, an angle and a power from 0 to 1. */
export type Choice = { w: WeaponKey; a?: number; p?: number };

export type Bot = {
  id: BotId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  /** Turns until each of its four moves is ready. */
  cd: number[];
  /** Turns left of extra damage and of half damage. */
  power: number;
  armor: number;
  alive: boolean;
  /** The round it was knocked out in. */
  out: number;
  face: number;
  /** How far it has tipped over, in radians clockwise, and how fast. Only for show. */
  rot: number;
  spin: number;
  ground?: boolean;
  dome?: boolean;
  dying?: boolean;
  leap?: number;
  leapM?: number;
};

export type Crate = {
  k: CrateKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rest: number;
  ground?: boolean;
};

/** Everything needed to save a battle or send it to another phone. */
export type State = {
  seed: number;
  rng: number;
  arena: ArenaId;
  round: number;
  /** Height of the molten slag. */
  slag: number;
  /** Damage of each of the arena's blocks: 0 whole, 1 cracked, 2 gone. */
  blocks: number[];
  bots: Bot[];
  crates: Crate[];
  /** Where the next air strike lands, if one is coming. */
  strike: number[] | null;
  winners: number[] | null;
};

/** The saved state plus everything that is solid right now: walls, solids and blocks that still stand. */
export type World = { s: State; rects: Rect[] };
/** Which way a surface faces, and how deep something is inside it. */
export type Surface = { x: number; y: number; depth: number };

export type Shot = {
  w: WeaponKey | 'strike';
  /** Who fired it, or -1 for an air strike. */
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  mult: number;
  g?: number;
  home?: number;
  bounce?: number;
  fuse?: number;
  hops?: number;
  split?: number;
  blink?: number;
  dead?: number;
};

export type Preview = {
  pts: Point[];
  x: number;
  y: number;
  end: 'hit' | 'hop' | 'out' | 'lost' | 'land' | 'beam' | null;
  /** Where the bot itself comes to rest after a jump or pounce. Null for other moves, or if it is lost. */
  rest: Point | null;
};

/** Things that happen during a turn. The drawing and sound react to these. */
export type GameEvent =
  | { type: 'act'; i: number; w: WeaponKey }
  | { type: 'blast'; x: number; y: number; r: number; w: Shot['w'] | '' }
  | { type: 'crack' | 'break'; block: number; x: number; y: number }
  | { type: 'hurt'; i: number; n: number; by: number }
  | { type: 'blocked'; i: number }
  | { type: 'boom' | 'sink' | 'lost'; i: number; x: number; y: number }
  | { type: 'bounce' | 'split' | 'pop'; x: number; y: number }
  | { type: 'splash'; x: number }
  | { type: 'zap' | 'beam' | 'blink'; x: number; y: number; x2: number; y2: number }
  | { type: 'pulse' | 'slash'; x: number; y: number; r: number }
  | { type: 'crate'; i: number; k: CrateKind; x: number; y: number };

export type Turn = {
  step(): void;
  shots: Shot[];
  events: GameEvent[];
  readonly done: boolean;
  /** Seconds since the turn began. */
  readonly t: number;
};
