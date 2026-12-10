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
// ref: the wave's FIXED strength, { pow, guard } of a fair squad for this order (average quality in the
// material expected by then; see Forge.refFor). Monsters never scale with your own weapons, so a better
// material or a cleaner forge makes the fight easier, and skimping makes it harder.
// The wave as a whole has a budget: `hp` rounds of a fair squad's blows to beat, and `hit` HP a round
// (per member) dealt to a fair squad. The monsters split it by size (a boss takes the lion's share), so
// the monster type changes the look of a wave, not how hard it is; `ramp` sets that.
const WAVE = { hp: 4, hit: 22, boss: 3, big: 1.6, esc: 0.7 };
// Monster traits: each kind of monster is weak to some weapons and shrugs off others (vs: weapon type ->
// damage multiplier, 1 when unlisted). Each order's wave is weak to the weapon that order asks for, so
// the right weapon (and leading with the right one from your rack) matters.
const TRAITS = {
  swarm: { icon: '🐀', name: 'Swarm', about: 'Quick weapons shine (daggers, short swords, bows); heavy ones are too slow.', vs: { dagger: 1.35, shortsword: 1.2, shortbow: 1.2, longbow: 1.1, mace: 0.8, warhammer: 0.75, greatsword: 0.85 } },
  slime: { icon: '🟢', name: 'Splitting', about: 'Clean edges cut them; blunt weapons just split them in two.', vs: { shortsword: 1.3, longsword: 1.2, dagger: 1.1, greatsword: 1.1, mace: 0.7, warhammer: 0.7, shortbow: 0.8, longbow: 0.8 } },
  shielded: { icon: '🛡️', name: 'Shield wall', about: 'Axes hook their shields away; arrows thud into wood, daggers can’t get past.', vs: { axe: 1.35, warhammer: 1.15, greatsword: 1.1, dagger: 0.7, shortsword: 0.85, shortbow: 0.8, longbow: 0.85 } },
  skirmish: { icon: '💨', name: 'Skirmishers', about: 'They dart in and out of reach: bows and spears pin them down; heavy weapons swing at air.', vs: { shortbow: 1.35, longbow: 1.3, spear: 1.2, dagger: 0.8, mace: 0.8, warhammer: 0.75, greatsword: 0.85 } },
  charge: { icon: '🐺', name: 'Charging pack', about: 'Set a spear against the charge; bows thin the pack; daggers get swarmed.', vs: { spear: 1.4, longbow: 1.15, shortbow: 1.1, axe: 1.1, dagger: 0.7, shortsword: 0.85 } },
  brute: { icon: '🪨', name: 'Thick hide', about: 'Blunt blows and spear points go through; edges bounce off the hide.', vs: { mace: 1.4, warhammer: 1.35, spear: 1.25, longbow: 1.1, dagger: 0.65, shortsword: 0.75, longsword: 0.9 } },
  stone: { icon: '🗿', name: 'Living stone', about: 'Long blades pry the seams apart and hammers crack it; arrows and daggers glance off.', vs: { longsword: 1.35, warhammer: 1.35, greatsword: 1.2, mace: 1.2, axe: 1.1, dagger: 0.6, shortsword: 0.75, shortbow: 0.6, longbow: 0.65 } },
  flying: { icon: '🪽', name: 'Flying', about: 'Bows and long reach bring them down; short weapons can’t reach them.', vs: { longbow: 1.5, shortbow: 1.35, spear: 1.25, warhammer: 1.15, dagger: 0.6, shortsword: 0.7, mace: 0.75, axe: 0.75 } },
  dragon: { icon: '🔥', name: 'Dragonfire', about: 'Only great blades and long spears stand a chance; small weapons melt.', vs: { greatsword: 1.4, spear: 1.25, longbow: 1.15, warhammer: 1.1, longsword: 1.05, dagger: 0.55, shortsword: 0.65, shortbow: 0.8 } },
};
const traitVs = (M, type) => { const T = M && TRAITS[M.trait]; return (T && T.vs[type]) || 1; };
// Boss phases: below half health a boss changes the fight once ('enrage': it hits much harder;
// 'summon': it calls two of its kind to its side).
const PHASE = { enrage: { atk: 1.55, text: 'ENRAGED!' }, summon: { adds: 2, text: 'calls for help!' } };
function simulateLane({ members, mon, escorts = [], tier, stance, D, rng, count, ref }) {
  const squad = members.slice().sort((a, b) => (a.ranged ? 1 : 0) - (b.ranged ? 1 : 0) || (a.kind === 'you' ? -1 : 1)).map((m, i) => ({ ...m, slot: i, hp: 100, dmg: 0, crits: 0, ko: null }));
  const R = ref || { pow: squad.reduce((a, m) => a + m.w.power, 0) / squad.length, guard: 30, ramp: 1 };
  const ramp = R.ramp || 1, n = squad.length, foes = [];
  const kinds = []; for (let i = 0; i < count; i++) { const esc = i >= count - escorts.length, M = esc ? escorts[(i - (count - escorts.length)) % escorts.length] : mon, boss = !!(M.boss && i === 0); kinds.push({ M, esc, boss, w: (boss ? WAVE.boss : M.big ? WAVE.big : 1) * (esc ? WAVE.esc : 1) }); }
  const W = kinds.reduce((a, k) => a + k.w, 0) || 1;
  for (const { M, esc, boss, w } of kinds) {
    const hp = R.pow * n * WAVE.hp * ramp * D.monster * w / W;
    // its blows: its share of the wave's damage against a fair squad's armour; better armour takes less
    const hit = WAVE.hit * n * ramp * D.monster * w / W;
    foes.push({ key: M.key, name: M.name, big: !!M.big, boss, esc, hp, hp0: hp, dead: null, atk: hit * (34 + R.guard) / 34, M, phase: boss ? M.phase || null : null, from: 0 });
  }
  const ev = []; let t = START;
  const aliveF = () => foes.filter((f) => f.dead == null), aliveS = () => squad.filter((m) => m.ko == null);
  while (t < MAX_T && aliveF().length && aliveS().length) {
    for (const m of aliveS()) { // the squad's turn
      const target = aliveF()[0]; if (!target) break;
      const crit = rng() < 0.06 + m.w.q / 500;
      const vs = traitVs(target.M, m.w.type);
      const d = m.w.power * stance.dmg * (m.kind !== 'ally' ? 1.1 : 1) * (0.85 + 0.3 * rng()) * (crit ? 1.7 : 1) * (stance.key === 'counter' && target.big ? 1.15 : 1) * vs * (m.w.perkCrit && crit ? 1.15 : 1);
      target.hp -= d; m.dmg += d; if (crit) m.crits++;
      ev.push({ t: round1(t), k: m.ranged ? 'shot' : 'hit', by: m.slot, on: foes.indexOf(target), dmg: Math.round(d), crit, hp: Math.max(0, Math.round(target.hp / target.hp0 * 100)), ...(vs >= 1.2 ? { eff: 'strong' } : vs <= 0.8 ? { eff: 'weak' } : {}) });
      if (target.hp <= 0) { target.dead = round1(t + IMPACT); ev.push({ t: target.dead, k: 'die', on: foes.indexOf(target) }); }
      else if (target.phase && !target.phased && target.hp < target.hp0 * 0.5) { // the boss's second phase
        target.phased = true; const P = PHASE[target.phase], at = round1(t + IMPACT);
        if (P.atk) target.atk *= P.atk;
        if (P.adds) { const A = escorts[0] || target.M; for (let k = 0; k < P.adds; k++) { const hp = target.hp0 * 0.18; foes.push({ key: A.key, name: A.name, big: false, boss: false, esc: true, hp, hp0: hp, dead: null, atk: target.atk * 0.3, M: A, phase: null, from: at }); } }
        ev.push({ t: at, k: 'phase', on: foes.indexOf(target), kind: target.phase, text: `${target.name} ${P.text}`, adds: P.adds || 0 });
      }
      t += ACT;
    }
    for (const f of aliveF()) { // the monsters' turn
      const target = aliveS()[0]; if (!target) break;
      const d = f.atk * stance.taken * (34 / (34 + target.w.guard)) * (0.75 + 0.5 * rng()) * (target.kind !== 'ally' ? 0.85 : 1);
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
    foes: foes.map((f) => ({ key: f.key, name: f.name, big: f.big, boss: f.boss, dead: f.dead, ...(f.M && f.M.hue ? { hue: f.M.hue } : {}), ...(f.from ? { from: f.from } : {}) })),
    dmg: Math.round(squad.reduce((a, m) => a + m.dmg, 0)),
  };
}

module.exports = { COMPANIONS, orderPlan, simulateLane, MAX_T, IMPACT, WAVE, TRAITS, PHASE, traitVs };
