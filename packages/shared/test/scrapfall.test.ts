import test from 'node:test';
import A from 'node:assert/strict';
import * as S from '../src/scrapfall/rules.ts';
import type { ArenaId, BotId, Choice, State, World } from '../src/scrapfall/rules.ts';
const run = (w: World, c: (Choice | null)[]) => {
    const T = S.turn(w, c);
    while (!T.done) T.step();
    return T;
  },
  lone = (ids: BotId[], arena: ArenaId = 'foundry') => S.load(S.create(ids, 5, arena)),
  has = (T: S.Turn, t: string, i?: number) =>
    T.events.some((e) => e.type === t && (i === undefined || ('i' in e && e.i === i)));
// Two bots side by side on a floor that cannot break, close enough to hit directly.
const duel = (a: BotId, b: BotId) => {
  const w = lone([a, b]);
  [295, 415].forEach((x, i) => Object.assign(w.s.bots[i]!, { x, y: 478, cd: [0, 0, 0, 0] }));
  return w;
};
/** Something to do that changes nothing. */
const idle: Choice = { w: 'jump', a: Math.PI / 2, p: 0.08 };
const damageTo = (T: S.Turn, i: number) => {
  for (const e of T.events) if (e.type === 'hurt' && e.i === i) return e.n;
  return 0;
};
const aimAt = (w: World) => Math.atan2(w.s.bots[1].y - w.s.bots[0].y, w.s.bots[1].x - w.s.bots[0].x);
const play = (seed: number, reload = false) => {
  const r = (() => {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  })();
  let w = S.load(S.create(['scythe', 'volt', 'cinder', 'wraith'], seed, S.ARENA_IDS[seed % 3]));
  while (!w.s.winners) {
    run(
      w,
      w.s.bots.map((b, i) => (b.alive ? S.pick(w, i, 'rookie', r) : null)),
    );
    if (reload) w = S.load(JSON.parse(JSON.stringify(w.s)));
  }
  return JSON.stringify(w.s);
};
test('same choices give the same battle, even after saving and reloading', () => {
  for (const k of [3, 4, 5, 6, 7, 8]) {
    const a = play(k);
    A.strictEqual(a, play(k));
    A.strictEqual(a, play(k, true));
  }
});
test('a direct missile hurts the target', () => {
  const w = duel('scythe', 'volt'),
    T = run(w, [
      { w: 'missile', a: aimAt(w) - 0.05, p: 1 },
      { w: 'jump', a: -Math.PI / 2, p: 0.08 },
    ]);
  A.ok(has(T, 'hurt', 1));
});
test('both bots can fire and hit in the same turn', () => {
  const w = duel('longshot', 'longshot'),
    a = aimAt(w),
    T = run(w, [
      { w: 'rail', a, p: 1 },
      { w: 'rail', a: a + Math.PI, p: 1 },
    ]);
  [0, 1].forEach((i) => A.strictEqual(damageTo(T, i), S.WEAPONS.rail.dmg));
});
test('dome shield stops railgun and missile', () => {
  for (const k of ['rail', 'missile'] as const) {
    const w = duel('longshot', 'bastion'),
      T = run(w, [{ w: k, a: aimAt(w), p: 1 }, { w: 'dome' }]);
    A.strictEqual(w.s.bots[1].hp, S.BOTS.bastion.hp);
    A.ok(has(T, 'blocked') || has(T, 'bounce'));
  }
});
test('specials need 3 turns to recharge, basics do not', () => {
  const w = duel('longshot', 'bastion');
  run(w, [
    { w: 'rail', a: -1.5, p: 1 },
    { w: 'missile', a: -1.5, p: 1 },
  ]);
  A.strictEqual(w.s.bots[0].cd[2], 3);
  A.strictEqual(w.s.bots[1].cd[1], 0);
  A.throws(() => S.turn(w, [{ w: 'rail', a: 0, p: 1 }, null]));
});
test('cannot use another bot’s weapon', () =>
  A.throws(() => S.turn(duel('scythe', 'volt'), [{ w: 'rail', a: 0, p: 1 }, null])));
