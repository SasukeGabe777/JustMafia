'use strict';
// JustForge rules: forging, the Arena siege, the Grand Tournament, bots on a virtual clock.
//   node tools/test-box-forge.js
const assert = require('node:assert/strict');
const { VirtualClock } = require('../clock');
const { BoxRoom } = require('../box/room');
const def = require('../box/games/forge');
const X = def._test;
let passed = 0;
const test = (n, fn) => { fn(); passed++; console.log('  ✓ ' + n); };

const run = (room, clock, until = (g) => g.phase === 'over', cap = 200000) => { let i = 0; while (!until(room.game) && clock.step()) if (++i > cap) throw new Error('never got there: ' + room.game.phase); };
const make = (bots, settings = {}, seed = 1) => {
  const clock = new VirtualClock(), room = new BoxRoom('TEST', def, { clock, seed });
  Object.assign(room.settings, settings);
  if (bots) room.addBots(bots);
  return { clock, room };
};
// Play one step for a human: begin, wait the minimum, score.
const play = (room, clock, p, step, score, extra = {}) => {
  const b = room.act(p, { op: 'begin', step, ...extra }); assert.equal(b.ok, true, 'begin ' + step + ': ' + b.error);
  advance(clock, X.STEP_INFO[step].min + 10);
  return room.act(p, { op: 'score', step, score });
};
// Move the virtual clock on by ms, running every timer due on the way.
const advance = (clock, ms) => { const to = clock.now() + ms; for (;;) { let n = null; for (const e of clock.queue.values()) if (!n || e.at < n.at) n = e; if (!n || n.at > to) break; clock.step(); } clock.t = to; };
const human = (room) => { const p = room.join('Ana').player; p.sockets = 1; return p; };

for (const n of [1, 6, 40]) {
  test(`bots play a whole game with ${n} smith${n > 1 ? 's' : ''}; results() lists everyone best-first`, () => {
    const { clock, room } = make(n, { tiers: n === 40 ? 3 : 5, forgeTime: 120 });
    assert(room.start().ok);
    run(room, clock);
    const r = room.game.results(); assert.equal(r.length, n);
    const st = room.game.standings(); for (let i = 1; i < st.length; i++) assert(st[i - 1].points >= st[i].points);
    for (const [, f] of room.game.smiths) assert.equal(f.rack.length, n === 40 ? 3 : 5, 'one weapon per tier');
    assert(room.game.awards && room.game.awards.length >= 2);
  });
}

test('every tier set forges harder weapons in order and ends on a big one', () => {
  for (const [k, set] of Object.entries(X.TIER_SETS)) {
    assert.equal(set.length, Number(k));
    for (let i = 1; i < set.length; i++) assert(X.WEAPON[set[i]].base > X.WEAPON[set[i - 1]].base);
    assert(X.WEAPON[set[set.length - 1]].base >= 54);
    assert(set.some((k) => X.WEAPON[k].kind === 'bow'), 'every game has a bow to make');
  }
});

test('a human forges a weapon step by step; quality comes from the scores, ore costs coins', () => {
  const { clock, room } = make(0, { tiers: 3 }); const p = human(room); room.start();
  const g = room.game, f = g.smiths.get(p.id);
  assert.equal(f.cur.step, 'smelt');
  assert.equal(room.act(p, { op: 'begin', step: 'smelt', mat: 'bronze' }).ok, false, 'better ores come with the shop');
  assert.equal(play(room, clock, p, 'smelt', 90, { mat: 'copper' }).ok, true);
  assert.equal(f.coins, X.START_COINS);
  assert.equal(f.cur.step, 'pour'); // a dagger has one mould
  assert.equal(play(room, clock, p, 'pour', 80).next, 'hammer');
  assert.equal(play(room, clock, p, 'hammer', 70).next, 'assemble', 'the first order skips quench and grind (the slow build)');
  assert.equal(room.act(p, { op: 'assemble', grip: 'wire', paint: 'lava' }).ok, false, 'unknown paint');
  const r = room.act(p, { op: 'assemble', grip: 'wire', gem: '', paint: 'crimson', name: '  Little <b>Bite</b>  ' });
  assert.equal(r.ok, true, r.error);
  const w = f.rack[0];
  assert.equal(w.q, Math.round((0.2 * 90 + 0.15 * 80 + 0.3 * 70) / 0.65)); assert.equal(w.paint, 'crimson');
  assert.equal(w.mat, 'copper'); assert(!/[<>]/.test(w.name), 'markup stripped from the name');
  assert.equal(f.cur.step, 'done');
});

