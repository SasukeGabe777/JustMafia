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
  f.cur.event = { k: 'none' }; // no random lucky spark (+15 to a step) or jinx in this count (one event per order)
  play(room, clock, p, 'smelt', 50, { mat: 'copper' });
  const a = play(room, clock, p, 'pour', 100); assert.equal(a.part, 1); assert.equal(f.cur.step, 'pour');
  play(room, clock, p, 'pour', 50); assert.equal(f.cur.step, 'hammer'); assert.equal(f.cur.scores.pour, 75);
  play(room, clock, p, 'hammer', 50); assert.equal(f.cur.step, 'quench', 'the second order adds quench'); play(room, clock, p, 'quench', 50); assert.equal(f.cur.step, 'fit', 'then the pieces are fitted'); play(room, clock, p, 'fit', 50); assert.equal(f.cur.step, 'assemble');
});

test('bows are carved from wood, bent and strung; full metal steps from the third order', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game; for (let i = 0; i < 2; i++) { g.closeForge(); g.runSiege(); g.siegeResults(); g.nextTier(); }
  const f = g.smiths.get(p.id); assert.equal(f.cur.type, 'shortbow'); assert.deepEqual(f.cur.steps, ['carve', 'bend', 'string', 'fit', 'assemble']);
  assert.equal(room.act(p, { op: 'begin', step: 'carve', mat: 'iron' }).ok, false, 'bows need wood');
  assert.equal(g.view(p).me.cur.learn, true, 'a step never played before is taught');
  f.coins = 100; play(room, clock, p, 'carve', 80, { mat: 'ash' }); play(room, clock, p, 'bend', 70); play(room, clock, p, 'string', 90);
  assert.equal(room.act(p, { op: 'assemble', grip: 'silk' }).ok, false, 'not before the grip and nocks are fitted');
  play(room, clock, p, 'fit', 60);
  assert.equal(room.act(p, { op: 'assemble', grip: 'silk' }).ok, true);
  const w = f.rack[f.rack.length - 1]; assert.equal(w.kind, 'bow'); assert.equal(w.mat, 'ash'); assert.equal(w.q, Math.round((0.35 * 80 + 0.3 * 70 + 0.35 * 90 + 0.15 * 60) / 1.15));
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

test('waves have a fixed strength: better ore wins more often, monsters never scale with your weapons; a win pays the bounty', () => {
  const BT = require('../box/games/forge-battle');
  const F = new X.Forge({}, { tiers: 6, difficulty: 'medium' }), t = 5, seq = F.seqList;
  const squadWith = (mat, q) => { const out = []; const mk = (j) => { const W = X.WEAPON[seq[j]]; const sc = W.kind === 'bow' ? { carve: q, bend: q, string: q } : { smelt: q, pour: q, hammer: q, quench: q, grind: q }; const m = W.kind === 'bow' ? { copper: 'pine', steel: 'ironwood' }[mat] : mat; const w = { type: W.key, kind: W.kind, ...X.Forge.make(W.key, m, sc, 'leather', null) }; return w; };
    out.push({ id: 'me', kind: 'you', name: 'me', w: mk(t), pub: null, ranged: false });
    F.squadAt(t).forEach((c, i) => { const w = mk(i + 1); out.push({ id: c.key, kind: 'ally', name: c.name, w, pub: null, ranged: w.kind === 'bow' }); });
    return out; };
  let seedN = 1; const rng = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
  const winRate = (mat, q) => { let w = 0; for (let i = 0; i < 200; i++) { const L = BT.simulateLane({ members: squadWith(mat, q), mon: X.MONSTERS[seq[t]], tier: t, stance: { ...X.STANCES.aggressive, key: 'aggressive' }, D: { monster: 1 }, rng, count: X.waveCount(t, X.MONSTERS[seq[t]], F.squadAt(t).length + 1), ref: F.refFor(t) }); w += L.won; } return w / 200; };
  const cheap = winRate('copper', 70), good = winRate('steel', 70);
  assert(good > cheap + 0.4, `steel should beat copper by a lot at the last wave (${good} vs ${cheap})`);
  assert(cheap < 0.2, 'free copper loses the last wave');
  assert(winRate('steel', 95) > 0.9, 'a skilled, well-equipped squad wins');
  // the wave's strength comes from refFor, not from the members: the same ref gives the same foes
  const a = F.refFor(t), b = F.refFor(t); assert.deepEqual(a, b); assert(F.refFor(0).ramp < F.refFor(t).ramp);
  assert(X.bountyOf(t) > X.bountyOf(0) && X.bountyOf(0) > X.lossPay(300));
});

// ---------------- Co-op Career ----------------
const fakeProfiles = (data = {}) => ({ data, get(id) { return Object.prototype.hasOwnProperty.call(this.data, id) ? this.data[id] : null; }, saves: 0, saveSoon() { this.saves++; } });
for (const n of [1, 4, 12]) {
  test(`career: bots walk the Road of Legends with ${n} smith${n > 1 ? 's' : ''} (road → forge → battle as one crew)`, () => {
    const { clock, room } = make(n, { mode: 'career', stops: 3, forgeTime: 120 }, 3);
    assert(room.start().ok); assert(room.game instanceof X.Career);
    const seen = new Set(); run(room, clock, (g) => { seen.add(g.phase); return g.phase === 'over'; });
    for (const ph of ['road', 'forge', 'call', 'arena', 'results', 'over']) assert(seen.has(ph), 'phase ' + ph);
    assert(!seen.has('tourneyCall'), 'no tournament in a career');
    const C = room.game.career; assert.equal(C.tries, 3); assert(C.stop >= 0 && C.stop <= 3); assert.equal(C.legends.length, C.stop);
    for (const [, f] of room.game.smiths) { assert(f.rack.length >= 1); assert(f.rack.every((w) => w.legend && X.FC.STOPS.some((s) => s.key === w.legend))); }
    assert(room.game.awards.some((a) => a.title === 'Road of Legends'));
    const tv = room.game.tv(); assert(tv.career && tv.career.road.length >= 5);
  });
}
test('career: the crew forges the stop’s legend in its legendary metal; a party holds at most 5', () => {
  const { clock, room } = make(12, { mode: 'career', stops: 1, forgeTime: 120 }, 5); room.start();
  run(room, clock, (g) => g.phase === 'forge');
  const S = X.FC.STOPS[0];
  for (const [, f] of room.game.smiths) { assert.equal(f.cur.type, S.type); assert.equal(f.cur.mat, S.mat); }
  run(room, clock, (g) => g.phase === 'arena');
  const lanes = [...room.game.siege.lanes.values()]; assert(lanes.length >= 3); for (const L of lanes) assert(L.squad.length <= 5 && L.squad.length >= 3);
  assert.equal(lanes.reduce((a, L) => a + L.squad.length, 0), 12);
});
test('career: progress is saved per crew on the profiles, and a room of the same crew resumes there', () => {
  const { clock, room } = make(0, { mode: 'career', stops: 2, forgeTime: 120 }, 2);
  const a = human(room), b = room.join('Bo').player; b.sockets = 1; a.profileId = 'PA'; b.profileId = 'PB';
  room.profiles = fakeProfiles({ PA: {}, PB: {} });
  const key = X.FC.crewKey(['PA', 'PB']);
  room.profiles.data.PA.forgeCareer = { [key]: { stop: 4, legends: [{ key: 'x', name: 'Old' }], at: 1 } };
  room.start();
  assert.equal(room.game.career.stop, 4); assert.equal(room.game.career.saved, true);
  run(room, clock, (g) => g.phase === 'forge');
  assert.equal(room.game.smiths.get(a.id).cur.type, X.FC.STOPS[4].type);
  // a win moves the crew on and saves it on both profiles
  room.game.career.stop = 4; X.FC.saveCrew(room, room.list(), { stop: 5, legends: [] });
  assert.equal(room.profiles.data.PB.forgeCareer[key].stop, 5); assert(room.profiles.saves >= 1);
  // a crew is matched when at least half of it is here; guests (no profile) aren't saved
  const L = X.FC.loadCrew(room, [{ id: 'x', profileId: 'PA' }]); assert.equal(L.stop, 5);
  assert.equal(X.FC.loadCrew(room, [{ id: 'g' }]).saved, false);
  assert.equal(X.FC.stopAt(X.FC.STOPS.length + 1).lap, 1, 'past the last stop the Far Road begins');
});

test('perfect steps give perks (and their bonus); three in a row is a combo that pays coins', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game, f = g.smiths.get(p.id), c0 = f.coins;
  assert.equal(play(room, clock, p, 'smelt', 100, { mat: 'copper' }).perk.name, 'Pure Metal');
  play(room, clock, p, 'pour', 96); const r = play(room, clock, p, 'hammer', 97);
  assert.equal(r.combo, 3, 'three perfect steps in a row'); assert.equal(f.coins, c0 + X.COMBO.coins);
  room.act(p, { op: 'assemble', grip: 'leather' });
  const w = f.rack[0], plain = X.Forge.make(w.type, w.mat, w.scores, 'leather', null);
  assert.deepEqual(w.perks, ['pure', 'flawless', 'folded']);
  assert(w.power > plain.power && w.speed > plain.speed, 'perks raise the stats');
  assert(g.pubWeapon(w).scores.hammer === 97, 'the public weapon carries its scores (the art shows the flaws)');
});

