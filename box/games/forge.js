'use strict';
// JustForge: everyone runs a smithy on Forge Row (the big screen) and forges a set of weapons
// on their phone, each order harder than the last: Dagger → Short Sword → Shortbow → … → Greatsword.
// Metal weapons go through Smelt, Pour, Hammer, Quench and Grind; bows through Carve, Bend and String;
// then everything is Assembled (grip, gem, paint, a name). The steps' scores make its quality; the
// ore (or wood) makes its strength. The slow build: the first orders use fewer steps, and each new
// step is shown on the phone the first time a player meets it (`learn`).
// Each order is for you or for an animal-folk companion who then joins your squad. After each order
// your squad (you lead it as your own character) marches down its battle lane: each member walks up
// and fights with the weapon you made for them (box/games/forge-battle.js); at the end the Grand Tournament pits the smiths against each other
// (a bracket of duels, a royale first in big rooms; a solo smith climbs a ladder of champions).
// The phones choose a stance before each fight (Aggressive / Defensive / Counter) and bet on duels.
//
// Rules decisions (all original):
// - Scores come from the phone's mini-games, so the server clamps them (0–100) and refuses a step
//   finished faster than it can be played (STEP_INFO.min). Tools only make a mini-game easier on
//   the phone; they never change the score cap.
// - A weapon not finished when the forge closes is finished for you: every missing step scores
//   LATE_SCORE. Players who finish early do odd jobs (horseshoes) for coins.
// - Fights are simulated on the server from the room's seeded rng, then played back on the TV.
const PF = require('../party-fit');
const BT = require('./forge-battle');
const opt = (pairs) => pairs.map(([value, label]) => ({ value, label }));

