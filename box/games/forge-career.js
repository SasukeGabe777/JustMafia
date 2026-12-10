'use strict';
// JustForge Co-op Career: the Road of Legends. The whole room is one crew of smiths travelling a road.
// At each stop someone asks the crew to forge a legendary weapon (all original: names, makers and
// looks are made up for JustForge); everyone forges their own copy, then the crew fights its way past
// the stop's monsters together. Beat them to travel on; lose and you try the stop again. Past the last
// stop of the last region the world begins again as a new Age: the same commissions, a level harder each time.
// At every stop the crew votes on a trail (safe or perilous), and builds up its home town with shared funds.
// Progress is saved per crew on the players' box profiles (see crewKey / loadCrew / saveCrew).

// Legendary metals and woods: only made for the commissions (never on the shop shelf).
const LEGEND_MATS = {
  thornsteel: { name: 'Thornsteel', mult: 1.1, cost: 0, color: '#7fbf6a' },
  cinderbrass: { name: 'Cinderbrass', mult: 1.25, cost: 0, color: '#ff8a3d' },
  galeiron: { name: 'Gale Iron', mult: 1.4, cost: 0, color: '#9fd6e8' },
  moonbirch: { name: 'Moonbirch', mult: 1.55, cost: 0, color: '#e8f0ff' },
  rimeglass: { name: 'Rimeglass', mult: 1.7, cost: 0, color: '#a8e8ff' },
  nightsteel: { name: 'Nightsteel', mult: 1.85, cost: 0, color: '#3a3550' },
  dawnsteel: { name: 'Dawnsteel', mult: 1.85, cost: 0, color: '#fff4d6' },
  thunderiron: { name: 'Thunder Iron', mult: 2.0, cost: 0, color: '#c9b6ff' },
  starheart: { name: 'Starheart', mult: 2.2, cost: 0, color: '#9fc4ff' },
  sunheart: { name: 'Sunheart', mult: 2.3, cost: 0, color: '#ffd45a' },
  sunforged: { name: 'Sunforged Steel', mult: 2.45, cost: 0, color: '#ffe9a8' },
  // the Sunscorch Sands
  dunesteel: { name: 'Dune Steel', mult: 2.55, cost: 0, color: '#e8c27a' },
  palmheart: { name: 'Palmheart', mult: 2.62, cost: 0, color: '#c99a5a' },
  mirageglass: { name: 'Mirage Glass', mult: 2.7, cost: 0, color: '#ffe4b8' },
  scarabgold: { name: 'Scarab Gold', mult: 2.8, cost: 0, color: '#ffc23a' },
  sunwyrmscale: { name: 'Sun Wyrm Scale', mult: 2.9, cost: 0, color: '#ff9a3a' },
  // the Glimmerdeep
  lanternsteel: { name: 'Lantern Steel', mult: 3.0, cost: 0, color: '#9ff0e0' },
  echocrystal: { name: 'Echo Crystal', mult: 3.1, cost: 0, color: '#b8a8ff' },
  sporewood: { name: 'Sporewood', mult: 3.18, cost: 0, color: '#c58aff' },
  deepiron: { name: 'Deep Iron', mult: 3.28, cost: 0, color: '#5a7a9a' },
  geodeheart: { name: 'Geode Heart', mult: 3.4, cost: 0, color: '#ff7ad8' },
  // the Skyreach Isles
  windsilver: { name: 'Wind Silver', mult: 3.5, cost: 0, color: '#e0f4ff' },
  cloudash: { name: 'Cloud Ash', mult: 3.6, cost: 0, color: '#f4f8ff' },
  stormglass: { name: 'Storm Glass', mult: 3.72, cost: 0, color: '#a8c8ff' },
  bellbronze: { name: 'Bell Bronze', mult: 3.84, cost: 0, color: '#d8a050' },
  tempeststeel: { name: 'Tempest Steel', mult: 4.0, cost: 0, color: '#c8f0ff' },
};
// The world is made of regions, each with its own land (biome: how the road and the battles look on the
// TV). The crew travels them in order; past the last one the world begins again as a harder Age.
const REGIONS = [
  { key: 'heartlands', name: 'The Heartlands', icon: '🌾', from: 0 },
  { key: 'sands', name: 'The Sunscorch Sands', icon: '🏜️', from: 10 },
  { key: 'deep', name: 'The Glimmerdeep', icon: '💎', from: 15 },
  { key: 'sky', name: 'The Skyreach Isles', icon: '☁️', from: 20 },
];
// Forks in the road: every stop the crew picks a trail. Safe: easier monsters, smaller pay. Perilous:
// tougher monsters, more coins and twice the town funds. Trail names by biome.
const PATHS = {
  meadow: ['the Hedgerow Lane', 'the Wolfwood Shortcut'], fen: ['the Boardwalk', 'the Sinking Mire'], mountain: ['the Mule Track', 'the Crumbling Ledge'],
  forest: ['the Ranger Path', 'the Thornheart Hollow'], frost: ['the Frozen River Road', 'the Avalanche Slope'], ruins: ['the Old Causeway', 'the Collapsed Catacombs'],
  storm: ['the Lee of the Crag', 'the Lightning Ridge'], ash: ['the Pilgrim Steps', 'the Lava Run'], ember: ['the Royal Road', 'the Dragon’s Throat'],
  desert: ['the Caravan Trail', 'the Deep Dunes'], oasis: ['the Palm Road', 'the Quicksand Flats'], tomb: ['the Lit Corridor', 'the Trapped Vault'],
  crystal: ['the Lantern Line', 'the Echoing Chasm'], mushroom: ['the Glowcap Path', 'the Spore Pits'], deepforge: ['the Minecart Rails', 'the Magma Vent'],
  sky: ['the Rope Bridge', 'the Open Updraft'], cloud: ['the Cloud Pier', 'the Thunderhead'],
};
const PATH_RULE = { safe: { ramp: 0.88, coins: 0.85, funds: 1, icon: '🛡️', name: 'Safe trail' }, peril: { ramp: 1.2, coins: 1.5, funds: 2, icon: '💀', name: 'Perilous trail' } };
// The crew's home village: built with shared town funds (saved with the crew), each building helps forever.
const TOWN = {
  smithy: { name: 'Village Smithy', icon: '🏚️', about: 'Every mini-game gets a wider sweet spot', per: '+5% sweet spot' },
  barracks: { name: 'Militia Barracks', icon: '🛡️', about: 'Local militia soften up the monsters first', per: '−5% monster strength' },
  market: { name: 'Market Square', icon: '🏪', about: 'Traders pay more for every battle won', per: '+15% battle coins' },
  mine: { name: 'Ore Mine', icon: '⛏️', about: 'Every smith starts each stop with extra coins', per: '+8 coins a stop' },
};
const TOWN_COST = [80, 200, 420];
const fundsFor = (i, won) => (won ? 25 + 4 * Math.min(i, 40) : 5);
// The road. type: the weapon it's forged as; mat: its legendary metal (twin: the second blade's);
// glow: its aura; monster: who blocks the road; who: the one asking (look for the TV).
const STOPS = [
  { key: 'thornfang', biome: 'meadow', place: 'Millbrook', who: 'Old Tobb the Miller', icon: '🧑‍🌾', look: { body: 'male', skin: '#e8b98f', hair: 'buzzCut', hairColor: '#ddd', color: '#8a6a3a', outfit: 'overalls', expression: 'surprised' },
    ask: 'Rats in my granary, big as dogs! Forge me a blade with bite: Thornfang, green as the hedgerows.', name: 'Thornfang', type: 'dagger', mat: 'thornsteel', glow: '#8aff7a', monster: 'dagger' },
  { key: 'emberwake', biome: 'fen', place: 'Peatmoss Fen', who: 'Marra of the Fen', icon: '🧙‍♀️', look: { body: 'female', skin: '#c99872', hair: 'long', hairColor: '#4a6a3a', color: '#3a5a3a', outfit: 'dress', expression: 'smirk' },
    ask: 'The slimes fear fire. Forge Emberwake, a short sword that leaves sparks where it swings.', name: 'Emberwake', type: 'shortsword', mat: 'cinderbrass', glow: '#ff9a3d', monster: 'shortsword' },
  { key: 'windcleaver', biome: 'mountain', place: 'Gallow Pass', who: 'Captain Bryn', icon: '💂', look: { body: 'female', skin: '#a8724c', hair: 'ponytail', hairColor: '#241b18', color: '#7a2a2a', outfit: 'jacket', expression: 'serious' },
    ask: 'Goblins hold the pass. I need Windcleaver, an axe light enough to throw and sharp enough to sing.', name: 'Windcleaver', type: 'axe', mat: 'galeiron', glow: '#bff0ff', monster: 'axe' },
  { key: 'moonwhisper', biome: 'forest', place: 'the Silverwood', who: 'Lady Aelyn of the Silverwood', icon: '🧝‍♀️', look: { body: 'female', skin: '#f6e2d0', hair: 'long', hairColor: '#f2eedc', color: '#4a7a6a', outfit: 'dress', expression: 'smile' },
    ask: 'Our wood is dying, and the wolves grow bold. Carve Moonwhisper from moonbirch: a bow whose arrows fly silent and silver.', name: 'Moonwhisper', type: 'longbow', mat: 'moonbirch', glow: '#e0ecff', monster: 'spear' },
  { key: 'rimefang', biome: 'frost', place: 'Frostford', who: 'Hask the Ferryman', icon: '🧔', look: { body: 'male', skin: '#d9a273', hair: 'messy', hairColor: '#8a8a8a', color: '#3a4a6a', outfit: 'jacket', expression: 'grin' },
    ask: 'Trolls under every bridge from here to the sea. Forge Rimefang, a spear that freezes what it touches.', name: 'Rimefang', type: 'spear', mat: 'rimeglass', glow: '#a8ecff', monster: 'trollking' },
  { key: 'twinblades', biome: 'ruins', place: 'the Cinder Ruins', who: 'Ren, the Wandering Blade', icon: '🥷', look: { body: 'male', skin: '#f0c8a0', hair: 'messy', hairColor: '#1a1a22', color: '#1e1e2a', outfit: 'jacket', expression: 'serious' },
    ask: 'I fight alone, two swords at once. Forge me a pair: Umbra, black as night, and Lumen, bright as dawn.', name: 'Umbra & Lumen', type: 'longsword', mat: 'nightsteel', twin: 'dawnsteel', glow: '#c8b8ff', monster: 'longsword' },
  { key: 'thunderhowl', biome: 'storm', place: 'Stormcrag', who: 'Thane Orla', icon: '👸', look: { body: 'female', skin: '#b07a4f', hair: 'bun', hairColor: '#c24a1a', color: '#5a4a8a', outfit: 'jacket', expression: 'grin' },
    ask: 'Wyverns ride the storm. Forge Thunderhowl: a hammer that roars when it lands.', name: 'Thunderhowl', type: 'warhammer', mat: 'thunderiron', glow: '#d8c8ff', monster: 'warhammer' },
  { key: 'starfall', biome: 'ash', place: 'the Ashen Steps', who: 'Brother Cael', icon: '🧙', look: { body: 'male', skin: '#e8b98f', hair: 'long', hairColor: '#eeeeee', color: '#2a3a7a', outfit: 'jacket', expression: 'smile' },
    ask: 'A star fell on the Ashen Steps; its heart is still warm. Forge Starfall, a greatsword to wake the old dragon’s fear.', name: 'Starfall', type: 'greatsword', mat: 'starheart', glow: '#9fc4ff', monster: 'longbow' },
  { key: 'sunspire', biome: 'mountain', place: 'Highwatch', who: 'Ranger Ilse', icon: '🏹', look: { body: 'female', skin: '#e0ac80', hair: 'ponytail', hairColor: '#e0a92a', color: '#2f6a3a', outfit: 'jacket', expression: 'smirk' },
    ask: 'From Highwatch you can see the dragon’s cave. Carve Sunspire, a bow that shoots like a sunbeam.', name: 'Sunspire', type: 'longbow', mat: 'sunheart', glow: '#ffd45a', monster: 'warhammer' },
  { key: 'kingsoath', biome: 'ember', place: 'Emberjaw’s Hoard', who: 'Queen Maelis', icon: '👑', look: { body: 'female', skin: '#8a5a3a', hair: 'long', hairColor: '#241b18', color: '#8a1a2a', outfit: 'dress', expression: 'serious' },
    ask: 'Old Emberjaw has burned my kingdom long enough. Forge Kingsoath, the blade of the realm, and end this!', name: 'Kingsoath', type: 'greatsword', mat: 'sunforged', glow: '#fff0b0', monster: 'greatsword' },
  // ---- the Sunscorch Sands ----
  { key: 'dunefang', biome: 'oasis', place: "the Oasis of Kesh", who: "Water-Keeper Amun", icon: '👳', look: { body: 'male', skin: '#a8724c', hair: 'buzzCut', hairColor: '#241b18', color: '#e8d8b0', outfit: 'shirt', expression: 'serious' },
    ask: "Scuttlers drink our oasis dry by night. Forge Dunefang, a spear that finds them under the sand.", name: "Dunefang", type: 'spear', mat: 'dunesteel', glow: '#ffd890', monster: 'dunerats' },
  { key: 'palmsong', biome: 'desert', place: "the Glasswind Dunes", who: "Sela the Caravan Master", icon: '🐪', look: { body: 'female', skin: '#c99872', hair: 'ponytail', hairColor: '#3a2418', color: '#c2410f', outfit: 'jacket', expression: 'smirk' },
    ask: "Raiders hit every caravan. Carve Palmsong, a shortbow that sings over the dunes.", name: "Palmsong", type: 'shortbow', mat: 'palmheart', glow: '#f0d0a0', monster: 'duneraiders' },
  { key: 'mirageedge', biome: 'tomb', place: "the Tomb of Sef", who: "Scholar Ptah-Rin", icon: '📜', look: { body: 'male', skin: '#8a5a3a', hair: 'messy', hairColor: '#eeeeee', color: '#3a5a8a', outfit: 'jacket', expression: 'surprised' },
    ask: "Oozes guard the old library. Forge Mirage Edge, a longsword that is never quite where it seems.", name: "Mirage Edge", type: 'longsword', mat: 'mirageglass', glow: '#fff0c8', monster: 'tomboozes' },
  { key: 'scarabcrusher', biome: 'desert', place: "the Mirage Bazaar", who: "Merchant Queen Zaya", icon: '💰', look: { body: 'female', skin: '#8a5a3a', hair: 'long', hairColor: '#1a1a22', color: '#8a1a5a', outfit: 'dress', expression: 'grin' },
    ask: "Jackals stalk the bazaar at dusk. Forge Scarab Crusher, a mace with a golden beetle for a head.", name: "Scarab Crusher", type: 'mace', mat: 'scarabgold', glow: '#ffd040', monster: 'jackals' },
  { key: 'sunbane', biome: 'desert', place: "the Sun Wyrm’s Nest", who: "Old Hamid the Guide", icon: '🧓', look: { body: 'male', skin: '#b07a4f', hair: 'buzzCut', hairColor: '#dddddd', color: '#e8c27a', outfit: 'shirt', expression: 'serious' },
    ask: "Queen Sekhet the Sun Wyrm burns the sky. Forge Sunbane, a greatsword cooled in the last shade of the desert.", name: "Sunbane", type: 'greatsword', mat: 'sunwyrmscale', glow: '#ffb060', monster: 'sunwyrm' },
  // ---- the Glimmerdeep ----
  { key: 'lanternfang', biome: 'crystal', place: "the Lantern Gate", who: "Pip the Lamplighter", icon: '🏮', look: { body: 'male', skin: '#f0c8a0', hair: 'messy', hairColor: '#e0a92a', color: '#2a6a6a', outfit: 'overalls', expression: 'smile' },
    ask: "Glow rats chew every lantern. Forge Lanternfang, a dagger that shines its own light.", name: "Lanternfang", type: 'dagger', mat: 'lanternsteel', glow: '#9ff0e0', monster: 'glowrats' },
  { key: 'echohammer', biome: 'crystal', place: "the Echo Halls", who: "Delve-Mother Brakka", icon: '⛏️', look: { body: 'female', skin: '#d9a273', hair: 'bun', hairColor: '#8a3a1a', color: '#6a5a3a', outfit: 'overalls', expression: 'grin' },
    ask: "Crystal golems wake at every sound. Forge Echohammer, a warhammer that rings loud enough to shatter them.", name: "Echohammer", type: 'warhammer', mat: 'echocrystal', glow: '#c8b8ff', monster: 'crystalgolems' },
  { key: 'sporeshot', biome: 'mushroom', place: "Mushroom Hollow", who: "Friar Mott", icon: '🍄', look: { body: 'male', skin: '#e8b98f', hair: 'buzzCut', hairColor: '#6a4a2a', color: '#6a3a8a', outfit: 'jacket', expression: 'smile' },
    ask: "Spore slimes are choking the hollow. Carve Sporeshot, a longbow of sporewood that never rots.", name: "Sporeshot", type: 'longbow', mat: 'sporewood', glow: '#d8a8ff', monster: 'sporeslimes' },
  { key: 'deepcleaver', biome: 'deepforge', place: "the Deep Forge", who: "Ulfar the Old Smith", icon: '🧔', look: { body: 'male', skin: '#c98a5a', hair: 'messy', hairColor: '#8a8a8a', color: '#4a2a1a', outfit: 'overalls', expression: 'serious' },
    ask: "Cave trolls took my old forge. Forge Deepcleaver, an axe of deep iron, and take it back.", name: "Deepcleaver", type: 'axe', mat: 'deepiron', glow: '#8ab0d0', monster: 'cavetrolls' },
  { key: 'geodebreaker', biome: 'crystal', place: "the Geode Throne", who: "Seer Ione", icon: '🔮', look: { body: 'female', skin: '#f6e2d0', hair: 'long', hairColor: '#c8a8ff', color: '#3a2a6a', outfit: 'dress', expression: 'serious' },
    ask: "The Geode King grows a new crown every night. Forge Geodebreaker, a longsword with a heart of pink crystal.", name: "Geodebreaker", type: 'longsword', mat: 'geodeheart', glow: '#ff9ae0', monster: 'geodeking' },
  // ---- the Skyreach Isles ----
  { key: 'gustblade', biome: 'sky', place: "Windmill Isle", who: "Miller Fenna", icon: '🌬️', look: { body: 'female', skin: '#e8b98f', hair: 'ponytail', hairColor: '#c24a1a', color: '#5a8a3a', outfit: 'overalls', expression: 'smile' },
    ask: "Sky pirates raid our mills. Forge Gustblade, a short sword as quick as the wind.", name: "Gustblade", type: 'shortsword', mat: 'windsilver', glow: '#e8f8ff', monster: 'skypirates' },
  { key: 'cloudpiercer', biome: 'cloud', place: "Cloudfold", who: "Herder Quill", icon: '🐑', look: { body: 'male', skin: '#f0c8a0', hair: 'messy', hairColor: '#f2eedc', color: '#8aa0c8', outfit: 'jacket', expression: 'surprised' },
    ask: "Cloud wolves scatter my flock. Carve Cloudpiercer, a longbow of cloud ash.", name: "Cloudpiercer", type: 'longbow', mat: 'cloudash', glow: '#ffffff', monster: 'cloudwolves' },
  { key: 'stormcaller', biome: 'cloud', place: "Thunder Reef", who: "Admiral Vey", icon: '⚓', look: { body: 'female', skin: '#a8724c', hair: 'bun', hairColor: '#241b18', color: '#1a2a5a', outfit: 'jacket', expression: 'smirk' },
    ask: "Thunder wyverns nest on the reef. Forge Stormcaller, a spear that drinks lightning.", name: "Stormcaller", type: 'spear', mat: 'stormglass', glow: '#b8d8ff', monster: 'thunderwyverns' },
  { key: 'bellbreaker', biome: 'sky', place: "the Sunken Bell", who: "Bell-Keeper Oron", icon: '🔔', look: { body: 'male', skin: '#8a5a3a', hair: 'buzzCut', hairColor: '#dddddd', color: '#8a6a3a', outfit: 'shirt', expression: 'grin' },
    ask: "Sky ogres ring the great bell to call the storms. Forge Bellbreaker, a warhammer to silence it.", name: "Bellbreaker", type: 'warhammer', mat: 'bellbronze', glow: '#e8b060', monster: 'skyogres' },
  { key: 'tempestheart', biome: 'cloud', place: "the Eye of the Storm", who: "High Windspeaker Aerin", icon: '🌪️', look: { body: 'female', skin: '#f6e2d0', hair: 'long', hairColor: '#e8f0ff', color: '#2a5a8a', outfit: 'dress', expression: 'serious' },
    ask: "Tempest, the Storm Mother, is waking. Forge Tempestheart, a greatsword to cut the storm in two!", name: "Tempestheart", type: 'greatsword', mat: 'tempeststeel', glow: '#d8f8ff', monster: 'tempest' },
];
const regionOf = (j) => REGIONS.slice().reverse().find((R) => j >= R.from) || REGIONS[0];
const stopAt = (i) => { const j = i % STOPS.length, S = STOPS[j], R = regionOf(j); return { ...S, i, lap: Math.floor(i / STOPS.length), region: R.key, regionName: R.name, regionIcon: R.icon, paths: PATHS[S.biome] || PATHS.meadow }; };