test('a masterwork goes to the TV showcase; a weapon finished by the closing forge never does', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); const q = room.join('Bo').player; q.sockets = 1; room.start();
  const g = room.game;
  play(room, clock, p, 'smelt', 100, { mat: 'copper' }); play(room, clock, p, 'pour', 100); play(room, clock, p, 'hammer', 100);
  room.act(p, { op: 'assemble', grip: 'leather', name: 'Gleam' });
  assert.equal(g.tv().master.length, 1); assert.equal(g.tv().master[0].name, 'Ana'); assert.equal(g.tv().master[0].w.name, 'Gleam');
  g.closeForge(); assert.equal(g.tv().master.length, 1, 'Bo’s unfinished weapon is no masterwork');
});

test('customer requests: one per order after the first; meeting it pays a bonus', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game; assert.equal(g.request, null, 'the first order has no extra wish');
  g.closeForge(); g.runSiege(); g.siegeResults(); g.nextTier();
  assert(g.request && g.request.bonus > 0 && g.view(p).request.text);
  g.request = { key: 'named', icon: '✍️', text: 'Give it a proper name', bonus: 12 };
  const f = g.smiths.get(p.id); play(room, clock, p, 'smelt', 50, { mat: 'copper' }); play(room, clock, p, 'pour', 50); play(room, clock, p, 'pour', 50); play(room, clock, p, 'hammer', 50); play(room, clock, p, 'quench', 50); play(room, clock, p, 'fit', 50);
  const c0 = f.coins; room.act(p, { op: 'assemble', grip: 'leather', name: 'Hedge Knife' });
  assert.equal(f.last.req.ok, true); assert.equal(f.coins - c0, 12 + 3 + 2 * f.rack[1].stars);
});

