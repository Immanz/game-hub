// The computer player. pick() only receives what both players can see, plus past rounds.
// It is called before the human chooses, so it cannot react to the current choice.
(function (root) {
  const R = root.Rules || require('./rules.js');
  const value = s => {
    if (s.winner === 'draw') return 0;
    if (s.winner !== null) return s.winner === 0 ? 2 : -2;
    const v = x => x.hp / 100 + .045 * x.en - .03 * x.burn;
    return v(s.f[0]) - v(s.f[1]);
  };
  // Fair mix for both sides of a hidden-choice game (regret matching).
  function solve(M, n) {
    const a = M.length, b = M[0].length, ra = Array(a).fill(0), rb = Array(b).fill(0), sa = Array(a).fill(0), sb = Array(b).fill(0);
    const mix = r => { let t = 0; for (const x of r) if (x > 0) t += x; return r.map(x => t ? Math.max(0, x) / t : 1 / r.length); };
    for (let k = 1; k <= n; k++) {
      const p = mix(ra), q = mix(rb), u = Array(a).fill(0), w = Array(b).fill(0);
      for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { u[i] += q[j] * M[i][j]; w[j] -= p[i] * M[i][j]; }
      let ev = 0; for (let i = 0; i < a; i++) ev += p[i] * u[i];
      for (let i = 0; i < a; i++) { ra[i] = Math.max(0, ra[i] + u[i] - ev); sa[i] += p[i] * k; }
      for (let j = 0; j < b; j++) { rb[j] = Math.max(0, rb[j] + w[j] + ev); sb[j] += q[j] * k; }
    }
    const norm = s => { const t = s.reduce((x, y) => x + y, 0); return s.map(x => x / t); };
    const p = norm(sa), q = norm(sb);
    let v = 0; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) v += p[i] * q[j] * M[i][j];
    return { p, q, v };
  }
  function matrix(s, depth) {
    const A = R.legal(s.f[0]), B = R.legal(s.f[1]);
    const M = A.map(a => B.map(b => {
      const n = R.resolve(s, a, b).state;
      return n.winner !== null || depth <= 1 ? value(n) : solve(matrix(n, depth - 1).M, 40).v;
    }));
    return { A, B, M };
  }
  const draw = (names, p, rnd) => { let r = rnd(); for (let i = 0; i < p.length; i++) if ((r -= p[i]) <= 0) return names[i]; return names[names.length - 1]; };

  // side: which fighter the computer controls. past: the human's moves so far, oldest first.
  function pick(state, side, level, past = [], rnd = Math.random) {
    const opts = R.legal(state.f[side]);
    if (level === 'rookie') {
      const w = opts.map(m => ({ jab: 3, smash: 3, block: 2, charge: state.f[side].en < 3 ? 4 : 1, special: 3 })[m]);
      const t = w.reduce((a, b) => a + b, 0);
      return draw(opts, w.map(x => x / t), rnd);
    }
    const { A, B, M } = matrix(state, level === 'champion' ? 2 : 1), eq = solve(M, 300);
    const mine = side ? eq.q : eq.p, theirs = side ? eq.p : eq.q, tNames = side ? A : B;
    if (level !== 'champion' || past.length < 4) return draw(opts, mine, rnd);
    // Champion leans toward beating the habits it has seen, but stays hard to predict.
    const n = tNames.map(m => past.slice(-10).filter(x => x === m).length), t = n.reduce((a, b) => a + b, 0);
    const guess = theirs.map((x, i) => t ? .55 * x + .45 * n[i] / t : x);
    const pay = opts.map((_, i) => guess.reduce((s, g, j) => s + g * (side ? -M[j][i] : M[i][j]), 0));
    const best = Math.max(...pay), e = pay.map(x => Math.exp((x - best) * 14)), et = e.reduce((a, b) => a + b, 0);
    return draw(opts, mine.map((x, i) => .5 * x + .5 * e[i] / et), rnd);
  }
  root.AI = { pick };
  if (typeof module !== 'undefined') module.exports = root.AI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