// ---------------- the weapons (in forging order) ----------------
// kind: 'metal' (forged) or 'bow' (carved). parts: moulds to pour (metal). base: power at full quality
// in the cheapest material; speed: attack rate; ranged: fights from the back line.
const WEAPONS = [
  { key: 'dagger', name: 'Dagger', icon: '🗡️', kind: 'metal', parts: ['blade'], base: 10, speed: 1.35, reach: 0.6 },
  { key: 'shortsword', name: 'Short Sword', icon: '⚔️', kind: 'metal', parts: ['blade', 'guard'], base: 16, speed: 1.2, reach: 0.8 },
  { key: 'axe', name: 'Hand Axe', icon: '🪓', kind: 'metal', parts: ['head', 'haft'], base: 24, speed: 1.0, reach: 0.8 },
  { key: 'shortbow', name: 'Shortbow', icon: '🏹', kind: 'bow', parts: ['limbs'], base: 28, speed: 1.1, reach: 4, ranged: true },
  { key: 'spear', name: 'Spear', icon: '🔱', kind: 'metal', parts: ['head', 'shaft'], base: 32, speed: 1.05, reach: 1.4 },
  { key: 'mace', name: 'Flanged Mace', icon: '🏏', kind: 'metal', parts: ['head', 'handle'], base: 42, speed: 0.9, reach: 0.9 },
  { key: 'longsword', name: 'Longsword', icon: '🗡️', kind: 'metal', parts: ['blade', 'guard', 'pommel'], base: 54, speed: 1.0, reach: 1.1 },
  { key: 'longbow', name: 'Longbow', icon: '🏹', kind: 'bow', parts: ['limbs'], base: 62, speed: 0.9, reach: 5, ranged: true },
  { key: 'warhammer', name: 'Warhammer', icon: '🔨', kind: 'metal', parts: ['head', 'spike', 'handle'], base: 68, speed: 0.8, reach: 1.0 },
  { key: 'greatsword', name: 'Greatsword', icon: '⚔️', kind: 'metal', parts: ['blade', 'guard', 'pommel'], base: 85, speed: 0.85, reach: 1.3 },
];
const WEAPON = Object.fromEntries(WEAPONS.map((w) => [w.key, w]));
// Which weapons a game of N orders forges (each stronger than the last; always ends on something big).
const TIER_SETS = { 3: ['dagger', 'shortbow', 'longsword'], 5: ['dagger', 'shortsword', 'shortbow', 'longsword', 'greatsword'], 8: ['dagger', 'shortsword', 'axe', 'shortbow', 'spear', 'longsword', 'longbow', 'greatsword'] };
// The monster wave each weapon meets in the Arena.
const MONSTERS = {
  dagger: { key: 'rats', name: 'Cellar Rats', icon: '🐀', atk: 3 },
  shortsword: { key: 'slimes', name: 'Bog Slimes', icon: '🟢', atk: 4 },
  axe: { key: 'goblins', name: 'Goblin Raiders', icon: '👺', atk: 5 },
  shortbow: { key: 'goblins', name: 'Goblin Raiders', icon: '👺', atk: 5 },
  spear: { key: 'wolves', name: 'Ash Wolves', icon: '🐺', atk: 6 },
  mace: { key: 'trolls', name: 'Bridge Trolls', icon: '👹', atk: 7, big: true },
  longsword: { key: 'golems', name: 'Cinder Golems', icon: '🗿', atk: 8, big: true },
  longbow: { key: 'wyverns', name: 'Storm Wyverns', icon: '🐉', atk: 9, big: true },
  warhammer: { key: 'wyverns', name: 'Storm Wyverns', icon: '🐉', atk: 9, big: true },
  greatsword: { key: 'dragon', name: 'Old Emberjaw', icon: '🐲', atk: 10, big: true, boss: true },
};
// Materials: mult scales power and guard. The first of each is free and endless.
const ORES = {
  copper: { name: 'Copper', mult: 1.0, cost: 0, color: '#d9824a' },
  bronze: { name: 'Bronze', mult: 1.15, cost: 15, color: '#c99a3e' },
  iron: { name: 'Iron', mult: 1.3, cost: 30, color: '#9aa3ad' },
  steel: { name: 'Steel', mult: 1.5, cost: 55, color: '#cfd8e3' },
  starsteel: { name: 'Starsteel', mult: 1.75, cost: 90, color: '#8fb8ff' },
  emberglass: { name: 'Emberglass', mult: 2.0, cost: 140, color: '#ff6a3d' },
};
const WOODS = {
  pine: { name: 'Pine', mult: 1.0, cost: 0, color: '#e2c08a' },
  ash: { name: 'Ash', mult: 1.15, cost: 15, color: '#d8b27a' },
  yew: { name: 'Yew', mult: 1.3, cost: 30, color: '#c9803f' },
  ironwood: { name: 'Ironwood', mult: 1.5, cost: 55, color: '#7a5236' },
  elderheart: { name: 'Elderheart', mult: 1.75, cost: 90, color: '#9a3f5a' },
  sunwood: { name: 'Sunwood', mult: 2.0, cost: 140, color: '#f0b030' },
};
const ORE_KEYS = Object.keys(ORES);
const matsFor = (kind) => (kind === 'bow' ? WOODS : ORES);
const MAT = { ...ORES, ...WOODS };
// Tools: 3 levels each; the phone's mini-game gets easier (wider zones, slower cooling…).
const TOOLS = {
  bellows: { name: 'Big Bellows', icon: '🪗', step: 'smelt', about: 'A wider sweet spot in the furnace.' },
  ladle: { name: 'Steady Ladle', icon: '🥄', step: 'pour', about: 'The metal pours slower: easier to stop on the line.' },
  hammer: { name: 'Balanced Hammer', icon: '🔨', step: 'hammer', about: 'A bigger window for every strike.' },
  tongs: { name: 'Long Tongs', icon: '🥢', step: 'quench', about: 'The metal cools slower: easier to catch the glow.' },
  whetstone: { name: 'Fine Whetstone', icon: '🪨', step: 'grind', about: 'A wider edge to follow on the wheel.' },
  drawknife: { name: 'Sharp Drawknife', icon: '🔪', step: 'carve', about: 'Carving follows the line more easily.' },
  jig: { name: 'Bending Jig', icon: '🪵', step: 'bend', about: 'A wider safe zone before the stave cracks.' },
  wax: { name: 'String Wax', icon: '🕯️', step: 'string', about: 'The string pulls smoother: easier to hold the mark.' },
};
const TOOL_COST = [25, 60, 120];
const GEMS = {
  ruby: { name: 'Ruby', icon: '🔴', cost: 35, about: '+15% power' },
  sapphire: { name: 'Sapphire', icon: '🔵', cost: 35, about: '+25% guard' },
  emerald: { name: 'Emerald', icon: '🟢', cost: 35, about: '+15% speed' },
};
// Paint for the assembled weapon (free): the wrap, the guard and the trim.
const PAINTS = { natural: '#8a5a32', crimson: '#c0283c', royal: '#2a5ad8', forest: '#2f8a4a', gold: '#e0a92a', night: '#2a2238', snow: '#e8eef4' };
const GRIPS = {
  leather: { name: 'Leather wrap', about: '+10% guard' },
  wire: { name: 'Wire wrap', about: '+8% power' },
  silk: { name: 'Silk cord', about: '+8% speed' },
};
// Crafting steps: their share of quality (normalised over the steps a weapon has), the least time a
// phone needs to play them, and what they teach.
const STEP_INFO = {
  smelt: { icon: '🔥', name: 'Smelt', w: 0.2, min: 4000, about: 'Pump the bellows: keep the heat in the glow.' },
  pour: { icon: '🫗', name: 'Pour', w: 0.15, min: 1500, about: 'Pull the chain to tip the crucible. Fill the mould to the line.' },
  hammer: { icon: '🔨', name: 'Hammer', w: 0.3, min: 4000, about: 'Strike each glowing spot as the ring closes.' },
  quench: { icon: '🌊', name: 'Quench', w: 0.15, min: 2000, about: 'Drag it into the water at just the right glow.' },
  grind: { icon: '⚙️', name: 'Grind', w: 0.2, min: 3500, about: 'Hold the edge to the wheel and follow the line.' },
  carve: { icon: '🪚', name: 'Carve', w: 0.35, min: 3500, about: 'Draw the knife along the line of the stave.' },
  bend: { icon: '🌙', name: 'Bend', w: 0.3, min: 2500, about: 'Pull the stave into the jig. Stop before it cracks!' },
  string: { icon: '🧵', name: 'String', w: 0.35, min: 2500, about: 'Draw the string back to the mark and hold it there.' },
  assemble: { icon: '🛠️', name: 'Assemble', w: 0, min: 0, about: 'Put it together: grip, gem, paint and a name.' },
};
const ALL_STEPS = { metal: ['smelt', 'pour', 'hammer', 'quench', 'grind', 'assemble'], bow: ['carve', 'bend', 'string', 'assemble'] };
// The slow build: the first metal order skips Quench and Grind, the second skips Grind.
function stepsFor(type, order) {
  const W = WEAPON[type];
  if (W.kind === 'bow') return ALL_STEPS.bow.slice();
  return ALL_STEPS.metal.filter((k) => !(order === 0 && (k === 'quench' || k === 'grind')) && !(order === 1 && k === 'grind'));
}
const STEPS = ALL_STEPS.metal; // kept for older screens
const LATE_SCORE = 20;
const STANCES = {
  aggressive: { icon: '⚔️', name: 'Aggressive', dmg: 1.3, taken: 1.35, about: 'Hit harder, get hit harder. Beats Defensive.' },
  defensive: { icon: '🛡️', name: 'Defensive', dmg: 0.8, taken: 0.55, about: 'Turtle up and outlast. Beats Counter.' },
  counter: { icon: '🔄', name: 'Counter', dmg: 1.1, taken: 0.9, about: 'Punish their attack. Beats Aggressive. Good against big monsters.' },
};
const BEATS = { aggressive: 'defensive', defensive: 'counter', counter: 'aggressive' };
// In a duel the triangle decides more than raw numbers: the stance that wins it hits EDGE harder,
// the one that loses it hits SOFT softer (the siege uses STANCES' own dmg/taken).
const DUEL_STANCE = { aggressive: { dmg: 1.2, taken: 1.2 }, defensive: { dmg: 0.85, taken: 0.8 }, counter: { dmg: 1.0, taken: 1.0 } };
const EDGE = 1.35, SOFT = 0.8;
const JOB = { min: 3000, max: 10, cap: 6 }; // odd jobs: coins = score / 10 (max 10), up to 6 a tier
const START_COINS = 20;
const SHOP_TIER = 2; // the shop (tools, gems, better ores and woods) opens with the third order (the slow build)
// Solo Grand Tournament: a ladder of champions (power is a share of the player's own best).
const CHAMPIONS = [
  { name: 'Brann the Rust', icon: '🧔', share: 0.7, speed: 1.0, look: { body: 'male', skin: '#d9a273', hair: 'messy', hairColor: '#8a3b1d', color: '#7a4a2a', outfit: 'overalls', expression: 'grin' } },
  { name: 'Lady Vex', icon: '🦹', share: 0.88, speed: 1.15, look: { body: 'female', skin: '#f3c9a0', hair: 'ponytail', hairColor: '#241b18', color: '#6a2a8a', outfit: 'jacket', expression: 'smirk' } },
  { name: 'The Iron Warden', icon: '🛡️', share: 1.02, speed: 0.9, look: { body: 'male', skin: '#b07a4f', hair: 'buzzCut', hairColor: '#241b18', color: '#4a5560', outfit: 'jacket', expression: 'serious' } },
];

// Timings (ms).
const CALL_MS = 15000, ARENA_MS = 32000, RESULTS_MS = 9000, DUEL_CALL_MS = 12000, DUEL_MS = 16000, ROYALE_MS = 22000, TOURNEY_CALL_MS = 20000, EARLY_END_MS = 3000;
const SIEGE_TICK = 0.5, SIEGE_MAX = 28; // seconds of simulated fight (played back over ARENA_MS)
const DUEL_TICK = 0.25, DUEL_MAX = 14;
const DIFF = { easy: { monster: 0.85, zone: 1.3 }, medium: { monster: 1, zone: 1 }, hard: { monster: 1.15, zone: 0.75 } };