test('monster traits: the right weapon hits harder; you lead with the best one against the wave (or your pick)', () => {
  const T = X.TRAITS;
  assert(T.flying.vs.longbow > 1 && T.flying.vs.dagger < 1 && T.stone.vs.warhammer > 1 && T.stone.vs.shortbow < 1);
  for (const k of Object.keys(X.WEAPON)) if (X.MONSTERS[k]) assert(T[X.MONSTERS[k].trait], k + ' has a trait');
  // every order's wave is weak (or at worst neutral) to the weapon that order asks for
  for (const set of Object.values(X.TIER_SETS)) for (const k of set) assert((T[X.MONSTERS[k].trait].vs[k] || 1) >= 1, k);
  const { room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game, f = g.smiths.get(p.id);
  f.rack = [{ id: 'a', type: 'dagger', kind: 'metal', power: 30 }, { id: 'b', type: 'warhammer', kind: 'metal', power: 25 }];
  assert.equal(g.leadOf(f, X.MONSTERS.longsword).id, 'b', 'against living stone the hammer beats a stronger dagger');
  assert.equal(g.leadOf(f, X.MONSTERS.dagger).id, 'a');
  f.lead = 'a'; assert.equal(g.leadOf(f, X.MONSTERS.longsword).id, 'a', 'your own pick wins');
});

test('boss phases: Old Emberjaw enrages at half health; the Troll King summons help (Career stop 5 is a boss)', () => {
  const BT = require('../box/games/forge-battle');
  const mk = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  const w = { type: 'greatsword', power: 60, guard: 40, q: 80 };
  const lane = (mon) => BT.simulateLane({ members: [{ id: 'a', kind: 'you', name: 'A', w, pub: w }, { id: 'b', kind: 'mate', name: 'B', w, pub: w }], mon, escorts: [X.MONSTERS.mace], tier: 7, stance: { dmg: 1, taken: 1, key: 'x' }, D: { monster: 1 }, rng: mk(7), count: 2, ref: { pow: 60, guard: 40, ramp: 0.6 } });
  const a = lane(X.MONSTERS.greatsword); assert(a.ev.some((e) => e.k === 'phase' && e.kind === 'enrage'));
  const b = lane(X.MONSTERS.trollking), ph = b.ev.find((e) => e.k === 'phase');
  assert(ph && ph.adds === 2 && b.foes.length === 4 && b.foes[2].from === ph.t, 'two trolls join when the king calls');
  assert(X.MONSTERS[X.FC.stopAt(4).monster].boss && X.MONSTERS[X.FC.stopAt(9).monster].boss, 'every 5th stop is a boss');
});

test('sabotage and luck in the Forge-off: a lucky spark adds 15, a gremlin narrows the zone; never on the first order or in Career', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start();
  const g = room.game, f = g.smiths.get(p.id);
  assert.equal(g.rollEvent(f, f.cur), null, 'not on the first order');
  g.closeForge(); g.runSiege(); g.siegeResults(); g.nextTier();
  let tries = 0, e = null; while (!e && tries++ < 400) { f.cur.event = null; e = g.rollEvent(f, f.cur); }
  assert(e && ['spark', 'gremlin', 'thief'].includes(e.k));
  f.cur.event = { k: 'spark' }; f.cur.luck = 'smelt'; f.cur.jinx = null;
  const r = play(room, clock, p, 'smelt', 70, { mat: 'copper' }); assert.equal(r.score, 85);
  f.cur.jinx = f.cur.step; assert(Math.abs(g.view(p).zone - g.diff().zone * 0.72) < 1e-9);
});

