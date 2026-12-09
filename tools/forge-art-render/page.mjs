// JustForge sprite renderer (runs in headless Chrome/Edge, driven by run.js): loads a glTF/GLB model,
// gives it the JustGameBox cartoon look (cel-shaded MeshToonMaterial, punchier colours, an ink outline)
// and renders it side-on onto a transparent canvas.  window.renderJob(job) -> PNG data URL.
//   job: { url, w, h, yaw (deg, turns the model), pitch (deg, tips the camera down), pad (0..0.4),
//          ink (outline px), tint ('#rrggbb' multiplies every colour), node (only this child, by name) }
import * as THREE from 'three';
import { GLTFLoader } from '/lib/loaders/GLTFLoader.js';

const ramp = (() => { const d = new Uint8Array([90, 160, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
function punch(c) { const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * 1.35), Math.min(0.92, hsl.l * 1.08)); return c; }
function toon(m, tint) {
  const color = (m.color ? m.color.clone() : new THREE.Color(1, 1, 1)); punch(color); if (tint) color.multiply(new THREE.Color(tint));
  return new THREE.MeshToonMaterial({ color, map: m.map || null, gradientMap: ramp, transparent: !!m.transparent, opacity: m.opacity == null ? 1 : m.opacity, vertexColors: !!m.vertexColors, side: THREE.DoubleSide });
}
const loader = new GLTFLoader(), cache = new Map();
const load = (url) => { if (!cache.has(url)) cache.set(url, new Promise((res, rej) => loader.load(url, (g) => res(g), undefined, rej))); return cache.get(url); };

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;

window.renderJob = async (job) => {
  const W = job.w || 512, H = job.h || 512, SS = 2;
  renderer.setSize(W * SS, H * SS, false);
  const gltf = await load(job.url);
  let root = gltf.scene.clone(true);
  if (job.node) { const n = root.getObjectByName(job.node); if (n) { root = n.clone(true); root.position.set(0, 0, 0); } }
  if (job.nodes) { const keep = new Set(job.nodes); for (const c of root.children.slice()) if (!keep.has(c.name)) root.remove(c); } // several pieces, as placed in the model
  root.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map((m) => toon(m, job.tint)) : toon(o.material, job.tint); o.frustumCulled = false; } });
  const holder = new THREE.Group(); holder.add(root); holder.rotation.y = THREE.MathUtils.degToRad(job.yaw || 0); holder.updateMatrixWorld(true);
  const scene = new THREE.Scene(); scene.add(holder);
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a2a20, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-3, 5, 6); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffc080, 0.8); rim.position.set(4, 2, -4); scene.add(rim);
  // fit an orthographic camera to the model's box, seen from the front (+z), tipped down by pitch
  const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const pitch = THREE.MathUtils.degToRad(job.pitch == null ? 12 : job.pitch), dist = size.length() * 3 + 10;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, dist * 4);
  cam.position.set(mid.x, mid.y + Math.sin(pitch) * dist, mid.z + Math.cos(pitch) * dist); cam.lookAt(mid); cam.updateMatrixWorld(true);
  // the box's corners in camera space -> a snug frustum with padding, keeping the canvas aspect
  const pts = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const pad = job.pad == null ? 0.06 : job.pad, cw = (x1 - x0) * (1 + pad * 2), ch = (y1 - y0) * (1 + pad * 2), asp = W / H;
  let hw = cw / 2, hh = ch / 2; if (hw / hh > asp) hh = hw / asp; else hw = hh * asp;
  const cx = (x0 + x1) / 2, cy = job.floor ? y0 + hh - (y1 - y0) * pad : (y0 + y1) / 2; // floor: the model's base sits at the bottom edge
  cam.left = cx - hw; cam.right = cx + hw; cam.top = cy + hh; cam.bottom = cy - hh; cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  // downsample + ink outline (a dilated silhouette behind the picture)
  const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d');
  const ink = job.ink == null ? 3 : job.ink;
  if (ink > 0) {
    const sil = document.createElement('canvas'); sil.width = W; sil.height = H; const s = sil.getContext('2d');
    s.drawImage(renderer.domElement, 0, 0, W, H); s.globalCompositeOperation = 'source-in'; s.fillStyle = '#1a0e08'; s.fillRect(0, 0, W, H);
    for (let a = 0; a < 16; a++) { const r = ink, dx = Math.cos(a / 16 * Math.PI * 2) * r, dy = Math.sin(a / 16 * Math.PI * 2) * r; g.drawImage(sil, dx, dy); }
  }
  g.drawImage(renderer.domElement, 0, 0, W, H);
  return out.toDataURL('image/png');
};
window.ready = true;