test('a weapon with more parts needs a pour per mould', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game; g.closeForge(); g.runSiege(); g.siegeResults(); g.nextTier(); // to the Short Sword (2 parts)
  const f = g.smiths.get(p.id); assert.equal(f.cur.type, 'shortsword');
  play(room, clock, p, 'smelt', 50, { mat: 'copper' });
  const a = play(room, clock, p, 'pour', 100); assert.equal(a.part, 1); assert.equal(f.cur.step, 'pour');
  play(room, clock, p, 'pour', 50); assert.equal(f.cur.step, 'hammer'); assert.equal(f.cur.scores.pour, 75);
  play(room, clock, p, 'hammer', 50); assert.equal(f.cur.step, 'quench', 'the second order adds quench'); play(room, clock, p, 'quench', 50); assert.equal(f.cur.step, 'assemble');
});

test('bows are carved from wood, bent and strung; full metal steps from the third order', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game; for (let i = 0; i < 2; i++) { g.closeForge(); g.runSiege(); g.siegeResults(); g.nextTier(); }
  const f = g.smiths.get(p.id); assert.equal(f.cur.type, 'shortbow'); assert.deepEqual(f.cur.steps, ['carve', 'bend', 'string', 'assemble']);
  assert.equal(room.act(p, { op: 'begin', step: 'carve', mat: 'iron' }).ok, false, 'bows need wood');
  assert.equal(g.view(p).me.cur.learn, true, 'a step never played before is taught');
  f.coins = 100; play(room, clock, p, 'carve', 80, { mat: 'ash' }); play(room, clock, p, 'bend', 70); play(room, clock, p, 'string', 90);
  assert.equal(room.act(p, { op: 'assemble', grip: 'silk' }).ok, true);
  const w = f.rack[f.rack.length - 1]; assert.equal(w.kind, 'bow'); assert.equal(w.mat, 'ash'); assert.equal(w.q, Math.round((0.35 * 80 + 0.3 * 70 + 0.35 * 90) / 1));
  assert.deepEqual(X.stepsFor('longsword', 3), X.ALL_STEPS.metal);
});

test('phone input is validated (steps out of order, too fast, bad values)', () => {
  const { clock, room } = make(2, { tiers: 3 }); const p = human(room); room.start();
  for (const bad of [{ op: 'nope' }, {}, { op: 'begin', step: 'hammer' }, { op: 'begin', step: 'smelt' }, { op: 'begin', step: 'smelt', mat: 'mithril' }, { op: 'begin', step: 'smelt', mat: { x: 1 } },
    { op: 'score', step: 'smelt', score: 50 }, { op: 'assemble', grip: 'wire' }, { op: 'assemble', grip: '__proto__' }, { op: 'stance', v: 'aggressive' }, { op: 'mvp', id: p.id }, { op: 'bet', id: p.id }, { op: 'pick', id: 'w1' },
    { op: 'buy', kind: 'tool', key: 'laser' }, { op: 'buy', kind: 'gem', key: '__proto__' }, { op: 'job', score: 100 }, { op: 'jobStart' }]) assert.equal(room.act(p, bad).ok, false, JSON.stringify(bad));
  assert.equal(room.act(p, { op: 'begin', step: 'smelt', mat: 'copper' }).ok, true);
  assert.equal(room.act(p, { op: 'score', step: 'smelt', score: 100 }).ok, false, 'a step can’t be finished instantly');
  advance(clock, 5000);
  const r = room.act(p, { op: 'score', step: 'smelt', score: 9999 }); assert.equal(r.ok, true); assert.equal(r.score, 100, 'scores are clamped');
  assert.equal(room.act(p, { op: 'assemble', grip: 'silk' }).ok, false, 'no assembly before the other steps');
});

test('the shop: tools level up to 3, gems max 3, never below zero coins', () => {
  const { room } = make(0); const p = human(room); room.start();
  const f = room.game.smiths.get(p.id); f.coins = 1000;
  assert.equal(room.act(p, { op: 'buy', kind: 'tool', key: 'hammer' }).ok, false, 'no shop in the first orders');
  assert.equal(room.act(p, { op: 'begin', step: 'smelt', mat: 'bronze' }).ok, false, 'only free ore in the first orders');
  room.game.tier = 2;
  for (let i = 0; i < 3; i++) assert.equal(room.act(p, { op: 'buy', kind: 'tool', key: 'hammer' }).ok, true);
  assert.equal(room.act(p, { op: 'buy', kind: 'tool', key: 'hammer' }).ok, false);
  assert.equal(f.tools.hammer, 3); assert.equal(f.coins, 1000 - X.TOOL_COST.reduce((a, b) => a + b, 0));
  for (let i = 0; i < 3; i++) room.act(p, { op: 'buy', kind: 'gem', key: 'ruby' });
  assert.equal(room.act(p, { op: 'buy', kind: 'gem', key: 'ruby' }).ok, false); assert.equal(f.gems.ruby, 3);
  f.coins = 3; assert.equal(room.act(p, { op: 'buy', kind: 'gem', key: 'emerald' }).ok, false); assert.equal(f.coins, 3);
});

