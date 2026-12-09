'use strict';
// JustForge prop sprites: the model files (relative to ASSET_ROOT, not in Git) and how each is shot.
//   ASSET_ROOT=<folder> node tools/forge-art-render/run.js tools/forge-art-render/jobs.js public/box/games/forge-assets/props
// Sources (credits also in public/box/games/forge-assets/CREDITS.md):
//   pp/anvil-shantoan.glb    "Anvil" by shantoan (CC0), poly.pizza/m/SsEuXRyLhB
//   pp/grind-kenney.glb      "Workbench Grind" by Kenney (CC0), poly.pizza/m/hnxYRW4Nx3
//   pp/forge-carson.glb      "Forge" by Don Carson (CC-BY 3.0), poly.pizza/m/2ZnLsJJL4Pe
//   pp/forgeparts-carson.glb "Forge Parts" by Don Carson (CC-BY 3.0), poly.pizza/m/4o-ge5uJXXO
//   kaykit-dungeon/...       KayKit Dungeon Pack 1.0 by Kay Lousberg (CC0), opengameart.org/content/kaykit-dungeon-pack-10
const KK = (n) => 'kaykit-dungeon/Models/gltf/' + n + '.gltf.glb';
const FP = 'pp/forgeparts-carson.glb', FG = 'pp/forge-carson.glb';
const jobs = [];
const add = (id, file, o = {}) => jobs.push({ id, file, w: 512, h: 512, yaw: 0, pitch: 10, floor: true, ink: 4, ...o });
// the forge (metal)
add('furnace', FG, { node: 'group1873367850', w: 640, h: 560, pitch: 6 });
add('coals', FG, { node: 'group1268647231', w: 512, h: 192, pitch: 25, ink: 3 });
add('hood', FP, { node: 'group2138108191', w: 640, h: 420 });
add('bellows', FP, { node: 'group1591743641', yaw: 90, w: 384, h: 512 });
add('crucible', FP, { node: 'group476079462', w: 384, h: 384 });
add('chain', FP, { node: 'group244473393', w: 128, h: 512, ink: 2 });
add('anvil', 'pp/anvil-shantoan.glb', { yaw: 90, w: 640, h: 384 });
add('stump', FP, { node: 'group819014149', w: 512, h: 384 });
add('trough', FP, { node: 'group809751700', w: 640, h: 420, pitch: 18 });
add('bucket', FP, { node: 'group883557102', w: 384, h: 384 });
add('grindstone', 'pp/grind-kenney.glb', { yaw: 90, w: 640, h: 560, tint: '#c49a76' });
add('tongs', FG, { node: 'group844374433', w: 256, h: 512, ink: 3 });
add('ladle', FP, { node: 'group689553635', w: 256, h: 512, ink: 3 });
add('hammer', FP, { node: 'group1581139664', w: 256, h: 512, ink: 3 });
add('mallet', FP, { node: 'group168409217', w: 256, h: 512, ink: 3 });
add('basket', FP, { node: 'group26790145', w: 384, h: 384 });
// the workshop (both)
add('barrel', KK('barrel'), { w: 384, h: 384 });
add('crate', KK('crate'), { w: 384, h: 384 });
add('table', KK('tableLarge'), { w: 640, h: 384 });
add('bench', KK('bench'), { w: 640, h: 256 });
add('rack', KK('weaponRack'), { w: 512, h: 512 });
add('torch', KK('torchWall'), { w: 256, h: 512, floor: false });
add('chest', KK('chest_common'), { w: 384, h: 320 });
add('coins', KK('coinsLarge'), { w: 384, h: 320 });
add('wall', KK('wall'), { w: 512, h: 512, pitch: 0, ink: 0, floor: false, pad: 0 });
add('wallWindow', KK('wall_window'), { w: 512, h: 512, pitch: 0, ink: 0, floor: false, pad: 0 });
add('shield', KK('shield_common'), { w: 384, h: 384 });
add('banner', KK('banner'), { w: 384, h: 512 });
module.exports = { jobs };
