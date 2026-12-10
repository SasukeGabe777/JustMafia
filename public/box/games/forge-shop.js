'use strict';
// JustForge's workshop on the phone: one side-view scene where every control is part of the place.
// You pick ore from the crates, work the bellows lever, pull the chain that tips the crucible, strike
// the glowing blank on the anvil, drag the tongs into the quench barrel, follow the edge on the wheel,
// carve a stave on the shaving horse, bend it in the jig, draw the bowstring to the mark, then pick
// wraps, gems and paint off the wall. The camera walks from station to station as the weapon moves on.
// The first time you meet a step the Forgemaster shows you how (a ghost hand doing it, in slow time).
// The workshop changes with what you use: stone and soot for metal, timber and shavings for bows; the
// tools you buy (bigger bellows, a brass ladle chain, a heavier hammer…) appear in the scene.
//
//   FORGE_SHOP.mount(host, api)  api: { act(msg) -> Promise, haptic(kind), toast(text), job() }
//   FORGE_SHOP.update(view)      every new phone view while the forge is open
//   FORGE_SHOP.unmount()
(function () {
  const FA = () => window.FORGE_ART;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const STATION_W = 1000;
  const STATION_OF = { smelt: 'furnace', pour: 'pour', hammer: 'anvil', quench: 'barrel', grind: 'wheel', carve: 'horse', bend: 'jig', string: 'post', fit: 'fitter', assemble: 'bench', done: 'rack' };
  const TOOL_OF = { smelt: 'bellows', pour: 'ladle', hammer: 'hammer', quench: 'tongs', grind: 'whetstone', carve: 'drawknife', bend: 'jig', string: 'wax' };
  // The props: 3D models rendered to sprites (tools/forge-art-render; credits in forge-assets/CREDITS.md).
  const SPR = {};
  const PROPS = ['anvil', 'stump', 'furnace', 'coals', 'hood', 'bellows', 'crucible', 'chain', 'trough', 'bucket', 'grindstone', 'tongs', 'ladle', 'hammer', 'mallet', 'basket', 'barrel', 'crate', 'table', 'bench', 'rack', 'torch', 'chest', 'coins', 'wall', 'wallWindow', 'shield', 'banner'];
  function loadProps() { for (const n of PROPS) if (!SPR[n]) { const im = new Image(); im.src = '/box/games/forge-assets/props/' + n + '.png'; SPR[n] = im; } }
  // Draw a prop with its base centred at (cx, by), h world units tall (keeps its aspect). o: { flipX, alpha, sy (squash) }
  function spr(g, n, cx, by, h, o = {}) {
    const im = SPR[n]; if (!im || !im.complete || !im.naturalWidth) return false;
    const w = h * im.naturalWidth / im.naturalHeight, sy = o.sy || 1;
    g.save(); if (o.alpha != null) g.globalAlpha *= o.alpha; g.translate(cx, by); if (o.flipX) g.scale(-1, 1); if (o.rot) g.rotate(o.rot);
    g.drawImage(im, -w / 2, -h * sy, w, h * sy); g.restore(); return true;
  }
  const MOLTEN = { copper: '#ffb070', bronze: '#ffd27a', iron: '#ffcf8a', steel: '#fff0b0', starsteel: '#a8d0ff', emberglass: '#ff7a9a' };
  const FLAME = { copper: [255, 140, 40], bronze: [255, 170, 50], iron: [255, 150, 40], steel: [255, 200, 90], starsteel: [90, 160, 255], emberglass: [255, 60, 120] };

  let S = null;
  function fresh() {
    return { host: null, cv: null, g: null, api: null, v: null, W: 0, H: 0, sc: 1, viewH: 1000, floor: 800, offX: 0, layKey: '', cam: 0, t: 0, last: 0, raf: 0,
      run: null, sel: { mat: null, grip: 'leather', gem: '', paint: 'natural' }, step: null, steps: [], kind: 'metal', key: '', pending: false, sp: null, fx: [], banners: [], flash: null, teach: false, teachT: 0, stamp: null, partScore: [] };
  }

  // ---------------- small drawing helpers ----------------
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function ink(g, lw = 6) { g.lineWidth = lw; g.strokeStyle = '#1a0e08'; g.lineJoin = 'round'; g.stroke(); }
  function text(g, s, x, y, px, col = '#fff', o = {}) { g.font = `${o.weight || 700} ${px}px ${o.font || "'Fredoka', sans-serif"}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; if (o.stroke) { g.lineWidth = px * 0.22; g.strokeStyle = '#1a0e08'; g.strokeText(s, x, y); } g.fillStyle = col; g.fillText(s, x, y); }
  function wall(g, ox, kind) {
    const H = S.viewH, F = S.floor;
    g.save(); g.beginPath(); g.rect(ox, 0, STATION_W, H); g.clip(); // each station paints only its own strip
    if (kind === 'bow') {
      const gr = g.createLinearGradient(0, 0, 0, F); gr.addColorStop(0, '#5a3a22'); gr.addColorStop(1, '#3a2414'); g.fillStyle = gr; g.fillRect(ox, 0, STATION_W, F);
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 5; for (let x = ox; x <= ox + STATION_W; x += 125) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, F); g.stroke(); }
      g.strokeStyle = 'rgba(255,220,170,0.06)'; g.lineWidth = 3; for (let x = ox + 30; x < ox + STATION_W; x += 125) for (let y = 40; y < F; y += 170) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y + 40, x + 10, y + 90); g.stroke(); }
      g.fillStyle = '#6a4a2a'; g.fillRect(ox, F, STATION_W, H - F); g.fillStyle = 'rgba(240,210,150,0.35)';
      for (let i = 0; i < 18; i++) { const x = ox + ((i * 137) % STATION_W), y = F + 20 + ((i * 53) % (H - F - 30)); g.beginPath(); g.ellipse(x, y, 14, 5, (i % 5) * 0.6, 0, 7); g.fill(); }
    } else {
      // stone walls (KayKit wall blocks), warm with firelight, soot near the ceiling
      const tile = 340, im = SPR.wall;
      if (im && im.complete && im.naturalWidth) { for (let y = F; y > -tile; y -= tile * 0.92) for (let x = ox - ((Math.round(y / tile) % 2) * tile) / 2; x < ox + STATION_W; x += tile) g.drawImage(im, x, y - tile, tile, tile); }
      else { g.fillStyle = '#4a4e56'; g.fillRect(ox, 0, STATION_W, F); }
      g.fillStyle = 'rgba(70,35,15,0.36)'; g.fillRect(ox, 0, STATION_W, F);
      const soot = g.createLinearGradient(0, 0, 0, F * 0.55); soot.addColorStop(0, 'rgba(10,5,2,0.62)'); soot.addColorStop(1, 'rgba(10,5,2,0)'); g.fillStyle = soot; g.fillRect(ox, 0, STATION_W, F * 0.55);
      // a wooden floor
      const fl = g.createLinearGradient(0, F, 0, H); fl.addColorStop(0, '#6a4426'); fl.addColorStop(1, '#3a2414'); g.fillStyle = fl; g.fillRect(ox, F, STATION_W, H - F);
      g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 4; for (let y = F + 60; y < H; y += 70) { g.beginPath(); g.moveTo(ox, y); g.lineTo(ox + STATION_W, y); g.stroke(); }
    }
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(ox, F - 8, STATION_W, 16);
    g.restore();
  }
  // Wall torches with a flickering pool of light, and a little set dressing per station.
  function decor(g, ox, key) {
    const F = S.floor, fl = 0.75 + 0.25 * Math.sin(S.t * 11 + ox) * Math.sin(S.t * 7.3);
    const glow = (x, y, r, a) => { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,170,70,${a})`); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); };
    const torch = (x, y = F - 1000) => { spr(g, 'torch', x, y + 240, 260); glow(x, y, 300 * fl, 0.32); };
    const P = FA().props, ground = (n, x, h, w) => { P.shadow(g, x, F, w || h * 0.9); spr(g, n, x, F + 6, h); };
    // a wall board with tools on pegs (tongs, a ladle, a spare hammer)
    const tools = (x, y, list) => { P.pegboard(g, x - 150, y, 300, 60); list.forEach((n, i) => { const px = x - 90 + i * 90; spr(g, n, px, y + 270, 250); P.peg(g, px, y + 30); }); };
    if (key === 'smelt' || key === 'carve') torch(ox + 930);
    else if (key === 'quench' || key === 'bend') torch(ox + 80);
    else if (key === 'hammer' || key === 'string') { torch(ox + 80); torch(ox + 920); }
    if (key === 'hammer') { ground('barrel', ox + 885, 210); tools(ox + 330, F - 1240, ['tongs', 'ladle']); }
    if (key === 'pour') { ground('basket', ox + 900, 190); ground('bucket', ox + 80, 160); }
    if (key === 'quench') { ground('bucket', ox + 890, 180); tools(ox + 820, F - 1000, ['hammer', 'tongs']); }
    if (key === 'grind') { ground('barrel', ox + 90, 200); ground('crate', ox + 905, 170, 190); }
    if (key === 'done') { ground('chest', ox + 150, 170, 220); spr(g, 'coins', ox + 150, F - 130, 100); spr(g, 'banner', ox + 850, F - 760, 360); }
    if (key === 'string') ground('barrel', ox + 900, 200);
  }
  // A cartoon hand (the Forgemaster's ghost hand in lessons), finger tip at (x, y).
  function hand(g, x, y, down, a = 1) {
    g.save(); g.globalAlpha = a * 0.92; g.translate(x, y); g.scale(down ? 0.92 : 1, down ? 0.92 : 1);
    g.fillStyle = '#ffe2c4'; rr(g, -22, 0, 44, 120, 20); g.fill(); ink(g, 5);
    rr(g, -16, -60, 30, 80, 15); g.fill(); ink(g, 5);
    rr(g, -60, 40, 44, 60, 20); g.fill(); ink(g, 5);
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(-4, -44, 6, 0, 7); g.fill();
    if (down) { g.strokeStyle = 'rgba(255,230,120,0.9)'; g.lineWidth = 6; g.beginPath(); g.arc(0, -64, 34, 0, 7); g.stroke(); }
    g.restore();
  }
  // The Forgemaster's lesson bubble at the top of the station.
  function bubble(g, ox, msg) {
    const x = ox + 40, y = 40, w = STATION_W - 80, lines = wrap(g, msg, w - 210, 40), h = Math.max(170, 60 + lines.length * 48);
    g.fillStyle = 'rgba(255,247,230,0.97)'; rr(g, x, y, w, h, 28); g.fill(); ink(g, 6);
    // the Forgemaster: a bald, bearded old smith (original)
    const fx = x + 95, fy = y + h / 2;
    g.fillStyle = '#e8b48a'; g.beginPath(); g.arc(fx, fy - 10, 58, 0, 7); g.fill(); ink(g, 5);
    g.fillStyle = '#e9e4dc'; g.beginPath(); g.moveTo(fx - 56, fy - 4); g.quadraticCurveTo(fx, fy + 110, fx + 56, fy - 4); g.quadraticCurveTo(fx, fy + 30, fx - 56, fy - 4); g.fill(); ink(g, 4);
    g.fillStyle = '#1a0e08'; g.beginPath(); g.arc(fx - 20, fy - 22, 7, 0, 7); g.arc(fx + 20, fy - 22, 7, 0, 7); g.fill();
    g.fillStyle = '#5a3a2a'; g.fillRect(fx - 34, fy - 40, 24, 7); g.fillRect(fx + 10, fy - 40, 24, 7);
    lines.forEach((l, i) => text(g, l, x + 185, y + h / 2 - (lines.length - 1) * 24 + i * 48, 38, '#2a1a10', { align: 'left', weight: 600 }));
  }
  function wrap(g, s, maxW, px) { g.font = `600 ${px}px 'Fredoka', sans-serif`; const out = []; let line = ''; for (const w of String(s).split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
  function sign(g, x, y, s, px = 40) { g.font = `700 ${px}px 'Fredoka', sans-serif`; const w = g.measureText(s).width + 60; g.fillStyle = '#8a5a32'; rr(g, x - w / 2, y - px, w, px * 2, 14); g.fill(); ink(g, 5); text(g, s, x, y, px, '#fff3d6'); }
  function stamp(g, x, y, score, age) {
    const k = Math.min(1, age * 4), sc = 1.6 - 0.6 * k;
    g.save(); g.translate(x, y); g.rotate(-0.12); g.scale(sc, sc); g.globalAlpha = Math.min(1, age * 5);
    const c = score >= 90 ? '#ffd23f' : score >= 70 ? '#7dff8a' : score >= 45 ? '#ffffff' : '#ff7a6a';
    g.fillStyle = 'rgba(20,12,8,0.85)'; rr(g, -190, -90, 380, 180, 30); g.fill(); g.lineWidth = 8; g.strokeStyle = c; g.stroke();
    text(g, String(score), 0, -18, 96, c, { font: "'Lilita One', sans-serif", weight: 400 });
    text(g, score >= 95 ? 'MASTERFUL!' : score >= 80 ? 'GREAT!' : score >= 60 ? 'SOLID' : score >= 35 ? 'ROUGH' : 'OUCH', 0, 54, 36, '#fff');
    g.restore();
  }

  // ---------------- mould cavities (the shape of each part) ----------------
  // Each weapon has its own mould: the cavity is that weapon's part (a dagger's leaf blade is not a
  // greatsword's, a spear head is not an axe head). type: the weapon key; unknown types fall back below.
  function partPath(g, part, cx, cy, w, h, type) {
    const L = cx - w / 2, R = cx + w / 2, T = cy - h / 2, B = cy + h / 2, X = (k) => L + w * k, Y = (k) => T + h * k;
    const poly = (pts) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b)))); g.closePath(); };
    // a rounded rect added to the current path (rr() starts a new one), so pieces of one mould join
    const rr = (g, x, y, ww, hh, r) => { g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    const MOULD = {
      dagger: { blade() { poly([[0.12, 0.42], [0.3, 0.42], [0.34, 0.3], [0.62, 0.32], [0.86, 0.5], [0.62, 0.68], [0.34, 0.7], [0.3, 0.58], [0.12, 0.58]]); } }, // a leaf blade on a short tang
      shortsword: {
        blade() { poly([[0.04, 0.44], [0.2, 0.44], [0.2, 0.3], [0.8, 0.3], [0.96, 0.5], [0.8, 0.7], [0.2, 0.7], [0.2, 0.56], [0.04, 0.56]]); },
        guard() { g.beginPath(); rr(g, X(0.44), Y(0.08), w * 0.12, h * 0.84, 18); },
      },
      longsword: {
        blade() { poly([[0.02, 0.45], [0.14, 0.45], [0.14, 0.34], [0.86, 0.36], [0.99, 0.5], [0.86, 0.64], [0.14, 0.66], [0.14, 0.55], [0.02, 0.55]]); },
        guard() { g.beginPath(); g.moveTo(X(0.47), Y(0.0)); g.quadraticCurveTo(X(0.42), Y(0.08), X(0.46), Y(0.2)); g.lineTo(X(0.46), Y(0.8)); g.quadraticCurveTo(X(0.42), Y(0.92), X(0.47), Y(1)); g.lineTo(X(0.53), Y(1)); g.quadraticCurveTo(X(0.58), Y(0.92), X(0.54), Y(0.8)); g.lineTo(X(0.54), Y(0.2)); g.quadraticCurveTo(X(0.58), Y(0.08), X(0.53), Y(0)); g.closePath(); }, // a cross with flared tips
        pommel() { g.beginPath(); g.arc(cx, cy, h * 0.38, 0, 7); g.moveTo(cx + h * 0.16, cy); g.arc(cx, cy, h * 0.16, 0, 7, true); }, // a wheel
      },
      greatsword: {
        blade() { poly([[0.0, 0.42], [0.1, 0.42], [0.1, 0.24], [0.2, 0.3], [0.88, 0.28], [1.0, 0.5], [0.88, 0.72], [0.2, 0.7], [0.1, 0.76], [0.1, 0.58], [0.0, 0.58]]); }, // wide, with a ricasso and lugs
        guard() { poly([[0.46, 0.0], [0.54, 0.0], [0.56, 0.12], [0.55, 0.88], [0.56, 1], [0.44, 1], [0.45, 0.88], [0.44, 0.12]]); },
        pommel() { const r = h * 0.42; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); }, // faceted
      },
      axe: {
        head() { g.beginPath(); g.moveTo(X(0.3), Y(0.38)); g.lineTo(X(0.52), Y(0.34)); g.quadraticCurveTo(X(0.6), Y(0.3), X(0.66), Y(0.02)); g.quadraticCurveTo(X(0.82), Y(0.5), X(0.66), Y(0.98)); g.quadraticCurveTo(X(0.6), Y(0.7), X(0.52), Y(0.66)); g.lineTo(X(0.3), Y(0.62)); g.closePath(); g.moveTo(X(0.4) + h * 0.07, cy); g.arc(X(0.4), cy, h * 0.07, 0, 7, true); }, // a bearded crescent with the eye
        haft() { g.beginPath(); g.moveTo(X(0.03), Y(0.4)); g.quadraticCurveTo(X(0.5), Y(0.34), X(0.97), Y(0.36)); g.lineTo(X(0.97), Y(0.64)); g.quadraticCurveTo(X(0.5), Y(0.66), X(0.03), Y(0.6)); g.closePath(); },
      },
      spear: {
        head() { g.beginPath(); g.moveTo(X(0.1), Y(0.42)); g.lineTo(X(0.36), Y(0.4)); g.quadraticCurveTo(X(0.58), Y(0.06), X(0.94), Y(0.5)); g.quadraticCurveTo(X(0.58), Y(0.94), X(0.36), Y(0.6)); g.lineTo(X(0.1), Y(0.58)); g.closePath(); }, // a leaf head on its socket
        shaft() { g.beginPath(); rr(g, X(0.0), Y(0.42), w, h * 0.16, 12); },
      },
      mace: {
        head() { const r1 = h * 0.47, r0 = h * 0.2; g.beginPath(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, r = i % 2 ? r0 : r1; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); }, // six flanges
        handle() { g.beginPath(); rr(g, X(0.08), Y(0.4), w * 0.84, h * 0.2, 10); for (let i = 1; i < 6; i++) rr(g, X(0.08 + i * 0.13), Y(0.33), w * 0.035, h * 0.34, 6); }, // ribbed
      },
      warhammer: {
        head() { g.beginPath(); rr(g, X(0.3), Y(0.08), w * 0.4, h * 0.84, 10); rr(g, X(0.2), Y(0.2), w * 0.12, h * 0.6, 8); }, // the block and its striking face
        spike() { g.beginPath(); g.moveTo(X(0.22), Y(0.3)); g.quadraticCurveTo(X(0.6), Y(0.2), X(0.9), Y(0.78)); g.quadraticCurveTo(X(0.55), Y(0.52), X(0.22), Y(0.7)); g.closePath(); }, // the curved beak
        handle() { g.beginPath(); rr(g, X(0.02), Y(0.4), w * 0.96, h * 0.2, 10); rr(g, X(0.02), Y(0.34), w * 0.2, h * 0.32, 10); }, // with a leather-wrapped grip
      },
    };
    const own = MOULD[type] && MOULD[type][part];
    if (own) { own(); return; }
    g.beginPath();
    if (part === 'blade') { g.moveTo(cx - w / 2, cy - h * 0.28); g.lineTo(cx + w * 0.34, cy - h * 0.28); g.lineTo(cx + w / 2, cy); g.lineTo(cx + w * 0.34, cy + h * 0.28); g.lineTo(cx - w / 2, cy + h * 0.28); g.closePath(); }
    else if (part === 'guard') { rr(g, cx - w * 0.12, cy - h / 2, w * 0.24, h, 14); }
    else if (part === 'pommel') { g.arc(cx, cy, h * 0.42, 0, 7); }
    else if (part === 'head') { g.moveTo(cx - w * 0.22, cy - h * 0.2); g.quadraticCurveTo(cx - w * 0.05, cy - h * 0.6, cx + w * 0.25, cy - h * 0.5); g.quadraticCurveTo(cx + w * 0.4, cy, cx + w * 0.25, cy + h * 0.5); g.quadraticCurveTo(cx - w * 0.05, cy + h * 0.6, cx - w * 0.22, cy + h * 0.2); g.closePath(); }
    else if (part === 'spike') { g.moveTo(cx - w * 0.2, cy - h * 0.3); g.lineTo(cx + w * 0.3, cy); g.lineTo(cx - w * 0.2, cy + h * 0.3); g.closePath(); }
    else { rr(g, cx - w / 2, cy - h * 0.13, w, h * 0.26, 10); } // haft, shaft, handle
  }

  // ---------------- the stations ----------------
  // Each: draw(g, ox), down(x, y), move(x, y), up(), and teach: { say, hand(t) -> [x, y, down] } (x relative to the station).
  const ST = {};

  // Material crates (ore or wood): tap one to pick it; the next step begins.
  function crates(g, ox, kind) {
    // Real crates on a shelf, each heaped with its ore (or a bundle of planks), and a parchment tag.
    // The store: a shelf unit on the wall, two shelves of open crates, each with a tag on its front.
    const v = S.v, mats = kind === 'bow' ? v.woods : v.ores, keys = Object.keys(mats), F = S.floor, P = FA().props, rows = [F - 1000, F - 650];
    g.save(); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(ox + 48, F - 1312, 920, 700); g.restore();
    P.planks(g, ox + 36, F - 1324, 928, 690, 6, '#6a4426');
    for (const by of rows) { g.beginPath(); g.rect(ox + 24, by, 952, 30); g.fillStyle = '#8a5a32'; g.fill(); ink(g, 5); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(ox + 28, by + 4, 944, 6); }
    keys.forEach((k, i) => {
      const m = mats[k], cx = ox + 180 + (i % 3) * 320, by = rows[Math.floor(i / 3)] || rows[1], locked = m.cost > 0 && !v.shopOpen, ok = !locked && m.cost <= v.me.coins, on = S.sel.mat === k;
      g.save(); if (!ok) g.globalAlpha = 0.55;
      if (on) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(cx, by - 120, 0, cx, by - 120, 200); gr.addColorStop(0, 'rgba(255,210,80,0.55)'); gr.addColorStop(1, 'rgba(255,210,80,0)'); g.fillStyle = gr; g.fillRect(cx - 200, by - 320, 400, 400); g.restore(); }
      P.heap(g, cx, by - 130, 200, m.color, kind === 'bow');
      P.crate(g, cx, by, 230, 140);
      // the tag, nailed to the crate's front
      g.fillStyle = '#f2e2bc'; rr(g, cx - 96, by - 122, 192, 104, 10); g.fill(); ink(g, 4);
      g.fillStyle = '#3a3e44'; g.beginPath(); g.arc(cx, by - 112, 5, 0, 7); g.fill();
      text(g, m.name, cx, by - 86, 32, '#3a2414', { weight: 800 });
      text(g, locked ? '🔒 Order 3' : m.cost ? '🪙 ' + m.cost : 'FREE', cx, by - 46, 28, locked ? '#6a5a4a' : m.cost ? '#8a5a08' : '#2f7a3a', { weight: 800 });
      if (on) { g.lineWidth = 10; g.strokeStyle = '#ffd23f'; rr(g, cx - 140, by - 300, 280, 312, 18); g.stroke(); }
      g.restore();
      // the material a fair squad brings to this wave: anything weaker makes the fight harder
      if (!locked && v.fair && k === v.fair[kind === 'bow' ? 'wood' : 'ore']) { g.fillStyle = '#2f7a3a'; rr(g, cx - 92, by - 330, 184, 48, 24); g.fill(); ink(g, 4); text(g, '⚔️ Fair fight', cx, by - 306, 26, '#eaffea', { weight: 800 }); }
      S.hits.push({ x: cx - 150, y: by - 310, w: 300, h: 330, fn: () => pickMat(k, m) });
    });
  }
  function pickMat(k, m) {
    if (S.run || S.pending) return;
    if (m.cost > 0 && !S.v.shopOpen) { S.api.toast('🔒 Better materials come with the shop, from the third order.'); S.api.haptic('error'); return; }
    if (m.cost > S.v.me.coins) { S.api.toast('Not enough coins for ' + m.name + '.'); S.api.haptic('error'); return; }
    S.sel.mat = k; S.api.haptic('select');
    begin({ mat: k });
  }

  // 🔥 Smelt: the furnace, a thermometer and the bellows lever.
  ST.furnace = {
    teach: { say: 'First, tap a crate of ore. Then grab the bellows lever and pump it UP and DOWN. Keep the needle inside the glowing band!', hand(t) { if (!S.v.me.cur.mat && !S.run) return [180, S.floor - 1060 + Math.sin(t * 6) * 8, Math.sin(t * 6) > 0.6]; const k = (Math.sin(t * 3) + 1) / 2; return [910, S.floor - 520 + k * 230, true]; } },
    init(r) { r.heat = 0.25; r.band = 0.55; r.inBand = 0; r.total = 0; r.half = 0.095 * S.v.zone * (S.v.me.cur.learn ? 1.3 : 1) * (1 + 0.2 * tool()); r.ph = Math.random() * 6; r.lever = 0; r.started = 0; },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'smelt' ? S.run : null, mat = S.v.me.cur.mat || S.sel.mat;
      const heat = r ? r.heat : 0.3, fc = FLAME[mat] || FLAME.copper;
      // the brick forge: its fire burns the ore's colour, as big as the heat
      const fx0 = ox + 420, fire = 0.3 + heat * 0.7;
      FA().props.furnace(g, fx0, F, 560, 540, S.t, fire, fc);
      if (r && Math.random() < 0.25 * fire) S.sp.spawn(fx0 + (Math.random() - 0.5) * 160, F - 300, 1, 0.5);
      if (!S.v.me.cur.mat && !r) { crates(g, ox, 'metal'); S.hint = 'Tap a crate to pick your ore'; return; }
      // thermometer on the wall
      const tx = ox + 70, ty = F - 1000, th = 640;
      g.fillStyle = '#e8e0d0'; rr(g, tx - 34, ty - 20, 68, th + 40, 30); g.fill(); ink(g, 6);
      const gr = g.createLinearGradient(0, ty + th, 0, ty); gr.addColorStop(0, '#3a4a8a'); gr.addColorStop(0.55, '#ff8a2a'); gr.addColorStop(1, '#fff3c0'); g.fillStyle = gr; g.fillRect(tx - 20, ty, 40, th);
      if (r) {
        const bt = ty + th * (1 - r.band - r.half), on = Math.abs(r.heat - r.band) <= r.half;
        g.fillStyle = on ? 'rgba(125,255,138,0.35)' : 'rgba(255,255,255,0.25)'; g.fillRect(tx - 50, bt, 100, th * r.half * 2);
        g.lineWidth = 6; g.strokeStyle = on ? '#7dff8a' : '#fff'; g.strokeRect(tx - 50, bt, 100, th * r.half * 2);
        const ny = ty + th * (1 - r.heat); g.fillStyle = '#c0283c'; g.beginPath(); g.moveTo(tx + 60, ny); g.lineTo(tx + 100, ny - 20); g.lineTo(tx + 100, ny + 20); g.closePath(); g.fill(); ink(g, 4);
        if (on && Math.random() < 0.4) S.sp.spawn(ox + 420, F - 300, 2, 0.7);
      }
      // the bellows (a leather bag, bigger with upgrades), squashed by its lever
      const lv = tool(), bx = ox + 800, squash = r ? 0.25 + 0.75 * (1 - r.lever) : 1, bw = 330 + lv * 20;
      const [hx, hy] = FA().props.bellows(g, bx, F, bw, 190 + lv * 16, squash);
      if (lv >= 2) { g.strokeStyle = lv >= 3 ? '#ffd23f' : '#c99a3e'; g.lineWidth = 10; g.beginPath(); g.moveTo(bx - bw * 0.3, F - 70); g.lineTo(bx + bw * 0.4, F - 74); g.stroke(); }
      const lx = bx + 110, ly = lerp(F - 520, F - 290, r ? r.lever : 0);
      g.strokeStyle = '#2a1a10'; g.lineWidth = 30; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx, hy); g.lineTo(lx, ly); g.stroke();
      g.strokeStyle = '#7a5230'; g.lineWidth = 20; g.stroke(); g.lineCap = 'butt';
      g.fillStyle = '#3a3e44'; g.beginPath(); g.arc(lx, ly, 50, 0, 7); g.fill(); ink(g, 6); g.fillStyle = '#c0283c'; g.beginPath(); g.arc(lx, ly, 28, 0, 7); g.fill();
      if (!r && S.v.me.cur.mat) { const p = 0.5 + 0.5 * Math.sin(S.t * 5); g.strokeStyle = `rgba(255,220,90,${p})`; g.lineWidth = 8; g.beginPath(); g.arc(lx, ly, 70 + p * 12, 0, 7); g.stroke(); }
      S.hint = !S.v.me.cur.mat && !r ? 'Tap a crate to pick your ore' : !r ? 'Grab the lever and pump!' : r.heat > r.band + r.half ? 'Too hot: stop pumping, let it cool' : r.heat < r.band - r.half ? 'Pump more!' : 'Keep the needle in the green band';
      if (r) { S.meter(r.total ? r.inBand / r.total : 1); }
    },
    down(x, y) { if (!S.run && S.v.me.cur.mat && !S.pending) begin({}); if (S.run) { S.run.drag = y; } },
    move(x, y) {
      const r = S.run; if (!r || r.drag == null) return;
      const F = S.floor, nl = clamp((y - (F - 520)) / 230, 0, 1), d = nl - r.lever;
      if (d > 0) { r.heat = clamp(r.heat + d * 0.2, 0, 1); if (!r.started) r.started = S.t; if (d > 0.08) S.api.haptic('tap'); }
      r.lever = nl;
    },
    up() { if (S.run) S.run.drag = null; },
    tick(r, dt) {
      if (r.drag == null) r.lever = Math.max(0, r.lever - dt * 3);
      // the band drifts slowly; the fire cools by itself, and faster the hotter it is, so stop pumping to
      // bring it down (an overshoot can always be fixed)
      r.band = 0.52 + Math.sin(S.t * 0.45 + r.ph) * 0.16 + Math.sin(S.t * 1.1 + r.ph * 2) * 0.025;
      r.heat = clamp(r.heat - dt * (0.1 + 0.3 * r.heat), 0, 1);
      if (r.started) { r.total += dt; const off = Math.abs(r.heat - r.band); r.inBand += dt * (off <= r.half ? 1 : Math.max(0, 1 - (off - r.half) / 0.1)); if (S.t - r.started >= 7) finish(Math.round(100 * r.inBand / Math.max(0.01, r.total))); }
    },
  };

  // 🫗 Pour: a chain over a pulley tips the crucible; the mould is cut in the shape of the part. The skill is a
  // SMOOTH pour: the metal's flow follows the chain with a lag, and must stay in the green band of the FLOW
  // gauge (the band drifts) until the mould is full. Too hard splashes; stopping half-way leaves a cold shut.
  const POUR_FILL = 0.24, FLOW_X = 30, FLOW_W = 64, FLOW_TOP = -1230, FLOW_H = 760;
  ST.pour = {
    teach: { say: 'Pull the chain ring DOWN to tip the crucible. Keep the FLOW needle (left wall) inside the green band, smoothly, until the mould is full. Don’t stop half-way!', hand(t) { const k = clamp(Math.sin(t * 1.2) * 1.2, 0, 1); return [720, S.floor - 900 + k * 320, true]; } },
    init(r) { const W = curW(); r.part = W.parts[(S.v.me.cur.pours || 0)] || W.parts[0]; r.vol = 0; r.pull = 0; r.flow = 0; r.poured = false; r.ph = Math.random() * 6; r.q = 0; r.qt = 0; r.stops = 0; r.gap = 0; r.splash = 0;
      r.half = 0.11 * Math.sqrt(S.v.zone) * (1 + 0.15 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.lag = 2.6 + tool() * 0.5; },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'pour' ? S.run : null, mat = S.v.me.cur.mat || 'copper', W = curW();
      const part = r ? r.part : W.parts[(S.v.me.cur.pours || 0)] || W.parts[0];
      const lv = tool(), chainCol = lv >= 2 ? '#e0b84a' : '#8d97a2';
      // a beam and an iron pulley; the crucible (a black cauldron) hangs from the left chain, and you pull
      // the right chain's ring to tip it
      const beam = F - 1330; g.fillStyle = '#5a3a22'; g.fillRect(ox, beam, STATION_W, 70); ink(g, 6); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(ox, beam + 10, STATION_W, 10);
      const px = ox + 560, py = beam + 160; g.fillStyle = '#4a4e56'; g.beginPath(); g.arc(px, py, 70, 0, 7); g.fill(); ink(g, 6); g.strokeStyle = '#2a2e34'; g.lineWidth = 10; for (let i = 0; i < 6; i++) { const a = i * 1.047 + S.pulleyA; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * 60, py + Math.sin(a) * 60); g.stroke(); } g.fillStyle = '#2a2e34'; g.beginPath(); g.arc(px, py, 18, 0, 7); g.fill();
      g.fillStyle = '#3a3e44'; g.fillRect(px - 10, beam + 70, 20, 90);
      const pull = r ? r.pull : 0, tilt = pull * 1.15; S.pulleyA = (S.pulleyA || 0) * 0.9 + pull * 2.5 * 0.1;
      const cx = ox + 380, cy = F - 760, hy = F - 900 + pull * 320;
      chain(g, px - 70, py, cx + 20 * Math.cos(tilt) - 215 * Math.sin(tilt), cy - 20 * Math.sin(tilt) - 215 * Math.cos(tilt), chainCol); chain(g, px + 70, py, ox + 720, hy - 56, chainCol);
      g.lineWidth = 20; g.strokeStyle = '#1a0e08'; g.beginPath(); g.arc(ox + 720, hy, 48, 0, 7); g.stroke(); g.lineWidth = 12; g.strokeStyle = lv >= 2 ? '#e0b84a' : '#9aa3ad'; g.stroke();
      if (!r) { const p = 0.5 + 0.5 * Math.sin(S.t * 5); g.strokeStyle = `rgba(255,220,90,${p})`; g.lineWidth = 8; g.beginPath(); g.arc(ox + 720, hy, 78 + p * 10, 0, 7); g.stroke(); }
      g.save(); g.translate(cx, cy); g.rotate(-tilt);
      g.strokeStyle = '#1a0e08'; g.lineWidth = 16; g.beginPath(); g.moveTo(-112, -112); g.quadraticCurveTo(-60, -230, 20, -215); g.quadraticCurveTo(90, -205, 112, -112); g.stroke(); // the bail it hangs by
      g.strokeStyle = chainCol; g.lineWidth = 9; g.stroke();
      spr(g, 'crucible', 0, 100, 250);
      g.fillStyle = MOLTEN[mat] || '#ffb070'; g.beginPath(); g.ellipse(0, -118, 92, 18, 0, 0, 7); g.fill();
      g.save(); g.globalCompositeOperation = 'lighter'; const mg = g.createRadialGradient(0, -118, 0, 0, -118, 160); mg.addColorStop(0, 'rgba(255,170,60,0.5)'); mg.addColorStop(1, 'rgba(255,100,0,0)'); g.fillStyle = mg; g.fillRect(-160, -280, 320, 320); g.restore();
      g.restore();
      // the mould: a sand box on the KayKit table, the cavity cut in the shape of the part
      const mx = ox + 140, my = F - 330, mw = 720, mh = 220;
      FA().props.shadow(g, ox + 500, F, 600); spr(g, 'table', ox + 500, F + 10, 330);
      g.fillStyle = '#6a4a30'; rr(g, mx - 24, my - 24, mw + 48, mh + 48, 14); g.fill(); ink(g, 6);
      const sand = g.createLinearGradient(0, my, 0, my + mh); sand.addColorStop(0, '#dcc49a'); sand.addColorStop(1, '#b89a6a'); g.fillStyle = sand; g.fillRect(mx, my, mw, mh);
      const ccx = mx + mw / 2, ccy = my + mh / 2;
      g.save(); partPath(g, part, ccx, ccy, 600, 200, W.key); g.fillStyle = '#3a2a1a'; g.fill(); g.clip();
      const fill = r ? Math.min(1.15, r.vol) : 0, top = ccy + 100 - 200 * Math.min(1, fill);
      const gr = g.createLinearGradient(0, top, 0, ccy + 100); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.25, MOLTEN[mat] || '#ffb070'); gr.addColorStop(1, '#c2410f');
      g.fillStyle = gr; g.fillRect(mx, top, mw, ccy + 100 - top + 4);
      g.restore(); partPath(g, part, ccx, ccy, 600, 200, W.key); ink(g, 6);
      // the mould's name, stamped into the sand: every weapon has its own
      text(g, `${W.name.toUpperCase()} · ${part.toUpperCase()}`, ccx, my + mh + 4, 26, 'rgba(70,45,20,0.75)', { weight: 800 });
      // how full the mould is
      if (r && r.poured) text(g, `${Math.min(100, Math.round(r.vol * 100))}% full`, ccx, my - 50, 40, '#fff3d6', { stroke: true, font: "'Lilita One', sans-serif", weight: 400 });
      // the FLOW gauge on the left wall: the green band drifts; the needle is how fast the metal runs
      { const gx = ox + FLOW_X, gt = F + FLOW_TOP, band = r ? pourBand(r) : 0.55, half = r ? r.half : 0.11;
        FA().props.pegboard(g, gx - 16, gt - 70, FLOW_W + 32, FLOW_H + 100);
        text(g, 'FLOW', gx + FLOW_W / 2, gt - 36, 30, '#fff3d6', { weight: 800 });
        g.fillStyle = '#1e2a36'; g.fillRect(gx, gt, FLOW_W, FLOW_H);
        const yOf = (v) => gt + FLOW_H * (1 - v);
        g.fillStyle = 'rgba(255,90,70,0.35)'; g.fillRect(gx, gt, FLOW_W, yOf(band + half) - gt);
        g.fillStyle = 'rgba(125,255,138,0.45)'; g.fillRect(gx, yOf(band + half), FLOW_W, FLOW_H * half * 2);
        g.strokeStyle = '#7dff8a'; g.lineWidth = 6; g.strokeRect(gx - 4, yOf(band + half), FLOW_W + 8, FLOW_H * half * 2);
        g.strokeStyle = '#1a0e08'; g.lineWidth = 6; g.strokeRect(gx, gt, FLOW_W, FLOW_H);
        if (r) { const ny = yOf(clamp(r.flow, 0, 1)), ok = Math.abs(r.flow - band) <= half; g.fillStyle = ok ? '#7dff8a' : '#ffffff'; g.beginPath(); g.moveTo(gx + FLOW_W + 6, ny); g.lineTo(gx + FLOW_W + 40, ny - 20); g.lineTo(gx + FLOW_W + 40, ny + 20); g.closePath(); g.fill(); ink(g, 4); g.fillRect(gx, ny - 4, FLOW_W, 8); } }
      // the pour cup (sprue): a funnel cut into the mould's top, right under the crucible's lip, with a
      // channel down into the cavity
      const cupX = cx - 140, cupY = my - 24;
      g.fillStyle = '#6a4a30'; g.beginPath(); g.moveTo(cupX - 58, cupY - 60); g.lineTo(cupX + 58, cupY - 60); g.lineTo(cupX + 22, cupY + 4); g.lineTo(cupX - 22, cupY + 4); g.closePath(); g.fill(); ink(g, 6);
      g.fillStyle = '#2a1c10'; g.beginPath(); g.ellipse(cupX, cupY - 60, 52, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#3a2a1a'; g.fillRect(cupX - 14, cupY, 28, 24 + mh * 0.2); // the channel
      // the stream: it leaves the crucible's lip (the rim's low edge as it tips) and falls into the cup
      if (r && r.flow > 0.01) {
        const c = Math.cos(tilt), s = Math.sin(tilt), lx = -100, ly = -118;
        const sx = cx + lx * c + ly * s, sy = cy - lx * s + ly * c, ex = cupX, ey = cupY - 56;
        const col = MOLTEN[mat] || '#ffb070', wob = Math.sin(S.t * 40) * 2;
        g.save(); g.lineCap = 'round';
        g.strokeStyle = col; g.lineWidth = 8 + r.flow * 26 + wob;
        g.beginPath(); g.moveTo(sx, sy); g.bezierCurveTo(sx - 30, sy + 20, ex, sy + (ey - sy) * 0.3, ex, ey); g.stroke();
        g.strokeStyle = 'rgba(255,250,210,0.85)'; g.lineWidth = Math.max(3, (8 + r.flow * 26) * 0.3); g.stroke();
        g.globalCompositeOperation = 'lighter'; const sg = g.createRadialGradient(ex, ey, 0, ex, ey, 90); sg.addColorStop(0, 'rgba(255,170,60,0.55)'); sg.addColorStop(1, 'rgba(255,100,0,0)'); g.fillStyle = sg; g.fillRect(ex - 90, ey - 90, 180, 180);
        g.restore();
        g.fillStyle = col; g.beginPath(); g.ellipse(cupX, cupY - 60, 48, 10, 0, 0, 7); g.fill(); // the cup brims with metal
        g.fillStyle = col; g.fillRect(cupX - 10, cupY, 20, 24 + mh * 0.2);
        if (Math.random() < 0.5) S.sp.spawn(ex, ey, 2, 0.5);
      }
      if (r && r.splash > 0.05) { g.fillStyle = MOLTEN[mat] || '#ffb070'; g.beginPath(); g.ellipse(mx + mw + 30, my + mh + 10, 40 + Math.min(1, r.splash) * 120, 16, 0, 0, 7); g.fill(); } // splashed metal on the table
      const ofText = W.parts.length > 1 ? `Mould ${((r && r.n) || (S.v.me.cur.pours || 0)) + 1}/${W.parts.length}, the ${part}` : `The ${part}`;
      S.hint = !r ? `${ofText}: pull the ring` : !r.poured ? 'Pull down to pour' : r.flow > pourBand(r) + r.half ? 'Too fast: ease off!' : r.flow < pourBand(r) - r.half ? (r.flow < 0.05 ? 'Don’t stop: keep it flowing!' : 'Faster!') : 'Smooth… keep it in the green';
      if (r) S.meter(r.qt ? r.q / r.qt - r.stops * 0.12 : 1);
    },
    down(x, y) { const hy = S.floor - 900 + (S.run ? S.run.pull : 0) * 320; if (Math.hypot(x - (S.ox + 720), y - hy) > 170) return; if (!S.run && !S.pending) begin({}); if (S.run) S.run.drag = y - S.run.pull * 320; },
    move(x, y) { const r = S.run; if (!r || r.drag == null || r.relAt) return; r.pull = clamp((y - r.drag) / 320, 0, 1); },
    up() { const r = S.run; if (r) r.drag = null; },
    tick(r, dt) {
      if (r.drag == null) r.pull = Math.max(0, r.pull - dt * 2.5);
      // the metal catches up with the tilt (a lag), so jerky pulls overshoot and stall
      const want = clamp((r.pull - 0.15) * 1.25, 0, 1); r.flow += (want - r.flow) * Math.min(1, dt * r.lag);
      if (r.flow > 0.02) { r.vol += r.flow * POUR_FILL * dt; r.poured = true; if (Math.random() < 0.15) S.api.haptic('tap'); }
      if (r.poured) {
        const band = pourBand(r), off = Math.abs(r.flow - band);
        r.q += (off <= r.half ? 1 : Math.max(0, 1 - (off - r.half) / 0.18)) * dt; r.qt += dt;
        if (r.flow < 0.05) { r.gap += dt; if (r.gap > 0.45 && !r.gapped) { r.stops++; r.gapped = true; S.fx.push({ txt: 'COLD SHUT!', x: S.ox + 500, y: S.floor - 520, t: S.t, c: '#9ad0ff' }); S.api.haptic('error'); } }
        else { r.gap = 0; r.gapped = false; }
        if (r.flow > band + r.half + 0.12) { r.splash += dt; if (Math.random() < 0.3) S.sp.spawn(S.ox + 360, S.floor - 420, 3, 0.8); }
      }
      if (r.vol >= 1) { // full: the score is how smooth it was
        const smooth = r.qt ? r.q / r.qt : 0;
        finish(Math.round(clamp(smooth * 100 - r.stops * 12 - Math.min(20, r.splash * 10), 0, 100)));
      }
      if (S.t - r.at > 26) finish(r.poured ? Math.round(clamp((r.qt ? r.q / r.qt : 0) * 100 * r.vol - 20, 0, 60)) : 0);
    },
  };
  // where the green band sits now: it drifts, slowly, so the pour can't be set and forgotten
  const pourBand = (r) => 0.52 + 0.14 * Math.sin((S.t - r.at) * 0.8 + r.ph) + 0.05 * Math.sin((S.t - r.at) * 2.1 + r.ph * 2);
  function chain(g, x1, y1, x2, y2, col) {
    const n = Math.max(3, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34));
    for (let i = 0; i < n; i++) { const k = i / n, x = lerp(x1, x2, k), y = lerp(y1, y2, k); g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); g.ellipse(x, y, i % 2 ? 8 : 14, i % 2 ? 18 : 12, 0, 0, 7); g.stroke(); }
  }

  // 🔨 Hammer: the blank glows on the anvil; strike each spot as its ring closes.
  const ANVIL_Y = () => S.floor - 548; // the blank's centre line, on the anvil's face
  ST.anvil = {
    teach: { say: 'Tap the glowing spot on the blade JUST as the shrinking ring reaches it. Every good strike shapes the metal!', hand(t) { const k = (t % 1.6) / 1.6; return [520, ANVIL_Y() + 70, k > 0.62 && k < 0.75]; } },
    init(r) {
      const n = 5 + Math.min(5, S.v.tier || 0); r.spots = []; r.i = 0; r.scores = []; r.next = 0.8; r.win = 0.14 * S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.dur = (1.02 - Math.min(0.32, (S.v.tier || 0) * 0.05)) * (S.v.me.cur.learn ? 1.25 : 1); r.swing = 0; r.sx = 0; r.sy = 0;
      for (let k = 0; k < n; k++) r.spots.push({ x: 240 + Math.random() * 520, y: -30 + Math.random() * 60, at: null });
    },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'hammer' ? S.run : null, mat = S.v.me.cur.mat || 'iron';
      // the anvil on its log; the blank lies on the anvil's face
      FA().props.stump(g, ox + 500, F, 300, 230);
      spr(g, 'anvil', ox + 500, F - 236, 290);
      const by = ANVIL_Y(), done = r ? r.i / r.spots.length : 0;
      g.save(); g.globalCompositeOperation = 'lighter'; const hg = g.createRadialGradient(ox + 500, by, 0, ox + 500, by, 420); hg.addColorStop(0, `rgba(255,150,50,${0.35 - done * 0.15})`); hg.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = hg; g.fillRect(ox, by - 420, STATION_W, 840); g.restore();
      FA().weapon(g, { type: curW().key, mat, grip: 'leather' }, ox + 130, by, 740, 0, { hot: 0.85 - done * 0.3, stage: done < 0.5 ? 'cast' : null, scores: workScores() });
      S.hint = !r ? 'Tap the hot blade to start' : 'Tap as the ring reaches the spot';
      if (r) {
        const cur = r.spots[r.i];
        if (cur && cur.at != null) {
          const k = (S.t - cur.at) / r.dur, x = ox + cur.x, y = by + cur.y, rad = 34;
          g.fillStyle = 'rgba(255,240,170,0.9)'; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(x, y, rad * (1 + 2.8 * Math.max(0, 1 - k)), 0, 7); g.stroke();
          g.strokeStyle = 'rgba(125,255,138,0.9)'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, rad * (1 + 2.8 * r.win), 0, 7); g.stroke();
        }
        text(g, `Strike ${Math.min(r.i + 1, r.spots.length)} of ${r.spots.length}`, ox + 500, F - 760, 44, '#ffd23f', { stroke: true });
        S.meter(r.scores.length ? r.scores.reduce((a, b) => a + b, 0) / r.scores.length / 100 : 1);
      }
      // the hammer (heavier with upgrades): it leans on the log until you start; then it hovers over the next
      // spot and its head swings down onto each one you strike
      const lv = tool(), hh = 300 + lv * 26, nm = lv >= 2 ? 'hammer' : 'mallet';
      if (!r) { FA().props.shadow(g, ox + 720, F, 120); g.save(); g.translate(ox + 700, F + 4); g.rotate(0.3); spr(g, nm, 0, 0, hh); g.restore(); return; }
      const nx = r.spots[Math.min(r.i, r.spots.length - 1)], sw = r.swing, last = sw > 0.05 && r.sx, aimX = last ? ox + r.sx + 160 : ox + (nx ? nx.x : 500), aimY = by + (last ? r.sy : nx ? nx.y : 0);
      // held by its handle end (off to the right): raised head-up, then swung down so the head lands on the spot
      g.save(); g.translate(aimX + hh * 0.86, aimY - 46); g.rotate(lerp(-0.25, -Math.PI / 2 + 0.05, sw)); spr(g, nm, 0, 0, hh); g.restore();
    },
    down() {
      if (!S.run && !S.pending) { begin({}); return; }
      const r = S.run; if (!r || r.step !== 'hammer') return;
      const cur = r.spots[r.i]; if (!cur || cur.at == null) return;
      const k = (S.t - cur.at) / r.dur, off = Math.abs(1 - k);
      const sc = off <= r.win ? Math.round(100 - 40 * (off / r.win)) : Math.max(0, Math.round(40 - (off - r.win) * 120));
      r.scores.push(sc); r.swing = 1; r.sx = cur.x - 160; r.sy = cur.y;
      S.sp.spawn(S.ox + cur.x, ANVIL_Y() + cur.y, sc > 80 ? 26 : 10, sc > 80 ? 1.3 : 0.7);
      S.fx.push({ x: S.ox + cur.x, y: ANVIL_Y() - 90 + cur.y, t: S.t, txt: sc >= 92 ? 'PERFECT!' : sc >= 70 ? 'GOOD' : sc >= 40 ? 'OK' : 'MISS', c: sc >= 92 ? '#ffe066' : sc >= 70 ? '#7dff8a' : sc >= 40 ? '#fff' : '#ff6a6a' });
      S.api.haptic(sc >= 70 ? 'tap' : 'error'); S.shake = 0.15; r.i++; r.next = S.t - r.at + 0.35;
    },
    tick(r, dt) {
      r.swing = Math.max(0, r.swing - dt * 5);
      const cur = r.spots[r.i];
      if (cur && cur.at == null && S.t - r.at >= r.next) cur.at = S.t;
      if (cur && cur.at != null && (S.t - cur.at) / r.dur > 1 + r.win) { r.scores.push(0); r.i++; r.next = S.t - r.at + 0.35; S.fx.push({ x: S.ox + cur.x, y: ANVIL_Y() - 90, t: S.t, txt: 'MISS', c: '#ff6a6a' }); S.api.haptic('error'); }
      if (r.i >= r.spots.length) finish(Math.round(r.scores.reduce((a, b) => a + b, 0) / r.scores.length));
    },
  };

  // 🌊 Quench: tap to dip the hot blade into the tub, let it soak, tap again to pull it out. The soak gauge
  // fills while it is under: pull inside the green band. Too soon and it stays soft; too long and it goes
  // brittle. The gauge speeds up and slows down a little, so watch it rather than count.
  const GLOW = [[255, 255, 235], [255, 236, 120], [255, 160, 40], [214, 50, 30], [130, 30, 20], [70, 60, 60]];
  const glowAt = (k) => { k = clamp(k, 0, 0.9999) * (GLOW.length - 1); const i = Math.floor(k), f = k - i, a = GLOW[i], b = GLOW[i + 1]; return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(',')})`; };
  const QUENCH_REST = () => S.floor - 850; // where the tongs hold the blade above the tub
  const QUENCH_HEAT = 1.2; // seconds to pull it from the fire first
  const soakFill = (r) => { if (r.in == null) return 0; const s = (r.out != null ? r.out : S.t) - r.in; return s / r.span + 0.035 * Math.sin(s * 3.1 + r.ph); };
  ST.barrel = {
    teach: { say: 'TAP to dip the hot blade into the water. Watch the SOAK gauge fill, and TAP again to pull it out inside the green band!', hand(t) { const k = t % 3.2; return [500, S.floor - 420, (k > 0.4 && k < 0.6) || (k > 2.2 && k < 2.4)]; } },
    init(r) {
      const learn = S.v.me.cur.learn ? 1.3 : 1;
      r.span = 2.6 + Math.random() * 1.4; // seconds to fill the gauge
      r.target = 0.55 + (Math.random() - 0.5) * 0.24;
      r.half = 0.06 * (1 + 0.25 * tool()) * Math.sqrt(S.v.zone) * learn;
      r.ph = Math.random() * 6; r.in = null; r.out = null; r.y = QUENCH_REST();
    },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'quench' ? S.run : null;
      // the soak gauge on the wall
      const sx = ox + 100, sw = 800, sy = F - 1250;
      FA().props.pegboard(g, sx - 30, sy - 40, sw + 60, 150);
      g.fillStyle = '#1e2a36'; g.fillRect(sx, sy, sw, 70);
      const fill = r ? clamp(soakFill(r), 0, 1) : 0;
      if (r) {
        g.fillStyle = 'rgba(125,255,138,0.35)'; g.fillRect(sx + sw * (r.target - r.half), sy, sw * r.half * 2, 70);
        const gr = g.createLinearGradient(sx, 0, sx + sw, 0); gr.addColorStop(0, '#4aa0ff'); gr.addColorStop(r.target, '#7dff8a'); gr.addColorStop(1, '#ff5a4a');
        g.fillStyle = gr; g.fillRect(sx, sy + 18, sw * fill, 34);
        g.strokeStyle = '#7dff8a'; g.lineWidth = 10; g.strokeRect(sx + sw * (r.target - r.half), sy - 14, sw * r.half * 2, 98);
        const px = sx + sw * fill; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(px, sy + 80); g.lineTo(px - 20, sy + 120); g.lineTo(px + 20, sy + 120); g.closePath(); g.fill(); ink(g, 4);
      }
      g.strokeStyle = '#1a0e08'; g.lineWidth = 6; g.strokeRect(sx, sy, sw, 70);
      text(g, 'SOFT', sx + 60, sy + 150, 34, '#9ad0ff'); text(g, 'BRITTLE', sx + sw - 90, sy + 150, 34, '#ff9a8a');
      S.hint = !r ? 'Touch the tub to begin' : S.t - r.at < QUENCH_HEAT ? 'Pulling it from the fire…' : r.in == null ? 'TAP to dip it in!' : r.out == null ? 'Soaking… TAP to pull it out in the green!' : '';
      // the tub; the blade, point down, in the tongs
      const top = F - 300, dipY = top + 130;
      if (r && r.in != null && r.out == null) r.y = Math.min(dipY, r.y + (dipY - QUENCH_REST()) * 0.25); // plunge
      else if (r && r.out != null) r.y = Math.max(QUENCH_REST(), r.y - (dipY - QUENCH_REST()) * 0.3); // whip it out
      const yy = r ? r.y : QUENCH_REST();
      const heat = !r ? 0 : r.in == null ? 0.25 : 0.25 + 0.75 * Math.min(1, (((r.out != null ? r.out : S.t) - r.in) / (r.span * 0.7)));
      const col = glowAt(heat);
      FA().props.tub(g, ox + 500, F, 560, 290, S.t);
      g.save(); g.beginPath(); g.rect(ox, 0, STATION_W, top + 4); g.clip(); // what is under the water is hidden
      g.save(); g.translate(ox + 500, yy);
      g.shadowColor = col; g.shadowBlur = r ? 60 * (1 - heat) : 0; g.fillStyle = col;
      g.beginPath(); g.moveTo(-40, -40); g.lineTo(40, -40); g.lineTo(40, 250); g.lineTo(0, 320); g.lineTo(-40, 250); g.closePath(); g.fill(); g.shadowBlur = 0; ink(g, 6);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-26, -20, 10, 260);
      spr(g, 'tongs', 0, -10, 300);
      g.restore(); g.restore();
      // steam boils hard at first and dies down as it soaks
      if (r && r.in != null && r.out == null) { const n = Math.max(0, 3 - (S.t - r.in) / r.span * 3); if (Math.random() < n / 3) S.fx.push({ steam: true, x: ox + 330 + Math.random() * 340, y: top, t: S.t }); }
      if (r && r.in != null) { const off = Math.abs(fill - r.target); S.meter(r.out == null ? (fill < r.target - r.half ? 0.5 + fill : 1 - Math.max(0, off - r.half) * 4) : 1 - Math.max(0, off - r.half) * 4); }
    },
    down() {
      if (!S.run && !S.pending) { begin({}); return; }
      const r = S.run; if (!r || r.step !== 'quench' || r.finishing) return;
      if (r.in == null) { if (S.t - r.at >= QUENCH_HEAT) { r.in = S.t; S.api.haptic('select'); S.shake = 0.12; } }
      else if (r.out == null) { r.out = S.t; S.api.haptic('turn'); }
    },
    move() {}, up() {},
    tick(r) {
      if (r.in == null && S.t - r.at > QUENCH_HEAT + 6) { r.in = S.t; } // it drops in by itself if you wait too long
      if (r.in != null && r.out == null && soakFill(r) >= 1) r.out = S.t; // left in far too long
      if (r.out != null && S.t - r.out > 0.9) {
        const off = Math.abs(clamp(soakFill(r), 0, 1) - r.target), q = Math.max(0, Math.round(100 - Math.max(0, off - r.half) * 520));
        S.fx.push({ txt: q >= 85 ? 'TEMPERED!' : soakFill(r) < r.target ? 'TOO SOFT' : 'BRITTLE!', x: S.ox + 500, y: S.floor - 900, t: S.t, c: q >= 85 ? '#7dff8a' : '#ff9a8a' });
        finish(q);
      }
    },
  };

  // Tracing (Grind, Carve): follow the dotted line from the start dot to the end.
  // Tracing (Carve, Grind) is a hand skill: every point of the line is scored by how close your finger
  // passed (full marks inside `tol`, nothing past `tol + fall`), and rushing makes the knife skip (each
  // stroke faster than FAST world units a second scores less). The score is the line's average, so a
  // skipped stretch counts against you too.
  const TRACE_FAST = 820;
  // The line follows the weapon's own outline (TRACE_SHAPE: x 0..1 -> y in units of amp), with a smaller
  // random wobble on top that grows with the order; weapons without a shape get the old wavy line.
  const TRACE_SHAPE = {
    shortbow: (x) => -0.9 * (1 - (2 * x - 1) ** 2) + 0.9 * (Math.exp(-((x / 0.09) ** 2)) + Math.exp(-(((1 - x) / 0.09) ** 2))), // a belly with recurved tips
    longbow: (x) => -1.1 * (1 - (2 * x - 1) ** 2), // one long D
  }; // (metal weapons grind along their real edge instead: GRIND_EDGE)
  function traceInit(r, amp) {
    r.pts = []; const a = Math.random() * 6, n = 60, tier = S.v.me.cur.tier || 0, wig = 1 + 0.08 * tier, shape = TRACE_SHAPE[curW().key];
    const w = shape ? 0.3 + 0.04 * Math.min(8, tier) : 1;
    for (let i = 0; i <= n; i++) { const x = i / n; r.pts.push([100 + x * 800, (shape ? shape(x) * amp : 0) + w * (Math.sin(x * 5 * wig + a) * amp + Math.sin(x * 11 * wig + a * 2) * amp * 0.35)]); }
    r.prog = 0; r.on = 0; r.samples = 0; r.q = new Array(n + 1).fill(0); r.qi = 0; r.fast = 0;
    const ease = S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1);
    r.tol = 14 * ease; r.fall = 55 * ease; r.fx = null; r.fy = null; r.lt = null;
  }
  const traceQ = (r) => r.q.reduce((s, v) => s + v, 0) / r.q.length;
  function traceMove(r, x, y, baseY, onHit) {
    const fx = x - S.ox, fy = y - baseY, P = r.pts, n = P.length - 1;
    let best = -1, bd = 1e9; const from = Math.floor(r.prog * n), to = Math.min(n, from + 6);
    for (let i = from; i <= to; i++) { const d = Math.hypot(P[i][0] - fx, P[i][1] - fy); if (d < bd) { bd = d; best = i; } }
    const off = Math.abs(P[best][1] - fy);
    let q = clamp(1 - Math.max(0, off - r.tol) / r.fall, 0, 1);
    const now = performance.now() / 1000;
    if (r.lt != null && r.lfx != null) { const sp = Math.hypot(fx - r.lfx, fy - r.lfy) / Math.max(0.008, now - r.lt); if (sp > TRACE_FAST) { q *= clamp(1 - (sp - TRACE_FAST) / TRACE_FAST, 0.35, 1); r.fast = S.t; } }
    r.lt = now; r.lfx = fx; r.lfy = fy;
    for (let i = r.qi + 1; i <= best; i++) r.q[i] = q; // the stretch this stroke covered
    if (best > r.qi) r.qi = best; if (best === 0) r.q[0] = Math.max(r.q[0], q);
    if (best / n > r.prog) r.prog = best / n;
    r.samples++; r.on += q;
    if (q > 0.5) onHit(x, y); else if (Math.random() < 0.15) S.api.haptic('warn');
    r.fx = x; r.fy = y;
  }
  // The hold games (Bend, String): the thing you hold fights back. A tremble that grows the longer you
  // hold, plus a slow drift of the target, so you keep correcting; each moment scores by how close it is.
  function holdInit(r) { r.ph = [Math.random() * 6, Math.random() * 6, Math.random() * 6]; r.inT = 0; r.q = 0; r.since = null; }
  function wobble(r, k) { const s = r.since == null ? 0 : S.t - r.since, A = (0.04 + 0.1 * Math.min(1, s / 2.5)) * k / Math.sqrt(S.v.zone) * (S.v.me.cur.learn ? 0.7 : 1); return A * (Math.sin(S.t * 2.1 + r.ph[0]) + 0.7 * Math.sin(S.t * 4.7 + r.ph[1]) + 0.4 * Math.sin(S.t * 9.3 + r.ph[2])) / 2.1; }
  function holdStep(r, dt, eff, target, half) {
    const err = Math.abs(eff - target), q = clamp(1 - Math.max(0, err - half * 0.35) / (half * 1.3), 0, 1);
    if (r.since == null && err <= half) r.since = S.t;
    if (r.since != null) { r.inT += dt; r.q += q * dt; }
    return err <= half;
  }
  function traceDraw(g, r, ox, baseY, col, doneCol) {
    const P = r ? r.pts : null; if (!P) return;
    g.setLineDash([16, 14]); g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(ox + x, baseY + y) : g.moveTo(ox + x, baseY + y))); g.stroke(); g.setLineDash([]);
    const upto = Math.floor(r.prog * (P.length - 1));
    g.strokeStyle = doneCol; g.lineWidth = 14; g.beginPath(); for (let i = 0; i <= upto; i++) { const [x, y] = P[i]; if (i) g.lineTo(ox + x, baseY + y); else g.moveTo(ox + x, baseY + y); } g.stroke();
    if (r.prog === 0) { g.fillStyle = '#7dff8a'; g.beginPath(); g.arc(ox + P[0][0], baseY + P[0][1], 34 + Math.sin(S.t * 6) * 6, 0, 7); g.fill(); ink(g, 4); text(g, 'START', ox + P[0][0], baseY + P[0][1], 22, '#1a0e08'); }
  }
  // The grind line is the weapon's real edge: outlines in the weapon's own units (forge-art.js weapon():
  // x along the length 0..1, y across), as lines [x, y] and quadratic curves ['q', cx, cy, x, y].
  const GRIND_L = 880, GRIND_X = 60;
  const swordEdge = (hilt, bw) => [[hilt + 0.04, -bw], [1 - bw * 2.2, -bw * 0.9], [1, 0], [1 - bw * 2.2, bw * 0.9]];
  const GRIND_EDGE = {
    dagger: swordEdge(0.32, 0.07), shortsword: swordEdge(0.26, 0.065), longsword: swordEdge(0.24, 0.06), greatsword: swordEdge(0.22, 0.075),
    axe: [[0.74, -0.04], ['q', 0.70, -0.22, 0.88, -0.30], ['q', 0.98, -0.15, 0.92, -0.04]], // up the beard, down the bit
    spear: [[0.74, -0.035], ['q', 0.86, -0.07, 1, 0], ['q', 0.86, 0.07, 0.74, 0.035]], // around the leaf
    mace: (() => { const hx = 0.84, r = 0.13, p = []; for (let i = 3; i <= 6; i++) { const a = i * Math.PI / 3; if (i > 3) p.push([hx + Math.cos(a - 0.3) * r * 0.6, Math.sin(a - 0.3) * r * 0.6]); p.push([hx + Math.cos(a) * r * 1.45, Math.sin(a) * r * 1.45]); } return p; })(), // flange to flange
    warhammer: [[0.79, -0.17], [0.93, -0.17], [0.93, 0.07], [0.91, 0.07], [0.86, 0.2]], // the face, then the spike to its tip
  };
  function edgePts(type) {
    const E = GRIND_EDGE[type]; if (!E) return null;
    const dense = [E[0]];
    for (let i = 1; i < E.length; i++) {
      const a = dense[dense.length - 1], s = E[i];
      if (s[0] === 'q') for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; dense.push([u * u * a[0] + 2 * u * t * s[1] + t * t * s[3], u * u * a[1] + 2 * u * t * s[2] + t * t * s[4]]); }
      else for (let k = 1; k <= 16; k++) { const t = k / 16; dense.push([a[0] + (s[0] - a[0]) * t, a[1] + (s[1] - a[1]) * t]); }
    }
    // resample evenly by length: 61 points
    const len = [0]; for (let i = 1; i < dense.length; i++) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    const tot = len[len.length - 1], out = []; let j = 0;
    for (let i = 0; i <= 60; i++) { const d = tot * i / 60; while (j < len.length - 2 && len[j + 1] < d) j++; const f = (d - len[j]) / Math.max(1e-9, len[j + 1] - len[j]); out.push([GRIND_X + GRIND_L * (dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f), GRIND_L * (dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f)]); }
    return out;
  }
  function grindInit(r) { traceInit(r, 70); const e = edgePts(curW().key); if (e) r.pts = e; }
  // ⚙️ Grind: the wheel spins below; follow the edge of the blade.
  ST.wheel = {
    teach: { say: 'Put your finger on the green START dot and slide it along the dotted edge, all the way to the tip. Stay on the line!', hand(t) { const P = S.preview && S.preview.step === 'grind' && S.preview.pts, k = (t % 3.2) / 3.2; if (P) { const p = P[Math.min(P.length - 1, Math.floor(k * P.length))]; return [p[0], S.floor - 720 + p[1], true]; } return [100 + k * 800, S.floor - 720 + Math.sin(k * 5) * 70, true]; } },
    init(r) { grindInit(r); r.rot = 0; },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'grind' ? S.run : null, mat = S.v.me.cur.mat || 'iron', lv = tool();
      // the grindstone (a real one), its wheel humming: motion streaks across its face
      FA().props.shadow(g, ox + 500, F, 560); spr(g, 'grindstone', ox + 500, F + 10, 520 + lv * 20);
      S.rot = (S.rot || 0) + 0.2; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 6; for (let i = 0; i < 3; i++) { const a = S.rot + i * 2.1; g.beginPath(); g.arc(ox + 500, F - 330, 150, a, a + 0.6); g.stroke(); }
      FA().weapon(g, { type: curW().key, mat, grip: 'leather' }, ox + 60, F - 720, 880, 0, { scores: workScores() });
      S.hint = !r ? 'Touch the green START dot' : r.fast && S.t - r.fast < 0.8 ? 'Too fast! Slow and steady' : 'Follow the dotted edge to the tip';
      if (!r) { if (!S.preview || S.preview.step !== 'grind' || S.preview.type !== curW().key) { S.preview = { step: 'grind', type: curW().key }; grindInit(S.preview); } traceDraw(g, S.preview, ox, F - 720, 'rgba(255,255,255,0.7)', '#e8f2ff'); return; }
      traceDraw(g, r, ox, F - 720, 'rgba(255,255,255,0.85)', '#e8f2ff');
      S.meter(r.samples ? r.on / r.samples : 1);
    },
    down(x, y) { if (!S.run && !S.pending) { begin({ keep: S.preview }); return; } if (S.run) { S.run.down = true; this.move(x, y); } },
    move(x, y) { const r = S.run; if (!r || !r.down || r.step !== 'grind') return; traceMove(r, x, y, S.floor - 720, (hx, hy) => { if (Math.random() < 0.6) S.sp.spawn(hx, hy, 3, 0.6); }); },
    up() { if (S.run) S.run.down = false; },
    tick(r) { if (r.prog >= 0.995 || S.t - r.at > 16) finish(Math.round(100 * traceQ(r))); },
  };

  // 🪚 Carve: the stave on the shaving horse; draw the knife along the line.
  ST.horse = {
    teach: { say: 'Tap a plank of wood to pick it. Then put your finger on START and draw the knife along the line of the stave.', hand(t) { if (!S.v.me.cur.mat && !S.run) return [180, S.floor - 1060 + Math.sin(t * 6) * 8, Math.sin(t * 6) > 0.6]; const k = (t % 3.2) / 3.2; return [100 + k * 800, S.floor - 560 + Math.sin(k * 5) * 40, true]; } },
    init(r) { traceInit(r, 40); },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'carve' ? S.run : null, mat = S.v.me.cur.mat || S.sel.mat || 'ash';
      if (!S.v.me.cur.mat && !r) { crates(g, ox, 'bow'); }
      // the carving bench (a real one)
      FA().props.shadow(g, ox + 500, F, 820); spr(g, 'bench', ox + 500, F + 10, 260);
      // the stave (gets slimmer as you carve)
      const c = FA().WOOD[mat] || FA().WOOD.ash, prog = r ? r.prog : 0;
      g.fillStyle = c[1]; g.beginPath(); g.moveTo(ox + 60, F - 600); g.lineTo(ox + 940, F - 600); g.lineTo(ox + 940, F - 470 + prog * 30); g.lineTo(ox + 60, F - 470 + prog * 30); g.closePath(); g.fill(); ink(g, 6);
      g.strokeStyle = c[2]; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(ox + 60, F - 590 + i * 22); g.bezierCurveTo(ox + 300, F - 600 + i * 22, ox + 600, F - 570 + i * 22, ox + 940, F - 585 + i * 22); g.stroke(); }
      if (!S.v.me.cur.mat && !r) return;
      S.hint = !S.v.me.cur.mat && !r ? 'Tap a plank to pick your wood' : !r ? 'Touch the green START dot' : r.fast && S.t - r.fast < 0.8 ? 'Too fast! The knife skips' : 'Draw the knife along the line';
      if (!r) { if (!S.preview || S.preview.step !== 'carve' || S.preview.type !== curW().key) { S.preview = { step: 'carve', type: curW().key }; traceInit(S.preview, 40); } traceDraw(g, S.preview, ox, F - 560, 'rgba(60,30,10,0.85)', '#fff3d6'); return; }
      traceDraw(g, r, ox, F - 560, 'rgba(60,30,10,0.85)', '#fff3d6');
      if (r.fx != null) { g.save(); g.translate(r.fx, r.fy); g.fillStyle = tool() >= 2 ? '#e8eef4' : '#9aa3ad'; g.fillRect(-90, -10, 180, 20); ink(g, 4); g.fillStyle = '#6a4a2a'; g.fillRect(-130, -16, 40, 32); g.fillRect(90, -16, 40, 32); g.restore(); }
      S.meter(r.samples ? r.on / r.samples : 1);
    },
    down(x, y) { if (!S.v.me.cur.mat) return; if (!S.run && !S.pending) { begin({ keep: S.preview }); return; } if (S.run) { S.run.down = true; this.move(x, y); } },
    move(x, y) { const r = S.run; if (!r || !r.down || r.step !== 'carve') return; traceMove(r, x, y, S.floor - 560, (hx, hy) => { if (Math.random() < 0.35) S.fx.push({ curl: true, x: hx, y: hy, t: S.t, vx: (Math.random() - 0.3) * 300, vy: -200 - Math.random() * 200 }); }); },
    up() { if (S.run) S.run.down = false; },
    tick(r) { if (r.prog >= 0.995 || S.t - r.at > 16) finish(Math.round(100 * traceQ(r))); },
  };

  // 🌙 Bend: steam the stave, then pull its tip down into the jig to the green pegs, and hold.
  ST.jig = {
    teach: { say: 'Grab the end of the stave and pull it DOWN to the green pegs. Hold it there steady, then let go. Pull too far and it cracks!', hand(t) { const k = clamp(Math.sin(t * 0.9) * 1.3, 0, 1); return [880, S.floor - 760 + k * 300, true]; } },
    init(r) { r.bend = 0; r.base0 = 0.55 + Math.random() * 0.2; r.target = r.base0; r.half = 0.07 * S.v.zone * (1 + 0.2 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.held = 0; r.inBand = 0; r.cracked = false; r.touched = false; r.eff = 0; holdInit(r); },
    draw(g, ox) {
      const F = S.floor, r0 = S.run && S.run.step === 'bend' ? S.run : null, mat = S.v.me.cur.mat || 'ash';
      const r = r0 && { ...r0, bend: r0.eff }; // draw the stave where it really is (your pull plus its spring)
      // the jig board with pegs, and the steam box
      FA().props.planks(g, ox + 60, F - 1000, 880, 640, 6, '#9a7448');
      g.fillStyle = 'rgba(40,20,8,0.55)'; for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { g.beginPath(); g.arc(ox + 120 + j * 95, F - 950 + i * 108, 9, 0, 7); g.fill(); } // peg holes
      for (const s of [-1, 1]) { g.fillStyle = '#5a3a20'; g.fillRect(ox + 500 + s * 400 - 20, F - 360, 40, 360); ink(g, 4); } // the board's legs
      FA().props.steambox(g, ox + 500, F, 380, S.t);
      const bend = r ? r.bend : 0, crack = 1.15, L = 860, amp = (curW().key === 'longbow' ? 0.2 : 0.26) * L;
      // The stave is clamped at the centre; pulling bends both tips down. Pegs mark where the tips should go.
      const tipY = (b) => F - 760 + amp * Math.min(1.3, b);
      for (const sx of [-1, 1]) {
        if (r) { for (const d of [-r.half, r.half]) { g.fillStyle = '#7dff8a'; g.beginPath(); g.arc(ox + 500 + sx * 440, tipY(r.target + d), 20, 0, 7); g.fill(); ink(g, 4); } }
        g.fillStyle = '#ff5a4a'; g.beginPath(); g.arc(ox + 500 + sx * 440, tipY(crack) + 30, 20, 0, 7); g.fill(); ink(g, 4);
      }
      text(g, 'CRACK', ox + 860, tipY(crack) + 80, 26, '#ff5a4a', { stroke: true });
      g.save(); g.translate(ox + 500, F - 760 + amp * Math.min(1, bend)); g.rotate(-Math.PI / 2);
      FA().weapon(g, { type: curW().key, mat, grip: 'leather' }, 0, 0, L, 0, { stage: r && r.cracked ? 'stave' : 'bent', bend: Math.min(1, bend), scores: workScores() });
      g.restore();
      g.fillStyle = '#3a3e44'; rr(g, ox + 460, F - 800, 80, 80, 10); g.fill(); ink(g, 5);
      if (r && r.cracked) text(g, '💥 CRACK!', ox + 500, F - 1060, 64, '#ff5a4a', { stroke: true });
      if (Math.random() < 0.06) S.fx.push({ steam: true, x: ox + 380 + Math.random() * 240, y: F - 160, t: S.t }); // from the steam box underneath
      S.hint = !r ? 'Pull the stave’s end down' : r.cracked ? 'Cracked!' : r0.since != null ? 'It fights back! Keep it on the pegs' : 'Hold the tips at the green pegs';
      if (r) { S.meter(r0.inT ? r0.q / r0.inT : 1); if (r0.since != null) { const k = Math.min(1, r0.inT / BEND_HOLD); g.fillStyle = 'rgba(0,0,0,0.45)'; rr(g, ox + 300, F - 1130, 400, 34, 17); g.fill(); g.fillStyle = '#7dff8a'; rr(g, ox + 306, F - 1124, 388 * k, 22, 11); g.fill(); } }
    },
    down(x, y) { if (!S.run && !S.pending) begin({}); const r = S.run; if (r) { r.drag = y; r.base = r.bend; r.touched = true; } },
    move(x, y) { const r = S.run; if (!r || r.drag == null || r.cracked) return; r.bend = clamp(r.base + (y - r.drag) / 420, 0, 1.3); },
    up() { const r = S.run; if (!r) return; r.drag = null; if (r.touched && (r.inT > 0.4 || r.cracked)) r.release = S.t; },
    tick(r, dt) {
      if (r.drag == null && !r.cracked && !r.release) r.bend = Math.max(0, r.bend - dt * 1.5);
      r.target = r.base0 + 0.06 * Math.sin(S.t * 0.8 + r.ph[0]);
      r.eff = r.bend > 0.1 ? r.bend + wobble(r, 1.1) : r.bend; // the steamed wood springs back against you
      if (!r.cracked && r.eff > 1.15) { r.cracked = true; S.api.haptic('error'); S.shake = 0.3; }
      if (r.cracked) return finish(15);
      if (r.drag != null && r.bend > 0.15) { r.held += dt; if (holdStep(r, dt, r.eff, r.target, r.half)) { r.inBand += dt; if (Math.random() < 0.15) S.api.haptic('tap'); } }
      if (r.release != null || r.inT >= BEND_HOLD || S.t - r.at > 15) finish(Math.round(100 * r.q / Math.max(r.inT, BEND_HOLD)));
    },
  };
  const BEND_HOLD = 2.6, STRING_HOLD = 2.4;

  // 🧵 String: draw the string back to the mark and hold it steady; it lets fly on its own.
  ST.post = {
    teach: { say: 'Hold the middle of the string and pull it back to the green mark. Keep it steady there until the arrow flies!', hand(t) { const k = clamp(Math.sin(t * 0.9) * 1.3, 0, 1); return [420 + k * 360 * 0.7, S.floor - 760, true]; } },
    init(r) { r.draw = 0; r.base0 = 0.62 + Math.random() * 0.18; r.target = r.base0; r.half = 0.062 * S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.inBand = 0; r.held = 0; r.shot = null; r.eff = 0; holdInit(r); },
    draw(g, ox) {
      const F = S.floor, r0 = S.run && S.run.step === 'string' ? S.run : null, mat = S.v.me.cur.mat || 'ash';
      const r = r0 && { ...r0, draw: r0.eff }; // your arm trembles: show where the string really is
      // the target on the far wall (left) and the draw ruler
      // the target on the far wall (up left), the bow upright on its post, and the draw ruler on the floor:
      // you pull the string back to the RIGHT, away from the target
      g.fillStyle = '#e8dcc0'; g.beginPath(); g.arc(ox + 140, F - 1150, 90, 0, 7); g.fill(); ink(g, 5); g.fillStyle = '#c0283c'; g.beginPath(); g.arc(ox + 140, F - 1150, 55, 0, 7); g.fill(); g.fillStyle = '#e8dcc0'; g.beginPath(); g.arc(ox + 140, F - 1150, 22, 0, 7); g.fill();
      const bx = ox + 420, by = F - 760, maxPull = 420;
      g.fillStyle = '#5a3a22'; g.fillRect(bx - 40, by + 380, maxPull + 120, 26); ink(g, 4);
      if (r) { const a = bx + maxPull * (r.target - r.half), b = bx + maxPull * (r.target + r.half); g.fillStyle = 'rgba(125,255,138,0.5)'; g.fillRect(a, by + 360, b - a, 66); g.strokeStyle = '#7dff8a'; g.lineWidth = 6; g.strokeRect(a, by + 360, b - a, 66); g.fillStyle = '#fff'; const px = bx + maxPull * r.draw; g.beginPath(); g.moveTo(px, by + 350); g.lineTo(px - 18, by + 320); g.lineTo(px + 18, by + 320); g.closePath(); g.fill(); ink(g, 4); }
      g.fillStyle = '#6a4a2a'; g.fillRect(bx - 120, by - 40, 50, F - by + 40); ink(g, 5);
      g.save(); g.translate(bx, by); g.scale(-1, 1);
      const shake = r && r.draw > r.target + r.half ? Math.sin(S.t * 50) * 4 : 0;
      FA().weapon(g, { type: curW().key, mat, grip: 'leather', paint: null }, shake, 0, 900, 0, { draw: r ? (r.shot != null ? 0 : r.draw) : 0, arrow: !!r && r.shot == null, scores: workScores() });
      g.restore();
      if (r && r.shot != null) { const k = Math.min(1, (S.t - r.shot) * 3), ax = lerp(bx - 260, ox + 160, k), ay = lerp(by, F - 1150, k); g.strokeStyle = '#7a5230'; g.lineWidth = 10; g.beginPath(); g.moveTo(ax + 300, ay + 40 * (1 - k)); g.lineTo(ax, ay); g.stroke(); }
      S.hint = !r ? 'Grab the middle of the string' : r0.since != null && r0.shot == null ? 'Steady… fight the tremble!' : 'Hold it at the green mark';
      if (r) { S.meter(r0.inT ? r0.q / r0.inT : 1); if (r0.since != null && r0.shot == null) { const k = Math.min(1, r0.inT / STRING_HOLD); g.fillStyle = 'rgba(0,0,0,0.45)'; rr(g, ox + 300, F - 1300, 400, 34, 17); g.fill(); g.fillStyle = '#7dff8a'; rr(g, ox + 306, F - 1294, 388 * k, 22, 11); g.fill(); } }
    },
    down(x, y) { if (!S.run && !S.pending) begin({}); const r = S.run; if (r && r.shot == null) { r.drag = x - r.draw * 420; } },
    move(x) { const r = S.run; if (!r || r.drag == null || r.shot != null) return; r.draw = clamp((x - r.drag) / 420, 0, 1.15); },
    up() { const r = S.run; if (!r || r.shot != null) return; r.drag = null; if (r.inT > 0.3) { r.shot = S.t; S.api.haptic('success'); } },
    tick(r, dt) {
      if (r.shot == null) {
        if (r.drag == null) r.draw = Math.max(0, r.draw - dt * 3);
        r.target = r.base0 + 0.05 * Math.sin(S.t * 0.9 + r.ph[1]);
        r.eff = r.draw > 0.15 ? clamp(r.draw + wobble(r, 1), 0, 1.2) : r.draw; // a full draw trembles; you correct it
        if (r.draw > 0.2) { r.held += dt; if (holdStep(r, dt, r.eff, r.target, r.half)) { r.inBand += dt; if (Math.random() < 0.12) S.api.haptic('tap'); } }
        if (r.inT >= STRING_HOLD) { r.shot = S.t; S.api.haptic('success'); }
      } else if (S.t - r.shot > 0.6) finish(Math.round(Math.min(100, 100 * r.q / Math.max(r.inT, STRING_HOLD))));
      if (S.t - r.at > 15 && r.shot == null) { r.shot = S.t; }
    },
  };

  // 🔩 Fit: put the weapon together by hand. Each piece (guard, grip, pommel; a head on its haft; a bow's
  // grip and nocks) swings on the crane's rope over the work; tap to drop it onto its green mark. The
  // swing is centred off the mark, so you watch for the moment rather than tapping to a beat, and each
  // piece swings faster than the last. Every piece scores by how far it landed from its mark.
  const FIT = {
    dagger: { core: 'blade', pieces: [['grip', 0.25], ['pommel', 0.1]] },
    shortsword: { core: 'blade', pieces: [['guard', 0.38], ['grip', 0.25]] },
    longsword: { core: 'blade', pieces: [['guard', 0.38], ['grip', 0.25], ['pommel', 0.1]] },
    greatsword: { core: 'blade', pieces: [['guard', 0.38], ['grip', 0.25], ['pommel', 0.1]] },
    axe: { core: 'haft', pieces: [['head', 0.82], ['wrap', 0.16]] },
    spear: { core: 'haft', pieces: [['head', 0.88], ['wrap', 0.4]] },
    mace: { core: 'haft', pieces: [['head', 0.84], ['wrap', 0.16]] },
    warhammer: { core: 'haft', pieces: [['head', 0.82], ['spike', 0.82], ['wrap', 0.16]] },
    shortbow: { core: 'stave', pieces: [['grip', 0.5], ['nock', 0.08], ['nock', 0.92]] },
    longbow: { core: 'stave', pieces: [['grip', 0.5], ['nock', 0.06], ['nock', 0.94]] },
  };
  const FIT_L = 100, FIT_W = 800, FIT_Y = () => S.floor - 360, FIT_TOP = () => S.floor - 1180; // the work lies on the bench
  const fitPlan = () => FIT[curW().key] || FIT.dagger;
  function fitPiece(g, kind, x, y, sc, type, col) {
    g.save(); g.translate(x, y); g.scale(sc, sc);
    const [c1, c2] = col;
    if (kind === 'guard') { g.fillStyle = c1; rr(g, -18, -95, 36, 190, 14); g.fill(); ink(g, 5); }
    else if (kind === 'grip' || kind === 'wrap') { const w = kind === 'wrap' ? 130 : 150; g.fillStyle = '#6a3e1e'; rr(g, -w / 2, -26, w, 52, 14); g.fill(); ink(g, 5); g.strokeStyle = '#3a2210'; g.lineWidth = 5; for (let i = 0; i < 6; i++) { const xx = -w / 2 + 12 + i * (w - 24) / 5; g.beginPath(); g.moveTo(xx - 10, -24); g.lineTo(xx + 10, 24); g.stroke(); } }
    else if (kind === 'pommel') { g.fillStyle = c1; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); ink(g, 5); g.fillStyle = c2; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill(); }
    else if (kind === 'nock') { g.fillStyle = '#efe4c8'; g.beginPath(); g.moveTo(-22, 30); g.lineTo(22, 30); g.lineTo(10, -34); g.lineTo(-10, -34); g.closePath(); g.fill(); ink(g, 4); }
    else { g.fillStyle = c1; partPath(g, kind === 'spike' ? 'spike' : 'head', 0, 0, 300, 200, type); g.fill(); ink(g, 5); } // a head (or a hammer's spike) in the weapon's own shape
    g.restore();
  }
  ST.fitter = {
    teach: { say: 'Each piece swings on the crane rope. TAP to drop it when it is right over its green mark. Close is good, dead on is perfect!', hand(t) { return [500, S.floor - 900, (t % 1.4) > 1.1]; } },
    init(r) {
      const P = fitPlan(), ease = S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1), tier = S.v.me.cur.tier || 0;
      r.i = 0; r.scores = []; r.landed = []; r.tol = 16 * ease; r.fall = 80 * ease; r.drop = null; r.t0 = S.t;
      r.swing = P.pieces.map(([, at], i) => { const tx = FIT_L + FIT_W * at, off = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 90); return { tx, cx: clamp(tx + off, 160, 840), A: 230 + Math.random() * 60, w: (2.1 + 0.45 * i + 0.1 * tier) / Math.sqrt(S.v.zone) / (S.v.me.cur.learn ? 1.25 : 1), ph: Math.random() * 6 }; });
    },
    x(r) { const s = r.swing[r.i]; return s.cx + s.A * Math.sin((S.t - r.t0) * s.w + s.ph); },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'fit' ? S.run : null, P = fitPlan(), W = curW(), mat = S.v.me.cur.mat || (W.kind === 'bow' ? 'ash' : 'iron');
      const metal = (FA().ORE && FA().ORE[mat]) || ['#c4ccd4', '#8d97a2'], wood = (FA().WOOD && FA().WOOD[mat]) || ['#ead2a0', '#cfa66c'];
      const y = FIT_Y();
      FA().props.shadow(g, ox + 500, F, 900); spr(g, 'table', ox + 260, F + 10, 300); spr(g, 'table', ox + 740, F + 10, 300);
      // the crane beam the rope runs along
      g.fillStyle = '#5a3a22'; g.fillRect(ox, FIT_TOP() - 40, STATION_W, 46); ink(g, 5);
      // the core the pieces go on: the finished blade with its bare tang, a haft, or the strung stave
      if (P.core === 'blade') {
        g.fillStyle = '#5a5e66'; rr(g, ox + FIT_L, y - 14, FIT_W * 0.36, 28, 8); g.fill(); ink(g, 4); // the tang
        g.fillStyle = metal[0]; partPath(g, 'blade', ox + FIT_L + FIT_W * 0.38 + FIT_W * 0.31, y, FIT_W * 0.62, 200, W.key); g.fill(); ink(g, 5);
      } else if (P.core === 'haft') { g.fillStyle = '#8a5a32'; rr(g, ox + FIT_L, y - 18, FIT_W * 0.92, 36, 14); g.fill(); ink(g, 5); }
      else { g.strokeStyle = wood[1]; g.lineWidth = 34; g.lineCap = 'round'; g.beginPath(); g.moveTo(ox + FIT_L + FIT_W * 0.04, y - 50); g.quadraticCurveTo(ox + FIT_L + FIT_W * 0.5, y + 110, ox + FIT_L + FIT_W * 0.96, y - 50); g.stroke(); g.lineCap = 'butt'; g.strokeStyle = '#f4efe0'; g.lineWidth = 4; g.beginPath(); g.moveTo(ox + FIT_L + FIT_W * 0.04, y - 50); g.lineTo(ox + FIT_L + FIT_W * 0.96, y - 50); g.stroke(); }
      const colOf = (k) => (k === 'grip' || k === 'wrap' || k === 'nock' ? ['#6a3e1e', '#3a2210'] : metal.slice(0, 2));
      const yOf = (k) => (P.core === 'stave' ? (k === 'nock' ? y - 50 : y + 30) : y); // a bow's grip sits on the belly, its nocks on the tips
      const sc = (k) => (k === 'head' || k === 'spike' ? 0.95 : 1.25);
      // the marks, and what has landed
      P.pieces.forEach(([k, at], i) => {
        const tx = ox + FIT_L + FIT_W * at, ty = yOf(k, at), L = r && r.landed[i];
        if (!L) { g.setLineDash([12, 10]); g.strokeStyle = r && i === r.i ? '#7dff8a' : 'rgba(125,255,138,0.4)'; g.lineWidth = 6; g.beginPath(); g.moveTo(tx, ty - 120); g.lineTo(tx, ty + 120); g.stroke(); g.setLineDash([]); }
        else fitPiece(g, k, ox + L.x, ty, sc(k), W.key, colOf(k));
      });
      if (!r) { S.hint = 'Tap to start fitting'; return; }
      // the piece on the rope (or falling)
      const cur = P.pieces[r.i];
      if (cur) {
        const [k, at] = cur, ty = yOf(k, at);
        let px, py;
        if (r.drop) { const u = clamp((S.t - r.drop.t) / 0.22, 0, 1); px = r.drop.x; py = lerp(FIT_TOP() + 220, ty, u * u); if (u >= 1) this.land(r); }
        else { px = this.x(r); py = FIT_TOP() + 220; }
        g.strokeStyle = '#3a2a1a'; g.lineWidth = 6; g.beginPath(); g.moveTo(ox + (r.drop ? r.drop.x : px), FIT_TOP()); g.lineTo(ox + px, py - 40); g.stroke();
        g.fillStyle = '#3a3e44'; rr(g, ox + (r.drop ? r.drop.x : px) - 30, FIT_TOP() - 10, 60, 30, 8); g.fill(); // the trolley
        fitPiece(g, k, ox + px, py, sc(k), W.key, colOf(k));
        text(g, `${k[0].toUpperCase() + k.slice(1)} · ${r.i + 1} of ${P.pieces.length}`, ox + 500, F - 1260, 40, '#ffd23f', { stroke: true });
      }
      S.hint = 'Tap when it’s over the green mark';
      S.meter(r.scores.length ? r.scores.reduce((a, b) => a + b, 0) / r.scores.length / 100 : 1);
    },
    land(r) {
      const d = r.drop; if (!d || d.done) return; d.done = true;
      const s = r.swing[r.i], err = Math.abs(d.x - s.tx), q = clamp(1 - Math.max(0, err - r.tol) / r.fall, 0, 1), sc = Math.round(100 * q);
      r.scores.push(sc); r.landed[r.i] = { x: d.x };
      S.fx.push({ x: S.ox + d.x, y: FIT_Y() - 140, t: S.t, txt: sc >= 92 ? 'PERFECT FIT!' : sc >= 70 ? 'SNUG' : sc >= 35 ? 'LOOSE' : 'CROOKED', c: sc >= 92 ? '#ffe066' : sc >= 70 ? '#7dff8a' : sc >= 35 ? '#fff' : '#ff6a6a' });
      S.sp.spawn(S.ox + d.x, FIT_Y(), sc >= 70 ? 14 : 5, 0.6); S.shake = 0.08; S.api.haptic(sc >= 70 ? 'tap' : 'error');
      r.i++; r.drop = null; r.t0 = S.t;
      if (r.i >= r.swing.length) finish(Math.round(r.scores.reduce((a, b) => a + b, 0) / r.scores.length));
    },
    down() {
      if (!S.run && !S.pending) { begin({}); return; }
      const r = S.run; if (!r || r.step !== 'fit' || r.drop || r.i >= r.swing.length || S.t - r.t0 < 0.35) return;
      r.drop = { x: this.x(r), t: S.t }; S.api.haptic('select');
    },
    tick(r) { if (!r.drop && S.t - r.t0 > 9 && r.i < r.swing.length) r.drop = { x: this.x(r), t: S.t }; }, // too slow: it slips off the rope
  };

  // 🛠️ Assemble: the bench. Wraps hang on the wall, gems sit in a box, paint pots on the shelf.
  ST.bench = {
    teach: { say: 'Put it together! Tap a grip wrap on the wall, a gem from the box if you have one, and a paint pot. Then name it and tap FINISH.', hand(t) { const k = Math.floor(t / 1.5) % 3; return [[200, S.floor - 1180], [500, S.floor - 1180], [300, S.floor - 330]][k].concat([((t / 1.5) % 1) > 0.5]); } },
    draw(g, ox) {
      const F = S.floor, v = S.v, cur = v.me.cur, mat = cur.mat || 'iron', sel = S.sel;
      FA().props.shadow(g, ox + 500, F, 560); spr(g, 'table', ox + 500, F + 10, 300); S.hint = ''; // the name field and FINISH sit where the hint would
      // the weapon, assembled live
      const w = { type: curW().key, mat, grip: sel.grip, gem: sel.gem || null, paint: sel.paint === 'natural' ? null : sel.paint };
      if (FA().isBow(w)) { g.save(); g.translate(ox + 500, F - 760); g.rotate(-Math.PI / 2); FA().weapon(g, w, 0, 0, 760, 0, { scores: workScores() }); g.restore(); }
      else FA().weapon(g, w, ox + 100, F - 720, 800, 0, { shine: S.t * 0.4, scores: workScores() });
      // the wraps (wall pegs)
      const grips = Object.keys(v.grips);
      grips.forEach((k, i) => {
        const x = ox + 120 + i * 140, y = F - 1260, on = sel.grip === k, col = FA().GRIP[k][0];
        g.fillStyle = '#4a2e16'; g.fillRect(x + 50, y - 30, 20, 40);
        g.fillStyle = col; rr(g, x, y, 120, 150, 30); g.fill(); ink(g, 5);
        g.strokeStyle = FA().GRIP[k][1]; g.lineWidth = 6; for (let j = 0; j < 5; j++) { g.beginPath(); g.moveTo(x + 6, y + 20 + j * 26); g.lineTo(x + 114, y + 34 + j * 26); g.stroke(); }
        text(g, v.grips[k].name.split(' ')[0], x + 60, y + 190, 30, on ? '#ffd23f' : '#fff3d6', { stroke: true });
        text(g, v.grips[k].about, x + 60, y + 226, 22, '#e9d6bd');
        if (on) { g.lineWidth = 10; g.strokeStyle = '#ffd23f'; rr(g, x - 12, y - 12, 144, 174, 30); g.stroke(); }
        S.hits.push({ x, y: y - 20, w: 120, h: 260, fn: () => { sel.grip = k; S.api.haptic('select'); } });
      });
      // the gem box
      const gx = ox + 560, gy = F - 1240; g.fillStyle = '#5a3a22'; rr(g, gx, gy, 380, 180, 16); g.fill(); ink(g, 5); text(g, 'GEMS', gx + 190, gy - 30, 30, '#fff3d6', { stroke: true });
      Object.keys(v.gems).forEach((k, i) => {
        const n = v.me.gems[k] || 0, x = gx + 70 + i * 120, y = gy + 90, on = sel.gem === k;
        g.globalAlpha = n ? 1 : 0.3; g.fillStyle = FA().GEM[k]; g.beginPath(); g.moveTo(x, y - 44); g.lineTo(x + 40, y); g.lineTo(x, y + 44); g.lineTo(x - 40, y); g.closePath(); g.fill(); ink(g, 5); g.globalAlpha = 1;
        text(g, '×' + n, x + 36, y + 50, 26, '#fff');
        if (on) { g.lineWidth = 8; g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(x, y, 60, 0, 7); g.stroke(); }
        if (n) S.hits.push({ x: x - 55, y: y - 60, w: 110, h: 120, fn: () => { sel.gem = sel.gem === k ? '' : k; S.api.haptic('select'); } });
      });
      // paint pots on the shelf
      const paints = Object.keys(v.paints); g.fillStyle = '#5a3a22'; g.fillRect(ox + 40, F - 380, 920, 26); ink(g, 4);
      paints.forEach((k, i) => {
        const x = ox + 90 + i * 128, y = F - 470, on = (sel.paint || 'natural') === k;
        g.fillStyle = '#9aa3ad'; rr(g, x - 44, y, 88, 90, 10); g.fill(); ink(g, 4);
        g.fillStyle = v.paints[k]; g.beginPath(); g.ellipse(x, y + 6, 40, 14, 0, 0, 7); g.fill(); ink(g, 3);
        if (on) { g.lineWidth = 8; g.strokeStyle = '#ffd23f'; rr(g, x - 56, y - 20, 112, 124, 14); g.stroke(); }
        S.hits.push({ x: x - 56, y: y - 20, w: 112, h: 124, fn: () => { sel.paint = k; S.api.haptic('select'); } });
      });
      text(g, 'PAINT', ox + 500, F - 520, 30, '#fff3d6', { stroke: true });
    },
  };

  // The finished weapon on its stand; the horseshoe job next to it.
  ST.rack = {
    draw(g, ox) {
      const F = S.floor, cur = S.v.me.cur, w = cur.weapon;
      FA().props.shadow(g, ox + 500, F, 560); spr(g, 'rack', ox + 500, F + 10, 520); S.hint = '';
      if (w) {
        if (FA().isBow(w)) { g.save(); g.translate(ox + 500, F - 700); g.rotate(-Math.PI / 2); FA().weapon(g, w, 0, 0, 700, 0, {}); g.restore(); }
        else FA().weapon(g, w, ox + 500, F - 200, 760, -Math.PI / 2, { shine: S.t * 0.5 });
        text(g, w.name, ox + 500, F - 1150, 52, '#ffd23f', { stroke: true, font: "'Lilita One', sans-serif", weight: 400 });
        text(g, '★'.repeat(w.stars) + '☆'.repeat(5 - w.stars), ox + 500, F - 1070, 64, '#ffd23f', { stroke: true });
        text(g, `💪 ${w.power}   ⚡ ${w.speed}   🛡️ ${w.guard}`, ox + 500, F - 990, 38, '#fff3d6', { stroke: true });
      }
      const left = S.v.me.jobCap - S.v.me.jobs;
      sign(g, ox + 500, F + 90, left > 0 ? `🐴 Shoe a horse for coins (${left} left)` : '🐴 The stable is happy', 34);
      if (left > 0) S.hits.push({ x: ox + 180, y: F + 30, w: 640, h: 120, fn: () => S.api.job() });
      text(g, 'Waiting for the Arena…', ox + 500, F - 1250, 34, '#fff3d6', { stroke: true });
    },
  };

  // ---------------- the lessons (one short line at a time, in a dialog over the scene) ----------------
  const LESSONS = {
    smelt: ['Welcome to your forge! Every weapon starts here, in the furnace.', 'Tap a crate to choose your ore. Better ore makes a stronger weapon.', 'Then grab the lever and pump it up and down.', 'Keep the red needle inside the green band until the time runs out.'],
    pour: ['Now we pour the molten metal into the mould.', 'Pull the ring on the chain down to tip the crucible. The FLOW gauge on the left wall shows how fast it runs.', 'Keep the needle in the green band, smoothly, until the mould is full. Too fast splashes; stopping leaves a cold shut!'],
    hammer: ['Time to shape the hot metal on the anvil.', 'A ring shrinks around each glowing spot.', 'Tap just as the ring touches the spot. Perfect hits make a fine blade!'],
    quench: ['Now we harden the blade in water.', 'Tap once: the blade plunges into the tub. Watch the SOAK gauge on the wall fill up.', 'Tap again to pull it out while the gauge is in the green: too soon is soft, too long is brittle.'],
    grind: ['Last, we sharpen the edge on the grindstone.', 'Put your finger on the green START dot.', 'Slide along the dotted line to the tip. Stay on it for a keen edge!'],
    carve: ['Bows are made from wood, not metal.', 'Tap a plank to choose your wood.', 'Put your finger on START and draw the knife along the line.'],
    bend: ['The stave must be bent into shape.', 'Grab the end and pull it down until the tips reach the green pegs.', 'Hold it there, then let go. Pull too far and it cracks!'],
    string: ['Now the bow gets its string.', 'Grab the middle of the string and pull it back to the green mark.', 'Hold it steady there until the arrow flies.'],
    shop: ['Well done, apprentice! You have earned some coins.', 'My shop is open now: tap 🛒 Shop at the bottom.', 'Better ores make stronger weapons. Tools make each step easier. Gems power up your hilt.'],
    fit: ['Now we fit the pieces onto the work.', 'Each piece swings on the crane rope above it.', 'Tap to drop it the moment it is right over its green mark. Crooked pieces make a weak weapon!'],
    assemble: ['Let us put it all together.', 'Tap a grip wrap on the wall, then a gem and a paint pot if you like.', 'Give it a name and tap FINISH. Your customer is waiting!'],
  };
  function lessonUi() {
    const cur = S.v.me.cur, settled = Math.abs(S.cam - Math.max(0, S.steps.indexOf(S.step)) * STATION_W) < 40;
    // the shop's lesson comes first, on the first order where it is open
    const shopTalk = S.v.shopOpen && S.v.tier === S.v.shopTier && !S.lessonDone.shop && !S.run && S.step === S.steps[0];
    const L = S.lessonEl, step = shopTalk ? 'shop' : S.step, lines = LESSONS[step];
    const want = !!lines && settled && (shopTalk || S.teach || (cur.learn && !S.run && !S.lessonDone[step]));
    if (!want) { if (!L.hidden) L.hidden = true; return false; }
    // the dialog sits at the bottom while you choose from the crates up top, otherwise at the top
    L.classList.toggle('low', (step === 'smelt' || step === 'carve') && !cur.mat);
    if (L.hidden || L.dataset.step !== step || Number(L.dataset.i) !== S.lessonI) {
      L.dataset.step = step; L.dataset.i = S.lessonI; L.hidden = false;
      const i = S.lessonI, last = i >= lines.length - 1;
      L.querySelector('.fg-lesson-text').textContent = lines[i];
      L.querySelector('.fg-lesson-dots').innerHTML = lines.map((_, j) => '<i class="' + (j === i ? 'on' : '') + '"></i>').join('');
      L.querySelector('.fg-lesson-go').textContent = last ? 'Got it! ▶' : 'Next ▶';
    }
    return true;
  }
  function lessonNext() {
    const key = S.lessonEl.dataset.step || S.step, lines = LESSONS[key] || [];
    S.api.haptic('tap');
    if (S.lessonI < lines.length - 1) { S.lessonI++; return; }
    S.lessonDone[key] = true; if (key === S.step) S.teach = false; S.lessonI = 0; S.lessonEl.hidden = true;
  }
  // The Forgemaster's portrait in the dialog (head and shoulders, gently talking).
  function portrait() {
    const c = S.portraitCv; if (!c) return; const g = c.getContext('2d'), d = 2; if (c.width !== 112 * d) { c.width = 112 * d; c.height = 112 * d; }
    g.setTransform(d * 0.3, 0, 0, d * 0.3, 56 * d, 172 * d); g.clearRect(-400, -800, 800, 900);
    try { FA().forgemaster(g, { t: S.t, mouth: (Math.sin(S.t * 14) + 1) / 2 * 0.7, blink: (S.t % 3.4) < 0.12 ? 1 : 0, hands: { l: [-110, 40], r: [110, 40] } }); } catch (e) { /* fine */ }
  }

  // ---------------- the run of one step ----------------
  const workScores = () => { const c = S.v.me.cur || {}, s = { ...(c.scores || {}) }; if (c.pours && s.pour == null && c.steps && c.steps.includes('pour')) s.pour = 100; return s; };
  const curW = () => (S.v.weapons || []).find((w) => w.key === S.v.me.cur.type) || { key: 'dagger', parts: ['blade'] };
  const tool = () => (S.v.me.tools || {})[TOOL_OF[S.step]] || 0;
  async function begin(o = {}) {
    if (S.pending || S.run) return;
    const step = S.step; S.pending = true;
    const r0 = await S.api.act({ op: 'begin', step, mat: o.mat });
    S.pending = false;
    if (!r0 || !r0.ok) { S.api.toast((r0 && r0.error) || 'Try again.'); S.api.haptic('error'); if (o.mat) S.sel.mat = null; return; }
    S.api.haptic('turn');
    if (r0.event) { const E = r0.event; S.banners.push({ t: S.t, icon: E.icon, title: E.k === 'spark' ? 'LUCKY SPARK!' : E.k === 'gremlin' ? 'GREMLIN!' : 'PICKPOCKET!', sub: E.text, col: E.k === 'spark' ? '#ffe066' : '#ff7a6a' }); S.api.haptic(E.k === 'spark' ? 'success' : 'error'); if (E.k === 'gremlin') S.shake = 0.35; }
    const r = { step, at: S.t, real: performance.now(), n: S.v.me.cur.pours || 0 };
    if (o.keep && o.keep.pts) { r.pts = o.keep.pts; }
    const st = ST[STATION_OF[step]]; if (st.init) { const keep = r.pts; st.init(r); if (keep) r.pts = keep; }
    S.run = r; S.teach = false;
  }
  async function finish(score) {
    const r = S.run; if (!r || r.finishing) return; r.finishing = true;
    score = clamp(Math.round(score) || 0, 0, 100);
    S.stamp = { score, t: S.t, x: S.ox + 500, y: S.floor - 1300 };
    S.api.haptic(score >= 80 ? 'success' : score >= 40 ? 'select' : 'error');
    const min = (S.v.stepInfo[r.step] || {}).min || 0, wait = Math.max(0, min - (performance.now() - r.real) + 200);
    await new Promise((res) => setTimeout(res, Math.max(wait, 900)));
    const res = await S.api.act({ op: 'score', step: r.step, score });
    if (S.run === r) S.run = null;
    if (!res || !res.ok) { S.api.toast((res && res.error) || 'That didn’t count.'); return; }
    if (res.perk) S.banners.push({ t: S.t, icon: res.perk.icon, title: 'PERFECT! ' + res.perk.name.toUpperCase(), sub: 'Perk: ' + res.perk.about, col: '#ffe066' });
    if (res.combo) { S.banners.push({ t: S.t + (res.perk ? 1.6 : 0), icon: '🔥', title: `COMBO ×${res.combo}!`, sub: `${res.combo} perfect steps in a row: +6 🪙`, col: '#ff9a3d', combo: true }); S.flash = S.t; S.api.haptic('success'); }
    if (res.part && res.part < res.of) { S.v.me.cur.pours = res.part; setTimeout(() => { if (S && !S.run) begin({}); }, 500); }
  }

  // Big cards that drop in over the workshop: a perk, a combo, a lucky spark or a gremlin (one at a time).
  function banners(g, dt) {
    const B = S.banners; while (B.length && S.t - B[0].t > 2.6) B.shift();
    if (S.flash != null && S.t - S.flash < 0.5) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(255,170,60,${0.35 * (1 - (S.t - S.flash) / 0.5)})`; g.fillRect(0, 0, S.cv.width, S.cv.height); g.restore(); }
    const b = B[0]; if (!b || S.t < b.t) return;
    const a = S.t - b.t, inK = Math.min(1, a / 0.25), outK = Math.max(0, (a - 2.2) / 0.4), y = S.floor - 1420 + (1 - inK) * -200 - outK * 200, x = S.ox + 500;
    g.save(); g.globalAlpha = Math.max(0, 1 - outK); g.translate(x, y); const pop = 1 + 0.12 * Math.max(0, 1 - a / 0.3); g.scale(pop, pop);
    g.fillStyle = 'rgba(26,14,8,0.92)'; rr(g, -440, -90, 880, 180, 36); g.fill(); g.lineWidth = 8; g.strokeStyle = b.col; g.stroke();
    if (b.combo) { for (let i = 0; i < 10; i++) { const an = i / 10 * 6.28 + a * 2; S.sp && Math.random() < 0.2 && S.sp.spawn(x + Math.cos(an) * 420, y + Math.sin(an) * 80, 1, 0.8); } }
    text(g, b.icon, -360, 0, 90, '#fff');
    text(g, b.title, 40, -28, 58, b.col, { stroke: true, font: "'Lilita One', sans-serif", weight: 400 });
    text(g, b.sub, 40, 42, 32, '#fff3d6');
    g.restore();
  }

  // ---------------- frame, input, lifecycle ----------------
  function frame(now) {
    if (!S || !S.cv) return; S.raf = requestAnimationFrame(frame);
    if (!S.v || !S.v.me || !S.v.me.cur) return; // no order yet
    const dt = Math.min(0.05, (now - (S.last || now)) / 1000); S.last = now; S.t += dt;
    const cv = S.cv, W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    layout(W, H);
    const g = S.g; g.setTransform(d * S.sc, 0, 0, d * S.sc, 0, 0);
    const idx = Math.max(0, S.steps.indexOf(S.step)), target = idx * STATION_W;
    S.cam = Math.abs(S.cam - target) < 2 ? target : lerp(S.cam, target, Math.min(1, dt * 3.2));
    g.save(); if (S.shake > 0) { S.shake -= dt; g.translate((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16); }
    g.translate(-S.cam + S.offX, 0);
    S.hits = [];
    const first = Math.floor((S.cam - S.offX) / STATION_W), last = Math.floor((S.cam - S.offX + W / S.sc) / STATION_W);
    for (let i = first; i <= last; i++) {
      const key = S.steps[i], ox = i * STATION_W; S.ox = ox;
      wall(g, ox, S.kind); if (!key) continue;
      decor(g, ox, key);
      const st = ST[STATION_OF[key]];
      if (key === S.step || Math.abs(i - idx) <= 1) {
        const live = key === S.step, saveRun = S.run, saveStep = S.step, before = S.hits.length, saveMeter = S.meter, saveHint = S.hint;
        if (!live) { S.run = null; S.meter = () => {}; }
        S.step = key;
        try { st.draw(g, ox); } catch (e) { console.error(e); }
        S.step = saveStep; S.run = saveRun; S.meter = saveMeter; if (!live) S.hint = saveHint;
        if (!live) S.hits.length = before; // only the station you're at takes taps
      }
    }
    S.ox = idx * STATION_W;
    if (S.run) { const st = ST[STATION_OF[S.run.step]]; try { if (st.tick && !S.run.finishing) st.tick(S.run, dt); } catch (e) { console.error(e); } }
    // effects
    S.sp.step(g, dt);
    S.fx = S.fx.filter((f) => S.t - f.t < (f.steam ? 1.4 : 0.9));
    for (const f of S.fx) {
      const a = S.t - f.t;
      if (f.steam) { g.fillStyle = `rgba(230,240,255,${Math.max(0, 0.5 - a * 0.35)})`; g.beginPath(); g.arc(f.x + Math.sin(a * 3 + f.x) * 20, f.y - a * 220, 30 + a * 50, 0, 7); g.fill(); }
      else if (f.curl) { g.strokeStyle = '#f0d6a4'; g.lineWidth = 6; g.beginPath(); g.arc(f.x + f.vx * a, f.y + f.vy * a + 600 * a * a, 14, 0, 5); g.stroke(); }
      else { g.globalAlpha = Math.max(0, 1 - a / 0.9); text(g, f.txt, f.x, f.y - a * 90, 54, f.c, { stroke: true, font: "'Lilita One', sans-serif", weight: 400 }); g.globalAlpha = 1; }
    }
    if (S.stamp && S.t - S.stamp.t < 2.2) stamp(g, S.stamp.x, S.stamp.y, S.stamp.score, S.t - S.stamp.t);
    banners(g, dt);
    // the lesson
    const cur = S.v.me.cur, st = ST[STATION_OF[S.step]];
    const showing = lessonUi();
    if (st && st.teach && (showing || (cur.learn && !S.run)) && Math.abs(S.cam - target) < 40) {
      S.teachT += dt; const [hx, hy, dn] = st.teach.hand(S.teachT); hand(g, S.ox + hx, hy, dn, 0.85);
    } else S.teachT = 0;
    if (showing) portrait();
    const hint = showing ? '' : S.hint || '';
    if (S.hintEl && S.hintEl.dataset.t !== hint) { S.hintEl.dataset.t = hint; S.hintEl.textContent = hint; S.hintEl.hidden = !hint; }
    S.hint = '';
    g.restore();
  }
  // Fit a station (1000 wide, ~1360 tall from its floor up) between the HUD bars: the floor sits just above
  // the hint and the bottom buttons, so nothing stands behind them. On short phones the station shrinks to
  // fit and the next stations peek in at the sides.
  function layout(W, H) {
    const hud = S.host.parentElement, name = hud && hud.querySelector('.fg-hud-name'), key = W + 'x' + H + ':' + (hud ? hud.querySelectorAll('.fg-hud-bot button').length : 0) + (name ? 'n' : '');
    if (S.layKey !== key) {
      S.layKey = key;
      const r0 = S.host.getBoundingClientRect(), top = hud && hud.querySelector('.fg-hud-top'), bot = name || (hud && hud.querySelector('.fg-hud-bot'));
      const topPx = top ? top.getBoundingClientRect().bottom - r0.top + 16 : 90, botPx = bot ? r0.bottom - bot.getBoundingClientRect().top + (name ? 14 : 84) : 160;
      S.sc = Math.min(W / STATION_W, Math.max(80, H - topPx - botPx) / 1360);
      S.floor = (H - botPx) / S.sc - 10;
    }
    S.W = W; S.H = H; S.viewH = H / S.sc; S.offX = (W / S.sc - STATION_W) / 2;
  }
  function toWorld(e) { const r = S.cv.getBoundingClientRect(); return [(e.clientX - r.left) / S.sc + S.cam - S.offX, (e.clientY - r.top) / S.sc]; }
  function onDown(e) {
    e.preventDefault(); try { S.cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const [x, y] = toWorld(e);
    for (const h of (S.hits || []).slice().reverse()) if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) { h.fn(); return; }
    const st = ST[STATION_OF[S.step]]; if (st && st.down) st.down(x, y);
  }
  function onMove(e) { const st = ST[STATION_OF[S.step]]; if (st && st.move) { const [x, y] = toWorld(e); st.move(x, y); } }
  function onUp() { const st = ST[STATION_OF[S.step]]; if (st && st.up) st.up(); }

  function mount(host, api) {
    if (S && S.host === host && S.cv && host.contains(S.cv)) { S.api = api; return; }
    unmount();
    S = fresh(); S.host = host; S.api = api; S.sp = FA().sparks();
    loadProps();
    const cv = document.createElement('canvas'); cv.className = 'fg-ws-canvas'; host.appendChild(cv); S.cv = cv; S.g = cv.getContext('2d');
    const hint = document.createElement('div'); hint.className = 'fg-hint'; hint.hidden = true; host.appendChild(hint); S.hintEl = hint;
    const L = document.createElement('div'); L.className = 'fg-lesson'; L.hidden = true;
    L.innerHTML = '<div class="fg-lesson-card"><canvas class="fg-lesson-face"></canvas><div class="fg-lesson-body"><b class="fg-lesson-who">The Forgemaster</b><p class="fg-lesson-text"></p><div class="fg-lesson-foot"><span class="fg-lesson-dots"></span><button class="fg-lesson-go">Next ▶</button></div></div></div>';
    host.appendChild(L); S.lessonEl = L; S.portraitCv = L.querySelector('canvas'); S.lessonI = 0; S.lessonDone = {};
    L.querySelector('.fg-lesson-go').addEventListener('click', (e) => { e.stopPropagation(); lessonNext(); });
    S.meter = (k) => { const m = document.querySelector('.fg-hud-meter i'); if (m) { m.style.width = Math.round(clamp(k, 0, 1) * 100) + '%'; m.style.background = k > 0.75 ? '#7dff8a' : k > 0.45 ? '#ffd23f' : '#ff6a5a'; } };
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    S.raf = requestAnimationFrame(frame);
  }
  function update(v) {
    if (!S) return;
    const c = v.me.cur; S.v = v;
    const key = v.tier + ':' + (c ? c.type : '');
    if (S.key !== key) { S.key = key; S.run = null; S.sel = { mat: null, grip: 'leather', gem: '', paint: 'natural' }; S.steps = (c && c.steps ? c.steps : []).concat('done'); S.kind = c && c.kind === 'bow' ? 'bow' : 'metal'; S.cam = 0; S.preview = null; }
    const step = c ? (c.step === 'done' ? 'done' : c.step) : 'done';
    if (S.step !== step) { if (S.run && S.run.step !== step && !S.run.finishing) S.run = null; S.step = step; S.teach = false; S.preview = null; S.lessonI = 0; }
  }
  function unmount() { if (!S) return; cancelAnimationFrame(S.raf); if (S.cv) S.cv.remove(); S = null; }
  window.FORGE_SHOP = { mount, update, unmount, teach() { if (S) { S.teach = true; S.teachT = 0; S.lessonI = 0; S.lessonDone[S.step] = false; } }, sel: () => (S ? S.sel : null), get mounted() { return !!S; },
    // for tests: a world point (in the current station) to the canvas's page coordinates
    toPage(wx, wy) { if (!S) return null; const r = S.cv.getBoundingClientRect(); return [r.left + (S.ox + wx - S.cam + S.offX) * S.sc, r.top + wy * S.sc]; }, get floor() { return S ? S.floor : 0; }, get _s() { return S; } };
})();
