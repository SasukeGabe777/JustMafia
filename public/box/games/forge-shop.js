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
  const STATION_OF = { smelt: 'furnace', pour: 'pour', hammer: 'anvil', quench: 'barrel', grind: 'wheel', carve: 'horse', bend: 'jig', string: 'post', assemble: 'bench', done: 'rack' };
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
      run: null, sel: { mat: null, grip: 'leather', gem: '', paint: 'natural' }, step: null, steps: [], kind: 'metal', key: '', pending: false, sp: null, fx: [], teach: false, teachT: 0, stamp: null, partScore: [] };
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
  function partPath(g, part, cx, cy, w, h) {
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
    init(r) { r.heat = 0.25; r.band = 0.55; r.inBand = 0; r.total = 0; r.half = 0.1 * S.v.zone * (S.v.me.cur.learn ? 1.3 : 1) * (1 + 0.2 * tool()); r.ph = Math.random() * 6; r.lever = 0; r.started = 0; },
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
      S.hint = !S.v.me.cur.mat && !r ? 'Tap a crate to pick your ore' : !r ? 'Grab the lever and pump!' : 'Keep the needle in the green band';
      if (r) { S.meter(r.total ? r.inBand / r.total : 1); }
    },
    down(x, y) { if (!S.run && S.v.me.cur.mat && !S.pending) begin({}); if (S.run) { S.run.drag = y; } },
    move(x, y) {
      const r = S.run; if (!r || r.drag == null) return;
      const F = S.floor, nl = clamp((y - (F - 520)) / 230, 0, 1), d = nl - r.lever;
      if (d > 0) { r.heat = clamp(r.heat + d * 0.32, 0, 1); if (!r.started) r.started = S.t; if (d > 0.08) S.api.haptic('tap'); }
      r.lever = nl;
    },
    up() { if (S.run) S.run.drag = null; },
    tick(r, dt) {
      if (r.drag == null) r.lever = Math.max(0, r.lever - dt * 3);
      r.band = 0.55 + Math.sin(S.t * 0.8 + r.ph) * 0.18;
      r.heat = clamp(r.heat - dt * 0.16, 0, 1);
      if (r.started) { r.total += dt; if (Math.abs(r.heat - r.band) <= r.half) r.inBand += dt; if (S.t - r.started >= 7) finish(Math.round(100 * r.inBand / Math.max(0.01, r.total))); }
    },
  };

  // 🫗 Pour: a chain over a pulley tips the crucible; the mould is cut in the shape of the part.
  ST.pour = {
    teach: { say: 'Grab the chain handle and PULL IT DOWN to tip the crucible. Watch the metal fill the mould, and let go right on the green line!', hand(t) { const k = clamp(Math.sin(t * 1.2) * 1.2, 0, 1); return [720, S.floor - 900 + k * 320, true]; } },
    init(r) { const W = curW(); r.part = W.parts[(S.v.me.cur.pours || 0)] || W.parts[0]; r.vol = 0; r.line = 0.62 + Math.random() * 0.22; r.pull = 0; r.poured = false; r.relAt = 0; r.rate = 0.34 * (1 - 0.12 * tool()) / Math.sqrt(S.v.zone) * (S.v.me.cur.learn ? 0.8 : 1); },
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
      g.save(); partPath(g, part, ccx, ccy, 600, 200); g.fillStyle = '#3a2a1a'; g.fill(); g.clip();
      const fill = r ? Math.min(1.15, r.vol) : 0, top = ccy + 100 - 200 * Math.min(1, fill);
      const gr = g.createLinearGradient(0, top, 0, ccy + 100); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.25, MOLTEN[mat] || '#ffb070'); gr.addColorStop(1, '#c2410f');
      g.fillStyle = gr; g.fillRect(mx, top, mw, ccy + 100 - top + 4);
      g.restore(); partPath(g, part, ccx, ccy, 600, 200); ink(g, 6);
      // the fill line
      const lineY = ccy + 100 - 200 * (r ? r.line : 0.75);
      g.setLineDash([24, 16]); g.strokeStyle = '#7dff8a'; g.lineWidth = 8; g.beginPath(); g.moveTo(mx - 10, lineY); g.lineTo(mx + mw + 10, lineY); g.stroke(); g.setLineDash([]);
      // the stream
      if (r && r.flow > 0.01) {
        const lipX = cx + Math.cos(Math.PI - tilt) * -170 * -1, lipY = cy - 120 + Math.sin(tilt) * 160;
        const sx = cx - 160 * Math.cos(tilt) + 0, sy = cy - 100 + 160 * Math.sin(tilt);
        void lipX; void lipY;
        g.strokeStyle = MOLTEN[mat] || '#ffb070'; g.lineWidth = 10 + r.flow * 30 + Math.sin(S.t * 40) * 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx - 30, (sy + top) / 2, ccx - 120, Math.max(top, my)); g.stroke(); g.lineCap = 'butt';
        if (Math.random() < 0.5) S.sp.spawn(ccx - 120, Math.max(top, my), 2, 0.5);
      }
      if (r && r.vol > 1) { g.fillStyle = MOLTEN[mat]; g.beginPath(); g.ellipse(mx + mw + 30, my + mh + 10, 60 + (r.vol - 1) * 300, 18, 0, 0, 7); g.fill(); }
      const ofText = W.parts.length > 1 ? `Mould ${((r && r.n) || (S.v.me.cur.pours || 0)) + 1}/${W.parts.length}, the ${part}` : `The ${part}`;
      S.hint = !r ? `${ofText}: pull the ring` : r.poured && !r.relAt ? 'Let go on the green line!' : 'Pull down to pour';
      if (r) { const err = Math.abs(Math.min(1, r.vol) - r.line); S.meter(r.poured ? (r.vol > 1 ? 0.2 : 1 - err * 3) : 1); }
    },
    down(x, y) { const hy = S.floor - 900 + (S.run ? S.run.pull : 0) * 320; if (Math.hypot(x - (S.ox + 720), y - hy) > 170) return; if (!S.run && !S.pending) begin({}); if (S.run) S.run.drag = y - S.run.pull * 320; },
    move(x, y) { const r = S.run; if (!r || r.drag == null || r.relAt) return; r.pull = clamp((y - r.drag) / 320, 0, 1); },
    up() { const r = S.run; if (r) { r.drag = null; if (r.poured && !r.relAt) r.relAt = S.t; } },
    tick(r, dt) {
      if (r.drag == null) r.pull = Math.max(0, r.pull - dt * 2.5);
      r.flow = Math.max(0, r.pull - 0.18) * 1.2;
      if (r.flow > 0) { r.vol += Math.min(1, r.flow) * r.rate * dt; r.poured = true; if (Math.random() < 0.2) S.api.haptic('tap'); }
      if (r.relAt && r.flow <= 0.01 && S.t - r.relAt > 0.7) { const err = Math.abs(Math.min(1, r.vol) - r.line); finish(Math.round(r.vol > 1.0 ? Math.max(0, 30 - (r.vol - 1) * 200) : Math.max(0, 100 - err * 420))); }
      if (S.t - r.at > 20 && !r.relAt) finish(r.poured ? 30 : 0);
    },
  };
  function chain(g, x1, y1, x2, y2, col) {
    const n = Math.max(3, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34));
    for (let i = 0; i < n; i++) { const k = i / n, x = lerp(x1, x2, k), y = lerp(y1, y2, k); g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); g.ellipse(x, y, i % 2 ? 8 : 14, i % 2 ? 18 : 12, 0, 0, 7); g.stroke(); }
  }

  // 🔨 Hammer: the blank glows on the anvil; strike each spot as its ring closes.
  const ANVIL_Y = () => S.floor - 548; // the blank's centre line, on the anvil's face
  ST.anvil = {
    teach: { say: 'Tap the glowing spot on the blade JUST as the shrinking ring reaches it. Every good strike shapes the metal!', hand(t) { const k = (t % 1.6) / 1.6; return [520, ANVIL_Y() + 70, k > 0.62 && k < 0.75]; } },
    init(r) {
      const n = 5 + Math.min(5, S.v.tier || 0); r.spots = []; r.i = 0; r.scores = []; r.next = 0.8; r.win = 0.17 * S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.dur = (1.15 - Math.min(0.35, (S.v.tier || 0) * 0.05)) * (S.v.me.cur.learn ? 1.25 : 1); r.swing = 0; r.sx = 0; r.sy = 0;
      for (let k = 0; k < n; k++) r.spots.push({ x: 240 + Math.random() * 520, y: -30 + Math.random() * 60, at: null });
    },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'hammer' ? S.run : null, mat = S.v.me.cur.mat || 'iron';
      // the anvil on its log; the blank lies on the anvil's face
      FA().props.stump(g, ox + 500, F, 300, 230);
      spr(g, 'anvil', ox + 500, F - 236, 290);
      const by = ANVIL_Y(), done = r ? r.i / r.spots.length : 0;
      g.save(); g.globalCompositeOperation = 'lighter'; const hg = g.createRadialGradient(ox + 500, by, 0, ox + 500, by, 420); hg.addColorStop(0, `rgba(255,150,50,${0.35 - done * 0.15})`); hg.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = hg; g.fillRect(ox, by - 420, STATION_W, 840); g.restore();
      FA().weapon(g, { type: curW().key, mat, grip: 'leather' }, ox + 130, by, 740, 0, { hot: 0.85 - done * 0.3, stage: done < 0.5 ? 'cast' : null });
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

  // 🌊 Quench: hold the blade in the tongs; drag it down into the barrel at the right glow.
  const GLOW = [[255, 255, 235], [255, 236, 120], [255, 160, 40], [214, 50, 30], [130, 30, 20], [70, 60, 60]];
  const glowAt = (k) => { k = clamp(k, 0, 0.9999) * (GLOW.length - 1); const i = Math.floor(k), f = k - i, a = GLOW[i], b = GLOW[i + 1]; return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(',')})`; };
  const QUENCH_REST = () => S.floor - 850; // where the tongs hold the blade before you plunge it
  ST.barrel = {
    teach: { say: 'The blade is cooling in your tongs. When its glow matches the colour marked on the barrel, DRAG it down into the water!', hand(t) { const k = clamp((t % 3) - 1.6, 0, 1); return [500, QUENCH_REST() + k * 450, k > 0]; } },
    init(r) { r.target = 0.48 + (Math.random() - 0.5) * 0.2; r.cool = 5.0 * (1 + 0.25 * tool()) * Math.sqrt(S.v.zone) * (S.v.me.cur.learn ? 1.3 : 1); r.k = 0; r.y = 0; r.plunged = null; r.half = 0.095 * S.v.zone * (S.v.me.cur.learn ? 1.3 : 1); },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'quench' ? S.run : null, mat = S.v.me.cur.mat || 'iron';
      // the colour chart painted on the wall
      const sx = ox + 100, sw = 800, sy = F - 1250;
      FA().props.pegboard(g, sx - 30, sy - 40, sw + 60, 150);
      for (let i = 0; i < 60; i++) { g.fillStyle = glowAt(i / 60); g.fillRect(sx + sw * i / 60, sy, sw / 60 + 1, 70); }
      g.strokeStyle = '#1a0e08'; g.lineWidth = 6; g.strokeRect(sx, sy, sw, 70);
      if (r) { g.strokeStyle = '#7dff8a'; g.lineWidth = 10; g.strokeRect(sx + sw * (r.target - r.half), sy - 14, sw * r.half * 2, 98); const px = sx + sw * clamp(r.k, 0, 1); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(px, sy + 80); g.lineTo(px - 20, sy + 120); g.lineTo(px + 20, sy + 120); g.closePath(); g.fill(); ink(g, 4); }
      S.hint = r && S.t - r.at < 2.1 ? 'Pulling it from the fire…' : r ? 'At the green glow, drag it in!' : 'Touch the tongs to begin';
      // the quench tub; the blade, point down, held in the tongs above it
      const top = F - 300;
      const yy = r ? (r.plunged != null ? Math.min(top + 120, r.y + (S.t - r.plunged) * 900) : r.y) : QUENCH_REST();
      const col = glowAt(r ? r.k : 0);
      const tub = () => FA().props.tub(g, ox + 500, F, 560, 290, S.t);
      tub();
      g.save(); g.beginPath(); g.rect(ox, 0, STATION_W, top + 4); g.clip(); // what has gone into the water is hidden
      g.save(); g.translate(ox + 500, yy);
      g.shadowColor = col; g.shadowBlur = r ? 60 * (1 - r.k) : 0; g.fillStyle = col;
      g.beginPath(); g.moveTo(-40, -40); g.lineTo(40, -40); g.lineTo(40, 250); g.lineTo(0, 320); g.lineTo(-40, 250); g.closePath(); g.fill(); g.shadowBlur = 0; ink(g, 6);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-26, -20, 10, 260);
      spr(g, 'tongs', 0, -10, 300);
      g.restore(); g.restore();
      if (r && r.plunged != null) for (let i = 0; i < 3; i++) S.fx.push({ steam: true, x: ox + 330 + Math.random() * 340, y: top, t: S.t });
      void mat;
      if (r && r.plunged != null) { const off = Math.abs(r.k - r.target); S.meter(1 - Math.max(0, off - r.half * 0.35) * 3.8); }
    },
    down(x, y) { if (!S.run && !S.pending) { begin({}); } if (S.run) S.run.drag = y - S.run.y; },
    move(x, y) { const r = S.run; if (!r || r.drag == null || r.plunged != null) return; r.y = clamp(y - r.drag, S.floor - 1000, S.floor - 300); if (r.y >= S.floor - 520 && S.t - r.at >= 2.1) { r.plunged = S.t; S.api.haptic('select'); } },
    up() { if (S.run) S.run.drag = null; },
    tick(r, dt) {
      if (!r.y) r.y = QUENCH_REST();
      if (r.plunged == null) { r.k = S.t - r.at < 2.1 ? 0 : (S.t - r.at - 2.1) / r.cool; if (r.drag == null && r.y > QUENCH_REST()) r.y = Math.max(QUENCH_REST(), r.y - dt * 600); }
      if (r.k >= 1 && r.plunged == null) { r.plunged = S.t; r.k = 1; }
      if (r.plunged != null && S.t - r.plunged > 1.2) { const off = Math.abs(r.k - r.target); finish(Math.max(0, Math.round(100 - Math.max(0, off - r.half * 0.35) * 380))); }
    },
  };

  // Tracing (Grind, Carve): follow the dotted line from the start dot to the end.
  function traceInit(r, amp) { r.pts = []; const a = Math.random() * 6, n = 60; for (let i = 0; i <= n; i++) { const x = i / n; r.pts.push([100 + x * 800, Math.sin(x * 5 + a) * amp + Math.sin(x * 11 + a * 2) * amp * 0.3]); } r.prog = 0; r.on = 0; r.samples = 0; r.tol = 42 * S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.fx = null; r.fy = null; }
  function traceMove(r, x, y, baseY, onHit) {
    const fx = x - S.ox, fy = y - baseY, P = r.pts, n = P.length - 1;
    let best = -1, bd = 1e9; const from = Math.floor(r.prog * n), to = Math.min(n, from + 6);
    for (let i = from; i <= to; i++) { const d = Math.hypot(P[i][0] - fx, P[i][1] - fy); if (d < bd) { bd = d; best = i; } }
    if (best / n > r.prog) r.prog = best / n;
    r.samples++; const on = Math.abs(P[best][1] - fy) <= r.tol; if (on) { r.on++; onHit(x, y); } else if (Math.random() < 0.1) S.api.haptic('warn');
    r.fx = x; r.fy = y;
  }
  function traceDraw(g, r, ox, baseY, col, doneCol) {
    const P = r ? r.pts : null; if (!P) return;
    g.setLineDash([16, 14]); g.strokeStyle = col; g.lineWidth = 8; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(ox + x, baseY + y) : g.moveTo(ox + x, baseY + y))); g.stroke(); g.setLineDash([]);
    const upto = Math.floor(r.prog * (P.length - 1));
    g.strokeStyle = doneCol; g.lineWidth = 14; g.beginPath(); for (let i = 0; i <= upto; i++) { const [x, y] = P[i]; if (i) g.lineTo(ox + x, baseY + y); else g.moveTo(ox + x, baseY + y); } g.stroke();
    if (r.prog === 0) { g.fillStyle = '#7dff8a'; g.beginPath(); g.arc(ox + P[0][0], baseY + P[0][1], 34 + Math.sin(S.t * 6) * 6, 0, 7); g.fill(); ink(g, 4); text(g, 'START', ox + P[0][0], baseY + P[0][1], 22, '#1a0e08'); }
  }
  // ⚙️ Grind: the wheel spins below; follow the edge of the blade.
  ST.wheel = {
    teach: { say: 'Put your finger on the green START dot and slide it along the dotted edge, all the way to the tip. Stay on the line!', hand(t) { const k = (t % 3.2) / 3.2; return [100 + k * 800, S.floor - 720 + Math.sin(k * 5) * 70, true]; } },
    init(r) { traceInit(r, 70); r.rot = 0; },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'grind' ? S.run : null, mat = S.v.me.cur.mat || 'iron', lv = tool();
      // the grindstone (a real one), its wheel humming: motion streaks across its face
      FA().props.shadow(g, ox + 500, F, 560); spr(g, 'grindstone', ox + 500, F + 10, 520 + lv * 20);
      S.rot = (S.rot || 0) + 0.2; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 6; for (let i = 0; i < 3; i++) { const a = S.rot + i * 2.1; g.beginPath(); g.arc(ox + 500, F - 330, 150, a, a + 0.6); g.stroke(); }
      FA().weapon(g, { type: curW().key, mat, grip: 'leather' }, ox + 60, F - 720, 880, 0, {});
      S.hint = !r ? 'Touch the green START dot' : 'Follow the dotted edge to the tip';
      if (!r) { if (!S.preview || S.preview.step !== 'grind') { S.preview = { step: 'grind' }; traceInit(S.preview, 70); } traceDraw(g, S.preview, ox, F - 720, 'rgba(255,255,255,0.7)', '#e8f2ff'); return; }
      traceDraw(g, r, ox, F - 720, 'rgba(255,255,255,0.85)', '#e8f2ff');
      S.meter(r.samples ? r.on / r.samples : 1);
    },
    down(x, y) { if (!S.run && !S.pending) { begin({ keep: S.preview }); return; } if (S.run) { S.run.down = true; this.move(x, y); } },
    move(x, y) { const r = S.run; if (!r || !r.down || r.step !== 'grind') return; traceMove(r, x, y, S.floor - 720, (hx, hy) => { if (Math.random() < 0.6) S.sp.spawn(hx, hy, 3, 0.6); }); },
    up() { if (S.run) S.run.down = false; },
    tick(r) { if (r.prog >= 0.995) finish(Math.round(100 * Math.min(1, (r.on / Math.max(1, r.samples)) * 1.05))); if (S.t - r.at > 16) finish(Math.round(100 * r.prog * (r.samples ? r.on / r.samples : 0))); },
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
      S.hint = !S.v.me.cur.mat && !r ? 'Tap a plank to pick your wood' : !r ? 'Touch the green START dot' : 'Draw the knife along the line';
      if (!r) { if (!S.preview || S.preview.step !== 'carve') { S.preview = { step: 'carve' }; traceInit(S.preview, 40); } traceDraw(g, S.preview, ox, F - 560, 'rgba(60,30,10,0.85)', '#fff3d6'); return; }
      traceDraw(g, r, ox, F - 560, 'rgba(60,30,10,0.85)', '#fff3d6');
      if (r.fx != null) { g.save(); g.translate(r.fx, r.fy); g.fillStyle = tool() >= 2 ? '#e8eef4' : '#9aa3ad'; g.fillRect(-90, -10, 180, 20); ink(g, 4); g.fillStyle = '#6a4a2a'; g.fillRect(-130, -16, 40, 32); g.fillRect(90, -16, 40, 32); g.restore(); }
      S.meter(r.samples ? r.on / r.samples : 1);
    },
    down(x, y) { if (!S.v.me.cur.mat) return; if (!S.run && !S.pending) { begin({ keep: S.preview }); return; } if (S.run) { S.run.down = true; this.move(x, y); } },
    move(x, y) { const r = S.run; if (!r || !r.down || r.step !== 'carve') return; traceMove(r, x, y, S.floor - 560, (hx, hy) => { if (Math.random() < 0.35) S.fx.push({ curl: true, x: hx, y: hy, t: S.t, vx: (Math.random() - 0.3) * 300, vy: -200 - Math.random() * 200 }); }); },
    up() { if (S.run) S.run.down = false; },
    tick(r) { if (r.prog >= 0.995) finish(Math.round(100 * Math.min(1, (r.on / Math.max(1, r.samples)) * 1.05))); if (S.t - r.at > 16) finish(Math.round(100 * r.prog * (r.samples ? r.on / r.samples : 0))); },
  };

  // 🌙 Bend: steam the stave, then pull its tip down into the jig to the green pegs, and hold.
  ST.jig = {
    teach: { say: 'Grab the end of the stave and pull it DOWN to the green pegs. Hold it there steady, then let go. Pull too far and it cracks!', hand(t) { const k = clamp(Math.sin(t * 0.9) * 1.3, 0, 1); return [880, S.floor - 760 + k * 300, true]; } },
    init(r) { r.bend = 0; r.target = 0.55 + Math.random() * 0.2; r.half = 0.1 * S.v.zone * (1 + 0.2 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.held = 0; r.inBand = 0; r.cracked = false; r.touched = false; },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'bend' ? S.run : null, mat = S.v.me.cur.mat || 'ash';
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
      FA().weapon(g, { type: curW().key, mat, grip: 'leather' }, 0, 0, L, 0, { stage: r && r.cracked ? 'stave' : 'bent', bend: Math.min(1, bend) });
      g.restore();
      g.fillStyle = '#3a3e44'; rr(g, ox + 460, F - 800, 80, 80, 10); g.fill(); ink(g, 5);
      if (r && r.cracked) text(g, '💥 CRACK!', ox + 500, F - 1060, 64, '#ff5a4a', { stroke: true });
      if (Math.random() < 0.06) S.fx.push({ steam: true, x: ox + 380 + Math.random() * 240, y: F - 160, t: S.t }); // from the steam box underneath
      S.hint = !r ? 'Pull the stave’s end down' : r.cracked ? 'Cracked!' : 'Hold the tips at the green pegs';
      if (r) { S.meter(r.held ? r.inBand / r.held : 1); }
    },
    down(x, y) { if (!S.run && !S.pending) begin({}); const r = S.run; if (r) { r.drag = y; r.base = r.bend; r.touched = true; } },
    move(x, y) { const r = S.run; if (!r || r.drag == null || r.cracked) return; r.bend = clamp(r.base + (y - r.drag) / 420, 0, 1.3); if (r.bend > 1.15) { r.cracked = true; S.api.haptic('error'); S.shake = 0.3; } },
    up() { const r = S.run; if (!r) return; r.drag = null; if (r.touched && (r.held > 0.4 || r.cracked)) r.release = S.t; },
    tick(r, dt) {
      if (r.drag != null && !r.cracked) { if (r.bend > 0.15) { r.held += dt; if (Math.abs(r.bend - r.target) <= r.half) { r.inBand += dt; if (Math.random() < 0.15) S.api.haptic('tap'); } } }
      else if (!r.cracked && r.drag == null && !r.release) r.bend = Math.max(0, r.bend - dt * 1.5);
      if (r.cracked) return finish(15);
      if (r.release != null || r.inBand >= 1.6) {
        const acc = Math.max(0, 100 - Math.abs(r.bend - r.target) * 300), steady = 100 * r.inBand / Math.max(0.5, r.held);
        finish(Math.round(Math.min(100, 0.45 * acc + 0.55 * steady + (r.inBand >= 1.6 ? 10 : 0))));
      }
      if (S.t - r.at > 15) finish(Math.round(100 * r.inBand / Math.max(1, r.held) * 0.6));
    },
  };

  // 🧵 String: draw the string back to the mark and hold it steady; it lets fly on its own.
  ST.post = {
    teach: { say: 'Hold the middle of the string and pull it back to the green mark. Keep it steady there until the arrow flies!', hand(t) { const k = clamp(Math.sin(t * 0.9) * 1.3, 0, 1); return [420 + k * 360 * 0.7, S.floor - 760, true]; } },
    init(r) { r.draw = 0; r.target = 0.62 + Math.random() * 0.18; r.half = 0.09 * S.v.zone * (1 + 0.25 * tool()) * (S.v.me.cur.learn ? 1.3 : 1); r.inBand = 0; r.held = 0; r.shot = null; r.wobble = 0; },
    draw(g, ox) {
      const F = S.floor, r = S.run && S.run.step === 'string' ? S.run : null, mat = S.v.me.cur.mat || 'ash';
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
      FA().weapon(g, { type: curW().key, mat, grip: 'leather', paint: null }, shake, 0, 900, 0, { draw: r ? (r.shot != null ? 0 : r.draw) : 0, arrow: !!r && r.shot == null });
      g.restore();
      if (r && r.shot != null) { const k = Math.min(1, (S.t - r.shot) * 3), ax = lerp(bx - 260, ox + 160, k), ay = lerp(by, F - 1150, k); g.strokeStyle = '#7a5230'; g.lineWidth = 10; g.beginPath(); g.moveTo(ax + 300, ay + 40 * (1 - k)); g.lineTo(ax, ay); g.stroke(); }
      S.hint = !r ? 'Grab the middle of the string' : 'Hold it at the green mark';
      if (r) S.meter(r.held ? r.inBand / r.held : 1);
    },
    down(x, y) { if (!S.run && !S.pending) begin({}); const r = S.run; if (r && r.shot == null) { r.drag = x - r.draw * 420; } },
    move(x) { const r = S.run; if (!r || r.drag == null || r.shot != null) return; r.draw = clamp((x - r.drag) / 420, 0, 1.15); },
    up() { const r = S.run; if (!r || r.shot != null) return; r.drag = null; if (r.held > 0.3) { r.shot = S.t; S.api.haptic('success'); } },
    tick(r, dt) {
      if (r.shot == null) {
        if (r.drag == null) r.draw = Math.max(0, r.draw - dt * 3);
        if (r.draw > 0.2) { r.held += dt; if (Math.abs(r.draw - r.target) <= r.half) { r.inBand += dt; if (Math.random() < 0.12) S.api.haptic('tap'); } }
        if (r.inBand >= 1.4) { r.shot = S.t; S.api.haptic('success'); }
      } else if (S.t - r.shot > 0.6) finish(Math.round(Math.min(100, 100 * r.inBand / Math.max(0.6, r.held) * (r.inBand >= 1.4 ? 1.05 : 0.85))));
      if (S.t - r.at > 15 && r.shot == null) { r.shot = S.t; }
    },
  };

  // 🛠️ Assemble: the bench. Wraps hang on the wall, gems sit in a box, paint pots on the shelf.
  ST.bench = {
    teach: { say: 'Put it together! Tap a grip wrap on the wall, a gem from the box if you have one, and a paint pot. Then name it and tap FINISH.', hand(t) { const k = Math.floor(t / 1.5) % 3; return [[200, S.floor - 1180], [500, S.floor - 1180], [300, S.floor - 330]][k].concat([((t / 1.5) % 1) > 0.5]); } },
    draw(g, ox) {
      const F = S.floor, v = S.v, cur = v.me.cur, mat = cur.mat || 'iron', sel = S.sel;
      FA().props.shadow(g, ox + 500, F, 560); spr(g, 'table', ox + 500, F + 10, 300); S.hint = ''; // the name field and FINISH sit where the hint would
      // the weapon, assembled live
      const w = { type: curW().key, mat, grip: sel.grip, gem: sel.gem || null, paint: sel.paint === 'natural' ? null : sel.paint };
      if (FA().isBow(w)) { g.save(); g.translate(ox + 500, F - 760); g.rotate(-Math.PI / 2); FA().weapon(g, w, 0, 0, 760, 0, {}); g.restore(); }
      else FA().weapon(g, w, ox + 100, F - 720, 800, 0, { shine: S.t * 0.4 });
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
    pour: ['Now we pour the molten metal into the mould.', 'Grab the ring on the chain and pull it down slowly.', 'Let go when the metal reaches the green line. Too much spills!'],
    hammer: ['Time to shape the hot metal on the anvil.', 'A ring shrinks around each glowing spot.', 'Tap just as the ring touches the spot. Perfect hits make a fine blade!'],
    quench: ['Now we harden the blade in water.', 'Watch the blade cool, and the colour strip on the wall.', 'When the glow matches the green box, drag the blade down into the water.'],
    grind: ['Last, we sharpen the edge on the grindstone.', 'Put your finger on the green START dot.', 'Slide along the dotted line to the tip. Stay on it for a keen edge!'],
    carve: ['Bows are made from wood, not metal.', 'Tap a plank to choose your wood.', 'Put your finger on START and draw the knife along the line.'],
    bend: ['The stave must be bent into shape.', 'Grab the end and pull it down until the tips reach the green pegs.', 'Hold it there, then let go. Pull too far and it cracks!'],
    string: ['Now the bow gets its string.', 'Grab the middle of the string and pull it back to the green mark.', 'Hold it steady there until the arrow flies.'],
    shop: ['Well done, apprentice! You have earned some coins.', 'My shop is open now: tap 🛒 Shop at the bottom.', 'Better ores make stronger weapons. Tools make each step easier. Gems power up your hilt.'],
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
  const curW = () => (S.v.weapons || []).find((w) => w.key === S.v.me.cur.type) || { key: 'dagger', parts: ['blade'] };
  const tool = () => (S.v.me.tools || {})[TOOL_OF[S.step]] || 0;
  async function begin(o = {}) {
    if (S.pending || S.run) return;
    const step = S.step; S.pending = true;
    const r0 = await S.api.act({ op: 'begin', step, mat: o.mat });
    S.pending = false;
    if (!r0 || !r0.ok) { S.api.toast((r0 && r0.error) || 'Try again.'); S.api.haptic('error'); if (o.mat) S.sel.mat = null; return; }
    S.api.haptic('turn');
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
    if (res.part && res.part < res.of) { S.v.me.cur.pours = res.part; setTimeout(() => { if (S && !S.run) begin({}); }, 500); }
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
  window.FORGE_SHOP = { mount, update, unmount, teach() { if (S) { S.teach = true; S.teachT = 0; S.lessonI = 0; S.lessonDone[S.step] = false; } }, sel: () => (S ? S.sel : null), get mounted() { return !!S; } };
})();
