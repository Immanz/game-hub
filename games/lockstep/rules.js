// The referee. Pure rules: no graphics, no randomness, no network.
// resolve(state, moveA, moveB) -> { state, events }. An online server can run this same file.
(function (root) {
  const MAX_ENERGY = 6, START_ENERGY = 2, REGEN = 1, HEAT_ROUND = 13;

  const MOVES = {
    jab:     { name: 'Jab',    cost: 1, dmg: 14 },
    smash:   { name: 'Smash',  cost: 3, dmg: 30 },
    block:   { name: 'Block',  cost: 0, counter: 10 },
    charge:  { name: 'Charge', cost: 0, gain: 3 },
    special: { name: 'Special', cost: 5 },
  };
  const ORDER = ['jab', 'smash', 'block', 'charge', 'special'];

  // special: dmg, guard (share of damage that gets through a Block), plus optional
  // slow (Jab interrupts it), blocks (also acts as a Block), dodge (nothing hits), drain, burn.
  const BOTS = {
    scythe:   { name: 'Scythe', armor: 100, perk: 'combo', perkName: 'Combo', perkText: 'Each Jab in a row hits 4 harder than the last, up to +8.',
                special: { name: 'Blade storm', dmg: 38, guard: .5, text: '38 damage. Block stops half.' } },
    bastion:  { name: 'Bastion', armor: 106, perk: 'repair', perkName: 'Self-repair', perkText: 'Every Block repairs 4 armor.',
                special: { name: 'Shield ram', dmg: 24, guard: .5, blocks: true, text: '24 damage while blocking. Smash breaks through.' } },
    volt:     { name: 'Volt', armor: 102, perk: 'battery', perkName: 'Big battery', perkText: 'Charge gives 4 energy instead of 3.',
                special: { name: 'Overload', dmg: 30, guard: .5, drain: 3, text: '30 damage and drains 3 energy. Block stops half.' } },
    cinder:   { name: 'Cinder', armor: 100, perk: 'burn', perkName: 'Molten hammer', perkText: 'Smash sets the target on fire: 4 damage for 2 rounds.',
                special: { name: 'Meltdown', dmg: 24, guard: 1, burn: 3, text: '24 damage and 3 rounds of fire. Ignores Block.' } },
    wraith:   { name: 'Wraith', armor: 90, perk: 'ambush', perkName: 'Ambush', perkText: '+8 damage to a bot that is charging.',
                special: { name: 'Phase strike', dmg: 26, guard: .5, dodge: true, text: 'Dodges everything and hits for 26.' } },
    longshot: { name: 'Longshot', armor: 110, perk: 'caliber', perkName: 'Heavy caliber', perkText: 'Smash hits for 38 instead of 30.',
                special: { name: 'Railgun', dmg: 50, guard: .5, slow: true, text: '50 damage, but a Jab interrupts it.' } },
  };

  const fighter = id => ({ bot: id, hp: BOTS[id].armor, en: START_ENERGY, burn: 0, combo: 0 });
  const start = (a, b) => ({ round: 1, f: [fighter(a), fighter(b)], winner: null });
  const cost = m => MOVES[m].cost;
  const legal = f => ORDER.filter(m => cost(m) <= f.en);

  function resolve(state, moveA, moveB) {
    const mv = [moveA, moveB], old = state.f, f = old.map(x => ({ ...x }));
    mv.forEach((m, i) => { if (!legal(old[i]).includes(m)) throw new Error('Illegal move: ' + m); });
    const sp = i => mv[i] === 'special' ? BOTS[f[i].bot].special : null;
    const out = [0, 1].map(() => ({ hit: 0, counter: 0, fire: 0, heat: 0, heal: 0, drained: 0,
      interrupted: false, guarding: false, broken: false, dodged: false, ignited: false }));
    f.forEach((x, i) => { x.en -= cost(mv[i]); out[i].guarding = mv[i] === 'block' || !!sp(i)?.blocks; });

    const landed = [false, false];
    for (const i of [0, 1]) {
      const j = 1 - i, me = BOTS[f[i].bot], s = sp(i), m = mv[i];
      if (m === 'block' || m === 'charge') continue;
      if ((m === 'smash' || s?.slow) && mv[j] === 'jab') { out[i].interrupted = true; continue; }
      if (sp(j)?.dodge) { out[j].dodged = true; continue; }
      let dmg = s ? s.dmg : MOVES[m].dmg;
      if (m === 'jab' && me.perk === 'combo') dmg += 4 * Math.min(2, old[i].combo);
      if (m === 'smash' && me.perk === 'caliber') dmg += 8;
      if (mv[j] === 'charge' && me.perk === 'ambush') dmg += 8;
      if (out[j].guarding) {
        if (m === 'jab') { dmg = 0; if (mv[j] === 'block') out[i].counter = MOVES.block.counter; }
        else if (m === 'smash') out[j].broken = true;
        else dmg = Math.round(dmg * s.guard);
      }
      out[j].hit = dmg; landed[i] = dmg > 0;
      if (dmg && m === 'smash' && me.perk === 'burn') out[j].ignited = 2;
      if (dmg && s?.burn) out[j].ignited = s.burn;
      if (dmg && s?.drain) out[j].drained = s.drain;
    }
    f.forEach((x, i) => {
      const o = out[i], me = BOTS[x.bot];
      if (x.burn > 0) { o.fire = 4; x.burn--; }
      if (o.ignited) x.burn = Math.max(x.burn, o.ignited);
      if (state.round >= HEAT_ROUND) o.heat = 4 * (state.round - HEAT_ROUND + 1);
      if (mv[i] === 'block' && me.perk === 'repair') o.heal = Math.min(4, me.armor - x.hp);
      x.hp = Math.max(0, x.hp + o.heal - o.hit - o.counter - o.fire - o.heat);
      let gain = REGEN + (mv[i] === 'charge' ? MOVES.charge.gain + (me.perk === 'battery' ? 1 : 0) : 0);
      x.en = Math.min(MAX_ENERGY, Math.max(0, x.en - o.drained) + gain);
      x.combo = mv[i] === 'jab' && landed[i] ? old[i].combo + 1 : 0;
    });
    const dead = f.map(x => x.hp <= 0);
    // Both down at once: whoever had more armor going into the round wins.
    const edge = old[0].hp - old[1].hp;
    const winner = dead[0] && dead[1] ? (edge > 0 ? 0 : edge < 0 ? 1 : 'draw') : dead[0] ? 1 : dead[1] ? 0 : null;
    return { state: { round: state.round + 1, f, winner }, events: { moves: mv, out } };
  }

  root.Rules = { MOVES, ORDER, BOTS, MAX_ENERGY, HEAT_ROUND, start, legal, cost, resolve };
  if (typeof module !== 'undefined') module.exports = root.Rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
