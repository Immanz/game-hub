// node scripts/balance-lockstep.js [games per pairing] [level]  - one worker per bot, run side by side
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), os = require('os');
const R = require('../games/lockstep/rules.js'), AI = require('../games/lockstep/ai.js');
const ids = Object.keys(R.BOTS);
function rng(s0) { return () => { s0 = s0 + 0x6D2B79F5 | 0; let t = Math.imul(s0 ^ s0 >>> 15, 1 | s0); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; }; }
function play(a, b, pa, pb) { let s = R.start(a, b); const h = [[], []];
  while (s.winner === null) { const x = pa(s, 0, h[1]), y = pb(s, 1, h[0]); h[0].push(x); h[1].push(y); s = R.resolve(s, x, y).state; } return { w: s.winner, r: s.round - 1, h }; }
const pt = w => w === 0 ? 1 : w === 'draw' ? .5 : 0;
if (!isMainThread) { const { pairs, N, L, seed } = workerData, rnd = rng(seed), P = (s, i, h) => AI.pick(s, i, L, h, rnd);
  parentPort.postMessage(pairs.map(([a, b]) => { let w = 0, r = 0, d = 0; for (let k = 0; k < N; k++) { const g = play(a, b, P, P); w += pt(g.w); r += g.r; d += g.w === 'draw'; } return { a, b, w: w / N, r: r / N, d: d / N }; })); }
else (async () => { const N = +process.argv[2] || 150, L = process.argv[3] || 'champion', pairs = [];
  ids.forEach((a, i) => ids.slice(i + 1).forEach(b => pairs.push([a, b])));
  const W = Math.max(1, Math.min(5, os.cpus().length - 2)), jobs = Array.from({ length: W }, () => []); pairs.forEach((p, i) => jobs[i % W].push(p));
  const res = (await Promise.all(jobs.map((pairs, i) => new Promise((ok, no) => new Worker(__filename, { workerData: { pairs, N, L, seed: 11 + i * 977 } }).on('message', ok).on('error', no))))).flat();
  const g = (a, b) => { const x = res.find(r => r.a === a && r.b === b); return x ? x.w : 1 - res.find(r => r.a === b && r.b === a).w; };
  for (const a of ids) { const o = ids.filter(b => b !== a); console.log(a.padEnd(9), 'avg', (100 * o.reduce((t, b) => t + g(a, b), 0) / 5).toFixed(0) + '%  ', o.map(b => b + ' ' + Math.round(100 * g(a, b))).join(', ')); }
  const m = k => res.reduce((t, x) => t + x[k], 0) / res.length; console.log('rounds', m('r').toFixed(1), 'draws', (100 * m('d')).toFixed(1) + '%');
  const rnd = rng(5), ai = l => (s, i, h) => AI.pick(s, i, l, h, rnd);
  const habit = (s, i) => { const o = R.legal(s.f[i]); return o.includes('smash') ? 'smash' : 'charge'; };
  for (const [n, x, y, c] of [['pro vs rookie', ai('pro'), ai('rookie'), 400], ['champion vs pro', ai('champion'), ai('pro'), 150], ['pro vs predictable player', ai('pro'), habit, 300], ['champion vs predictable player', ai('champion'), habit, 150]]) {
    let w = 0; for (let k = 0; k < c; k++) w += pt(play(ids[k % 6], ids[(k / 6 | 0) % 6], x, y).w); console.log(n, Math.round(100 * w / c) + '%'); }
})();