// ---------------- the world, trails, the town, the Endless Siege ----------------
test('the world: 25 stops in 4 regions, each with its own land and a boss at its end; then a new Age', () => {
  const FC = X.FC; assert.equal(FC.STOPS.length, 25); assert.equal(FC.REGIONS.length, 4);
  for (const S of FC.STOPS) { assert(X.MONSTERS[S.monster], S.key + ' monster'); assert(X.FC.LEGEND_MATS[S.mat], S.key + ' mat'); assert(X.WEAPON[S.type], S.key + ' type'); assert(FC.PATHS[S.biome], S.key + ' biome'); }
  for (const R of FC.REGIONS) { const next = FC.REGIONS[FC.REGIONS.indexOf(R) + 1], last = (next ? next.from : 25) - 1; assert(X.MONSTERS[FC.STOPS[last].monster].boss, R.name + ' ends with a boss'); }
  assert.equal(FC.stopAt(25).lap, 1); assert.equal(FC.stopAt(25).key, FC.STOPS[0].key); assert.equal(FC.stopAt(12).regionName, 'The Sunscorch Sands');
  assert.equal(new Set(FC.STOPS.map((s) => s.key)).size, 25, 'unique stops');
});
test('career trails: the crew votes; the perilous trail makes the wave tougher and pays more town funds', () => {
  const { clock, room } = make(0, { mode: 'career', stops: 1, forgeTime: 120, endless: false }, 9); const p = human(room); room.start();
  assert.equal(room.game.phase, 'road');
  assert.equal(room.act(p, { op: 'path', v: 'nope' }).ok, false);
  assert.equal(room.act(p, { op: 'path', v: 'peril' }).ok, true);
  const safeRamp = (() => { room.game.career.path = 'safe'; return room.game.refFor().ramp; })();
  run(room, clock, (g) => g.phase === 'forge');
  assert.equal(room.game.career.path, 'peril'); assert(room.game.refFor().ramp > safeRamp * 1.3, 'peril is tougher');
  assert.equal(room.act(p, { op: 'path', v: 'safe' }).ok, false, 'no voting once forging');
});
test('town: shared funds build buildings (3 levels); the smithy widens zones, the barracks softens monsters, saved with the crew', () => {
  const prof = { forgeCareer: {} }, { clock, room } = make(0, { mode: 'career', stops: 1, forgeTime: 120, endless: false }, 4);
  room.profiles = fakeProfiles({ pA: prof }); const p = human(room); p.profileId = 'pA'; room.start();
  const G = room.game, C = G.career; C.town.funds = 1000;
  const zone0 = G.diff().zone, ramp0 = G.refFor().ramp;
  assert.equal(room.act(p, { op: 'build', key: 'castle' }).ok, false);
  assert.equal(room.act(p, { op: 'build', key: 'smithy' }).ok, true); assert.equal(room.act(p, { op: 'build', key: 'barracks' }).ok, true);
  assert.equal(C.town.funds, 1000 - 2 * X.FC.TOWN_COST[0]); assert(G.diff().zone > zone0); assert(G.refFor().ramp < ramp0);
  for (let i = 0; i < 2; i++) assert.equal(room.act(p, { op: 'build', key: 'smithy' }).ok, true);
  assert.equal(room.act(p, { op: 'build', key: 'smithy' }).ok, false, 'max level 3');
  const saved = Object.values(prof.forgeCareer)[0]; assert(saved && saved.town.b.smithy === 3 && saved.town.b.barracks === 1);
  const back = X.FC.loadCrew(room, room.list()); assert.equal(back.town.b.smithy, 3);
  C.town.funds = 0; assert.equal(room.act(p, { op: 'build', key: 'market' }).ok, false, 'no funds');
  void clock;
});
test('endless siege: after the last battle the room fights growing waves until it falls; the record is kept', () => {
  const { clock, room } = make(4, { tiers: 5, forgeTime: 120, tourney: false }, 2); room.start();
  const seen = new Set(), waves = []; run(room, clock, (g) => { seen.add(g.phase); if (g.siege && g.siege.endless && !waves.includes(g.siege.wave)) waves.push(g.siege.wave); return g.phase === 'over'; });
  assert(seen.has('endlessIntro')); assert(waves.length >= 1 && waves[0] === 1); for (let i = 1; i < waves.length; i++) assert.equal(waves[i], waves[i - 1] + 1);
  const E = room.game.endless; assert(E.done && E.reached === waves.length - 1);
  assert(room.game.awards.some((a) => a.title === 'Last Stand'));
  const off = make(2, { tiers: 5, forgeTime: 120, tourney: false, endless: false }, 2); off.room.start(); const ph = new Set(); run(off.room, off.clock, (g) => { ph.add(g.phase); return g.phase === 'over'; }); assert(!ph.has('endlessIntro'), 'off means off');
});

