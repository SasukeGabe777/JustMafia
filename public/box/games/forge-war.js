'use strict';
// JustForge battle playback (TV and phones): a squad's lane from the server's turn-by-turn timeline
// (box/games/forge-battle.js). Your own character leads, side-on, holding the weapon you made in its own
// hands (drawn without its arms by BOX.drawChar, then arms from BOX.armLook); your companions are alt
// versions of your character (same face and hair, their own outfits). On its turn a fighter walks up to
// the front enemy and attacks the way its weapon does: daggers and spears thrust, swords slash, axes,
// maces, hammers and greatswords chop overhead; archers draw and loose. Then each monster lunges back.
//   FORGE_WAR.lane(g, x, y, w, h, lane, t, o)  one lane at playback time t (seconds); o: { now, showcase, labels }
//   FORGE_WAR.leader(g, who, x, y, s, o)       a character with a weapon (o: w, pose {a, wa}, facing, walk, t, ko, draw, hurt)
//   FORGE_WAR.attackPose(w, a)                 the arm pose of a weapon's attack at progress a (0..1, impact at 0.6)
(function () {
  const FA = () => window.FORGE_ART;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const INK = '#1a0e08';
  function ink(g, lw) { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }

  // ---------------- attack styles ----------------
  // a: progress through the attack (0..1); the blow lands at 0.6. Returns the arm angle (a), the weapon
  // angle (wa), a lunge (fraction of a step forward) and a hop. READY is the stance between turns.
  const READY = { a: 0.35, wa: -0.75, lunge: 0, hop: 0 };
  const STYLE = { dagger: 'stab', spear: 'stab', shortsword: 'slash', longsword: 'slash', axe: 'chop', mace: 'chop', warhammer: 'chop', greatsword: 'chop' };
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
    if (!ok) { g.font = `${Math.round(s * 0.7)}px serif`; g.textAlign = 'center'; g.fillText((who && who.avatar) || '🧑', x, y - s * 0.1); }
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
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,255,230,0.55)'; g.lineWidth = s * 0.06; g.lineCap = 'round';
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

  // ---------------- the field ----------------
  function field(g, x, y, w, h, t, theme) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const ember = theme === 'ember';
    const sky = g.createLinearGradient(0, y, 0, y + h * 0.62); sky.addColorStop(0, ember ? '#3a1a22' : '#7ec8ff'); sky.addColorStop(1, ember ? '#d8643a' : '#dff2ff'); g.fillStyle = sky; g.fillRect(x, y, w, h);
    const hill = (col, amp, base, f) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= 24; i++) { const px = x + (i / 24) * w; g.lineTo(px, y + h * base - Math.sin(i * f + 1) * amp * h); } g.lineTo(x + w, y + h); g.fill(); };
    hill(ember ? '#5a2a2a' : '#9ad08a', 0.05, 0.62, 0.7); hill(ember ? '#4a2020' : '#6fb86a', 0.035, 0.7, 1.3);
    const gr = g.createLinearGradient(0, y + h * 0.72, 0, y + h); gr.addColorStop(0, ember ? '#6a3a2a' : '#7ec46a'); gr.addColorStop(1, ember ? '#3a1a10' : '#4e9a48'); g.fillStyle = gr; g.fillRect(x, y + h * 0.74, w, h * 0.26);
    g.restore();
  }

  // ---------------- one lane ----------------
  // Where everyone stands between turns: the squad on the left (front first), the monsters on the right;
  // monsters step up as the ones in front fall.
  function homes(L, t, x, w, size) {
    const nS = L.squad.length, alive = L.foes.map((f) => f.dead == null || t < f.dead + 0.6), nF = Math.max(1, alive.filter(Boolean).length);
    const gap = Math.min(size * 0.8, (w * 0.34) / Math.max(1, nS - 1)), gapF = Math.min(size * 0.75, (w * 0.32) / Math.max(1, nF - 1));
    const s = L.squad.map((m, i) => x + w * 0.42 - i * gap);
    let n = 0; const f = L.foes.map((fo, i) => (alive[i] ? x + w * 0.62 + (n++) * gapF : x + w * 0.62));
    return { s, f, gap: Math.max(gap, size * 0.5) };
  }
  function lane(g, x, y, w, h, L, t, o = {}) {
    if (!L) return;
    const now = o.now || 0, s = Math.min(h * 0.42, w * 0.19), ground = y + h * 0.88, act = L.act || 1.15, foeAct = L.foeAct || 0.95, IMP = L.impact || 0.6;
    field(g, x, y, w, h, t, o.theme);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const H = homes(L, t, x, w, s), leaderId = (L.squad.find((m) => m.kind === 'you') || {}).id || L.id;
    const cur = L.ev.find((e) => (e.k === 'hit' || e.k === 'shot') && t >= e.t && t < e.t + act) || L.ev.find((e) => e.k === 'bite' && t >= e.t && t < e.t + foeAct);
    // monsters
    L.foes.forEach((f, i) => {
      const dead = f.dead != null && t >= f.dead ? Math.min(1, (t - f.dead) * 1.5) : 0; if (dead >= 1) return;
      let fx = H.f[i];
      if (cur && cur.k === 'bite' && cur.by === i) { const p = (t - cur.t) / foeAct, reach = Math.abs(fx - H.s[cur.on]) - H.gap * 0.55; fx -= reach * (p < 0.45 ? ease(p / 0.45) : p < 0.7 ? 1 : 1 - ease((p - 0.7) / 0.3)); }
      const hit = L.ev.some((e) => (e.k === 'hit' || e.k === 'shot') && e.on === i && t >= e.t + IMP && t < e.t + IMP + 0.25);
      FA().monster(g, f.key, fx + (hit ? h * 0.03 : 0), ground - (i % 2) * h * 0.03, Math.min(h * (f.boss ? 0.85 : f.big ? 0.56 : 0.34), s * (f.boss ? 2.1 : f.big ? 1.35 : 0.85)), now + i, { flip: true, hurt: hit ? 1 : 0, dead });
    });
    // the squad
    L.squad.forEach((m, i) => {
      const ko = m.ko != null && t >= m.ko ? Math.min(1, (t - m.ko) * 2) : 0;
      let mx = H.s[i], pose = READY, walk = false, draw = m.ranged ? 0.1 : 0, trail = false;
      if (cur && cur.by === i && cur.k !== 'bite') {
        const p = (t - cur.t) / act;
        if (cur.k === 'shot') { draw = p < IMP / act ? ease(p / (IMP / act)) : 0; }
        else { // walk up, attack, walk back
          const reach = m.w.type === 'spear' ? H.gap * 1.0 : H.gap * 0.62, tx = H.f[cur.on] - reach;
          const go = 0.28, back = 0.72;
          if (p < go) { mx = lerp(H.s[i], tx, ease(p / go)); walk = true; }
          else if (p < back) { mx = tx; const a = (p - go) / (back - go); pose = attackPose(m.w, a); mx += (pose.lunge || 0) * H.gap; trail = a > 0.45 && a < 0.7; }
          else { mx = lerp(tx, H.s[i], ease((p - back) / (1 - back))); walk = true; }
        }
      }
      const hurt = L.ev.some((e) => e.k === 'bite' && e.on === i && t >= e.t + IMP && t < e.t + IMP + 0.3);
      const who = m.kind === 'you' ? { id: m.id, name: m.name } : altOf(leaderId, m, i);
      g.save(); if (hurt) g.translate(-h * 0.03, 0);
      leader(g, who, mx, ground - (i % 2) * h * 0.035, s * (m.kind === 'you' ? 1.06 : 0.94), { w: m.w, t: now + i * 0.3, walk, pose, draw, hurt, ko, facing: 1, trail, shine: m.kind === 'you' ? now * 0.5 : null });
      g.restore();
      if (o.labels !== false && (m.kind === 'you' || h > 260)) { g.font = `800 ${Math.round(h * 0.06)}px 'Fredoka', sans-serif`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = INK; g.strokeText(m.name, mx, ground + h * 0.08); g.fillStyle = m.kind === 'you' ? '#ffd23f' : '#fff'; g.fillText(m.name, mx, ground + h * 0.08); }
    });
    // arrows in flight, impact flashes, damage numbers
    for (const e of L.ev) {
      const at = e.t + IMP;
      if (e.k === 'shot' && t >= e.t + IMP * 0.85 && t < at + 0.05) { const a = clamp((t - e.t - IMP * 0.85) / (IMP * 0.15 + 0.05), 0, 1), sx = H.s[e.by], tx = H.f[e.on], ax = lerp(sx, tx, a), ay = ground - s * 0.55 - Math.sin(a * Math.PI) * h * 0.08; g.strokeStyle = '#6a4428'; g.lineWidth = Math.max(2, h * 0.012); g.beginPath(); g.moveTo(ax - h * 0.12, ay); g.lineTo(ax, ay); g.stroke(); }
      if ((e.k === 'hit' || e.k === 'shot' || e.k === 'bite') && t >= at && t - at < 0.9) {
        const a = (t - at) / 0.9, onFoe = e.k !== 'bite', px = onFoe ? H.f[e.on] : H.s[e.on], py = ground - h * (onFoe ? 0.55 : 0.6) - a * h * 0.16;
        if (t - at < 0.12) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,250,210,0.9)'; g.beginPath(); g.arc(px, ground - h * 0.3, h * 0.12 * (1 - (t - at) / 0.12), 0, 7); g.fill(); g.restore(); }
        g.globalAlpha = 1 - a; g.font = `900 ${Math.round(h * (e.crit ? 0.15 : 0.11))}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = INK;
        const txt = (e.crit ? 'CRIT ' : '') + e.dmg; g.strokeText(txt, px, py); g.fillStyle = onFoe ? (e.crit ? '#ffd23f' : '#fff') : '#ff6a5a'; g.fillText(txt, px, py); g.globalAlpha = 1;
      }
    }
    // whose turn it is
    if (cur && t > (L.start || 0)) { const yourTurn = cur.k !== 'bite'; g.font = `800 ${Math.round(h * 0.065)}px 'Fredoka', sans-serif`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = INK; const txt = yourTurn ? 'YOUR SQUAD ATTACKS' : 'THE MONSTERS STRIKE BACK'; g.strokeText(txt, x + w / 2, y + h * 0.1); g.fillStyle = yourTurn ? '#7dff8a' : '#ff9a7a'; g.fillText(txt, x + w / 2, y + h * 0.1); }
    // the weapon you made, shown off before the fight
    if (o.showcase && o.showcase.w && t < (L.start || 1.8)) {
      const W = o.showcase.w, k = clamp(t / 0.4, 0, 1), cx = x + w / 2, cy = y + h * 0.42;
      g.fillStyle = `rgba(10,6,4,${0.6 * k})`; g.fillRect(x, y, w, h);
      g.save(); g.globalAlpha = k; g.translate(cx, cy); g.rotate(-0.2 + Math.sin(now * 2) * 0.05);
      const len = Math.min(w * 0.7, h * 0.9);
      if (FA().isBow(W)) { g.rotate(Math.PI / 2 - 0.2); FA().weapon(g, W, 0, 0, len, 0, {}); } else FA().weapon(g, W, -len / 2, 0, len, 0, { shine: now * 0.8 });
      g.restore();
      g.globalAlpha = k; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = INK;
      g.font = `900 ${Math.round(h * 0.09)}px 'Lilita One', sans-serif`; g.strokeText(W.name, cx, y + h * 0.78); g.fillStyle = '#ffd23f'; g.fillText(W.name, cx, y + h * 0.78);
      g.font = `900 ${Math.round(h * 0.07)}px sans-serif`; const st = '★'.repeat(W.stars || 0) + '☆'.repeat(5 - (W.stars || 0)); g.strokeText(st, cx, y + h * 0.88); g.fillText(st, cx, y + h * 0.88);
      g.font = `800 ${Math.round(h * 0.055)}px 'Fredoka', sans-serif`; g.fillStyle = '#fff'; g.strokeText(o.showcase.who || 'Your new weapon', cx, y + h * 0.12); g.fillText(o.showcase.who || 'Your new weapon', cx, y + h * 0.12);
      g.globalAlpha = 1;
    }
    if (t >= L.length) { const won = L.won; g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, y + h * 0.3, w, h * 0.22); g.font = `900 ${Math.round(h * 0.15)}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = INK; const txt = won ? '🏆 VICTORY!' : '💨 RETREAT!'; g.strokeText(txt, x + w / 2, y + h * 0.46); g.fillStyle = won ? '#7dff8a' : '#ffb08a'; g.fillText(txt, x + w / 2, y + h * 0.46); }
    g.restore();
  }
  window.FORGE_WAR = { lane, leader, attackPose, field, READY };
})();