// ---------------- saving: per crew, on every member's box profile ----------------
// A crew is the set of signed-in players (guests can play along but aren't saved). Its record is kept
// on each member's profile under forgeCareer[key]; a room continues the record that the most of its
// players share (at least half of that crew present), the furthest one on a tie.
const crewKey = (ids) => ids.slice().sort().join('+');
// a saved town: funds and building levels (0..3), checked on the way in
function cleanTown(t) { const o = { funds: 0, b: {} }; if (t && typeof t === 'object') o.funds = Math.max(0, Math.min(99999, Math.floor(Number(t.funds) || 0))); for (const k of Object.keys(TOWN)) o.b[k] = Math.max(0, Math.min(3, Math.floor(Number(t && t.b && t.b[k]) || 0))); return o; }
function profilesOf(room, players) {
  const P = room.profiles; if (!P || typeof P.get !== 'function') return [];
  return players.filter((p) => !p.bot && p.profileId).map((p) => ({ p, prof: P.get(p.profileId) })).filter((x) => x.prof);
}
function loadCrew(room, players) {
  const mine = profilesOf(room, players), here = new Set(mine.map((x) => x.p.profileId));
  let best = null;
  for (const { prof } of mine) {
    const recs = prof.forgeCareer && typeof prof.forgeCareer === 'object' ? prof.forgeCareer : {};
    for (const [key, r] of Object.entries(recs)) {
      if (!r || typeof r !== 'object') continue;
      const ids = key.split('+'), present = ids.filter((id) => here.has(id)).length;
      if (present * 2 < ids.length) continue;
      const score = present * 1000 + (Number(r.stop) || 0);
      if (!best || score > best.score) best = { score, key, stop: Math.max(0, Math.floor(Number(r.stop) || 0)), legends: Array.isArray(r.legends) ? r.legends.slice(-40) : [], town: cleanTown(r.town), endless: Math.max(0, Math.floor(Number(r.endless) || 0)) };
    }
  }
  return { saved: mine.length > 0, stop: best ? best.stop : 0, legends: best ? best.legends : [], from: best ? best.key : null, town: best ? best.town : cleanTown(null), endless: best ? best.endless : 0 };
}
function saveCrew(room, players, rec) {
  const mine = profilesOf(room, players); if (!mine.length) return false;
  const key = crewKey(mine.map((x) => x.p.profileId));
  for (const { prof } of mine) {
    if (!prof.forgeCareer || typeof prof.forgeCareer !== 'object') prof.forgeCareer = {};
    prof.forgeCareer[key] = { stop: rec.stop, legends: rec.legends.slice(-40), town: cleanTown(rec.town), endless: rec.endless || 0, at: Date.now() };
    const keys = Object.keys(prof.forgeCareer); if (keys.length > 12) { keys.sort((a, b) => (prof.forgeCareer[a].at || 0) - (prof.forgeCareer[b].at || 0)); delete prof.forgeCareer[keys[0]]; }
  }
  try { if (room.profiles.saveSoon) room.profiles.saveSoon(); } catch (e) { console.error('[forge career]', e.message); }
  return true;
}

module.exports = { LEGEND_MATS, STOPS, REGIONS, PATHS, PATH_RULE, TOWN, TOWN_COST, fundsFor, cleanTown, stopAt, crewKey, loadCrew, saveCrew };
