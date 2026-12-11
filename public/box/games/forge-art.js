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
    starsteel: ['#d6e6ff', '#86aef5', '#36569a'], emberglass: ['#ffc59a', '#ff6a3d', '#9a2510'],
    // the legendary metals (Co-op Career commissions only)
    thornsteel: ['#d4f0c0', '#7fbf6a', '#2f5a24'], cinderbrass: ['#ffd8a0', '#ff8a3d', '#8a3008'], galeiron: ['#effbff', '#9fd6e8', '#3a6a7a'],
    rimeglass: ['#f4fdff', '#a8e8ff', '#3a8aaa'], nightsteel: ['#8a86a8', '#3a3550', '#120f1e'], dawnsteel: ['#ffffff', '#fff4d6', '#c9b07a'],
    thunderiron: ['#f0e8ff', '#c9b6ff', '#5a3aa8'], starheart: ['#ffffff', '#9fc4ff', '#2a3a9a'], sunforged: ['#fffbe8', '#ffe9a8', '#c99a2a'],
    // a Null Spirit weapon turns black
    voidsteel: ['#4a4060', '#17121f', '#030205'] };
  const GRIP = { leather: ['#8a5a32', '#5c3a1e'], wire: ['#b8c0c8', '#6a727a'], silk: ['#d8344a', '#8a1626'] };
  const GEM = { ruby: '#ff3355', sapphire: '#3d7dff', emerald: '#2fd27a' };
  // Woods for bows (light, mid, dark) and paints for the assembled weapon.
  const WOOD = { pine: ['#f0d6a4', '#d9b37a', '#8a6a3a'], ash: ['#ead2a0', '#cfa66c', '#7d5a30'], yew: ['#e8a868', '#c9803f', '#6e3e16'], ironwood: ['#a07858', '#7a5236', '#3a2414'], elderheart: ['#d07890', '#9a3f5a', '#4a1426'], sunwood: ['#ffe08a', '#f0b030', '#8a5a08'],
    moonbirch: ['#ffffff', '#e8f0ff', '#8a9ac8'], sunheart: ['#fff4b0', '#ffd45a', '#b07a10'], voidwood: ['#4a4060', '#1c1626', '#050308'] };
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
  // A legend (Co-op Career) glows: an aura behind it, then runes along it, and a twin blade behind.
  const isFinished = (o) => !o.stage && !o.hot;
  function legendAura(g, w, L, t) {
    const col = w.glow || '#fff0b0', n = parseInt(col.slice(1), 16), rgb = `${n >> 16},${(n >> 8) & 255},${n & 255}`, p = 0.75 + 0.25 * Math.sin((t || performance.now() / 1000) * 3);
    g.save(); g.globalCompositeOperation = 'lighter';
    const bowy = w.type === 'shortbow' || w.type === 'longbow';
    const gr = bowy ? g.createRadialGradient(L * 0.1, 0, 0, L * 0.1, 0, L * 0.6) : g.createRadialGradient(L * 0.6, 0, 0, L * 0.6, 0, L * 0.6);
    gr.addColorStop(0, `rgba(${rgb},${0.45 * p})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr;
    if (bowy) g.fillRect(-L * 0.5, -L * 0.6, L * 1.2, L * 1.2); else g.fillRect(-L * 0.1, -L * 0.6, L * 1.4, L * 1.2);
    g.restore();
  }
  function runes(g, w, L, t) {
    const col = w.glow || '#fff0b0'; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = col; g.lineWidth = Math.max(1, L * 0.008);
    const from = w.type === 'dagger' ? 0.42 : 0.34, to = 0.84, k = (t || performance.now() / 1000) * 1.5;
    for (let i = 0; i < 5; i++) { const x = L * (from + (to - from) * (i + 0.5) / 5), s = L * 0.016; g.globalAlpha = 0.5 + 0.5 * Math.sin(k + i); g.beginPath(); if (i % 2) { g.moveTo(x - s, -s); g.lineTo(x + s, s); g.moveTo(x - s, s); g.lineTo(x, 0); } else { g.moveTo(x, -s); g.lineTo(x, s); g.moveTo(x - s, -s * 0.3); g.lineTo(x + s, -s * 0.3); } g.stroke(); }
    g.restore();
  }
  // ---------------- flaws: the weapon looks like how it was made ----------------
  // From the step scores (w.scores of a finished weapon, or o.scores while it is being made): a poor smelt
  // or quench leaves cracks, a poor pour pits, a poor hammering dents, a poor grind a dull ragged edge, a
  // poor fit a crooked guard or head; a bow: knots (carve), lopsided limbs (bend), a slack string. 0..1 each.
  const bad = (v, from, span) => (v == null ? 0 : Math.max(0, Math.min(1, (from - v) / span)));
  function flawsOf(w, o) {
    const s = o.scores || w.scores; if (!s || o.noFlaws) return null;
    const F = { crack: Math.max(bad(s.smelt, 60, 50) * 0.7, bad(s.quench, 65, 50)), pits: bad(s.pour, 75, 55), dents: bad(s.hammer, 75, 55), dull: bad(s.grind, 65, 50), tilt: bad(s.fit, 85, 70),
      knots: bad(s.carve, 75, 55), lop: bad(s.bend, 75, 60), slack: bad(s.string, 70, 60) };
    return Object.values(F).some((v) => v > 0.02) ? F : null;
  }
  function seeded(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  // Draw the flaws over a metal part spanning x0..x1 (half width hw) in the weapon's frame.
  function metalFlaws(g, F, L, x0, x1, hw, rnd, edge = true) {
    if (F.pits > 0) { g.fillStyle = 'rgba(30,20,20,0.55)'; const n = Math.round(F.pits * 14); for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (0.1 + 0.8 * rnd()), y = (rnd() - 0.5) * hw * 1.4, r = L * (0.004 + 0.007 * rnd()) * (0.6 + F.pits); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
    if (F.dents > 0 && edge) { g.fillStyle = 'rgba(20,14,10,0.75)'; const n = Math.round(F.dents * 7); for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (0.15 + 0.7 * rnd()), s = rnd() < 0.5 ? -1 : 1, d = L * 0.012 * (0.6 + F.dents); g.beginPath(); g.moveTo(x - d, s * hw); g.lineTo(x, s * (hw - d * 1.3)); g.lineTo(x + d, s * hw); g.closePath(); g.fill(); } }
    if (F.dull > 0 && edge) { g.strokeStyle = `rgba(60,50,45,${0.35 + 0.4 * F.dull})`; g.lineWidth = Math.max(1, L * 0.006); g.beginPath(); for (let i = 0; i <= 24; i++) { const x = x0 + (x1 - x0) * i / 24, y = -hw * 0.92 + (rnd() - 0.5) * L * 0.012 * F.dull * 2; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    if (F.crack > 0) {
      const n = Math.max(1, Math.round(F.crack * 4));
      for (let i = 0; i < n; i++) {
        let x = x0 + (x1 - x0) * (0.2 + 0.65 * rnd()), y = (rnd() < 0.5 ? -1 : 1) * hw * 0.95; const dir = -Math.sign(y), len = hw * (0.6 + 1.0 * F.crack);
        g.strokeStyle = 'rgba(15,8,6,0.9)'; g.lineWidth = Math.max(1, L * 0.006); g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * hw * 0.5; y += dir * len / 4; g.lineTo(x, y); }
        g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = Math.max(0.6, L * 0.002); g.stroke();
      }
    }
  }
  // ---------------- spirit weapons (an awakened Masterwork) ----------------
  // w.spirit: a key, or { key, … } from the server. An aura behind, then over the weapon a shimmer that
  // runs along it and the element's particles (embers, droplets, sparks, leaves…); a Null Spirit weapon
  // is drawn in black voidsteel with dark lightning crawling over it.
  const SPIRIT_ART = {
    fire: { a: '#ff6a2a', b: '#ffd24a' }, water: { a: '#3aa0ff', b: '#bfe8ff' }, rock: { a: '#c8955a', b: '#7a5a3a' }, wind: { a: '#b8ffd8', b: '#ffffff' },
    ice: { a: '#bff4ff', b: '#ffffff' }, lightning: { a: '#8fd8ff', b: '#ffffff' }, nature: { a: '#6adf5a', b: '#d8ff9a' }, shadow: { a: '#a77aff', b: '#2a1240' },
    light: { a: '#fff0a0', b: '#ffffff' }, null: { a: '#8a4dff', b: '#0a0410' },
  };
  const spiritOf = (w) => { const k = w && w.spirit ? w.spirit.key || w.spirit : null; return k && SPIRIT_ART[k] ? k : null; };
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; };
  const isBowType = (w) => w.type === 'shortbow' || w.type === 'longbow';
  // a point along the weapon (k 0 grip .. 1 tip) in its own frame; bows stand along y
  const along = (w, L, k) => (isBowType(w) ? [L * 0.02, (k - 0.5) * L * 0.96] : [L * (0.28 + 0.7 * k), 0]);
  function spiritAura(g, w, L, t, sp) {
    const C = SPIRIT_ART[sp], p = 0.8 + 0.2 * Math.sin(t * 3.2), bowy = isBowType(w);
    g.save();
    if (sp === 'null') { // a hole of darkness behind the black blade
      const cx = bowy ? 0 : L * 0.6, gr = g.createRadialGradient(cx, 0, 0, cx, 0, L * 0.62);
      gr.addColorStop(0, `rgba(10,0,20,${0.75 * p})`); gr.addColorStop(0.55, `rgba(90,30,170,${0.35 * p})`); gr.addColorStop(1, 'rgba(60,0,120,0)');
      g.fillStyle = gr; g.fillRect(cx - L * 0.65, -L * 0.65, L * 1.3, L * 1.3); g.restore(); return;
    }
    g.globalCompositeOperation = sp === 'shadow' ? 'source-over' : 'lighter';
    const cx = bowy ? 0 : L * 0.62, gr = g.createRadialGradient(cx, 0, 0, cx, 0, L * 0.55), c = rgbOf(C.a);
    gr.addColorStop(0, `rgba(${c},${(sp === 'shadow' ? 0.4 : 0.42) * p})`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(cx - L * 0.6, -L * 0.6, L * 1.2, L * 1.2);
    g.restore();
  }
  function bolt(g, x0, y0, x1, y1, jag, rnd, n = 6) { g.beginPath(); g.moveTo(x0, y0); for (let i = 1; i < n; i++) { const k = i / n; g.lineTo(lerp(x0, x1, k) + (rnd() - 0.5) * jag, lerp(y0, y1, k) + (rnd() - 0.5) * jag); } g.lineTo(x1, y1); }
  function spiritOver(g, w, L, t, sp) {
    const C = SPIRIT_ART[sp], bowy = isBowType(w), s = Math.max(1, L * 0.012), ca = rgbOf(C.a), cb = rgbOf(C.b);
    g.save(); g.lineCap = 'round';
    // the shimmer: a bright band running from the grip to the tip, again and again
    const sk = (t * 0.7) % 1.4; if (sk < 1) {
      const [px, py] = along(w, L, sk), r = L * 0.16, gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, sp === 'null' ? 'rgba(200,150,255,0.55)' : `rgba(${cb},0.75)`); gr.addColorStop(1, `rgba(${ca},0)`);
      g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over';
    }
    const N = sp === 'null' ? 10 : 12, side = (i) => (i % 2 ? 1 : -1);
    for (let i = 0; i < N; i++) {
      const ph = ((t * (0.55 + (i % 4) * 0.12) + i * 0.618) % 1), [bx, by] = along(w, L, ((i * 0.37) % 1) * 0.92 + 0.04);
      // the drift direction: off the edge for blades (frame y), outwards for bows (frame x)
      const off = (d) => (bowy ? [bx + d, by] : [bx, by + d]);
      const fade = Math.sin(ph * Math.PI);
      if (sp === 'fire') { const [x, y] = off(-ph * L * 0.22 * 1); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,${150 + 90 * (1 - ph) | 0},40,${0.9 * fade})`; g.beginPath(); g.arc(x + Math.sin(t * 7 + i) * s * 2, y, s * (2.2 - ph * 1.4), 0, 7); g.fill(); }
      else if (sp === 'water') { const [x, y] = off(ph * ph * L * 0.3 * side(i) + side(i) * s * 2); g.fillStyle = `rgba(${ca},${0.85 * fade})`; const r = s * 1.6; g.beginPath(); g.moveTo(x, y - r * 2 * side(i)); g.quadraticCurveTo(x + r, y, x, y + r * 0.3 * side(i)); g.quadraticCurveTo(x - r, y, x, y - r * 2 * side(i)); g.fill(); g.fillStyle = `rgba(255,255,255,${0.7 * fade})`; g.beginPath(); g.arc(x - r * 0.3, y, r * 0.3, 0, 7); g.fill(); }
      else if (sp === 'rock') { const a = t * 1.6 + i * 1.3, [x, y] = off(Math.sin(a) * L * 0.09); g.fillStyle = `rgba(${i % 3 ? ca : cb},${0.9 * fade + 0.1})`; g.beginPath(); for (let k = 0; k < 5; k++) { const an = k * 1.26 + i, rr2 = s * (1.6 + (k % 2) * 0.7); g.lineTo(x + Math.cos(an) * rr2, y + Math.sin(an) * rr2); } g.closePath(); g.fill(); }
      else if (sp === 'wind') { const [x, y] = off(side(i) * (s * 3 + ph * L * 0.1)); g.strokeStyle = `rgba(${ca},${0.7 * fade})`; g.lineWidth = s * 0.9; g.beginPath(); if (bowy) g.arc(x, y, L * 0.05, -1 + ph * 4, 0.6 + ph * 4); else g.arc(x, y, L * 0.05, 2 + ph * 4, 3.6 + ph * 4); g.stroke(); }
      else if (sp === 'ice') { const [x, y] = off(side(i) * ph * L * 0.12); g.strokeStyle = `rgba(${cb},${0.95 * fade})`; g.lineWidth = s * 0.6; const r = s * 2.2; for (let k = 0; k < 3; k++) { const an = k * Math.PI / 3 + t; g.beginPath(); g.moveTo(x - Math.cos(an) * r, y - Math.sin(an) * r); g.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); g.stroke(); } }
      else if (sp === 'lightning') { if ((Math.floor(t * 12) + i) % 3) continue; const rnd = seeded(i + ':' + Math.floor(t * 12)), [x0, y0] = along(w, L, rnd() * 0.9), [x1, y1] = along(w, L, Math.min(1, rnd() * 0.9 + 0.12)); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${ca},0.9)`; g.lineWidth = s * 1.2; bolt(g, x0, y0, x1 + (bowy ? side(i) * L * 0.06 : 0), y1 + (bowy ? 0 : side(i) * L * 0.06), L * 0.05, rnd); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = s * 0.45; g.stroke(); }
      else if (sp === 'nature') { const [x, y] = off(side(i) * ph * L * 0.16); g.save(); g.translate(x, y); g.rotate(t * 2 + i); g.fillStyle = `rgba(${i % 2 ? ca : cb},${0.9 * fade})`; g.beginPath(); g.ellipse(0, 0, s * 2.6, s * 1.1, 0, 0, 7); g.fill(); g.restore(); }
      else if (sp === 'shadow') { const [x, y] = off(-ph * L * 0.2); g.fillStyle = `rgba(30,8,50,${0.8 * fade})`; g.beginPath(); g.arc(x + Math.sin(t * 5 + i) * s * 2, y, s * (2.6 - ph * 1.2), 0, 7); g.fill(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(${ca},${0.5 * fade})`; g.beginPath(); g.arc(x + Math.sin(t * 5 + i) * s * 2, y, s * (1.2 - ph * 0.6), 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
      else if (sp === 'light') { const [x, y] = off(side(i) * (s * 2 + ph * L * 0.1)); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,240,170,${fade})`; const r = s * 2.4 * fade; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.25, y - r * 0.25); g.lineTo(x + r, y); g.lineTo(x + r * 0.25, y + r * 0.25); g.lineTo(x, y + r); g.lineTo(x - r * 0.25, y + r * 0.25); g.lineTo(x - r, y); g.lineTo(x - r * 0.25, y - r * 0.25); g.closePath(); g.fill(); }
      else if (sp === 'null') { // dark lightning: black-cored bolts with violet edges, crawling and leaping off the blade
        if ((Math.floor(t * 14) + i) % 2) continue; const rnd = seeded('n' + i + ':' + Math.floor(t * 14)), [x0, y0] = along(w, L, rnd()), d = (rnd() - 0.5) * L * 0.5;
        const x1 = bowy ? x0 + d : x0 + (rnd() - 0.5) * L * 0.25, y1 = bowy ? y0 + (rnd() - 0.5) * L * 0.25 : y0 + d;
        bolt(g, x0, y0, x1, y1, L * 0.06, rnd, 7); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(150,80,255,0.85)'; g.lineWidth = s * 2.4; g.stroke(); g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(5,0,10,0.95)'; g.lineWidth = s * 1.0; g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }
  function weapon(g, w, x, y, L, ang, o = {}) {
    if (!w) return;
    const sp = spiritOf(w);
    if (!sp || o.noSpirit || !isFinished(o)) return weaponBase(g, w, x, y, L, ang, o);
    if (sp === 'null' && !/^void/.test(w.mat || '')) w = { ...w, mat: isBowType(w) ? 'voidwood' : 'voidsteel', paint: 'night' };
    const t = o.t != null ? o.t : performance.now() / 1000;
    g.save(); g.translate(x, y); g.rotate(ang || 0); spiritAura(g, w, L, t, sp); g.restore();
    weaponBase(g, w, x, y, L, ang, o);
    if (o.still) return; // a still picture (icons): the aura only
    g.save(); g.translate(x, y); g.rotate(ang || 0); spiritOver(g, w, L, t, sp); g.restore();
  }
  function weaponBase(g, w, x, y, L, ang, o = {}) {
    if (!w) return;
    const F = flawsOf(w, o), rnd = seeded((w.id || '') + w.type + (w.mat || '') + JSON.stringify(o.scores || w.scores || {})), tilt = F ? F.tilt * 0.32 * (rnd() < 0.5 ? -1 : 1) : 0;
    // a part fitted crooked: drawn rotated about where it seats
    const crooked = (px, py, fn) => { if (!tilt) return fn(); g.save(); g.translate(px, py); g.rotate(tilt); g.translate(-px, -py + tilt * L * 0.03); fn(); g.restore(); };
    if (w.legend && w.twin && !o.noTwin && isFinished(o) && !(w.type === 'shortbow' || w.type === 'longbow')) { // the second blade, crossed behind
      g.save(); g.translate(x, y); g.rotate((ang || 0) - 0.32); g.translate(-L * 0.04, L * 0.05); weapon(g, { ...w, mat: w.twin, twin: null, gem: null, glow: '#fff4d6' }, 0, 0, L * 0.96, 0, { ...o, noTwin: true }); g.restore();
    }
    const type = w.type || 'dagger', ore = w.mat || 'iron', hot = o.hot || 0, stage = o.stage || null;
    g.save(); g.translate(x, y); g.rotate(ang || 0);
    const c = ORE[ore] || ORE.iron;
    if (w.legend && isFinished(o)) legendAura(g, w, L, o.t);
    if (type === 'shortbow' || type === 'longbow') { bow(g, w, L, o, F, rnd); g.restore(); return; }
    const flawIn = (pathFn, x0, x1, hw, cy = 0, edge = true) => { if (!F) return; g.save(); pathFn(); g.clip(); g.translate(0, cy); metalFlaws(g, F, L, x0, x1, hw, rnd, edge); g.restore(); };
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
      const bw1 = rough ? bw * 1.25 : bw, tk = rough ? 0.6 : 2.2;
      blade(g, L * hilt, L, bw1, tk, ore, hot, L);
      flawIn(() => { g.beginPath(); g.moveTo(L * hilt, -bw1); g.lineTo(L - bw1 * tk, -bw1 * 0.9); g.lineTo(L, 0); g.lineTo(L - bw1 * tk, bw1 * 0.9); g.lineTo(L * hilt, bw1); g.closePath(); }, L * hilt, L - bw1 * tk, bw1 * 0.92);
      const gw = type === 'dagger' ? bw * 1.8 : bw * 2.6; // the guard (crooked if it was fitted badly)
      crooked(L * hilt, 0, () => {
        g.beginPath(); g.rect(L * hilt - th * 0.9, -gw, th * 1.8, gw * 2); g.fillStyle = hotFill(g, c[1], hot); g.fill(); outline(g, L * 0.012);
        if (w.gem && type !== 'dagger') gemAt(g, w.gem, L * hilt, 0, th * 0.9);
      });
      if (type === 'greatsword') { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = L * 0.01; g.beginPath(); g.moveTo(L * 0.3, 0); g.lineTo(L * 0.85, 0); g.stroke(); }
    } else if (type === 'axe') {
      bar(g, 0, L, th * 1.1, '#7a5230', L); grip(g, w, L, 0, L * 0.3, th * 1.2);
      const hx = L * 0.82;
      const head = () => { g.beginPath(); g.moveTo(hx - L * 0.08, -th * 1.2); g.quadraticCurveTo(hx - L * 0.12, -L * 0.22, hx + L * 0.06, -L * 0.3); g.quadraticCurveTo(hx + L * 0.16, -L * 0.15, hx + L * 0.1, -th); g.lineTo(hx + L * 0.1, th); g.lineTo(hx - L * 0.08, th * 1.2); g.closePath(); };
      crooked(hx, 0, () => {
        head(); g.fillStyle = metalGrad(g, L, L * 0.2, ore, hot); g.fill(); outline(g, L * 0.016);
        flawIn(head, hx - L * 0.1, hx + L * 0.12, L * 0.11, -L * 0.13);
        if (!rough) { g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = L * 0.012; g.beginPath(); g.moveTo(hx - L * 0.1, -L * 0.2); g.quadraticCurveTo(hx + L * 0.02, -L * 0.3, hx + L * 0.06, -L * 0.29); g.stroke(); }
        gemAt(g, w.gem, hx, 0, th);
      });
    } else if (type === 'spear') {
      bar(g, 0, L * 0.78, th * 0.9, '#8a6038', L); grip(g, w, L, L * 0.2, L * 0.45, th);
      const head = () => { g.beginPath(); g.moveTo(L * 0.74, -th); g.quadraticCurveTo(L * 0.86, -L * 0.07, L, 0); g.quadraticCurveTo(L * 0.86, L * 0.07, L * 0.74, th); g.closePath(); };
      crooked(L * 0.74, 0, () => {
        head(); g.fillStyle = metalGrad(g, L, L * 0.07, ore, hot); g.fill(); outline(g, L * 0.014);
        flawIn(head, L * 0.76, L * 0.97, L * 0.045);
        bar(g, L * 0.72, L * 0.76, th * 1.4, hotFill(g, c[1], hot), L); gemAt(g, w.gem, L * 0.74, 0, th * 0.8);
      });
    } else if (type === 'mace') {
      bar(g, 0, L * 0.75, th, '#6a4a2c', L); grip(g, w, L, 0, L * 0.3, th * 1.15);
      const hx = L * 0.84, r = L * 0.13;
      crooked(hx, 0, () => {
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(hx + Math.cos(a - 0.3) * r * 0.6, Math.sin(a - 0.3) * r * 0.6); g.lineTo(hx + Math.cos(a) * r * (rough ? 1.1 : 1.45), Math.sin(a) * r * (rough ? 1.1 : 1.45)); g.lineTo(hx + Math.cos(a + 0.3) * r * 0.6, Math.sin(a + 0.3) * r * 0.6); g.closePath(); g.fillStyle = hotFill(g, c[1], hot); g.fill(); outline(g, L * 0.01); }
      g.beginPath(); g.arc(hx, 0, r, 0, 7); g.fillStyle = metalGrad(g, L, r, ore, hot); g.fill(); outline(g, L * 0.014);
      flawIn(() => { g.beginPath(); g.arc(hx, 0, r, 0, 7); }, hx - r, hx + r, r * 0.9, 0, false);
      gemAt(g, w.gem, hx, 0, th);
      });
    } else if (type === 'warhammer') {
      bar(g, 0, L * 0.86, th, '#5c3e24', L); grip(g, w, L, 0, L * 0.3, th * 1.15);
      const hx = L * 0.86;
      crooked(hx, 0, () => {
        const block = () => { g.beginPath(); g.rect(hx - L * 0.07, -L * 0.17, L * 0.14, L * 0.24); };
        block(); g.fillStyle = metalGrad(g, L, L * 0.12, ore, hot); g.fill(); outline(g, L * 0.016);
        flawIn(block, hx - L * 0.07, hx + L * 0.07, L * 0.11, -L * 0.05, false);
        g.beginPath(); g.moveTo(hx - L * 0.05, L * 0.07); g.lineTo(hx, L * (rough ? 0.12 : 0.2)); g.lineTo(hx + L * 0.05, L * 0.07); g.closePath(); g.fillStyle = hotFill(g, c[1], hot); g.fill(); outline(g, L * 0.012);
        gemAt(g, w.gem, hx, -L * 0.05, th);
      });
    }
    if (w.legend && isFinished(o) && ['dagger', 'shortsword', 'longsword', 'greatsword'].includes(type)) runes(g, w, L, o.t);
    if (hot > 0.15) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(L * 0.65, 0, 0, L * 0.65, 0, L * 0.5); gr.addColorStop(0, `rgba(255,140,40,${0.35 * hot})`); gr.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = gr; g.fillRect(0, -L * 0.5, L * 1.2, L); g.globalCompositeOperation = 'source-over'; }
    if (o.shine) { const k = (o.shine % 1); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(L * (0.3 + 0.7 * k), 0, L * 0.03, L * 0.08, 0.6, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
    g.restore();
  }
  // A bow: the grip at the origin, the limbs along the local y axis (tips at -L/2 and +L/2), the belly
  // bowed towards +x, the string along x = 0 (pulled back to -x by o.draw 0..1). Stages: 'stave' (a
  // straight carved stave), 'bent' (curved, no string yet; o.bend 0..1 how far). o.arrow: a nocked arrow.
  function bow(g, w, L, o, F = null, rnd = Math.random) {
    const c = WOOD[w.mat] || WOOD.ash, h = L / 2, stage = o.stage || null, long = w.type === 'longbow', draw = Math.max(0, Math.min(1, o.draw || 0));
    const bend = stage === 'stave' ? 0 : (o.bend != null ? o.bend : 1) * (long ? 0.2 : 0.26) * L * (1 - draw * 0.25), th = L * (long ? 0.03 : 0.036);
    const pull = -draw * L * 0.42;
    // a badly bent stave is lopsided: the upper limb bends less than the lower one
    const bT = bend * (1 - 0.55 * (F ? F.lop : 0)), bB = bend;
    const limbs = () => { g.beginPath(); g.moveTo(0, -h); g.quadraticCurveTo(bT * 2, -h * 0.35, bend, 0); g.quadraticCurveTo(bB * 2, h * 0.35, 0, h);
      g.quadraticCurveTo(bB * 2 + th * 1.6, h * 0.35, bend + th * 1.6, 0); g.quadraticCurveTo(bT * 2 + th * 1.6, -h * 0.35, 0, -h); g.closePath(); };
    limbs();
    const gr = g.createLinearGradient(bend, 0, bend + th * 2, 0); gr.addColorStop(0, c[0]); gr.addColorStop(0.5, c[1]); gr.addColorStop(1, c[2]); g.fillStyle = gr; g.fill(); outline(g, Math.max(1.2, L * 0.012));
    if (F && (F.knots > 0 || F.lop > 0.5)) { // knots in the wood from a rough carve; a split from bending too far
      g.save(); limbs(); g.clip();
      const n = Math.round(F.knots * 6); for (let i = 0; i < n; i++) { const ty = (rnd() - 0.5) * h * 1.6, tx = bend * (1 - (ty / h) ** 2) + th * 0.8; g.fillStyle = shade(c[2], 0.6); g.beginPath(); g.ellipse(tx, ty, th * 0.7, th * 0.45, 0.3, 0, 7); g.fill(); g.strokeStyle = shade(c[2], 0.4); g.lineWidth = Math.max(0.8, L * 0.004); g.beginPath(); g.ellipse(tx, ty, th * 1.1, th * 0.75, 0.3, 0, 7); g.stroke(); }
      if (F.lop > 0.5) { g.strokeStyle = 'rgba(20,10,6,0.85)'; g.lineWidth = Math.max(1, L * 0.006); g.beginPath(); let yy = -h * 0.55, xx = bT * 1.1; g.moveTo(xx, yy); for (let k = 0; k < 4; k++) { yy += h * 0.06; xx += (rnd() - 0.3) * th; g.lineTo(xx, yy); } g.stroke(); }
      g.restore();
    }
    const pc = w.paint && PAINT[w.paint], gc = pc ? [pc, shade(pc, 0.6)] : GRIP[w.grip] || GRIP.leather;
    if (stage !== 'stave' && stage !== 'bent') {
      g.beginPath(); g.rect(bend - th * 0.2, -L * 0.07, th * 2.2, L * 0.14); g.fillStyle = gc[0]; g.fill(); outline(g, Math.max(1, L * 0.01));
      g.strokeStyle = gc[1]; g.lineWidth = Math.max(1, L * 0.006); for (let y = -L * 0.06; y < L * 0.07; y += L * 0.025) { g.beginPath(); g.moveTo(bend - th * 0.2, y); g.lineTo(bend + th * 2, y + L * 0.015); g.stroke(); }
      gemAt(g, w.gem, bend + th * 0.9, -L * 0.09, th * 0.8);
    }
    g.fillStyle = '#e8dcc0'; for (const sy of [-1, 1]) { g.beginPath(); g.arc(0, sy * h, th * 0.7, 0, 7); g.fill(); outline(g, Math.max(1, L * 0.008)); }
    if (stage === 'stave' || stage === 'bent') return;
    // the string: a slack one (a poor stringing) sags and wavers instead of running straight and taut
    const sl = F ? F.slack : 0, sag = sl * L * 0.07;
    g.strokeStyle = sl > 0.3 ? '#d8ccb0' : '#f4ecd8'; g.lineWidth = Math.max(1, L * 0.008); g.beginPath(); g.moveTo(0, -h);
    if (sl > 0.02) { g.quadraticCurveTo(pull + sag, -h * 0.5, pull + sag * 0.4, 0); g.quadraticCurveTo(pull + sag * 1.2, h * 0.5, 0, h); } else { g.lineTo(pull, 0); g.lineTo(0, h); }
    g.stroke();
    if (o.arrow) { g.strokeStyle = '#7a5230'; g.lineWidth = Math.max(1.5, L * 0.014); g.beginPath(); g.moveTo(pull, 0); g.lineTo(pull + L * 0.62, 0); g.stroke(); g.fillStyle = '#9aa3ad'; g.beginPath(); g.moveTo(pull + L * 0.62, -L * 0.03); g.lineTo(pull + L * 0.7, 0); g.lineTo(pull + L * 0.62, L * 0.03); g.fill(); g.fillStyle = '#e04040'; g.fillRect(pull, -L * 0.025, L * 0.06, L * 0.05); }
  }
  const cache = new Map();
  function icon(w, size = 96, o = {}) {
    if (!w) return '';
    const key = [w.type, w.mat, w.grip, w.gem, w.paint || '', size, o.stage || '', o.hot ? 1 : 0, w.legend || '', w.twin || '', w.id || '', spiritOf(w) || '', JSON.stringify(o.scores || w.scores || '')].join('|');
    if (cache.has(key)) return cache.get(key);
    o = { ...o, still: true, t: 0.6 }; // a spirit weapon's icon: its aura, no moving particles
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
  // ---------------- the workshop's big props (drawn in code, in the weapons' ink style) ----------------
  // All take the prop's base centre (x, by) in the workshop's world units (a station is 1000 wide).
  const INK = '#1a0e08';
  const P = {
    // A soft contact shadow on the floor, so props stand on it instead of floating.
    shadow(g, x, by, w) { g.save(); g.fillStyle = 'rgba(10,5,2,0.38)'; g.beginPath(); g.ellipse(x, by, w / 2, w * 0.07, 0, 0, 7); g.fill(); g.restore(); },
    // Planks: horizontal boards across a rectangle, with grain and nail heads.
    planks(g, x, y, w, h, n, col) {
      const ph = h / n;
      for (let i = 0; i < n; i++) {
        const py = y + i * ph, c = i % 2 ? shade(col, 0.92) : col;
        g.beginPath(); g.rect(x, py, w, ph); g.fillStyle = c; g.fill(); outline(g, 4);
        g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + w * 0.1, py + ph * 0.45); g.quadraticCurveTo(x + w * 0.5, py + ph * 0.2, x + w * 0.9, py + ph * 0.55); g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(x + 4, py + 4, w - 8, Math.max(3, ph * 0.12));
      }
    },
    // A wooden crate, open at the top (the caller heaps its contents above by - h).
    crate(g, x, by, w, h) {
      P.shadow(g, x, by, w * 1.15);
      g.fillStyle = '#4a2e16'; g.fillRect(x - w / 2 + 6, by - h - 10, w - 12, 16); // the back rim, seen over the heap
      P.planks(g, x - w / 2, by - h, w, h, 3, '#b07a44');
      for (const s of [-1, 1]) { g.beginPath(); g.rect(x + s * (w / 2 - 14) - 14, by - h - 6, 28, h + 6); g.fillStyle = '#7a4e26'; g.fill(); outline(g, 4); }
      g.fillStyle = '#3a3e44'; for (const s of [-1, 1]) for (const k of [0.2, 0.8]) { g.beginPath(); g.arc(x + s * (w / 2 - 14), by - h + h * k, 5, 0, 7); g.fill(); }
    },
    // A heap of ore lumps (or a bundle of planks) sitting in a crate's mouth.
    heap(g, x, y, w, col, bow) {
      if (bow) { for (let j = 0; j < 5; j++) { const px = x - w * 0.36 + j * w * 0.18; g.save(); g.translate(px, y); g.rotate((j - 2) * 0.06); g.beginPath(); g.rect(-w * 0.07, -w * 0.5, w * 0.14, w * 0.56); g.fillStyle = j % 2 ? shade(col, 0.85) : col; g.fill(); outline(g, 4); g.restore(); } return; }
      const lumps = [[-0.3, 0], [0, -0.04], [0.3, 0], [-0.15, -0.2], [0.15, -0.22], [0, -0.38]];
      for (const [dx, dy] of lumps) {
        const cx = x + dx * w, cy = y + dy * w, r = w * 0.16;
        g.beginPath(); g.moveTo(cx - r, cy + r * 0.4); g.lineTo(cx - r * 0.7, cy - r * 0.6); g.lineTo(cx + r * 0.2, cy - r * 0.9); g.lineTo(cx + r, cy - r * 0.2); g.lineTo(cx + r * 0.6, cy + r * 0.6); g.closePath();
        g.fillStyle = col; g.fill(); outline(g, 4);
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.moveTo(cx - r * 0.55, cy - r * 0.45); g.lineTo(cx + r * 0.1, cy - r * 0.7); g.lineTo(cx - r * 0.1, cy - r * 0.2); g.closePath(); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(cx + r * 0.6, cy + r * 0.55); g.lineTo(cx + r, cy - r * 0.2); g.lineTo(cx + r * 0.4, cy + r * 0.1); g.closePath(); g.fill();
      }
    },
    // The brick forge: a hearth with an arched fire mouth, a hood and a chimney up to the ceiling.
    // fire 0..1 (how big the fire is), col: [r,g,b] of the flame (the ore's).
    furnace(g, x, by, w, h, t, fire, col) {
      const top = by - h, BR = '#9a4a32', MORT = '#5a2a1c';
      P.shadow(g, x, by, w * 1.1);
      // the chimney and the hood
      g.beginPath(); g.moveTo(x - w * 0.2, -20); g.lineTo(x + w * 0.2, -20); g.lineTo(x + w * 0.2, top - h * 0.55); g.lineTo(x + w * 0.52, top - 10); g.lineTo(x - w * 0.52, top - 10); g.lineTo(x - w * 0.2, top - h * 0.55); g.closePath();
      g.fillStyle = '#6a3424'; g.fill(); outline(g, 6);
      g.save(); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 4;
      for (let yy = top - 10, r = 0; yy > -40; yy -= 46, r++) { g.beginPath(); g.moveTo(x - w * 0.6, yy); g.lineTo(x + w * 0.6, yy); g.stroke(); for (let xx = x - w * 0.6 + (r % 2) * 45; xx < x + w * 0.6; xx += 90) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy - 46); g.stroke(); } }
      const soot = g.createLinearGradient(0, top - h * 0.6, 0, top); soot.addColorStop(0, 'rgba(10,5,2,0)'); soot.addColorStop(1, 'rgba(10,5,2,0.45)'); g.fillStyle = soot; g.fillRect(x - w, top - h * 0.6, w * 2, h * 0.6);
      g.restore();
      g.beginPath(); g.rect(x - w * 0.56, top - 26, w * 1.12, 30); g.fillStyle = '#4a4e56'; g.fill(); outline(g, 5); // the hood's iron rim
      // the brick body
      g.beginPath(); g.rect(x - w / 2, top, w, h); g.fillStyle = BR; g.fill(); outline(g, 6);
      g.save(); g.beginPath(); g.rect(x - w / 2, top, w, h); g.clip();
      for (let yy = top, r = 0; yy < by; yy += 44, r++) for (let xx = x - w / 2 - (r % 2) * 45; xx < x + w / 2; xx += 90) {
        g.fillStyle = (Math.floor(xx * 7 + yy * 3) % 3) === 0 ? '#a85640' : (Math.floor(xx + yy) % 2 ? '#94442e' : BR); g.fillRect(xx + 3, yy + 3, 84, 38);
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(xx + 3, yy + 3, 84, 6);
      }
      g.strokeStyle = MORT; g.lineWidth = 3; for (let yy = top; yy < by; yy += 44) { g.beginPath(); g.moveTo(x - w / 2, yy); g.lineTo(x + w / 2, yy); g.stroke(); }
      g.restore();
      // the stone hearth ledge
      g.beginPath(); g.rect(x - w * 0.56, by - h * 0.3, w * 1.12, 34); g.fillStyle = '#8d8f96'; g.fill(); outline(g, 5); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - w * 0.56 + 4, by - h * 0.3 + 4, w * 1.12 - 8, 7);
      // the fire mouth (an arch) with the coal bed and the flames
      const mw = w * 0.56, mb = by - h * 0.3 - 6, mt = top + h * 0.18;
      const mouth = () => { g.beginPath(); g.moveTo(x - mw / 2, mb); g.lineTo(x - mw / 2, mt + mw * 0.32); g.quadraticCurveTo(x - mw / 2, mt, x, mt); g.quadraticCurveTo(x + mw / 2, mt, x + mw / 2, mt + mw * 0.32); g.lineTo(x + mw / 2, mb); g.closePath(); };
      mouth(); g.fillStyle = '#1a0806'; g.fill();
      g.save(); mouth(); g.clip();
      const fl = 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.7), fk = Math.max(0.15, fire) * fl;
      const gr = g.createRadialGradient(x, mb, 0, x, mb - 30, mw * 0.9); gr.addColorStop(0, `rgba(255,${200 + 40 * fk | 0},${120 + 80 * fk | 0},${0.6 + 0.4 * fk})`); gr.addColorStop(0.45, `rgba(${col[0]},${col[1]},${col[2]},${0.75 * fk})`); gr.addColorStop(1, 'rgba(60,10,0,0)'); g.fillStyle = gr; g.fillRect(x - mw, mt, mw * 2, mb - mt);
      for (let i = 0; i < 5; i++) { // flame tongues
        const fx = x - mw * 0.34 + i * mw * 0.17, fh = (mb - mt) * (0.35 + 0.5 * fk) * (0.7 + 0.3 * Math.sin(t * (9 + i) + i * 2));
        g.beginPath(); g.moveTo(fx - 30, mb); g.quadraticCurveTo(fx - 22, mb - fh * 0.6, fx + Math.sin(t * 6 + i) * 10, mb - fh); g.quadraticCurveTo(fx + 22, mb - fh * 0.6, fx + 30, mb); g.closePath();
        g.fillStyle = `rgba(${col[0]},${Math.min(255, col[1] + 40)},${col[2]},0.85)`; g.fill();
        g.beginPath(); g.moveTo(fx - 14, mb); g.quadraticCurveTo(fx - 8, mb - fh * 0.4, fx, mb - fh * 0.62); g.quadraticCurveTo(fx + 8, mb - fh * 0.4, fx + 14, mb); g.closePath(); g.fillStyle = 'rgba(255,240,190,0.9)'; g.fill();
      }
      for (let i = 0; i < 9; i++) { const cx = x - mw * 0.42 + i * mw * 0.105, cy = mb - 8 - (i % 2) * 8; g.beginPath(); g.arc(cx, cy, 20, 0, 7); g.fillStyle = i % 3 ? '#2a1410' : '#3a1a14'; g.fill(); g.fillStyle = `rgba(255,${120 + 60 * fk | 0},40,${0.4 + 0.4 * fk * Math.abs(Math.sin(t * 3 + i))})`; g.beginPath(); g.arc(cx - 4, cy - 4, 9, 0, 7); g.fill(); }
      g.restore();
      mouth(); outline(g, 6);
      // the arch's stones
      g.strokeStyle = '#c9c2b6'; g.lineWidth = 16; g.beginPath(); g.moveTo(x - mw / 2 - 8, mt + mw * 0.32); g.quadraticCurveTo(x - mw / 2 - 8, mt - 8, x, mt - 8); g.quadraticCurveTo(x + mw / 2 + 8, mt - 8, x + mw / 2 + 8, mt + mw * 0.32); g.stroke();
      g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
      // the glow spilling out onto the room
      g.save(); g.globalCompositeOperation = 'lighter'; const halo = g.createRadialGradient(x, mb - 60, 0, x, mb - 60, w * 0.95); halo.addColorStop(0, `rgba(${col[0]},${col[1] * 0.8 | 0},40,${0.32 * fk})`); halo.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = halo; g.fillRect(x - w, mb - w, w * 2, w * 1.4); g.restore();
    },
    // Accordion bellows on a little stand, nozzle to the left. squash 0..1 (1 = full of air). Returns the handle's point.
    bellows(g, x, by, w, h, squash) {
      P.shadow(g, x, by, w);
      g.beginPath(); g.rect(x - w * 0.3, by - 40, 26, 40); g.rect(x + w * 0.3 - 26, by - 40, 26, 40); g.fillStyle = '#5a3a20'; g.fill(); outline(g, 4); // the stand's legs
      // hinged at the nozzle end: the top board tips up at the back, the leather fans out between the boards
      const hx = x - w * 0.34, bx = x + w * 0.44, base = by - 40, bt = 18, open = h * (0.22 + 0.78 * squash), ty = base - bt * 2 - open;
      const lower = base - bt, upperAt = (px) => lerp(base - bt, ty + bt, (px - hx) / (bx - hx));
      // the leather: a fan from the hinge to a pleated back edge
      const pleats = 6, back = [];
      for (let i = 0; i <= pleats; i++) { const k = i / pleats; back.push([bx - 8 + (i % 2 ? 26 : 0), lerp(lower, ty + bt, k)]); }
      g.beginPath(); g.moveTo(hx, lower); for (const [px, py] of back) g.lineTo(px, py); g.closePath();
      const lg = g.createLinearGradient(hx, 0, bx, 0); lg.addColorStop(0, '#6a4020'); lg.addColorStop(1, '#a8703e'); g.fillStyle = lg; g.fill(); outline(g, 4);
      g.strokeStyle = 'rgba(0,0,0,0.32)'; g.lineWidth = 4; for (let i = 1; i < pleats; i++) { g.beginPath(); g.moveTo(hx + 20, lerp(lower, upperAt(hx + 20), 0.5)); g.lineTo(back[i][0], back[i][1]); g.stroke(); }
      // the bottom board, on the stand
      g.beginPath(); g.rect(hx - 10, lower, bx - hx + 30, bt); g.fillStyle = '#8a5a32'; g.fill(); outline(g, 5);
      // the top board, with a handle sticking out at the back
      g.save(); g.translate(hx - 10, lower); g.rotate(Math.atan2(ty + bt - lower, bx - hx));
      const len = Math.hypot(bx - hx, ty + bt - lower) + 40;
      g.beginPath(); g.rect(0, -bt, len, bt); g.fillStyle = '#9a6a3a'; g.fill(); outline(g, 5);
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(6, -bt + 3, len - 12, 4);
      g.fillStyle = '#c99a3e'; for (const k of [0.3, 0.7]) { g.beginPath(); g.arc(len * k, -bt / 2, 5, 0, 7); g.fill(); }
      g.restore();
      // the brass nozzle into the fire
      g.beginPath(); g.moveTo(x - w / 2, lower - 4); g.lineTo(hx, lower - 14); g.lineTo(hx, lower + bt); g.lineTo(x - w / 2, lower + bt - 8); g.closePath(); g.fillStyle = '#c99a3e'; g.fill(); outline(g, 4);
      return [bx + 26, ty + bt * 0.4];
    },
    // A sawn log the anvil stands on.
    stump(g, x, by, w, h) {
      P.shadow(g, x, by, w * 1.3);
      g.beginPath(); g.moveTo(x - w / 2, by - h); g.lineTo(x - w / 2 - 10, by - 10); g.quadraticCurveTo(x - w / 2 - 30, by, x - w / 2 - 40, by + 4); g.lineTo(x + w / 2 + 40, by + 4); g.quadraticCurveTo(x + w / 2 + 30, by, x + w / 2 + 10, by - 10); g.lineTo(x + w / 2, by - h); g.closePath();
      g.fillStyle = '#6a4226'; g.fill(); outline(g, 6);
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 5; for (let i = 1; i < 6; i++) { const px = x - w / 2 + (w / 6) * i; g.beginPath(); g.moveTo(px, by - h + 20); g.quadraticCurveTo(px + 8, by - h / 2, px - 4, by - 14); g.stroke(); }
      g.beginPath(); g.ellipse(x, by - h, w / 2, w * 0.13, 0, 0, 7); g.fillStyle = '#d8b07a'; g.fill(); outline(g, 5);
      g.strokeStyle = 'rgba(120,70,30,0.6)'; g.lineWidth = 3; for (const k of [0.75, 0.5, 0.25]) { g.beginPath(); g.ellipse(x, by - h, w / 2 * k, w * 0.13 * k, 0, 0, 7); g.stroke(); }
    },
    // A wooden quench tub full of water (front view). Returns the water line's y.
    tub(g, x, by, w, h, t) {
      P.shadow(g, x, by, w * 1.1);
      const top = by - h;
      g.beginPath(); g.moveTo(x - w / 2, top); g.lineTo(x - w * 0.44, by); g.lineTo(x + w * 0.44, by); g.lineTo(x + w / 2, top); g.closePath(); g.fillStyle = '#9a6438'; g.fill(); outline(g, 6);
      g.save(); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 4; for (let i = 1; i < 7; i++) { const px = x - w / 2 + (w / 7) * i; g.beginPath(); g.moveTo(px, top); g.lineTo(lerp(px, x, 0.12), by); g.stroke(); } g.restore();
      for (const k of [0.22, 0.78]) { const yy = lerp(top, by, k), hw = lerp(w / 2, w * 0.44, k); g.beginPath(); g.rect(x - hw - 4, yy - 12, hw * 2 + 8, 24); g.fillStyle = '#4a4e56'; g.fill(); outline(g, 4); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x - hw, yy - 10, hw * 2, 5); }
      // the water surface, rippling
      g.beginPath(); g.ellipse(x, top + 6, w / 2 - 6, 34, 0, 0, 7); g.fillStyle = '#2a6a9a'; g.fill(); outline(g, 5);
      g.strokeStyle = 'rgba(200,235,255,0.55)'; g.lineWidth = 4; for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; g.globalAlpha = 1 - k; g.beginPath(); g.ellipse(x, top + 6, (w / 2 - 30) * (0.3 + 0.7 * k), 22 * (0.3 + 0.7 * k), 0, 0, 7); g.stroke(); } g.globalAlpha = 1;
      g.beginPath(); g.ellipse(x - w * 0.5 + 10, top + 6, 14, 34, 0, 0, 7); g.fillStyle = '#8a5a32'; g.fill();
      return top + 6;
    },
    // A wall board with pegs (tools hang from it).
    pegboard(g, x, y, w, h) {
      g.save(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 8, y + 10, w, h); g.restore();
      P.planks(g, x, y, w, h, Math.max(1, Math.round(h / 60)), '#8a5a32');
    },
    peg(g, x, y) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = '#3a2414'; g.fill(); outline(g, 3); },
    // The steam box under the bending jig: a copper kettle on a small fire with a pipe up into the box.
    steambox(g, x, by, w, t) {
      P.shadow(g, x, by, w);
      g.beginPath(); g.rect(x - w / 2, by - 150, w, 110); g.fillStyle = '#c87a3a'; g.fill(); outline(g, 5);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x - w / 2 + 6, by - 144, w - 12, 10);
      g.fillStyle = '#5a3420'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x - w / 2 + 24 + i * (w - 48) / 3, by - 120, 7, 0, 7); g.fill(); }
      for (let i = 0; i < 3; i++) { const fx = x - 40 + i * 40, fh = 30 + 10 * Math.sin(t * 9 + i * 2); g.beginPath(); g.moveTo(fx - 16, by - 6); g.quadraticCurveTo(fx, by - 6 - fh * 1.6, fx + 16, by - 6); g.closePath(); g.fillStyle = 'rgba(255,150,40,0.9)'; g.fill(); }
      g.beginPath(); g.rect(x - w / 2 - 10, by - 40, w + 20, 34); g.fillStyle = '#4a4e56'; g.fill(); outline(g, 4);
    },
  };
  const isBow = (w) => !!w && (w.type === 'shortbow' || w.type === 'longbow');
  window.FORGE_ART = { weapon, icon, monster, anvil, furnace, sparks, forgemaster, isBow, shade, ORE, GEM, GRIP, WOOD, PAINT, props: P, SPIRIT_ART, spiritOf };
})();
