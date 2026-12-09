'use strict';
// JustForge battles: every smith leads a squad down their own battle lane. The leader is the player's
// own character; the rest are animal-folk companions (original characters) who joined by ordering a
// weapon. Each member fights with the weapon made for them: melee walk up to the nearest enemy and
// swing, archers shoot from the back. The simulation runs on the server (seeded rng) and records a
// timeline the TV and the phone play back: unit positions every FRAME seconds plus hit events.
//
// The slow build: battle 1 is you alone against two cellar rats; each order brings a companion, more
// enemies and, later, mixed waves (escorts of earlier monsters) and a boss.

// The companions, in the order they join (archers take the bow orders).
const COMPANIONS = [
  { key: 'bramble', name: 'Bramble', species: 'badger', title: 'Bramble the Badger' },
  { key: 'wren', name: 'Wren', species: 'fox', title: 'Wren the Fox', archer: true },
  { key: 'tusk', name: 'Tusk', species: 'boar', title: 'Tusk the Boar' },
  { key: 'juniper', name: 'Juniper', species: 'hare', title: 'Juniper the Hare', archer: true },
  { key: 'hollis', name: 'Hollis', species: 'bear', title: 'Hollis the Bear' },
  { key: 'pip', name: 'Pip', species: 'otter', title: 'Pip the Otter' },
  { key: 'ottilie', name: 'Ottilie', species: 'owl', title: 'Ottilie the Owl', archer: true },
];
// Who each order of the game is for: the first is your own; then one new companion per order (an
// archer for a bow, a fighter otherwise).
function orderPlan(seq, WEAPON) {
  const archers = COMPANIONS.filter((c) => c.archer), fighters = COMPANIONS.filter((c) => !c.archer);
  return seq.map((k, i) => (i === 0 ? null : (WEAPON[k].kind === 'bow' ? archers.shift() || fighters.shift() : fighters.shift() || archers.shift()) || null));
}
const FRAME = 0.25, TICK = 0.05, MAX_T = 26;
const MOVE = 1.7, EMOVE = 1.1, GAP = 1.6; // metres per second; spacing in the squad
const MELEE = 1.15; // melee reach (metres), plus weapon reach × 0.35
const ARCH = 7.5; // archer range
const round1 = (v) => Math.round(v * 10) / 10;