const fields = [
  { key: 'tiers', label: 'Weapons to forge', options: opt([[3, '3 weapons (short)'], [5, '5 weapons'], [8, '8 weapons (epic)']]) },
  { key: 'forgeTime', label: 'Forge time per weapon', options: opt([[120, '2 minutes'], [180, '3 minutes'], [240, '4 minutes']]) },
  { key: 'difficulty', label: 'Difficulty', options: opt([['easy', '🟢 Easy'], ['medium', '🟡 Medium'], ['hard', '🔴 Hard']]) },
  { key: 'tourney', label: 'Grand Tournament', options: opt([[true, 'On (the finale)'], [false, 'Off']]) },
  { key: 'bets', label: 'Betting on duels', options: opt([[true, 'On'], [false, 'Off']]) },
];
const defaults = { tiers: 5, forgeTime: 180, difficulty: 'medium', tourney: true, bets: true };
const minutesOf = (s, players = 6) => 1 + s.tiers * (s.forgeTime / 60 + (CALL_MS + ARENA_MS + RESULTS_MS) / 60000) + (s.tourney ? (TOURNEY_CALL_MS + Math.ceil(Math.log2(Math.max(2, Math.min(16, players)))) * (DUEL_CALL_MS + DUEL_MS) + (players > 16 ? ROYALE_MS : 0)) / 60000 + 0.5 : 0);
const partyFit = ({ players = 6, minutes: M, difficulty }) => {
  const { tiers, forgeTime } = PF.best({ tiers: [3, 5, 8], forgeTime: [120, 180, 240] }, (s) => minutesOf({ ...s, tourney: true }, players), M);
  return { ...(difficulty ? { difficulty } : {}), tiers, forgeTime, tourney: true };
};

// Own keys only (a phone can send '__proto__').
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round1 = (v) => Math.round(v * 10) / 10;
const cleanName = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);

class Forge {
  constructor(room, s) {
    this.room = room; this.s = { ...defaults, ...s };
    this.phase = 'forge'; this.tier = -1; this.endsAt = 0; this.timer = null; this.smiths = new Map();
    this.siege = null; this.tour = null; this.ticker = []; this.awards = null; this.seq = 0; this.earlyAt = 0;
    this.plan = BT.orderPlan(this.seqList, WEAPON); // who each order is for (null = you)
  }
  orderFor(t) { return this.plan[clamp(t, 0, this.plan.length - 1)] || null; }
  // Your squad at order t: you, plus every companion whose order came up so far.
  squadAt(t) { return this.plan.slice(1, t + 1).filter(Boolean); }
  get seqList() { return TIER_SETS[this.s.tiers] || TIER_SETS[5]; }
  weaponAt(t) { return WEAPON[this.seqList[clamp(t, 0, this.seqList.length - 1)]]; }
  monsterFor(t) { return MONSTERS[this.seqList[clamp(t, 0, this.seqList.length - 1)]]; }
  diff() { return DIFF[this.s.difficulty] || DIFF.medium; }
  setTimer(ms, fn) { this.room.cancel(this.timer); this.endsAt = this.room.now() + ms; this.timer = this.room.after(ms, fn); }
  say(text) { this.ticker.unshift({ id: ++this.seq, text }); if (this.ticker.length > 8) this.ticker.pop(); }
  live() { return this.room.list().filter((p) => this.smiths.has(p.id)); }
  pickRand(arr) { return arr[Math.floor(this.room.rng() * arr.length)]; }
  smith(p) {
    let f = this.smiths.get(p.id);
    if (!f) {
      f = { coins: START_COINS, points: 0, rack: [], cur: null, tools: Object.fromEntries(Object.keys(TOOLS).map((k) => [k, 0])), gems: { ruby: 0, sapphire: 0, emerald: 0 },
        jobs: 0, job: null, learned: new Set(), stance: 'aggressive', mvp: null, bet: null, pick: null, last: null, stats: { craft: 0, arena: 0, tourney: 0, dmg: 0, best: 0, perfect: 0 } };
      this.smiths.set(p.id, f);
      if (this.phase === 'forge' && this.tier >= 0) this.newOrder(p.id, f);
    }
    return f;
  }
  start() { for (const p of this.room.list()) this.smith(p); this.nextTier(); }
  joined(p) { this.smith(p); }
  left() { this.checkEarly(); }

