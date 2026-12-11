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
// Spirit weapons: a Masterwork awakens a random elemental spirit (forge.js finish). Every spirit weapon
// hits harder (power ×1.15, set when it awakens); each element adds its own effect in battle, played
// back on the TV as 'elem' events: { t, el, on (a foe, or a squad slot with ally: true), dmg | heal, txt }.
// w: how often it awakens (the stronger spirits are rarer). The Null Spirit is mythic: 1 Masterwork in
// 100, it turns the weapon black with dark lightning and multiplies it (power ×6, guard ×3, speed ×1.2);
// in battle every strike tears through the whole wave and can unmake a monster outright.
const SPIRITS = {
  fire: { name: 'Ember Spirit', icon: '🔥', color: '#ff6a2a', w: 22, about: 'Sets foes ablaze: every hit burns for a third more.' },
  water: { name: 'Tide Spirit', icon: '🌊', color: '#3aa0ff', w: 22, about: 'Every hit washes back over the wielder, healing them.' },
  rock: { name: 'Stone Spirit', icon: '🪨', color: '#c8955a', w: 18, about: 'Much tougher guard, and hits can stun a foe.' },
  wind: { name: 'Gale Spirit', icon: '🌪️', color: '#b8ffd8', w: 16, about: 'Fast as the wind: often strikes twice.' },
  ice: { name: 'Frost Spirit', icon: '❄️', color: '#bff4ff', w: 12, about: 'Hits chill a foe: its next blow is half as hard.' },
  lightning: { name: 'Storm Spirit', icon: '⚡', color: '#8fd8ff', w: 10, about: 'Lightning arcs from each hit into the next foe.' },
  nature: { name: 'Grove Spirit', icon: '🌿', color: '#6adf5a', w: 10, about: 'Every hit heals the whole squad a little.' },
  shadow: { name: 'Shade Spirit', icon: '🌑', color: '#a77aff', w: 6, about: 'Strikes from the dark: more and deadlier crits.' },
  light: { name: 'Dawn Spirit', icon: '✨', color: '#fff0a0', w: 6, about: 'Holy light: hits big monsters and bosses much harder.' },
  null: { name: 'Null Spirit', icon: '🕳️', color: '#8a4dff', mythic: true, about: 'MYTHIC. Power ×6. Every strike tears through the whole wave with dark lightning and can unmake a monster.' },
};
const SPIRIT_KEYS = Object.keys(SPIRITS);
const SPIRIT_POWER = 1.15, ROCK_GUARD = 1.4;
const AWAKEN = 0.6, NULL_CHANCE = 0.01, NULL_MULT = { power: 6, guard: 3, speed: 1.2 };
// Which spirit a new Masterwork awakens (null: it stays a plain Masterwork). rng: the room's.
function rollSpirit(rng) {
  if (rng() < NULL_CHANCE) return 'null';
  if (rng() >= AWAKEN) return null;
  const pool = SPIRIT_KEYS.filter((k) => !SPIRITS[k].mythic), tot = pool.reduce((a, k) => a + SPIRITS[k].w, 0);
  let r = rng() * tot; for (const k of pool) { r -= SPIRITS[k].w; if (r < 0) return k; } return pool[0];
}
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
  const pct = (f) => Math.max(0, Math.round(f.hp / f.hp0 * 100));
  // damage to a monster landing at `at`: it may fall, or a boss may change phase
  const hurtFoe = (target, d, at) => {
    target.hp -= d;
    if (target.hp <= 0) { target.dead = round1(at); ev.push({ t: target.dead, k: 'die', on: foes.indexOf(target) }); }
    else if (target.phase && !target.phased && target.hp < target.hp0 * 0.5) { // the boss's second phase
      target.phased = true; const P = PHASE[target.phase]; at = round1(at);
      if (P.atk) target.atk *= P.atk;
      if (P.adds) { const A = escorts[0] || target.M; for (let k = 0; k < P.adds; k++) { const hp = target.hp0 * 0.18; foes.push({ key: A.key, name: A.name, big: false, boss: false, esc: true, hp, hp0: hp, dead: null, atk: target.atk * 0.3, M: A, phase: null, from: at }); } }
      ev.push({ t: at, k: 'phase', on: foes.indexOf(target), kind: target.phase, text: `${target.name} ${P.text}`, adds: P.adds || 0 });
    }
  };
  // a spirit weapon's element, just after its blow lands (at te)
  function spiritFx(m, sp, target, d, te) {
    const elem = (o) => ev.push({ t: round1(te), k: 'elem', el: sp, by: m.slot, ...o });
    const extra = (f, dd, txt) => { if (f.dead != null) return; m.dmg += dd; const i = foes.indexOf(f); hurtFoe(f, dd, te); elem({ on: i, dmg: Math.round(dd), hp: pct(f), ...(txt ? { txt } : {}) }); };
    if (sp === 'fire') extra(target, d * 0.33, 'BURN');
    else if (sp === 'lightning') { const next = aliveF().find((f) => f !== target && !(f.from && f.from > te)); if (next) extra(next, d * 0.5, 'ZAP'); else if (target.dead == null) extra(target, d * 0.25, 'ZAP'); }
    else if (sp === 'wind') { if (target.dead == null && rng() < 0.35) extra(target, d * 0.6, 'TWICE!'); }
    else if (sp === 'rock') { if (target.dead == null && rng() < 0.25) { target.stun = true; elem({ on: foes.indexOf(target), txt: 'STUNNED' }); } }
    else if (sp === 'ice') { if (target.dead == null) { target.chill = true; elem({ on: foes.indexOf(target), txt: 'CHILLED' }); } }
    else if (sp === 'water') { m.hp = Math.min(100, m.hp + 8); elem({ ally: true, on: m.slot, heal: 8, hps: [[m.slot, Math.round(m.hp)]] }); }
    else if (sp === 'null') { // Void Rend: dark lightning through every other monster; a non-boss may be unmade
      for (const f of aliveF().filter((x) => x !== target && !(x.from && x.from > te))) extra(f, d * 0.6, 'VOID');
      if (target.dead == null && !target.boss && rng() < 0.2) extra(target, target.hp + 1, 'UNMADE');
    }
    else if (sp === 'nature') { const hs = aliveS().map((s) => { s.hp = Math.min(100, s.hp + 4); return [s.slot, Math.round(s.hp)]; }); elem({ ally: true, all: true, on: m.slot, heal: 4, hps: hs }); }
  }
  while (t < MAX_T && aliveF().length && aliveS().length) {
    for (const m of aliveS()) { // the squad's turn
      const target = aliveF()[0]; if (!target) break;
      const sp = m.w.spirit ? m.w.spirit.key || m.w.spirit : null;
      const crit = rng() < 0.06 + m.w.q / 500 + (sp === 'shadow' ? 0.15 : 0);
      const vs = traitVs(target.M, m.w.type);
      const d = m.w.power * stance.dmg * (m.kind !== 'ally' ? 1.1 : 1) * (0.85 + 0.3 * rng()) * (crit ? (sp === 'shadow' ? 2.1 : 1.7) : 1) * (stance.key === 'counter' && target.big ? 1.15 : 1) * vs * (m.w.perkCrit && crit ? 1.15 : 1) * (sp === 'light' && (target.big || target.boss) ? 1.4 : 1);
      m.dmg += d; if (crit) m.crits++;
      ev.push({ t: round1(t), k: m.ranged ? 'shot' : 'hit', by: m.slot, on: foes.indexOf(target), dmg: Math.round(d), crit, hp: Math.max(0, Math.round((target.hp - d) / target.hp0 * 100)), ...(vs >= 1.2 ? { eff: 'strong' } : vs <= 0.8 ? { eff: 'weak' } : {}), ...(sp ? { el: sp } : {}) });
      hurtFoe(target, d, t + IMPACT);
      if (sp && SPIRITS[sp]) spiritFx(m, sp, target, d, t + IMPACT + 0.3);
      t += ACT;
    }
    for (const f of aliveF()) { // the monsters' turn
      const target = aliveS()[0]; if (!target) break;
      if (f.stun) { f.stun = false; ev.push({ t: round1(t), k: 'elem', el: 'rock', on: foes.indexOf(f), txt: 'STUNNED', skip: true }); t += FOE_ACT * 0.5; continue; } // a Stone Spirit's stun: it loses its turn
      const d = f.atk * stance.taken * (34 / (34 + target.w.guard)) * (0.75 + 0.5 * rng()) * (target.kind !== 'ally' ? 0.85 : 1) * (f.chill ? 0.5 : 1);
      f.chill = false;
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

module.exports = { COMPANIONS, orderPlan, simulateLane, MAX_T, IMPACT, WAVE, TRAITS, PHASE, traitVs, SPIRITS, SPIRIT_KEYS, SPIRIT_POWER, ROCK_GUARD, AWAKEN, NULL_CHANCE, NULL_MULT, rollSpirit };