test('falling into the slag knocks you out and the other bot wins', () => {
  // The bridge has open liquid next to the walls.
  const w = lone(['scythe', 'volt'], 'bridge');
  Object.assign(w.s.bots[0]!, { x: 1000, y: 478 });
  Object.assign(w.s.bots[1]!, { x: 200, y: 478 });
  const T = run(w, [idle, { w: 'jump', a: -3, p: 0.5 }]);
  A.ok(has(T, 'sink', 1) || has(T, 'lost', 1));
  A.deepStrictEqual(w.s.winners, [0]);
});
test('double knockout is a shared win', () => {
  const w = duel('longshot', 'longshot'),
    a = aimAt(w);
  w.s.bots.forEach((b) => (b.hp = 5));
  run(w, [
    { w: 'rail', a, p: 1 },
    { w: 'rail', a: a + Math.PI, p: 1 },
  ]);
  A.deepStrictEqual(w.s.winners, [0, 1]);
});
test('crates: repair heals, power boosts damage', () => {
  const w = duel('longshot', 'longshot'),
    a = aimAt(w),
    b = w.s.bots;
  b[0].hp = 50;
  w.s.crates.push({ k: 'repair', x: b[0].x, y: b[0].y, vx: 0, vy: 0, rest: 0 });
  b[1].power = 1;
  run(w, [
    { w: 'missile', a: -1.5, p: 1 },
    { w: 'rail', a: a + Math.PI, p: 1 },
  ]);
  A.strictEqual(b[0].hp, 50 + 35 - Math.round(S.WEAPONS.rail.dmg! * 1.5));
});
test('garbage input cannot break a turn', () => {
  const w = duel('scythe', 'volt');
  run(w, [
    { w: 'missile', a: 'x' as never, p: 99 },
    { w: 'missile', a: Infinity * 0, p: -4 },
  ]);
  w.s.bots.forEach((b) => A.ok(Number.isFinite(b.x) && Number.isFinite(b.hp)));
});
test('two bots that finish each other at the same instant both fall, in either order', () => {
  for (const flip of [0, 1]) {
    const w = duel('longshot', 'longshot'),
      a = aimAt(w);
    w.s.bots.forEach((b) => (b.hp = 5));
    if (flip) w.s.bots.reverse();
    const c: Choice[] = [
      { w: 'rail', a, p: 1 },
      { w: 'rail', a: a + Math.PI, p: 1 },
    ];
    run(w, flip ? c.reverse() : c);
    A.strictEqual(w.s.winners?.length, 2);
  }
});
test('a fast shot never passes through a platform', () => {
  // Straight up from under the thin solid platform (x 430 to 520, y 352), and straight down onto it.
  for (const key of ['missile', 'burst'] as const)
    for (let n = 0; n < 40; n++) {
      const w = lone(['longshot', 'volt']),
        a = -Math.PI / 2 + (n - 20) * 0.004;
      Object.assign(w.s.bots[0]!, { x: 475, y: 478 - n * 0.37, cd: [0, 0, 0, 0] });
      const up = S.preview(w, 0, key, a, 1);
      A.strictEqual(up.end, 'hit');
      A.ok(up.y > 366, `${key} got through to ${up.y}`);
      w.s.bots[0]!.y = 120 + n * 0.37;
      const down = S.preview(w, 0, key, -a, 1);
      A.strictEqual(down.end, 'hit');
      A.ok(down.y < 352, `${key} got through to ${down.y}`);
    }
  // A bot touching the platform cannot start a shot on the other side of it.
  const w = lone(['longshot', 'volt']);
  Object.assign(w.s.bots[0]!, { x: 475, y: 330 });
  A.ok(S.preview(w, 0, 'missile', Math.PI / 2, 1).y < 352);
});
test('small blasts need two hits to break a block, big ones need one', () => {
  const floor = S.ARENAS.foundry.blocks.findIndex((q) => q.y === 500),
    q = S.ARENAS.foundry.blocks[floor]!;
  const shoot = (w: World, key: 'missile' | 'mortar') => {
    Object.assign(w.s.bots[0]!, { x: q.x + q.w / 2, y: 478, cd: [0, 0, 0, 0], hp: 100 });
    return run(w, [{ w: key, a: Math.PI / 2, p: 1 }, idle]);
  };
  const w = lone(['bastion', 'volt']);
  A.ok(has(shoot(w, 'missile'), 'crack'));
  A.strictEqual(w.s.blocks[floor], 1);
  A.ok(has(shoot(w, 'missile'), 'break'));
  A.strictEqual(w.s.blocks[floor], S.BROKEN);
  const big = lone(['bastion', 'volt']);
  shoot(big, 'mortar');
  A.strictEqual(big.s.blocks[floor], S.BROKEN);
});
test('a bot falls through a broken floor into the liquid, and the hole survives a reload', () => {
  const s = S.create(['scythe', 'volt'], 5, 'foundry'),
    floor = S.ARENAS.foundry.blocks.findIndex((q) => q.y === 500),
    q = S.ARENAS.foundry.blocks[floor]!;
  s.blocks[floor] = S.BROKEN;
  const w = S.load(JSON.parse(JSON.stringify(s)) as State);
  A.ok(!S.solid(w, q.x + q.w / 2, q.y + 5));
  Object.assign(w.s.bots[0]!, { x: q.x + q.w / 2, y: 478 });
  A.ok(has(run(w, [idle, idle]), 'sink', 0));
  A.deepStrictEqual(w.s.winners, [1]);
});
test('solid pieces never break', () => {
  const w = duel('bastion', 'bastion'),
    before = S.ARENAS.foundry.solids.length + S.WALLS.length;
  run(w, [
    { w: 'mortar', a: Math.PI / 2, p: 1 },
    { w: 'mortar', a: Math.PI / 2, p: 1 },
  ]);
  A.strictEqual(w.rects.length - w.s.blocks.filter((d) => d < S.BROKEN).length, before);
  A.ok(S.solid(w, 295, 505));
});
test('bots and bouncing shots come back from the side walls', () => {
  const w = lone(['scythe', 'volt']);
  Object.assign(w.s.bots[0]!, { x: 90, y: 478 });
  const e = S.preview(w, 0, 'jump', -2.5, 1);
  A.strictEqual(Math.min(...e.pts.map((q) => q[0])) >= S.WALL + S.R - 1, true);
  A.ok(e.rest && e.rest[0] > S.WALL + S.R + 20, 'bounced away from the wall');
  const m = lone(['bastion', 'volt']);
  Object.assign(m.s.bots[0]!, { x: 90, y: 478, cd: [0, 0, 0, 0] });
  const xs = S.preview(m, 0, 'mortar', -2.6, 1).pts.map((q) => q[0]),
    turned = xs.indexOf(Math.min(...xs));
  A.ok(Math.min(...xs) >= S.WALL && xs[turned + 4]! > xs[turned]! + 5);
});
test('the guide shows where a jump really ends', () => {
  const w = lone(['scythe', 'volt']),
    c: Choice = { w: 'jump', a: -1.2, p: 0.9 },
    rest = S.preview(w, 0, 'jump', c.a!, c.p!).rest!;
  run(w, [c, idle]);
  A.ok(Math.hypot(w.s.bots[0]!.x - rest[0], w.s.bots[0]!.y - rest[1]) < 1);
  A.strictEqual(S.preview(w, 0, 'missile', -1, 1).rest, null);
});
test('bots tumble when hit, lie on one of four sides, and it never changes the battle', () => {
  const play = (rot: number, reload: boolean) => {
    let w = duel('volt', 'wraith');
    w.s.bots[1]!.rot = rot;
    let spun = false;
    for (let n = 0; n < 2; n++) {
      const T = S.turn(w, [
        { w: 'missile', a: n ? -0.3 : 0, p: 1 },
        { w: 'jump', a: -2, p: 0.6 },
      ]);
      while (!T.done) {
        T.step();
        if (Math.abs(w.s.bots[1]!.spin) > 1) spun = true;
      }
      if (reload) w = S.load(JSON.parse(JSON.stringify(w.s)) as State);
    }
    A.ok(spun);
    for (const b of w.s.bots) {
      A.strictEqual(b.spin, 0);
      A.ok([0, Math.PI / 2, Math.PI, -Math.PI / 2].includes(b.rot));
    }
    return w.s;
  };
  const a = play(0, false);
  A.deepStrictEqual(play(0, false), a);
  A.deepStrictEqual(play(0, true), a);
  const turned = play(Math.PI / 2, false),
    still = (s: State) => s.bots.map((b) => ({ ...b, rot: 0 }));
  A.deepStrictEqual(still(turned), still(a));
});
test('every arena is a mirror image, so both spawns are equally good', () => {
  const flip = (q: S.Rect) => [S.W - q.x - q.w, q.y, q.w, q.h].join();
  for (const id of S.ARENA_IDS) {
    const { solids, blocks, spawns } = S.ARENAS[id];
    for (const list of [solids, blocks])
      A.deepStrictEqual(list.map(flip).sort(), list.map((q) => [q.x, q.y, q.w, q.h].join()).sort());
    A.deepStrictEqual(spawns[1], [S.W - spawns[0][0], spawns[0][1]]);
    // The same mirrored move does the same damage from either side.
    for (const a of [-0.5, -0.8, -1.1]) {
      const w = S.load(S.create(['volt', 'volt'], 5, id)),
        right = w.s.bots[0]!.x > S.W / 2,
        aim = (r: boolean) => (r ? Math.PI - a : a);
      run(w, [
        { w: 'missile', a: aim(right), p: 0.9 },
        { w: 'missile', a: aim(!right), p: 0.9 },
      ]);
      A.strictEqual(w.s.bots[0]!.hp, w.s.bots[1]!.hp);
    }
  }
});
test('a third and fourth bot also start on solid ground', () => {
  for (const id of S.ARENA_IDS) {
    const w = lone(['scythe', 'volt', 'cinder', 'wraith'], id);
    for (const b of w.s.bots) {
      A.strictEqual(S.touch(w, b.x, b.y, S.R), null);
      A.ok(S.solid(w, b.x, b.y + S.R + 1));
    }
  }
});
test('the computer stays out of the liquid and the saved battle stays small', () => {
  let seed = 9,
    jumps = 0,
    sunk = 0,
    biggest = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 9; k++) {
    const w = S.load(S.create(['scythe', 'bastion'], k + 1, S.ARENA_IDS[k % 3]));
    while (!w.s.winners) {
      const c = w.s.bots.map((_, i) => S.pick(w, i, 'pro', rnd)),
        rest = c.map((m, i) => (m.w === 'jump' ? S.preview(w, i, m.w, m.a!, m.p!).rest : true));
      jumps += c.filter((m) => m.w === 'jump').length;
      sunk += rest.filter((r) => r === null).length;
      run(w, c);
      biggest = Math.max(biggest, JSON.stringify(w.s).length);
    }
  }
  A.ok(jumps > 5);
  A.strictEqual(sunk, 0);
  A.ok(biggest < 2000, `${biggest} bytes`);
});
test('a bot that lands on another one slides off, even against a wall', () => {
  for (const x of [46.001, 345, S.W - 46.001]) {
    const w = lone(['scythe', 'volt']);
    Object.assign(w.s.bots[0]!, { x, y: 478 });
    Object.assign(w.s.bots[1]!, { x, y: 420 });
    const T = run(w, [idle, idle]);
    A.ok(T.t < 6, `took ${T.t} seconds`);
    w.s.bots.forEach((b) => A.ok(b.y > 477, 'both are on the floor'));
  }
});
