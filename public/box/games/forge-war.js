'use strict';
// JustForge battle playback (TV and phones): a squad's fight from the server's turn-by-turn timeline
// (box/games/forge-battle.js), drawn as a battle stage. Your squad stands on the left in two ranks (your
// own character up front, holding the weapon you made; companions are alt versions of your character),
// the monsters on the right. Every fighter has a health bar; the one whose turn it is glows at its feet.
// On its turn a fighter walks up to the front enemy and attacks the way its weapon does (daggers and
// spears thrust, swords slash, axes, maces, hammers and greatswords chop overhead, archers draw and loose
// from the back rank), then each monster lunges in and strikes back. A caption says who did what; the
// round counts up; hits flash, numbers pop, crits shake the stage; the fallen tip over and fade.
//   FORGE_WAR.lane(g, x, y, w, h, lane, t, o)  one fight at playback time t (seconds of the timeline)
//       o: { now, theme: 'meadow'|'ember', title, showcase: { w, who }, compact }
//       A tall box (a phone) gets the stage on top and the squad's roster (health, damage) below.
//   FORGE_WAR.clock(lane, t, play)             timeline time for t seconds into a playback of play seconds
//   FORGE_WAR.leader(g, who, x, y, s, o)       a character with a weapon (o: w, pose {a, wa}, facing, walk, t, ko, draw, hurt)
//   FORGE_WAR.attackPose(w, a)                 the arm pose of a weapon's attack at progress a (0..1, impact at 0.6)
(function () {
  const FA = () => window.FORGE_ART;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const INK = '#1a0e08';
  const clean = (s) => { s = String(s == null ? '' : s); try { return window.BOX && BOX.filterText ? BOX.filterText(s) : s; } catch (e) { return s; } };
  function ink(g, lw) { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function label(g, s, x, y, px, col, o = {}) {
    g.font = `${o.weight || 800} ${Math.round(px)}px ${o.font || "'Fredoka', sans-serif"}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    g.lineWidth = Math.max(2, px * 0.2); g.strokeStyle = INK; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
  }

  // ---------------- attack styles ----------------
  // a: progress through the attack (0..1); the blow lands at 0.6. Returns the arm angle (a), the weapon
  // angle (wa), a lunge (fraction of a step forward) and a hop. READY is the stance between turns.
  const READY = { a: 0.35, wa: -0.75, lunge: 0, hop: 0 };
  const STYLE = { dagger: 'stab', spear: 'stab', shortsword: 'slash', longsword: 'slash', axe: 'chop', mace: 'chop', warhammer: 'chop', greatsword: 'chop', shortbow: 'shoot', longbow: 'shoot' };
  const VERB = { stab: 'stabs', slash: 'slashes', chop: 'smashes', shoot: 'shoots' };
  function attackPose(w, a) {
    const st = STYLE[w && w.type] || 'slash';
    if (st === 'stab') { // pull back, then thrust straight out (twice for a dagger)
      const reps = w.type === 'dagger' ? 2 : 1, k = (a * reps) % 1, hit = k < 0.6 ? ease(k / 0.6) : 1 - ease((k - 0.6) / 0.4);
      return { a: lerp(0.9, -0.05, hit), wa: lerp(0.2, -0.05, hit), lunge: hit * 0.35, hop: 0 };
    }
    if (st === 'chop') { // raise high overhead, then slam down
      if (a < 0.5) { const k = ease(a / 0.5); return { a: lerp(0.35, -2.6, k), wa: lerp(-0.75, -2.3, k), lunge: 0, hop: k * 0.05 }; }
      if (a < 0.62) { const k = (a - 0.5) / 0.12; return { a: lerp(-2.6, 1.15, k), wa: lerp(-2.3, 1.2, k), lunge: k * 0.2, hop: (1 - k) * 0.05 }; }
      const k = ease((a - 0.62) / 0.38); return { a: lerp(1.15, 0.35, k), wa: lerp(1.2, -0.75, k), lunge: (1 - k) * 0.2, hop: 0 };
    }
    // slash: draw back over the shoulder, then a wide sweep across
    if (a < 0.45) { const k = ease(a / 0.45); return { a: lerp(0.35, -1.9, k), wa: lerp(-0.75, -2.4, k), lunge: 0, hop: 0 }; }
    if (a < 0.65) { const k = (a - 0.45) / 0.2; return { a: lerp(-1.9, 1.0, k), wa: lerp(-2.4, 0.9, k), lunge: k * 0.25, hop: 0 }; }
    const k = ease((a - 0.65) / 0.35); return { a: lerp(1.0, 0.35, k), wa: lerp(0.9, -0.75, k), lunge: (1 - k) * 0.25, hop: 0 };
  }

  // ---------------- a character ----------------
  function leader(g, who, x, y, s, o = {}) {
    const dir = o.facing == null || o.facing >= 0 ? 1 : -1, t = o.t || 0, w = o.w, k = s / 60; // s: height in px (~60 units)
    const pose = o.pose || READY;
    g.save();
    if (o.ko) { g.translate(x, y); g.rotate(-dir * 1.35 * o.ko); g.globalAlpha = 1 - 0.35 * o.ko; x = 0; y = 0; }
    const bob = o.walk ? Math.abs(Math.sin(t * 10)) * 1.8 * k : 0, hop = (pose.hop || 0) * s;
    y -= bob + hop;
    let ok = false;
    try { ok = !!(BOX.drawChar && BOX.drawChar(g, x, y, who, { scale: k, t, walking: !!o.walk, facing: dir * 0.9, noArms: true, mood: o.mood || (o.hurt ? 'surprised' : pose !== READY ? 'angry' : undefined) })); } catch (e) { ok = false; }
    if (!ok) { g.font = `${Math.round(s * 0.7)}px serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText((who && who.avatar) || '🧑', x, y - s * 0.1); }
    let L = null; try { L = BOX.armLook ? BOX.armLook(who) : null; } catch (e) { L = null; }
    L = L || { sleeve: '#3a6aa8', skin: '#f3c9a0', w: 7, hand: 3, sw: 11, y: -28.5, len: 14 };
    const sx = x + dir * L.sw * 0.35 * k, sy = y + L.y * k;
    // the back arm
    g.strokeStyle = L.sleeve; g.lineWidth = L.w * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - dir * L.sw * 0.4 * k, sy); g.lineTo(x - dir * L.sw * 0.4 * k + dir * 5 * k, sy + 8 * k); g.stroke();
    // the weapon arm, holding the weapon you made
    const isBow = w && FA().isBow(w), aa = isBow ? 0.05 : pose.a;
    const ang = dir > 0 ? aa : Math.PI - aa, hx = sx + Math.cos(ang) * L.len * k, hy = sy + Math.sin(ang) * L.len * k;
    if (w) drawHeld(g, w, hx, hy, s, dir, pose, o);
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(hx, hy); g.strokeStyle = INK; g.lineWidth = (L.w + 1.6) * k; g.stroke(); g.strokeStyle = L.sleeve; g.lineWidth = L.w * k; g.stroke();
    g.beginPath(); g.arc(hx, hy, L.hand * 1.15 * k, 0, 7); g.fillStyle = L.skin; g.fill(); ink(g, 1.2 * k);
    g.restore();
  }
  const SIZE = { dagger: 0.5, shortsword: 0.62, axe: 0.6, spear: 1.0, mace: 0.64, longsword: 0.78, warhammer: 0.74, greatsword: 0.92, shortbow: 0.85, longbow: 1.05 };
  function drawHeld(g, w, hx, hy, s, dir, pose, o) {
    const big = SIZE[w.type] || 0.6;
    if (FA().isBow(w)) { g.save(); g.translate(hx, hy); if (dir < 0) g.scale(-1, 1); FA().weapon(g, w, 0, 0, s * big, 0, { draw: o.draw || 0, arrow: (o.draw || 0) > 0.05 }); g.restore(); return; }
    const a = dir > 0 ? pose.wa : Math.PI - pose.wa;
    FA().weapon(g, w, hx - Math.cos(a) * s * big * 0.12, hy - Math.sin(a) * s * big * 0.12, s * big, a, { shine: o.shine });
    if (o.trail) { // the swing's arc
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,255,230,0.6)'; g.lineWidth = s * 0.07; g.lineCap = 'round';
      g.beginPath(); g.arc(hx, hy, s * big * 0.8, a - 0.9 * dir, a, dir < 0); g.stroke(); g.restore();
    }
  }
  // Your companions: alt versions of your character (same face and hair, their own outfits).
  const ALT = [['#3a7a4a', 'jacket'], ['#7a3a8a', 'shirt'], ['#a8642a', 'overalls'], ['#2a5ad8', 'jacket'], ['#8a2a2a', 'shirt'], ['#2a8a8a', 'overalls'], ['#5a5a6a', 'jacket']];
  function altOf(leaderId, m, i) {
    let base = null; try { base = BOX.lookOf ? BOX.lookOf({ id: leaderId }) : null; } catch (e) { base = null; }
    const [color, outfit] = ALT[i % ALT.length];
    if (base && base.look) return { id: leaderId + '|' + m.id, name: m.name, look: { ...base.look, color, outfit, hat: 'none', accessory: 'none', pet: 'none', effect: 'none', expression: 'smile' } };
    return { id: leaderId + '|' + m.id, name: m.name, bot: true };
  }

  // ---------------- the stage ----------------
  // A meadow by day, or a scorched field under an ember sky (the golems and the dragon). Seeded details.
  function field(g, x, y, w, h, t, theme, gy) {
    const ember = theme === 'ember', horizon = gy - h * 0.2;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const sky = g.createLinearGradient(0, y, 0, horizon); sky.addColorStop(0, ember ? '#2a1020' : '#5eb4f0'); sky.addColorStop(1, ember ? '#e0683a' : '#d8f0ff'); g.fillStyle = sky; g.fillRect(x, y, w, horizon - y + 2);
    if (ember) { g.fillStyle = 'rgba(255,200,120,0.85)'; g.beginPath(); g.arc(x + w * 0.78, horizon - h * 0.12, h * 0.07, 0, 7); g.fill(); }
    else { g.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 3; i++) { const cx = x + ((i * 0.37 + t * 0.006) % 1.2 - 0.1) * w, cy = y + h * (0.12 + i * 0.07); for (const [dx, r] of [[0, 1], [0.9, 0.75], [-0.85, 0.7]]) { g.beginPath(); g.arc(cx + dx * h * 0.06, cy, h * 0.045 * r, 0, 7); g.fill(); } } }
    const hill = (col, amp, base, f, ph) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, gy); for (let i = 0; i <= 30; i++) { const px = x + (i / 30) * w; g.lineTo(px, base - Math.abs(Math.sin(i * f + ph)) * amp * h); } g.lineTo(x + w, gy); g.closePath(); g.fill(); };
    hill(ember ? '#4a1a22' : '#8cc6a0', 0.14, horizon + h * 0.02, 0.45, 1); hill(ember ? '#3a1418' : '#6fb07a', 0.08, horizon + h * 0.06, 0.8, 3);
    const gr = g.createLinearGradient(0, horizon, 0, y + h); gr.addColorStop(0, ember ? '#5a2a1e' : '#86c46a'); gr.addColorStop(1, ember ? '#2a120c' : '#4a8a3e'); g.fillStyle = gr; g.fillRect(x, horizon + h * 0.05, w, y + h - horizon);
    // a worn path where they fight, and tufts / embers
    g.fillStyle = ember ? 'rgba(20,8,4,0.35)' : 'rgba(120,90,50,0.28)'; g.beginPath(); g.ellipse(x + w / 2, gy + h * 0.02, w * 0.48, h * 0.07, 0, 0, 7); g.fill();
    for (let i = 0; i < 14; i++) {
      const px = x + ((i * 0.618) % 1) * w, py = lerp(horizon + h * 0.1, y + h * 0.98, ((i * 0.37) % 1));
      if (ember) { g.fillStyle = `rgba(255,${120 + (i % 3) * 30},40,${0.4 + 0.3 * Math.sin(t * 3 + i)})`; g.beginPath(); g.arc(px, py, Math.max(1.5, h * 0.006), 0, 7); g.fill(); }
      else { g.strokeStyle = 'rgba(40,90,30,0.6)'; g.lineWidth = Math.max(1, h * 0.004); const s = h * 0.02; g.beginPath(); g.moveTo(px - s * 0.4, py); g.lineTo(px - s * 0.6, py - s); g.moveTo(px, py); g.lineTo(px, py - s * 1.3); g.moveTo(px + s * 0.4, py); g.lineTo(px + s * 0.7, py - s); g.stroke(); }
    }
    g.restore();
  }

  // What happened by when: health over time for every fighter, the rounds and the actions.
  const MEMO = new WeakMap();
  function prep(L) {
    let P = MEMO.get(L); if (P) return P;
    const IMP = L.impact || 0.6, act = L.act || 1.15, foeAct = L.foeAct || 0.95;
    const fhp = L.foes.map(() => [[-1, 100]]), shp = L.squad.map(() => [[-1, 100]]), actions = [], rounds = [];
    let lastFoe = true;
    for (const e of L.ev) {
      if (e.k === 'hit' || e.k === 'shot') { if (lastFoe) rounds.push(e.t); lastFoe = false; actions.push({ ...e, dur: act, foe: false }); if (fhp[e.on]) fhp[e.on].push([e.t + IMP, e.hp]); }
      else if (e.k === 'bite') { lastFoe = true; actions.push({ ...e, dur: foeAct, foe: true }); if (shp[e.on]) shp[e.on].push([e.t + IMP, clamp(e.hp, 0, 100)]); }
    }
    P = { IMP, act, foeAct, fhp, shp, actions, rounds };
    MEMO.set(L, P); return P;
  }
  const hpAt = (list, t) => { let v = 100; for (const [at, hp] of list) { if (at > t) break; v = hp; } return v; };
  function bar(g, cx, top, w, hp, lag, foe) {
    const h = Math.max(5, w * 0.13);
    rr(g, cx - w / 2 - 2, top - 2, w + 4, h + 4, h); g.fillStyle = INK; g.fill();
    rr(g, cx - w / 2, top, w, h, h / 2); g.fillStyle = '#3a1010'; g.fill();
    if (lag > hp) { rr(g, cx - w / 2, top, w * lag / 100, h, h / 2); g.fillStyle = '#fff3d6'; g.fill(); }
    if (hp > 0) { rr(g, cx - w / 2, top, Math.max(h, w * hp / 100), h, h / 2); g.fillStyle = foe ? (hp > 35 ? '#ff7a4a' : '#ff3a3a') : hp > 55 ? '#5ee06a' : hp > 25 ? '#ffd23f' : '#ff5a4a'; g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(cx - w / 2 + h / 2, top + 1, Math.max(0, w * hp / 100 - h), h * 0.3); }
  }
  function puff(g, x, y, r, k) { g.save(); g.globalAlpha = (1 - k) * 0.8; g.fillStyle = '#e8e0d4'; for (let i = 0; i < 6; i++) { const a = i * 1.05; g.beginPath(); g.arc(x + Math.cos(a) * r * k, y + Math.sin(a) * r * 0.6 * k - r * k * 0.4, r * (0.35 + 0.3 * (1 - k)), 0, 7); g.fill(); } g.restore(); }

  // The timeline time t seconds into a playback of play seconds: every fight ends ~2.5 s before the
  // playback does (so its result shows), played a little slower or faster than real time to get there.
  function clock(L, t, play) { const speed = clamp((L.length || 1) / Math.max(3, (play || 30) - 2.5), 0.75, 4); return t * speed; }

  function lane(g, x, y, w, h, L, t, o = {}) {
    if (!L) return;
    // A tall box (a phone): the stage on top, the squad's roster below.
    if (h > w * 1.05 && !o.compact) {
      const need = (L.squad.length + 1) * 38 + 10, sh = Math.round(clamp(h - need, w * 0.7, Math.min(h * 0.7, w * 0.95)));
      stage(g, x, y, w, sh, L, t, o);
      roster(g, x, y + sh, w, h - sh, L, t, o);
      return;
    }
    stage(g, x, y, w, h, L, t, o);
  }

  function stage(g, x, y, w, h, L, t, o) {
    const P = prep(L), now = o.now || 0, IMP = P.IMP, start = L.start || 1.8;
    const gy = y + h * 0.86, nS = L.squad.length;
    const s = Math.min(h * 0.32, w * 0.19) * (nS > 5 ? 0.85 : 1);
    // the shake of a crit
    const crit = P.actions.find((e) => e.crit && t >= e.t + IMP && t < e.t + IMP + 0.25);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    if (crit) { const k = 1 - (t - crit.t - IMP) / 0.25; g.translate(Math.sin(now * 90) * h * 0.012 * k, Math.cos(now * 70) * h * 0.008 * k); }
    field(g, x, y, w, h, now, o.theme, gy);
    const cur = P.actions.find((e) => t >= e.t && t < e.t + e.dur) || null;
    const over = t >= L.length;

    // where everyone stands: two ranks a side; monsters close up as the front ones fall
    const colS = Math.min(s * 0.95, (w * 0.36) / Math.max(1, Math.ceil(nS / 2) - 0.5));
    const sq = L.squad.map((m, i) => { const c = Math.floor(i / 2), row = i % 2; return { x: x + w * 0.4 - c * colS - row * colS * 0.5, y: gy - row * h * 0.08, k: row ? 0.92 : 1 }; });
    const gone = (f) => f.dead != null && t >= f.dead + 0.7;
    const foeX = (rank) => x + w * 0.6 + rank * Math.min(s * 0.9, (w * 0.34) / Math.max(1, L.foes.length - 1));
    const fo = L.foes.map((f, i) => {
      let rank = 0, last = -1; for (let j = 0; j < i; j++) { const fj = L.foes[j]; if (!gone(fj)) rank++; else last = Math.max(last, fj.dead + 0.7); }
      let fx = foeX(rank); if (last >= 0 && t - last < 0.5) fx = lerp(foeX(rank + 1), fx, ease((t - last) / 0.5));
      const size = f.boss ? Math.min(s * 1.6, h * 0.5) : f.big ? s * 1.25 : s * 0.95;
      return { x: fx, y: gy - (i % 2) * h * 0.05, size };
    });

    // the fighters' feet: whose turn it is
    if (cur && !over) {
      const p = cur.foe ? fo[cur.by] : sq[cur.by];
      if (p) { const r = (cur.foe ? fo[cur.by].size * 0.5 : s * 0.45), pulse = 0.6 + 0.4 * Math.sin(now * 8); g.save(); g.globalAlpha = pulse; g.fillStyle = cur.foe ? 'rgba(255,90,60,0.55)' : 'rgba(255,220,80,0.6)'; g.beginPath(); g.ellipse(cur.foe || cur.k === 'shot' ? p.x : p.x, p.y, r, r * 0.25, 0, 0, 7); g.fill(); g.restore(); }
    }

    // monsters (back to front)
    const fDraw = [];
    L.foes.forEach((f, i) => {
      const dead = f.dead != null && t >= f.dead ? Math.min(1, (t - f.dead) * 1.5) : 0; if (dead >= 1) return;
      const p = fo[i]; let fx = p.x;
      if (cur && cur.foe && cur.by === i && sq[cur.on]) { const q = (t - cur.t) / cur.dur, reach = Math.max(0, fx - sq[cur.on].x - s * 0.9); fx -= reach * (q < 0.45 ? ease(q / 0.45) : q < 0.7 ? 1 : 1 - ease((q - 0.7) / 0.3)); }
      const hit = P.actions.some((e) => !e.foe && e.on === i && t >= e.t + IMP && t < e.t + IMP + 0.25);
      fDraw.push({ y: p.y, fn: () => {
        FA().monster(g, f.key, fx + (hit ? s * 0.12 : 0), p.y, p.size, now + i, { flip: true, hurt: hit ? 1 : 0, dead });
        const hp = hpAt(P.fhp[i], t), lag = hpAt(P.fhp[i], t - 0.6);
        if (!dead && (hp < 100 || !o.compact)) bar(g, fx, p.y - p.size * (f.boss ? 1.25 : f.key === 'wyverns' ? 1.0 : 0.95) - s * 0.12, Math.max(28, p.size * 0.6), hp, lag, true);
      } });
    });
    // the squad
    const sDraw = [], leaderId = (L.squad.find((m) => m.kind === 'you') || {}).id || L.id;
    L.squad.forEach((m, i) => {
      const ko = m.ko != null && t >= m.ko ? Math.min(1, (t - m.ko) * 2) : 0, p = sq[i];
      let mx = p.x, pose = READY, walk = false, draw = m.ranged ? 0.1 : 0, trail = false, hop = 0;
      if (cur && !cur.foe && cur.by === i) {
        const q = (t - cur.t) / cur.dur;
        if (cur.k === 'shot') { draw = q < IMP / cur.dur ? ease(q / (IMP / cur.dur)) : 0; }
        else if (fo[cur.on]) { // walk up, attack, walk back
          const reach = m.w.type === 'spear' ? s * 1.05 : s * 0.7, tx = Math.max(p.x, fo[cur.on].x - fo[cur.on].size * 0.3 - reach), go = 0.28, back = 0.72;
          if (q < go) { mx = lerp(p.x, tx, ease(q / go)); walk = true; }
          else if (q < back) { mx = tx; const a = (q - go) / (back - go); pose = attackPose(m.w, a); mx += (pose.lunge || 0) * s * 0.6; trail = a > 0.45 && a < 0.7; }
          else { mx = lerp(tx, p.x, ease((q - back) / (1 - back))); walk = true; }
        }
      }
      if (over && L.won && !ko) hop = Math.abs(Math.sin(now * 6 + i)) * s * 0.12;
      const hurt = P.actions.some((e) => e.foe && e.on === i && t >= e.t + IMP && t < e.t + IMP + 0.3);
      const who = m.kind === 'you' ? { id: m.id, name: m.name } : altOf(leaderId, m, i), size = s * p.k * (m.kind === 'you' ? 1.08 : 1);
      sDraw.push({ y: p.y, fn: () => {
        g.save(); if (hurt) g.translate(-s * 0.1, 0);
        leader(g, who, mx, p.y - hop, size, { w: m.w, t: now + i * 0.3, walk, pose, draw, hurt, ko, facing: 1, trail, shine: m.kind === 'you' ? now * 0.5 : null, mood: over && L.won ? 'grin' : undefined });
        g.restore();
        if (ko) { label(g, '💫', mx - s * 0.3, p.y - s * 0.5, s * 0.3, '#fff'); return; }
        const hp = hpAt(P.shp[i], t), lag = hpAt(P.shp[i], t - 0.6);
        bar(g, mx, p.y - size * 1.12 - hop, Math.max(26, s * 0.62), hp, lag, false);
        if (m.kind === 'you') label(g, clean(m.name).slice(0, 12), mx, p.y + s * 0.13, Math.max(10, s * 0.17), m.kind === 'you' ? '#ffd23f' : '#fff');
      } });
    });
    // back rank first, then the front: everyone overlaps the right way
    for (const d of sDraw.concat(fDraw).sort((a, b) => a.y - b.y)) d.fn();

    // arrows in flight, impact flashes, damage numbers
    for (const e of P.actions) {
      const at = e.t + IMP;
      if (e.k === 'shot' && sq[e.by] && fo[e.on] && t >= e.t + IMP * 0.8 && t < at) {
        const a = clamp((t - e.t - IMP * 0.8) / (IMP * 0.2), 0, 1), sx = sq[e.by].x + s * 0.3, tx = fo[e.on].x, ax = lerp(sx, tx, a), ay = lerp(sq[e.by].y, fo[e.on].y, a) - s * 0.55 - Math.sin(a * Math.PI) * h * 0.1;
        g.strokeStyle = '#6a4428'; g.lineWidth = Math.max(2, s * 0.04); g.beginPath(); g.moveTo(ax - s * 0.5, ay + Math.cos(a * Math.PI) * s * 0.08); g.lineTo(ax, ay); g.stroke();
        g.fillStyle = '#c8ccd2'; g.beginPath(); g.arc(ax, ay, Math.max(2, s * 0.04), 0, 7); g.fill();
      }
      if (t >= at && t - at < 1.0) {
        const p = e.foe ? sq[e.on] : fo[e.on]; if (!p) continue;
        const a = (t - at) / 1.0, top = e.foe ? s : p.size, px = p.x + (e.foe ? 0 : -s * 0.05), py = p.y - top * 0.75 - a * h * 0.12;
        if (t - at < 0.14) { const k = 1 - (t - at) / 0.14; g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,250,210,${0.9 * k})`; g.beginPath(); for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.45 : 1) * s * 0.55 * (1.2 - k * 0.4), an = i * Math.PI / 5 + e.t; g.lineTo(p.x + Math.cos(an) * r, p.y - top * 0.45 + Math.sin(an) * r); } g.closePath(); g.fill(); g.restore(); }
        g.globalAlpha = a < 0.75 ? 1 : 1 - (a - 0.75) / 0.25;
        const big = e.crit ? 1.5 : 1, pop = 1 + 0.35 * Math.max(0, 1 - (t - at) / 0.15);
        if (e.crit) label(g, 'CRIT!', px, py - s * 0.36 * big, s * 0.2 * pop, '#ff9a2a', { font: "'Lilita One', sans-serif", weight: 400 });
        label(g, String(e.dmg), px, py, s * 0.34 * big * pop, e.foe ? '#ff6a5a' : e.crit ? '#ffd23f' : '#fff', { font: "'Lilita One', sans-serif", weight: 400 });
        g.globalAlpha = 1;
      }
      // a monster falls: a puff of dust where it stood
    }
    L.foes.forEach((f, i) => { if (f.dead != null && t >= f.dead && t < f.dead + 0.7) puff(g, fo[i].x, fo[i].y - fo[i].size * 0.3, fo[i].size * 0.6, (t - f.dead) / 0.7); });

    // the stage's text: the title, the round, what just happened
    const px = Math.max(11, Math.min(h * 0.065, w * 0.045));
    if (o.title) { g.font = `800 ${Math.round(px)}px 'Fredoka', sans-serif`; const tw = Math.min(w * 0.6, g.measureText(o.title).width + px * 1.4); rr(g, x + px * 0.4, y + px * 0.4, tw, px * 1.7, px * 0.85); g.fillStyle = 'rgba(20,12,8,0.78)'; g.fill(); g.save(); g.beginPath(); g.rect(x + px * 0.4, y, tw - px * 0.5, h); g.clip(); label(g, o.title, x + px * 1.1, y + px * 1.25, px, '#ffd23f', { align: 'left' }); g.restore(); }
    const round = P.rounds.filter((r) => r <= t).length;
    if (round && !over) { const rt = `ROUND ${round}`; g.font = `400 ${Math.round(px)}px 'Lilita One', sans-serif`; const tw = g.measureText(rt).width + px * 1.4; rr(g, x + w - tw - px * 0.4, y + px * 0.4, tw, px * 1.7, px * 0.85); g.fillStyle = 'rgba(20,12,8,0.78)'; g.fill(); label(g, rt, x + w - tw / 2 - px * 0.4, y + px * 1.25, px, '#fff3d6', { font: "'Lilita One', sans-serif", weight: 400 }); }
    if (cur && !over) {
      const actor = cur.foe ? L.foes[cur.by] : L.squad[cur.by], target = cur.foe ? L.squad[cur.on] : L.foes[cur.on];
      if (actor && target) {
        const style = cur.foe ? null : STYLE[actor.w && actor.w.type] || 'slash';
        const txt = cur.foe ? `${clean(actor.name)} strike ${clean(target.name)}!` : `${clean(actor.name)} ${VERB[style]} the ${clean(target.name)}!`;
        const cp = px * (o.compact ? 0.95 : 1.15), cy = y + px * 3.4;
        g.font = `800 ${Math.round(cp)}px 'Fredoka', sans-serif`; const tw = Math.min(w * 0.94, g.measureText(txt).width + cp * 1.6);
        rr(g, x + w / 2 - tw / 2, cy - cp * 0.9, tw, cp * 1.8, cp * 0.9); g.fillStyle = cur.foe ? 'rgba(90,16,10,0.82)' : 'rgba(12,40,18,0.82)'; g.fill();
        label(g, txt, x + w / 2, cy, cp, cur.foe ? '#ffb09a' : '#a8ff9a');
      }
    }
    if (t < start && !o.showcase) { const k = t / start; label(g, k < 0.6 ? 'GET READY…' : 'FIGHT!', x + w / 2, y + h * 0.42, px * (k < 0.6 ? 1.6 : 2.4), k < 0.6 ? '#fff3d6' : '#ffd23f', { font: "'Lilita One', sans-serif", weight: 400 }); }
    if (over) {
      const k = clamp((t - L.length) * 3, 0, 1), won = L.won, bh = Math.min(h * 0.2, px * 3.6), by = y + h * 0.36;
      g.save(); g.globalAlpha = k; g.fillStyle = won ? 'rgba(20,60,20,0.72)' : 'rgba(60,20,16,0.72)'; g.fillRect(x, by - bh / 2, w, bh);
      label(g, won ? '🏆 VICTORY!' : '💨 RETREAT!', x + w / 2, by, bh * 0.55 * (1 + 0.2 * (1 - k)), won ? '#7dff8a' : '#ffb08a', { font: "'Lilita One', sans-serif", weight: 400 });
      g.restore();
    }

    // the weapon you made, shown off before the fight (the phone)
    if (o.showcase && o.showcase.w && t < start) {
      const W = o.showcase.w, k = clamp(t / 0.4, 0, 1), out = clamp((start - t) / 0.35, 0, 1), cx = x + w / 2, cy = y + h * 0.45;
      g.save(); g.globalAlpha = Math.min(k, out);
      g.fillStyle = 'rgba(10,6,4,0.72)'; g.fillRect(x, y, w, h);
      g.save(); g.globalCompositeOperation = 'lighter'; const gl = g.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.5); gl.addColorStop(0, 'rgba(255,200,90,0.45)'); gl.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gl; g.fillRect(x, y, w, h); g.restore();
      g.save(); g.translate(cx, cy); g.rotate(-0.2 + Math.sin(now * 2) * 0.05);
      const len = Math.min(w * 0.75, h * 0.8);
      if (FA().isBow(W)) { g.rotate(Math.PI / 2 - 0.2); FA().weapon(g, W, 0, 0, len, 0, {}); } else FA().weapon(g, W, -len / 2, 0, len, 0, { shine: now * 0.8 });
      g.restore();
      label(g, o.showcase.who || 'Your new weapon', cx, y + h * 0.1, px * 1.1, '#fff');
      label(g, clean(W.name), cx, y + h * 0.8, px * 1.5, '#ffd23f', { font: "'Lilita One', sans-serif", weight: 400 });
      g.font = `900 ${Math.round(px * 1.2)}px sans-serif`; label(g, '★'.repeat(W.stars || 0) + '☆'.repeat(5 - (W.stars || 0)), cx, y + h * 0.9, px * 1.2, '#ffd23f', { font: 'sans-serif', weight: 900 });
      g.restore();
    }
    g.restore();
  }

  // The phone's roster under the stage: each member's weapon, health and damage so far.
  function roster(g, x, y, w, h, L, t, o) {
    const P = prep(L), IMP = P.IMP;
    g.fillStyle = '#241610'; g.fillRect(x, y, w, h);
    const n = L.squad.length, rowH = Math.min((h - 8) / Math.max(1, n + 0.7), 56), px = clamp(rowH * 0.36, 10, 17);
    label(g, 'YOUR SQUAD', x + 12, y + rowH * 0.36, px * 0.85, '#ffc94a', { align: 'left', weight: 800 });
    const dealt = L.squad.map(() => 0); for (const e of P.actions) if (!e.foe && t >= e.t + IMP && dealt[e.by] != null) dealt[e.by] += e.dmg;
    const cur = P.actions.find((e) => !e.foe && t >= e.t && t < e.t + e.dur);
    L.squad.forEach((m, i) => {
      const ry = y + rowH * (0.6 + i), ko = m.ko != null && t >= m.ko, hp = hpAt(P.shp[i], t), lag = hpAt(P.shp[i], t - 0.6);
      if (cur && cur.by === i) { rr(g, x + 6, ry + 2, w - 12, rowH - 4, rowH * 0.25); g.fillStyle = 'rgba(255,210,80,0.16)'; g.fill(); }
      g.save(); if (ko) g.globalAlpha = 0.5;
      if (m.w) { const ic = rowH * 0.8; try { const im = iconImg(m.w, Math.round(ic)); if (im.complete && im.naturalWidth) g.drawImage(im, x + 10, ry + (rowH - ic) / 2, ic, ic); } catch (e) { /* fine */ } }
      // one line each: weapon, name, health, damage dealt
      const nx = x + 14 + rowH * 0.85, bw = w * 0.34, bx = x + w * 0.42;
      label(g, clean(m.name).slice(0, 10) + (ko ? ' 💫' : ''), nx, ry + rowH * 0.5, px, m.kind === 'you' ? '#ffd23f' : '#fff3d6', { align: 'left' });
      bar(g, bx + bw / 2, ry + rowH * 0.5 - bw * 0.065, bw, ko ? 0 : hp, lag, false);
      label(g, '💥 ' + dealt[i], x + w - 12, ry + rowH * 0.5, px, '#fff', { align: 'right' });
      g.restore();
    });
  }
  const ICONS = new Map();
  function iconImg(w, size) { const url = FA().icon(w, size); let im = ICONS.get(url); if (!im) { im = new Image(); im.src = url; ICONS.set(url, im); if (ICONS.size > 60) ICONS.delete(ICONS.keys().next().value); } return im; }

  window.FORGE_WAR = { lane, clock, leader, attackPose, field, READY };
})();
