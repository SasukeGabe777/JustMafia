'use strict';
// JustForge battle playback (TV and phones): a squad's lane from the server's timeline
// (box/games/forge-battle.js). Your own character leads it, side-on, holding your weapon in its own
// hands (drawn without its arms by BOX.drawChar, then arms from BOX.armLook); animal-folk companions
// (all original) follow with the weapons you made for them. Melee members walk up and swing; archers
// draw and loose arrows; monsters bite back; knocked-out members fall and the dead fade.
//   FORGE_WAR.lane(g, x, y, w, h, lane, t, o)   one lane at playback time t (seconds; < 0 = marching in)
//   FORGE_WAR.leader(g, who, x, y, s, o)        your character with a weapon (o: w, swing 0..1, facing, walk, t, ko, draw)
//   FORGE_WAR.critter(g, species, x, y, s, o)   a companion (same options)
//   FORGE_WAR.field(g, x, y, w, h, camX, ppm, t)
(function () {
  const FA = () => window.FORGE_ART;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const INK = '#1a0e08';
  function ink(g, lw) { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
  function ell(g, x, y, rx, ry, fill, lw) { g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, 7); g.fillStyle = fill; g.fill(); if (lw) ink(g, lw); }

  // The weapon arm: the arm's angle and the weapon's. swing < 0: winding up (-1 = fully raised);
  // swing > 0: the strike (1 = the moment of impact, easing back to ready); 0 = the ready stance
  // (arm low and forward, the weapon angled up and forward).
  function armPose(w, swing) {
    if (FA().isBow(w)) return { a: 0.05, wa: 0 };
    if (swing < 0) { const k = -swing; const a = lerp(0.35, -2.2, k); return { a, wa: lerp(-0.75, a + 0.5, k) }; }
    const k = swing; return { a: lerp(0.35, 0.95, k), wa: lerp(-0.75, 0.55, k) };
  }

  // ---------------- your character ----------------
  function leader(g, who, x, y, s, o = {}) {
    const dir = o.facing == null || o.facing >= 0 ? 1 : -1, t = o.t || 0, w = o.w, k = s / 60; // s: height in px (~60 units)
    g.save();
    if (o.ko) { g.translate(x, y); g.rotate(-dir * 1.35 * o.ko); g.globalAlpha = 1 - 0.35 * o.ko; x = 0; y = 0; }
    const bob = o.walk ? Math.abs(Math.sin(t * 9)) * 1.6 * k : 0;
    let ok = false;
    try { ok = !!(BOX.drawChar && BOX.drawChar(g, x, y - bob, who, { scale: k, t, walking: !!o.walk, facing: dir * 0.9, noArms: true, mood: o.mood || (o.hurt ? 'surprised' : o.swing > 0.5 ? 'angry' : undefined) })); } catch (e) { ok = false; }
    if (!ok) { g.font = `${Math.round(s * 0.7)}px serif`; g.textAlign = 'center'; g.fillText((who && who.avatar) || '🧑', x, y - s * 0.1); }
    let L = null; try { L = BOX.armLook ? BOX.armLook(who) : null; } catch (e) { L = null; }
    L = L || { sleeve: '#3a6aa8', skin: '#f3c9a0', w: 7, hand: 3, sw: 11, y: -28.5, len: 14 };
    const sx = x + dir * L.sw * 0.35 * k, sy = y - bob + L.y * k;
    const pose = armPose(w, o.swing || 0, o.draw || 0);
    // the back arm (a short stub, behind the body's line)
    const ba = dir > 0 ? 0.5 : Math.PI - 0.5;
    g.strokeStyle = L.sleeve; g.lineWidth = L.w * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - dir * L.sw * 0.4 * k, sy); g.lineTo(x - dir * L.sw * 0.4 * k + Math.cos(ba) * 9 * k * dir, sy + Math.sin(0.5) * 9 * k); g.stroke();
    // the weapon arm
    const ang = dir > 0 ? pose.a : Math.PI - pose.a, hx = sx + Math.cos(ang) * L.len * k, hy = sy + Math.sin(ang) * L.len * k;
    if (w) drawHeld(g, w, hx, hy, s, dir, pose, o);
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(hx, hy); g.strokeStyle = INK; g.lineWidth = (L.w + 1.6) * k; g.stroke(); g.strokeStyle = L.sleeve; g.lineWidth = L.w * k; g.stroke();
    g.beginPath(); g.arc(hx, hy, L.hand * 1.15 * k, 0, 7); g.fillStyle = L.skin; g.fill(); ink(g, 1.2 * k);
    g.restore();
  }
  // A weapon in a hand at (hx, hy): melee weapons point along the swing; a bow is held upright out front.
  function drawHeld(g, w, hx, hy, s, dir, pose, o) {
    const big = { dagger: 0.42, shortsword: 0.55, axe: 0.55, spear: 0.95, mace: 0.6, longsword: 0.72, warhammer: 0.7, greatsword: 0.85, shortbow: 0.8, longbow: 1.0 }[w.type] || 0.6;
    if (FA().isBow(w)) { g.save(); g.translate(hx, hy); if (dir < 0) g.scale(-1, 1); FA().weapon(g, w, 0, 0, s * big, 0, { draw: o.draw || 0, arrow: (o.draw || 0) > 0.05 }); g.restore(); return; }
    const a = dir > 0 ? pose.wa : Math.PI - pose.wa;
    // the grip sits in the hand: start the weapon a little behind it
    FA().weapon(g, w, hx - Math.cos(a) * s * big * 0.12, hy - Math.sin(a) * s * big * 0.12, s * big, a, {});
  }

  // ---------------- the companions (original animal-folk) ----------------
  const FUR = {
    badger: { fur: '#6e6e76', belly: '#e8e6e0', tunic: '#8a3a2a', ear: 'round' },
    fox: { fur: '#e0783a', belly: '#fbe8d4', tunic: '#2f6a3a', ear: 'point', tail: true },
    boar: { fur: '#7a5236', belly: '#c49a74', tunic: '#4a5a8a', ear: 'tri', snout: true, tusk: true },
    hare: { fur: '#d6b88a', belly: '#f6ead6', tunic: '#6a3a8a', ear: 'long' },
    bear: { fur: '#6a4428', belly: '#b08458', tunic: '#a07a2a', ear: 'round', big: true },
    otter: { fur: '#7a5a3a', belly: '#e8d0b0', tunic: '#2a7a8a', ear: 'tiny', whisk: true },
    owl: { fur: '#9a7a52', belly: '#f0e2c4', tunic: '#5a3a5a', ear: 'tuft', beak: true },
  };
  function critter(g, sp, x, y, s, o = {}) {
    const C = FUR[sp] || FUR.badger, dir = o.facing == null || o.facing >= 0 ? 1 : -1, t = o.t || 0, k = s / 60, w = o.w;
    g.save();
    if (o.ko) { g.translate(x, y); g.rotate(-dir * 1.35 * o.ko); g.globalAlpha = 1 - 0.35 * o.ko; x = 0; y = 0; }
    g.translate(x, y); g.scale(dir * k * (C.big ? 1.12 : 1), k * (C.big ? 1.12 : 1));
    const step = o.walk ? Math.sin(t * 9) : 0, bob = o.walk ? Math.abs(step) * 1.6 : 0;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(0, 0, 14, 3, 0, 0, 7); g.fill();
    if (C.tail) { g.save(); g.translate(-9, -16 - bob); g.rotate(-0.6 + Math.sin(t * 4) * 0.2); ell(g, -8, 0, 11, 5.5, C.fur, 1.4); ell(g, -16, 0, 4, 3.5, '#fff', 0); g.restore(); }
    // legs
    for (const [lx, ph] of [[-4, 1], [4, -1]]) { g.save(); g.translate(lx, -12 - bob); g.rotate(step * 0.5 * ph); g.beginPath(); g.rect(-3, 0, 6, 12); g.fillStyle = C.fur; g.fill(); ink(g, 1.3); ell(g, 1.5, 12, 4.5, 2.2, '#3a2a20', 1.1); g.restore(); }
    // body and tunic
    g.translate(0, -bob);
    g.beginPath(); g.ellipse(0, -21, 11, 11, 0, 0, 7); g.fillStyle = C.fur; g.fill(); ink(g, 1.5);
    g.beginPath(); g.moveTo(-10, -26); g.lineTo(10, -26); g.lineTo(12, -12); g.lineTo(-12, -12); g.closePath(); g.fillStyle = C.tunic; g.fill(); ink(g, 1.3);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(-11, -19, 22, 2); // belt
    // head
    const hy = -42;
    if (C.ear === 'long') for (const ex of [-4, 4]) { g.beginPath(); g.ellipse(ex, hy - 16, 3.5, 11, ex * 0.04, 0, 7); g.fillStyle = C.fur; g.fill(); ink(g, 1.3); ell(g, ex, hy - 16, 1.6, 7, '#f0b8b8', 0); }
    if (C.ear === 'point') for (const ex of [-6, 6]) { g.beginPath(); g.moveTo(ex - 4, hy - 8); g.lineTo(ex + ex * 0.2, hy - 20); g.lineTo(ex + 4, hy - 8); g.closePath(); g.fillStyle = C.fur; g.fill(); ink(g, 1.3); }
    if (C.ear === 'tri') for (const ex of [-6, 6]) { g.beginPath(); g.moveTo(ex - 3, hy - 9); g.lineTo(ex, hy - 16); g.lineTo(ex + 3, hy - 9); g.closePath(); g.fillStyle = C.fur; g.fill(); ink(g, 1.2); }
    if (C.ear === 'round') for (const ex of [-7, 7]) ell(g, ex, hy - 10, 4, 4, C.fur, 1.3);
    if (C.ear === 'tuft') for (const ex of [-6, 6]) { g.beginPath(); g.moveTo(ex - 3, hy - 9); g.lineTo(ex + ex * 0.5, hy - 17); g.lineTo(ex + 2, hy - 10); g.closePath(); g.fillStyle = C.fur; g.fill(); ink(g, 1.2); }
    ell(g, 0, hy, 13, 12, C.fur, 1.6);
    if (sp === 'badger') { g.beginPath(); g.moveTo(-2, hy - 12); g.lineTo(2, hy - 12); g.lineTo(3, hy + 6); g.lineTo(-3, hy + 6); g.closePath(); g.fillStyle = C.belly; g.fill(); }
    ell(g, 5, hy + 4, 8, 6, C.belly, 0);
    if (C.snout) { ell(g, 11, hy + 3, 5, 4, '#e0a888', 1.2); g.fillStyle = INK; g.beginPath(); g.arc(12, hy + 2, 0.9, 0, 7); g.arc(14, hy + 3, 0.9, 0, 7); g.fill(); }
    else if (C.beak) { g.beginPath(); g.moveTo(9, hy); g.lineTo(15, hy + 3); g.lineTo(9, hy + 6); g.closePath(); g.fillStyle = '#e8a83a'; g.fill(); ink(g, 1); }
    else { ell(g, 12, hy + 2, 2.4, 2, '#2a1a14', 0); }
    if (C.tusk) { g.beginPath(); g.moveTo(8, hy + 7); g.quadraticCurveTo(10, hy + 2, 7, hy); g.strokeStyle = '#fff6e0'; g.lineWidth = 1.8; g.stroke(); }
    if (C.whisk) { g.strokeStyle = 'rgba(30,20,10,0.6)'; g.lineWidth = 0.6; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(11, hy + 3); g.lineTo(17, hy + 3 + d * 2); g.stroke(); } }
    // eyes (big and friendly; an owl's are huge)
    const er = C.beak ? 3.6 : 2.2;
    for (const ex of [1, 7]) { ell(g, ex, hy - 2, er, er, '#fff', 0.8); g.fillStyle = INK; g.beginPath(); g.arc(ex + 0.8, hy - 2, er * 0.55, 0, 7); g.fill(); }
    if (o.hurt) { g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.moveTo(-1, hy - 6); g.lineTo(3, hy - 5); g.stroke(); }
    // the weapon arm (in the critter's own units: shoulder at (4, -24))
    if (w) {
      const pose = armPose(w, o.swing || 0, o.draw || 0), sx = 4, sy = -24, len = 12;
      const hx = sx + Math.cos(pose.a) * len, hyy = sy + Math.sin(pose.a) * len;
      g.save(); g.scale(1 / k, 1 / k); drawHeld(g, w, hx * k, hyy * k, s, 1, pose, o); g.restore();
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(hx, hyy); g.strokeStyle = INK; g.lineWidth = 6.4; g.stroke(); g.strokeStyle = C.fur; g.lineWidth = 4.6; g.stroke();
      ell(g, hx, hyy, 2.8, 2.8, C.fur, 1);
    }
    g.restore();
  }

  // ---------------- the field ----------------
  function field(g, x, y, w, h, camX, ppm, t, theme = 'meadow') {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const sky = g.createLinearGradient(0, y, 0, y + h * 0.62); sky.addColorStop(0, theme === 'ember' ? '#3a1a22' : '#7ec8ff'); sky.addColorStop(1, theme === 'ember' ? '#d8643a' : '#dff2ff'); g.fillStyle = sky; g.fillRect(x, y, w, h);
    // far hills and trees, with parallax
    const hill = (k, col, amp, base) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 24; i++) { const px = x + (i / 24) * w, wx = (px - x) / ppm + camX * k; g.lineTo(px, y + h * base - Math.sin(wx * 0.35) * amp * h - Math.sin(wx * 0.9 + 1) * amp * 0.4 * h); } g.lineTo(x + w, y + h); g.fill(); };
    hill(0.25, theme === 'ember' ? '#5a2a2a' : '#9ad08a', 0.05, 0.6); hill(0.5, theme === 'ember' ? '#4a2020' : '#6fb86a', 0.04, 0.68);
    const gr = g.createLinearGradient(0, y + h * 0.7, 0, y + h); gr.addColorStop(0, theme === 'ember' ? '#6a3a2a' : '#7ec46a'); gr.addColorStop(1, theme === 'ember' ? '#3a1a10' : '#4e9a48'); g.fillStyle = gr; g.fillRect(x, y + h * 0.72, w, h * 0.28);
    // tufts and stones scroll with the camera
    for (let i = Math.floor(camX - 4); i < camX + w / ppm + 4; i++) { const px = x + (i - camX) * ppm + ((i * 7919) % 13) * 0.05 * ppm; g.fillStyle = 'rgba(30,70,30,0.5)'; g.beginPath(); g.moveTo(px, y + h * 0.9); g.lineTo(px + 4, y + h * 0.86); g.lineTo(px + 8, y + h * 0.9); g.fill(); }
    g.restore();
  }

  // ---------------- one lane ----------------
  // The frame at time t (linear between the recorded frames).
  function posAt(lane, t) {
    const F = lane.frames; if (!F.length) return { s: [], f: [] };
    if (t <= F[0].t) return F[0]; if (t >= F[F.length - 1].t) return F[F.length - 1];
    let i = 1; while (i < F.length && F[i].t < t) i++;
    const a = F[i - 1], b = F[i], k = (t - a.t) / Math.max(0.001, b.t - a.t);
    return { s: a.s.map((v, j) => lerp(v, b.s[j], k)), f: a.f.map((v, j) => lerp(v, b.f[j], k)) };
  }
  function lane(g, x, y, w, h, L, t, o = {}) {
    if (!L) return;
    const P = posAt(L, Math.max(0, t)), ppm = h / 5.2, ground = y + h * 0.9, s = h * 0.42;
    const front = Math.max(...P.s.filter((v, i) => !(L.squad[i].ko != null && t >= L.squad[i].ko)), P.s[0] || 0);
    const cam = front - (w / ppm) * 0.42;
    field(g, x, y, w, h, cam, ppm, t, o.theme);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const X = (m) => x + (m - cam) * ppm;
    const recent = (k, who, key, span) => L.ev.filter((e) => e.k === k && e[key] === who && t >= e.t - (k === 'hit' ? 0.12 : 0) && t - e.t < span);
    // monsters (behind), then the squad
    L.foes.forEach((f, i) => {
      const fx = X(P.f[i]); if (fx < x - 200 || fx > x + w + 200) return;
      const dead = f.dead != null && t >= f.dead ? Math.min(1, (t - f.dead) * 1.6) : 0; if (dead >= 1) return;
      const hit = recent('hit', i, 'on', 0.22).length + recent('shot', i, 'on', 0.22).length > 0, bite = recent('bite', i, 'by', 0.3).length > 0;
      FA().monster(g, f.key, fx - (bite ? ppm * 0.25 : 0), ground, h * (f.boss ? 0.95 : f.big ? 0.6 : 0.36), (o.now || 0) + i, { flip: true, hurt: hit ? 1 : 0, dead });
    });
    L.squad.forEach((m, i) => {
      const mx = X(P.s[i]); if (mx < x - 200 || mx > x + w + 200) return;
      const ko = m.ko != null && t >= m.ko ? Math.min(1, (t - m.ko) * 2) : 0;
      // wind up over the 0.3 s before a hit, strike at the hit, ease back over 0.3 s
      const hit = L.ev.find((e) => (e.k === 'hit' || e.k === 'shot') && e.by === i && t >= e.t - 0.3 && t - e.t < 0.3);
      const swing = hit ? (t < hit.t ? -clamp(1 - (hit.t - t) / 0.3, 0, 1) : clamp(1 - (t - hit.t) / 0.3, 0, 1)) : 0;
      const draw = m.ranged && hit ? clamp(1 - Math.abs(t - hit.t + 0.05) / 0.3, 0, 1) : m.ranged ? 0.15 : 0;
      const hurt = L.ev.some((e) => e.k === 'bite' && e.on === i && t >= e.t && t - e.t < 0.3);
      const moving = i < P.s.length && L.frames.length > 1 && Math.abs(posAt(L, t + 0.15).s[i] - P.s[i]) > 0.02;
      const opts = { w: m.w, t: (o.now || 0) + i * 0.3, walk: moving && !ko, swing: m.ranged ? 0 : swing, draw, hurt, ko, facing: 1 };
      if (hurt) { g.save(); g.translate(-ppm * 0.12, 0); }
      if (m.kind === 'you') leader(g, { id: m.id, name: m.name }, mx, ground, s, opts); else critter(g, m.species, mx, ground, s * 0.92, opts);
      if (hurt) g.restore();
      if (o.labels !== false && (m.kind === 'you' || h > 240)) { g.font = `700 ${Math.round(h * 0.07)}px 'Fredoka', sans-serif`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = INK; g.strokeText(m.name, mx, ground + h * 0.08); g.fillStyle = m.kind === 'you' ? '#ffd23f' : '#fff'; g.fillText(m.name, mx, ground + h * 0.08); }
    });
    // arrows in flight, damage numbers
    for (const e of L.ev) {
      if (t < e.t - 0.4 || t - e.t > 0.8) continue;
      if (e.k === 'shot' && t <= e.t + 0.35 && t >= e.t) { const a = (t - e.t) / 0.35, sx = X(P.s[e.by]), tx = X(P.f[e.on]), ax = lerp(sx, tx, a), ay = ground - s * 0.55 - Math.sin(a * Math.PI) * h * 0.12; g.strokeStyle = '#6a4428'; g.lineWidth = Math.max(2, h * 0.012); g.beginPath(); g.moveTo(ax - h * 0.12, ay + Math.cos(a * Math.PI) * h * 0.02); g.lineTo(ax, ay); g.stroke(); }
      if ((e.k === 'hit' || (e.k === 'shot' && t >= e.t + 0.35) || e.k === 'bite') && t >= e.t && t - e.t < 0.8) {
        const a = (t - e.t) / 0.8, onFoe = e.k !== 'bite', px = onFoe ? X(P.f[e.on]) : X(P.s[e.on]), py = ground - h * (onFoe ? 0.5 : 0.62) - a * h * 0.18;
        g.globalAlpha = 1 - a; g.font = `900 ${Math.round(h * (e.crit ? 0.16 : 0.11))}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = INK;
        const txt = (e.crit ? 'CRIT ' : '') + e.dmg; g.strokeText(txt, px, py); g.fillStyle = onFoe ? (e.crit ? '#ffd23f' : '#fff') : '#ff6a5a'; g.fillText(txt, px, py); g.globalAlpha = 1;
        if (e.k === 'hit' && t - e.t < 0.12) { g.fillStyle = 'rgba(255,255,220,0.9)'; g.beginPath(); g.arc(px, ground - h * 0.3, h * 0.08 * (1 - (t - e.t) / 0.12), 0, 7); g.fill(); }
      }
    }
    // the end of the fight
    if (t >= L.length) { const won = L.won; g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, y + h * 0.3, w, h * 0.22); g.font = `900 ${Math.round(h * 0.15)}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = INK; const txt = won ? '🏆 VICTORY!' : '💨 RETREAT!'; g.strokeText(txt, x + w / 2, y + h * 0.46); g.fillStyle = won ? '#7dff8a' : '#ffb08a'; g.fillText(txt, x + w / 2, y + h * 0.46); }
    g.restore();
  }
  window.FORGE_WAR = { lane, leader, critter, field, posAt, FUR };
})();