  // ---------------- forging ----------------
  newOrder(id, f) {
    const W = this.weaponAt(this.tier);
    const steps = stepsFor(W.key, this.tier);
    const who = this.orderFor(this.tier);
    f.cur = { tier: this.tier, for: who ? who.key : 'you', type: W.key, kind: W.kind, steps, step: steps[0], mat: null, at: 0, began: false, scores: {}, pours: [] };
    f.jobs = 0; f.job = null;
    const p = this.room.get(id); if (p && p.bot) this.botForge(id);
  }
  nextTier() {
    this.tier++;
    if (this.tier >= this.seqList.length) return this.s.tourney ? this.startTourney() : this.end();
    this.phase = 'forge'; this.siege = null; this.earlyAt = 0;
    for (const p of this.room.list()) { const f = this.smith(p); this.newOrder(p.id, f); }
    const W = this.weaponAt(this.tier), who = this.orderFor(this.tier);
    this.say(who ? `📜 ${who.title} needs a ${W.name}!` : `📜 Your first order: a ${W.name} for yourself. Fire up the forges!`);
    this.room.fx('order', { tier: this.tier, weapon: W.key });
    this.setTimer(this.s.forgeTime * 1000, () => this.closeForge());
  }
  act(p, m) {
    if (!m || typeof m !== 'object') return { ok: false, error: 'Unknown move.' };
    const f = this.smith(p), now = this.room.now();
    switch (m.op) {
      case 'begin': return this.begin(f, m, now);
      case 'score': return this.score(f, m, now);
      case 'assemble': return this.assemble(p, f, m);
      case 'buy': return this.buy(f, m);
      case 'jobStart': {
        if (this.phase !== 'forge' || !f.cur || f.cur.step !== 'done') return { ok: false, error: 'Finish your weapon first.' };
        if (f.jobs >= JOB.cap) return { ok: false, error: 'No more odd jobs this round.' };
        f.job = { at: now }; return { ok: true };
      }
      case 'job': {
        if (this.phase !== 'forge' || !f.job) return { ok: false, error: 'No odd job going.' };
        const ms = now - f.job.at; f.job = null;
        if (ms < JOB.min) return { ok: false, error: 'Too quick!' };
        const sc = clamp(Math.floor(Number(m.score) || 0), 0, 100), coins = Math.min(JOB.max, Math.round(sc / 10));
        f.jobs++; f.coins += coins; return { ok: true, coins };
      }
      case 'stance': {
        if (!['call', 'duelCall', 'tourneyCall'].includes(this.phase)) return { ok: false, error: 'Pick a stance before a fight.' };
        if (!has(STANCES, m.v)) return { ok: false, error: 'Pick a stance.' };
        f.stance = m.v; return { ok: true };
      }
      case 'mvp': {
        if (this.phase !== 'call') return { ok: false, error: 'Not now.' };
        if (typeof m.id !== 'string' || m.id === p.id || !this.smiths.has(m.id) || !this.room.get(m.id)) return { ok: false, error: 'Pick another smith.' };
        f.mvp = m.id; return { ok: true };
      }
      case 'bet': {
        if (this.phase !== 'duelCall' || !this.s.bets) return { ok: false, error: 'Betting is closed.' };
        const T = this.tour, R = (T && T.round) || [];
        if (R.some((x) => x.a === p.id || x.b === p.id)) return { ok: false, error: 'You’re fighting: focus!' };
        if (typeof m.id !== 'string' || !this.smiths.has(m.id) || !R.some((x) => !x.bye && (x.a === m.id || x.b === m.id))) return { ok: false, error: 'Bet on a fighter in this round.' };
        f.bet = m.id; return { ok: true };
      }
      case 'pick': {
        if (this.phase !== 'tourneyCall') return { ok: false, error: 'Not now.' };
        const w = f.rack.find((x) => x.id === m.id); if (!w) return { ok: false, error: 'Pick one of your weapons.' };
        f.pick = w.id; return { ok: true };
      }
      default: return { ok: false, error: 'Unknown move.' };
    }
  }
  begin(f, m, now) {
    if (this.phase !== 'forge') return { ok: false, error: 'The forge is closed right now.' };
    const c = f.cur; if (!c || c.step === 'done') return { ok: false, error: 'Nothing to forge.' };
    if (m.step !== c.step || c.step === 'assemble') return { ok: false, error: 'That’s not the next step.' };
    if (c.step === c.steps[0] && !c.mat) {
      const mats = matsFor(c.kind);
      if (!has(mats, m.mat)) return { ok: false, error: c.kind === 'bow' ? 'Pick a wood.' : 'Pick an ore.' };
      const ore = mats[m.mat];
      if (ore.cost > 0 && this.tier < SHOP_TIER) return { ok: false, error: 'Better materials come with the shop, from the third order.' };
      if (f.coins < ore.cost) return { ok: false, error: 'Not enough coins for that ore.' };
      f.coins -= ore.cost; c.mat = m.mat;
    }
    c.at = now; c.began = true; return { ok: true, step: c.step };
  }
  score(f, m, now) {
    if (this.phase !== 'forge') return { ok: false, error: 'The forge is closed right now.' };
    const c = f.cur; if (!c || !c.began || m.step !== c.step) return { ok: false, error: 'Start the step first.' };
    if (now - c.at < STEP_INFO[c.step].min) return { ok: false, error: 'Too quick! Play it properly.' };
    const sc = clamp(Math.floor(Number(m.score)), 0, 100); if (!Number.isFinite(sc)) return { ok: false, error: 'Bad score.' };
    c.began = false;
    if (c.step === 'pour') {
      c.pours.push(sc);
      const W = WEAPON[c.type];
      if (c.pours.length < W.parts.length) return { ok: true, part: c.pours.length, of: W.parts.length, score: sc };
      c.scores.pour = Math.round(c.pours.reduce((a, b) => a + b, 0) / c.pours.length);
    } else c.scores[c.step] = sc;
    if (sc >= 95) f.stats.perfect++;
    f.learned.add(c.step);
    c.step = c.steps[c.steps.indexOf(c.step) + 1];
    return { ok: true, score: sc, next: c.step };
  }
  assemble(p, f, m) {
    if (this.phase !== 'forge') return { ok: false, error: 'The forge is closed right now.' };
    const c = f.cur; if (!c || c.step !== 'assemble') return { ok: false, error: 'Not ready to assemble yet.' };
    const paint = m.paint == null || m.paint === '' ? 'natural' : m.paint; if (!has(PAINTS, paint)) return { ok: false, error: 'Pick a paint.' };
    if (!has(GRIPS, m.grip)) return { ok: false, error: 'Pick a grip.' };
    const gem = m.gem == null || m.gem === '' ? null : m.gem;
    if (gem != null && (!has(GEMS, gem) || !(f.gems[gem] > 0))) return { ok: false, error: 'You don’t have that gem.' };
    let name = cleanName(m.name); if (name) name = this.room.cleanText(name);
    f.learned.add('assemble');
    const w = this.finish(p.id, f, { grip: m.grip, gem, name, paint });
    return { ok: true, weapon: this.pubWeapon(w) };
  }
  buy(f, m) {
    if (this.phase === 'arena' || this.phase === 'duel' || this.phase === 'royale' || this.phase === 'over') return { ok: false, error: 'The shop is closed right now.' };
    if (this.tier < SHOP_TIER && this.phase === 'forge') return { ok: false, error: 'The shop opens with the third order.' };
    if (m.kind === 'tool') {
      if (!has(TOOLS, m.key)) return { ok: false, error: 'Unknown tool.' };
      const lv = f.tools[m.key]; if (lv >= TOOL_COST.length) return { ok: false, error: 'That tool is maxed out.' };
      if (f.coins < TOOL_COST[lv]) return { ok: false, error: 'Not enough coins.' };
      f.coins -= TOOL_COST[lv]; f.tools[m.key] = lv + 1; return { ok: true };
    }
    if (m.kind === 'gem') {
      if (!has(GEMS, m.key)) return { ok: false, error: 'Unknown gem.' };
      const G = GEMS[m.key];
      if (f.gems[m.key] >= 3) return { ok: false, error: 'Your pouch holds 3 of each.' };
      if (f.coins < G.cost) return { ok: false, error: 'Not enough coins.' };
      f.coins -= G.cost; f.gems[m.key]++; return { ok: true };
    }
    return { ok: false, error: 'Unknown item.' };
  }
  // Quality, power, speed and guard from the step scores, the material, the grip and the gem.
  static make(type, mat, scores, grip, gem) {
    const W = WEAPON[type], m = MAT[mat] || (W.kind === 'bow' ? WOODS.pine : ORES.copper);
    const keys = Object.keys(scores).filter((k) => STEP_INFO[k] && STEP_INFO[k].w > 0);
    const wsum = keys.reduce((t, k) => t + STEP_INFO[k].w, 0) || 1;
    const q = Math.round(keys.reduce((t, k) => t + STEP_INFO[k].w * (scores[k] || 0), 0) / wsum);
    const sk = (k, d) => (scores[k] != null ? scores[k] : d);
    const power = W.base * m.mult * (0.45 + 0.9 * q / 100) * (gem === 'ruby' ? 1.15 : 1) * (grip === 'wire' ? 1.08 : 1);
    const speed = W.speed * (0.85 + 0.3 * (W.kind === 'bow' ? sk('string', q) : sk('hammer', q)) / 100) * (gem === 'emerald' ? 1.15 : 1) * (grip === 'silk' ? 1.08 : 1);
    const toughness = W.kind === 'bow' ? sk('bend', q) : (sk('smelt', q) + sk('quench', q)) / 2;
    const guard = (10 + W.base * 0.4) * m.mult * (0.6 + 0.4 * toughness / 100) * (gem === 'sapphire' ? 1.25 : 1) * (grip === 'leather' ? 1.1 : 1);
    const stars = q >= 92 ? 5 : q >= 78 ? 4 : q >= 60 ? 3 : q >= 40 ? 2 : 1;
    return { q, power: round1(power), speed: Math.round(speed * 100) / 100, guard: round1(guard), stars };
  }
  finish(id, f, { grip = 'leather', gem = null, name = '', paint = 'natural' } = {}) {
    const c = f.cur, W = WEAPON[c.type];
    if (!c.mat) c.mat = c.kind === 'bow' ? 'pine' : 'copper';
    for (const k of c.steps) if (k !== 'assemble' && c.scores[k] == null) c.scores[k] = LATE_SCORE;
    if (gem) f.gems[gem]--;
    const st = Forge.make(c.type, c.mat, c.scores, grip, gem);
    const w = { id: 'w' + (++this.seq), tier: c.tier, for: c.for || 'you', type: c.type, kind: W.kind, mat: c.mat, grip, gem, paint, name: name || `${MAT[c.mat].name} ${W.name}`, scores: { ...c.scores }, ...st, smith: id };
    f.rack.push(w); c.step = 'done'; c.began = false; c.weapon = w.id;
    const craft = Math.round(w.power * (1 + w.stars * 0.1));
    f.points += craft; f.stats.craft += craft; f.stats.best = Math.max(f.stats.best, w.q);
    f.coins += 5 + w.stars * 3;
    f.last = { kind: 'forged', weapon: w.id, craft };
    this.room.fx('forged', { id, stars: w.stars, weapon: w.type });
    if (w.stars >= 5) this.say(`🌟 ${this.room.name(id)} made a masterwork: ${w.name}!`);
    this.checkEarly();
    return w;
  }
  checkEarly() {
    if (this.phase !== 'forge' || this.earlyAt) return;
    const active = this.live().filter((p) => p.bot || p.sockets > 0);
    if (active.length && active.every((p) => { const c = this.smiths.get(p.id).cur; return c && c.step === 'done'; })) {
      this.earlyAt = this.room.now(); this.say('✅ Every smith is done. To the Arena!');
      this.setTimer(EARLY_END_MS, () => this.closeForge());
    }
  }
  closeForge() {
    if (this.phase !== 'forge') return;
    for (const p of this.live()) { const f = this.smiths.get(p.id); if (f.cur && f.cur.step !== 'done') this.finish(p.id, f, {}); }
    this.phase = 'call';
    for (const p of this.live()) {
      const f = this.smiths.get(p.id); f.mvp = null;
      if (p.bot) { f.stance = this.pickRand(Object.keys(STANCES)); const o = this.live().filter((x) => x.id !== p.id); f.mvp = o.length ? this.pickRand(o).id : null; }
    }
    this.room.fx('call', { monster: this.monsterFor(this.tier).key });
    this.setTimer(CALL_MS, () => this.runSiege());
  }
  weaponOf(f, tier) { return f.rack.find((w) => w.tier === tier) || f.rack[f.rack.length - 1] || null; }