// members: [{ id, kind: 'you'|'ally', name, species?, w: weapon, ranged }]; mon: the wave's monster
// (MONSTERS entry); escorts: earlier monsters mixed in; stance: STANCES entry; D: difficulty.
function simulateLane({ members, mon, escorts = [], tier, stance, D, rng, monsterHp, count }) {
  const squad = members.map((m, i) => ({ ...m, x: -i * GAP, hp: 100, cd: 0.3 + rng() * 0.4, ko: null, dmg: 0, crits: 0 }));
  // the front line: melee first, archers behind
  squad.sort((a, b) => (a.ranged ? 1 : 0) - (b.ranged ? 1 : 0) || (a.kind === 'you' ? -1 : 1));
  squad.forEach((m, i) => { m.x = -i * GAP; m.slot = i; });
  const foes = [];
  const kinds = [mon].concat(escorts);
  for (let i = 0; i < count; i++) {
    const M = i === 0 && mon.boss ? mon : i < count - escorts.length ? mon : escorts[(i - (count - escorts.length)) % escorts.length];
    const boss = M.boss && i === 0, big = !!M.big;
    const hp = monsterHp * (boss ? count * 0.42 : big ? 1.4 : 1) * (M === mon ? 1 : 0.6);
    foes.push({ key: M.key, name: M.name, big, boss, x: 8 + i * (big ? 2.4 : 1.7) + rng() * 0.6, hp, hp0: hp, atk: M.atk * (1 + tier * 0.08) * D.monster * (M === mon ? 1 : 0.7), cd: 0.6 + rng() * 0.8, dead: null, speed: EMOVE * (M.key === 'wolves' ? 1.5 : M.key === 'slimes' ? 0.7 : 1) });
  }
  void kinds;
  const ev = [], frames = [];
  const snap = (t) => frames.push({ t: round1(t), s: squad.map((m) => round1(m.x)), f: foes.map((f) => round1(f.x)) });
  let t = 0, won = null;
  snap(0);
  while (t < MAX_T && won == null) {
    t += TICK;
    const alive = foes.filter((f) => f.dead == null), up = squad.filter((m) => m.ko == null);
    if (!alive.length) { won = true; break; }
    if (!up.length) { won = false; break; }
    const front = alive.reduce((a, b) => (b.x < a.x ? b : a));
    // the squad
    for (const m of up) {
      m.cd -= TICK;
      const reach = m.ranged ? ARCH : MELEE + (m.w.reach || 1) * 0.35;
      const target = m.ranged ? front : alive.filter((f) => f.x - m.x <= reach && f.x >= m.x - 0.5).sort((a, b) => a.x - b.x)[0];
      const ahead = squad.filter((o) => o.ko == null && o.slot < m.slot).reduce((a, b) => (a == null || b.x < a ? b.x : a), null);
      if (target && target.x - m.x <= reach) {
        if (m.cd <= 0) {
          m.cd = 1.15 / Math.max(0.4, m.w.speed) * (0.85 + 0.3 * rng());
          const crit = rng() < 0.05 + m.w.q / 600;
          const d = m.w.power * stance.dmg * (m.kind === 'you' ? 1.1 : 1) * (0.8 + 0.4 * rng()) * (crit ? 1.7 : 1) * (stance.key === 'counter' && target.big ? 1.15 : 1);
          target.hp -= d; m.dmg += d; if (crit) m.crits++;
          ev.push({ t: round1(t), k: m.ranged ? 'shot' : 'hit', by: m.slot, on: foes.indexOf(target), dmg: Math.round(d), crit, hp: Math.max(0, Math.round(target.hp / target.hp0 * 100)) });
          if (target.hp <= 0 && target.dead == null) { target.dead = t; ev.push({ t: round1(t + (m.ranged ? 0.35 : 0.1)), k: 'die', on: foes.indexOf(target) }); }
        }
      } else {
        // walk on, but never through the member ahead (archers hang back)
        const limit = ahead == null ? Infinity : ahead - GAP * 0.8;
        const goal = m.ranged ? front.x - ARCH * 0.85 : front.x - (MELEE * 0.8);
        if (m.x < Math.min(limit, goal)) m.x = Math.min(m.x + MOVE * TICK, limit, goal);
      }
    }
    // the monsters
    const lead = up.filter((m) => m.ko == null).reduce((a, b) => (b.x > a.x ? b : a));
    for (const f of alive) {
      if (f.dead != null) continue;
      f.cd -= TICK;
      const near = up.filter((m) => m.ko == null && f.x - m.x <= (f.big ? 1.8 : 1.3) && f.x - m.x > -0.6).sort((a, b) => b.x - a.x)[0];
      if (near) {
        if (f.cd <= 0) {
          f.cd = (f.big ? 1.6 : 1.1) * (0.8 + 0.4 * rng());
          const d = f.atk * 3.2 * stance.taken * (30 / (30 + near.w.guard)) * (0.6 + 0.8 * rng()) * (near.kind === 'you' ? 0.85 : 1);
          near.hp -= d; ev.push({ t: round1(t), k: 'bite', by: foes.indexOf(f), on: near.slot, dmg: Math.round(d), hp: Math.max(0, Math.round(near.hp)) });
          if (near.hp <= 0 && near.ko == null) { near.ko = t; ev.push({ t: round1(t + 0.1), k: 'ko', on: near.slot }); }
        }
      } else {
        const others = alive.filter((o) => o !== f && o.dead == null && o.x < f.x).reduce((a, b) => (a == null || b.x > a ? b.x : a), null);
        const stop = Math.max(lead.x + (f.big ? 1.5 : 1.0), others == null ? -Infinity : others + (f.big ? 1.6 : 1.1));
        if (f.x > stop) f.x = Math.max(stop, f.x - f.speed * TICK);
      }
    }
    if (Math.abs(t / FRAME - Math.round(t / FRAME)) < TICK / FRAME / 2) snap(t);
  }
  if (won == null) won = foes.every((f) => f.dead != null);
  snap(t);
  return {
    won, length: round1(t), frames, ev,
    squad: squad.map((m) => ({ slot: m.slot, id: m.id, kind: m.kind, name: m.name, species: m.species || null, w: m.pub, ranged: !!m.ranged, dmg: Math.round(m.dmg), ko: m.ko == null ? null : round1(m.ko), crits: m.crits })),
    foes: foes.map((f) => ({ key: f.key, name: f.name, big: f.big, boss: f.boss, dead: f.dead == null ? null : round1(f.dead) })),
    dmg: Math.round(squad.reduce((a, m) => a + m.dmg, 0)),
  };
}

module.exports = { COMPANIONS, orderPlan, simulateLane, FRAME, MAX_T };
