// Screens, aiming, turn flow and sound. Rules are in sim.js, drawing is in paint.js.
{
  const { W, H, R, DT, WEAPONS, BOTS, CRATES, MAPS, arsenal } = Sim, ids = Object.keys(BOTS), $ = id => document.getElementById(id);
  const COL = ['#ffd27a', '#ff7f66', '#8fd0ff', '#c5b3ff'], SECS = 30, calmQ = matchMedia('(prefers-reduced-motion:reduce)'), calm = () => calmQ.matches;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('scrapfall.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('scrapfall.' + k, JSON.stringify(v)); } catch { } } };
  const cfg = { bot: 'scythe', rivals: '3', level: 'pro', map: 'any', ...store.get('cfg', {}) }; if (!BOTS[cfg.bot]) cfg.bot = 'scythe';
  let wins = store.get('wins', 0), played = store.get('played', 0), loud = store.get('loud', true);

  // mode: garage, plan (choosing), reveal (icons show), run (everything moves), over
  let mode = 'garage', world = null, ground = null, saved = null, rivalPicks = [], runner = null, seen = 0, clock = SECS, hold = 0, shake = 0, time = 0, guide = null, shown = [], trails = new WeakMap(), notes = [];
  let sel = 'missile', aim = { x: 80, y: -80 }; const fx = Paint.Effects(calm), AIM = 130;
  const me = () => world.s.bots[0], name = i => i ? BOTS[world.s.bots[i].id].name : 'You';

  /* sound: small synth, no files */
  let ac; const audio = () => { if (!loud) return null; try { ac ??= new AudioContext(); ac.resume(); return ac; } catch { return null; } };
  function tone(f0, f1, len, type = 'square', vol = .1, at = 0) { const a = audio(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(a.destination); o.start(t); o.stop(t + len); }
  function noise(len, freq, vol) { const a = audio(); if (!a) return; const b = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = a.createBufferSource(), q = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; q.type = 'lowpass'; q.frequency.value = freq; g.gain.value = vol; s.connect(q).connect(g).connect(a.destination); s.start(); }
  const click = () => tone(420, 640, .07, 'triangle', .12), launch = k => WEAPONS[k].kind === 'jump' ? tone(200, 620, .2, 'triangle', .12) : WEAPONS[k].kind === 'dome' ? tone(700, 900, .3, 'sine', .12) : (noise(.3, 1800, .25), tone(300, 120, .2, 'sawtooth', .05)), bang = r => { noise(.5, 400 + 30000 / r, Math.min(.7, r / 90)); tone(120, 34, .4, 'sine', Math.min(.45, r / 140)); };

  /* canvas and camera */
  const cv = $('view'), cx = cv.getContext('2d'); let cam = { k: 1, x: 0, y: 0, w: 0, h: 0 }, back = null;
  function fit() { const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || !h) return false; if (cam.w !== w || cam.h !== h || cam.d !== d) { cv.width = w * d; cv.height = h * d; const k = Math.min(w / 900, h / 640); cam = { w, h, d, k, x: (w - W * k) / 2, y: h - 715 * k - Math.max(0, h - 640 * k) * .22 }; back = document.createElement('canvas'); back.width = w * d; back.height = h * d; const c = back.getContext('2d'); c.scale(d, d); Paint.sky(c, w, h, cam.y + 665 * k); } return true; }
  function draw(dt) {
    if (!fit()) return; const s = world.s, c = cx, { d, k } = cam; ground.sync(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(back, 0, 0); shake = Math.max(0, shake - dt * 28); const sh = calm() ? 0 : shake; c.setTransform(d * k, 0, 0, d * k, d * (cam.x + (Math.random() - .5) * sh), d * (cam.y + (Math.random() - .5) * sh));
    const x0 = -cam.x / k, x1 = (cam.w - cam.x) / k, y0 = -cam.y / k, y1 = (cam.h - cam.y) / k;
    if (s.strike && mode !== 'over') for (const x of s.strike) { c.globalAlpha = .22 + .12 * Math.sin(time * 5); c.fillStyle = '#e2502b'; c.fillRect(x - 32, y0, 64, s.slag - y0); c.globalAlpha = 1; }
    c.drawImage(ground.cv, 0, 0, W, H); s.crates.forEach(q => Paint.crate(c, q));
    s.bots.forEach((b, i) => { if (!b.alive) return; shown[i] += (b.hp - shown[i]) * Math.min(1, dt * 9); const face = i === 0 && mode === 'plan' && WEAPONS[sel].aim && Math.abs(aim.x) > 4 ? { ...b, face: Math.sign(aim.x) } : b; Paint.bot(c, face, { ui: Math.max(1, Math.min(1.75, .7 / k)), color: COL[i], label: name(i), you: !i, hp: shown[i], bob: calm() || mode === 'run' ? 0 : Math.sin(time * 2.6 + i * 2) * 1.3 }); });
    if (runner) for (const p of runner.shots) { let t = trails.get(p); if (!t) trails.set(p, t = []); t.push([p.x, p.y]); if (t.length > 10) t.shift(); Paint.shot(c, p, t, time); }
    Paint.slag(c, s.slag, x0, x1, y1, calm() ? 0 : time); if (mode === 'plan' && me().alive) drawAim(c); fx.draw(c, dt);
    s.bots.forEach((b, i) => { if (b.alive && b.y < y0 - 20) { Paint.disc(c, b.x, y0 + 50, 15, COL[i]); Paint.ic(c, 'power', b.x, y0 + 50, 18, '#0b262c'); } });
  }
  const shotAim = () => ({ a: Math.atan2(aim.y, aim.x), p: Math.max(.08, Math.min(1, Math.hypot(aim.x, aim.y) / AIM)) });
  function drawAim(c) { const b = me(), d = WEAPONS[sel]; if (!d.aim) { c.strokeStyle = '#ffd27a'; c.lineWidth = 3; c.setLineDash([9, 8]); c.beginPath(); c.arc(b.x, b.y, d.R || 52, 0, 7); c.stroke(); c.setLineDash([]); return; }
    const { a, p } = shotAim(); if (!guide) { const e = Sim.preview(world, 0, sel, a, p, 3), n = Math.round((d.kind === 'rail' ? .5 : 1) * (7 + BOTS[b.id].acc * 17)); guide = { pts: d.kind === 'ghosts' ? e.pts.slice(0, 5) : e.pts.slice(0, n), end: e.pts.length <= n ? e : null }; }
    guide.pts.forEach(([x, y], i) => { const q = 1 - i / (guide.pts.length + 3); Paint.disc(c, x, y, 2.4 + 4 * q, '#0b262c'); Paint.disc(c, x, y, 1 + 3.6 * q, '#fff6da'); });
    if (guide.end?.end === 'lost') { const q = guide.pts.at(-1); if (q) fxText(c, 'Too far!', q[0], Math.min(q[1], world.s.slag) - 18, '#ff9b7d'); }
    fxText(c, `${Math.round(p * 100)}%`, b.x, b.y + 42 + 10 * Math.max(1, Math.min(1.75, .7 / cam.k)), '#ffd27a'); }
  function fxText(c, s, x, y, col) { c.font = `700 ${22 * Math.max(1, Math.min(1.75, .7 / cam.k))}px "Saira Condensed","Arial Narrow",sans-serif`; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#0b262c'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }

  /* panels */
  function crew() { $('crew').innerHTML = world.s.bots.map((b, i) => `<div class="chip${b.alive ? '' : ' out'}" style="--c:${COL[i]}"><div><span>${name(i)}</span><span>${b.alive ? b.hp : 'Out'}</span></div><i><b style="width:${100 * b.hp / BOTS[b.id].hp}%"></b></i><small>${!b.alive ? `Round ${b.out}` : mode === 'plan' ? i ? 'Locked in' : 'Choosing' : BOTS[b.id].name}</small></div>`).join(''); }
  function dock() { const b = me(), on = mode === 'plan' && b.alive, f = document.activeElement?.dataset?.w; $('ctl').innerHTML = arsenal(b.id).map((k, i) => `<button class="w" data-w="${k}" aria-pressed="${on && k === sel}" ${!on || b.cd[i] ? 'disabled' : ''}>${Paint.icon(k)}<span>${WEAPONS[k].name}</span>${b.cd[i] && b.alive ? `<small>${b.cd[i]} turn${b.cd[i] > 1 ? 's' : ''}</small>` : ''}</button>`).join('') + `<button class="go" id="fire" ${on ? '' : 'disabled'}>${mode === 'over' ? 'Battle over' : !b.alive ? 'Knocked out' : on ? WEAPONS[sel].kind === 'jump' ? 'Go' : 'Fire' : 'Wait'}</button>`; if (f && on) $('ctl').querySelector(`[data-w=${f}]:enabled`)?.focus({ preventScroll: true }); }
  function hint() { if (mode !== 'plan') return; const d = WEAPONS[sel]; $('say').textContent = `${d.name}: ${d.text} ${d.aim ? 'Drag on the battlefield to aim.' : 'No aiming needed.'}`; }
  function bar() { $('tag').textContent = `Round ${world.s.round}`; $('clock').hidden = mode !== 'plan' || !me().alive; $('clock').textContent = Math.ceil(clock); $('clock').classList.toggle('low', clock < 6); const a = mode === 'plan' && (world.s.strike ? 'Air strike after this turn!' : world.s.round >= Sim.LATE ? 'The slag is rising!' : ''); $('alert').hidden = !a; if (a) $('alert').textContent = a; }

  /* turn flow */
  function begin() { const pool = ids.filter(i => i !== cfg.bot), set = [cfg.bot]; while (set.length < 1 + +cfg.rivals) set.push(pool.splice(Math.random() * pool.length | 0, 1)[0]); open(Sim.create(set, Math.random() * 1e9 | 0, cfg.map === 'any' ? undefined : +cfg.map)); }
  function open(state) { world = Sim.load(state); ground = Paint.ground(world); shown = state.bots.map(b => b.hp); fx.clear(); runner = null; sel = 'missile'; $('garage').hidden = true; $('fight').hidden = false; $('leave').hidden = false; $('end').hidden = true; cam.w = 0; aim = { x: me().x < W / 2 ? 70 : -70, y: -70 }; if (state.winners) finish(); else plan(); wake(); }
  function plan() { mode = 'plan'; guide = null; clock = SECS; const s = world.s; saved = JSON.stringify(s); if (me().cd[arsenal(me().id).indexOf(sel)]) sel = 'missile';
    rivalPicks = s.bots.map((b, i) => i && b.alive ? Sim.pick(world, i, cfg.level) : null); // chosen now, before the player decides
    crew(); dock(); bar(); hint(); if (!me().alive) { $('say').textContent = 'You are out. Watching the rest at double speed.'; hold = .5; } }
  function fire() { if (mode !== 'plan') return; const c = rivalPicks.slice(); if (me().alive) c[0] = { w: sel, ...(WEAPONS[sel].aim ? shotAim() : {}) }; mode = 'reveal'; hold = .85; notes = []; click(); c.forEach((q, i) => { if (q) { const b = world.s.bots[i]; fx.bubble(b.x, b.y - 108 < 30 - cam.y / cam.k ? b.y + 66 : b.y - 112, q.w, COL[i]); } }); runner = null; pending = c; dock(); crew(); bar(); $('say').textContent = 'Everyone fires at once!'; }
  let pending = null;
  function hear(e) { const s = world.s; switch (e.type) {
    case 'act': launch(e.w); break; case 'blast': fx.blast(e.x, e.y, e.r, e.w); shake = Math.min(16, shake + e.r / 9); bang(e.r); break;
    case 'hurt': { const b = s.bots[e.i]; fx.text(b.x + (Math.random() - .5) * 20, b.y - 44, '-' + e.n, e.i ? '#fff6da' : '#ff9b7d', e.n > 14); notes.push(e); crew(); break; }
    case 'blocked': { const b = s.bots[e.i]; fx.text(b.x, b.y - 56, 'Blocked', '#bfe7ff'); tone(900, 600, .15, 'triangle', .12); break; } case 'bounce': fx.sparks(e.x, e.y, 10, ['#bfe7ff', '#fff']); tone(1000, 1300, .1, 'triangle', .12); break;
    case 'zap': fx.zap(e.x, e.y, e.x2, e.y2); tone(1400, 200, .18, 'sawtooth', .07); break; case 'beam': fx.beam(e.x, e.y, e.x2, e.y2); shake = 12; tone(1200, 90, .5, 'sawtooth', .1); noise(.4, 3000, .3); break;
    case 'pulse': fx.pulse(e.x, e.y, e.r); tone(90, 500, .3, 'sine', .3); break; case 'blink': fx.pulse(e.x, e.y, 60, '#c5b3ff'); fx.pulse(e.x2, e.y2, 60, '#c5b3ff'); tone(500, 1500, .2, 'sine', .12); break; case 'slash': fx.slash(e.x, e.y, e.r); break; case 'splash': fx.splash(e.x, s.slag, 8); break; case 'split': fx.sparks(e.x, e.y, 10, ['#ffdf8c', '#ff8f3c']); tone(600, 300, .1, 'square', .06); break; case 'pop': noise(.08, 3000, .2); break;
    case 'sink': case 'lost': fx.splash(e.x, Math.min(e.y, s.slag), 34); fx.text(Math.max(60, Math.min(W - 60, e.x)), s.slag - 40, `${name(e.i)} ${e.type === 'sink' ? 'melted' : 'fell off'}`, COL[e.i]); tone(300, 50, .6, 'sawtooth', .12); notes.push(e); crew(); break;
    case 'boom': fx.text(e.x, e.y - 70, e.i ? `${name(e.i)} is out` : 'You are out', COL[e.i]); notes.push(e); crew(); break;
    case 'crate': fx.text(e.x, e.y - 40, CRATES[e.k].split(':')[0], '#ffd27a'); fx.sparks(e.x, e.y, 14, ['#ffd27a', '#fff']); tone(520, 1040, .2, 'triangle', .14); notes.push(e); crew(); break; } }
  function recap() { const dealt = notes.filter(n => n.type === 'hurt' && n.by === 0 && n.i).reduce((t, n) => t + n.n, 0), took = notes.filter(n => n.type === 'hurt' && !n.i).reduce((t, n) => t + n.n, 0), got = notes.find(n => n.type === 'crate' && !n.i); return [dealt ? `You dealt ${dealt} damage.` : '', took ? `You took ${took}.` : '', got ? `${CRATES[got.k]}.` : ''].filter(Boolean).join(' '); }
  function settled() { const r = recap(); runner = null; world.s.bots.forEach((b, i) => { if (!b.alive) shown[i] = 0; }); if (world.s.winners) { const won = world.s.winners.includes(0); store.set('played', ++played); if (won) store.set('wins', ++wins); (won ? [330, 440, 554, 660] : [300, 240, 180]).forEach((f, i) => tone(f, f, .25, 'triangle', .13, i * .13)); finish(); return; } plan(); if (r && me().alive) $('say').textContent = r + ' ' + (WEAPONS[sel].aim ? 'Drag to aim your next move.' : ''); }
  function finish() { mode = 'over'; saved = JSON.stringify(world.s); const s = world.s, w = s.winners, won = w.includes(0), place = won ? 1 : 1 + s.bots.filter((b, i) => i && (b.alive || b.out > s.bots[0].out)).length; $('verdict').textContent = won ? w.length > 1 ? 'Shared win' : 'You win' : `You placed ${['', '1st', '2nd', '3rd', '4th'][place]}`; $('recap').textContent = won && w.length === 1 ? `${BOTS[s.bots[0].id].name} was the last bot standing after ${s.round - 1} round${s.round === 2 ? '' : 's'}.` : w.length > 1 ? `${w.map(name).join(' and ')} went down together in round ${s.round - 1}.` : `${name(w[0])} was the last bot standing after ${s.round - 1} round${s.round === 2 ? '' : 's'}.`; $('end').hidden = false; $('say').textContent = ''; crew(); dock(); bar(); record(); }

  /* main loop: only runs while a battle is on screen */
  let raf = 0, last = 0, acc = 0; function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function loop(now) { raf = 0; if (mode === 'garage') return; const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now; time += dt;
    if (mode === 'plan' && !$('rules').open) { if (me().alive) { const was = Math.ceil(clock); clock -= dt; if (Math.ceil(clock) !== was) { bar(); if (clock < 5 && clock > 0) tone(700, 700, .05, 'triangle', .07); } if (clock <= 0) fire(); } else if ((hold -= dt) <= 0) fire(); }
    else if (mode === 'reveal') { if ((hold -= dt) <= 0) { runner = Sim.turn(world, pending); seen = 0; acc = 0; mode = 'run'; } }
    else if (mode === 'run') { acc += dt * (me().alive ? 1 : 2); while (acc >= DT && !runner.done) { runner.step(); acc -= DT; } while (seen < runner.events.length) hear(runner.events[seen++]); if (runner.done && !fx.busy) settled(); }
    if (world) draw(dt); raf = requestAnimationFrame(loop); }

  /* garage */
  const record = () => { $('record').textContent = played ? `${wins} of ${played} won` : ''; }, soundLabel = () => { $('sound').textContent = loud ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', loud); };
  function hero() { const c = $('heroview'), w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio || 1; if (!w || !h) return; c.width = w * d; c.height = h * d; const g = c.getContext('2d'); g.scale(d, d); Paint.sky(g, w, h, h * .84); const y = h * (w > h * 1.2 ? .9 : .84), lay = (o, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, y + o + Math.sin(x / 60) * 4); g.lineTo(w, h); g.fill(); }; lay(0, '#a5e0c2'); lay(5, '#4ba593'); lay(15, '#2a5f5c'); lay(24, '#a3513a'); lay(60, '#7a3634'); }
  function garage() { mode = 'garage'; saved = null; $('garage').hidden = false; $('fight').hidden = true; $('leave').hidden = true; const B = BOTS[cfg.bot]; $('herobot').innerHTML = Art.bot(cfg.bot); const st = (n, v) => `<div class="stat"><span>${n}</span><i><b style="width:${v}%"></b></i></div>`;
    $('about').innerHTML = `<h2>${B.name}</h2><p class="role">${B.role}</p>${st('Health', (B.hp - 70) / 45 * 100)}${st('Weight', (B.mass - .7) / .6 * 100)}${st('Aim guide', B.acc * 100)}` + B.sp.map(k => `<div class="wp">${Paint.icon(k)}<span><b>${WEAPONS[k].name}:</b> ${WEAPONS[k].text}</span></div>`).join('');
    $('picks').innerHTML = ids.map(i => `<button data-b="${i}" aria-pressed="${i === cfg.bot}">${Art.bot(i)}${BOTS[i].name}</button>`).join(''); for (const k of ['rivals', 'level', 'map']) $(k).value = cfg[k]; record(); soundLabel(); hero(); }

  /* input */
  let drag = null; cv.addEventListener('pointerdown', e => { if (mode !== 'plan' || !me().alive || !WEAPONS[sel].aim) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, fresh: true }; try { cv.setPointerCapture(e.pointerId); } catch { } e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id || mode !== 'plan') return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; turnAim(aim.x + dx, aim.y + dy); }); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { drag = null; });
  function turnAim(x, y) { const l = Math.hypot(x, y); if (l > AIM) { x *= AIM / l; y *= AIM / l; } aim = { x, y }; guide = null; }
  function choose(k) { const i = arsenal(me().id).indexOf(k); if (mode !== 'plan' || i < 0 || me().cd[i] || !me().alive) return; sel = k; guide = null; click(); dock(); hint(); }
  $('ctl').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'fire') { if (me().alive) fire(); } else choose(b.dataset.w); };
  addEventListener('keydown', e => { if (mode !== 'plan' || $('rules').open || e.ctrlKey || e.metaKey || e.altKey || /SELECT/.test(e.target.tagName)) return; const n = +e.key; if (n >= 1 && n <= 4) return choose(arsenal(me().id)[n - 1]); if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && !e.repeat) return me().alive && fire(); const l = Math.max(6, Math.hypot(aim.x, aim.y)), a = Math.atan2(aim.y, aim.x), k = { ArrowLeft: [-.025, 0], ArrowRight: [.025, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key]; if (!k || !WEAPONS[sel].aim) return; e.preventDefault(); const q = Math.max(11, Math.min(AIM, l + k[1])); turnAim(Math.cos(a + k[0]) * q, Math.sin(a + k[0]) * q); });
  $('map').innerHTML = '<option value="any">Random</option>' + MAPS.map((m, i) => `<option value="${i}">${m}</option>`).join(''); $('cratelist').innerHTML = Object.values(CRATES).map(x => `<li>${x}</li>`).join('');
  $('picks').onclick = e => { const b = e.target.closest('button'); if (!b) return; cfg.bot = b.dataset.b; store.set('cfg', cfg); click(); garage(); $('picks').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); };
  for (const k of ['rivals', 'level', 'map']) $(k).onchange = e => { cfg[k] = e.target.value; store.set('cfg', cfg); };
  $('start').onclick = $('again').onclick = () => { click(); begin(); scrollTo(0, 0); }; $('swap').onclick = $('leave').onclick = () => { garage(); scrollTo(0, 0); };
  $('sound').onclick = () => { loud = !loud; store.set('loud', loud); soundLabel(); click(); }; $('help').onclick = () => { $('rules').showModal(); $('rules').scrollTop = 0; }; $('close').onclick = () => $('rules').close();
  const ro = new ResizeObserver(() => { if (mode === 'garage') hero(); }); ro.observe($('hero'));
  const boot = d => { garage(); if (d?.saved) { Object.assign(cfg, d.cfg); open(JSON.parse(d.saved)); } }, hot = window.claude?.hot; hot?.snapshot?.(() => ({ saved, cfg })); hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
