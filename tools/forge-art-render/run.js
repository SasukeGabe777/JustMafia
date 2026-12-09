'use strict';
// Render JustForge's prop sprites from 3D models (CC0 / CC-BY packs, see jobs.js for the list and credits).
//   node tools/forge-art-render/run.js <jobs.js> <outDir> [idFilterRegex]
// ASSET_ROOT: the folder holding the downloaded models (not in Git). Serves this folder, three.js from
// tools/trash-art-render/lib and the models over localhost, drives headless Chrome/Edge (CDP) and
// writes <outDir>/<id>.png.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { Browser, cleanup } = require('../cdp');
const [, , jobsFile, outDir, filter] = process.argv;
const { jobs } = require(path.resolve(jobsFile));
const ROOT = process.env.ASSET_ROOT;
if (!ROOT) { console.log('Set ASSET_ROOT to the folder with the downloaded models.'); process.exit(1); }
const MIME = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' };
const mounts = { '/lib/': path.join(__dirname, '..', 'trash-art-render', 'lib'), '/a/': ROOT, '/': __dirname };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const m = Object.keys(mounts).sort((a, b) => b.length - a.length).find((k) => u.startsWith(k));
  const base = path.resolve(mounts[m]), file = path.resolve(base, '.' + u.slice(m.length - 1));
  if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const b = new Browser({ debugPort: 9370 }); await b.launch();
  const p = await b.page();
  await p.go(`http://127.0.0.1:${port}/render.html`);
  await p.until('window.ready === true', 'renderer', 20000);
  fs.mkdirSync(outDir, { recursive: true });
  for (const j of jobs) {
    if (filter && !new RegExp(filter).test(j.id)) continue;
    try {
      const url = await p.eval(`window.renderJob(${JSON.stringify({ ...j, url: '/a/' + j.file })})`);
      fs.writeFileSync(path.join(outDir, j.id + '.png'), Buffer.from(url.split(',')[1], 'base64'));
      console.log('  + ' + j.id);
    } catch (e) { console.log('  ! ' + j.id + ': ' + e.message); }
  }
  if (p.errors.length) console.log('page errors:', p.errors);
  cleanup(); server.close(); process.exit(0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });
