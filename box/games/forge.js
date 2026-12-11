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
  { key: 'longsword', name: 'Longsword', icon: '🗡️', kind: 'metal', parts: ['blade', 'guard'], base: 54, speed: 1.0, reach: 1.1 },
  { key: 'longbow', name: 'Longbow', icon: '🏹', kind: 'bow', parts: ['limbs'], base: 62, speed: 0.9, reach: 5, ranged: true },
  { key: 'warhammer', name: 'Warhammer', icon: '🔨', kind: 'metal', parts: ['head', 'handle'], base: 68, speed: 0.8, reach: 1.0 },
  { key: 'greatsword', name: 'Greatsword', icon: '⚔️', kind: 'metal', parts: ['blade', 'guard'], base: 85, speed: 0.85, reach: 1.3 },
];
const WEAPON = Object.fromEntries(WEAPONS.map((w) => [w.key, w]));
// Which weapons a game of N orders forges (each stronger than the last; always ends on something big).
const TIER_SETS = { 3: ['dagger', 'shortbow', 'longsword'], 6: ['dagger', 'shortsword', 'axe', 'shortbow', 'longsword', 'greatsword'], 5:['dagger', 'shortsword', 'shortbow', 'longsword', 'greatsword'], 8: ['dagger', 'shortsword', 'axe', 'shortbow', 'spear', 'longsword', 'longbow', 'greatsword'] };
// The monster wave each weapon meets in the Arena.
// trait: what it is weak to (box/games/forge-battle.js TRAITS); a boss's phase: what it does at half health.
const MONSTERS = {
  dagger: { key: 'rats', name: 'Cellar Rats', icon: '🐀', atk: 3, trait: 'swarm' },
  shortsword: { key: 'slimes', name: 'Bog Slimes', icon: '🟢', atk: 4, trait: 'slime' },
  axe: { key: 'goblins', name: 'Goblin Raiders', icon: '👺', atk: 5, trait: 'shielded' },
  shortbow: { key: 'goblins', name: 'Goblin Skirmishers', icon: '👺', atk: 5, trait: 'skirmish' },
  spear: { key: 'wolves', name: 'Ash Wolves', icon: '🐺', atk: 6, trait: 'charge' },
  mace: { key: 'trolls', name: 'Bridge Trolls', icon: '👹', atk: 7, big: true, trait: 'brute' },
  longsword: { key: 'golems', name: 'Cinder Golems', icon: '🗿', atk: 8, big: true, trait: 'stone' },
  longbow: { key: 'wyverns', name: 'Storm Wyverns', icon: '🐉', atk: 9, big: true, trait: 'flying' },
  warhammer: { key: 'wyverns', name: 'Storm Wyverns', icon: '🐉', atk: 9, big: true, trait: 'flying' },
  greatsword: { key: 'dragon', name: 'Old Emberjaw', icon: '🐲', atk: 10, big: true, boss: true, trait: 'dragon', phase: 'enrage' },
  // Co-op Career boss stops (every 5th stop)
  trollking: { key: 'trolls', name: 'Gorrak the Troll King', icon: '👑', atk: 9, big: true, boss: true, trait: 'brute', phase: 'summon' },
  // the Sunscorch Sands
  dunerats: { key: 'rats', name: 'Dune Scuttlers', icon: '🦂', atk: 8, trait: 'swarm', hue: 25 },
  duneraiders: { key: 'goblins', name: 'Dune Raiders', icon: '🏴', atk: 9, trait: 'skirmish', hue: 35 },
  tomboozes: { key: 'slimes', name: 'Tomb Oozes', icon: '🟡', atk: 9, trait: 'slime', hue: 60 },
  jackals: { key: 'wolves', name: 'Sand Jackals', icon: '🐕', atk: 10, trait: 'charge', hue: 30 },
  sunwyrm: { key: 'dragon', name: 'Queen Sekhet the Sun Wyrm', icon: '☀️', atk: 11, big: true, boss: true, trait: 'dragon', phase: 'summon', hue: 35 },
  // the Glimmerdeep
  glowrats: { key: 'rats', name: 'Glow Rats', icon: '🐀', atk: 10, trait: 'swarm', hue: 165 },
  crystalgolems: { key: 'golems', name: 'Crystal Golems', icon: '💠', atk: 11, big: true, trait: 'stone', hue: 195 },
  sporeslimes: { key: 'slimes', name: 'Spore Slimes', icon: '🍄', atk: 11, trait: 'slime', hue: 250 },
  cavetrolls: { key: 'trolls', name: 'Cave Trolls', icon: '👹', atk: 12, big: true, trait: 'brute', hue: 190 },
  geodeking: { key: 'golems', name: 'The Geode King', icon: '👑', atk: 13, big: true, boss: true, trait: 'stone', phase: 'summon', hue: 290 },
  // the Skyreach Isles
  skypirates: { key: 'goblins', name: 'Sky Pirates', icon: '🏴‍☠️', atk: 12, trait: 'skirmish', hue: 190 },
  cloudwolves: { key: 'wolves', name: 'Cloud Wolves', icon: '🐺', atk: 13, trait: 'charge', hue: 185 },
  thunderwyverns: { key: 'wyverns', name: 'Thunder Wyverns', icon: '⚡', atk: 13, big: true, trait: 'flying', hue: 220 },
  skyogres: { key: 'trolls', name: 'Sky Ogres', icon: '👹', atk: 14, big: true, trait: 'brute', hue: 100 },
  tempest: { key: 'dragon', name: 'Tempest, the Storm Mother', icon: '🌪️', atk: 15, big: true, boss: true, trait: 'dragon', phase: 'enrage', hue: 180 },
};
const TRAITS = BT.TRAITS;
// Materials: mult scales power and guard. The first of each is free and endless.
const ORES = {
  copper: { name: 'Copper', mult: 1.0, cost: 0, color: '#d9824a' },
  bronze: { name: 'Bronze', mult: 1.15, cost: 20, color: '#c99a3e' },
  iron: { name: 'Iron', mult: 1.3, cost: 40, color: '#9aa3ad' },
  steel: { name: 'Steel', mult: 1.5, cost: 70, color: '#cfd8e3' },
  starsteel: { name: 'Starsteel', mult: 1.75, cost: 115, color: '#8fb8ff' },
  emberglass: { name: 'Emberglass', mult: 2.0, cost: 180, color: '#ff6a3d' },
};
const WOODS = {
  pine: { name: 'Pine', mult: 1.0, cost: 0, color: '#e2c08a' },
  ash: { name: 'Ash', mult: 1.15, cost: 20, color: '#d8b27a' },
  yew: { name: 'Yew', mult: 1.3, cost: 40, color: '#c9803f' },
  ironwood: { name: 'Ironwood', mult: 1.5, cost: 70, color: '#7a5236' },
  elderheart: { name: 'Elderheart', mult: 1.75, cost: 115, color: '#9a3f5a' },
  sunwood: { name: 'Sunwood', mult: 2.0, cost: 180, color: '#f0b030' },
};
const ORE_KEYS = Object.keys(ORES);
const matsFor = (kind) => (kind === 'bow' ? WOODS : ORES);
const FC = require('./forge-career');
const MAT = { ...ORES, ...WOODS, ...FC.LEGEND_MATS };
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
  pour: { icon: '🫗', name: 'Pour', w: 0.15, min: 1500, about: 'Pull the chain to tip the crucible and keep the flow smooth, in the green, until the mould is full.' },
  hammer: { icon: '🔨', name: 'Hammer', w: 0.3, min: 4000, about: 'Strike each glowing spot as the ring closes.' },
  quench: { icon: '🌊', name: 'Quench', w: 0.15, min: 2000, about: 'Drag it into the water at just the right glow.' },
  grind: { icon: '⚙️', name: 'Grind', w: 0.2, min: 3500, about: 'Hold the edge to the wheel and follow the line.' },
  carve: { icon: '🪚', name: 'Carve', w: 0.35, min: 3500, about: 'Draw the knife along the line of the stave.' },
  bend: { icon: '🌙', name: 'Bend', w: 0.3, min: 2500, about: 'Pull the stave into the jig. Stop before it cracks!' },
  string: { icon: '🧵', name: 'String', w: 0.35, min: 2500, about: 'Draw the string back to the mark and hold it there.' },
  fit: { icon: '🔩', name: 'Fit', w: 0.15, min: 2000, about: 'Drop each piece (guard, grip, pommel, head, nocks) right onto its mark.' },
  assemble: { icon: '🛠️', name: 'Assemble', w: 0, min: 0, about: 'Put it together: grip, gem, paint and a name.' },
};
// Perks: a PERFECT step (score >= PERFECT) gives the weapon a perk with a small bonus.
const PERFECT = 95;
const PERKS = {
  smelt: { key: 'pure', icon: '💎', name: 'Pure Metal', about: '+6% power', power: 1.06 },
  pour: { key: 'flawless', icon: '✨', name: 'Flawless Cast', about: '+5% power', power: 1.05 },
  hammer: { key: 'folded', icon: '🔨', name: 'Folded', about: '+6% speed', speed: 1.06 },
  quench: { key: 'tempered', icon: '🌊', name: 'Tempered', about: '+12% guard', guard: 1.12 },
  grind: { key: 'keen', icon: '🗡️', name: 'Keen Edge', about: '+3% power, harder critical hits', power: 1.03, crit: true },
  fit: { key: 'balanced', icon: '⚖️', name: 'Balanced', about: '+6% speed', speed: 1.06 },
  carve: { key: 'truegrain', icon: '🪵', name: 'True Grain', about: '+6% power', power: 1.06 },
  bend: { key: 'springy', icon: '🌙', name: 'Springy', about: '+12% guard', guard: 1.12 },
  string: { key: 'taut', icon: '🧵', name: 'Taut String', about: '+6% speed', speed: 1.06 },
};
const COMBO = { at: 92, every: 3, coins: 6 }; // perfect-ish steps in a row: every 3rd pays a bonus
// Customer requests: each order (after the first) comes with one extra wish; meeting it pays a bonus.
// shop: only once the shop is open (it needs bought things).
const REQUESTS = [
  { key: 'quick', icon: '⏱️', text: (s) => `Done in under ${Math.round(s.forgeTime * 0.55)} seconds`, ok: (x) => x.ms <= x.forgeTime * 550 },
  { key: 'fine', icon: '⭐', text: () => '4 stars or better', ok: (x) => x.w.stars >= 4 },
  { key: 'perfect', icon: '💯', text: () => 'At least one perfect step (a perk)', ok: (x) => x.w.perks.length > 0 },
  { key: 'named', icon: '✍️', text: () => 'Give it a proper name', ok: (x) => x.named },
  { key: 'painted', icon: '🎨', text: () => 'Painted, not bare', ok: (x) => x.w.paint !== 'natural' },
  { key: 'silk', icon: '🎀', text: () => 'A silk cord grip', ok: (x) => x.w.grip === 'silk' },
  { key: 'gem', icon: '💎', text: () => 'Set with a gem', ok: (x) => !!x.w.gem, shop: true },
  { key: 'better', icon: '⛏️', text: () => 'Better than the free metal', ok: (x) => (MAT[x.w.mat] || {}).cost > 0, shop: true },
];
const requestBonus = (t) => 8 + t * 4;
// Sabotage and luck (the Forge-off, from the second order): once in a while a step brings an event.
const EVENT_RATE = 0.14;
const ALL_STEPS = { metal: ['smelt', 'pour', 'hammer', 'quench', 'grind', 'fit', 'assemble'], bow: ['carve', 'bend', 'string', 'fit', 'assemble'] };
// The slow build: the first metal order skips Quench, Grind and Fit, the second skips Grind.
function stepsFor(type, order) {
  const W = WEAPON[type];
  if (W.kind === 'bow') return ALL_STEPS.bow.slice();
  return ALL_STEPS.metal.filter((k) => !(order === 0 && (k === 'quench' || k === 'grind' || k === 'fit')) && !(order === 1 && k === 'grind'));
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
// The economy: a win pays the wave's bounty, a loss a little; a forged weapon pays by its stars. Tight
// enough that the best ore is a real choice: spend now to win this wave, or save for a later one.
const bountyOf = (t) => 18 + t * 9; // coins for beating wave t
// How many monsters a wave has: two rats first; big monsters come in smaller packs; a boss brings guards.
const waveCount = (t, M, n) => (t === 0 ? 2 : M.boss ? 1 + Math.min(2, Math.floor(n / 2)) : M.big ? Math.min(4, 1 + Math.ceil(n * 0.5)) : Math.min(6, 1 + Math.ceil(n * 0.8) + Math.floor(t / 3)));
const lossPay = (dmg) => Math.round(4 + dmg / 100);
const forgePay = (stars) => 3 + stars * 2;
const REF_Q = 0.7, REF_TOP = 0.7, RAMP_MID = 1.02, RAMP_END = 1.3; // a fair squad's quality, and its material at the last order (×1.6)
// How much quality (0..1) counts. Power: a curve, so craft matters more than the weapon you were handed:
// a botched weapon (q 0.3) has 0.4× its base, a fair one (0.7) 0.9×, a masterwork (0.95+) 1.3×+. A
// sloppy weapon of the next order is now weaker than a great one of this order (it used to be 0.45..1.35,
// so even a failed bigger weapon beat a perfect smaller one). Guard (from toughness) is gentler.
const qPow = (q) => 0.2 + 1.2 * Math.pow(Math.max(0, Math.min(1, q)), 1.5);
const qGuard = (q) => 0.45 + 0.6 * Math.max(0, Math.min(1, q));
const SHOP_TIER = 2; // the shop (tools, gems, better ores and woods) opens with the third order (the slow build)
// Solo Grand Tournament: a ladder of champions (power is a share of the player's own best).
const CHAMPIONS = [
  { name: 'Brann the Rust', icon: '🧔', share: 0.7, speed: 1.0, look: { body: 'male', skin: '#d9a273', hair: 'messy', hairColor: '#8a3b1d', color: '#7a4a2a', outfit: 'overalls', expression: 'grin' } },
  { name: 'Lady Vex', icon: '🦹', share: 0.88, speed: 1.15, look: { body: 'female', skin: '#f3c9a0', hair: 'ponytail', hairColor: '#241b18', color: '#6a2a8a', outfit: 'jacket', expression: 'smirk' } },
  { name: 'The Iron Warden', icon: '🛡️', share: 1.02, speed: 0.9, look: { body: 'male', skin: '#b07a4f', hair: 'buzzCut', hairColor: '#241b18', color: '#4a5560', outfit: 'jacket', expression: 'serious' } },
];

// Timings (ms).
const CALL_MS = 15000, ARENA_MS = 32000, RESULTS_MS = 9000, DUEL_CALL_MS = 12000, DUEL_MS = 16000, ROYALE_MS = 22000, TOURNEY_CALL_MS = 20000, EARLY_END_MS = 3000;
const CHEER_EMOJI = ['🔥', '👏', '💪', '😱', '🛡️', '⚔️'];
const CAREER_ROAD_MS = 22000; // time to vote on the trail and build in town
const ENDLESS_INTRO_MS = 7000, ENDLESS_GROW = 1.13; // Endless Siege: each wave this much tougher
const SIEGE_TICK = 0.5, SIEGE_MAX = 28; // seconds of simulated fight (played back over ARENA_MS)
const DUEL_TICK = 0.25, DUEL_MAX = 14;
const DIFF = { easy: { monster: 0.85, zone: 1.3 }, medium: { monster: 1, zone: 1 }, hard: { monster: 1.15, zone: 0.75 } };

const fields = [
  { key: 'mode', label: 'Mode', options: opt([['party', '⚔️ Forge-off (everyone for themselves)'], ['career', '🛤️ Co-op Career (the Road of Legends, saved)']]) },
  { key: 'stops', label: 'Career: stops tonight', options: opt([[3, '3 stops'], [4, '4 stops'], [5, '5 stops'], [6, '6 stops'], [8, '8 stops (a long night)']]) },
  { key: 'tiers', label: 'Weapons to forge', options: opt([[5, '5 weapons'], [6, '6 weapons'], [8, '8 weapons (epic)']]) },
  { key: 'forgeTime', label: 'Forge time per weapon', options: opt([[120, '2 minutes'], [180, '3 minutes'], [240, '4 minutes']]) },
  { key: 'difficulty', label: 'Difficulty', options: opt([['easy', '🟢 Easy'], ['medium', '🟡 Medium'], ['hard', '🔴 Hard']]) },
  { key: 'tourney', label: 'Grand Tournament', options: opt([[true, 'On (the finale)'], [false, 'Off']]) },
  { key: 'bets', label: 'Betting on duels', options: opt([[true, 'On'], [false, 'Off']]) },
  { key: 'endless', label: 'Endless Siege finale', options: opt([[true, 'On (a last stand, wave after wave)'], [false, 'Off']]) },
];
const defaults = { mode: 'party', stops: 3, tiers: 5, forgeTime: 180, difficulty: 'medium', tourney: true, bets: true, endless: true };
const minutesOf = (s, players = 6) => s.mode === 'career' ? 1 + (s.stops || 3) * ((s.forgeTime || 180) / 60 + (CAREER_ROAD_MS + CALL_MS + 30000 + RESULTS_MS) / 60000) : 1 +s.tiers * (s.forgeTime / 60 + (CALL_MS + ARENA_MS + RESULTS_MS) / 60000) + (s.tourney ? (TOURNEY_CALL_MS + Math.ceil(Math.log2(Math.max(2, Math.min(16, players)))) * (DUEL_CALL_MS + DUEL_MS) + (players > 16 ? ROYALE_MS : 0)) / 60000 + 0.5 : 0);
const partyFit = ({ players = 6, minutes: M, difficulty }) => {
  const { tiers, forgeTime } = PF.best({ tiers: [5, 6, 8], forgeTime: [120, 180, 240] }, (s) => minutesOf({ ...s, tourney: true }, players), M);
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
    this.masterworks = []; this.request = null; this.forgeAt = 0; this.cheers = [];
    this.plan = BT.orderPlan(this.seqList, WEAPON); // who each order is for (null = you)
  }
  orderFor(t) { return this.plan[clamp(t, 0, this.plan.length - 1)] || null; }
  // Your squad at order t: you, plus every companion whose order came up so far.
  squadAt(t) { return this.plan.slice(1, t + 1).filter(Boolean); }
  get seqList() { return TIER_SETS[this.s.tiers] || TIER_SETS[5]; }
  // The wave's fixed strength: a fair squad for order t (each weapon at REF_Q quality in the material
  // a player who invests sensibly has by then: free stuff before the shop, then up to ~steel+ for the
  // last order). Monsters are built from this, never from your own weapons.
  refMult(j) { const N = this.seqList.length; return j < SHOP_TIER ? 1 : 1 + Math.min(REF_TOP, 0.12 * (N - SHOP_TIER)) * Math.pow((j - SHOP_TIER + 1) / Math.max(1, N - SHOP_TIER), 1.15); }
  // The cheapest ore and wood that match the wave's fair squad (shown on the phone's shelf).
  fairMats(t) { const m = this.refMult(t) - 0.04, pick = (M) => Object.keys(M).find((k) => M[k].mult >= m) || Object.keys(M).pop(); return { ore: pick(ORES), wood: pick(WOODS) }; }
  refFor(t) {
    const seq = this.seqList, pw = (j) => WEAPON[seq[j]].base * this.refMult(j) * qPow(REF_Q), gd = (j) => (10 + WEAPON[seq[j]].base * 0.4) * this.refMult(j) * qGuard(REF_Q);
    const melee = seq.slice(0, t + 1).map((k, j) => j).filter((j) => WEAPON[seq[j]].kind !== 'bow'), you = melee.length ? melee[melee.length - 1] : t;
    const js = [you, ...this.squadAt(t).map((c, i) => i + 1)];
    // ramp: how hard the wave is against that fair squad: a gentle start, a hard finale
    const N = seq.length, ramp = t === 0 ? 0.55 : t === 1 ? 0.75 : RAMP_MID + (RAMP_END - RAMP_MID) * (t - 2) / Math.max(1, N - 3);
    return { pow: js.reduce((a, j) => a + pw(j), 0) / js.length, guard: gd(you), ramp };
  }
  weaponAt(t) { return WEAPON[this.seqList[clamp(t, 0, this.seqList.length - 1)]]; }
  monsterFor(t) { return MONSTERS[this.seqList[clamp(t, 0, this.seqList.length - 1)]]; }
  diff() { return DIFF[this.s.difficulty] || DIFF.medium; }
  shopOpen() { return this.tier >= SHOP_TIER || this.phase !== 'forge'; }
  setTimer(ms, fn) { this.room.cancel(this.timer); this.endsAt = this.room.now() + ms; this.timer = this.room.after(ms, fn); }
  say(text) { this.ticker.unshift({ id: ++this.seq, text }); if (this.ticker.length > 8) this.ticker.pop(); }
  live() { return this.room.list().filter((p) => this.smiths.has(p.id)); }
  pickRand(arr) { return arr[Math.floor(this.room.rng() * arr.length)]; }
  smith(p) {
    let f = this.smiths.get(p.id);
    if (!f) {
      f = { id: p.id, streak: 0, lead: null, masterworks: 0, reqs: 0, coins: START_COINS, points: 0, rack: [], cur: null, tools: Object.fromEntries(Object.keys(TOOLS).map((k) => [k, 0])), gems: { ruby: 0, sapphire: 0, emerald: 0 },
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
    this.phase = 'forge'; this.siege = null; this.earlyAt = 0; this.forgeAt = this.room.now(); this.pickRequest();
    for (const p of this.room.list()) { const f = this.smith(p); this.newOrder(p.id, f); }
    const W = this.weaponAt(this.tier), who = this.orderFor(this.tier);
    this.say(who ? `📜 ${who.title} needs a ${W.name}!` : `📜 Your first order: a ${W.name} for yourself. Fire up the forges!`);
    this.room.fx('order', { tier: this.tier, weapon: W.key });
    this.setTimer(this.s.forgeTime * 1000, () => this.closeForge());
  }
  // The order's extra wish (none on the very first order).
  pickRequest() {
    if (this.tier <= 0 && !this.career) { this.request = null; return; }
    const open = this.shopOpen(), list = REQUESTS.filter((r) => open || !r.shop), R = this.pickRand(list);
    this.request = { key: R.key, icon: R.icon, text: R.text(this.s), bonus: requestBonus(Math.max(1, this.tier)) };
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
      case 'cheer': { // a cheer from the phone: it floats up the TV (the fight itself is already decided)
        if (!['arena', 'results', 'endlessIntro', 'duel', 'royale'].includes(this.phase)) return { ok: false, error: 'Cheer during a battle!' };
        if (!CHEER_EMOJI.includes(m.e)) return { ok: false, error: 'Pick a cheer.' };
        if (now - (f.cheerAt || 0) < 300) return { ok: true };
        f.cheerAt = now; this.cheers.push({ k: ++this.seq, id: p.id, name: this.room.name(p.id), e: m.e, at: now }); if (this.cheers.length > 40) this.cheers.shift();
        return { ok: true };
      }
      case 'lead': { // the weapon you carry into this battle (against the monster's weakness)
        if (this.phase !== 'call') return { ok: false, error: 'Pick your weapon before the battle.' };
        const w = f.rack.find((x) => x.id === m.id); if (!w) return { ok: false, error: 'Pick one of your weapons.' };
        f.lead = w.id; return { ok: true };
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
    c.at = now; c.began = true;
    const event = c.pours.length ? null : this.rollEvent(f, c);
    return { ok: true, step: c.step, ...(event ? { event } : {}) };
  }
  // Sabotage and luck: at most one per order, from the second order on (the Forge-off only).
  rollEvent(f, c) {
    if (this.career || this.tier < 1 || c.event || this.room.rng() >= EVENT_RATE) return null;
    const name = this.room.name(f.id), rivals = this.live().filter((p) => p.id !== f.id), r = this.room.rng();
    let e;
    if (r < 0.4) { c.luck = c.step; e = { k: 'spark', icon: '✨', text: 'A lucky spark! +15 on this step.' }; this.say(`✨ A lucky spark lands in ${name}’s forge!`); }
    else if (r < 0.8 || !rivals.length || f.coins < 5) { c.jinx = c.step; e = { k: 'gremlin', icon: '🐀', text: 'A forge gremlin got in! This step is harder.' }; this.say(`🐀 A gremlin is loose in ${name}’s forge!`); }
    else { const R = this.pickRand(rivals), rf = this.smiths.get(R.id); f.coins -= 5; rf.coins += 5; e = { k: 'thief', icon: '🦝', text: `${this.room.name(R.id)}’s apprentice pinched 5 coins!` }; this.say(`🦝 ${this.room.name(R.id)}’s apprentice pinched 5 coins from ${name}!`); }
    c.event = { ...e, step: c.step };
    return e;
  }
  score(f, m, now) {
    if (this.phase !== 'forge') return { ok: false, error: 'The forge is closed right now.' };
    const c = f.cur; if (!c || !c.began || m.step !== c.step) return { ok: false, error: 'Start the step first.' };
    if (now - c.at < STEP_INFO[c.step].min) return { ok: false, error: 'Too quick! Play it properly.' };
    let sc = clamp(Math.floor(Number(m.score)), 0, 100); if (!Number.isFinite(sc)) return { ok: false, error: 'Bad score.' };
    if (c.luck === c.step) sc = Math.min(100, sc + 15);
    c.began = false;
    // a combo: perfect-ish steps in a row; every 3rd pays a bonus
    f.streak = sc >= COMBO.at ? (f.streak || 0) + 1 : 0;
    let combo = 0;
    if (f.streak && f.streak % COMBO.every === 0) { combo = f.streak; f.coins += COMBO.coins; this.say(`🔥 ${this.room.name(f.id)} is on fire: ${f.streak} perfect steps in a row!`); this.room.fx('combo', { id: f.id, n: f.streak }); }
    if (c.step === 'pour') {
      c.pours.push(sc);
      const W = WEAPON[c.type];
      if (c.pours.length < W.parts.length) return { ok: true, part: c.pours.length, of: W.parts.length, score: sc, ...(combo ? { combo } : {}) };
      c.scores.pour = Math.round(c.pours.reduce((a, b) => a + b, 0) / c.pours.length);
    } else c.scores[c.step] = sc;
    if (sc >= PERFECT) f.stats.perfect++;
    f.learned.add(c.step);
    const perk = PERKS[c.step] && c.scores[c.step] >= PERFECT ? PERKS[c.step] : null;
    c.luck = null; c.jinx = null;
    c.step = c.steps[c.steps.indexOf(c.step) + 1];
    return { ok: true, score: sc, next: c.step, ...(combo ? { combo } : {}), ...(perk ? { perk: { icon: perk.icon, name: perk.name, about: perk.about } } : {}) };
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
    if (!this.shopOpen()) return { ok: false, error: 'The shop opens with the third order.' };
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
    const power = W.base * m.mult * qPow(q / 100) * (gem === 'ruby' ? 1.15 : 1) * (grip === 'wire' ? 1.08 : 1);
    const speed = W.speed * (0.85 + 0.3 * (W.kind === 'bow' ? sk('string', q) : sk('hammer', q)) / 100) * (gem === 'emerald' ? 1.15 : 1) * (grip === 'silk' ? 1.08 : 1);
    const toughness = W.kind === 'bow' ? sk('bend', q) : (sk('smelt', q) + sk('quench', q)) / 2;
    const guard = (10 + W.base * 0.4) * m.mult * qGuard(toughness / 100) * (gem === 'sapphire' ? 1.25 : 1) * (grip === 'leather' ? 1.1 : 1);
    const stars = q >= 92 ? 5 : q >= 78 ? 4 : q >= 60 ? 3 : q >= 40 ? 2 : 1;
    return { q, power: round1(power), speed: Math.round(speed * 100) / 100, guard: round1(guard), stars };
  }
  finish(id, f, { grip = 'leather', gem = null, name = '', paint = 'natural', auto = false } = {}) {
    const c = f.cur, W = WEAPON[c.type];
    if (!c.mat) c.mat = c.kind === 'bow' ? 'pine' : 'copper';
    for (const k of c.steps) if (k !== 'assemble' && c.scores[k] == null) c.scores[k] = LATE_SCORE;
    if (gem) f.gems[gem]--;
    const st = Forge.make(c.type, c.mat, c.scores, grip, gem);
    // perks from perfect steps
    const perks = c.steps.filter((k) => PERKS[k] && c.scores[k] >= PERFECT);
    for (const k of perks) { const P = PERKS[k]; if (P.power) st.power = round1(st.power * P.power); if (P.speed) st.speed = Math.round(st.speed * P.speed * 100) / 100; if (P.guard) st.guard = round1(st.guard * P.guard); }
    const w = { id: 'w' + (++this.seq), tier: c.tier, for: c.for || 'you', type: c.type, kind: W.kind, mat: c.mat, grip, gem, paint, name: name || c.title || `${MAT[c.mat].name} ${W.name}`, scores: { ...c.scores }, ...st, smith: id,
      perks: perks.map((k) => PERKS[k].key), perkCrit: perks.some((k) => PERKS[k].crit),
      ...(c.legend ? { legend: c.legend, twin: c.twin || null, glow: c.glow || null } : {}) };
    f.rack.push(w); c.step = 'done'; c.began = false; c.weapon = w.id;
    const craft = Math.round(w.power * (1 + w.stars * 0.1));
    f.points += craft; f.stats.craft += craft; f.stats.best = Math.max(f.stats.best, w.q);
    f.coins += forgePay(w.stars);
    f.last = { kind: 'forged', weapon: w.id, craft };
    // the customer's wish
    const R = this.request && REQUESTS.find((x) => x.key === this.request.key);
    if (R && !auto) {
      const ok = !!R.ok({ w, ms: this.room.now() - this.forgeAt, forgeTime: this.s.forgeTime, named: !!name });
      w.req = ok; f.last.req = { ok, icon: R.icon, text: this.request.text, bonus: this.request.bonus };
      if (ok) { f.coins += this.request.bonus; f.points += 20; f.reqs++; }
    }
    this.room.fx('forged', { id, stars: w.stars, weapon: w.type });
    if (w.stars >= 5 && !auto) {
      f.masterworks++;
      // the Masterwork awakens a random elemental spirit: stronger, with its own effect in battle
      // (60% of Masterworks; the stronger spirits are rarer; 1 in 100 awakens the mythic Null Spirit)
      const sp = BT.rollSpirit(this.room.rng), SP = sp && BT.SPIRITS[sp];
      if (sp === 'null') { const X = BT.NULL_MULT; w.spirit = sp; w.power = round1(w.power * X.power); w.guard = round1(w.guard * X.guard); w.speed = Math.round(w.speed * X.speed * 100) / 100; }
      else if (sp) { w.spirit = sp; w.power = round1(w.power * BT.SPIRIT_POWER); if (sp === 'rock') w.guard = round1(w.guard * BT.ROCK_GUARD); }
      if (sp) f.last.spirit = sp;
      this.say(`🌟 ${this.room.name(id)} made a MASTERWORK: ${w.name}!${SP ? ` It awakens: ${SP.icon} ${SP.name}!` : ''}`);
      this.masterworks.push({ id: ++this.seq, at: this.room.now(), smith: id, name: this.room.name(id), w: this.pubWeapon(w), for: c.title || (this.orderFor(c.tier) || {}).title || null });
      if (this.masterworks.length > 6) this.masterworks.shift();
      this.room.fx('masterwork', { id });
    }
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
    for (const p of this.live()) { const f = this.smiths.get(p.id); if (f.cur && f.cur.step !== 'done') this.finish(p.id, f, { auto: true }); }
    this.phase = 'call';
    for (const p of this.live()) {
      const f = this.smiths.get(p.id); f.mvp = null; f.lead = null;
      if (p.bot) { f.stance = this.pickRand(Object.keys(STANCES)); const o = this.live().filter((x) => x.id !== p.id); f.mvp = o.length ? this.pickRand(o).id : null; }
    }
    this.room.fx('call', { monster: this.monsterFor(this.tier).key });
    this.setTimer(CALL_MS, () => this.runSiege());
  }
  weaponOf(f, tier) { return f.rack.find((w) => w.tier === tier) || f.rack[f.rack.length - 1] || null; }

  // ---------------- the battles: every smith's squad down its own lane ----------------
  // The members: you (with your best melee weapon, or your best bow) and each companion with the weapon
  // made for them (or your newest one if it went missing).
  // The weapon you lead with: the one you picked, else the best against this wave's weakness.
  leadOf(f, M) {
    const pick = f.lead && f.rack.find((w) => w.id === f.lead); if (pick) return pick;
    const best = (list) => list.slice().sort((a, b) => b.power * BT.traitVs(M, b.type) - a.power * BT.traitVs(M, a.type))[0];
    return best(f.rack.filter((w) => w.kind !== 'bow')) || best(f.rack);
  }
  squadOf(id, f) {
    const lw = this.leadOf(f, this.monsterFor(this.tier));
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
      const count = waveCount(this.tier, M, members.length);
      const escorts = prevM && !M.boss ? [prevM] : prevM ? [prevM] : [];
      const lane = BT.simulateLane({ members, mon: M, escorts: this.tier >= 2 ? escorts : [], tier: this.tier, stance: st, D, rng, count, ref: this.refFor(this.tier) });
      lane.id = p.id; lane.name = this.room.name(p.id); lane.stance = f.stance;
      lanes.set(p.id, lane);
    }
    const all = [...lanes.values()], ranked = all.slice().sort((a, b) => b.dmg - a.dmg), mvp = ranked[0] || null;
    for (const L of all) {
      const f = this.smiths.get(L.id), you = L.squad.find((m) => m.kind === 'you') || {};
      // a win pays the wave's bounty (bigger every order); a loss pays only a little for the damage done
      const coins = L.won ? bountyOf(this.tier) : lossPay(L.dmg), pts = Math.round(L.dmg / 10 + (L.won ? 30 : 0) + (you.ko == null ? 15 : 0));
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
  pubWeapon(w) { return w ? { id: w.id, type: w.type, kind: w.kind || (WEAPON[w.type] || {}).kind, paint: w.paint || 'natural', mat: w.mat, gem: w.gem, grip: w.grip, name: w.name, q: w.q, stars: w.stars, power: w.power, speed: w.speed, guard: w.guard, tier: w.tier, perks: w.perks || [], scores: w.scores || {}, req: w.req == null ? null : w.req, ...(w.legend ? { legend: w.legend, twin: w.twin, glow: w.glow } : {}), ...(w.spirit && BT.SPIRITS[w.spirit] ? { spirit: { key: w.spirit, ...BT.SPIRITS[w.spirit] } } : {}) } : null; }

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

  // ---------------- the Endless Siege ----------------
  // The finale: everyone together, each carrying their strongest weapon, against waves that grow ENDLESS_GROW
  // tougher every time. It ends when the crew falls; the best wave is the crew's record (saved in Career).
  maybeEndless() {
    if (this.endlessStarted || this.s.endless === false || this.s.endless === 'false') return false;
    if (!this.live().some((p) => this.smiths.get(p.id).rack.length)) return false;
    this.endlessStarted = true; this.room.cancel(this.timer);
    this.endless = { wave: 0, best: this.career ? this.career.endless || 0 : 0, done: false };
    this.phase = 'endlessIntro'; this.siege = null;
    this.say('♾️ The ENDLESS SIEGE! Everyone together, your best weapons, wave after wave. How long can you hold?');
    this.room.fx('endless');
    this.setTimer(ENDLESS_INTRO_MS, () => this.endlessWave());
    return true;
  }
  endlessWave() {
    const E = this.endless; if (!E || E.done) return;
    E.wave++;
    const rng = this.room.rng, D = this.diff(), n = E.wave;
    const pool = ['dagger', 'shortsword', 'axe', 'shortbow', 'spear', 'mace', 'longsword', 'warhammer', 'dunerats', 'jackals', 'crystalgolems', 'cavetrolls', 'cloudwolves', 'thunderwyverns', 'skyogres'];
    const bosses = ['trollking', 'greatsword', 'sunwyrm', 'geodeking', 'tempest'];
    const M = MONSTERS[n % 5 === 0 ? bosses[(n / 5 - 1) % bosses.length] : pool[Math.min(pool.length - 1, Math.floor((n - 1) * 0.8)) - (n % 2)] || pool[0]];
    const prevM = MONSTERS[pool[Math.max(0, Math.min(pool.length - 1, n - 3))]];
    const base = this.career ? this.refFor() : this.refFor(Math.max(0, this.seqList.length - 1));
    const ref = { ...base, ramp: base.ramp * 0.8 * Math.pow(ENDLESS_GROW, n - 1) };
    const ps = this.live().filter((p) => this.smiths.get(p.id).rack.length), lanes = new Map(), parties = [];
    for (let i = 0; i < ps.length; i += PARTY) parties.push(ps.slice(i, i + PARTY));
    if (parties.length > 1 && parties[parties.length - 1].length < PARTY - 1) { const all = ps.slice(), k = parties.length; parties.length = 0; for (let i = 0; i < k; i++) parties.push(all.filter((_, j) => j % k === i)); }
    parties.forEach((party, pi) => {
      const members = party.map((p) => { const f = this.smiths.get(p.id), w = f.rack.slice().sort((a, b) => b.power * BT.traitVs(M, b.type) - a.power * BT.traitVs(M, a.type))[0]; return { id: p.id, kind: 'mate', name: this.room.name(p.id), w, pub: this.pubWeapon(w), ranged: w.kind === 'bow' }; });
      const stances = party.map((p) => STANCES[this.smiths.get(p.id).stance] || STANCES.aggressive), avg = (k) => stances.reduce((a, s) => a + s[k], 0) / stances.length;
      const lane = BT.simulateLane({ members, mon: M, escorts: n >= 3 ? [prevM] : [], tier: Math.min(7, n + 2), stance: { dmg: avg('dmg'), taken: avg('taken'), key: 'crew' }, D, rng, count: waveCount(Math.min(8, 2 + n), M, members.length), ref });
      lane.id = 'party' + pi; lane.name = parties.length > 1 ? `Party ${pi + 1}` : 'The crew'; lane.stance = 'crew'; lane.members = party.map((p) => p.id);
      lanes.set(lane.id, lane);
    });
    const all = [...lanes.values()], wins = all.filter((L) => L.won).length, won = all.length > 0 && wins * 2 >= all.length;
    const dealt = new Map(); for (const L of all) for (const m of L.squad) dealt.set(m.id, (dealt.get(m.id) || 0) + m.dmg);
    const ranked = [...dealt].sort((a, b) => b[1] - a[1]);
    for (const p of ps) {
      const f = this.smiths.get(p.id), d = dealt.get(p.id) || 0, pts = Math.round(d / 20) + (won ? 5 * n : 0);
      f.points += pts; f.stats.dmg += d; f.coins += won ? 5 * n : 0;
      f.last = { kind: 'siege', dmg: d, rank: ranked.findIndex(([id]) => id === p.id) + 1, of: ps.length, coins: won ? 5 * n : 0, pts, ko: null, called: false, won };
    }
    const playMs = Math.round(Math.min(45000, Math.max(10000, Math.max(0, ...all.map((L) => L.length)) * 1000 + 3000)));
    this.siege = { tier: this.tier, monster: M, playMs, lanes, crew: true, mvp: ranked[0] ? ranked[0][0] : null, won, wins, of: all.length, wave: n, endless: true, best: E.best,
      heroes: ranked.map(([id, dmg]) => ({ id, name: this.room.name(id), w: this.pubWeapon((this.smiths.get(id) || { rack: [] }).rack.slice().sort((a, b) => b.power - a.power)[0]), dmg, won })) };
    this.phase = 'arena';
    this.say(`♾️ Wave ${n}: ${M.icon} ${M.name}${M.boss ? ' (a BOSS!)' : ''}`);
    this.room.fx('siege', { monster: M.key });
    this.setTimer(playMs, () => this.endlessResults());
  }
  endlessResults() {
    const E = this.endless; if (!E || this.phase !== 'arena') return;
    const S = this.siege; this.phase = 'results';
    if (S.won) { this.say(`🛡️ Wave ${E.wave} held! Here comes wave ${E.wave + 1}…`); this.room.fx('won'); this.setTimer(Math.round(RESULTS_MS * 0.6), () => this.endlessWave()); return; }
    E.done = true; E.reached = E.wave - 1; const record = E.reached > E.best; E.best = Math.max(E.best, E.reached); S.record = record; S.reached = E.reached;
    this.say(`💀 The crew fell on wave ${E.wave}. ${E.reached} wave${E.reached === 1 ? '' : 's'} survived${record ? ': a NEW RECORD!' : '.'}`);
    this.room.fx('lost');
    if (this.career) { this.career.endless = E.best; this.career.saved = FC.saveCrew(this.room, this.room.list(), { stop: this.career.stop + (this.career.advance ? 1 : 0), legends: this.career.legends, town: this.career.town, endless: E.best }); }
    this.setTimer(RESULTS_MS, () => this.end());
  }
  endlessNext() { if (this.phase === 'endlessIntro') return this.endlessWave(); if (this.phase === 'arena') return this.endlessResults(); if (this.phase === 'results') return this.endless.done ? this.end() : this.endlessWave(); }

  // ---------------- the end ----------------
  end() {
    if (this.maybeEndless()) return;
    this.phase = 'over'; this.endsAt = 0; this.room.cancel(this.timer);
    const st = this.standings(), all = [...this.smiths].filter(([id]) => this.room.get(id));
    const bestW = all.flatMap(([, f]) => f.rack).sort((a, b) => b.q - a.q || b.power - a.power)[0];
    const dmg = all.slice().sort((a, b) => b[1].stats.dmg - a[1].stats.dmg)[0];
    const rich = all.slice().sort((a, b) => b[1].coins - a[1].coins)[0];
    const champ = this.tour && this.tour.champ && this.smiths.has(this.tour.champ) ? this.tour.champ : null;
    const most = (k) => { const b = all.slice().sort((a, c) => (c[1][k] || 0) - (a[1][k] || 0))[0]; return b && b[1][k] > 0 ? b : null; };
    const mw = most('masterworks'), fav = most('reqs');
    this.awards = [
      mw && { icon: '⚜️', title: 'Guild Legend', id: mw[0], why: `${mw[1].masterworks} Masterwork${mw[1].masterworks === 1 ? '' : 's'}` },
      fav && { icon: '📜', title: 'Customer’s Favourite', id: fav[0], why: `${fav[1].reqs} request${fav[1].reqs === 1 ? '' : 's'} met` },
      bestW && { icon: '🌟', title: 'Master Smith', id: bestW.smith, why: `${bestW.name} · quality ${bestW.q}` },
      dmg && dmg[1].stats.dmg > 0 && { icon: '💥', title: 'Arena Hero', id: dmg[0], why: `${dmg[1].stats.dmg} damage` },
      champ && { icon: '👑', title: 'Grand Champion', id: champ, why: 'Won the Grand Tournament' },
      rich && { icon: '💰', title: 'Shrewd Merchant', id: rich[0], why: `${rich[1].coins} coins left` },
      this.endless && this.endless.done && { icon: '♾️', title: 'Last Stand', id: null, name: 'Everyone', why: `${this.endless.reached} Endless Siege wave${this.endless.reached === 1 ? '' : 's'} survived${this.endless.reached >= this.endless.best && this.endless.reached > 0 ? ' (record!)' : ''}` },
    ].filter(Boolean).map((a) => ({ ...a, name: a.id ? this.room.name(a.id) : a.name }));
    this.room.fx('win', { id: st[0] && st[0].id });
  }
  next() {
    // the host's "skip": move the current phase along
    if (this.endless && this.phase !== 'over') return this.endlessNext();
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
      plan: this.seqList.map((k) => ({ key: k, kind: WEAPON[k].kind, name: WEAPON[k].name, icon: WEAPON[k].icon, monster: MONSTERS[k].name, micon: MONSTERS[k].icon })), stances: STANCES, steps: STEPS, stepInfo: STEP_INFO, shopOpen: this.shopOpen(), shopTier: SHOP_TIER, career: this.careerView ? this.careerView() : null,
      bounty: inTier ? bountyOf(this.tier) : 0, fair: inTier ? this.fairMats(this.tier) : null, difficulty: this.s.difficulty, bets: this.s.bets, ores: MAT,
      traits: TRAITS, perkInfo: PERKS, request: this.phase === 'forge' || this.phase === 'road' ? this.request : null };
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
      siege: (this.phase === 'arena' || this.phase === 'results') && this.siege ? { ...this.siege, lanes: undefined, show: this.tvLanes() } : null,
      endless: this.endless ? { wave: this.endless.wave, best: this.endless.best, done: this.endless.done, reached: this.endless.reached == null ? null : this.endless.reached } : null,
      stanceCount: ['call', 'duelCall', 'tourneyCall'].includes(this.phase) ? (() => { const c = { aggressive: 0, defensive: 0, counter: 0 }; for (const p of this.live()) c[this.smiths.get(p.id).stance]++; return c; })() : null,
      tour: this.tourView(), standings: st.slice(0, 10), players: st.length, ticker: this.ticker, awards: this.phase === 'over' ? this.awards : null,
      master: this.masterworks.slice(-3).map((m) => ({ ...m, ago: this.room.now() - m.at })),
      cheers: (this.cheers || []).filter((x) => this.room.now() - x.at < 3000).map((x) => ({ k: x.k, name: x.name, e: x.e })),
    };
  }
  view(p) {
    const f = this.smith(p), st = this.standings(), c = f.cur, S = this.siege;
    return {
      ...this.common(),
      me: { id: p.id, coins: f.coins, points: f.points, tools: f.tools, gems: f.gems, stance: f.stance, mvp: f.mvp, bet: f.bet, pick: f.pick, jobs: f.jobs, jobCap: JOB.cap, last: f.last, streak: f.streak || 0,
        lead: this.phase === 'call' ? (this.career ? (f.lead || (f.rack.filter((x) => x.legend === this.stopNow().key).pop() || {}).id || null) : (this.leadOf(f, this.monsterFor(this.tier)) || {}).id || null) : null,
        rank: st.findIndex((x) => x.id === p.id) + 1, of: st.length, stats: f.stats,
        cur: c ? { tier: c.tier, type: c.type, kind: c.kind, steps: c.steps, step: c.step, learn: c.step !== 'done' && !f.learned.has(c.step), mat: c.mat, pours: c.pours.length, scores: c.scores, began: c.began, event: c.event || null, jinx: c.jinx === c.step, luck: c.luck === c.step, weapon: c.weapon ? this.pubWeapon(f.rack.find((x) => x.id === c.weapon)) : null } : null,
        rack: f.rack.map((w) => this.pubWeapon(w)) },
      ores: ORES, woods: WOODS, paints: PAINTS, tools: TOOLS, toolCost: TOOL_COST, gems: GEMS, grips: GRIPS, weapons: WEAPONS, beats: BEATS, zone: this.diff().zone * (c && c.jinx === c.step ? 0.72 : 1),
      smiths: this.phase === 'call' ? this.live().filter((x) => x.id !== p.id).map((x) => { const w = this.weaponOf(this.smiths.get(x.id), this.tier); return { id: x.id, name: this.room.name(x.id), power: w ? w.power : 0, stars: w ? w.stars : 0 }; }).sort((a, b) => b.power - a.power).slice(0, 30) : null,
      siege: S && (this.phase === 'arena' || this.phase === 'results') ? { won: S.won, monster: S.monster, playMs: S.playMs, mvp: S.mvp ? { id: S.mvp, name: this.room.name(S.mvp) } : null, me: S.heroes.find((h) => h.id === p.id) || null, lane: S.lanes.get(p.id) || [...S.lanes.values()].find((L) => L.members && L.members.includes(p.id)) || null, crew: !!S.crew, reveal: this.phase === 'results', wave: S.wave || 0, endless: !!S.endless } : null,
      endless: this.endless ? { wave: this.endless.wave, best: this.endless.best, done: this.endless.done, reached: this.endless.reached == null ? null : this.endless.reached } : null,
      tour: this.tourView(), standings: this.phase === 'over' || this.phase === 'results' ? st.slice(0, 10) : null, awards: this.phase === 'over' ? this.awards : null,
      out: this.tour && this.tour.out.has(p.id) ? this.tour.out.get(p.id) : null,
    };
  }
}

// ======================= Co-op Career: the Road of Legends =======================
// The room is one crew (box/games/forge-career.js has the road, the legends and the saving). Each stop:
// 'road' (the crew walks on; someone asks for a legend) → 'forge' (everyone forges their own copy of the
// legend in its legendary metal) → 'call' (stances) → 'arena' (the crew fights the stop's monsters
// together, in parties of up to PARTY) → 'results' (a win moves the crew on and is saved; a loss means
// trying the stop again). The waves scale with the crew: more smiths, more (and tougher) monsters.
const PARTY = 5;
const CREW_RAMP = 0.025, SOLO_RAMP = 1.3; // each extra smith makes the road this much harder (to 10 smiths)
class Career extends Forge {
  constructor(room, s) {
    super(room, s);
    this.plan = []; this.career = { stop: 0, start: 0, legends: [], saved: false, from: null, wins: 0, tries: 0, last: null, town: FC.cleanTown(null), endless: 0, path: 'safe', votes: new Map() };
  }
  start() {
    const c = FC.loadCrew(this.room, this.room.list());
    Object.assign(this.career, { stop: c.stop, start: c.stop, legends: c.legends, saved: c.saved, from: c.from, town: c.town, endless: c.endless });
    for (const p of this.room.list()) this.smith(p);
    this.nextTier();
  }
  stopNow() { return FC.stopAt(this.career.stop); }
  get seqList() { const at = this.career ? this.career.start : 0; return Array.from({ length: Math.max(1, Number(this.s.stops) || 3) }, (_, i) => FC.stopAt(at + i).type); }
  orderFor() { return null; }
  squadAt() { return []; }
  weaponAt() { const S = this.stopNow(); return { ...WEAPON[S.type], name: S.name, legend: S.key, mat: S.mat, twin: S.twin || null, glow: S.glow }; }
  monsterFor() { return MONSTERS[this.stopNow().monster]; }
  shopOpen() { return this.career.stop >= SHOP_TIER || this.tier >= 1 || this.phase !== 'forge'; }
  // Forging a legend gets harder down the road: tighter zones every stop (and every lap of the Far Road).
  diff() { const D = super.diff(), S = this.stopNow(); return { ...D, zone: D.zone * Math.max(0.55, 1 - 0.035 * Math.min(S.i, 14)) * (1 + 0.05 * this.career.town.b.smithy) }; }
  saveNow(stop) { this.career.saved = FC.saveCrew(this.room, this.room.list(), { stop, legends: this.career.legends, town: this.career.town, endless: this.career.endless }); }
  act(p, m) {
    const C = this.career;
    if (m && m.op === 'path') {
      if (this.phase !== 'road') return { ok: false, error: 'Vote on the trail while the crew is on the road.' };
      if (!has(FC.PATH_RULE, m.v)) return { ok: false, error: 'Pick a trail.' };
      C.votes.set(p.id, m.v); return { ok: true };
    }
    if (m && m.op === 'build') {
      if (!['road', 'results', 'over'].includes(this.phase)) return { ok: false, error: 'Build in town between battles.' };
      if (!has(FC.TOWN, m.key)) return { ok: false, error: 'Pick a building.' };
      const lv = C.town.b[m.key]; if (lv >= 3) return { ok: false, error: 'That one is fully built.' };
      const cost = FC.TOWN_COST[lv]; if (C.town.funds < cost) return { ok: false, error: 'Not enough town funds.' };
      C.town.funds -= cost; C.town.b[m.key] = lv + 1;
      this.say(`🏘️ ${this.room.name(p.id)} built the ${FC.TOWN[m.key].name} up to level ${lv + 1}!`);
      this.saveNow(C.stop + (C.advance ? 1 : 0));
      return { ok: true };
    }
    return super.act(p, m);
  }
  newOrder(id, f) {
    const S = this.stopNow(), W = WEAPON[S.type], steps = stepsFor(S.type, Math.min(2, S.i));
    f.cur = { tier: this.tier, for: 'you', type: S.type, kind: W.kind, steps, step: steps[0], mat: S.mat, at: 0, began: false, scores: {}, pours: [], title: S.name, legend: S.key, twin: S.twin || null, glow: S.glow };
    f.jobs = 0; f.job = null;
    const p = this.room.get(id); if (p && p.bot) this.botForge(id);
  }
  nextTier() {
    if (this.career.advance) { this.career.advance = false; this.career.stop++; }
    this.tier++;
    if (this.tier >= (Number(this.s.stops) || 3)) return this.end();
    this.phase = 'road'; this.siege = null; this.earlyAt = 0; this.career.votes = new Map();
    // bots pick a trail too (they like danger a little)
    for (const p of this.room.list()) if (p.bot) this.career.votes.set(p.id, this.room.rng() < 0.4 ? 'peril' : 'safe');
    const S = this.stopNow();
    this.say(this.career.last === 'lost' ? `🔁 Back to ${S.place}: ${S.who} still needs ${S.name}.` : `🛤️ On the road to ${S.place}… ${S.who} needs ${S.name}!`);
    this.room.fx('road', { stop: S.i });
    this.setTimer(CAREER_ROAD_MS, () => this.openForge());
  }
  openForge() {
    if (this.phase !== 'road') return;
    this.phase = 'forge'; this.earlyAt = 0; this.forgeAt = this.room.now(); if (this.stopNow().i > 0) this.pickRequest(); else this.request = null;
    // the trail: most votes wins (a tie takes the safe one)
    const C = this.career, v = [...C.votes.values()], peril = v.filter((x) => x === 'peril').length;
    C.path = peril > v.length - peril ? 'peril' : 'safe';
    const trail = this.stopNow().paths[C.path === 'peril' ? 1 : 0];
    this.say(C.path === 'peril' ? `💀 The crew takes ${trail}: tougher monsters, bigger rewards!` : `🛡️ The crew takes ${trail}. Slow and steady.`);
    const mine = 8 * C.town.b.mine;
    for (const p of this.room.list()) { const f = this.smith(p); this.newOrder(p.id, f); if (mine) f.coins += mine; }
    const S = this.stopNow(); this.say(`📜 ${S.who}: forge ${S.name}!`);
    this.room.fx('order', { tier: this.tier, weapon: S.type });
    this.setTimer(this.s.forgeTime * 1000, () => this.closeForge());
  }
  // The wave's fixed strength: a fair copy of this legend (REF_Q quality), harder every stop, every lap
  // and with every extra smith in the crew.
  refFor() {
    const S = this.stopNow(), W = WEAPON[S.type], m = MAT[S.mat].mult * (1 + 0.08 * S.lap), n = Math.min(10, Math.max(1, this.live().length));
    // a lone smith fights the whole wave without anyone to share the blows, so the road is tuned up for one
    const ramp = (0.9 + 0.05 * Math.min(S.i, 20)) * (1 + CREW_RAMP * (n - 1)) * (n === 1 ? SOLO_RAMP : 1);
    const C = this.career, trail = FC.PATH_RULE[C.path] || FC.PATH_RULE.safe;
    return { pow: W.base * m * qPow(REF_Q), guard: (10 + W.base * 0.4) * m * qGuard(REF_Q), ramp: ramp * trail.ramp * (1 - 0.05 * C.town.b.barracks) };
  }
  runSiege() {
    if (this.phase !== 'call') return;
    const rng = this.room.rng, M = this.monsterFor(), D = this.diff(), st0 = this.stopNow(), ref = this.refFor();
    const prevM = st0.i > 0 ? MONSTERS[FC.stopAt(st0.i - 1).monster] : null;
    const ps = this.live().filter((p) => this.smiths.get(p.id).rack.length), lanes = new Map(), parties = [];
    for (let i = 0; i < ps.length; i += PARTY) parties.push(ps.slice(i, i + PARTY));
    // even the parties out (no party of one next to a full one)
    if (parties.length > 1 && parties[parties.length - 1].length < PARTY - 1) { const all = ps.slice(), k = parties.length; parties.length = 0; for (let i = 0; i < k; i++) parties.push(all.filter((_, j) => j % k === i)); }
    parties.forEach((party, pi) => {
      const members = party.map((p) => { const f = this.smiths.get(p.id), w = (f.lead && f.rack.find((x) => x.id === f.lead)) || f.rack.filter((x) => x.legend === st0.key).pop() || f.rack.slice().sort((a, b) => b.power - a.power)[0]; return { id: p.id, kind: 'mate', name: this.room.name(p.id), w, pub: this.pubWeapon(w), ranged: w.kind === 'bow' }; });
      const stances = party.map((p) => STANCES[this.smiths.get(p.id).stance] || STANCES.aggressive), avg = (k) => stances.reduce((a, s) => a + s[k], 0) / stances.length;
      const st = { dmg: avg('dmg'), taken: avg('taken'), key: 'crew' };
      const lane = BT.simulateLane({ members, mon: M, escorts: prevM && st0.i >= 2 ? [prevM] : [], tier: Math.min(7, st0.i), stance: st, D, rng, count: waveCount(Math.max(1, Math.min(8, st0.i)), M, members.length), ref });
      lane.id = 'party' + pi; lane.name = parties.length > 1 ? `Party ${pi + 1}` : 'The crew'; lane.stance = 'crew'; lane.members = party.map((p) => p.id);
      lanes.set(lane.id, lane);
    });
    const all = [...lanes.values()], wins = all.filter((L) => L.won).length, won = all.length > 0 && wins * 2 >= all.length;
    // MVP: the smith who dealt the most damage
    const dealt = new Map(); for (const L of all) for (const m of L.squad) dealt.set(m.id, (dealt.get(m.id) || 0) + m.dmg);
    const mvp = [...dealt].sort((a, b) => b[1] - a[1])[0];
    for (const p of ps) {
      const f = this.smiths.get(p.id), L = all.find((x) => x.members.includes(p.id)), me = L.squad.find((m) => m.id === p.id) || {};
      const called = !!(mvp && f.mvp === mvp[0]);
      const pay = (FC.PATH_RULE[this.career.path] || FC.PATH_RULE.safe).coins * (1 + 0.15 * this.career.town.b.market);
      const coins = Math.round((won ? 20 + 6 * Math.min(st0.i, 15) : lossPay(me.dmg || 0)) * pay) + (called ? 10 : 0), pts = Math.round((me.dmg || 0) / 10 + (won ? 40 : 0) + (me.ko == null ? 15 : 0)) + (called ? 10 : 0);
      f.coins += coins; f.points += pts; f.stats.arena += pts; f.stats.dmg += me.dmg || 0;
      f.last = { kind: 'siege', dmg: me.dmg || 0, rank: [...dealt].sort((a, b) => b[1] - a[1]).findIndex(([id]) => id === p.id) + 1, of: ps.length, coins, pts, ko: me.ko == null ? null : me.ko, called, won };
    }
    const playMs = Math.round(Math.min(60000, Math.max(12000, Math.max(0, ...all.map((L) => L.length)) * 1000 + 3500)));
    this.siege = { tier: this.tier, monster: M, playMs, lanes, crew: true, mvp: mvp ? mvp[0] : null, won, wins, of: all.length,
      heroes: [...dealt].sort((a, b) => b[1] - a[1]).map(([id, dmg]) => ({ id, name: this.room.name(id), w: this.pubWeapon((this.smiths.get(id) || { rack: [] }).rack.slice(-1)[0]), dmg, won })) };
    this.career.tries++;
    if (won) {
      const best = ps.map((p) => ({ p, w: this.smiths.get(p.id).rack.filter((x) => x.legend === st0.key).pop() })).filter((x) => x.w).sort((a, b) => b.w.q - a.w.q)[0];
      this.career.legends.push({ key: st0.key, name: st0.name, lap: st0.lap, by: best ? this.room.name(best.p.id) : '', q: best ? best.w.q : 0 });
      // saved now; the crew moves on to the next stop when the road starts again (so the battle and its
      // results still show this stop)
      this.career.wins++; this.career.last = 'won'; this.career.advance = true;
      const funds = FC.fundsFor(st0.i, true) * (FC.PATH_RULE[this.career.path] || FC.PATH_RULE.safe).funds; this.career.town.funds += funds; this.career.gained = funds;
      this.saveNow(this.career.stop + 1);
    } else { this.career.last = 'lost'; this.career.gained = FC.fundsFor(st0.i, false); this.career.town.funds += this.career.gained; this.saveNow(this.career.stop); }
    this.phase = 'arena';
    this.room.fx('siege', { monster: M.key });
    this.setTimer(playMs, () => this.siegeResults());
  }
  siegeResults() {
    if (this.phase !== 'arena') return;
    const S = this.siege, st = this.stopNow(); this.phase = 'results';
    this.say(S.won ? `🏆 The road past ${st.place} is clear! ${st.name} joins the crew’s legends.` : `💨 The ${S.monster.name} held ${st.place}… we try again!`);
    this.room.fx(S.won ? 'won' : 'lost');
    this.setTimer(RESULTS_MS, () => this.nextTier());
  }
  tvLanes() { const S = this.siege; return S ? [...S.lanes.values()].slice(0, 6) : null; }
  end() {
    if (this.maybeEndless()) return;
    super.end();
    const C = this.career, crewBest = [...this.smiths].filter(([id]) => this.room.get(id)).sort((a, b) => b[1].stats.dmg - a[1].stats.dmg)[0];
    this.awards = [
      { icon: '🛤️', title: 'Road of Legends', id: null, name: 'The crew', why: `${C.wins} stop${C.wins === 1 ? '' : 's'} cleared tonight · now at stop ${C.stop + 1}${C.saved ? ' (saved)' : ''}` },
      { icon: '🏘️', title: 'Home Town', id: null, name: 'The crew', why: `🪙 ${C.town.funds} town funds · ${Object.values(C.town.b).reduce((a, b) => a + b, 0)} building levels` },
      ...this.awards.filter((a) => a.title !== 'Grand Champion' && a.title !== 'Shrewd Merchant'),
    ];
    void crewBest;
  }
  careerView() {
    const C = this.career, S = this.stopNow(), road = [];
    for (let i = Math.max(0, C.stop - 2); i < C.stop + 5; i++) { const s = FC.stopAt(i); road.push({ i, key: s.key, place: s.place, name: s.name, icon: s.icon, type: s.type, mat: s.mat, twin: s.twin || null, glow: s.glow, lap: s.lap, biome: s.biome, region: s.region, regionIcon: s.regionIcon, done: i < C.stop, here: i === C.stop }); }
    const votes = { safe: 0, peril: 0 }; for (const v of C.votes.values()) votes[v]++;
    return { stop: C.stop, start: C.start, lap: S.lap, age: S.lap + 1, saved: C.saved, last: C.last, wins: C.wins, legends: C.legends.slice(-12), endless: C.endless, gained: C.gained || 0,
      region: { key: S.region, name: S.regionName, icon: S.regionIcon }, path: C.path, paths: S.paths, votes, pathRule: FC.PATH_RULE,
      town: { funds: C.town.funds, b: C.town.b, cost: FC.TOWN_COST, defs: FC.TOWN },
      here: { i: S.i, biome: S.biome, place: S.place, who: S.who, icon: S.icon, look: S.look, ask: S.ask, name: S.name, type: S.type, mat: S.mat, matName: MAT[S.mat].name, twin: S.twin || null, glow: S.glow, monster: MONSTERS[S.monster], boss: !!MONSTERS[S.monster].boss }, road: road.map((r) => ({ ...r, boss: !!(MONSTERS[FC.stopAt(r.i).monster] || {}).boss })) };
  }
  next() { if (this.phase === 'road' && !this.endless) return this.openForge(); return super.next(); }
}

module.exports = {
  key: 'forge', name: 'JustForge', min: 1, best: [2, 16], fields, defaults,
  show: { facts: false },
  practice: false, // the dagger is the warm-up
  partyFit,
  difficulty: { key: 'difficulty', values: { easy: 'easy', medium: 'medium', hard: 'hard' } },
  create: (room, settings) => (settings && settings.mode === 'career' ? new Career(room, settings) : new Forge(room, settings)),
  _test: { PERKS, PERFECT, REQUESTS, COMBO, TRAITS, Career, FC,WEAPONS, WEAPON, WOODS, PAINTS, stepsFor, ALL_STEPS, TIER_SETS, MONSTERS, ORES, TOOLS, TOOL_COST, GEMS, GRIPS, STEPS, STEP_INFO, STANCES, BEATS, CHAMPIONS, LATE_SCORE, JOB, Forge, minutesOf, START_COINS, bountyOf, lossPay, forgePay, waveCount },
};
