// Scrapfall's rules. No drawing, no network and no hidden randomness: the same state and the
// same choices always give the same result, so the match server can run this file as the referee.
import { ARENAS, ARENA_IDS, LIQUID, W, WALL, WALLS, WALL_TOP } from './arenas.ts';
import type {
  ArenaId,
  Bot,
  BotId,
  BotInfo,
  Choice,
  Crate,
  CrateKind,
  GameEvent,
  Level,
  Point,
  Preview,
  Rect,
  Shot,
  State,
  Surface,
  Turn,
  Weapon,
  WeaponKey,
  World,
} from './types.ts';
export type * from './types.ts';
export { ARENAS, ARENA_IDS, H, LIQUID, W, WALL, WALLS, WALL_TOP } from './arenas.ts';

/** Radius of a bot. */
export const R = 22;
/** Length of one step of the simulation, in seconds. */
export const DT = 1 / 120;
/** From this round on, the slag rises. */
export const LATE = 9;
/** Damage at which a block is gone. */
export const BROKEN = 2;
/** Blasts at least this wide break a block at once. Smaller ones crack it first. */
export const BIG = 60;
/** Radius of a shot, for hitting platforms. */
const SHOT_R = 6,
  G = 800,
  SHOT = 920,
  JUMP = 660,
  QUARTER = Math.PI / 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  hyp = Math.hypot;

// kind: how it behaves. aim: needs a direction. R/dmg/knock: blast size, damage, push.
export const WEAPONS: Record<WeaponKey, Weapon> = {
  jump: { name: 'Jump', kind: 'jump', aim: 1, text: 'Leap out of danger or onto a crate.' },
  missile: {
    name: 'Missile',
    kind: 'shot',
    aim: 1,
    R: 50,
    dmg: 24,
    knock: 270,
    text: 'A solid rocket you can fire every turn.',
  },
  pounce: {
    name: 'Pounce',
    kind: 'jump',
    aim: 1,
    pounce: 1,
    R: 58,
    dmg: 46,
    knock: 330,
    text: 'Leap and slash everything where you land.',
  },
  fan: {
    name: 'Blade fan',
    kind: 'shot',
    aim: 1,
    count: 3,
    spread: 0.1,
    R: 36,
    dmg: 21,
    knock: 170,
    text: 'Three blades spread out in an arc.',
  },
  dome: { name: 'Dome shield', kind: 'dome', text: 'Bounces shots away and blocks damage for the turn.' },
  mortar: {
    name: 'Mortar',
    kind: 'shot',
    aim: 1,
    bounce: 1,
    fuse: 2.1,
    R: 78,
    dmg: 36,
    knock: 330,
    text: 'A bouncing bomb with a huge blast.',
  },
  orb: {
    name: 'Chain orb',
    kind: 'shot',
    aim: 1,
    R: 42,
    dmg: 20,
    knock: 190,
    chain: 15,
    text: 'Lightning jumps from the blast to nearby bots.',
  },
  repulse: {
    name: 'Repulse',
    kind: 'repulse',
    R: 230,
    dmg: 14,
    knock: 560,
    text: 'Blasts everyone nearby away from you.',
  },
  cluster: {
    name: 'Cluster shell',
    kind: 'shot',
    aim: 1,
    split: 5,
    R: 36,
    dmg: 15,
    knock: 170,
    text: 'Splits into five at the top of its arc.',
  },
  fireball: {
    name: 'Fireball',
    kind: 'shot',
    aim: 1,
    hops: 3,
    R: 42,
    dmg: 20,
    knock: 190,
    text: 'Bounces and explodes three times.',
  },
  blink: {
    name: 'Blink',
    kind: 'shot',
    aim: 1,
    blink: 1,
    R: 56,
    dmg: 32,
    knock: 280,
    text: 'Teleport to where the orb lands, with a blast.',
  },
  ghosts: {
    name: 'Seekers',
    kind: 'ghosts',
    aim: 1,
    R: 30,
    dmg: 11,
    knock: 150,
    text: 'Three ghosts chase the nearest rival.',
  },
  rail: {
    name: 'Railgun',
    kind: 'rail',
    aim: 1,
    dmg: 32,
    knock: 230,
    text: 'A straight beam through walls and bots.',
  },
  burst: {
    name: 'Burst fire',
    kind: 'burst',
    aim: 1,
    count: 5,
    R: 18,
    dmg: 8,
    knock: 90,
    text: 'Five fast rounds that fly almost straight.',
  },
};
export const BOTS: Record<BotId, BotInfo> = {
  scythe: {
    name: 'Scythe',
    hp: 108,
    mass: 1,
    acc: 0.7,
    sp: ['pounce', 'fan'],
    role: 'Quick close-range hunter',
  },
  bastion: {
    name: 'Bastion',
    hp: 104,
    mass: 1.25,
    acc: 0.5,
    sp: ['dome', 'mortar'],
    role: 'Heavy wall, hard to push',
  },
  volt: {
    name: 'Volt',
    hp: 104,
    mass: 1,
    acc: 0.75,
    sp: ['orb', 'repulse'],
    role: 'Punishes bots that group up',
  },
  cinder: {
    name: 'Cinder',
    hp: 112,
    mass: 1.15,
    acc: 0.55,
    sp: ['cluster', 'fireball'],
    role: 'Covers wide areas in fire',
  },
  wraith: {
    name: 'Wraith',
    hp: 106,
    mass: 1.05,
    acc: 0.8,
    sp: ['blink', 'ghosts'],
    role: 'Slippery, teleports into trouble and out again',
  },
  longshot: {
    name: 'Longshot',
    hp: 98,
    mass: 0.95,
    acc: 1,
    sp: ['rail', 'burst'],
    role: 'Best aim in the arena',
  },
};
export const CRATES: Record<CrateKind, string> = {
  repair: 'Repair: +35 health',
  recharge: 'Recharge: specials ready',
  power: 'Power: +50% damage, 2 turns',
  armor: 'Armor: half damage, 2 turns',
};
/** The four moves of a bot: jump, missile and its two specials. */
export const arsenal = (id: BotId): WeaponKey[] => ['jump', 'missile', ...BOTS[id].sp];

