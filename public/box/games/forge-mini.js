'use strict';
// JustForge phone mini-games (one per crafting step, plus the horseshoe odd job). Each runs in a
// full-screen overlay outside the phone's morphed screen, so updates never interrupt it.
//   FORGE_MINI.open(kind, opts, onDone(score 0..100)) -> { close() }
//   opts: { zone (difficulty: >1 easier), tool (0..3), w (the weapon: type, mat), part, parts, min (ms), haptic(kind) }
// A game that ends faster than opts.min waits (with its result on screen) before reporting, since
// the server refuses steps finished impossibly fast.
(function () {
  const FA = () => window.FORGE_ART;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TITLES = {
    smelt: ['🔥 Smelt', 'HOLD to pump the bellows. Keep the heat needle in the glowing band!'],
    pour: ['🫗 Pour', 'HOLD to pour. Let go right on the line. Don’t spill!'],
    hammer: ['🔨 Hammer', 'TAP each spot just as the ring closes on it.'],
    quench: ['🌊 Quench', 'Watch the metal cool. TAP to plunge when it matches the target glow.'],
    grind: ['⚙️ Grind', 'DRAG along the dotted edge, left to right. Stay on the line!'],
    job: ['🐴 Odd job: horseshoes', 'TAP when the hammer swings over the glowing shoe.'],
  };
  const GAMES = {};

  // ---------------- Smelt: hold to heat, keep the needle in the band ----------------
  GAMES.smelt = {
    len: 7,
    setup(S) { S.heat = 0.2; S.band = 0.55; S.inBand = 0; S.total = 0; S.half = 0.09 * S.o.zone * (1 + 0.22 * S.o.tool); S.ph = Math.random() * 6; S.sp = S.fa.sparks(); },
    frame(S, g, W, H, dt) {
      const t = S.t;
      S.band = 0.55 + Math.sin(t * 0.9 + S.ph) * 0.2 + Math.sin(t * 2.1) * 0.05;
      S.heat += (S.down ? 0.75 : -0.55) * dt; S.heat = clamp(S.heat, 0, 1);
      if (t > 0.8) { S.total += dt; if (Math.abs(S.heat - S.band) <= S.half) S.inBand += dt; }
      g.fillStyle = '#1a0f0b'; g.fillRect(0, 0, W, H);
      S.fa.furnace(g, W * 0.38, H * 0.86, Math.min(W * 0.7, H * 0.7), t, S.heat);
      // bellows
      const bx = W * 0.38, by = H * 0.9, squash = S.down ? 0.55 + 0.1 * Math.sin(t * 20) : 1;
      g.save(); g.translate(bx - W * 0.33, by); g.fillStyle = '#7a4a2a'; g.beginPath(); g.moveTo(0, -H * 0.05 * squash); g.lineTo(W * 0.16, -H * 0.02); g.lineTo(W * 0.16, H * 0.02); g.lineTo(0, H * 0.05 * squash); g.closePath(); g.fill(); g.restore();
      // gauge
      const gx = W * 0.82, gy = H * 0.14, gh = H * 0.66, gw = Math.max(26, W * 0.08);
      const gr = g.createLinearGradient(0, gy + gh, 0, gy); gr.addColorStop(0, '#2a3a6a'); gr.addColorStop(0.5, '#ff8a2a'); gr.addColorStop(1, '#fff3c0'); g.fillStyle = gr; g.fillRect(gx - gw / 2, gy, gw, gh);
      const bt = gy + gh * (1 - S.band - S.half), bh = gh * S.half * 2, on = Math.abs(S.heat - S.band) <= S.half;
      g.strokeStyle = on ? '#7dff8a' : '#ffffff'; g.lineWidth = 4; g.strokeRect(gx - gw / 2 - 6, bt, gw + 12, bh);
      g.fillStyle = on ? 'rgba(125,255,138,0.25)' : 'rgba(255,255,255,0.15)'; g.fillRect(gx - gw / 2 - 6, bt, gw + 12, bh);
      const ny = gy + gh * (1 - S.heat); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(gx - gw / 2 - 18, ny); g.lineTo(gx - gw / 2 - 4, ny - 9); g.lineTo(gx - gw / 2 - 4, ny + 9); g.closePath(); g.fill();
      if (on && Math.random() < 0.3) S.sp.spawn(W * 0.38, H * 0.6, 2, 0.6); S.sp.step(g, dt);
      S.meter(S.total ? S.inBand / S.total : 1);
      if (t >= this.len) S.end(Math.round(100 * (S.total ? S.inBand / S.total : 0)));
    },
  };

  // ---------------- Pour: hold to fill the mould, stop on the line ----------------
  GAMES.pour = {
    setup(S) { S.fill = 0; S.line = 0.62 + Math.random() * 0.25; S.rate = 0.32 * (1 - 0.12 * S.o.tool) / Math.sqrt(S.o.zone); S.poured = false; S.done = false; S.wait = 0; S.spill = 0; },
    frame(S, g, W, H, dt) {
      const t = S.t;
      if (S.down && !S.done) { S.fill += S.rate * dt * (1 + S.fill * 0.6); S.poured = true; }
      if (!S.down && S.poured && !S.done) { S.done = true; S.wait = 0; }
      if (S.done) S.wait += dt;
      g.fillStyle = '#1b1210'; g.fillRect(0, 0, W, H);
      const mx = W * 0.2, mw = W * 0.6, my = H * 0.3, mh = H * 0.5;
      g.fillStyle = '#5a4a3e'; g.fillRect(mx - 14, my - 14, mw + 28, mh + 28);
      g.fillStyle = '#20160f'; g.fillRect(mx, my, mw, mh);
      const f = Math.min(1.08, S.fill), fy = my + mh * (1 - Math.min(1, f));
      const gr = g.createLinearGradient(0, fy, 0, my + mh); gr.addColorStop(0, '#fff2a0'); gr.addColorStop(0.3, '#ffae3a'); gr.addColorStop(1, '#c2410f'); g.fillStyle = gr; g.fillRect(mx, fy, mw, my + mh - fy);
      if (S.fill > 1) { S.spill = S.fill - 1; g.fillStyle = '#ff8a2a'; g.fillRect(mx - 14, my + mh + 14, mw + 28, 8 + S.spill * 60); }
      const ly = my + mh * (1 - S.line); g.setLineDash([12, 8]); g.strokeStyle = '#7dff8a'; g.lineWidth = 4; g.beginPath(); g.moveTo(mx - 24, ly); g.lineTo(mx + mw + 24, ly); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#7dff8a'; g.font = 'bold 18px sans-serif'; g.textAlign = 'left'; g.fillText('FILL LINE', mx + mw + 4 > W - 90 ? mx : mx + mw - 80, ly - 10);
      // the crucible and the stream
      const cx = W * 0.5, cy = H * 0.14, tilt = S.down && !S.done ? 0.7 : 0.1;
      g.save(); g.translate(cx + 40, cy); g.rotate(-tilt); g.fillStyle = '#3a3a40'; g.beginPath(); g.moveTo(-60, -30); g.lineTo(40, -30); g.lineTo(30, 30); g.lineTo(-50, 30); g.closePath(); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 4; g.stroke(); g.restore();
      if (S.down && !S.done) { g.strokeStyle = '#ffb03a'; g.lineWidth = 10 + Math.sin(t * 30) * 2; g.beginPath(); g.moveTo(cx - 10, cy + 20); g.lineTo(cx - 6, fy); g.stroke(); }
      const err = Math.abs(Math.min(1, S.fill) - S.line), sc = S.fill > 1.0 ? Math.max(0, 30 - S.spill * 200) : Math.max(0, 100 - err * 420);
      S.meter(S.poured ? sc / 100 : 1);
      if (S.o.parts > 1) { g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(`Mould ${S.o.part} of ${S.o.parts}`, W / 2, my + mh + 60); }
      if (S.done && S.wait > 0.6) S.end(Math.round(sc));
      if (t > 14 && !S.done) S.end(Math.round(S.poured ? sc : 0));
    },
  };

  // ---------------- Hammer: tap each spot as its ring closes ----------------
  GAMES.hammer = {
    setup(S) {
      const n = 6 + Math.min(6, S.o.tier || 0); S.spots = []; S.i = 0; S.scores = []; S.next = 0.6; S.fx = []; S.sp = S.fa.sparks();
      S.win = 0.16 * S.o.zone * (1 + 0.25 * S.o.tool); S.dur = 1.05 - Math.min(0.35, (S.o.tier || 0) * 0.05);
      for (let k = 0; k < n; k++) S.spots.push({ x: 0.18 + Math.random() * 0.64, y: 0.3 + Math.random() * 0.4, at: null });
      S.blank = S.o.w;
    },
    frame(S, g, W, H, dt) {
      const t = S.t;
      g.fillStyle = '#16100d'; g.fillRect(0, 0, W, H);
      S.fa.anvil(g, W * 0.5, H * 0.86, Math.min(W * 1.1, 520));
      S.fa.weapon(g, S.blank, W * 0.1, H * 0.48, W * 0.8, 0, { hot: 0.8, stage: 'cast' });
      if (S.i < S.spots.length && !S.spots[S.i].at && t >= S.next) S.spots[S.i].at = t;
      const cur = S.spots[S.i];
      if (cur && cur.at != null) {
        const k = (t - cur.at) / S.dur, x = cur.x * W, y = cur.y * H, r = 26;
        g.fillStyle = 'rgba(255,240,170,0.85)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, r * (1 + 2.6 * (1 - k)), 0, 7); g.stroke();
        g.strokeStyle = 'rgba(125,255,138,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * (1 + 2.6 * S.win), 0, 7); g.stroke();
        if (k > 1 + S.win) { S.scores.push(0); S.fx.push({ x, y, t, txt: 'MISS', c: '#ff6a6a' }); this.adv(S, t); S.o.haptic && S.o.haptic('error'); }
      }
      for (const f of S.fx) { const a = 1 - (t - f.t) / 0.8; if (a <= 0) continue; g.globalAlpha = a; g.fillStyle = f.c; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(f.txt, f.x, f.y - 40 - (t - f.t) * 50); g.globalAlpha = 1; }
      S.sp.step(g, dt);
      g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(`Strike ${Math.min(S.i + 1, S.spots.length)} of ${S.spots.length}`, W / 2, H * 0.14);
      S.meter(S.scores.length ? S.scores.reduce((a, b) => a + b, 0) / S.scores.length / 100 : 1);
      if (S.i >= S.spots.length) S.end(Math.round(S.scores.reduce((a, b) => a + b, 0) / S.scores.length));
    },
    adv(S, t) { S.i++; S.next = t + 0.25; },
    tap(S) {
      const cur = S.spots[S.i]; if (!cur || cur.at == null) return;
      const k = (S.t - cur.at) / S.dur, off = Math.abs(1 - k), x = cur.x * S.W, y = cur.y * S.H;
      const sc = off <= S.win ? Math.round(100 - 40 * (off / S.win)) : Math.max(0, Math.round(40 - (off - S.win) * 120));
      S.scores.push(sc); S.sp.spawn(x, y, sc > 80 ? 22 : 10, sc > 80 ? 1.2 : 0.7);
      S.fx.push({ x, y, t: S.t, txt: sc >= 92 ? 'PERFECT!' : sc >= 70 ? 'GOOD' : sc >= 40 ? 'OK' : 'MISS', c: sc >= 92 ? '#ffe066' : sc >= 70 ? '#7dff8a' : sc >= 40 ? '#ffffff' : '#ff6a6a' });
      S.o.haptic && S.o.haptic(sc >= 70 ? 'tap' : 'error'); S.shake = 0.12;
      this.adv(S, S.t);
    },
  };

  // ---------------- Quench: plunge when the colour matches ----------------
  // The metal comes out of the fire white-hot (the first 2 s), then cools through yellow, orange,
  // cherry red, dull red to grey. The target glow is marked on the colour strip.
  const GLOW = [[255, 255, 235], [255, 236, 120], [255, 160, 40], [214, 50, 30], [130, 30, 20], [70, 60, 60]];
  const glowAt = (k) => { k = clamp(k, 0, 0.9999) * (GLOW.length - 1); const i = Math.floor(k), f = k - i, a = GLOW[i], b = GLOW[i + 1]; return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(',')})`; };
  GAMES.quench = {
    setup(S) { S.target = 0.5 + (Math.random() - 0.5) * 0.25; S.cool = 3.6 * (1 + 0.25 * S.o.tool) * Math.sqrt(S.o.zone); S.k = 0; S.plunged = null; S.wait = 0; S.steam = []; },
    frame(S, g, W, H, dt) {
      const t = S.t, warm = 2.1;
      if (S.plunged == null) S.k = t < warm ? 0 : (t - warm) / S.cool;
      g.fillStyle = '#121418'; g.fillRect(0, 0, W, H);
      // the barrel of water
      g.fillStyle = '#4a3324'; g.fillRect(W * 0.15, H * 0.62, W * 0.7, H * 0.3); g.fillStyle = '#2a6a9a'; g.fillRect(W * 0.17, H * 0.64, W * 0.66, H * 0.06);
      const wy = S.plunged == null ? H * 0.42 + Math.sin(t * 2) * 4 : Math.min(H * 0.72, H * 0.42 + (t - S.plunged) * H * 0.8);
      const col = glowAt(S.k);
      g.save(); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 30 * (1 - S.k); g.fillRect(W * 0.2, wy - 14, W * 0.6, 28); g.restore();
      g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(W * 0.2, wy - 14, W * 0.6, 28);
      if (S.plunged != null) { for (let i = 0; i < 2; i++) S.steam.push({ x: W * (0.25 + Math.random() * 0.5), y: H * 0.64, t: 0 }); }
      for (const p of S.steam) { p.t += dt; p.y -= 80 * dt; const a = Math.max(0, 0.6 - p.t * 0.5); g.fillStyle = `rgba(230,240,255,${a})`; g.beginPath(); g.arc(p.x + Math.sin(p.t * 3 + p.x) * 10, p.y, 10 + p.t * 20, 0, 7); g.fill(); }
      S.steam = S.steam.filter((p) => p.t < 1.2);
      // the colour strip with the target
      const sx = W * 0.08, sw = W * 0.84, sy = H * 0.14, sh = 34;
      for (let i = 0; i < 60; i++) { g.fillStyle = glowAt(i / 60); g.fillRect(sx + sw * i / 60, sy, sw / 60 + 1, sh); }
      const half = 0.07 * S.o.zone;
      g.strokeStyle = '#7dff8a'; g.lineWidth = 4; g.strokeRect(sx + sw * (S.target - half), sy - 6, sw * half * 2, sh + 12);
      g.fillStyle = '#fff'; g.beginPath(); const px = sx + sw * clamp(S.k, 0, 1); g.moveTo(px, sy + sh + 4); g.lineTo(px - 10, sy + sh + 20); g.lineTo(px + 10, sy + sh + 20); g.closePath(); g.fill();
      g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText(t < warm ? 'Pulling it from the fire…' : 'TAP to plunge!', W / 2, sy + sh + 46);
      const off = Math.abs(S.k - S.target), sc = Math.max(0, Math.round(100 - Math.max(0, off - half * 0.35) * 380));
      S.meter(S.plunged != null ? sc / 100 : 1);
      if (S.plunged != null) { S.wait += dt; if (S.wait > 1.1) S.end(sc); }
      else if (S.k >= 1) { S.plunged = t; S.k = 1; }
    },
    tap(S) { if (S.plunged == null && S.t >= 2.1) { S.plunged = S.t; S.o.haptic && S.o.haptic('select'); } },
  };

  // ---------------- Grind: trace the edge on the wheel ----------------
  GAMES.grind = {
    setup(S) {
      S.pts = []; const a = Math.random() * 6, n = 60; for (let i = 0; i <= n; i++) { const x = i / n; S.pts.push([0.08 + x * 0.84, 0.5 + Math.sin(x * 5 + a) * 0.13 + Math.sin(x * 11 + a * 2) * 0.04]); }
      S.prog = 0; S.on = 0; S.samples = 0; S.tol = 0.055 * S.o.zone * (1 + 0.25 * S.o.tool); S.sp = S.fa.sparks(); S.rot = 0; S.last = null;
    },
    frame(S, g, W, H, dt) {
      const t = S.t; S.rot += dt * 8;
      g.fillStyle = '#15171b'; g.fillRect(0, 0, W, H);
      // the grinding wheel behind
      g.save(); g.translate(W * 0.5, H * 1.05); g.rotate(S.rot); g.fillStyle = '#6d6a66'; g.beginPath(); g.arc(0, 0, W * 0.55, 0, 7); g.fill(); g.strokeStyle = '#3a3836'; g.lineWidth = 6;
      for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * 0.52) * W * 0.55, Math.sin(i * 0.52) * W * 0.55); g.stroke(); } g.restore();
      // the edge to follow
      g.setLineDash([10, 10]); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 6; g.beginPath(); S.pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.stroke(); g.setLineDash([]);
      // the ground part (bright metal)
      const upto = Math.floor(S.prog * (S.pts.length - 1));
      g.strokeStyle = '#e8f2ff'; g.lineWidth = 9; g.beginPath(); for (let i = 0; i <= upto; i++) { const [x, y] = S.pts[i]; if (i) g.lineTo(x * W, y * H); else g.moveTo(x * W, y * H); } g.stroke();
      g.strokeStyle = 'rgba(125,255,138,0.35)'; g.lineWidth = S.tol * 2 * H; g.lineCap = 'round'; g.beginPath(); const nx = Math.min(S.pts.length - 1, upto + 6); for (let i = upto; i <= nx; i++) { const [x, y] = S.pts[i]; if (i === upto) g.moveTo(x * W, y * H); else g.lineTo(x * W, y * H); } g.stroke(); g.lineCap = 'butt';
      const [sx, sy] = S.pts[0]; if (S.prog === 0) { g.fillStyle = '#7dff8a'; g.beginPath(); g.arc(sx * W, sy * H, 18 + Math.sin(t * 6) * 4, 0, 7); g.fill(); g.fillStyle = '#000'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('START', sx * W, sy * H + 5); }
      S.sp.step(g, dt);
      S.meter(S.samples ? S.on / S.samples : 1);
      if (S.prog >= 0.995) S.end(Math.round(100 * Math.min(1, (S.on / Math.max(1, S.samples)) * 1.05)));
      if (t > 14) S.end(Math.round(100 * S.prog * (S.samples ? S.on / S.samples : 0)));
    },
    move(S, x, y) {
      if (!S.down) return;
      const fx = x / S.W, fy = y / S.H, P = S.pts, n = P.length - 1;
      // the nearest point ahead of where we are (can't skip far ahead)
      let best = -1, bd = 1e9; const from = Math.floor(S.prog * n), to = Math.min(n, from + 6);
      for (let i = from; i <= to; i++) { const d = Math.hypot(P[i][0] - fx, (P[i][1] - fy) * (S.H / S.W)); if (d < bd) { bd = d; best = i; } }
      const yd = Math.abs(P[best][1] - fy);
      if (best / n > S.prog) S.prog = best / n;
      S.samples++; if (yd <= S.tol) { S.on++; if (Math.random() < 0.6) S.sp.spawn(x, y, 3, 0.5); } else if (S.o.haptic && Math.random() < 0.1) S.o.haptic('warn');
    },
  };

  // ---------------- Odd job: horseshoes ----------------
  GAMES.job = {
    setup(S) { S.n = 5; S.i = 0; S.scores = []; S.ph = 0; S.sp = S.fa.sparks(); S.fx = []; S.speed = 2.4 + Math.random() * 0.6; },
    frame(S, g, W, H, dt) {
      const t = S.t; S.ph += dt * S.speed;
      g.fillStyle = '#18110d'; g.fillRect(0, 0, W, H);
      S.fa.anvil(g, W * 0.5, H * 0.8, Math.min(W, 460));
      // the horseshoe
      g.save(); g.translate(W * 0.5, H * 0.58); g.strokeStyle = '#ff9a3a'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 40, Math.PI * 0.15, Math.PI * 0.85, true); g.stroke(); g.restore();
      const x = W * 0.5 + Math.sin(S.ph) * W * 0.36;
      g.save(); g.translate(x, H * 0.36); g.fillStyle = '#6a4a2a'; g.fillRect(-6, -10, 12, 120); g.fillStyle = '#3a3e44'; g.fillRect(-36, -36, 72, 36); g.restore();
      for (const f of S.fx) { const a = 1 - (t - f.t) / 0.8; if (a <= 0) continue; g.globalAlpha = a; g.fillStyle = f.c; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillText(f.txt, W / 2, H * 0.24 - (t - f.t) * 40); g.globalAlpha = 1; }
      S.sp.step(g, dt);
      g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(`Shoe ${Math.min(S.i + 1, S.n)} of ${S.n}`, W / 2, H * 0.1);
      S.meter(S.scores.length ? S.scores.reduce((a, b) => a + b, 0) / S.scores.length / 100 : 1);
      if (S.i >= S.n) S.end(Math.round(S.scores.reduce((a, b) => a + b, 0) / S.n));
    },
    tap(S) {
      if (S.i >= S.n) return;
      const off = Math.abs(Math.sin(S.ph)), sc = Math.max(0, Math.round(100 - off * 160));
      S.scores.push(sc); S.i++; S.speed += 0.35; S.sp.spawn(S.W / 2, S.H * 0.56, sc > 70 ? 18 : 6);
      S.fx.push({ t: S.t, txt: sc >= 85 ? 'CLANG!' : sc >= 50 ? 'clank' : 'miss', c: sc >= 85 ? '#ffe066' : sc >= 50 ? '#fff' : '#ff6a6a' });
      S.o.haptic && S.o.haptic(sc >= 50 ? 'tap' : 'error');
    },
  };

  let current = null;
  function open(kind, o, onDone) {
    if (current) current.close();
    const G = GAMES[kind]; if (!G) return null;
    o = { zone: 1, tool: 0, min: 0, ...o };
    const [title, help] = TITLES[kind];
    const el = document.createElement('div'); el.className = 'fg-mini';
    el.innerHTML = `<div class="fg-mini-top"><b>${title}</b><span class="fg-mini-help">${help}</span><div class="fg-meter"><i></i></div></div><canvas></canvas><div class="fg-mini-res" hidden></div>`;
    document.body.appendChild(el); document.body.classList.add('fg-mini-on');
    const cv = el.querySelector('canvas'), g = cv.getContext('2d'), meterEl = el.querySelector('.fg-meter i');
    const S = { o, fa: FA(), t: 0, down: false, W: 0, H: 0, ended: false, shake: 0 };
    S.meter = (k) => { meterEl.style.width = Math.round(clamp(k, 0, 1) * 100) + '%'; meterEl.style.background = k > 0.75 ? '#7dff8a' : k > 0.45 ? '#ffd23f' : '#ff6a5a'; };
    const t0 = performance.now();
    S.end = (score) => {
      if (S.ended) return; S.ended = true; score = clamp(Math.round(score) || 0, 0, 100);
      const res = el.querySelector('.fg-mini-res'); res.hidden = false;
      res.innerHTML = `<div class="fg-res-n">${score}</div><div class="fg-res-t">${score >= 95 ? '🌟 Masterful!' : score >= 80 ? '🔥 Great work!' : score >= 60 ? '👍 Solid' : score >= 35 ? '😬 Rough' : '💥 Ouch'}</div>`;
      o.haptic && o.haptic(score >= 80 ? 'success' : score >= 40 ? 'select' : 'error');
      const wait = Math.max(900, o.min - (performance.now() - t0) + 150);
      setTimeout(() => { close(); onDone(score); }, wait);
    };
    G.setup(S);
    const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); S.W = r.width; S.H = r.height; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); g.setTransform(d, 0, 0, d, 0, 0); };
    size(); window.addEventListener('resize', size);
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch { /* not a live pointer */ } S.down = true; if (G.tap && !S.ended) G.tap(S); if (G.move) G.move(S, ...pos(e)); });
    cv.addEventListener('pointermove', (e) => { if (G.move && !S.ended) G.move(S, ...pos(e)); });
    const up = () => { S.down = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    let last = performance.now(), raf = 0, alive = true;
    const loop = (now) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!S.ended) S.t += dt;
      g.save(); if (S.shake > 0) { S.shake -= dt; g.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8); }
      try { G.frame(S, g, S.W, S.H, S.ended ? 0 : dt); } catch (err) { console.error(err); S.end(0); }
      g.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    function close() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', size); el.remove(); document.body.classList.remove('fg-mini-on'); if (current && current.el === el) current = null; }
    current = { el, close, kind };
    return current;
  }
  window.FORGE_MINI = { open, close: () => current && current.close(), get running() { return current ? current.kind : null; }, GAMES };
})();