  // ---------------- the battles: every smith's squad down its own lane ----------------
  // The members: you (with your best melee weapon, or your best bow) and each companion with the weapon
  // made for them (or your newest one if it went missing).
  squadOf(id, f) {
    const best = (list) => list.slice().sort((a, b) => b.power - a.power)[0];
    const melee = f.rack.filter((w) => w.kind !== 'bow'), lw = best(melee) || best(f.rack);
    const out = lw ? [{ id, kind: 'you', name: this.room.name(id), w: lw, pub: this.pubWeapon(lw), ranged: lw.kind === 'bow' }] : [];
    for (const c of this.squadAt(this.tier)) {
      const w = f.rack.filter((x) => x.for === c.key).pop() || f.rack[f.rack.length - 1]; if (!w) continue;
      out.push({ id: c.key, kind: 'ally', name: c.name, species: c.species, w, pub: this.pubWeapon(w), ranged: w.kind === 'bow' });
    }
    return out;
  }
  runSiege() {
    if (this.phase !== 'call') return;
    const rng = this.room.rng, M = this.monsterFor(this.tier), D = this.diff(), prevM = this.tier >= 2 ? this.monsterFor(this.tier - 1) : null;
    const lanes = new Map();
    for (const p of this.live()) {
      const f = this.smiths.get(p.id), members = this.squadOf(p.id, f); if (!members.length) continue;
      const st = { ...(STANCES[f.stance] || STANCES.aggressive), key: f.stance };
      // the wave: a gentle first battle, then more (and mixed) enemies; toughness from what a fair squad deals
      const count = this.tier === 0 ? 2 : M.boss ? 1 + Math.min(2, Math.floor(members.length / 2)) : Math.min(6, 1 + Math.ceil(members.length * 0.8) + Math.floor(this.tier / 3));
      const escorts = prevM && !M.boss ? [prevM] : prevM ? [prevM] : [];
      const fairDps = members.reduce((a, m) => { const Wm = WEAPON[m.w.type]; return a + Wm.base * 1.15 * 1.035 * Wm.speed / 1.15; }, 0);
      const lane = BT.simulateLane({ members, mon: M, escorts: this.tier >= 2 ? escorts : [], tier: this.tier, stance: st, D, rng, count });
      lane.id = p.id; lane.name = this.room.name(p.id); lane.stance = f.stance;
      lanes.set(p.id, lane);
    }
    const all = [...lanes.values()], ranked = all.slice().sort((a, b) => b.dmg - a.dmg), mvp = ranked[0] || null;
    for (const L of all) {
      const f = this.smiths.get(L.id), you = L.squad.find((m) => m.kind === 'you') || {};
      const coins = Math.round(10 + (L.won ? 22 : 6) + L.dmg / 25), pts = Math.round(L.dmg / 10 + (L.won ? 30 : 0) + (you.ko == null ? 15 : 0));
      const called = !!(mvp && f.mvp === mvp.id);
      f.coins += coins + (called ? 15 : 0); f.points += pts + (called ? 15 : 0); f.stats.arena += pts; f.stats.dmg += L.dmg;
      f.last = { kind: 'siege', dmg: L.dmg, rank: ranked.indexOf(L) + 1, of: all.length, coins: coins + (called ? 15 : 0), pts: pts + (called ? 15 : 0), ko: you.ko == null ? null : you.ko, called, won: L.won };
    }
    const wins = all.filter((L) => L.won).length;
    // the battle lasts as long as the longest fight (turn by turn) plus its result, 12 s to a minute; each
    // screen plays every fight to end ~2.5 s before that (public/box/games/forge-war.js clock)
    const playMs = Math.round(Math.min(60000, Math.max(12000, Math.max(0, ...all.map((L) => L.length)) * 1000 + 3500)));
    this.siege = {
      tier: this.tier, monster: M, playMs, lanes, mvp: mvp ? mvp.id : null, won: wins >= all.length / 2, wins, of: all.length,
      heroes: ranked.map((L) => ({ id: L.id, name: L.name, w: (L.squad.find((m) => m.kind === 'you') || {}).w || null, dmg: L.dmg, won: L.won, ko: (L.squad.find((m) => m.kind === 'you') || {}).ko, squad: L.squad.length })),
    };
    this.phase = 'arena';
    this.room.fx('siege', { monster: M.key });
    this.setTimer(playMs, () => this.siegeResults());
  }
  // The lanes the TV plays: up to six (the biggest squads' fights first), timelines included.
  tvLanes() { const S = this.siege; if (!S) return null; return [...S.lanes.values()].sort((a, b) => b.squad.length - a.squad.length || b.dmg - a.dmg).slice(0, 6); }
  siegeResults() {
    if (this.phase !== 'arena') return;
    const S = this.siege; this.phase = 'results';
    this.say(S.won ? `🏆 ${S.wins} of ${S.of} squads beat the ${S.monster.name}! MVP: ${this.room.name(S.mvp)}` : `💨 The ${S.monster.name} held most lanes… next time!`);
    this.room.fx(S.won ? 'won' : 'lost');
    this.setTimer(RESULTS_MS, () => this.nextTier());
  }
  pubWeapon(w) { return w ? { id: w.id, type: w.type, kind: w.kind || (WEAPON[w.type] || {}).kind, paint: w.paint || 'natural', mat: w.mat, gem: w.gem, grip: w.grip, name: w.name, q: w.q, stars: w.stars, power: w.power, speed: w.speed, guard: w.guard, tier: w.tier } : null; }

