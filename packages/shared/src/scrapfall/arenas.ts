// The three arenas. Every layout is a mirror image around the middle, so neither spawn is better.
// Floors sit just above the liquid (y 560). Walls at both sides are the same everywhere.
import type { Arena, ArenaId, Point, Rect } from './types.ts';

/** Battlefield size, in game units. */
export const W = 1280,
  H = 640;
/** Where the liquid starts. */
export const LIQUID = 560;
/** Thickness and top of the side walls. Above the top the arena is open. */
export const WALL = 24,
  WALL_TOP = 40;
/** The side walls. They are in every arena and can never break. */
export const WALLS: Rect[] = [
  { x: 0, y: WALL_TOP, w: WALL, h: H - WALL_TOP },
  { x: W - WALL, y: WALL_TOP, w: WALL, h: H - WALL_TOP },
];

const box = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
/** Several equal pieces next to each other. */
const row = (x: number, y: number, n: number, w: number, h: number): Rect[] =>
  Array.from({ length: n }, (_, i) => box(x + i * w, y, w, h));
/** Adds the mirror image of the left half. */
const both = (left: Rect[]): Rect[] => [...left, ...left.map((q) => box(W - q.x - q.w, q.y, q.w, q.h))];
const spots = (x: number, y: number): [Point, Point] => [
  [x, y],
  [W - x, y],
];

export const ARENAS: Record<ArenaId, Arena> = {
  // One long floor with a pillar in the middle, a roof over it and weak spots between the anchors.
  foundry: {
    name: 'Foundry',
    solids: [
      ...both([box(24, 500, 126, 26), box(290, 500, 130, 26), box(430, 352, 90, 14)]),
      box(560, 500, 160, 26),
      box(624, 372, 32, 128),
      box(580, 226, 120, 14),
    ],
    blocks: [...both([...row(150, 500, 2, 70, 26), ...row(420, 500, 2, 70, 26), ...row(90, 380, 3, 60, 14)])],
    spawns: spots(345, 478),
  },
  // Two islands with open liquid on both sides, joined by a breakable bridge around one strong post.
  bridge: {
    name: 'Snapped Bridge',
    solids: [...both([box(160, 500, 230, 30), box(240, 246, 120, 14)]), box(622, 390, 36, 130)],
    blocks: [
      ...both([...row(390, 500, 4, 58, 20), ...row(24, 384, 2, 60, 14), ...row(410, 366, 2, 60, 14)]),
      ...row(576, 236, 2, 64, 14),
    ],
    spawns: spots(290, 478),
  },
  // Steps down from both sides into a pit, with a wall hanging over the middle.
  basin: {
    name: 'The Basin',
    solids: [...both([box(24, 330, 206, 20), box(370, 500, 100, 26)]), box(626, 150, 28, 200)],
    blocks: [
      ...both([...row(230, 420, 2, 70, 18), ...row(400, 262, 2, 66, 14)]),
      ...row(470, 500, 5, 68, 22),
    ],
    spawns: spots(185, 308),
  },
};
export const ARENA_IDS = Object.keys(ARENAS) as ArenaId[];
