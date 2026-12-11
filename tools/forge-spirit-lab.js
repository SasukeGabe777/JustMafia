'use strict';
// TEMPORARY (remove with public/box/forge-spirit-lab.html and forge-spirit-lab.json): records one real
// battle per spirit with the server's own battle code, for the JustForge Spirit Lab test page.
//   node tools/forge-spirit-lab.js
const fs = require('node:fs');
const path = require('node:path');
const X = require('../box/games/forge')._test;
const BT = require('../box/games/forge-battle');

const mk = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const scoresOf = (q) => ({ smelt: q, pour: q, hammer: q, quench: q, grind: q, fit: q });
// a steel longsword at quality q, awakened with spirit sp (as forge.js finish does)
function sword(id, q, sp) {
  const w = { id, type: 'longsword', kind: 'metal', mat: 'steel', grip: 'wire', paint: 'natural', scores: scoresOf(q), perks: [], ...X.Forge.make('longsword', 'steel', scoresOf(q), 'wire', null) };
  w.name = sp ? `${BT.SPIRITS[sp].name.split(' ')[0]} Longsword` : 'Steel Longsword';
  if (sp === 'null') { const M = BT.NULL_MULT; w.power = Math.round(w.power * M.power * 10) / 10; w.guard = Math.round(w.guard * M.guard * 10) / 10; w.speed = Math.round(w.speed * M.speed * 100) / 100; }
  else if (sp) { w.power = Math.round(w.power * BT.SPIRIT_POWER * 10) / 10; if (sp === 'rock') w.guard = Math.round(w.guard * BT.ROCK_GUARD * 10) / 10; }
  if (sp) w.spirit = sp;
  const pub = { ...w, spirit: sp ? { key: sp, ...BT.SPIRITS[sp] } : undefined };
  return { w, pub };
}
const out = { made: new Date().toISOString(), spirits: BT.SPIRITS, chances: { awaken: BT.AWAKEN, null: BT.NULL_CHANCE }, lanes: {}, stats: {}, quality: [] };
for (const sp of ['none', ...BT.SPIRIT_KEYS]) {
  const key = sp === 'none' ? null : sp, me = sword('w-' + sp, 96, key), mate = sword('w-mate', 70, null), mate2 = sword('w-mate2', 70, null);
  const members = [
    { id: 'you', kind: 'you', name: 'You', w: me.w, pub: me.pub },
    { id: 'mate1', kind: 'mate', name: 'Bram', w: mate.w, pub: mate.pub },
    { id: 'mate2', kind: 'mate', name: 'Wren', w: mate2.w, pub: mate2.pub },
  ];
  // a fair wave for a steel longsword squad: a boss (Old Emberjaw) with two golems
  const ref = { pow: X.WEAPON.longsword.base * 1.5 * 0.9, guard: (10 + X.WEAPON.longsword.base * 0.4) * 1.5 * 0.87, ramp: 1.1 };
  const L = BT.simulateLane({ members, mon: X.MONSTERS.greatsword, escorts: [X.MONSTERS.longsword, X.MONSTERS.longsword], tier: 6, stance: { dmg: 1, taken: 1, key: 'crew' }, D: { monster: 1 }, rng: mk(11), count: 3, ref });
  L.id = 'lab-' + sp; L.name = key ? BT.SPIRITS[key].name : 'No spirit (a plain Masterwork)';
  out.lanes[sp] = L;
  out.stats[sp] = { power: me.w.power, speed: me.w.speed, guard: me.w.guard, won: L.won, length: L.length, dmg: L.squad[0] && L.squad.find((m) => m.id === 'you').dmg };
}
// the new quality curve: power of each weapon at a few qualities (cheapest material)
for (const W of X.WEAPONS) out.quality.push({ name: W.name, by: [0, 30, 50, 70, 85, 100].map((q) => X.Forge.make(W.key, W.kind === 'bow' ? 'pine' : 'copper', scoresOf(q), 'leather', null).power) });
const file = path.join(__dirname, '..', 'public', 'box', 'forge-spirit-lab.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log('wrote', file);
for (const [k, s] of Object.entries(out.stats)) console.log(k.padEnd(10), JSON.stringify(s));
