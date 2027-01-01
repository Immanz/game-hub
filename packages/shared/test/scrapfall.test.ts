import test from 'node:test';
import A from 'node:assert/strict';
import * as S from '../src/scrapfall/rules.ts';
import type { BotId, Choice, State, World } from '../src/scrapfall/rules.ts';
const run = (w: World, c: (Choice | null)[]) => {
    const T = S.turn(w, c);
    while (!T.done) T.step();
    return T;
  },
  lone = (ids: BotId[], f?: (s: State) => void) => {
    const s = S.create(ids, 5, 1);
    f?.(s);
    return S.load(s);
  },
  has = (T: S.Turn, t: string, i?: number) =>
    T.events.some((e) => e.type === t && (i === undefined || ('i' in e && e.i === i)));
// Two bots side by side on flat-ish ground, close enough to hit directly.
const duel = (a: BotId, b: BotId) =>
  lone([a, b], (s) => {
    s.craters = [];
    const w = S.load(s);
    [
      [200, 0],
      [330, 1],
    ].forEach(([x, i]) => {
      let y = 380;
      while (!S.solid(w, x, y + S.R)) y += 2;
      Object.assign(s.bots[i], { x, y: y - 2, cd: [0, 0, 0, 0] });
    });
  });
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
  let w = S.load(S.create(['scythe', 'volt', 'cinder', 'wraith'], seed, seed % 3));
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
  [0, 1].forEach((i) => A.strictEqual(damageTo(T, i), 32));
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
  const w = duel('scythe', 'volt');
  w.s.bots[1].x = 20;
  w.s.bots[1].y = 560;
  w.s.bots[1].vx = 0;
  const T = run(w, [
    { w: 'missile', a: -1.5, p: 0.5 },
    { w: 'jump', a: -3, p: 1 },
  ]);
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
  A.strictEqual(b[0].hp, 50 + 35 - 48);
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