  // ---------------- the Grand Tournament ----------------
  startTourney() {
    this.phase = 'tourneyCall'; this.siege = null;
    const ps = this.live().filter((p) => this.smiths.get(p.id).rack.length);
    for (const p of ps) { const f = this.smiths.get(p.id), best = f.rack.slice().sort((a, b) => b.power - a.power)[0]; f.pick = best ? best.id : null; if (p.bot) f.stance = this.pickRand(Object.keys(STANCES)); }
    this.tour = { solo: ps.length === 1, round: null, roundNo: 0, alive: ps.map((p) => p.id), royale: null, champ: null, out: new Map(), ladder: 0, pairs: [] };
    this.say('🏟️ The Grand Tournament! Pick your best weapon.');
    this.room.fx('tourney');
    this.setTimer(TOURNEY_CALL_MS, () => this.beginBracket());
  }
  fighter(id) {
    const f = this.smiths.get(id); if (!f) return null;
    const w = f.rack.find((x) => x.id === f.pick) || f.rack.slice().sort((a, b) => b.power - a.power)[0];
    return w ? { id, name: this.room.name(id), w, stance: f.stance } : null;
  }
  beginBracket() {
    if (this.phase !== 'tourneyCall') return;
    const T = this.tour;
    T.alive = T.alive.filter((id) => this.room.get(id) && this.fighter(id));
    if (!T.alive.length) return this.end();
    if (T.solo || T.alive.length === 1) { T.solo = true; T.ladder = 0; return this.duelCall(); }
    if (T.alive.length > 16) return this.runRoyale();
    this.seedBracket(); this.duelCall();
  }
  runRoyale() {
    const T = this.tour, rng = this.room.rng;
    const rows = T.alive.map((id) => { const F = this.fighter(id), st = STANCES[F.stance] || STANCES.aggressive; return { id, score: F.w.power * F.w.speed * (1 + F.w.guard / 60) * (st.dmg / Math.sqrt(st.taken)) * (0.7 + 0.6 * rng()), w: this.pubWeapon(F.w) }; }).sort((a, b) => b.score - a.score);
    const n = rows.length, keep = rows.slice(0, 16).map((r) => r.id);
    // The order they fall in, spread over the playback (the weakest go first).
    const gone = rows.slice(16).reverse();
    const falls = gone.map((r, i) => ({ id: r.id, t: round1(2 + (i / Math.max(1, gone.length)) * (ROYALE_MS / 1000 - 6)) }));
    for (const r of gone) { const f = this.smiths.get(r.id); f.points += 20; f.stats.tourney += 20; T.out.set(r.id, 'royale'); }
    T.royale = { fighters: rows.map((r) => ({ id: r.id, name: this.room.name(r.id), w: r.w })), falls, keep, n, playMs: ROYALE_MS };
    T.alive = keep; this.phase = 'royale';
    this.say(`⚔️ Battle royale! ${n} smiths, 16 places in the bracket.`);
    this.room.fx('royale');
    this.setTimer(ROYALE_MS, () => { if (this.phase !== 'royale') return; this.seedBracket(); this.duelCall(); });
  }
  seedBracket() {
    const T = this.tour, ids = T.alive.slice().sort((a, b) => this.fighter(b).w.power - this.fighter(a).w.power);
    let size = 1; while (size < ids.length) size *= 2;
    // Standard seeding: 1 v N, 2 v N-1… (byes go to the top seeds).
    const pairs = []; for (let i = 0; i < size / 2; i++) pairs.push([ids[i] || null, ids[size - 1 - i] || null]);
    T.pairs = pairs;
  }
  duelCall() {
    const T = this.tour;
    if (T.solo) {
      const id = T.alive[0], me = this.fighter(id), C = CHAMPIONS[T.ladder], last = this.weaponAt(this.seqList.length - 1);
      T.round = [{ a: id, b: 'npc' + T.ladder, npc: { name: C.name, icon: C.icon, look: C.look, w: { id: 'npcw' + T.ladder, type: last.key, mat: ORE_KEYS[Math.min(5, 2 + T.ladder)], gem: null, grip: 'leather', name: C.name + '’s ' + last.name, q: 70, stars: 3, power: round1(me.w.power * C.share), speed: C.speed, guard: round1(me.w.guard * C.share), tier: 0 } } }];
    } else {
      T.round = T.pairs.filter(([a, b]) => a || b).map(([a, b]) => ({ a, b, bye: !a || !b ? a || b : null }));
    }
    T.roundNo++;
    this.phase = 'duelCall';
    const fighting = new Set(T.round.filter((m) => !m.bye).flatMap((m) => [m.a, m.b]));
    for (const p of this.live()) {
      const f = this.smiths.get(p.id); f.bet = null;
      if (p.bot) { f.stance = this.pickRand(Object.keys(STANCES)); const fs = [...fighting].filter((x) => this.smiths.has(x)); if (this.s.bets && !fighting.has(p.id) && fs.length) f.bet = this.pickRand(fs); }
    }
    this.room.fx('duelCall', { round: T.roundNo });
    this.setTimer(DUEL_CALL_MS, () => this.runDuels());
  }
  // One duel: HP 100 each, attacks on their own clocks; returns the hit list for the TV.
  duel(A, B) {
    const rng = this.room.rng, hp = [100, 100], hits = [], F = [A, B];
    const st = [DUEL_STANCE[A.stance] || DUEL_STANCE.aggressive, DUEL_STANCE[B.stance] || DUEL_STANCE.aggressive];
    const edge = [BEATS[A.stance] === B.stance ? EDGE : BEATS[B.stance] === A.stance ? SOFT : 1, BEATS[B.stance] === A.stance ? EDGE : BEATS[A.stance] === B.stance ? SOFT : 1];
    const next = [0.3 + rng() * 0.4, 0.3 + rng() * 0.4];
    let t = 0, winner = null;
    while (t < DUEL_MAX && winner == null) {
      t += DUEL_TICK;
      for (const i of [0, 1]) {
        if (t < next[i] || winner != null) continue;
        const me = F[i].w, them = F[1 - i].w, j = 1 - i;
        next[i] = t + 1.1 / Math.max(0.4, me.speed) * (0.85 + 0.3 * rng());
        if (rng() < clamp(0.08 + (them.speed - me.speed) * 0.05, 0.02, 0.2)) { hits.push({ t: round1(t), by: i, dmg: 0, miss: true, hp: Math.round(hp[j]) }); continue; }
        const crit = rng() < 0.05 + me.q / 600;
        const ratio = Math.pow(me.power / Math.max(1, them.power), 0.6);
        const d = 11 * ratio * st[i].dmg * edge[i] * st[j].taken * (40 / (40 + them.guard * 0.5)) * (0.75 + 0.5 * rng()) * (crit ? 1.6 : 1);
        hp[j] = Math.max(0, hp[j] - d); hits.push({ t: round1(t), by: i, dmg: Math.round(d), crit, hp: Math.round(hp[j]) });
        if (hp[j] <= 0) winner = i;
      }
    }
    if (winner == null) winner = hp[0] === hp[1] ? (A.w.power >= B.w.power ? 0 : 1) : hp[0] > hp[1] ? 0 : 1;
    return { winner, hits, length: round1(t), hp: hp.map(Math.round), edge: edge.map((e) => e > 1) };
  }
  runDuels() {
    if (this.phase !== 'duelCall') return;
    const T = this.tour, results = [];
    for (const m of T.round) {
      if (m.bye) { results.push({ a: m.a, b: m.b, winner: m.bye, bye: true }); continue; }
      const A = this.fighter(m.a), B = m.npc ? { id: m.b, name: m.npc.name, w: m.npc.w, stance: this.pickRand(Object.keys(STANCES)) } : this.fighter(m.b);
      if (!A || !B) { results.push({ a: m.a, b: m.b, winner: A ? m.a : m.b, bye: true }); continue; }
      const r = this.duel(A, B);
      results.push({ a: m.a, b: m.b, npc: m.npc || null, winner: r.winner === 0 ? m.a : m.b, hits: r.hits, length: r.length, hp: r.hp, edge: r.edge,
        stances: [A.stance, B.stance], wa: this.pubWeapon(A.w), wb: m.npc ? m.npc.w : this.pubWeapon(B.w), na: A.name, nb: B.name });
    }
    T.results = results; this.phase = 'duel';
    this.room.fx('duel', { n: results.length });
    this.setTimer(DUEL_MS, () => this.afterDuels());
  }
  afterDuels() {
    if (this.phase !== 'duel') return;
    const T = this.tour, res = T.results || [];
    const winners = new Set(res.map((r) => r.winner));
    for (const r of res) {
      if (r.bye) continue;
      const wf = this.smiths.get(r.winner); if (wf) { wf.points += 60; wf.coins += 25; wf.stats.tourney += 60; }
      const loser = r.winner === r.a ? r.b : r.a; if (this.smiths.has(loser)) T.out.set(loser, T.roundNo);
    }
    for (const p of this.live()) {
      const f = this.smiths.get(p.id), me = res.find((r) => r.a === p.id || r.b === p.id);
      const betWon = !!(f.bet && winners.has(f.bet));
      if (betWon) { f.points += 20; f.coins += 20; }
      f.last = { kind: 'duel', fought: !!(me && !me.bye), bye: !!(me && me.bye), won: !!(me && me.winner === p.id), bet: f.bet ? { on: this.room.name(f.bet), won: betWon } : null };
    }
    if (T.solo) {
      const r = res[0], won = !!(r && r.winner === T.alive[0]);
      if (won && T.ladder < CHAMPIONS.length - 1) { T.ladder++; this.say(`⚔️ ${CHAMPIONS[T.ladder - 1].name} is down! Next: ${CHAMPIONS[T.ladder].name}`); return this.duelCall(); }
      const f = this.smiths.get(T.alive[0]); if (f) { const pts = won ? 500 : 100 * T.ladder; f.points += pts; f.stats.tourney += pts; }
      T.champ = won ? T.alive[0] : null; T.soloBeat = won ? CHAMPIONS.length : T.ladder;
      this.say(won ? '👑 Every champion beaten!' : `The tournament ends at ${CHAMPIONS[T.ladder].name}.`);
      return this.end();
    }
    T.alive = T.alive.filter((id) => winners.has(id));
    if (T.alive.length <= 1) {
      T.champ = T.alive[0] || null;
      if (T.champ) { const f = this.smiths.get(T.champ); f.points += 500; f.stats.tourney += 500; this.say(`👑 ${this.room.name(T.champ)} is the Grand Champion!`); }
      const fin = res.find((r) => !r.bye); if (fin) { const ru = fin.winner === fin.a ? fin.b : fin.a; const f = this.smiths.get(ru); if (f) { f.points += 250; f.stats.tourney += 250; } }
      return this.end();
    }
    // next round: winners meet in bracket order
    const order = res.map((r) => r.winner).filter((id) => T.alive.includes(id)), next = [];
    for (let i = 0; i < order.length; i += 2) next.push([order[i] || null, order[i + 1] || null]);
    T.pairs = next; this.duelCall();
  }

