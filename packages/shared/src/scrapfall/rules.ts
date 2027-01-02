// Scrapfall's rules. No drawing, no network and no hidden randomness: the same state and the
// same choices always give the same result, so the match server can run this file as the referee.
import type {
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
  Shape,
  Shot,
  State,
  Surface,
  Turn,
  Weapon,
  WeaponKey,
  World,
} from './types.ts';
export type * from './types.ts';

/** Battlefield size, in game units. */
export const W = 960,
  H = 720;
/** Radius of a bot. */
export const R = 22;
/** Length of one step of the simulation, in seconds. */
export const DT = 1 / 120;
/** From this round on, the slag rises. */
export const LATE = 9;
const CELL = 4,
  GW = W / CELL,
  GH = H / CELL,
  G = 700,
  SHOT = 780,
  JUMP = 600;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  hyp = Math.hypot;

// kind: how it behaves. aim: needs a direction. R/dmg/knock: blast size, damage, push.
export const WEAPONS: Record<WeaponKey, Weapon> = {
  jump: { name: 'Jump', kind: 'jump', aim: 1, text: 'Leap out of danger or onto a crate.' },
  missile: {
    name: 'Missile',
    kind: 'shot',
    aim: 1,
    R: 46,
    dmg: 26,
    knock: 270,
    text: 'A solid rocket you can fire every turn.',
  },
  pounce: {
    name: 'Pounce',
    kind: 'jump',
    aim: 1,
    pounce: 1,
    R: 78,
    dmg: 36,
    knock: 330,
    text: 'Leap and slash everything where you land.',
  },
  fan: {
    name: 'Blade fan',
    kind: 'shot',
    aim: 1,
    count: 3,
    spread: 0.16,
    R: 32,
    dmg: 17,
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
    dmg: 13,
    knock: 170,
    text: 'Splits into five at the top of its arc.',
  },
  fireball: {
    name: 'Fireball',
    kind: 'shot',
    aim: 1,
    hops: 3,
    R: 42,
    dmg: 17,
    knock: 190,
    text: 'Bounces and explodes three times.',
  },
  blink: {
    name: 'Blink',
    kind: 'shot',
    aim: 1,
    blink: 1,
    R: 64,
    dmg: 26,
    knock: 280,
    text: 'Teleport to where the orb lands, with a blast.',
  },
  ghosts: {
    name: 'Seekers',
    kind: 'ghosts',
    aim: 1,
    R: 30,
    dmg: 13,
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
    hp: 100,
    mass: 1,
    acc: 0.7,
    sp: ['pounce', 'fan'],
    role: 'Quick close-range hunter',
  },
  bastion: {
    name: 'Bastion',
    hp: 110,
    mass: 1.25,
    acc: 0.5,
    sp: ['dome', 'mortar'],
    role: 'Heavy wall, hard to push',
  },
  volt: {
    name: 'Volt',
    hp: 105,
    mass: 1,
    acc: 0.75,
    sp: ['orb', 'repulse'],
    role: 'Punishes bots that group up',
  },
  cinder: {
    name: 'Cinder',
    hp: 108,
    mass: 1.15,
    acc: 0.55,
    sp: ['cluster', 'fireball'],
    role: 'Covers wide areas in fire',
  },
  wraith: {
    name: 'Wraith',
    hp: 105,
    mass: 0.9,
    acc: 0.8,
    sp: ['blink', 'ghosts'],
    role: 'Slippery, but light and fragile',
  },
  longshot: {
    name: 'Longshot',
    hp: 100,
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
export const MAPS = ['Twin stacks', 'Long yard', 'Broken bridge'];
/** The four moves of a bot: jump, missile and its two specials. */
export const arsenal = (id: BotId): WeaponKey[] => ['jump', 'missile', ...BOTS[id].sp];

const rand = (s: { rng: number }) => {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/* ---- maps: each is a list of polygons ---- */
function shapes(map: number, seed: number): Shape[] {
  const q = { rng: seed },
    a = rand(q) * 6,
    b = rand(q) * 6,
    n = (x: number) => Math.sin(x / 47 + a) * 12 + Math.sin(x / 91 + b) * 16;
  const isle = (x0: number, x1: number, y: number, thick: number): Shape => {
    const top: Point[] = [],
      bot: Point[] = [],
      N = Math.round((x1 - x0) / 10);
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        x = x0 + (x1 - x0) * t,
        e = Math.min(1, Math.min(t, 1 - t) * 7),
        yy = y + n(x) * 0.6 + (1 - e) * 10;
      top.push([x, yy]);
      bot.unshift([x, yy + 6 + thick * Math.sin(Math.PI * t) ** 0.6 * (0.85 + 0.15 * Math.sin(x / 13 + a))]);
    }
    return { top, pts: [...top, ...bot] };
  };
  const hill = (x0: number, x1: number, f: (x: number) => number): Shape => {
    const top: Point[] = [];
    for (let x = x0; x <= x1; x += 10) {
      const e = Math.min(1, Math.min(x - x0, x1 - x) / 46);
      top.push([x, f(x) + n(x) * 0.7 + (1 - e) ** 2 * 60]);
    }
    return { top, pts: [...top, [x1 - 26, H + 20], [x0 + 26, H + 20]] };
  };
  if (map === 0)
    return [
      hill(50, 390, (x) => 470 - (x - 50) * 0.12),
      hill(570, 910, (x) => 425 + (x - 570) * 0.14),
      isle(385, 575, 290, 62),
    ];
  if (map === 1)
    return [
      hill(70, 890, (x) => 500 - 70 * Math.exp(-(((x - 480) / 120) ** 2))),
      isle(120, 320, 300, 58),
      isle(640, 840, 280, 58),
    ];
  return [
    hill(40, 270, () => 440),
    hill(370, 590, () => 500),
    hill(690, 920, () => 440),
    isle(262, 386, 452, 20),
    isle(578, 702, 452, 20),
    isle(390, 570, 270, 54),
  ];
}
function inside(p: Point[], x: number, y: number) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > y !== p[j][1] > y &&
      x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      c = !c;
  return c;
}
function carve(w: World, x: number, y: number, r: number) {
  const g = w.grid,
    x0 = clamp(((x - r) / CELL) | 0, 0, GW),
    x1 = clamp(Math.ceil((x + r) / CELL), 0, GW),
    y0 = clamp(((y - r) / CELL) | 0, 0, GH),
    y1 = clamp(Math.ceil((y + r) / CELL), 0, GH);
  for (let j = y0; j < y1; j++)
    for (let i = x0; i < x1; i++) {
      const dx = (i + 0.5) * CELL - x,
        dy = (j + 0.5) * CELL - y;
      if (dx * dx + dy * dy < r * r) g[j * GW + i] = 0;
    }
}
/** Is there ground at this point? */
export const solid = (w: World, x: number, y: number) =>
  x >= 0 && x < W && y >= 0 && y < H && w.grid[((y / CELL) | 0) * GW + ((x / CELL) | 0)] === 1;
/** A world is the saved state plus the ground grid, which can always be rebuilt. */
export function load(s: State): World {
  const w: World = { s, grid: new Uint8Array(GW * GH), shapes: shapes(s.map, s.seed) };
  for (const { pts } of w.shapes) {
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    for (let j = Math.max(0, (Math.min(...ys) / CELL) | 0); j < Math.min(GH, Math.max(...ys) / CELL + 1); j++)
      for (
        let i = Math.max(0, (Math.min(...xs) / CELL) | 0);
        i < Math.min(GW, Math.max(...xs) / CELL + 1);
        i++
      )
        if (inside(pts, (i + 0.5) * CELL, (j + 0.5) * CELL)) w.grid[j * GW + i] = 1;
  }
  for (const [x, y, r] of s.craters) carve(w, x, y, r);
  return w;
}

/** Start a battle. The same seed always gives the same arena. */
export function create(ids: BotId[], seed: number, map?: number): State {
  const s: State = {
    seed,
    rng: seed ^ 0x51ab,
    map: 0,
    round: 1,
    slag: 655,
    craters: [],
    bots: [],
    crates: [],
    strike: null,
    winners: null,
  };
  s.map = map ?? (rand(s) * MAPS.length) | 0;
  const w = load(s),
    spots = [
      [160, 310, 650, 800],
      [170, 380, 580, 790],
      [150, 445, 515, 810],
    ][s.map].slice();
  if (s.map === 2) {
    spots[1] = 430;
    spots[2] = 540;
  }
  for (let i = 3; i > 0; i--) {
    const j = (rand(s) * (i + 1)) | 0;
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  if (ids.length === 2) {
    spots.sort((a, b) => a - b);
    const f = rand(s) < 0.5;
    [spots[0], spots[1]] = f ? [spots[0], spots[3]] : [spots[3], spots[0]];
  }
  ids.forEach((id, i) => {
    let x = spots[i],
      y = 330;
    while (!solid(w, x, y + R) && y < 640) y += 2;
    s.bots.push({
      id,
      x,
      y: y - 2,
      vx: 0,
      vy: 0,
      hp: BOTS[id].hp,
      cd: [0, 0, 1, 1],
      power: 0,
      armor: 0,
      alive: true,
      out: 0,
      face: x < W / 2 ? 1 : -1,
    });
  });
  return s;
}

/* ---- movement ---- */
type Body = { x: number; y: number; vx: number; vy: number; ground?: boolean };
/** A weapon's numbers, with nothing left out. */
const hitter = (key: WeaponKey) => ({ R: 0, dmg: 0, knock: 0, ...WEAPONS[key] });
// Push a circle out of the ground. Returns the surface direction if it touched.
export function touch(w: World, x: number, y: number, r: number): Surface | null {
  let sx = 0,
    sy = 0,
    n = 0;
  const g = w.grid,
    x0 = Math.max(0, ((x - r) / CELL) | 0),
    x1 = Math.min(GW - 1, ((x + r) / CELL) | 0),
    y0 = Math.max(0, ((y - r) / CELL) | 0),
    y1 = Math.min(GH - 1, ((y + r) / CELL) | 0);
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++)
      if (g[j * GW + i]) {
        const dx = (i + 0.5) * CELL - x,
          dy = (j + 0.5) * CELL - y;
        if (dx * dx + dy * dy < r * r) {
          sx -= dx;
          sy -= dy;
          n++;
        }
      }
  if (!n) return null;
  const l = hyp(sx, sy) || 1;
  return { x: sx / l, y: l === 1 ? -1 : sy / l, n };
}
function moveBody(w: World, b: Body, r: number, bounce: number): Surface | null {
  if (!b.vx && !b.vy) {
    const c = touch(w, b.x, b.y + 2, r + 1);
    if (c && c.y < -0.45) {
      b.ground = true;
      return c;
    }
  } // asleep
  b.vy += G * DT;
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  let c = touch(w, b.x, b.y, r);
  b.ground = false;
  if (!c) return null;
  const first: Surface = c;
  for (let k = 0; k < 10 && c && c.n > 1; k++) {
    b.x += c.x;
    b.y += c.y;
    c = touch(w, b.x, b.y, r);
  }
  const vn = b.vx * first.x + b.vy * first.y;
  if (vn < 0) {
    const e = vn < -130 ? bounce : 0;
    b.vx -= (1 + e) * vn * first.x;
    b.vy -= (1 + e) * vn * first.y;
  }
  if (first.y < -0.45) {
    b.vx *= 0.87;
    b.ground = true;
    if (hyp(b.vx, b.vy) < 22) b.vx = b.vy = 0;
  }
  return first;
}
// One step of a shot. Returns 'hit', 'out' or null.
function moveShot(w: World, p: Shot): 'hit' | 'hop' | 'out' | null {
  p.age += DT;
  p.vy += G * (p.g ?? 1) * DT;
  const px = p.x,
    py = p.y;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  if (p.x < -120 || p.x > W + 120 || p.y > w.s.slag) return 'out';
  if (p.fuse && p.age > p.fuse) return 'hit';
  if (!solid(w, p.x, p.y)) return null;
  if (!p.bounce && !p.hops) return 'hit';
  const c = touch(w, p.x, p.y, 11) || { x: 0, y: -1 },
    vn = p.vx * c.x + p.vy * c.y;
  p.x = px;
  p.y = py;
  if (vn < 0) {
    const e = p.hops ? 0.86 : 0.5;
    p.vx -= (1 + e) * vn * c.x;
    p.vy -= (1 + e) * vn * c.y;
    if (p.bounce) {
      p.vx *= 0.8;
      if (hyp(p.vx, p.vy) < 45) return 'hit';
    }
  }
  return p.hops ? 'hop' : null;
}
function shot(b: Bot, i: number, key: WeaponKey, a: number, p: number, mult = 1): Shot {
  const d = WEAPONS[key],
    v = SHOT * p;
  return {
    w: key,
    owner: i,
    x: b.x + Math.cos(a) * 30,
    y: b.y + Math.sin(a) * 30,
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
    for (let k = 0; k * DT < maxT; k++) {
      const c = moveBody(w, t, R, 0.2);
      if (k % 6 === 0) pts.push([t.x, t.y]);
      if (t.y > w.s.slag - 8 || t.x < -30 || t.x > W + 30) {
        end = 'lost';
        break;
      }
      if (c && k > 18 && ((t.vx === 0 && t.vy === 0) || d.pounce)) {
        end = 'land';
        break;
      }
    }
    return { pts, x: t.x, y: t.y, end };
  }
  if (d.kind === 'rail') {
    for (let k = 1; k < maxT * 30; k++) pts.push([b.x + Math.cos(a) * k * 24, b.y + Math.sin(a) * k * 24]);
    return { pts, x: b.x, y: b.y, end: 'beam' };
  }
  const s = shot(b, i, key, a, p);
  if (d.kind === 'burst') {
    s.vx = Math.cos(a) * 950;
    s.vy = Math.sin(a) * 950;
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
  return { pts, x: s.x, y: s.y, end };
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
        blast(b.x, b.y, 74, 18, 320, i, 1);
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
    const hole: [number, number, number] = [Math.round(x), Math.round(y), Math.round(r * 0.62)];
    s.craters.push(hole);
    carve(w, ...hole);
    say({ type: 'blast', x, y, r, w: key });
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
        b.x = clamp(p.x, R, W - R);
        b.y = p.y;
        b.vx = b.vy = 0;
        for (let k = 0; k < 60; k++) {
          const c = touch(w, b.x, b.y, R);
          if (!c) break;
          b.x += c.x * 2;
          b.y += c.y * 2;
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
        shots.push(shot(b, i, key, a + (k - ((d.count || 1) - 1) / 2) * (d.spread || 0), p, m));
    if (d.kind === 'ghosts')
      for (let k = 0; k < 3; k++) {
        const g = shot(b, i, key, a + (k - 1) * 0.5, 0.42, m);
        g.g = 0;
        g.home = 1;
        g.fuse = 3.4;
        shots.push(g);
      }
    if (d.kind === 'burst')
      for (let k = 0; k < (d.count ?? 1); k++)
        after(0.1 * k, () => {
          if (!b.alive) return;
          const g = shot(b, i, key, a + (k - 2) * 0.015, 1, m);
          g.vx = cos * 950;
          g.vy = Math.sin(a + (k - 2) * 0.015) * 950;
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
        let len = 1400;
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
        for (let k = 40; k < len; k += 14) {
          const x = b.x + cos * k,
            y = b.y + sin * k;
          if (solid(w, x, y)) {
            const hole: [number, number, number] = [Math.round(x), Math.round(y), 9];
            s.craters.push(hole);
            carve(w, ...hole);
          }
        }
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
        else {
          p.y -= 6;
          p.vy = Math.min(p.vy, -210);
        }
      } else if (hit === 'hit') {
        p.dead = 1;
        if (p.w === 'strike') blast(p.x, p.y, 56, 30, 300, -1);
        else land(p);
      }
    }
    s.bots.forEach((b, i) => {
      if (!b.alive) return;
      const c = moveBody(w, b, R, 0.2);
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
        moveBody(w, c, 13, 0.2);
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
      s.bots.every((b) => !b.alive || hyp(b.vx, b.vy) < 20) &&
      s.crates.every((c) => c.rest || c.vy === 0);
    quiet = still ? quiet + DT : 0;
    if (quiet < 0.35 && t - phaseAt < 9) return;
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
        s.crates.push({
          k: (Object.keys(CRATES) as CrateKind[])[(rand(s) * 4) | 0]!,
          x: 90 + rand(s) * 780,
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
      delete b.dying;
      delete b.leap;
      delete b.leapM;
    });
    if (s.round > LATE) s.slag -= 30;
    if (!s.winners && s.round > 2 && rand(s) < 0.35) {
      const c = 120 + rand(s) * 720;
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
const SKILL: Record<Level, { n: number; err: number; wob: number }> = {
  rookie: { n: 12, err: 0.17, wob: 26 },
  pro: { n: 34, err: 0.07, wob: 12 },
  champion: { n: 80, err: 0.022, wob: 5 },
};
/** Choose a move for a computer player. It runs before the human chooses, and only sees the battlefield. */
export function pick(w: World, i: number, level: Level, rnd: () => number = Math.random): Choice {
  const s = w.s,
    me = s.bots[i]!,
    L = SKILL[level] || SKILL.pro,
    foes = s.bots.filter((b, j) => j !== i && b.alive),
    opts: (Choice & { v: number })[] = [],
    A = () => -Math.PI * rnd() * 1.1 + 0.15,
    near = Math.min(...foes.map((f) => hyp(f.x - me.x, f.y - me.y)));
  const hitValue = (x: number, y: number, d: { R: number; dmg: number }, m = 1) =>
    foes.reduce((v, f) => {
      const l = Math.max(0, hyp(f.x - x, f.y - y) - R);
      if (l >= d.R) return v;
      const q = d.dmg * m * (0.35 + 0.65 * (1 - l / d.R));
      return v + q + (f.hp <= q ? 18 : 0) + ((f.x < 90 && x > f.x) || (f.x > W - 90 && x < f.x) ? 8 : 0);
    }, 0);
  const selfHit = (x: number, y: number, d: { R: number; dmg: number }) => {
    const l = Math.max(0, hyp(me.x - x, me.y - y) - R);
    return l < d.R ? d.dmg * 0.9 * (1 - l / d.R) + 6 : 0;
  };
  const safe = (x: number, y: number) => {
      let v = 0;
      if (s.strike?.some((q) => Math.abs(q - x) < 70)) v -= 26;
      const room = s.slag - y;
      if (room < 70) v -= (70 - room) * 0.7;
      if (x < 60 || x > W - 60) v -= 10;
      return v;
    },
    here = safe(me.x, me.y);
  const add = (key: WeaponKey, a: number, p: number, v: number) =>
    opts.push({ w: key, a, p, v: v + (rnd() - 0.5) * 2 * L.wob });
  arsenal(me.id).forEach((key, slot) => {
    if (me.cd[slot]) return;
    const d = { R: 0, dmg: 0, ...WEAPONS[key] },
      many = (d.count || 1) * (d.split ? 3.2 : d.hops ? 2 : 1);
    if (d.kind === 'dome')
      return add(key, 0, 0, 9 + (near < 260 ? 5 : 0) + (me.hp < 50 ? 8 : 0) + (here < -20 ? 22 : 0));
    if (d.kind === 'repulse')
      return add(
        key,
        0,
        0,
        foes.reduce(
          (v, f) =>
            hyp(f.x - me.x, f.y - me.y) < d.R - 20 ? v + 22 + (f.x < 150 || f.x > W - 150 ? 10 : 0) : v,
          0,
        ),
      );
    if (d.kind === 'ghosts') {
      const f = foes.find((f) => hyp(f.x - me.x, f.y - me.y) === near)!;
      return add(key, Math.atan2(f.y - me.y, f.x - me.x), 1, near < 480 ? 24 : 12);
    }
    if (d.kind === 'rail' || d.kind === 'burst')
      return foes.forEach((f) => {
        const dist = hyp(f.x - me.x, f.y - me.y),
          a = Math.atan2(f.y - me.y - (key === 'burst' ? dist * dist * 0.0001 : 0), f.x - me.x);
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
    const n = d.kind === 'jump' ? Math.min(18, L.n) : L.n;
    for (let k = 0; k < n; k++) {
      const a = A(),
        p = 0.35 + 0.65 * rnd(),
        e = preview(w, i, key, a, p);
      if (d.kind === 'jump') {
        if (e.end === 'lost') continue;
        let v = safe(e.x, e.y) - here + (me.hp < 40 ? 7 : 2);
        for (const c of s.crates) if (e.pts.some((q) => hyp(q[0] - c.x, q[1] - c.y) < 36)) v += 20;
        if (d.pounce) v += hitValue(e.x, e.y + 12, d) * 0.8;
        add(key, a, p, v);
        continue;
      }
      if (e.end === 'out' || !e.end) continue;
      let v =
        hitValue(e.x, e.y, { R: d.R * (d.split ? 2 : 1), dmg: d.dmg * (many > 1 ? many * 0.62 : 1) }) +
        (d.chain ? foes.filter((f) => hyp(f.x - e.x, f.y - e.y) < 190).length * d.chain * 0.9 : 0);
      if (d.blink) v += safe(e.x, e.y) - here;
      else v -= selfHit(e.x, e.y, d);
      add(key, a, p, v);
    }
  });
  const best = opts.sort((a, b) => b.v - a.v)[0] || { w: 'missile', a: me.x < W / 2 ? -0.8 : -2.3, p: 0.8 },
    g = () => (rnd() + rnd() + rnd() - 1.5) * 1.6;
  return { w: best.w, a: (best.a ?? 0) + g() * L.err, p: clamp((best.p || 1) * (1 + g() * L.err), 0.1, 1) };
}
