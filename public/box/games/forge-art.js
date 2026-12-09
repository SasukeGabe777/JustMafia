'use strict';
// JustForge art kit (TV and phones): weapons drawn from their data (type, ore, grip, gem, how far
// along the forging is), the Arena's monsters, the anvil and the furnace. All drawn in code, all
// original. window.FORGE_ART:
//   weapon(g, w, x, y, len, ang, o)  the weapon with its grip at (x, y) pointing along ang (radians),
//                                    len px long. o: { hot 0..1 (glowing metal), stage: 'ingot'|'cast'|'shaped'|null, shine }
//   icon(w, size, o) -> data URL     a cached diagonal picture for lists and cards
//   monster(g, key, x, y, s, t, o)   a monster standing at (x, y) (feet), about s px tall; o: { hurt 0..1, dead 0..1, flip }
//   anvil(g, x, y, s), furnace(g, x, y, s, t, heat 0..1), ember(g, …)
(function () {
  const ORE = { copper: ['#f0a070', '#c8693a', '#7a3a1a'], bronze: ['#e9c46a', '#b8892e', '#6e4d12'], iron: ['#c4ccd4', '#8d97a2', '#4d555e'], steel: ['#eef3f8', '#b9c5d2', '#6b7886'],
    starsteel: ['#d6e6ff', '#86aef5', '#36569a'], emberglass: ['#ffc59a', '#ff6a3d', '#9a2510'] };
  const GRIP = { leather: ['#8a5a32', '#5c3a1e'], wire: ['#b8c0c8', '#6a727a'], silk: ['#d8344a', '#8a1626'] };
  const GEM = { ruby: '#ff3355', sapphire: '#3d7dff', emerald: '#2fd27a' };
  // Woods for bows (light, mid, dark) and paints for the assembled weapon.
  const WOOD = { pine: ['#f0d6a4', '#d9b37a', '#8a6a3a'], ash: ['#ead2a0', '#cfa66c', '#7d5a30'], yew: ['#e8a868', '#c9803f', '#6e3e16'], ironwood: ['#a07858', '#7a5236', '#3a2414'], elderheart: ['#d07890', '#9a3f5a', '#4a1426'], sunwood: ['#ffe08a', '#f0b030', '#8a5a08'] };
  const PAINT = { crimson: '#c0283c', royal: '#2a5ad8', forest: '#2f8a4a', gold: '#e0a92a', night: '#2a2238', snow: '#e8eef4' };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join(''); };
  const lerp = (a, b, k) => a + (b - a) * k;
  function hotFill(g, c, hot) {
    if (!hot) return c;
    const k = Math.min(1, hot);
    return `rgb(${Math.round(lerp(parseInt(c.slice(1, 3), 16), 255, k))},${Math.round(lerp(parseInt(c.slice(3, 5), 16), 150 + 80 * k, k))},${Math.round(lerp(parseInt(c.slice(5, 7), 16), 60, k))})`;
  }
  function metalGrad(g, len, w, ore, hot) {
    const c = ORE[ore] || ORE.iron, gr = g.createLinearGradient(0, -w, 0, w);
    gr.addColorStop(0, hotFill(g, c[0], hot)); gr.addColorStop(0.5, hotFill(g, c[1], hot)); gr.addColorStop(1, hotFill(g, c[2], hot));
    return gr;
  }
  function outline(g, lw) { g.lineWidth = lw; g.strokeStyle = '#1a0e08'; g.lineJoin = 'round'; g.stroke(); }
  function gemAt(g, gem, x, y, r) {
    if (!gem || !GEM[gem]) return;
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
    g.fillStyle = GEM[gem]; g.fill(); outline(g, Math.max(1, r * 0.25));
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.25, 0, 7); g.fill();
  }
  function grip(g, w, L, from, to, th) {
    const p = w.paint && PAINT[w.paint], c = p ? [p, shade(p, 0.6)] : GRIP[w.grip] || GRIP.leather;
    g.beginPath(); g.rect(from, -th, to - from, th * 2); g.fillStyle = c[0]; g.fill(); outline(g, Math.max(1, L * 0.012));
    g.strokeStyle = c[1]; g.lineWidth = Math.max(1, L * 0.01);
    for (let x = from + th; x < to; x += th * 1.4) { g.beginPath(); g.moveTo(x, -th); g.lineTo(x - th * 0.8, th); g.stroke(); }
  }
  // A blade from x0 to x1, width w at the base, a pointed tip.
  function blade(g, x0, x1, w, tipK, ore, hot, L) {
    g.beginPath(); g.moveTo(x0, -w); g.lineTo(x1 - w * tipK, -w * 0.9); g.lineTo(x1, 0); g.lineTo(x1 - w * tipK, w * 0.9); g.lineTo(x0, w); g.closePath();
    g.fillStyle = metalGrad(g, x1 - x0, w, ore, hot); g.fill(); outline(g, Math.max(1.2, L * 0.016));
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = Math.max(1, L * 0.008); g.beginPath(); g.moveTo(x0 + w, -w * 0.25); g.lineTo(x1 - w * tipK * 1.2, -w * 0.2); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.moveTo(x0 + w, w * 0.1); g.lineTo(x1 - w * tipK * 1.2, w * 0.05); g.stroke();
  }
  function bar(g, x0, x1, th, color, L) { g.beginPath(); g.rect(x0, -th, x1 - x0, th * 2); g.fillStyle = color; g.fill(); outline(g, Math.max(1, L * 0.012)); }
  function weapon(g, w, x, y, L, ang, o = {}) {
    if (!w) return;
    const type = w.type || 'dagger', ore = w.mat || 'iron', hot = o.hot || 0, stage = o.stage || null;
    g.save(); g.translate(x, y); g.rotate(ang || 0);
    const c = ORE[ore] || ORE.iron;
    if (type === 'shortbow' || type === 'longbow') { bow(g, w, L, o); g.restore(); return; }
    if (stage === 'ingot') { // a glowing bar of metal
      g.beginPath(); g.rect(-L * 0.25, -L * 0.08, L * 0.5, L * 0.16); g.fillStyle = metalGrad(g, L, L * 0.08, ore, hot || 0.8); g.fill(); outline(g, L * 0.02);
      g.restore(); return;
    }
    const rough = stage === 'cast'; // straight out of the mould: blunt and thick
    const th = L * 0.035;
    if (['dagger', 'shortsword', 'longsword', 'greatsword'].includes(type)) {
      const hilt = { dagger: 0.32, shortsword: 0.26, longsword: 0.24, greatsword: 0.22 }[type];
      const bw = { dagger: 0.07, shortsword: 0.065, longsword: 0.06, greatsword: 0.075 }[type] * L;
      grip(g, w, L, 0, L * hilt, th);
      g.beginPath(); g.arc(-th * 0.6, 0, th * 1.5, 0, 7); g.fillStyle = metalGrad(g, L, th * 1.5, ore, hot); g.fill(); outline(g, L * 0.012); // pommel
      gemAt(g, w.gem, -th * 0.6, 0, th * 0.9);
      blade(g, L * hilt, L, rough ? bw * 1.25 : bw, rough ? 0.6 : 2.2, ore, hot, L);
      const gw = type === 'dagger' ? bw * 1.8 : bw * 2.6; // the guard
      g.beginPath(); g.rect(L * hilt - th * 0.9, -gw, th * 1.8, gw * 2); g.fillStyle = hotFill(g, c[1], hot); g.fill(); outline(g, L * 0.012);
      if (w.gem && type !== 'dagger') gemAt(g, w.gem, L * hilt, 0, th * 0.9);
      if (type === 'greatsword') { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = L * 0.01; g.beginPath(); g.moveTo(L * 0.3, 0); g.lineTo(L * 0.85, 0); g.stroke(); }
    } else if (type === 'axe') {
      bar(g, 0, L, th * 1.1, '#7a5230', L); grip(g, w, L, 0, L * 0.3, th * 1.2);
      const hx = L * 0.82;
      g.beginPath(); g.moveTo(hx - L * 0.08, -th * 1.2); g.quadraticCurveTo(hx - L * 0.12, -L * 0.22, hx + L * 0.06, -L * 0.3); g.quadraticCurveTo(hx + L * 0.16, -L * 0.15, hx + L * 0.1, -th);
      g.lineTo(hx + L * 0.1, th); g.lineTo(hx - L * 0.08, th * 1.2); g.closePath();
      g.fillStyle = metalGrad(g, L, L * 0.2, ore, hot); g.fill(); outline(g, L * 0.016);
      if (!rough) { g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = L * 0.012; g.beginPath(); g.moveTo(hx - L * 0.1, -L * 0.2); g.quadraticCurveTo(hx + L * 0.02, -L * 0.3, hx + L * 0.06, -L * 0.29); g.stroke(); }
      gemAt(g, w.gem, hx, 0, th);
    } else if (type === 'spear') {
      bar(g, 0, L * 0.78, th * 0.9, '#8a6038', L); grip(g, w, L, L * 0.2, L * 0.45, th);
      g.beginPath(); g.moveTo(L * 0.74, -th); g.quadraticCurveTo(L * 0.86, -L * 0.07, L, 0); g.quadraticCurveTo(L * 0.86, L * 0.07, L * 0.74, th); g.closePath();
      g.fillStyle = metalGrad(g, L, L * 0.07, ore, hot); g.fill(); outline(g, L * 0.014);
      bar(g, L * 0.72, L * 0.76, th * 1.4, hotFill(g, c[1], hot), L); gemAt(g, w.gem, L * 0.74, 0, th * 0.8);
    } else if (type === 'mace') {
      bar(g, 0, L * 0.75, th, '#6a4a2c', L); grip(g, w, L, 0, L * 0.3, th * 1.15);
      const hx = L * 0.84, r = L * 0.13;
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(hx + Math.cos(a - 0.3) * r * 0.6, Math.sin(a - 0.3) * r * 0.6); g.lineTo(hx + Math.cos(a) * r * (rough ? 1.1 : 1.45), Math.sin(a) * r * (rough ? 1.1 : 1.45)); g.lineTo(hx + Math.cos(a + 0.3) * r * 0.6, Math.sin(a + 0.3) * r * 0.6); g.closePath(); g.fillStyle = hotFill(g, c[1], hot); g.fill(); outline(g, L * 0.01); }
      g.beginPath(); g.arc(hx, 0, r, 0, 7); g.fillStyle = metalGrad(g, L, r, ore, hot); g.fill(); outline(g, L * 0.014);
      gemAt(g, w.gem, hx, 0, th);
    } else if (type === 'warhammer') {
      bar(g, 0, L * 0.86, th, '#5c3e24', L); grip(g, w, L, 0, L * 0.3, th * 1.15);
      const hx = L * 0.86;
      g.beginPath(); g.rect(hx - L * 0.07, -L * 0.17, L * 0.14, L * 0.24); g.fillStyle = metalGrad(g, L, L * 0.12, ore, hot); g.fill(); outline(g, L * 0.016);
      g.beginPath(); g.moveTo(hx - L * 0.05, L * 0.07); g.lineTo(hx, L * (rough ? 0.12 : 0.2)); g.lineTo(hx + L * 0.05, L * 0.07); g.closePath(); g.fillStyle = hotFill(g, c[1], hot); g.fill(); outline(g, L * 0.012);
      gemAt(g, w.gem, hx, -L * 0.05, th);
    }
    if (hot > 0.15) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(L * 0.65, 0, 0, L * 0.65, 0, L * 0.5); gr.addColorStop(0, `rgba(255,140,40,${0.35 * hot})`); gr.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = gr; g.fillRect(0, -L * 0.5, L * 1.2, L); g.globalCompositeOperation = 'source-over'; }
    if (o.shine) { const k = (o.shine % 1); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(L * (0.3 + 0.7 * k), 0, L * 0.03, L * 0.08, 0.6, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
    g.restore();
  }
  // A bow: the grip at the origin, the limbs along the local y axis (tips at -L/2 and +L/2), the belly
  // bowed towards +x, the string along x = 0 (pulled back to -x by o.draw 0..1). Stages: 'stave' (a
  // straight carved stave), 'bent' (curved, no string yet; o.bend 0..1 how far). o.arrow: a nocked arrow.
  function bow(g, w, L, o) {
    const c = WOOD[w.mat] || WOOD.ash, h = L / 2, stage = o.stage || null, long = w.type === 'longbow', draw = Math.max(0, Math.min(1, o.draw || 0));
    const bend = stage === 'stave' ? 0 : (o.bend != null ? o.bend : 1) * (long ? 0.2 : 0.26) * L * (1 - draw * 0.25), th = L * (long ? 0.03 : 0.036);
    const pull = -draw * L * 0.42;
    g.beginPath(); g.moveTo(0, -h); g.quadraticCurveTo(bend * 2, -h * 0.35, bend, 0); g.quadraticCurveTo(bend * 2, h * 0.35, 0, h);
    g.quadraticCurveTo(bend * 2 + th * 1.6, h * 0.35, bend + th * 1.6, 0); g.quadraticCurveTo(bend * 2 + th * 1.6, -h * 0.35, 0, -h); g.closePath();
    const gr = g.createLinearGradient(bend, 0, bend + th * 2, 0); gr.addColorStop(0, c[0]); gr.addColorStop(0.5, c[1]); gr.addColorStop(1, c[2]); g.fillStyle = gr; g.fill(); outline(g, Math.max(1.2, L * 0.012));
    const pc = w.paint && PAINT[w.paint], gc = pc ? [pc, shade(pc, 0.6)] : GRIP[w.grip] || GRIP.leather;
    if (stage !== 'stave' && stage !== 'bent') {
      g.beginPath(); g.rect(bend - th * 0.2, -L * 0.07, th * 2.2, L * 0.14); g.fillStyle = gc[0]; g.fill(); outline(g, Math.max(1, L * 0.01));
      g.strokeStyle = gc[1]; g.lineWidth = Math.max(1, L * 0.006); for (let y = -L * 0.06; y < L * 0.07; y += L * 0.025) { g.beginPath(); g.moveTo(bend - th * 0.2, y); g.lineTo(bend + th * 2, y + L * 0.015); g.stroke(); }
      gemAt(g, w.gem, bend + th * 0.9, -L * 0.09, th * 0.8);
    }
    g.fillStyle = '#e8dcc0'; for (const sy of [-1, 1]) { g.beginPath(); g.arc(0, sy * h, th * 0.7, 0, 7); g.fill(); outline(g, Math.max(1, L * 0.008)); }
    if (stage === 'stave' || stage === 'bent') return;
    g.strokeStyle = '#f4ecd8'; g.lineWidth = Math.max(1, L * 0.008); g.beginPath(); g.moveTo(0, -h); g.lineTo(pull, 0); g.lineTo(0, h); g.stroke();
    if (o.arrow) { g.strokeStyle = '#7a5230'; g.lineWidth = Math.max(1.5, L * 0.014); g.beginPath(); g.moveTo(pull, 0); g.lineTo(pull + L * 0.62, 0); g.stroke(); g.fillStyle = '#9aa3ad'; g.beginPath(); g.moveTo(pull + L * 0.62, -L * 0.03); g.lineTo(pull + L * 0.7, 0); g.lineTo(pull + L * 0.62, L * 0.03); g.fill(); g.fillStyle = '#e04040'; g.fillRect(pull, -L * 0.025, L * 0.06, L * 0.05); }
  }
  const cache = new Map();
  function icon(w, size = 96, o = {}) {
    if (!w) return '';
    const key = [w.type, w.mat, w.grip, w.gem, w.paint || '', size, o.stage || '', o.hot ? 1 : 0].join('|');
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas'), d = 2; c.width = c.height = size * d;
    const g = c.getContext('2d'); g.scale(d, d);
    if (o.stage === 'ingot') weapon(g, w, size / 2, size / 2, size * 0.9, 0, o); // a bar of metal lies flat
    else if (w.type === 'shortbow' || w.type === 'longbow') weapon(g, w, size * 0.42, size * 0.52, size * 1.05, -Math.PI / 4, o);
    else weapon(g, w, size * 0.14, size * 0.86, size * 1.02, -Math.PI / 4, o);
    const url = c.toDataURL(); cache.set(key, url); if (cache.size > 300) cache.delete(cache.keys().next().value); return url;
  }

  // ---------------- monsters ----------------
  function eye(g, x, y, r, col = '#fff') { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#120808'; g.beginPath(); g.arc(x + r * 0.2, y + r * 0.1, r * 0.5, 0, 7); g.fill(); }
  function blob(g, pts, fill, lw) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); outline(g, lw); }
  function monster(g, key, x, y, s, t = 0, o = {}) {
    const hurt = o.hurt || 0, dead = o.dead || 0, lw = Math.max(1.5, s * 0.03);
    g.save(); g.translate(x, y); if (o.flip) g.scale(-1, 1);
    if (dead) { g.globalAlpha = 1 - dead; g.rotate(dead * 1.2); }
    const bob = Math.sin(t * 6) * s * 0.03, shake = hurt ? Math.sin(t * 60) * s * 0.03 * hurt : 0;
    g.translate(shake, bob);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(0, -bob, s * 0.4, s * 0.07, 0, 0, 7); g.fill();
    const tint = (c) => (hurt > 0.5 ? '#ffffff' : c);
    switch (key) {
      case 'rats': {
        g.beginPath(); g.ellipse(0, -s * 0.22, s * 0.36, s * 0.2, 0, 0, 7); g.fillStyle = tint('#7a6a62'); g.fill(); outline(g, lw);
        g.strokeStyle = '#d99aa0'; g.lineWidth = lw * 1.2; g.beginPath(); g.moveTo(s * 0.34, -s * 0.2); g.quadraticCurveTo(s * 0.6, -s * 0.45 + Math.sin(t * 8) * s * 0.1, s * 0.7, -s * 0.2); g.stroke();
        g.beginPath(); g.ellipse(-s * 0.36, -s * 0.28, s * 0.16, s * 0.13, -0.3, 0, 7); g.fillStyle = tint('#8a7a72'); g.fill(); outline(g, lw);
        g.beginPath(); g.arc(-s * 0.3, -s * 0.44, s * 0.08, 0, 7); g.fillStyle = '#d99aa0'; g.fill(); outline(g, lw);
        eye(g, -s * 0.42, -s * 0.31, s * 0.035, '#ff4040'); break;
      }
      case 'slimes': {
        const sq = 1 + Math.sin(t * 5) * 0.08;
        g.beginPath(); g.moveTo(-s * 0.4 * sq, 0); g.quadraticCurveTo(-s * 0.45, -s * 0.75 / sq, 0, -s * 0.75 / sq); g.quadraticCurveTo(s * 0.45, -s * 0.75 / sq, s * 0.4 * sq, 0); g.closePath();
        const gr = g.createLinearGradient(0, -s * 0.75, 0, 0); gr.addColorStop(0, tint('#9cff6a')); gr.addColorStop(1, tint('#2f9a3a')); g.fillStyle = gr; g.fill(); outline(g, lw);
        eye(g, -s * 0.12, -s * 0.42, s * 0.07); eye(g, s * 0.1, -s * 0.44, s * 0.07);
        g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(-s * 0.2, -s * 0.6, s * 0.06, s * 0.1, -0.5, 0, 7); g.fill(); break;
      }
      case 'goblins': {
        const step = Math.sin(t * 8) * s * 0.05;
        g.fillStyle = tint('#4a6a2a'); g.fillRect(-s * 0.14, -s * 0.28, s * 0.1, s * 0.28 + step); g.fillRect(s * 0.04, -s * 0.28, s * 0.1, s * 0.28 - step);
        g.beginPath(); g.ellipse(0, -s * 0.45, s * 0.2, s * 0.22, 0, 0, 7); g.fillStyle = tint('#8a5a2a'); g.fill(); outline(g, lw);
        g.beginPath(); g.arc(0, -s * 0.78, s * 0.18, 0, 7); g.fillStyle = tint('#7ab83a'); g.fill(); outline(g, lw);
        blob(g, [[-s * 0.14, -s * 0.82], [-s * 0.42, -s * 0.92], [-s * 0.16, -s * 0.72]], tint('#7ab83a'), lw); blob(g, [[s * 0.14, -s * 0.82], [s * 0.42, -s * 0.92], [s * 0.16, -s * 0.72]], tint('#7ab83a'), lw);
        eye(g, -s * 0.07, -s * 0.8, s * 0.045, '#ffe066'); eye(g, s * 0.07, -s * 0.8, s * 0.045, '#ffe066');
        g.strokeStyle = '#3a2a1a'; g.lineWidth = lw * 2; g.beginPath(); g.moveTo(-s * 0.25, -s * 0.5); g.lineTo(-s * 0.45, -s * 0.85); g.stroke(); // club
        g.beginPath(); g.arc(-s * 0.47, -s * 0.9, s * 0.07, 0, 7); g.fillStyle = '#5a3a20'; g.fill(); outline(g, lw); break;
      }
      case 'wolves': {
        const run = Math.sin(t * 10);
        g.fillStyle = tint('#4a4a52');
        for (const [lx, ph] of [[-s * 0.3, 1], [-s * 0.18, -1], [s * 0.2, -1], [s * 0.32, 1]]) { g.save(); g.translate(lx, -s * 0.25); g.rotate(run * 0.4 * ph); g.fillRect(-s * 0.04, 0, s * 0.08, s * 0.25); g.restore(); }
        g.beginPath(); g.ellipse(0, -s * 0.35, s * 0.4, s * 0.16, 0, 0, 7); g.fillStyle = tint('#5a5a64'); g.fill(); outline(g, lw);
        blob(g, [[s * 0.38, -s * 0.38], [s * 0.7, -s * 0.5], [s * 0.42, -s * 0.28]], tint('#5a5a64'), lw); // tail
        g.beginPath(); g.ellipse(-s * 0.45, -s * 0.5, s * 0.17, s * 0.13, -0.2, 0, 7); g.fillStyle = tint('#6a6a74'); g.fill(); outline(g, lw);
        blob(g, [[-s * 0.55, -s * 0.48], [-s * 0.72, -s * 0.44], [-s * 0.55, -s * 0.4]], tint('#6a6a74'), lw);
        blob(g, [[-s * 0.42, -s * 0.6], [-s * 0.38, -s * 0.76], [-s * 0.32, -s * 0.58]], tint('#6a6a74'), lw);
        eye(g, -s * 0.5, -s * 0.54, s * 0.035, '#ff8a2a');
        g.fillStyle = 'rgba(255,120,40,0.5)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(s * (0.1 + 0.1 * i), -s * (0.5 + 0.08 * Math.sin(t * 7 + i)), s * 0.025, 0, 7); g.fill(); } break;
      }
      case 'trolls': {
        g.fillStyle = tint('#5a7a6a'); g.fillRect(-s * 0.22, -s * 0.3, s * 0.16, s * 0.3); g.fillRect(s * 0.06, -s * 0.3, s * 0.16, s * 0.3);
        g.beginPath(); g.ellipse(0, -s * 0.52, s * 0.34, s * 0.3, 0, 0, 7); g.fillStyle = tint('#6a8a7a'); g.fill(); outline(g, lw);
        g.beginPath(); g.ellipse(0, -s * 0.36, s * 0.3, s * 0.1, 0, 0, 7); g.fillStyle = '#6a4a2a'; g.fill(); outline(g, lw); // loincloth
        g.beginPath(); g.arc(-s * 0.02, -s * 0.86, s * 0.15, 0, 7); g.fillStyle = tint('#7a9a8a'); g.fill(); outline(g, lw);
        eye(g, -s * 0.07, -s * 0.9, s * 0.03); eye(g, s * 0.04, -s * 0.9, s * 0.03);
        blob(g, [[-s * 0.06, -s * 0.8], [-s * 0.03, -s * 0.74], [0, -s * 0.8]], '#fff', lw * 0.6);
        g.save(); g.translate(-s * 0.32, -s * 0.6); g.rotate(-0.6 + Math.sin(t * 3) * 0.2); g.fillStyle = '#7a5a3a'; g.fillRect(-s * 0.04, -s * 0.5, s * 0.08, s * 0.5); g.beginPath(); g.ellipse(0, -s * 0.52, s * 0.08, s * 0.14, 0, 0, 7); g.fill(); outline(g, lw); g.restore(); break;
      }
      case 'golems': {
        const glow = 0.6 + 0.4 * Math.sin(t * 4);
        const rock = (rx, ry, rw, rh) => { g.beginPath(); g.rect(rx, ry, rw, rh); g.fillStyle = tint('#5a4e4a'); g.fill(); outline(g, lw); };
        rock(-s * 0.24, -s * 0.3, s * 0.18, s * 0.3); rock(s * 0.06, -s * 0.3, s * 0.18, s * 0.3);
        rock(-s * 0.32, -s * 0.78, s * 0.64, s * 0.5); rock(-s * 0.5, -s * 0.74, s * 0.16, s * 0.42); rock(s * 0.34, -s * 0.74, s * 0.16, s * 0.42); rock(-s * 0.16, -s * 1.0, s * 0.32, s * 0.24);
        g.strokeStyle = `rgba(255,${Math.round(120 + 80 * glow)},40,${glow})`; g.lineWidth = lw * 1.4;
        g.beginPath(); g.moveTo(-s * 0.2, -s * 0.7); g.lineTo(-s * 0.05, -s * 0.55); g.lineTo(-s * 0.12, -s * 0.4); g.moveTo(s * 0.15, -s * 0.72); g.lineTo(s * 0.05, -s * 0.5); g.stroke();
        g.fillStyle = `rgba(255,200,60,${glow})`; g.fillRect(-s * 0.1, -s * 0.9, s * 0.06, s * 0.04); g.fillRect(s * 0.04, -s * 0.9, s * 0.06, s * 0.04); break;
      }
      case 'wyverns': {
        const flap = Math.sin(t * 7);
        g.translate(0, -s * 0.35 + Math.sin(t * 3) * s * 0.05);
        const wing = (dir) => { g.beginPath(); g.moveTo(0, -s * 0.2); g.lineTo(dir * s * 0.55, -s * (0.45 + 0.3 * flap)); g.lineTo(dir * s * 0.45, -s * 0.05); g.lineTo(dir * s * 0.25, -s * 0.12); g.closePath(); g.fillStyle = tint('#3a6aa0'); g.fill(); outline(g, lw); };
        wing(1); g.beginPath(); g.ellipse(0, -s * 0.15, s * 0.3, s * 0.13, 0, 0, 7); g.fillStyle = tint('#4a8ac0'); g.fill(); outline(g, lw); wing(-1);
        blob(g, [[s * 0.28, -s * 0.15], [s * 0.65, -s * 0.05], [s * 0.6, -s * 0.12], [s * 0.3, -s * 0.2]], tint('#4a8ac0'), lw);
        g.beginPath(); g.ellipse(-s * 0.36, -s * 0.28, s * 0.13, s * 0.08, -0.3, 0, 7); g.fillStyle = tint('#5a9ad0'); g.fill(); outline(g, lw);
        eye(g, -s * 0.4, -s * 0.3, s * 0.025, '#ffee55');
        g.strokeStyle = 'rgba(220,240,255,0.8)'; g.lineWidth = lw; if (Math.sin(t * 2) > 0.9) { g.beginPath(); g.moveTo(-s * 0.5, -s * 0.6); g.lineTo(-s * 0.45, -s * 0.45); g.lineTo(-s * 0.52, -s * 0.4); g.lineTo(-s * 0.48, -s * 0.28); g.stroke(); } break;
      }
      case 'dragon': default: {
        const br = Math.sin(t * 2);
        g.beginPath(); g.ellipse(0, -s * 0.35, s * 0.5, s * 0.3, 0, 0, 7); g.fillStyle = tint('#a8321e'); g.fill(); outline(g, lw);
        g.beginPath(); g.ellipse(0, -s * 0.26, s * 0.34, s * 0.14, 0, 0, 7); g.fillStyle = tint('#f0b04a'); g.fill(); outline(g, lw);
        blob(g, [[s * 0.1, -s * 0.6], [s * 0.6, -s * (1.1 + 0.1 * br)], [s * 0.75, -s * 0.6], [s * 0.4, -s * 0.5]], tint('#7a1a10'), lw);
        blob(g, [[-s * 0.35, -s * 0.5], [-s * 0.6, -s * 0.95], [-s * 0.5, -s * 0.5]], tint('#a8321e'), lw); // neck
        g.beginPath(); g.ellipse(-s * 0.68, -s * 0.98, s * 0.2, s * 0.13, -0.3, 0, 7); g.fillStyle = tint('#b8422e'); g.fill(); outline(g, lw);
        blob(g, [[-s * 0.62, -s * 1.08], [-s * 0.55, -s * 1.28], [-s * 0.52, -s * 1.06]], '#f6e6c0', lw * 0.8);
        eye(g, -s * 0.72, -s * 1.02, s * 0.04, '#ffd23f');
        if (br > 0.6) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(-s * 0.95, -s * 0.9, 0, -s * 0.95, -s * 0.9, s * 0.4); gr.addColorStop(0, 'rgba(255,220,80,0.9)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(-s * 0.95, -s * 0.9, s * 0.4, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
        g.fillStyle = tint('#8a2a18'); g.fillRect(-s * 0.3, -s * 0.12, s * 0.14, s * 0.12); g.fillRect(s * 0.18, -s * 0.12, s * 0.14, s * 0.12);
      }
    }
    g.restore();
  }

  // ---------------- the forge ----------------
  function anvil(g, x, y, s) {
    g.save(); g.translate(x, y);
    g.beginPath(); g.moveTo(-s * 0.5, -s * 0.42); g.lineTo(s * 0.3, -s * 0.42); g.quadraticCurveTo(s * 0.62, -s * 0.4, s * 0.7, -s * 0.32); g.quadraticCurveTo(s * 0.42, -s * 0.28, s * 0.3, -s * 0.26); g.lineTo(s * 0.22, -s * 0.24);
    g.lineTo(s * 0.12, -s * 0.12); g.lineTo(s * 0.28, 0); g.lineTo(-s * 0.32, 0); g.lineTo(-s * 0.18, -s * 0.12); g.lineTo(-s * 0.28, -s * 0.24); g.lineTo(-s * 0.5, -s * 0.28); g.closePath();
    const gr = g.createLinearGradient(0, -s * 0.42, 0, 0); gr.addColorStop(0, '#8c96a3'); gr.addColorStop(0.3, '#4b525c'); gr.addColorStop(1, '#262a30'); g.fillStyle = gr; g.fill(); outline(g, Math.max(1.5, s * 0.025));
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-s * 0.46, -s * 0.41, s * 0.74, s * 0.025);
    g.restore();
  }
  function furnace(g, x, y, s, t, heat = 0.6) {
    g.save(); g.translate(x, y);
    g.beginPath(); g.moveTo(-s * 0.45, 0); g.lineTo(-s * 0.4, -s * 0.8); g.quadraticCurveTo(0, -s * 1.05, s * 0.4, -s * 0.8); g.lineTo(s * 0.45, 0); g.closePath();
    g.fillStyle = '#5a3e34'; g.fill(); outline(g, s * 0.025);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = s * 0.012;
    for (let r = 1; r < 6; r++) { g.beginPath(); g.moveTo(-s * 0.44, -s * 0.15 * r); g.lineTo(s * 0.44, -s * 0.15 * r); g.stroke(); }
    const fl = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3);
    g.beginPath(); g.moveTo(-s * 0.22, -s * 0.05); g.lineTo(-s * 0.22, -s * 0.38); g.quadraticCurveTo(0, -s * 0.56, s * 0.22, -s * 0.38); g.lineTo(s * 0.22, -s * 0.05); g.closePath();
    const gr = g.createRadialGradient(0, -s * 0.15, 0, 0, -s * 0.2, s * 0.35); gr.addColorStop(0, `rgba(255,${Math.round(200 + 55 * heat)},${Math.round(120 * heat)},1)`); gr.addColorStop(0.6, `rgba(255,${Math.round(90 + 60 * heat)},20,${fl})`); gr.addColorStop(1, 'rgba(120,20,0,1)');
    g.fillStyle = gr; g.fill(); outline(g, s * 0.02);
    g.globalCompositeOperation = 'lighter'; const halo = g.createRadialGradient(0, -s * 0.25, 0, 0, -s * 0.25, s * 0.9); halo.addColorStop(0, `rgba(255,140,40,${0.35 * heat * fl})`); halo.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = halo; g.fillRect(-s, -s * 1.2, s * 2, s * 1.4); g.globalCompositeOperation = 'source-over';
    g.restore();
  }
  // Sparks: a little particle system (call spawn on a hit, step every frame).
  function sparks() {
    const list = [];
    return {
      spawn(x, y, n = 14, power = 1) { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6; const v = (120 + Math.random() * 260) * power; list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.5, t: 0 }); } },
      step(g, dt) {
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; p.t += dt; if (p.t > p.life) { list.splice(i, 1); continue; } p.vy += 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = 1 - p.t / p.life; g.strokeStyle = `rgba(255,${Math.round(160 + 90 * k)},${Math.round(60 * k)},${k})`; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); g.stroke(); }
        g.restore();
      },
      get n() { return list.length; },
    };
  }
  // The Forgemaster: the old smith who teaches you (the intro host and the phone's lessons). Drawn in the
  // intro engine's host units: waist at (0, 0), the top of his head near y = -400, shoulders at ±95.
  // a: { t, mouth 0..1, blink 0..1, look -1..1, hands: { l: [x, y], r: [x, y] }, ik(sx, sy, tx, ty, a, b, side) }
  function forgemaster(g, a = {}) {
    const t = a.t || 0, OUT = '#2a1a10', SKIN = '#e8b48a', BEARD = '#efe9df', SHIRT = '#8a6a52', APRON = '#5a3418';
    const ol = (w = 6) => { g.lineWidth = w; g.strokeStyle = OUT; g.lineJoin = 'round'; g.stroke(); };
    const breathe = Math.sin(t * 2) * 3;
    // body: a broad shirt, the leather apron and its straps
    g.beginPath(); g.moveTo(-100, -196 + breathe); g.quadraticCurveTo(-118, -90, -96, 0); g.lineTo(96, 0); g.quadraticCurveTo(118, -90, 100, -196 + breathe); g.quadraticCurveTo(0, -226 + breathe, -100, -196 + breathe); g.closePath();
    g.fillStyle = SHIRT; g.fill(); ol(7);
    g.beginPath(); g.moveTo(-66, -150 + breathe); g.lineTo(66, -150 + breathe); g.lineTo(78, 0); g.lineTo(-78, 0); g.closePath(); g.fillStyle = APRON; g.fill(); ol(6);
    g.strokeStyle = '#3a200c'; g.lineWidth = 9; g.beginPath(); g.moveTo(-60, -150 + breathe); g.lineTo(-84, -206 + breathe); g.moveTo(60, -150 + breathe); g.lineTo(84, -206 + breathe); g.stroke();
    g.fillStyle = '#c99a3e'; for (const x of [-56, 56]) { g.beginPath(); g.arc(x, -146 + breathe, 8, 0, 7); g.fill(); ol(3); }
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(-40, -96, 80, 46); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 4; g.strokeRect(-40, -96, 80, 46); // the apron pocket
    // arms (thick, with rolled sleeves and big hands)
    const hands = a.hands || { l: [-120, -40], r: [120, -40] };
    for (const side of [-1, 1]) {
      const sx = 92 * side, sy = -180 + breathe, tgt = side < 0 ? hands.l : hands.r;
      const [e, h] = a.ik ? a.ik(sx, sy, tgt[0], tgt[1], 88, 84, side) : [[sx + side * 20, sy + 80], tgt];
      g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, sy); g.lineTo(e[0], e[1]); g.strokeStyle = OUT; g.lineWidth = 50; g.stroke(); g.strokeStyle = SHIRT; g.lineWidth = 40; g.stroke();
      g.beginPath(); g.moveTo(e[0], e[1]); g.lineTo(h[0], h[1]); g.strokeStyle = OUT; g.lineWidth = 42; g.stroke(); g.strokeStyle = SKIN; g.lineWidth = 32; g.stroke();
      g.fillStyle = SKIN; g.beginPath(); g.arc(h[0], h[1], 24, 0, 7); g.fill(); ol(5);
    }
    // head: bald and round, big ears, bushy brows, a nose like a potato
    const hx = (a.look || 0) * 6, hy = -300 + breathe;
    for (const s of [-1, 1]) { g.fillStyle = SKIN; g.beginPath(); g.ellipse(hx + s * 82, hy + 4, 18, 26, 0, 0, 7); g.fill(); ol(5); }
    g.fillStyle = SKIN; g.beginPath(); g.ellipse(hx, hy, 86, 92, 0, 0, 7); g.fill(); ol(7);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(hx - 30, hy - 56, 26, 14, -0.4, 0, 7); g.fill();
    g.fillStyle = '#d8d2c6'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(hx + s * 70, hy - 20, 22, 30, 0, 0, 7); g.fill(); } // side hair
    // the beard (with a mouth that opens when he talks)
    g.beginPath(); g.moveTo(hx - 84, hy - 6); g.quadraticCurveTo(hx - 92, hy + 150, hx, hy + 176); g.quadraticCurveTo(hx + 92, hy + 150, hx + 84, hy - 6); g.quadraticCurveTo(hx, hy + 40, hx - 84, hy - 6); g.closePath();
    g.fillStyle = BEARD; g.fill(); ol(6);
    g.strokeStyle = 'rgba(160,150,130,0.6)'; g.lineWidth = 4; for (const s of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(hx + s * 80, hy + 60); g.quadraticCurveTo(hx + s * 60, hy + 120, hx + s * 30, hy + 160); g.stroke(); }
    const mo = Math.max(0, Math.min(1, a.mouth || 0));
    g.fillStyle = '#5a1e18'; g.beginPath(); g.ellipse(hx, hy + 52, 22, 6 + mo * 16, 0, 0, 7); g.fill(); ol(4);
    g.fillStyle = BEARD; g.beginPath(); g.moveTo(hx - 70, hy + 20); g.quadraticCurveTo(hx - 30, hy + 50, hx, hy + 32); g.quadraticCurveTo(hx + 30, hy + 50, hx + 70, hy + 20); g.quadraticCurveTo(hx, hy + 22, hx - 70, hy + 20); g.fill(); ol(4); // moustache
    g.fillStyle = '#d99a72'; g.beginPath(); g.ellipse(hx, hy + 8, 22, 18, 0, 0, 7); g.fill(); ol(4);
    const bl = a.blink || 0;
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(hx + s * 32, hy - 20, 14, 14 * (1 - bl * 0.9), 0, 0, 7); g.fill(); ol(3);
      if (bl < 0.6) { g.fillStyle = '#2a1a10'; g.beginPath(); g.arc(hx + s * 32 + (a.look || 0) * 4, hy - 18, 7, 0, 7); g.fill(); }
      g.fillStyle = '#d8d2c6'; g.beginPath(); g.ellipse(hx + s * 34, hy - 44, 28, 11, s * -0.18, 0, 7); g.fill(); ol(3);
    }
  }
  const isBow = (w) => !!w && (w.type === 'shortbow' || w.type === 'longbow');
  window.FORGE_ART = { weapon, icon, monster, anvil, furnace, sparks, forgemaster, isBow, shade, ORE, GEM, GRIP, WOOD, PAINT };
})();