const rand = (s: { rng: number }) => {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/* ---- the arena ---- */
/** Distance from a point to a rectangle. */
const gap = (q: Rect, x: number, y: number) =>
  hyp(Math.max(q.x - x, 0, x - q.x - q.w), Math.max(q.y - y, 0, y - q.y - q.h));
const standing = (s: State): Rect[] => [
  ...WALLS,
  ...ARENAS[s.arena].solids,
  ...ARENAS[s.arena].blocks.filter((_, i) => s.blocks[i]! < BROKEN),
];
/** A world is the saved state plus the list of solid pieces, which can always be rebuilt. */
export const load = (s: State): World => ({ s, rects: standing(s) });
/** Is there something solid at this point? */
export const solid = (w: World, x: number, y: number) =>
  w.rects.some((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
/** Damage a blast does to the blocks it touches. */
const smash = (r: number) => (r >= BIG ? BROKEN : 1);
/** The blocks as they would be after a blast. */
const blasted = (s: State, x: number, y: number, r: number): number[] =>
  s.blocks.map((d, i) =>
    d < BROKEN && gap(ARENAS[s.arena].blocks[i]!, x, y) < r ? Math.min(BROKEN, d + smash(r)) : d,
  );

/** Height of the first floor under a point, or Infinity if there is only liquid. */
const below = (w: { rects: Rect[] }, x: number, y: number) => {
  let top = Infinity;
  for (const q of w.rects) if (x >= q.x && x <= q.x + q.w && q.y >= y && q.y < top) top = q.y;
  return top;
};

/** Start a battle. The same seed always gives the same arena. */
export function create(ids: BotId[], seed: number, arena?: ArenaId): State {
  const s: State = {
    seed,
    rng: seed ^ 0x51ab,
    arena: 'foundry',
    round: 1,
    slag: LIQUID,
    blocks: [],
    bots: [],
    crates: [],
    strike: null,
    winners: null,
  };
  s.arena = arena ?? ARENA_IDS[(rand(s) * ARENA_IDS.length) | 0]!;
  const { blocks, spawns } = ARENAS[s.arena],
    flip = rand(s) < 0.5 ? 1 : 0;
  s.blocks = blocks.map(() => 0);
  ids.forEach((id, i) => {
    // A third and fourth bot stand next to the first two, closer to the wall.
    const [sx, y] = spawns[(i + flip) % 2]!,
      face = sx < W / 2 ? 1 : -1;
    s.bots.push({
      id,
      x: sx + (i > 1 ? -56 * face : 0),
      y,
      vx: 0,
      vy: 0,
      hp: BOTS[id].hp,
      cd: [0, 0, 1, 1],
      power: 0,
      armor: 0,
      alive: true,
      out: 0,
      face,
      rot: 0,
      spin: 0,
    });
  });
  return s;
}

/* ---- movement ---- */
/** A surface this upright counts as level. Steeper than this and a bot rolls off. */
const FLAT = 0.97;
type Body = { x: number; y: number; vx: number; vy: number; ground?: boolean };
/** One bomb of an air strike. */
const STRIKE = { R: 60, dmg: 30, knock: 300 };
/** A weapon's numbers, with nothing left out. */
const hitter = (key: WeaponKey) => ({ R: 0, dmg: 0, knock: 0, ...WEAPONS[key] });
/** The surface a circle is deepest inside of, or null if it touches nothing. */
export function touch(w: { rects: Rect[] }, x: number, y: number, r: number): Surface | null {
  let best: Surface | null = null;
  for (const q of w.rects) {
    const dx = x - clamp(x, q.x, q.x + q.w),
      dy = y - clamp(y, q.y, q.y + q.h);
    if (dx >= r || dx <= -r || dy >= r || dy <= -r) continue;
    if (dx || dy) {
      const l = hyp(dx, dy);
      if (l < r && (!best || r - l > best.depth)) best = { x: dx / l, y: dy / l, depth: r - l };
      continue;
    }
    // The middle is inside: leave by the nearest side.
    const left = x - q.x,
      right = q.x + q.w - x,
      up = y - q.y,
      down = q.y + q.h - y,
      m = Math.min(left, right, up, down);
    if (!best || r + m > best.depth)
      best = {
        x: m === up || m === down ? 0 : m === left ? -1 : 1,
        y: m === up ? -1 : m === down ? 1 : 0,
        depth: r + m,
      };
  }
  return best;
}
/** One step of a bot or crate. Returns the last surface it touched. */
function moveBody(w: { rects: Rect[] }, b: Body, r: number): Surface | null {
  if (!b.vx && !b.vy) {
    const c = touch(w, b.x, b.y + 2, r);
    if (c && c.y < -FLAT) {
      b.ground = true;
      return c;
    }
  } // asleep
  b.vy += G * DT;
  b.ground = false;
  let last: Surface | null = null;
  const n = Math.ceil((hyp(b.vx, b.vy) * DT) / 6) || 1;
  for (let k = 0; k < n; k++) {
    b.x += (b.vx * DT) / n;
    b.y += (b.vy * DT) / n;
    for (let j = 0; j < 4; j++) {
      const c = touch(w, b.x, b.y, r);
      if (!c) break;
      last = c;
      b.x += c.x * (c.depth + 0.001);
      b.y += c.y * (c.depth + 0.001);
      const vn = b.vx * c.x + b.vy * c.y;
      if (vn < 0) {
        const e = vn < -130 ? (Math.abs(c.x) > 0.7 ? 0.5 : 0.22) : 0;
        b.vx -= (1 + e) * vn * c.x;
        b.vy -= (1 + e) * vn * c.y;
      }
      if (c.y < -FLAT) b.ground = true;
    }
  }
  if (b.ground) {
    b.vx *= 0.94;
    if (hyp(b.vx, b.vy) < 22) b.vx = b.vy = 0;
    // Nobody can hide on top of a side wall: it tips them back inside.
    if (b.y < WALL_TOP && (b.x < WALL + 4 || b.x > W - WALL - 4)) b.vx = b.x < W / 2 ? 90 : -90;
  }
  return last;
}
/** Rolling and tipping over. Only for show: nothing here may change where a bot goes. */
function tumble(b: Bot, c: Surface | null) {
  if (c) {
    const along = (c.x * b.vy - c.y * b.vx) / R,
      edge = Math.abs(c.x) < FLAT && Math.abs(c.y) < FLAT;
    if (edge || hyp(b.vx, b.vy) > 60) b.spin += (along - b.spin) * (edge ? 0.5 : 0.12);
  }
  b.spin = clamp(b.spin, -16, 16);
  if (!b.ground || Math.abs(b.vx) > 60) {
    b.rot += b.spin * DT;
    return;
  }
  // Nearly stopped: fall onto the nearest side, rock a little and lie still.
  const side = Math.round(b.rot / QUARTER) * QUARTER,
    d = side - b.rot;
  if (!d && !b.spin) return;
  b.spin += Math.sign(d) * 30 * DT;
  b.rot += b.spin * DT;
  if ((side - b.rot) * d > 0) return;
  if (Math.abs(b.spin) > 7) b.spin *= 0.6;
  else {
    b.rot = side;
    b.spin = Math.abs(b.spin) < 1.3 ? 0 : b.spin * -0.35;
  }
}
/** One step of a shot. Returns what happened to it, if anything. */
function moveShot(w: World, p: Shot): 'hit' | 'hop' | 'out' | null {
  p.age += DT;
  p.vy += G * (p.g ?? 1) * DT;
  if (p.fuse && p.age > p.fuse) return 'hit';
  const n = Math.ceil((hyp(p.vx, p.vy) * DT) / SHOT_R) || 1;
  for (let k = 0; k < n; k++) {
    p.x += (p.vx * DT) / n;
    p.y += (p.vy * DT) / n;
    if (p.x < -60 || p.x > W + 60 || p.y > w.s.slag) return 'out';
    const c = touch(w, p.x, p.y, SHOT_R);
    if (!c) continue;
    p.x += c.x * (c.depth + 0.001);
    p.y += c.y * (c.depth + 0.001);
    if (p.home) continue; // Seekers slide along walls.
    if (!p.bounce && !p.hops) return 'hit';
    const vn = p.vx * c.x + p.vy * c.y;
    if (vn < 0) {
      const e = p.hops ? 0.86 : 0.5;
      p.vx -= (1 + e) * vn * c.x;
      p.vy -= (1 + e) * vn * c.y;
    }
    if (p.hops) {
      if (c.y < -0.5) p.vy = Math.min(p.vy, -230);
      return 'hop';
    }
    p.vx *= 0.8;
    if (hyp(p.vx, p.vy) < 45) return 'hit';
  }
  return null;
}
function shot(w: World, b: Bot, i: number, key: WeaponKey, a: number, p: number, mult = 1): Shot {
  const d = WEAPONS[key],
    v = SHOT * p;
  // Leave from the edge of the bot, but never start inside or behind a platform it is touching.
  let out = R - SHOT_R;
  while (out < 30 && !touch(w, b.x + Math.cos(a) * (out + 2), b.y + Math.sin(a) * (out + 2), SHOT_R))
    out += 2;
  return {
    w: key,
    owner: i,
    x: b.x + Math.cos(a) * out,
    y: b.y + Math.sin(a) * out,
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v,
    age: 0,
    mult,
    bounce: d.bounce,
    fuse: d.fuse,
    hops: d.hops,
    split: d.split,
    blink: d.blink,
  };
}
/** Where a choice would go if nobody else moved. Used for the aiming guide and by the computer. */
export function preview(w: World, i: number, key: WeaponKey, a: number, p: number, maxT = 4): Preview {
  const b = w.s.bots[i]!,
    d = WEAPONS[key],
    pts: Point[] = [];
  let end: Preview['end'] = null;
  if (d.kind === 'jump') {
    const v = (JUMP * p) / Math.sqrt(BOTS[b.id].mass),
      t: Body = { x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
    let rects = w.rects,
      slash: Point | null = null,
      rest: Point | null = null;
    for (let k = 1; k * DT < maxT; k++) {
      const c = moveBody({ rects }, t, R);
      if (k % 6 === 1 && !slash) pts.push([t.x, t.y]);
      if (t.y > w.s.slag - 6 || t.x < -30 || t.x > W + 30) {
        end = 'lost';
        break;
      }
      if (c && d.pounce && !slash && k * DT > 0.2) {
        // The slash can break the floor it lands on.
        slash = [t.x, t.y];
        end = 'land';
        rects = standing({ ...w.s, blocks: blasted(w.s, t.x, t.y + 12, d.R ?? 0) });
      }
      if (c && k > 18 && !t.vx && !t.vy) {
        end = 'land';
        rest = [t.x, t.y];
        break;
      }
    }
    const [x, y] = slash ?? [t.x, t.y];
    return { pts, x, y, end, rest };
  }
  if (d.kind === 'rail') {
    for (let k = 1; k < maxT * 30; k++) pts.push([b.x + Math.cos(a) * k * 24, b.y + Math.sin(a) * k * 24]);
    return { pts, x: b.x, y: b.y, end: 'beam', rest: null };
  }
  const s = shot(w, b, i, key, a, p);
  if (d.kind === 'burst') {
    s.vx = Math.cos(a) * 1100;
    s.vy = Math.sin(a) * 1100;
    s.g = 0.25;
  }
  for (let k = 0; k * DT < maxT; k++) {
    const r = moveShot(w, s);
    if (k % 6 === 0) pts.push([s.x, s.y]);
    if (r === 'hit' || r === 'hop' || r === 'out') {
      end = r;
      break;
    }
    if (!s.bounce && w.s.bots.some((o, j) => j !== i && o.alive && hyp(o.x - s.x, o.y - s.y) < R + 5)) {
      end = 'hit';
      break;
    }
  }
  return { pts, x: s.x, y: s.y, end, rest: null };
}

/* ---- one turn: everyone's choices play at the same time ---- */
/** Play one turn. Call step() until done is true. Choices are in bot order, null for a bot that is out. */
export function turn(w: World, choices: (Choice | null | undefined)[]): Turn {
  const s = w.s,
    shots: Shot[] = [],
    events: GameEvent[] = [],
    later: { t: number; fn: () => void }[] = [];
  let t = 0,
    quiet = 0,
    phase = 'act',
    phaseAt = 0,
    done = false;
  const say = (e: GameEvent) => events.push(e),
    after = (d: number, fn: () => void) => later.push({ t: t + d, fn });
  const mult = (b: Bot) => (b.power ? 1.5 : 1);
  function hurt(i: number, amount: number, by: number) {
    const b = s.bots[i]!;
    if (!b.alive || b.dying || amount <= 0) return;
    if (b.dome) {
      say({ type: 'blocked', i });
      return;
    }
    const n = Math.max(1, Math.round(amount * (b.armor ? 0.5 : 1) * (by === i ? 0.5 : 1)));
    b.hp = Math.max(0, b.hp - n);
    say({ type: 'hurt', i, n, by });
    if (!b.hp) {
      b.dying = true;
      after(0.55, () => {
        if (!b.alive) return;
        gone(i, 'boom');
        blast(b.x, b.y, 74, 8, 240, i, 1);
      });
    }
  }
  function gone(i: number, how: 'boom' | 'sink' | 'lost') {
    const b = s.bots[i]!;
    b.alive = false;
    b.out = s.round;
    b.hp = 0;
    b.vx = b.vy = 0;
    say({ type: how, i, x: b.x, y: b.y });
  }
  function push(b: Bot, dx: number, dy: number, k: number) {
    const l = hyp(dx, dy) || 1,
      m = BOTS[b.id].mass * (b.dome ? 2.5 : 1);
    k *= 0.5;
    b.vx += ((dx / l) * k) / m;
    b.vy += ((dy / l) * k - k * 0.45) / m;
    b.ground = false;
    b.spin += ((dx / l) * k) / m / R + (b.face * k) / 90;
  }
  /** Change the blocks and tell the screen about each one that cracked or broke. */
  function wreck(next: number[]) {
    next.forEach((d, i) => {
      if (d === s.blocks[i]) return;
      const q = ARENAS[s.arena].blocks[i]!;
      say({ type: d < BROKEN ? 'crack' : 'break', block: i, x: q.x + q.w / 2, y: q.y + q.h / 2 });
    });
    s.blocks = next;
    w.rects = standing(s);
  }
  function blast(
    x: number,
    y: number,
    r: number,
    dmg: number,
    knock: number,
    by: number,
    m = 1,
    skip = -1,
    key: Shot['w'] | '' = '',
  ) {
    say({ type: 'blast', x, y, r, w: key });
    wreck(blasted(s, x, y, r));
    s.bots.forEach((b, j) => {
      if (!b.alive || j === skip) return;
      const d = Math.max(0, hyp(b.x - x, b.y - y) - R);
      if (d >= r) return;
      const f = 1 - d / r;
      push(b, b.x - x, b.y - y, knock * (0.4 + 0.6 * f));
      hurt(j, dmg * m * (0.35 + 0.65 * f), by);
    });
  }
  function strikeChain(x: number, y: number, chain: number, by: number, m: number) {
    const near = s.bots
      .map((b, j) => ({ b, j, d: hyp(b.x - x, b.y - y) }))
      .filter((o) => o.b.alive && o.j !== by && o.d < 190)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    for (const o of near) {
      say({ type: 'zap', x, y, x2: o.b.x, y2: o.b.y });
      hurt(o.j, chain * m, by);
    }
  }
  function land(p: Shot) {
    if (p.w === 'strike') return;
    const d = hitter(p.w);
    if (p.blink) {
      const b = s.bots[p.owner]!;
      if (b.alive && !b.dying) {
        say({ type: 'blink', x: b.x, y: b.y, x2: p.x, y2: p.y });
        b.x = clamp(p.x, WALL + R, W - WALL - R);
        b.y = p.y;
        b.vx = b.vy = 0;
        for (let k = 0; k < 8; k++) {
          const c = touch(w, b.x, b.y, R);
          if (!c) break;
          b.x += c.x * (c.depth + 0.001);
          b.y += c.y * (c.depth + 0.001);
        }
      }
      blast(p.x, p.y, d.R, d.dmg, d.knock, p.owner, p.mult, p.owner, p.w);
      return;
    }
    blast(p.x, p.y, d.R, d.dmg, d.knock, p.owner, p.mult, -1, p.w);
    if (d.chain) strikeChain(p.x, p.y, d.chain, p.owner, p.mult);
  }

  s.bots.forEach((b, i) => {
    b.vx = b.vy = 0;
    b.dome = false;
    b.leap = 0;
    const c = choices[i];
    if (!b.alive || !c) return;
    const key = c.w,
      d = WEAPONS[key],
      slot = arsenal(b.id).indexOf(key);
    if (slot < 0 || (b.cd[slot] ?? 0) > 0) throw new Error(`Weapon not available: ${b.id} ${key}`);
    const a = Number(c.a) || 0,
      p = clamp(Number(c.p) || 0, 0.08, 1),
      m = mult(b),
      cos = Math.cos(a),
      sin = Math.sin(a);
    if (slot > 1) b.cd[slot] = 4;
    if (d.aim && Math.abs(cos) > 0.05) b.face = Math.sign(cos);
    say({ type: 'act', i, w: key });
    if (d.kind === 'jump') {
      const v = (JUMP * p) / Math.sqrt(BOTS[b.id].mass);
      b.vx = cos * v;
      b.vy = sin * v;
      b.leap = d.pounce ? 1 : 0;
      b.leapM = m;
    }
    if (d.kind === 'dome') b.dome = true;
    if (d.kind === 'shot')
      for (let k = 0; k < (d.count || 1); k++)
        shots.push(shot(w, b, i, key, a + (k - ((d.count || 1) - 1) / 2) * (d.spread || 0), p, m));
    if (d.kind === 'ghosts')
      for (let k = 0; k < 3; k++) {
        const g = shot(w, b, i, key, a + (k - 1) * 0.5, 0.42, m);
        g.g = 0;
        g.home = 1;
        g.fuse = 3.4;
        shots.push(g);
      }
    if (d.kind === 'burst')
      for (let k = 0; k < (d.count ?? 1); k++)
        after(0.1 * k, () => {
          if (!b.alive) return;
          const g = shot(w, b, i, key, a + (k - 2) * 0.015, 1, m);
          g.vx = cos * 1100;
          g.vy = Math.sin(a + (k - 2) * 0.015) * 1100;
          g.g = 0.25;
          shots.push(g);
          say({ type: 'pop', x: g.x, y: g.y });
        });
    if (d.kind === 'repulse')
      after(0.3, () => {
        if (!b.alive) return;
        const reach = d.R ?? 0;
        say({ type: 'pulse', x: b.x, y: b.y, r: reach });
        s.bots.forEach((o, j) => {
          const l = hyp(o.x - b.x, o.y - b.y);
          if (j === i || !o.alive || l > reach) return;
          push(o, o.x - b.x, o.y - b.y, (d.knock ?? 0) * (1 - (0.5 * l) / reach));
          hurt(j, (d.dmg ?? 0) * m, i);
        });
        for (const q of shots) {
          const l = hyp(q.x - b.x, q.y - b.y);
          if (q.owner !== i && l < reach) {
            const v = hyp(q.vx, q.vy);
            q.vx = ((q.x - b.x) / l) * v;
            q.vy = ((q.y - b.y) / l) * v;
          }
        }
      });
    if (d.kind === 'rail')
      after(0.45, () => {
        if (!b.alive) return;
        let len = 1600;
        const hits: [number, number][] = [];
        s.bots.forEach((o, j) => {
          if (j === i || !o.alive) return;
          const rx = o.x - b.x,
            ry = o.y - b.y,
            al = rx * cos + ry * sin;
          if (al > 0 && Math.abs(rx * sin - ry * cos) < R + 4) hits.push([al, j]);
        });
        hits.sort((x, y) => x[0] - y[0]);
        for (const [al, j] of hits) {
          const o = s.bots[j]!;
          if (o.dome) {
            len = al - 50;
            say({ type: 'blocked', i: j });
            break;
          }
          push(o, cos, sin, d.knock ?? 0);
          hurt(j, (d.dmg ?? 0) * m, i);
        }
        say({ type: 'beam', x: b.x + cos * 30, y: b.y + sin * 30, x2: b.x + cos * len, y2: b.y + sin * len });
        // The beam goes through everything and cracks the blocks on its way.
        wreck(
          s.blocks.map((d, n) => {
            const q = ARENAS[s.arena].blocks[n]!;
            for (let k = 30; d < BROKEN && k < len; k += 6)
              if (gap(q, b.x + cos * k, b.y + sin * k) < 3) return d + 1;
            return d;
          }),
        );
      });
  });

  function step() {
    if (done) return;
    t += DT;
    for (let k = 0; k < later.length; k++) if (later[k].t <= t) later.splice(k--, 1)[0]!.fn();
    for (let k = 0; k < shots.length; k++) {
      const p = shots[k]!;
      if (p.dead) {
        shots.splice(k--, 1);
        continue;
      }
      if (p.home) {
        let best: Bot | null = null,
          bd = 1e9;
        for (const [j, b] of s.bots.entries()) {
          if (!b.alive || j === p.owner) continue;
          const l = hyp(b.x - p.x, b.y - p.y);
          if (l < bd) {
            bd = l;
            best = b;
          }
        }
        if (best) {
          const v = 330,
            k2 = 5.5 * DT;
          p.vx += (((best.x - p.x) / bd) * v - p.vx) * k2;
          p.vy += (((best.y - p.y) / bd) * v - p.vy) * k2;
        }
      }
      const oldVy = p.vy,
        r = moveShot(w, p);
      if (r === 'out') {
        if (p.y > s.slag) say({ type: 'splash', x: p.x });
        shots.splice(k--, 1);
        continue;
      }
      let hit: 'hit' | 'hop' | null = r;
      for (const [j, b] of s.bots.entries()) {
        if (!b.alive) continue;
        const l = hyp(b.x - p.x, b.y - p.y);
        if (b.dome && l < 52 && j !== p.owner) {
          const nx = (p.x - b.x) / l,
            ny = (p.y - b.y) / l,
            vn = p.vx * nx + p.vy * ny;
          if (vn < 0) {
            p.vx -= 2 * vn * nx;
            p.vy -= 2 * vn * ny;
            p.owner = j;
            p.age = 0;
            p.home = 0;
            p.blink = 0;
            p.g ??= 1;
            say({ type: 'bounce', x: p.x, y: p.y });
          }
          hit = null;
          continue;
        }
        if (!hit || hit === 'hop') if (l < R + 5 && (j !== p.owner || p.age > 0.35)) hit = 'hit';
      }
      if ((p.split && !hit && oldVy < 0 && p.vy >= 0 && p.age > 0.12) || (p.split && hit === 'hit')) {
        for (let q = 0; q < p.split; q++)
          shots.push({
            w: p.w,
            owner: p.owner,
            x: p.x,
            y: p.y - (hit ? 10 : 0),
            vx: p.vx * 0.8 + (q - 2) * 62,
            vy: (hit ? -230 : -40) - (q % 2) * 50,
            age: 0.2,
            mult: p.mult,
          });
        say({ type: 'split', x: p.x, y: p.y });
        p.dead = 1;
        continue;
      }
      if (hit === 'hop') {
        const o = hitter(p.w as WeaponKey);
        blast(p.x, p.y, o.R, o.dmg, o.knock, p.owner, p.mult, -1, p.w);
        p.hops = (p.hops ?? 1) - 1;
        if (p.hops <= 0) p.dead = 1;
      } else if (hit === 'hit') {
        p.dead = 1;
        if (p.w === 'strike') blast(p.x, p.y, STRIKE.R, STRIKE.dmg, STRIKE.knock, -1);
        else land(p);
      }
    }
    s.bots.forEach((b, i) => {
      if (!b.alive) return;
      const c = moveBody(w, b, R);
      tumble(b, c);
      if (b.leap && t > 0.2) {
        const d = hitter('pounce'),
          near = s.bots.some((o, j) => j !== i && o.alive && hyp(o.x - b.x, o.y - b.y) < 2 * R + 6);
        if (c || near) {
          b.leap = 0;
          say({ type: 'slash', x: b.x, y: b.y, r: d.R });
          blast(b.x, b.y + 12, d.R, d.dmg, d.knock, i, b.leapM, i, 'pounce');
        }
      }
      for (let j = i + 1; j < s.bots.length; j++) {
        const o = s.bots[j]!;
        if (!o.alive) continue;
        const dx = o.x - b.x,
          dy = o.y - b.y,
          l = hyp(dx, dy) || 1;
        if (l >= 2 * R) continue;
        const nx = dx / l,
          ny = dy / l,
          ma = BOTS[b.id].mass,
          mb = BOTS[o.id].mass,
          over = (2 * R - l) / 2;
        b.x -= nx * over;
        b.y -= ny * over;
        o.x += nx * over;
        o.y += ny * over;
        // One bot on top of another always slides off, and away from a side wall.
        if (Math.abs(nx) < 0.3) {
          const top = ny > 0 ? b : o,
            lean = (top === b ? -nx : nx) < 0 ? -1 : 1,
            side = top.x < WALL + 2 * R ? 1 : top.x > W - WALL - 2 * R ? -1 : lean;
          top.vx += side * 9;
        }
        const rv = (o.vx - b.vx) * nx + (o.vy - b.vy) * ny;
        if (rv < 0) {
          const imp = (-1.4 * rv) / (1 / ma + 1 / mb);
          b.vx -= (imp / ma) * nx;
          b.vy -= (imp / ma) * ny;
          o.vx += (imp / mb) * nx;
          o.vy += (imp / mb) * ny;
        }
      }
      if (b.y > s.slag - 6) gone(i, 'sink');
      else if (b.x < -60 || b.x > W + 60) gone(i, 'lost');
    });
    for (let k = 0; k < s.crates.length; k++) {
      const c = s.crates[k]!;
      if (!c.rest) {
        moveBody(w, c, 13);
        if (c.ground && !c.vx && !c.vy) c.rest = touch(w, c.x, c.y + 2, 14) ? 1 : 0;
      } else if (!touch(w, c.x, c.y + 3, 14)) c.rest = 0;
      if (c.y > s.slag) {
        s.crates.splice(k--, 1);
        continue;
      }
      const i = s.bots.findIndex((b) => b.alive && !b.dying && hyp(b.x - c.x, b.y - c.y) < R + 16);
      if (i >= 0) {
        const b = s.bots[i]!;
        if (c.k === 'repair') b.hp = Math.min(BOTS[b.id].hp, b.hp + 35);
        if (c.k === 'recharge') b.cd = [0, 0, 0, 0];
        if (c.k === 'power') b.power = 3;
        if (c.k === 'armor') b.armor = 3;
        say({ type: 'crate', i, k: c.k, x: c.x, y: c.y });
        s.crates.splice(k--, 1);
      }
    }
    const still =
      !shots.length &&
      !later.length &&
      s.bots.every((b) => !b.alive || (!b.vx && !b.vy && !b.spin)) &&
      s.crates.every((c) => c.rest || c.vy === 0);
    quiet = still ? quiet + DT : 0;
    if (quiet < 0.25 && t - phaseAt < 6) return;
    quiet = 0;
    phaseAt = t;
    if (t > 30 || phase === 'end') return finish();
    if (phase === 'act') {
      phase = 'strike';
      s.bots.forEach((b) => (b.dome = false));
      if (s.strike) {
        s.strike.forEach((x, k) =>
          after(0.25 * k, () =>
            shots.push({ w: 'strike', owner: -1, x, y: -60, vx: 0, vy: 420, age: 1, mult: 1 }),
          ),
        );
        s.strike = null;
        return;
      }
    }
    if (phase === 'strike') {
      phase = 'end';
      if (s.crates.length < 3 && s.bots.filter((b) => b.alive).length > 1 && rand(s) < 0.6) {
        // Drop it above something it can land on, if there is anything left.
        let x = 0;
        for (let k = 0; k < 12; k++) {
          x = 60 + rand(s) * (W - 120);
          if (below(w, x, 0) < s.slag - 20) break;
        }
        s.crates.push({
          k: (Object.keys(CRATES) as CrateKind[])[(rand(s) * 4) | 0]!,
          x,
          y: -20,
          vx: 0,
          vy: 0,
          rest: 0,
        });
        return;
      }
    }
    finish();
  }
  function finish() {
    done = true;
    const up = s.bots.map((b, i) => i).filter((i) => s.bots[i].alive);
    if (up.length <= 1)
      s.winners = up.length ? up : s.bots.map((b, i) => i).filter((i) => s.bots[i].out === s.round);
    s.round++;
    s.bots.forEach((b) => {
      b.cd = b.cd.map((c) => Math.max(0, c - 1));
      b.power = Math.max(0, b.power - 1);
      b.armor = Math.max(0, b.armor - 1);
      b.vx = b.vy = 0;
      b.dome = false;
      b.rot = [0, QUARTER, Math.PI, -QUARTER][((Math.round(b.rot / QUARTER) % 4) + 4) % 4]!;
      b.spin = 0;
      delete b.dying;
      delete b.leap;
      delete b.leapM;
    });
    if (s.round > LATE) s.slag -= 30;
    if (!s.winners && s.round > 2 && rand(s) < 0.35) {
      const c = 140 + rand(s) * (W - 280);
      s.strike = [-70, 0, 70].map((d) => Math.round(c + d));
    }
  }
  return {
    step,
    shots,
    events,
    get done() {
      return done;
    },
    get t() {
      return t;
    },
  };
}

/* ---- computer players ---- */
// n: how many shots it tries in its head. aimed: how many of those start from a worked out angle.
// err: how shaky its hand is. wob: how badly it judges which move is best.
const SKILL: Record<Level, { n: number; aimed: number; err: number; wob: number }> = {
  rookie: { n: 12, aimed: 0.4, err: 0.1, wob: 24 },
  pro: { n: 34, aimed: 0.7, err: 0.035, wob: 11 },
  champion: { n: 80, aimed: 0.7, err: 0.012, wob: 4 },
};
/** What it is worth to drop a rival into the liquid. */
const DROP = 34;
/** Choose a move for a computer player. It runs before the human chooses, and only sees the battlefield. */
export function pick(w: World, i: number, level: Level, rnd: () => number = Math.random): Choice {
  const s = w.s,
    me = s.bots[i]!,
    L = SKILL[level] || SKILL.pro,
    foes = s.bots.filter((b, j) => j !== i && b.alive),
    opts: (Choice & { v: number })[] = [],
    near = Math.min(...foes.map((f) => hyp(f.x - me.x, f.y - me.y))),
    blocks = ARENAS[s.arena].blocks,
    sound = { rects: [...WALLS, ...ARENAS[s.arena].solids] },
    bombs = (s.strike ?? []).map((x) => ({ x, y: below(w, x, 0) }));
  /** The blocks that hold something up. Empty if it stands on something that cannot break. */
  const holding = (x: number, y: number) => {
    const held: number[] = [];
    if (below(sound, x, y) < s.slag) return held;
    blocks.forEach((q, n) => {
      if (s.blocks[n]! < BROKEN && x >= q.x - 4 && x <= q.x + q.w + 4 && q.y >= y) held.push(n);
    });
    return held;
  };
  /** 1 if a blast would drop it into the liquid, a little if the floor is only weakened. */
  const drops = (held: number[], x: number, y: number, r: number, times = 1) => {
    if (!held.length) return 0;
    let hurt = 0;
    for (const n of held)
      if (gap(blocks[n]!, x, y) < r) {
        if (s.blocks[n]! + smash(r) * times < BROKEN) hurt++;
      } else return 0;
    return hurt ? 0.15 : 1;
  };
  const mine = holding(me.x, me.y),
    theirs = new Map(foes.map((f) => [f, holding(f.x, f.y)]));
  const hitValue = (x: number, y: number, d: { R: number; dmg: number }, times = 1) =>
    foes.reduce((v, f) => {
      const l = Math.max(0, hyp(f.x - x, f.y - y) - R),
        fall = DROP * drops(theirs.get(f)!, x, y, d.R, times);
      if (l >= d.R) return v + fall;
      const q = d.dmg * (0.35 + 0.65 * (1 - l / d.R));
      return v + q + (f.hp <= q ? 18 : fall);
    }, 0);
  const selfHit = (x: number, y: number, d: { R: number; dmg: number }, times = 1) => {
    const l = Math.max(0, hyp(me.x - x, me.y - y) - R);
    return (l < d.R ? d.dmg * 0.9 * (1 - l / d.R) + 6 : 0) + DROP * 1.5 * drops(mine, x, y, d.R, times);
  };
  /** How good a place is to stand. */
  const safe = (x: number, y: number, held = holding(x, y)) => {
      let v = 0;
      for (const q of bombs) {
        if (hyp(q.x - x, q.y - y) < STRIKE.R + R + 8) v -= 13;
        v -= 20 * drops(held, q.x, q.y, STRIKE.R);
      }
      const room = s.slag - y;
      if (room < 70) v -= (70 - room) * 1.2;
      // Higher is a little better, and much better once the liquid rises.
      v += Math.min(room, 320) * (s.round >= LATE - 2 ? 0.12 : 0.07);
      // Closer is easier to hit from.
      v -= Math.min(...foes.map((f) => hyp(f.x - x, f.y - y))) * 0.015;
      // A hit near an open edge can throw it into the liquid.
      for (const side of [-80, 80]) if (below(w, clamp(x + side, WALL, W - WALL), y) > s.slag) v -= 7;
      if (held.length) v -= held.every((n) => s.blocks[n]) ? 12 : 3;
      return v;
    },
    here = safe(me.x, me.y, mine);
  const add = (key: WeaponKey, a: number, p: number, v: number) =>
    opts.push({ w: key, a, p, v: v + (rnd() - 0.5) * 2 * L.wob });
  /** Is there still a floor under a bot that teleports here with a blast? */
  const lands = (e: Preview, r: number) =>
    e.end !== 'out' && below(w, e.x, e.y) < s.slag && drops(holding(e.x, e.y), e.x, e.y, r) < 1;
  /** An angle that reaches a rival at this power if nothing is in the way, or a random one. */
  const angle = (speed: number) => {
    if (rnd() < L.aimed) {
      const f = foes[(rnd() * foes.length) | 0]!,
        dx = f.x - me.x,
        up = me.y - f.y,
        v2 = speed * speed,
        root = v2 * v2 - G * (G * dx * dx + 2 * up * v2);
      if (root >= 0 && Math.abs(dx) > 1) {
        const tan = (v2 + (rnd() < 0.5 ? 1 : -1) * Math.sqrt(root)) / (G * Math.abs(dx));
        return Math.atan2(-tan, Math.sign(dx));
      }
    }
    return -Math.PI * rnd() * 1.2 + 0.1 * Math.PI;
  };
  arsenal(me.id).forEach((key, slot) => {
    if (me.cd[slot]) return;
    const d = hitter(key),
      many = (d.count || 1) * (d.split ? 3.2 : d.hops ? 2 : 1);
    if (d.kind === 'dome')
      return add(key, 0, 0, 9 + (near < 260 ? 5 : 0) + (me.hp < 50 ? 8 : 0) + (here < -20 ? 16 : 0));
    if (d.kind === 'repulse')
      return add(
        key,
        0,
        0,
        foes.reduce(
          (v, f) => (hyp(f.x - me.x, f.y - me.y) < d.R - 20 ? v + 22 + (theirs.get(f)!.length ? 4 : 0) : v),
          0,
        ),
      );
    if (d.kind === 'ghosts') {
      const f = foes.find((f) => hyp(f.x - me.x, f.y - me.y) === near)!,
        open = sees(w, me.x, me.y, f.x, f.y);
      return add(key, Math.atan2(f.y - me.y, f.x - me.x), 1, open ? 30 : 15);
    }
    if (d.kind === 'rail' || d.kind === 'burst')
      return foes.forEach((f) => {
        const dist = hyp(f.x - me.x, f.y - me.y),
          a = Math.atan2(f.y - me.y - (key === 'burst' ? dist * dist * 0.00008 : 0), f.x - me.x);
        if (key === 'rail') {
          const n = foes.filter((o) => {
            const rx = o.x - me.x,
              ry = o.y - me.y;
            return (
              rx * Math.cos(a) + ry * Math.sin(a) > 0 && Math.abs(rx * Math.sin(a) - ry * Math.cos(a)) < R
            );
          }).length;
          add(key, a, 1, d.dmg * n + (f.hp <= d.dmg ? 18 : 0));
        } else {
          const e = preview(w, i, key, a, 1);
          add(key, a, 1, hyp(e.x - f.x, e.y - f.y) < 50 ? 34 : 0);
        }
      });
    const n = d.kind === 'jump' ? Math.min(24, L.n) : L.n;
    for (let k = 0; k < n; k++) {
      const p = 0.35 + 0.65 * rnd(),
        a = angle(d.kind === 'jump' ? (JUMP * p) / Math.sqrt(BOTS[me.id].mass) : SHOT * p),
        e = preview(w, i, key, a, p);
      if (d.kind === 'jump') {
        if (!e.rest) continue;
        let v = safe(...e.rest) - here + (me.hp < 40 ? 9 : 4);
        for (const c of s.crates) if (e.pts.some((q) => hyp(q[0] - c.x, q[1] - c.y) < 36)) v += 20;
        if (d.pounce) v += hitValue(e.x, e.y + 12, d) * 0.8;
        add(key, a, p, v);
        continue;
      }
      if (e.end === 'out' || !e.end) continue;
      let v =
        hitValue(
          e.x,
          e.y,
          { R: d.R * (d.split ? 1.6 : 1), dmg: d.dmg * (many > 1 ? many * 0.62 : 1) },
          many > 1 ? 2 : 1,
        ) + (d.chain ? foes.filter((f) => hyp(f.x - e.x, f.y - e.y) < 190).length * d.chain * 0.9 : 0);
      if (d.blink) {
        if (!lands(e, d.R)) continue;
        v += safe(e.x, e.y) - here - 80 * drops(holding(e.x, e.y), e.x, e.y, d.R);
      } else v -= selfHit(e.x, e.y, d, many > 1 ? 2 : 1);
      add(key, a, p, v);
    }
  });
  const best = opts.sort((a, b) => b.v - a.v)[0] || { w: 'missile', a: me.x < W / 2 ? -0.8 : -2.3, p: 0.8 },
    g = () => (rnd() + rnd() + rnd() - 1.5) * 1.6,
    { kind, blink, R: reach } = WEAPONS[best.w];
  const fine = (a: number, p: number) => {
    if (kind !== 'jump' && !blink) return true;
    const e = preview(w, i, best.w, a, p);
    return blink ? lands(e, reach ?? 0) : e.rest !== null;
  };
  // A shaky hand, but never so shaky that it jumps into the liquid by itself.
  for (let k = 0; k < 6; k++) {
    const a = (best.a ?? 0) + g() * L.err,
      p = clamp((best.p || 1) * (1 + g() * L.err), 0.1, 1);
    if (fine(a, p)) return { w: best.w, a, p };
  }
  return { w: best.w, a: best.a ?? 0, p: best.p || 1 };
}
/** Is there a clear straight line between two points? */
function sees(w: World, x: number, y: number, x2: number, y2: number) {
  const n = Math.ceil(hyp(x2 - x, y2 - y) / 12);
  for (let k = 1; k < n; k++) if (solid(w, x + ((x2 - x) * k) / n, y + ((y2 - y) * k) / n)) return false;
  return true;
}
