'use strict';
// JustForge battles: every smith leads a squad down their own battle lane, turn by turn. The leader is
// the player's own character; the rest are companions who joined by ordering a weapon. On the squad's
// turn each member in order walks up to the front enemy and strikes with the weapon made for them
// (archers shoot from where they stand); then each enemy in turn steps in and hits back. The server
// simulates it (seeded rng) and records a timeline of actions the TV and phone play back: each action
// starts at t and lands its blow at t + IMPACT.
//
// The slow build: battle 1 is you alone against two cellar rats; each order brings a companion, more
// enemies and, later, mixed waves (escorts of earlier monsters) and a boss.

const COMPANIONS = [
  { key: 'bramble', name: 'Bramble', title: 'Bramble the Squire' },
  { key: 'wren', name: 'Wren', title: 'Wren the Archer', archer: true },
  { key: 'tusk', name: 'Tusk', title: 'Tusk the Brawler' },
  { key: 'juniper', name: 'Juniper', title: 'Juniper the Scout', archer: true },
  { key: 'hollis', name: 'Hollis', title: 'Hollis the Guard' },
  { key: 'pip', name: 'Pip', title: 'Pip the Rookie' },
  { key: 'ottilie', name: 'Ottilie', title: 'Ottilie the Ranger', archer: true },
];
// Who each order of the game is for: the first is your own; then one new companion per order.
function orderPlan(seq, WEAPON) {
  const archers = COMPANIONS.filter((c) => c.archer), fighters = COMPANIONS.filter((c) => !c.archer);
  return seq.map((k, i) => (i === 0 ? null : (WEAPON[k].kind === 'bow' ? archers.shift() || fighters.shift() : fighters.shift() || archers.shift()) || null));
}
const ACT = 1.15, FOE_ACT = 0.95, IMPACT = 0.6, START = 1.8, MAX_T = 50;
const round1 = (v) => Math.round(v * 10) / 10;

// members: [{ id, kind: 'you'|'ally', name, w: weapon, pub, ranged }]; mon: the wave's monster;
// escorts: earlier monsters mixed in; stance: STANCES entry (+ key); D: difficulty.
function simulateLane({ members, mon, escorts = [], tier, stance, D, rng, count }) {
  const squad = members.slice().sort((a, b) => (a.ranged ? 1 : 0) - (b.ranged ? 1 : 0) || (a.kind === 'you' ? -1 : 1)).map((m, i) => ({ ...m, slot: i, hp: 100, dmg: 0, crits: 0, ko: null }));
  const avg = squad.reduce((a, m) => a + m.w.power, 0) / squad.length;
  const foes = [];
  for (let i = 0; i < count; i++) {
    const esc = i >= count - escorts.length, M = esc ? escorts[(i - (count - escorts.length)) % escorts.length] : mon, boss = !!(M.boss && i === 0);
    const hp = avg * (boss ? 2.2 * squad.length : M.big ? 2.6 : 1.9) * D.monster * (esc ? 0.7 : 1) * (tier === 0 ? 0.8 : 1);
    foes.push({ key: M.key, name: M.name, big: !!M.big, boss, hp, hp0: hp, dead: null, atk: (12 + tier * 2.2) * (M.big ? 1.25 : 1) * (boss ? 1.5 : 1) * D.monster * (esc ? 0.7 : 1) });
  }
  const ev = []; let t = START;
  const aliveF = () => foes.filter((f) => f.dead == null), aliveS = () => squad.filter((m) => m.ko == null);
  while (t < MAX_T && aliveF().length && aliveS().length) {
    for (const m of aliveS()) { // the squad's turn
      const target = aliveF()[0]; if (!target) break;
      const crit = rng() < 0.06 + m.w.q / 500;
      const d = m.w.power * stance.dmg * (m.kind === 'you' ? 1.1 : 1) * (0.85 + 0.3 * rng()) * (crit ? 1.7 : 1) * (stance.key === 'counter' && target.big ? 1.15 : 1);
      target.hp -= d; m.dmg += d; if (crit) m.crits++;
      ev.push({ t: round1(t), k: m.ranged ? 'shot' : 'hit', by: m.slot, on: foes.indexOf(target), dmg: Math.round(d), crit, hp: Math.max(0, Math.round(target.hp / target.hp0 * 100)) });
      if (target.hp <= 0) { target.dead = round1(t + IMPACT); ev.push({ t: target.dead, k: 'die', on: foes.indexOf(target) }); }
      t += ACT;
    }
    for (const f of aliveF()) { // the monsters' turn
      const target = aliveS()[0]; if (!target) break;
      const d = f.atk * stance.taken * (34 / (34 + target.w.guard)) * (0.75 + 0.5 * rng()) * (target.kind === 'you' ? 0.85 : 1);
      target.hp -= d;
      ev.push({ t: round1(t), k: 'bite', by: foes.indexOf(f), on: target.slot, dmg: Math.round(d), hp: Math.max(0, Math.round(target.hp)) });
      if (target.hp <= 0) { target.ko = round1(t + IMPACT); ev.push({ t: target.ko, k: 'ko', on: target.slot }); }
      t += FOE_ACT;
    }
  }
  const won = !aliveF().length;
  return {
    won, length: round1(t + 1), ev, start: START, act: ACT, foeAct: FOE_ACT, impact: IMPACT,
    squad: squad.map((m) => ({ slot: m.slot, id: m.id, kind: m.kind, name: m.name, w: m.pub, ranged: !!m.ranged, dmg: Math.round(m.dmg), ko: m.ko, crits: m.crits })),
    foes: foes.map((f) => ({ key: f.key, name: f.name, big: f.big, boss: f.boss, dead: f.dead })),
    dmg: Math.round(squad.reduce((a, m) => a + m.dmg, 0)),
  };
}

module.exports = { COMPANIONS, orderPlan, simulateLane, MAX_T, IMPACT };