  // ---------------- the end ----------------
  end() {
    this.phase = 'over'; this.endsAt = 0; this.room.cancel(this.timer);
    const st = this.standings(), all = [...this.smiths].filter(([id]) => this.room.get(id));
    const bestW = all.flatMap(([, f]) => f.rack).sort((a, b) => b.q - a.q || b.power - a.power)[0];
    const dmg = all.slice().sort((a, b) => b[1].stats.dmg - a[1].stats.dmg)[0];
    const rich = all.slice().sort((a, b) => b[1].coins - a[1].coins)[0];
    const champ = this.tour && this.tour.champ && this.smiths.has(this.tour.champ) ? this.tour.champ : null;
    this.awards = [
      bestW && { icon: '🌟', title: 'Master Smith', id: bestW.smith, why: `${bestW.name} · quality ${bestW.q}` },
      dmg && dmg[1].stats.dmg > 0 && { icon: '💥', title: 'Arena Hero', id: dmg[0], why: `${dmg[1].stats.dmg} damage` },
      champ && { icon: '👑', title: 'Grand Champion', id: champ, why: 'Won the Grand Tournament' },
      rich && { icon: '💰', title: 'Shrewd Merchant', id: rich[0], why: `${rich[1].coins} coins left` },
    ].filter(Boolean).map((a) => ({ ...a, name: this.room.name(a.id) }));
    this.room.fx('win', { id: st[0] && st[0].id });
  }
  next() {
    // the host's "skip": move the current phase along
    const go = { forge: () => this.closeForge(), call: () => this.runSiege(), arena: () => this.siegeResults(), results: () => this.nextTier(), tourneyCall: () => this.beginBracket(), duelCall: () => this.runDuels(), duel: () => this.afterDuels() }[this.phase];
    if (go) go();
  }
  standings() {
    return [...this.smiths].filter(([id]) => this.room.get(id)).map(([id, f]) => {
      const best = f.rack.slice().sort((a, b) => b.power - a.power)[0];
      return { id, name: this.room.name(id), avatar: (this.room.get(id) || {}).avatar, points: f.points, coins: f.coins, best: best ? this.pubWeapon(best) : null, forged: f.rack.length };
    }).sort((a, b) => b.points - a.points || (b.best ? b.best.power : 0) - (a.best ? a.best.power : 0));
  }
  results() { return this.phase === 'over' ? this.standings().map((r) => r.id) : []; }

  // ---------------- bots ----------------
  botForge(id) {
    const tier = this.tier;
    const step = () => {
      const p = this.room.get(id), f = this.smiths.get(id); if (!p || !f || this.phase !== 'forge' || this.tier !== tier) return;
      const c = f.cur; if (!c || c.step === 'done') return;
      const skill = 0.45 + ((parseInt(String(id).replace(/\D/g, ''), 10) || 0) % 5) * 0.1; // each bot has its own skill
      if (c.step === 'assemble') {
        const gem = Object.keys(f.gems).find((g) => f.gems[g] > 0) || null;
        this.assemble(p, f, { grip: this.pickRand(Object.keys(GRIPS)), gem, paint: this.pickRand(Object.keys(PAINTS)), name: '' });
        if (f.coins > 80) this.buy(f, { kind: 'tool', key: this.pickRand(Object.keys(TOOLS)) });
        if (f.coins > 60 && this.room.rng() < 0.3) this.buy(f, { kind: 'gem', key: this.pickRand(Object.keys(GEMS)) });
        return;
      }
      if (c.step === c.steps[0] && !c.mat) {
        const mats = matsFor(c.kind), keys = Object.keys(mats), afford = keys.filter((k) => mats[k].cost <= f.coins * 0.6 && (this.tier >= SHOP_TIER || !mats[k].cost));
        c.mat = afford[afford.length - 1] || keys[0]; f.coins -= mats[c.mat].cost;
      }
      c.at = this.room.now() - STEP_INFO[c.step].min; c.began = true;
      this.score(f, { step: c.step, score: clamp(Math.round((skill + (this.room.rng() - 0.5) * 0.3) * 100), 5, 100) }, this.room.now());
      this.room.after(2500 + this.room.rng() * 5000, step);
    };
    this.room.after(1500 + this.room.rng() * 4000, step);
  }