test('a gem in the hilt is used up and boosts the weapon', () => {
  const plain = X.Forge.make('axe', 'iron', { smelt: 70, pour: 70, hammer: 70, quench: 70, grind: 70 }, 'leather', null);
  const ruby = X.Forge.make('axe', 'iron', { smelt: 70, pour: 70, hammer: 70, quench: 70, grind: 70 }, 'leather', 'ruby');
  assert(ruby.power > plain.power * 1.14);
  const better = X.Forge.make('axe', 'steel', { smelt: 70, pour: 70, hammer: 70, quench: 70, grind: 70 }, 'leather', null);
  assert(better.power > plain.power, 'a better ore makes a stronger weapon');
  const fine = X.Forge.make('axe', 'iron', { smelt: 95, pour: 95, hammer: 95, quench: 95, grind: 95 }, 'leather', null);
  assert(fine.power > plain.power && fine.stars === 5);
});

test('unfinished weapons are finished for you when the forge closes (late steps score low)', () => {
  const { clock, room } = make(0, { tiers: 3 }); const p = human(room); room.start();
  play(room, clock, p, 'smelt', 100, { mat: 'copper' });
  room.game.closeForge();
  const w = room.game.smiths.get(p.id).rack[0];
  assert.equal(w.scores.smelt, 100); assert.equal(w.scores.hammer, X.LATE_SCORE); assert.equal(w.scores.grind, undefined, 'steps not in this order are not scored'); assert.equal(room.game.phase, 'call');
});

test('the forge closes early once every active smith is done', () => {
  const { clock, room } = make(3, { tiers: 3, forgeTime: 240 }); room.start();
  run(room, clock, (g) => g.phase !== 'forge');
  assert.equal(room.game.phase, 'call');
  assert(clock.now() < 240000 - 1000, 'closed before the timer');
});

test('odd jobs pay coins after your weapon, capped per tier and timed', () => {
  const { clock, room } = make(0, { tiers: 3 }); const p = human(room); room.start();
  const f = room.game.smiths.get(p.id); f.cur.step = 'done';
  const c0 = f.coins;
  assert.equal(room.act(p, { op: 'jobStart' }).ok, true);
  assert.equal(room.act(p, { op: 'job', score: 100 }).ok, false, 'too quick');
  for (let i = 0; i < X.JOB.cap; i++) { room.act(p, { op: 'jobStart' }); advance(clock, X.JOB.min + 1); assert.equal(room.act(p, { op: 'job', score: 1000 }).coins, X.JOB.max); }
  assert.equal(room.act(p, { op: 'jobStart' }).ok, false);
  assert.equal(f.coins, c0 + X.JOB.cap * X.JOB.max);
});

test('the siege: stances and MVP calls during the call; better weapons deal more damage', () => {
  const { clock, room } = make(5, { tiers: 3 }); const p = human(room); room.start();
  const g = room.game; g.closeForge();
  assert.equal(room.act(p, { op: 'stance', v: 'defensive' }).ok, true);
  const other = room.list().find((x) => x.bot);
  assert.equal(room.act(p, { op: 'mvp', id: other.id }).ok, true);
  run(room, clock, (gg) => gg.phase === 'arena');
  const S = g.siege; assert.equal(S.lanes.size, 6, 'every smith fights down their own lane');
  for (const L of S.lanes.values()) { assert(L.ev.length > 0 && L.ev.every((e, i) => i === 0 || e.k === 'die' || e.k === 'ko' || e.t >= L.ev[i - 1].t), 'a turn-by-turn timeline to play back'); assert.equal(L.squad[0].kind === 'you' || L.squad.some((m) => m.kind === 'you'), true); }
  assert.equal(S.lanes.get(p.id).squad.find((m) => m.kind === 'you').id, p.id, 'you lead your own squad');
  // the TV gets the siege but no private state; the phone gets its own result
  const tv = room.game.tv(); assert(tv.siege && !('smiths' in tv) && !tv.siege.lanes && tv.siege.show.length <= 6, 'the TV gets at most six lanes');
  const v = room.game.view(p); assert.equal(v.siege.me.id, p.id);
  assert.equal(room.act(p, { op: 'buy', kind: 'gem', key: 'ruby' }).ok, false, 'no shopping mid-fight');
});

test('the stance triangle: each stance beats one other in a duel', () => {
  const { room } = make(2); room.start(); const g = room.game;
  const w = { power: 50, speed: 1, guard: 30, q: 60 };
  for (const [a, b] of Object.entries(X.BEATS)) {
    let wins = 0; for (let i = 0; i < 300; i++) if (g.duel({ w, stance: a }, { w, stance: b }).winner === 0) wins++;
    assert(wins > 165, `${a} should usually beat ${b} with equal weapons (${wins}/300)`);
  }
});

