// Screens, controls, animation and sound. The rules live in rules.js, the computer player in ai.js.
{
  const { MOVES, ORDER, BOTS, MAX_ENERGY, HEAT_ROUND } = Rules, ids = Object.keys(BOTS);
  const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const wait = ms => new Promise(r => setTimeout(r, calm.matches ? ms * .6 : ms));
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('lockstep.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('lockstep.' + k, JSON.stringify(v)); } catch { } } };
  const moveName = (m, bot) => m === 'special' ? BOTS[bot].special.name : MOVES[m].name;
  const INFO = { jab: '14 damage. Beats Smash.', smash: '30 damage. Beats Block.', block: 'Beats Jab, hits back for 10.', charge: '+3 energy, but no defense.' };

  // G is everything needed to rebuild the screen.
  let G = { view: 'garage', bot: store.get('bot', 'scythe'), rival: store.get('rival', 'random'), level: store.get('level', 'pro'), s: null, locked: null, mine: [], theirs: [] };
  if (!BOTS[G.bot]) G.bot = 'scythe'; if (G.rival !== 'random' && !BOTS[G.rival]) G.rival = 'random'; if (!['rookie', 'pro', 'champion'].includes(G.level)) G.level = 'pro';
  let wins = store.get('wins', 0), losses = store.get('losses', 0), loud = store.get('loud', true), busy = false, run = 0;

  /* sound: small synth, no files */
  let ac; const audio = () => { if (!loud) return null; try { ac ??= new AudioContext(); ac.resume(); } catch { return null; } return ac; };
  function tone(f0, f1, len, type = 'square', vol = .12, at = 0) { const a = audio(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(a.destination); o.start(t); o.stop(t + len); }
  function noise(len, freq, vol = .3, at = 0) { const a = audio(); if (!a) return; const b = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = a.createBufferSource(), q = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; q.type = 'lowpass'; q.frequency.value = freq; g.gain.value = vol; s.connect(q).connect(g).connect(a.destination); s.start(a.currentTime + at); }
  const SFX = { lock: () => tone(420, 640, .08, 'triangle', .15), reveal: () => tone(180, 90, .14, 'sawtooth', .08), jab: () => noise(.12, 2600, .35), smash: () => { noise(.4, 700, .7); tone(110, 36, .4, 'sine', .4); }, block: () => { tone(900, 620, .16, 'triangle', .16); noise(.08, 4000, .15); }, charge: () => tone(160, 720, .42, 'sawtooth', .05), special: () => { tone(80, 900, .25, 'sawtooth', .08); noise(.5, 1500, .55, .22); tone(140, 30, .5, 'sine', .4, .22); }, win: () => [330, 440, 554, 660].forEach((f, i) => tone(f, f, .22, 'triangle', .14, i * .12)), lose: () => [300, 240, 180].forEach((f, i) => tone(f, f * .9, .3, 'triangle', .14, i * .18)) };

  /* effects canvas */
  const cv = $('fx'), cx = cv.getContext('2d'); let fx = [], raf = 0, last = 0;
  const box = i => { const r = $('ring').getBoundingClientRect(), b = $(i ? 'foe' : 'me').getBoundingClientRect(); return { x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height * .5, w: b.width, h: b.height, d: i ? -1 : 1 }; };
  function add(life, draw, delay = 0) { if (calm.matches) return; fx.push({ t: -delay, life, draw }); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function fit() { const k = devicePixelRatio || 1, w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cx.setTransform(k, 0, 0, k, 0, 0); } }
  function tick(now) { fit(); const dt = Math.min(50, now - last); last = now; cx.clearRect(0, 0, cv.width, cv.height); fx = fx.filter(f => (f.t += dt) < f.life); for (const f of fx) if (f.t >= 0) { cx.save(); f.draw(f.t / f.life, cx); cx.restore(); } raf = fx.length ? requestAnimationFrame(tick) : 0; if (!raf) cx.clearRect(0, 0, cv.width, cv.height); }
  const sparks = (x, y, n, col, v = 1, delay = 0) => { const ps = Array.from({ length: n }, () => ({ a: Math.random() * 7, s: (40 + Math.random() * 130) * v, r: 1.5 + Math.random() * 3.5 })); add(520, (t, c) => { c.globalAlpha = 1 - t; c.strokeStyle = col; c.lineCap = 'round'; for (const p of ps) { const d = p.s * (1 - (1 - t) ** 2), q = d * .78, g = 70 * t * t; c.lineWidth = p.r; c.beginPath(); c.moveTo(x + Math.cos(p.a) * q, y + Math.sin(p.a) * q + g); c.lineTo(x + Math.cos(p.a) * d, y + Math.sin(p.a) * d + g); c.stroke(); } }, delay); };
  const ringFx = (x, y, r, col, delay = 0) => add(380, (t, c) => { c.globalAlpha = 1 - t; c.strokeStyle = col; c.lineWidth = 12 * (1 - t) + 1; c.beginPath(); c.arc(x, y, r * (.2 + .8 * t), 0, 7); c.stroke(); }, delay);
  const slash = (x, y, r, a, col, delay = 0) => add(260, (t, c) => { c.translate(x, y); c.rotate(a); c.globalAlpha = 1 - t * t; c.fillStyle = col; const w = r * Math.min(1, t * 3); c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, -r * .28, w, 0); c.quadraticCurveTo(0, -r * .1, -w, 0); c.fill(); }, delay);
  const bolt = (a, b, col, delay = 0) => add(420, (t, c) => { c.globalAlpha = 1 - t; for (const [w, k] of [[9, col], [3, '#fff']]) { c.strokeStyle = k; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); c.moveTo(a.x, a.y); for (let i = 1; i < 9; i++) c.lineTo(a.x + (b.x - a.x) * i / 9, a.y + (b.y - a.y) * i / 9 + (Math.random() - .5) * 60); c.lineTo(b.x, b.y); c.stroke(); } }, delay);
  const shield = (i, col) => { const b = box(i); add(620, (t, c) => { c.globalAlpha = Math.min(1, (1 - t) * 1.6); c.strokeStyle = col; c.lineWidth = 9; c.beginPath(); c.arc(b.x - b.d * b.w * .1, b.y, b.h * .56, b.d > 0 ? -1 : Math.PI - 1, b.d > 0 ? 1 : Math.PI + 1); c.stroke(); }); };

  const flip = i => $(i ? 'foe' : 'me').querySelector('.flip');
  const go = (el, frames, ms, o = {}) => calm.matches ? null : el.animate(frames, { duration: ms, easing: 'ease-out', ...o });
  // Movement is relative to the fighter's own direction: +x is toward the opponent.
  const body = (i, steps, ms) => { const f = i ? ' scaleX(-1)' : '', d = i ? -1 : 1; go(flip(i), steps.map(([x, y, r, o = 1]) => ({ transform: `translate(${x * d}%,${y}%) rotate(${r * d}deg)${f}`, opacity: o })), ms); };
  const armSwing = (i, degs, ms) => { const a = flip(i).querySelector('.arm'); go(a, degs.map(d => ({ transform: `rotate(${d}deg)` })), ms); };
  function num(i, text, cls = '', dy = 0, delay = 0) { setTimeout(() => { const b = box(i), e = document.createElement('div'); e.className = 'num ' + cls; e.textContent = text; e.style.left = b.x + 'px'; e.style.top = Math.max(56, b.y - b.h * .42 + dy) + 'px'; $('ring').append(e); const a = e.animate([{ opacity: 0, transform: 'translate(-50%,16px)' }, { opacity: 1, transform: 'translate(-50%,0)', offset: .15 }, { opacity: 1, offset: .75, transform: 'translate(-50%,-10px)' }, { opacity: 0, transform: 'translate(-50%,-18px)' }], 1150); a.onfinish = a.oncancel = () => e.remove(); }, delay); }

  function act(i, m, o, other) { // start one fighter's animation
    const bot = G.s.f[i].bot, col = Art.color(bot), b = box(i), t = box(1 - i), mid = { x: t.x - b.d * t.w * .2, y: t.y };
    if (m === 'block') { shield(i, '#f6e9da'); SFX.block(); body(i, [[0, 0, 0], [-4, 1, -2], [0, 0, 0]], 600); return; }
    if (m === 'charge') { SFX.charge(); for (let k = 0; k < 4; k++) ringFx(b.x, b.y, b.h * .5, '#ffd98a', k * 110); body(i, [[0, 0, 0], [0, 3, 0], [0, -2, 0], [0, 0, 0]], 620); return; }
    if (o.interrupted) { armSwing(i, [0, -50, -35, 0], 700); body(i, [[0, 0, 0], [-5, 0, -4], [-16, 0, -9], [0, 0, 0]], 760); return; }
    if (m === 'jab') { SFX.jab(); body(i, [[0, 0, 0], [-5, 0, -3], [38, 0, 5], [0, 0, 0]], 560); armSwing(i, [0, -18, 22, 0], 560); slash(mid.x, mid.y, t.w * .32, b.d * .5, '#fff', 210); return; }
    if (m === 'smash') { body(i, [[0, 0, 0], [-10, -4, -8], [42, 0, 12], [30, 0, 8], [0, 0, 0]], 720); armSwing(i, [0, -75, 45, 30, 0], 720); setTimeout(SFX.smash, 260); ringFx(mid.x, mid.y, t.w * .6, '#fff', 300); sparks(mid.x, mid.y, 18, col, 1.3, 300); return; }
    SFX.special();
    if (bot === 'scythe') { body(i, [[0, 0, 0], [-8, 0, -6], [44, -4, 8], [40, 0, -6], [44, -4, 8], [0, 0, 0]], 860); armSwing(i, [0, -60, 50, -50, 50, 0], 860); [.6, -.6, .1].forEach((a, k) => slash(mid.x, mid.y, t.w * .5, a, k % 2 ? '#fff' : col, 240 + k * 120)); }
    if (bot === 'bastion') { shield(i, col); body(i, [[0, 0, 0], [-10, 0, -4], [48, 0, 6], [40, 0, 2], [0, 0, 0]], 820); ringFx(mid.x, mid.y, t.w * .6, col, 300); }
    if (bot === 'volt') { body(i, [[0, 0, 0], [-6, 0, -3], [6, 0, 2], [0, 0, 0]], 760); armSwing(i, [0, -30, -10, 0], 760); [0, 120, 240].forEach(d => bolt({ x: b.x + b.d * b.w * .35, y: b.y }, t, col, 200 + d)); }
    if (bot === 'cinder') { armSwing(i, [0, -80, 50, 0], 800); body(i, [[0, 0, 0], [-8, 0, -4], [12, 0, 4], [0, 0, 0]], 800); for (let k = 0; k < 16; k++) { const a = Math.random() * 30 - 15, r = 7 + Math.random() * 14; add(430, (q, c) => { c.globalAlpha = 1 - q * .7; c.fillStyle = k % 2 ? '#ff7b36' : '#ffd98a'; c.beginPath(); c.arc(b.x + (t.x - b.x) * q, b.y - Math.sin(q * 3.1) * 40 + a * q * 3, r * (.5 + q), 0, 7); c.fill(); }, 180 + k * 16); } }
    if (bot === 'wraith') { body(i, [[0, 0, 0, 1], [-10, 0, 0, .1], [60, 0, 0, .1], [54, 0, 6, 1], [0, 0, 0, .2], [0, 0, 0, 1]], 900); armSwing(i, [0, 0, -60, 40, 0], 900); [-.5, 0, .5].forEach(a => slash(mid.x, mid.y + a * 40, t.w * .45, -b.d * .5, '#ddd3ff', 380)); }
    if (bot === 'longshot') { body(i, [[0, 0, 0], [0, 0, 0], [-14, 0, -4], [0, 0, 0]], 760); armSwing(i, [0, 0, -8, 0], 760); add(420, (q, c) => { c.globalAlpha = 1 - q; const x = b.x + b.d * b.w * .48, y = b.y - b.h * .14; c.fillStyle = '#ff9a6b'; c.fillRect(x, y - 13 * (1 - q), (t.x - x), 26 * (1 - q)); c.fillStyle = '#fff'; c.fillRect(x, y - 5 * (1 - q), (t.x - x), 10 * (1 - q)); }, 240); }
  }

  /* words */
  function describe(ev, before) {
    const nm = i => (i ? 'Their ' : 'Your ') + moveName(ev.moves[i], before.f[i].bot), low = i => (i ? 'their ' : 'your ') + moveName(ev.moves[i], before.f[i].bot), L = [];
    for (const i of [0, 1]) { const j = 1 - i, m = ev.moves[i], o = ev.out[i], d = ev.out[j]; if (m === 'block' || m === 'charge' || o.interrupted) continue;
      if (d.interrupted) L.push(`${nm(i)} interrupts ${low(j)} and hits for ${d.hit}.`);
      else if (d.dodged) L.push(`${nm(j)} dodges ${low(i)}.`);
      else if (d.broken) L.push(`${nm(i)} breaks through ${low(j)} for ${d.hit}.`);
      else if (d.guarding && !d.hit) L.push(`${nm(j)} stops ${low(i)}${o.counter ? ` and hits back for ${o.counter}` : ''}.`);
      else if (d.guarding && ev.moves[i] === 'special' && BOTS[before.f[i].bot].special.guard < 1) L.push(`${nm(j)} cuts ${low(i)} to ${d.hit} damage.`);
      else L.push(`${nm(i)} hits for ${d.hit}.`); }
    if (!L.length) L.push(ev.moves[0] === 'charge' && ev.moves[1] === 'charge' ? 'Both bots charge up.' : ev.moves[0] === 'charge' ? 'You charge up while they block.' : ev.moves[1] === 'charge' ? 'They charge up while you block.' : 'Both bots block. Nothing lands.');
    if (ev.out[0].heat) L.push(`Arena heat burns both for ${ev.out[0].heat}.`);
    return L.join(' ');
  }

  /* drawing the screens */
  function hud(s = G.s) {
    s.f.forEach((f, i) => { const B = BOTS[f.bot], pct = 100 * f.hp / B.armor;
      $('h' + i).innerHTML = `<h3><span>${B.name}</span><i aria-label="${f.hp} armor">${f.hp}</i></h3><div class="bar${pct <= 30 ? ' low' : ''}"><i style="width:${$('h' + i).dataset.p ?? 100}%"></i></div><div class="pips" role="img" aria-label="${f.en} of ${MAX_ENERGY} energy">${Array.from({ length: MAX_ENERGY }, (_, k) => `<i class="${k < f.en ? 'on' : ''}"></i>`).join('')}</div><p class="tag">${f.burn ? `<b>On fire: ${f.burn} round${f.burn > 1 ? 's' : ''}</b>` : `${f.en} energy`}</p>`;
      $('h' + i).dataset.p = pct; $('h' + i).offsetWidth; $('h' + i).querySelector('.bar i').style.width = pct + '%'; });
    $('round').innerHTML = `Round<b>${G.mine.length + (s.winner === null && !busy ? 1 : 0)}</b>`;
  }
  function dock() {
    const s = G.s, me = s.f[0], over = s.winner !== null && !busy, ok = Rules.legal(me);
    $('moves').hidden = over; $('end').hidden = !over; $('moves').classList.toggle('busy', busy);
    const focus = document.activeElement?.dataset?.m;
    $('moves').innerHTML = ORDER.map((m, k) => { const need = MOVES[m].cost, can = ok.includes(m), sp = m === 'special', text = sp ? BOTS[me.bot].special.text : m === 'charge' && me.bot === 'volt' ? INFO.charge.replace('3', '4') : m === 'smash' && me.bot === 'longshot' ? INFO.smash.replace('30', '38') : INFO[m];
      return `<button data-m="${m}" class="${sp ? 'special' : ''}${busy && G.mine.at(-1) === m ? ' sel' : ''}" ${can && !busy ? '' : 'disabled'} title="Key ${k + 1}"><span class="n">${Art.icon(m)}${moveName(m, me.bot)}</span><small>${!can && !busy ? `Needs ${need} energy` : need ? `${need} energy` : 'Free'}</small><small>${text}</small></button>`; }).join('');
    if (focus && !busy) $('moves').querySelector(`[data-m=${focus}]:enabled`)?.focus({ preventScroll: true });
    const from = Math.max(0, G.mine.length - 9);
    $('past').innerHTML = G.mine.length && !over ? `<div><span class="m">You</span><span class="t">Them</span></div>` + G.mine.slice(from).map((m, k) => `<div title="Round ${from + k + 1}: ${MOVES[m].name} vs ${MOVES[G.theirs[from + k]].name}"><span class="m">${Art.icon(m)}</span><span class="t">${Art.icon(G.theirs[from + k])}</span></div>`).join('') : over ? '' : 'Past moves will show here. Use them to spot habits.';
    $('past').hidden = over;
    if (over) { const w = s.winner, n = G.mine.length, cnt = ORDER.map(m => [m, G.mine.filter(x => x === m).length]).sort((a, b) => b[1] - a[1])[0];
      $('verdict').textContent = w === 0 ? 'You win' : w === 1 ? 'You lose' : 'Draw';
      $('recap').textContent = `${BOTS[s.f[w === 1 ? 1 : 0].bot].name} ${w === 'draw' ? 'and ' + BOTS[s.f[1].bot].name + ' fell together' : 'took it'} in ${n} rounds. ${w !== 'draw' && !s.f[0].hp && !s.f[1].hp ? 'Both bots fell together, but it had more armor going in. ' : ''}Your favorite move was ${moveName(cnt[0], me.bot)}, ${cnt[1]} of ${n}.` + (cnt[1] / n > .45 && n > 3 ? ' That is easy to read, so mix it up.' : ''); }
  }
  function cards(mine, theirs) { $('cm').className = 'card' + (mine ? '' : ' wait'); $('cf').className = 'card' + (theirs ? '' : ' wait');
    $('cm').innerHTML = mine ? Art.icon(mine) + moveName(mine, G.s.f[0].bot) : 'Your pick'; $('cf').innerHTML = theirs ? Art.icon(theirs) + moveName(theirs, G.s.f[1].bot) : 'Locked in'; }
  function lockRival() { if (G.s.winner === null) G.locked = AI.pick(G.s, 1, G.level, G.mine); } // before the player chooses

  async function choose(m) {
    if (busy || G.view !== 'fight' || !G.s || G.s.winner !== null || !Rules.legal(G.s.f[0]).includes(m)) return;
    busy = true; const me = ++run, before = G.s, theirs = G.locked, { state, events: ev } = Rules.resolve(before, m, theirs);
    // Save the finished round first, so a reload in mid-animation loses nothing.
    G.s = state; G.mine.push(m); G.theirs.push(theirs); lockRival();
    if (state.winner === 0) store.set('wins', ++wins); if (state.winner === 1) store.set('losses', ++losses);
    SFX.lock(); const shown = { ...state, f: before.f, winner: null }, live = () => me === run && G.view === 'fight';
    dock(); hud({ ...before }); $('say').textContent = 'Both locked in.'; $('cm').className = 'card'; $('cm').innerHTML = Art.icon(m) + moveName(m, before.f[0].bot);
    await wait(480); if (!live()) return;
    SFX.reveal(); cards(m, theirs); go($('cf'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 200); go($('cm'), [{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 200);
    await wait(620); if (!live()) return;
    $('say').textContent = describe(ev, before); act(0, ev.moves[0], ev.out[0]); act(1, ev.moves[1], ev.out[1]);
    await wait(330); if (!live()) return;
    ev.out.forEach((o, i) => { const b = box(i), hurt = o.hit + o.counter;
      if (hurt) { num(i, '-' + hurt); sparks(b.x, b.y, 8 + hurt / 2 | 0, '#ffe2c8', .7 + hurt / 40); if (['block', 'charge'].includes(ev.moves[i])) body(i, [[0, 0, 0], [-12, 0, -6], [0, 0, 0]], 420); }
      const words = o.interrupted ? 'Interrupted' : o.broken ? 'Guard broken' : o.dodged ? 'Dodged' : o.guarding && ev.moves[1 - i] !== 'block' && ev.moves[1 - i] !== 'charge' && !ev.out[1 - i].interrupted ? 'Blocked' : '';
      if (words) num(i, words, 's', 42); if (o.drained) num(i, '-3 energy', 's', 66); if (o.heal) num(i, '+' + o.heal, 's good', 66); if (o.fire + o.heat) { num(i, `-${o.fire + o.heat} heat`, 's fire', 90, 350); } });
    if (ev.out.some(o => o.hit >= 24)) go($('ring'), [0, -7, 6, -4, 3, 0].map(x => ({ transform: `translate(${x}px,${x / 2}px)` })), 300);
    hud({ ...state });
    await wait(1150); if (!live()) return;
    state.f.forEach((f, i) => { if (f.hp <= 0) { $(i ? 'foe' : 'me').classList.add('down'); const b = box(i), fl = i ? ' scaleX(-1)' : ''; flip(i).style.transform = `translateY(14%) rotate(${i ? 14 : -14}deg)${fl}`; sparks(b.x, b.y, 34, '#ff7b36', 1.6); ringFx(b.x, b.y, b.w * .7, '#ffd98a'); SFX.smash(); } });
    if (state.winner !== null) { await wait(650); if (!live()) return; (state.winner === 0 ? SFX.win : SFX.lose)(); }
    busy = false; render();
    if (state.winner === null) { $('say').textContent = describe(ev, before) + (state.round === HEAT_ROUND ? ' The arena is heating up!' : ''); }
    else $('again').focus({ preventScroll: true });
  }

  function begin(rival) {
    run++; busy = false; const foe = rival || (G.rival === 'random' ? (o => o[Math.random() * o.length | 0])(ids.filter(x => x !== G.bot)) : G.rival);
    G = { ...G, view: 'fight', s: Rules.start(G.bot, foe), mine: [], theirs: [], locked: null }; lockRival();
    for (const i of [0, 1]) delete $('h' + i).dataset.p; render(); $('say').textContent = `${BOTS[foe].name} has locked in a move. Choose yours.`;
  }
  const soundLabel = () => { $('sound').textContent = loud ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', loud); };
  function render() {
    const fight = G.view === 'fight' && G.s; $('garage').hidden = !!fight; $('fight').hidden = !fight; $('leave').hidden = !fight;
    $('record').textContent = wins + losses ? `${wins} won, ${losses} lost` : '';
    soundLabel();
    if (fight) { G.s.f.forEach((f, i) => { const el = $(i ? 'foe' : 'me'), fl = flip(i); if (el.dataset.b !== f.bot) { fl.innerHTML = Art.bot(f.bot); el.dataset.b = f.bot; } el.classList.toggle('down', f.hp <= 0); if (f.hp > 0) fl.style.transform = ''; });
      if (G.s.winner === null) cards(null, null); hud(); dock(); if (G.s.winner !== null) $('say').textContent = ''; $('say').hidden = G.s.winner !== null; return; }
    const B = BOTS[G.bot]; $('hero').innerHTML = Art.arena('a') + `<div class="bot">${Art.bot(G.bot)}</div>`;
    $('about').innerHTML = `<h2>${B.name}</h2><p><span>Armor</span> ${B.armor}</p><p><span>${B.perkName}:</span> ${B.perkText}</p><p><span>${B.special.name}:</span> ${B.special.text}</p>`;
    $('picks').innerHTML = ids.map(i => `<button data-b="${i}" aria-pressed="${i === G.bot}">${Art.bot(i)}${BOTS[i].name}</button>`).join('');
    $('rival').value = G.rival; $('level').value = G.level;
  }

  $('ring').insertAdjacentHTML('afterbegin', Art.arena('b'));
  $('rival').innerHTML = '<option value="random">Surprise me</option>' + ids.map(i => `<option value="${i}">${BOTS[i].name}</option>`).join('');
  $('tri').innerHTML = [['jab', 'smash'], ['smash', 'block'], ['block', 'jab']].map(([a, b]) => `<span>${Art.icon(a)}${MOVES[a].name} beats ${MOVES[b].name}</span>`).join('');
  $('movelist').innerHTML = ['<b>Jab</b> (1 energy): 14 damage. Interrupts Smash.', '<b>Smash</b> (3 energy): 30 damage. Breaks through Block.', '<b>Block</b> (free): stops Jab and hits back for 10. Halves most specials.', '<b>Charge</b> (free): gain 3 extra energy, but you take full damage.', '<b>Special</b> (5 energy): different for every bot.'].map(x => `<li>${x}</li>`).join('');
  $('picks').onclick = e => { const b = e.target.closest('button'); if (!b) return; G.bot = b.dataset.b; store.set('bot', G.bot); SFX.lock(); render(); $('picks').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); };
  $('rival').onchange = e => { G.rival = e.target.value; store.set('rival', G.rival); };
  $('level').onchange = e => { G.level = e.target.value; store.set('level', G.level); };
  $('start').onclick = () => { SFX.lock(); begin(); };
  $('again').onclick = () => { SFX.lock(); begin(G.s.f[1].bot); };
  const garage = () => { run++; busy = false; G.view = 'garage'; render(); scrollTo(0, 0); };
  $('swap').onclick = $('leave').onclick = garage;
  $('moves').onclick = e => { const b = e.target.closest('button'); if (b) choose(b.dataset.m); };
  $('sound').onclick = () => { loud = !loud; store.set('loud', loud); soundLabel(); SFX.lock(); };
  $('help').onclick = () => { const two = G.view === 'fight' && G.s ? [...new Set(G.s.f.map(f => f.bot))] : ids; $('botinfo').innerHTML = two.map(i => { const B = BOTS[i]; return `<h3>${B.name}</h3><p>${B.perkName}: ${B.perkText}<br>${B.special.name}: ${B.special.text}</p>`; }).join(''); $('rules').showModal(); $('rules').scrollTop = 0; };
  $('close').onclick = () => $('rules').close();
  addEventListener('keydown', e => { if ($('rules').open || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const m = ORDER[+e.key - 1]; if (m) choose(m); });
  const boot = d => { if (d?.G?.view) G = d.G; render(); if (G.view === 'fight' && G.s && G.s.winner === null) $('say').textContent = 'Your rival has locked in a move. Choose yours.'; };
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ G })); hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