  // ---------------- state for the screens ----------------
  stationOf(id, f) {
    const c = f.cur, w = c && c.weapon ? f.rack.find((x) => x.id === c.weapon) : null;
    return { id, name: this.room.name(id), step: c ? c.step : null, steps: c ? c.steps : null, kind: c ? c.kind : null, mat: c ? c.mat : null, type: c ? c.type : null, pours: c ? c.pours.length : 0, working: !!(c && c.began), done: !!(c && c.step === 'done'),
      weapon: w ? this.pubWeapon(w) : null, points: f.points, forged: f.rack.length };
  }
  common() {
    const now = this.room.now(), inTier = this.tier >= 0 && this.tier < this.seqList.length;
    const who = inTier ? this.orderFor(this.tier) : null;
    return { orderFor: who, squad: inTier ? this.squadAt(this.tier) : this.squadAt(this.seqList.length - 1), companions: BT.COMPANIONS, phase: this.phase, tier: this.tier, tiers: this.seqList.length, endsIn: this.endsAt ? Math.max(0, this.endsAt - now) : 0, weapon: inTier ? this.weaponAt(this.tier) : null, monster: inTier ? this.monsterFor(this.tier) : null,
      plan: this.seqList.map((k) => ({ key: k, kind: WEAPON[k].kind, name: WEAPON[k].name, icon: WEAPON[k].icon, monster: MONSTERS[k].name, micon: MONSTERS[k].icon })), stances: STANCES, steps: STEPS, stepInfo: STEP_INFO, shopOpen: this.tier >= SHOP_TIER || this.phase !== 'forge', shopTier: SHOP_TIER, difficulty: this.s.difficulty, bets: this.s.bets, ores: MAT };
  }
  tourView() {
    const T = this.tour; if (!T) return null;
    const pub = (id) => (id && this.smiths.has(id) ? { id, name: this.room.name(id) } : null);
    const fw = (id) => { const F = id && this.fighter(id); return F ? this.pubWeapon(F.w) : null; };
    const counts = {}; if (this.phase === 'duelCall') for (const [, f] of this.smiths) if (f.bet) counts[f.bet] = (counts[f.bet] || 0) + 1;
    return { solo: T.solo, roundNo: T.roundNo, ladder: T.ladder, champions: CHAMPIONS.map((c) => ({ name: c.name, icon: c.icon, look: c.look })),
      round: T.round ? T.round.map((m) => ({ a: pub(m.a), b: m.npc ? { id: m.b, name: m.npc.name, npc: true, icon: m.npc.icon, look: m.npc.look } : pub(m.b), bye: m.bye || null, wa: fw(m.a), wb: m.npc ? m.npc.w : fw(m.b) })) : null,
      results: this.phase === 'duel' ? T.results || null : null, playMs: DUEL_MS,
      royale: this.phase === 'royale' ? T.royale : null, champ: T.champ ? pub(T.champ) : null, alive: T.alive.length, bets: this.phase === 'duelCall' ? counts : null };
  }
  tv() {
    const st = this.standings();
    return {
      ...this.common(),
      stations: this.phase === 'forge' || this.phase === 'call' ? [...this.smiths].filter(([id]) => this.room.get(id)).map(([id, f]) => this.stationOf(id, f)) : null,
      siege: this.phase === 'arena' || this.phase === 'results' ? { ...this.siege, lanes: undefined, show: this.tvLanes() } : null,
      stanceCount: ['call', 'duelCall', 'tourneyCall'].includes(this.phase) ? (() => { const c = { aggressive: 0, defensive: 0, counter: 0 }; for (const p of this.live()) c[this.smiths.get(p.id).stance]++; return c; })() : null,
      tour: this.tourView(), standings: st.slice(0, 10), players: st.length, ticker: this.ticker, awards: this.phase === 'over' ? this.awards : null,
    };
  }
  view(p) {
    const f = this.smith(p), st = this.standings(), c = f.cur, S = this.siege;
    return {
      ...this.common(),
      me: { id: p.id, coins: f.coins, points: f.points, tools: f.tools, gems: f.gems, stance: f.stance, mvp: f.mvp, bet: f.bet, pick: f.pick, jobs: f.jobs, jobCap: JOB.cap, last: f.last,
        rank: st.findIndex((x) => x.id === p.id) + 1, of: st.length, stats: f.stats,
        cur: c ? { type: c.type, kind: c.kind, steps: c.steps, step: c.step, learn: c.step !== 'done' && !f.learned.has(c.step), mat: c.mat, pours: c.pours.length, scores: c.scores, began: c.began, weapon: c.weapon ? this.pubWeapon(f.rack.find((x) => x.id === c.weapon)) : null } : null,
        rack: f.rack.map((w) => this.pubWeapon(w)) },
      ores: ORES, woods: WOODS, paints: PAINTS, tools: TOOLS, toolCost: TOOL_COST, gems: GEMS, grips: GRIPS, weapons: WEAPONS, beats: BEATS, zone: this.diff().zone,
      smiths: this.phase === 'call' ? this.live().filter((x) => x.id !== p.id).map((x) => { const w = this.weaponOf(this.smiths.get(x.id), this.tier); return { id: x.id, name: this.room.name(x.id), power: w ? w.power : 0, stars: w ? w.stars : 0 }; }).sort((a, b) => b.power - a.power).slice(0, 30) : null,
      siege: S && (this.phase === 'arena' || this.phase === 'results') ? { won: S.won, monster: S.monster, playMs: S.playMs, mvp: S.mvp ? { id: S.mvp, name: this.room.name(S.mvp) } : null, me: S.heroes.find((h) => h.id === p.id) || null, lane: S.lanes.get(p.id) || null, reveal: this.phase === 'results' } : null,
      tour: this.tourView(), standings: this.phase === 'over' || this.phase === 'results' ? st.slice(0, 10) : null, awards: this.phase === 'over' ? this.awards : null,
      out: this.tour && this.tour.out.has(p.id) ? this.tour.out.get(p.id) : null,
    };
  }
}

module.exports = {
  key: 'forge', name: 'JustForge', min: 1, best: [2, 16], fields, defaults,
  show: { facts: false },
  practice: false, // the dagger is the warm-up
  partyFit,
  difficulty: { key: 'difficulty', values: { easy: 'easy', medium: 'medium', hard: 'hard' } },
  create: (room, settings) => new Forge(room, settings),
  _test: { WEAPONS, WEAPON, WOODS, PAINTS, stepsFor, ALL_STEPS, TIER_SETS, MONSTERS, ORES, TOOLS, TOOL_COST, GEMS, GRIPS, STEPS, STEP_INFO, STANCES, BEATS, CHAMPIONS, LATE_SCORE, JOB, Forge, minutesOf, START_COINS },
};