test('quality matters: a botched weapon of the next order is weaker than a great one of this order', () => {
  const S = (q) => ({ smelt: q, pour: q, hammer: q, quench: q, grind: q, fit: q, carve: q, bend: q, string: q });
  const P = (type, q) => X.Forge.make(type, X.WEAPON[type].kind === 'bow' ? 'pine' : 'copper', S(q), 'leather', null).power;
  const seq = X.TIER_SETS[5];
  for (let i = 1; i < seq.length; i++) assert(P(seq[i], 30) < P(seq[i - 1], 95), `${seq[i]} at 30 (${P(seq[i], 30)}) < ${seq[i - 1]} at 95 (${P(seq[i - 1], 95)})`);
  assert(P('longsword', 95) / P('longsword', 30) > 3, 'quality stretches power over 3×');
});
test('spirits: about 60% of Masterworks awaken, the stronger ones rarer, the Null Spirit about 1 in 100', () => {
  const BT = require('../box/games/forge-battle'); let s = 3; const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const n = 60000, c = {}; for (let i = 0; i < n; i++) { const k = BT.rollSpirit(rng) || 'none'; c[k] = (c[k] || 0) + 1; }
  const awake = (n - c.none) / n; assert(awake > 0.57 && awake < 0.63, 'awakens ' + awake);
  assert(c.null / n > 0.006 && c.null / n < 0.014, 'null ' + c.null / n);
  assert(c.fire > c.lightning && c.lightning > c.shadow && c.water > c.light, 'stronger spirits are rarer: ' + JSON.stringify(c));
});
test('spirits in battle: each element leaves its mark; the Null Spirit tears through the whole wave', () => {
  const BT = require('../box/games/forge-battle'); const mk = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  const fight = (sp, power = 60, seed = 5) => { const w = { type: 'longsword', power, guard: 40, q: 96, speed: 1, ...(sp ? { spirit: sp } : {}) }, m = (id, kind) => ({ id, kind, name: id, w, pub: w });
    return BT.simulateLane({ members: [m('a', 'you'), m('b', 'mate')], mon: X.MONSTERS.longsword, escorts: [], tier: 5, stance: { dmg: 1, taken: 1, key: 'x' }, D: { monster: 1 }, rng: mk(seed), count: 3, ref: { pow: 60, guard: 40, ramp: 1 } }); };
  const plain = fight(null); assert(!plain.ev.some((e) => e.k === 'elem'), 'no spirit, no effects');
  const want = { fire: (e) => e.txt === 'BURN' && e.dmg > 0, lightning: (e) => e.txt === 'ZAP', water: (e) => e.heal === 8, ice: (e) => e.txt === 'CHILLED', nature: (e) => e.all && e.heal === 4, rock: (e) => e.txt === 'STUNNED', wind: (e) => e.txt === 'TWICE!' };
  for (const [sp, ok] of Object.entries(want)) { const L = fight(sp); assert([1, 2, 3, 4, 5, 6, 7, 8].some((sd) => fight(sp, 60, sd).ev.some((e) => e.k === 'elem' && e.el === sp && ok(e))), sp + ' effect (some are chances: a few fights)'); assert(L.ev.some((e) => (e.k === 'hit' || e.k === 'shot') && e.el === sp), sp + ' hits carry the element'); }
  const N = fight('null', 360); assert(N.ev.some((e) => e.k === 'elem' && e.el === 'null' && (e.txt === 'VOID' || e.txt === 'UNMADE')), 'Void Rend'); assert(N.won && N.length < plain.length, 'a Null weapon ends it fast');
});
test('a Masterwork can awaken a spirit (power up, shown on the weapon and the ceremony record)', () => {
  const { clock, room } = make(0, { tiers: 5 }); const p = human(room); room.start(); const g = room.game, f = g.smiths.get(p.id);
  let got = null; for (let i = 0; i < 40 && !got; i++) { // forge perfect daggers until one awakens
    f.cur = null; g.newOrder(p.id, f); f.cur.event = { k: 'none' };
    for (const st of f.cur.steps) if (st !== 'assemble') play(room, clock, p, st, 100, st === 'smelt' ? { mat: 'copper' } : {});
    const w = g.finish(p.id, f, {}); if (w.spirit) got = w;
  }
  assert(got, 'a spirit within 40 Masterworks'); const pub = g.pubWeapon(got);
  assert(pub.spirit && pub.spirit.key === got.spirit && pub.spirit.name && pub.spirit.color, 'the public weapon carries the spirit');
  const plainPow = X.Forge.make('dagger', 'copper', got.scores, got.grip, null).power; assert(got.power > plainPow, 'stronger than a plain Masterwork');
  assert(g.masterworks.some((m) => m.w.id === got.id && m.w.spirit), 'the ceremony gets the spirit');
});

console.log(`\n${passed} JustForge tests passed.`);