test('the tournament: a bracket with byes for 5 smiths, a champion, bets pay', () => {
  const { clock, room } = make(4, { tiers: 3, forgeTime: 120 }); const p = human(room); room.start();
  run(room, clock, (g) => g.phase === 'tourneyCall');
  const f = room.game.smiths.get(p.id);
  assert.equal(room.act(p, { op: 'pick', id: f.rack[0].id }).ok, true);
  run(room, clock, (g) => g.phase === 'duelCall');
  const R = room.game.tour.round; assert.equal(R.length, 4); assert.equal(R.filter((m) => m.bye).length, 3, '8-slot bracket: 3 byes for 5 smiths');
  const fight = R.find((m) => !m.bye);
  const mine = fight.a === p.id || fight.b === p.id;
  if (!mine) assert.equal(room.act(p, { op: 'bet', id: fight.a }).ok, true); else assert.equal(room.act(p, { op: 'bet', id: fight.a }).ok, false);
  assert.equal(room.act(p, { op: 'bet', id: R.find((m) => m.bye).bye }).ok, false, 'no bets on a bye');
  run(room, clock);
  assert(room.game.tour.champ, 'someone is champion');
  assert(room.game.awards.some((a) => a.title === 'Grand Champion'));
});

test('a solo smith climbs the ladder of champions', () => {
  const { clock, room } = make(0, { tiers: 3, forgeTime: 120 }); const p = human(room); room.start();
  run(room, clock, (g) => g.phase === 'duelCall');
  assert(room.game.tour.solo); assert.equal(room.game.tour.round[0].b, 'npc0');
  run(room, clock);
  assert.equal(room.game.results()[0], p.id);
});

test('big rooms open the tournament with a royale down to 16', () => {
  const { clock, room } = make(30, { tiers: 3, forgeTime: 120 }); room.start();
  run(room, clock, (g) => g.phase === 'royale');
  const T = room.game.tour; assert.equal(T.royale.keep.length, 16); assert.equal(T.royale.falls.length, 14);
  run(room, clock, (g) => g.phase === 'duelCall'); assert.equal(room.game.tour.round.length, 8);
  run(room, clock); assert(room.game.tour.champ);
});

test('100 smiths: the whole game runs, and the TV state stays a sensible size', () => {
  const { clock, room } = make(100, { tiers: 3, forgeTime: 120 }); room.start();
  run(room, clock, (g) => g.phase === 'forge' && [...g.smiths.values()].some((f) => f.rack.length === 0 && f.cur.step !== 'smelt'));
  const kb = JSON.stringify(room.game.tv()).length / 1024; assert(kb < 120, `TV state ${kb.toFixed(0)} KB`);
  run(room, clock); assert.equal(room.game.results().length, 100);
});

test('the slow build: battle 1 is you alone vs two rats; each order adds a companion to your squad', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start(); const g = room.game;
  assert.equal(g.view(p).orderFor, null, 'the first order is your own');
  g.closeForge(); g.runSiege(); let L = g.siege.lanes.get(p.id);
  assert.equal(L.squad.length, 1); assert.equal(L.foes.length, 2); assert.equal(L.won, true, 'even a late dagger beats the tutorial rats');
  g.siegeResults(); g.nextTier(); assert.equal(g.view(p).orderFor.key, 'bramble', 'Bramble the Squire orders the second weapon');
  assert.equal(g.smiths.get(p.id).cur.for, 'bramble');
  g.closeForge(); g.runSiege(); L = g.siege.lanes.get(p.id); assert.equal(L.squad.length, 2); assert(L.squad.some((m) => m.id === 'bramble'));
  g.siegeResults(); g.nextTier(); assert.equal(g.view(p).orderFor.archer, true, 'a bow is ordered by an archer');
});

test('partyFit picks fitting settings; minutes grow with tiers', () => {
  assert(X.minutesOf({ tiers: 8, forgeTime: 240, tourney: true }) > X.minutesOf({ tiers: 3, forgeTime: 120, tourney: true }));
  const short = def.partyFit({ players: 6, minutes: 12 }), long = def.partyFit({ players: 6, minutes: 40 });
  assert(short.tiers <= long.tiers);
  assert.equal(def.partyFit({ players: 6, minutes: 20, difficulty: 'hard' }).difficulty, 'hard');
});

test('players who join mid-game get an order at once; leavers don’t stop the game', () => {
  const { clock, room } = make(3, { tiers: 3, forgeTime: 120 }); room.start();
  advance(clock, 5000);
  const late = human(room); const f = room.game.smiths.get(late.id);
  assert.equal(f.cur.step, 'smelt'); assert.equal(f.cur.type, 'dagger');
  room.remove(room.list().find((x) => x.bot).id);
  run(room, clock); assert.equal(room.game.results().length, 3);
});

console.log(`\n${passed} JustForge tests passed.`);
