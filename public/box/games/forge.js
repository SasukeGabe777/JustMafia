'use strict';
// JustForge: TV and phone screens, the designed lobby, the title screen and haptics.
// A big game with its own address (/forge) and look (public/box/forge-theme.css). The art is drawn in
// code by public/box/games/forge-art.js; the phone's crafting mini-games are public/box/games/forge-mini.js.
(function () {
  const { esc, timer } = BOX;
  const FA = () => window.FORGE_ART;
  const face = (p, s = 32) => (BOX.face ? BOX.face(p, s) : `<span>${esc((p && p.avatar) || '🙂')}</span>`);
  const nm = (s) => esc(BOX.filterText ? BOX.filterText(s) : s);
  const stars = (n) => `<span class="fg-stars">${'★'.repeat(n || 0)}<i>${'★'.repeat(5 - (n || 0))}</i></span>`;
  const wimg = (w, size = 64, o) => (w && FA() ? `<img class="fg-wimg" src="${FA().icon(w, size, o)}" width="${size}" height="${size}" alt="">` : '');
  const ORE_NAME = (s, k) => (s.ores && s.ores[k] ? s.ores[k].name : k);
  const PHASE_NAME = { forge: '⚒️ Forging', call: '🚪 To the Arena', arena: '⚔️ The Arena', results: '🏆 Results', tourneyCall: '🏟️ Grand Tournament', royale: '💥 Battle Royale', duelCall: '⚔️ Next round', duel: '⚔️ Duels', over: '🏆 Final' };

  // ======================= the title screen (/forge) =======================
  // A smith's workshop at night: the furnace roars, a blade glows on the anvil and the hammer falls.
  function drawTitle(g, W, H, t, S) {
    const A = FA(); if (!A) { g.fillStyle = '#140c08'; g.fillRect(0, 0, W, H); return; }
    S.sp = S.sp || A.sparks(); S.lastHit = S.lastHit || 0; S.prev = S.prev == null ? t : S.prev;
    const dt = Math.min(0.05, Math.max(0, t - S.prev)); S.prev = t;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1a0f0c'); bg.addColorStop(0.6, '#2a1610'); bg.addColorStop(1, '#0e0806'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
    for (let y = 0; y < H * 0.75; y += 46) for (let x = (y / 46) % 2 ? -46 : 0; x < W; x += 92) g.strokeRect(x, y, 92, 46);
    const rack = [{ type: 'greatsword', mat: 'steel', grip: 'leather' }, { type: 'axe', mat: 'iron', grip: 'wire' }, { type: 'spear', mat: 'bronze', grip: 'silk' }, { type: 'warhammer', mat: 'starsteel', grip: 'leather', gem: 'sapphire' }, { type: 'longsword', mat: 'emberglass', grip: 'silk', gem: 'ruby' }, { type: 'mace', mat: 'copper', grip: 'leather' }];
    rack.forEach((w, i) => A.weapon(g, w, W * (0.58 + i * 0.07), H * 0.62, H * 0.42, -Math.PI / 2 + (i % 2 ? 0.08 : -0.08)));
    A.furnace(g, W * 0.16, H * 0.92, H * 0.85, t, 0.75);
    const ax = W * 0.42, ay = H * 0.92, as = Math.min(W * 0.32, H * 0.55);
    A.anvil(g, ax, ay, as);
    const cyc = (t % 1.1) / 1.1, hx = ax + as * 0.05, hy = ay - as * 0.42;
    A.weapon(g, { type: 'longsword', mat: 'steel', grip: 'leather' }, ax - as * 0.45, hy - 4, as * 0.95, 0, { hot: 0.85 });
    if (cyc < 0.06 && t - S.lastHit > 0.5) { S.lastHit = t; S.sp.spawn(hx, hy - 6, 26, 1.3); }
    // the hammer: lifts slowly, falls fast
    const ang = cyc < 0.12 ? -1.2 + (cyc / 0.12) * 1.2 : -1.2 * Math.sin(Math.min(1, (cyc - 0.12) / 0.88) * Math.PI / 2);
    g.save(); g.translate(hx + as * 0.38, hy - 4); g.rotate(ang); g.fillStyle = '#6a4a2a'; g.fillRect(-as * 0.38, -6, as * 0.38, 12); g.fillStyle = '#4a4e56'; g.fillRect(-as * 0.44, -as * 0.08, as * 0.1, as * 0.16); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(-as * 0.44, -as * 0.08, as * 0.1, as * 0.16); g.restore();
    S.sp.step(g, dt);
    S.emb = S.emb || Array.from({ length: 50 }, () => ({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 1 + Math.random() * 2.5 }));
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const e of S.emb) { e.y -= e.v * dt; if (e.y < -0.05) { e.y = 1.05; e.x = Math.random(); } g.fillStyle = `rgba(255,${120 + Math.round(e.r * 30)},40,0.7)`; g.beginPath(); g.arc((e.x + Math.sin(t + e.y * 9) * 0.01) * W, e.y * H, e.r, 0, 7); g.fill(); }
    g.restore();
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  }
  window.FORGE_TITLE_DRAW = drawTitle;
  function titleScreen(el, { start, back, resume, code }) {
    const G = BOX.games.forge;
    el.innerHTML = `<div class="fg-title"><canvas></canvas><div class="fg-title-card">
      <div class="fg-logo"><span class="a">Just</span><span class="b">Forge</span></div>
      <p class="fg-tag">Fire up your forge. Smelt, pour, hammer, quench and grind your way from a humble dagger to a mighty greatsword, then send your hero into the Arena with it.</p>
      ${resume ? `<button class="fg-go" id="fg-resume">▶ Back to the forge ${esc(code || '')}</button>` : ''}<button class="fg-go ${resume ? 'alt' : ''}" id="fg-go">⚒️ Light the forge</button>
      <div class="fg-row"><button class="fg-small" id="fg-how-b">How to play</button><button class="fg-small" id="fg-back">◀ JustGameBox</button></div>
      <ol class="fg-how" id="fg-how" hidden>${G.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ol>
      <p class="fg-fine">Open this on the TV; everyone forges on their phone. 1–100 smiths, best with 2–16.</p></div></div>`;
    el.querySelector('#fg-go').onclick = start; const rs = el.querySelector('#fg-resume'); if (rs) rs.onclick = resume; el.querySelector('#fg-back').onclick = back;
    el.querySelector('#fg-how-b').onclick = () => { const h = el.querySelector('#fg-how'); h.hidden = !h.hidden; };
    const cv = el.querySelector('canvas'), S = {}, t0 = performance.now();
    const step = () => {
      if (!document.body.contains(cv)) return;
      const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(1.5, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
      const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); drawTitle(g, W, H, (performance.now() - t0) / 1000, S);
      requestAnimationFrame(step);
    };
    step();
  }

  // ======================= the TV =======================
  const TV = { s: null, el: null, mode: '', raf: 0, t0: 0, key: '', fx: [], gone: {} };
  // When a timed playback started (performance clock), from the state's endsIn and its length.
  function startPlayback(key, playMs, endsIn) { if (TV.key !== key) { TV.key = key; TV.t0 = performance.now() - Math.max(0, playMs - endsIn); TV.fx = []; TV.gone = {}; } }
  const elapsed = () => (performance.now() - TV.t0) / 1000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const inTourney = (p) => /tour|duel|royale|over/.test(p);
  function topBar(s) {
    const plan = (s.plan || []).map((p, i) => `<span class="fg-plan ${i < s.tier || inTourney(s.phase) ? 'done' : i === s.tier ? 'now' : ''}" title="${esc(p.name)}">${wimg({ type: p.key, mat: i < s.tier ? 'steel' : 'iron', grip: 'leather' }, 34)}</span>`).join('<i class="fg-plan-dash"></i>');
    return `<div class="fg-logo sm"><span class="a">Just</span><span class="b">Forge</span></div><div class="fg-plan-row">${plan}<i class="fg-plan-dash"></i><span class="fg-plan ${inTourney(s.phase) ? 'now' : ''}">🏟️</span></div>
      <div class="fg-phase">${esc(PHASE_NAME[s.phase] || '')}</div><div class="fg-clock">${s.endsIn ? timer(s.endsIn) : ''}</div>`;
  }
  const ticker = (s) => (s.ticker || []).slice(0, 4).map((x) => `<div class="fg-tick">${esc(x.text)}</div>`).join('');
  const leaders = (s, n = 6) => `<ol class="fg-lead">${(s.standings || []).slice(0, n).map((r) => `<li>${face(r, 30)}<b>${nm(r.name)}</b><span>${r.points}</span></li>`).join('')}</ol>`;
  function stepPips(s, st) {
    const steps = s.steps || [], i = st.done ? steps.length : steps.indexOf(st.step);
    return `<div class="fg-pips">${steps.map((k, j) => `<i class="${j < i ? 'ok' : j === i ? (st.working ? 'now work' : 'now') : ''}">${s.stepInfo[k].icon}</i>`).join('')}</div>`;
  }
  function station(s, st, size) {
    const mini = size === 'mini', px = mini ? 36 : 64;
    const pic = st.done && st.weapon ? wimg(st.weapon, px) : st.mat ? wimg({ type: st.type, mat: st.mat, grip: 'leather' }, px, { hot: 1, stage: ['smelt', 'pour'].includes(st.step) ? 'ingot' : 'cast' }) : '<span class="fg-cold">🪨</span>';
    if (mini) return `<div class="fg-st mini ${st.done ? 'done' : ''}">${face(st, 34)}<div class="fg-st-pic">${pic}</div><div class="fg-bar"><i style="width:${st.done ? 100 : Math.round(100 * Math.max(0, (s.steps || []).indexOf(st.step)) / 6)}%"></i></div></div>`;
    return `<div class="fg-st ${st.done ? 'done' : ''} ${st.working ? 'working' : ''}"><div class="fg-st-head">${face(st, 40)}<b>${nm(st.name)}</b></div>
      <div class="fg-st-pic">${pic}${st.mat ? `<span class="fg-ore" style="--c:${esc((s.ores[st.mat] || {}).color || '#999')}">${esc(ORE_NAME(s, st.mat))}</span>` : ''}</div>
      ${st.done && st.weapon ? `<div class="fg-st-done">${stars(st.weapon.stars)}<small>${nm(st.weapon.name)}</small></div>` : stepPips(s, st)}</div>`;
  }
  function tvForge(s) {
    const W = s.weapon, list = s.stations || [], size = list.length > 60 ? 'mini' : list.length > 20 ? 'small' : '';
    const done = list.filter((x) => x.done).length;
    const order = W ? `<div class="fg-order"><div class="fg-order-pic">${wimg({ type: W.key, mat: 'steel', grip: 'leather' }, 150)}</div><div><small>ORDER ${s.tier + 1} OF ${s.tiers} · ${s.orderFor ? esc(s.orderFor.title.toUpperCase()) + ' NEEDS A' : 'YOUR OWN'}</small><h2>${esc(W.name)}</h2>
      <p>${W.parts.length} mould${W.parts.length > 1 ? 's' : ''} · then the ${s.monster ? esc(s.monster.name) + ' ' + s.monster.icon : 'Arena'}</p><p class="fg-done-n">✅ ${done} of ${list.length} smiths done</p></div></div>` : '';
    return `<div class="fg-forge"><div class="fg-forge-l">${order}<div class="fg-row-title">🔥 Forge Row</div><div class="fg-stations ${size}">${list.map((st) => station(s, st, size)).join('')}</div></div>
      <aside class="fg-side"><h3>🏅 Top smiths</h3>${leaders(s)}<h3>📣 The Row</h3>${ticker(s)}</aside></div>`;
  }
  function tvCall(s) {
    const M = s.monster, c = s.stanceCount || {}, total = Object.values(c).reduce((a, b) => a + b, 0) || 1;
    return `<div class="fg-call"><div class="fg-gate"><canvas class="fg-mon-cv" data-keep></canvas></div><div class="fg-call-info"><small>THE ARENA · WAVE ${s.tier + 1} OF ${s.tiers}</small><h2>${M ? M.icon + ' ' + esc(M.name) : ''}</h2>
      <p>Your heroes carry the weapons you just forged. Pick a stance on your phone, and call who will deal the most damage!</p>
      <div class="fg-stance-bars">${Object.entries(s.stances).map(([k, x]) => `<div><span>${x.icon} ${esc(x.name)}</span><i style="width:${Math.round(100 * (c[k] || 0) / total)}%"></i><b>${c[k] || 0}</b></div>`).join('')}</div></div></div>`;
  }
  function tvResults(s) {
    const S = s.siege; if (!S) return '';
    const top = S.heroes.slice().sort((a, b) => b.dmg - a.dmg), mvp = top[0], max = (mvp && mvp.dmg) || 1;
    return `<div class="fg-res ${S.won ? 'won' : 'lost'}"><h2>${S.won ? `🏆 The ${esc(S.monster.name)} are beaten!` : `💨 The ${esc(S.monster.name)} held the Arena…`}</h2>
      <div class="fg-res-row">${mvp ? `<div class="fg-mvp"><small>MVP</small>${BOX.body ? BOX.body({ id: mvp.id, name: mvp.name }, 220, { mood: 'grin' }) : ''}<b>${nm(mvp.name)}</b>${wimg(mvp.w, 90)}<span>${nm(mvp.w.name)} · ${mvp.dmg} damage</span></div>` : ''}
      <ol class="fg-dmg">${top.slice(0, 10).map((h) => `<li>${face(h, 34)}<b>${nm(h.name)}</b><i style="width:${Math.round(100 * h.dmg / max)}%"></i><span>${h.dmg}${h.ko != null ? ' 💫' : ''}</span></li>`).join('')}</ol>
      <aside class="fg-side"><h3>🏅 Standings</h3>${leaders(s, 8)}</aside></div></div>`;
  }
  function tvTourneyCall(s) {
    return `<div class="fg-tcall"><h2>🏟️ The Grand Tournament</h2><p>Every smith brings their best weapon. ${s.players > 16 ? 'A battle royale picks 16 for the bracket, then duels.' : s.players === 1 ? 'A lone smith takes on three champions.' : 'A bracket of duels.'} One stance a fight. Winner takes the crown!</p>
      <div class="fg-best">${(s.standings || []).slice(0, 8).map((r) => `<div class="fg-bcard">${face(r, 56)}<b>${nm(r.name)}</b>${r.best ? wimg(r.best, 80) + stars(r.best.stars) + `<small>${nm(r.best.name)}</small>` : ''}</div>`).join('')}</div></div>`;
  }
  function tvDuelCall(s) {
    const T = s.tour; if (!T || !T.round) return '';
    const bets = T.bets || {};
    const side = (p, w) => (p ? `<div class="fg-fside">${p.npc ? `<span class="fg-npc">${esc(p.icon)}</span>` : face(p, 54)}<b>${nm(p.name)}</b>${w ? wimg(w, 64) + stars(w.stars) : ''}${bets[p.id] ? `<small>🪙 ${bets[p.id]} bet${bets[p.id] > 1 ? 's' : ''}</small>` : ''}</div>` : '<div class="fg-fside empty">—</div>');
    const title = T.solo ? `Champion ${T.ladder + 1} of 3` : T.round.length === 1 ? 'THE FINAL' : T.round.length === 2 ? 'Semi-finals' : T.round.length === 4 ? 'Quarter-finals' : `Round ${T.roundNo}`;
    return `<div class="fg-dcall"><h2>⚔️ ${esc(title)}</h2><p>Fighters: pick your stance. Everyone else: bet on a winner!</p>
      <div class="fg-matches n${Math.min(8, T.round.length)}">${T.round.map((m) => (m.bye ? `<div class="fg-match bye">${side(m.a || m.b, m.wa || m.wb)}<em>BYE: straight through</em></div>` : `<div class="fg-match">${side(m.a, m.wa)}<em>VS</em>${side(m.b, m.wb)}</div>`)).join('')}</div></div>`;
  }
  function tvOver(s) {
    const st = s.standings || [], pod = [st[1], st[0], st[2]];
    return `<div class="fg-over"><h2>🏆 ${st[0] ? nm(st[0].name) + ' is the Master of the Forge!' : 'The forges cool…'}</h2>
      <div class="fg-podium">${pod.map((r, i) => (r ? `<div class="fg-pod p${[2, 1, 3][i]}">${BOX.body ? BOX.body(r, [170, 230, 140][i], { mood: i === 1 ? 'grin' : 'smile' }) : ''}${r.best ? wimg(r.best, 70) : ''}<b>${nm(r.name)}</b><span>${r.points} pts</span><div class="fg-step">${[2, 1, 3][i]}</div></div>` : '<div></div>')).join('')}</div>
      <div class="fg-awards">${(s.awards || []).map((a) => `<div class="fg-award">${face(a, 44)}<div><b>${a.icon} ${esc(a.title)}</b><span>${nm(a.name)}</span><small>${nm(a.why || '')}</small></div></div>`).join('')}</div>
      <ol class="fg-final">${st.slice(3, 10).map((r, i) => `<li><em>${i + 4}</em>${face(r, 28)}<b>${nm(r.name)}</b><span>${r.points}</span></li>`).join('')}</ol></div>`;
  }

  // ---- canvas playback: the siege, the royale and the duels ----
  function arenaBg(g, W, H, t) {
    const sky = g.createLinearGradient(0, 0, 0, H * 0.5); sky.addColorStop(0, '#2a1a3a'); sky.addColorStop(1, '#c86a3a'); g.fillStyle = sky; g.fillRect(0, 0, W, H * 0.5);
    g.fillStyle = '#5a4030'; g.fillRect(0, H * 0.18, W, H * 0.34);
    const rowH = H * 0.06, dot = Math.max(3, H * 0.008);
    for (let r = 0; r < 5; r++) { g.fillStyle = r % 2 ? '#6a4a36' : '#4e3626'; g.fillRect(0, H * 0.2 + r * rowH, W, rowH); for (let x = (r * 17) % 23; x < W; x += dot * 3.6) { const b = Math.sin(t * 6 + x * 0.3 + r) > 0.6 ? -dot * 0.6 : 0; g.fillStyle = ['#e8b68a', '#c88a5a', '#8a5a3a', '#f0c8a0'][Math.floor(x + r) % 4]; g.beginPath(); g.arc(x, H * 0.2 + r * rowH + rowH * 0.3 + b, dot, 0, 7); g.fill(); } }
    for (let i = 0; i < 6; i++) { const x = W * (0.08 + i * 0.17); g.fillStyle = ['#c0283c', '#ffd23f', '#2a6aff'][i % 3]; g.beginPath(); g.moveTo(x, H * 0.04); g.lineTo(x + H * 0.05 + Math.sin(t * 3 + i) * 6, H * 0.07); g.lineTo(x, H * 0.1); g.fill(); g.fillStyle = '#3a2a1a'; g.fillRect(x - 3, H * 0.03, 5, H * 0.17); }
    g.fillStyle = '#3a2a20'; g.fillRect(0, H * 0.5, W, H * 0.04);
    const sand = g.createLinearGradient(0, H * 0.54, 0, H); sand.addColorStop(0, '#d8b07a'); sand.addColorStop(1, '#a9824e'); g.fillStyle = sand; g.fillRect(0, H * 0.54, W, H * 0.46);
  }
  // A fighter: your character with arms that hold and swing the weapon (public/box/games/forge-war.js).
  function drawHero(g, h, x, y, sc, t, o = {}) {
    if (window.FORGE_WAR) { const pose = o.swing > 0 ? FORGE_WAR.attackPose(h.w, 0.6 + (1 - o.swing) * 0.35) : FORGE_WAR.READY; return FORGE_WAR.leader(g, { id: h.id, name: h.name, look: h.look, avatar: h.avatar }, x, y, 60 * sc, { w: h.w, t, pose, trail: o.swing > 0.6, facing: o.facing == null ? 1 : o.facing, walk: !!o.walk, mood: o.mood }); }
    let ok = false; try { ok = !!(BOX.drawChar && BOX.drawChar(g, x, y, { id: h.id, name: h.name, look: h.look }, { scale: sc, t })); } catch (e) { ok = false; }
    if (!ok) { g.font = `${Math.round(40 * sc)}px serif`; g.textAlign = 'center'; g.fillText(h.avatar || '🧑', x, y - 4 * sc); }
  }
  // The battles on the TV: up to six squads' fights at once, each on its own stage in a grid (one fills the
  // screen, two sit side by side, then 2×2 and 3×2).
  function drawSiege(g, W, H, s) {
    const S = s.siege; if (!S || !S.show || !window.FORGE_WAR) return;
    const now = performance.now() / 1000, t = elapsed(), play = (S.playMs || 32000) / 1000, lanes = S.show, n = lanes.length || 1;
    const top = Math.round(H * 0.075), cols = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = Math.max(4, Math.round(H * 0.008));
    const cw = (W - gap * (cols + 1)) / cols, ch = (H - top - gap * (rows + 1)) / rows;
    g.fillStyle = '#140c08'; g.fillRect(0, 0, W, H);
    const theme = S.monster && (S.monster.boss || S.monster.key === 'golems') ? 'ember' : 'meadow';
    lanes.forEach((L, i) => {
      const c = i % cols, r = Math.floor(i / cols), rowN = Math.min(cols, n - r * cols), x = gap + c * (cw + gap) + (cols - rowN) * (cw + gap) / 2, y = top + gap + r * (ch + gap);
      const title = `${BOX.filterText ? BOX.filterText(L.name) : L.name}'s squad · ${(s.stances[L.stance] || {}).icon || ''} ${L.squad.length}`;
      FORGE_WAR.lane(g, x, y, cw, ch, L, FORGE_WAR.clock(L, t, play), { now, theme, title, compact: n > 2 });
      g.strokeStyle = '#1a0e08'; g.lineWidth = 3; g.strokeRect(x, y, cw, ch);
    });
    g.fillStyle = 'rgba(20,12,8,0.92)'; g.fillRect(0, 0, W, top);
    g.font = `900 ${Math.round(top * 0.55)}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff3d6';
    g.fillText(`⚔️ Battle ${(S.tier || 0) + 1}: every squad vs the ${S.monster ? S.monster.icon + ' ' + S.monster.name : ''}${S.of > n ? ` · showing ${n} of ${S.of}` : ''}`, W / 2, top * 0.72);
  }
  function drawDuels(g, W, H, s) {
    const T = s.tour, R = T && T.results ? T.results.filter((r) => !r.bye) : []; if (!R.length) return;
    const now = performance.now() / 1000, t = elapsed(), play = ((T && T.playMs) || 16000) / 1000;
    const n = R.length, cols = n <= 1 ? 1 : n <= 4 ? 2 : 4, rows = Math.ceil(n / cols), cw = W / cols, ch = H / rows;
    g.fillStyle = '#1a120c'; g.fillRect(0, 0, W, H);
    R.forEach((r, i) => {
      const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
      g.save(); g.beginPath(); g.rect(cx + 3, cy + 3, cw - 6, ch - 6); g.clip(); g.translate(cx, cy);
      arenaBg(g, cw, ch, now + i);
      const fightT = Math.max(0, t - 1.6) * Math.max(1, r.length / (play - 4)), hpNow = [100, 100], swing = [0, 0]; let last = null;
      const walkIn = clamp(t / 1.6, 0, 1), walking = walkIn < 1;
      for (const h of r.hits) { if (h.t > fightT) break; hpNow[1 - h.by] = h.hp; last = h; }
      if (last && fightT - last.t < 0.25) swing[last.by] = 1 - (fightT - last.t) / 0.25;
      const over = fightT >= r.length, wi = r.winner === r.a ? 0 : 1;
      const sc = Math.min(3.2, ch / 170), y = ch * 0.9;
      const A = { id: r.a, name: r.na, w: r.wa }, B = r.npc ? { id: r.b, name: r.npc.name, look: r.npc.look, w: r.wb } : { id: r.b, name: r.nb, w: r.wb };
      [[A, 0, lerp(-cw * 0.1, cw * 0.4, walkIn) + swing[0] * cw * 0.06, 1], [B, 1, lerp(cw * 1.1, cw * 0.6, walkIn) - swing[1] * cw * 0.06, -1]].forEach(([P, j, x, f]) => {
        if (over && j !== wi) { g.save(); g.globalAlpha = 0.6; g.translate(x, y); g.rotate(f * -1.3); drawHero(g, P, 0, 0, sc, now, { facing: f }); g.restore(); }
        else drawHero(g, P, x, y, sc, now, { facing: f, swing: swing[j], walk: walking, mood: over ? 'grin' : 'serious' });
      });
      if (last && fightT - last.t < 0.6) { const a = 1 - (fightT - last.t) / 0.6, tx = last.by === 0 ? cw * 0.64 : cw * 0.36, ty = ch * 0.45 - (fightT - last.t) * 40; g.globalAlpha = a; g.fillStyle = last.crit ? '#ffe066' : '#fff'; g.strokeStyle = '#000'; g.lineWidth = 4; g.font = `bold ${Math.round(ch * (last.crit ? 0.09 : 0.07))}px sans-serif`; g.textAlign = 'center'; const txt = last.miss ? 'MISS' : (last.crit ? 'CRIT ' : '') + last.dmg; g.strokeText(txt, tx, ty); g.fillText(txt, tx, ty); g.globalAlpha = 1; }
      const bar = (x, w, hp, name, right) => { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x, ch * 0.04, w, ch * 0.12); g.fillStyle = '#3a0a0a'; g.fillRect(x + 4, ch * 0.105, w - 8, ch * 0.04); g.fillStyle = hp > 50 ? '#7dff8a' : hp > 25 ? '#ffd23f' : '#ff5a4a'; const hw = (w - 8) * hp / 100; g.fillRect(right ? x + w - 4 - hw : x + 4, ch * 0.105, hw, ch * 0.04); g.fillStyle = '#fff'; g.font = `bold ${Math.round(ch * 0.045)}px sans-serif`; g.textAlign = right ? 'right' : 'left'; g.fillText(name, right ? x + w - 8 : x + 8, ch * 0.09); };
      const si = (k) => (s.stances[k] || {}).icon || '';
      bar(cw * 0.03, cw * 0.44, hpNow[0], String(r.na).slice(0, 14) + ' ' + si(r.stances[0]), false); bar(cw * 0.53, cw * 0.44, hpNow[1], si(r.stances[1]) + ' ' + String(r.nb).slice(0, 14), true);
      if (over) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, ch * 0.3, cw, ch * 0.14); g.fillStyle = '#ffd23f'; g.font = `bold ${Math.round(ch * 0.08)}px sans-serif`; g.textAlign = 'center'; g.fillText(`🏆 ${String(wi ? r.nb : r.na).slice(0, 18)}`, cw / 2, ch * 0.4); }
      g.restore();
    });
  }
  function drawRoyale(g, W, H, s) {
    const R = s.tour && s.tour.royale; if (!R) return;
    const now = performance.now() / 1000, t = elapsed(), fallAt = new Map(R.falls.map((f) => [f.id, f.t]));
    arenaBg(g, W, H, now);
    const show = R.fighters.slice(0, 48), n = show.length, sc = Math.max(0.8, Math.min(1.6, H / 600));
    show.forEach((f, i) => {
      const ft = fallAt.get(f.id), down = ft != null && t >= ft;
      const a = i * 2.399, r = 0.1 + 0.32 * Math.sqrt((i + 0.5) / n), x = W * (0.5 + Math.cos(a + now * 0.1) * r * 0.9), y = H * (0.68 + Math.sin(a + now * 0.1) * r * 0.42);
      const face = x < W / 2 ? 1 : -1;
      if (down) { const k = Math.min(1, (t - ft) * 2); g.save(); g.globalAlpha = 1 - k * 0.6; g.translate(x, y); g.rotate(-1.3 * k * face); drawHero(g, f, 0, 0, sc, now, { facing: face }); g.restore(); return; }
      drawHero(g, f, x, y, sc, now, { facing: face, swing: Math.max(0, Math.sin(now * 5 + i)) });
    });
    const left = R.n - R.falls.filter((f) => t >= f.t).length;
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(W * 0.25, H * 0.03, W * 0.5, H * 0.07); g.fillStyle = '#ffd23f'; g.font = `bold ${Math.round(H * 0.04)}px sans-serif`; g.textAlign = 'center'; g.fillText(`💥 ${left} still standing · 16 go through`, W / 2, H * 0.08);
  }
  function drawGateMonster(cv, s) {
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(1.5, window.devicePixelRatio || 1); if (!W || !H) return;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); const now = performance.now() / 1000;
    g.fillStyle = '#1a100a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#3a2618'; g.beginPath(); g.moveTo(W * 0.1, H); g.lineTo(W * 0.1, H * 0.35); g.quadraticCurveTo(W * 0.5, -H * 0.05, W * 0.9, H * 0.35); g.lineTo(W * 0.9, H); g.fill();
    if (s.monster) FA().monster(g, s.monster.key, W * 0.5, H * 0.94, H * (s.monster.boss ? 0.62 : 0.5), now, { flip: true });
    const lift = Math.min(1, (performance.now() - (TV.callAt || 0)) / 15000) * 0.2;
    g.strokeStyle = '#2a2a2e'; g.lineWidth = 10;
    for (let x = W * 0.14; x < W * 0.88; x += W * 0.08) { g.beginPath(); g.moveTo(x, H * (0.28 - lift)); g.lineTo(x, H * (1 - lift)); g.stroke(); }
  }
  function tvLoop() {
    TV.raf = requestAnimationFrame(tvLoop);
    const s = TV.s, el = TV.el; if (!s || !el || !document.body.contains(el)) return;
    const cv = el.querySelector('canvas.fg-play');
    if (cv) {
      const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(1.5, window.devicePixelRatio || 1);
      if (W && H) {
        if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
        const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
        try { if (s.phase === 'arena') drawSiege(g, W, H, s); else if (s.phase === 'duel') drawDuels(g, W, H, s); else if (s.phase === 'royale') drawRoyale(g, W, H, s); } catch (e) { console.error(e); }
      }
    }
    const mc = el.querySelector('canvas.fg-mon-cv'); if (mc) { try { drawGateMonster(mc, s); } catch (e) { console.error(e); } }
  }

  // ======================= the phone =======================
  const PH = { tab: 'forge', ore: null, grip: 'leather', gem: '', v: null, ctx: null, el: null, busy: false, sig: '', toolFor: { smelt: 'bellows', pour: 'ladle', hammer: 'hammer', quench: 'tongs', grind: 'whetstone' } };
  const toast = (m) => PH.ctx && PH.ctx.toast && PH.ctx.toast(m);
  function weaponCard(v, w, extra = '') {
    if (!w) return '';
    return `<div class="fg-wcard">${wimg(w, 96)}<div><b>${nm(w.name)}</b>${stars(w.stars)}<div class="fg-wstats"><span>💪 ${w.power}</span><span>⚡ ${w.speed}</span><span>🛡️ ${w.guard}</span><span>✨ ${w.q}%</span></div>${extra}</div></div>`;
  }
  const phHeader = (v) => `<div class="fg-ph-top"><span class="fg-coins">🪙 ${v.me.coins}</span><span>⭐ ${v.me.points}</span><span>#${v.me.rank || '–'} of ${v.me.of}</span><span class="fg-ph-clock">${v.endsIn ? timer(v.endsIn) : ''}</span></div>`;
  function forgeBody(v) {
    const c = v.me.cur, W = c && v.weapons.find((w) => w.key === c.type);
    if (!c || !W) return '<div class="card-box"><h3>Waiting for the next order…</h3></div>';
    const steps = v.steps, i = c.step === 'done' ? steps.length : steps.indexOf(c.step);
    const track = `<div class="fg-track">${steps.map((k, j) => `<div class="${j < i ? 'ok' : j === i ? 'now' : ''}"><i>${v.stepInfo[k].icon}</i><small>${esc(v.stepInfo[k].name)}</small></div>`).join('')}</div>`;
    const head = `<div class="fg-orderph">${wimg({ type: W.key, mat: c.mat || 'iron', grip: 'leather' }, 72, c.step === 'done' || !c.mat ? {} : { hot: 0.7 })}<div><small>ORDER ${v.tier + 1} OF ${v.tiers}</small><h3>${esc(W.name)}</h3><span>${W.parts.length} mould${W.parts.length > 1 ? 's' : ''}${c.mat ? ' · ' + esc(ORE_NAME(v, c.mat)) : ''}</span></div></div>`;
    let body = '';
    if (c.step === 'smelt') {
      if (!PH.ore || !v.ores[PH.ore] || (!c.mat && v.ores[PH.ore].cost > v.me.coins)) PH.ore = c.mat || 'copper';
      const pick = c.mat || PH.ore;
      body = `<h4>Pick your ore</h4><div class="fg-ores">${Object.entries(v.ores).map(([k, o]) => `<button class="fg-ore-b ${pick === k ? 'on' : ''}" data-a="ore" data-k="${k}" ${(o.cost > v.me.coins && !c.mat) || (c.mat && c.mat !== k) ? 'disabled' : ''} style="--c:${esc(o.color)}"><i></i><b>${esc(o.name)}</b><small>×${o.mult} power</small><span>${o.cost ? '🪙 ' + o.cost : 'free'}</span></button>`).join('')}</div>
        <p class="fg-about">${esc(v.stepInfo.smelt.about)}</p><button class="btn big fg-startb" data-a="start">🔥 Start smelting</button>`;
    } else if (c.step === 'hilt') {
      const gems = Object.entries(v.me.gems).filter(([, n]) => n > 0); if (PH.gem && !(v.me.gems[PH.gem] > 0)) PH.gem = '';
      body = `<h4>🧵 Wrap the grip</h4><div class="fg-chips">${Object.entries(v.grips).map(([k, x]) => `<button class="fg-chip ${PH.grip === k ? 'on' : ''}" data-a="grip" data-k="${k}"><b>${esc(x.name)}</b><small>${esc(x.about)}</small></button>`).join('')}</div>
        <h4>💎 Set a gem</h4><div class="fg-chips"><button class="fg-chip ${!PH.gem ? 'on' : ''}" data-a="gem" data-k=""><b>No gem</b></button>${gems.map(([k, n]) => `<button class="fg-chip ${PH.gem === k ? 'on' : ''}" data-a="gem" data-k="${k}"><b>${v.gems[k].icon} ${esc(v.gems[k].name)} ×${n}</b><small>${esc(v.gems[k].about)}</small></button>`).join('')}</div>${gems.length ? '' : '<small class="fg-muted">Buy gems in the 🛒 shop.</small>'}
        <h4>✍️ Name it (optional)</h4><input id="fg-name" maxlength="24" placeholder="${esc(ORE_NAME(v, c.mat) + ' ' + W.name)}" autocomplete="off">
        <button class="btn big fg-startb" data-a="finish">⚒️ Finish the weapon</button>`;
    } else if (c.step === 'done') {
      body = `${weaponCard(v, c.weapon, '<p class="fg-ok">✅ Forged! Your hero takes it into the Arena next.</p>')}
        <div class="card-box fg-job"><h4>🐴 Odd jobs</h4><p>Shoe horses for the stable while the others finish: up to 10 🪙 a job.</p><button class="btn" data-a="job" ${v.me.jobs >= v.me.jobCap ? 'disabled' : ''}>Shoe a horse (${v.me.jobCap - v.me.jobs} left)</button></div>`;
    } else {
      const info = v.stepInfo[c.step], tool = PH.toolFor[c.step], lv = v.me.tools[tool] || 0;
      const part = c.step === 'pour' ? ` · mould ${c.pours + 1} of ${W.parts.length} (the ${esc(W.parts[c.pours] || '')})` : '';
      body = `<div class="fg-stepcard"><div class="fg-step-ic">${info.icon}</div><h4>${esc(info.name)}${part}</h4><p>${esc(info.about)}</p>
        ${tool ? `<small class="fg-muted">${v.tools[tool].icon} ${esc(v.tools[tool].name)}: level ${lv}${lv < 3 ? ' · upgrade it in the 🛒 shop' : ' (max)'}</small>` : ''}</div>
        <button class="btn big fg-startb" data-a="start">${info.icon} ${esc(info.name)}!</button>`;
    }
    const scores = Object.entries(c.scores || {}).map(([k, n]) => `<span>${v.stepInfo[k].icon} ${n}</span>`).join('');
    return `${head}${track}${scores ? `<div class="fg-scores">${scores}</div>` : ''}<div class="fg-work">${body}</div>`;
  }
  function shopBody(v) {
    const m = v.me;
    return `<h4>🧰 Tools (make a mini-game easier)</h4><div class="fg-shop">${Object.entries(v.tools).map(([k, t]) => { const lv = m.tools[k] || 0, cost = v.toolCost[lv]; return `<div class="fg-item"><span class="fg-ic">${t.icon}</span><div><b>${esc(t.name)} <em>Lv ${lv}/3</em></b><small>${esc(t.about)}</small></div><button class="btn small" data-a="buyTool" data-k="${k}" ${lv >= 3 || m.coins < cost ? 'disabled' : ''}>${lv >= 3 ? 'MAX' : '🪙 ' + cost}</button></div>`; }).join('')}</div>
      <h4>💎 Gems (set one in a hilt)</h4><div class="fg-shop">${Object.entries(v.gems).map(([k, gm]) => `<div class="fg-item"><span class="fg-ic">${gm.icon}</span><div><b>${esc(gm.name)} <em>×${m.gems[k] || 0}</em></b><small>${esc(gm.about)}</small></div><button class="btn small" data-a="buyGem" data-k="${k}" ${m.coins < gm.cost || (m.gems[k] || 0) >= 3 ? 'disabled' : ''}>🪙 ${gm.cost}</button></div>`).join('')}</div>
      <p class="fg-muted">Better ores cost coins too: you pick one when you smelt. Coins come from forging, the Arena, odd jobs and bets.</p>`;
  }
  const rackBody = (v) => (v.me.rack.length ? `<div class="fg-rack">${v.me.rack.slice().reverse().map((w) => weaponCard(v, w)).join('')}</div>` : '<p class="fg-muted">Your weapon rack is empty. Forge something!</p>');
  const stancePick = (v, note = '') => `<h4>Your stance</h4><div class="fg-stances">${Object.entries(v.stances).map(([k, x]) => `<button class="fg-stance ${v.me.stance === k ? 'on' : ''}" data-a="stance" data-k="${k}"><i>${x.icon}</i><b>${esc(x.name)}</b><small>${esc(x.about)}</small></button>`).join('')}</div>${note}`;
  function callBody(v) {
    const M = v.monster, w = v.me.rack.find((x) => x.tier === v.tier) || v.me.rack[v.me.rack.length - 1];
    return `<div class="fg-callph"><h3>${M ? M.icon + ' ' + esc(M.name) : 'The Arena'}</h3><p>Your hero fights with:</p>${weaponCard(v, w)}${stancePick(v)}
      ${v.smiths && v.smiths.length ? `<h4>🔮 Who deals the most damage? <small>(+15 🪙 if right)</small></h4><div class="fg-mvps">${v.smiths.map((x) => `<button class="fg-mvp-b ${v.me.mvp === x.id ? 'on' : ''}" data-a="mvp" data-id="${esc(x.id)}">${face(x, 26)}<b>${nm(x.name)}</b><span>💪 ${x.power}</span></button>`).join('')}</div>` : ''}</div>`;
  }
  function siegeBody(v) {
    const S = v.siege; if (!S) return '<div class="fg-watch"><h3>⚔️ Watch the TV!</h3></div>';
    const me = S.me, L = v.me.last && v.me.last.kind === 'siege' ? v.me.last : null;
    if (!S.reveal) return `<div class="fg-watch fg-mybattle"><h3>⚔️ Your squad vs the ${S.monster.icon} ${esc(S.monster.name)}</h3><div class="fg-battle-host" data-keep></div></div>`;
    return `<div class="fg-watch"><h2>${S.won ? '🏆 Victory!' : '💨 They held…'}</h2>${L ? `<div class="fg-big">💥 ${L.dmg} damage</div><p>#${L.rank} of ${L.of}${L.ko != null ? ' · knocked out 💫' : ' · still standing!'}</p><p class="fg-gain">+${L.coins} 🪙 · +${L.pts} ⭐${L.called ? ' · 🔮 You called the MVP!' : ''}</p>` : ''}${S.mvp ? `<p>MVP: <b>${nm(S.mvp.name)}</b></p>` : ''}</div>`;
  }
  function tourneyCallBody(v) {
    const r = v.me.rack.slice().sort((a, b) => b.power - a.power);
    return `<h3>🏟️ The Grand Tournament</h3><p>Pick the weapon you bring.</p><div class="fg-rack pick">${r.map((w) => `<button class="fg-pickw ${v.me.pick === w.id ? 'on' : ''}" data-a="pick" data-id="${esc(w.id)}">${weaponCard(v, w)}</button>`).join('')}</div>${stancePick(v)}`;
  }
  function duelCallBody(v) {
    const T = v.tour; if (!T || !T.round) return '<div class="fg-watch"><h3>⚔️ Get ready!</h3></div>';
    const mine = T.round.find((m) => (m.a && m.a.id === v.me.id) || (m.b && m.b.id === v.me.id));
    if (mine && mine.bye) return '<div class="fg-watch"><h3>🍀 A bye!</h3><p>No fight this round: you go straight through.</p></div>';
    if (mine) {
      const first = mine.a && mine.a.id === v.me.id, opp = first ? mine.b : mine.a, ow = first ? mine.wb : mine.wa;
      return `<div class="fg-duelph"><h3>⚔️ You vs ${nm(opp ? opp.name : '?')}</h3>${ow ? `<p>They bring:</p>${weaponCard(v, ow)}` : ''}${stancePick(v, '<p class="fg-muted">⚔️ beats 🛡️ · 🛡️ beats 🔄 · 🔄 beats ⚔️. Guess theirs!</p>')}</div>`;
    }
    if (!v.bets) return `<div class="fg-watch"><h3>⚔️ ${v.out ? 'You’re out: enjoy the show!' : 'Watch the TV!'}</h3></div>`;
    const fights = T.round.filter((m) => !m.bye && m.a && m.b);
    return `<div class="fg-bets"><h3>🪙 Place a bet</h3><p>Pick one fighter to win (+20 🪙 and ⭐).</p>${fights.map((m) => `<div class="fg-betrow">${[[m.a, m.wa], [m.b, m.wb]].map(([p, w]) => (p.npc ? `<span class="fg-npcb">${esc(p.icon)} ${esc(p.name)}</span>` : `<button class="fg-bet ${v.me.bet === p.id ? 'on' : ''}" data-a="bet" data-id="${esc(p.id)}">${face(p, 30)}<b>${nm(p.name)}</b>${w ? `<span>💪 ${w.power}</span>` : ''}</button>`)).join('<em>vs</em>')}</div>`).join('')}</div>`;
  }
  function duelBody(v) {
    const L = v.me.last;
    return `<div class="fg-watch"><h3>⚔️ Watch the TV!</h3>${v.out ? `<p>${v.out === 'royale' ? 'You fell in the royale.' : 'You’re out of the tournament.'}${v.bets ? ' Bet on the next round!' : ''}</p>` : ''}${L && L.kind === 'duel' && L.bet ? `<p>Last bet: ${nm(L.bet.on)} ${L.bet.won ? '✅ +20 🪙' : '❌'}</p>` : ''}</div>`;
  }
  function overBody(v) {
    const m = v.me, aw = (v.awards || []).filter((a) => a.id === m.id);
    return `<div class="fg-overph ${m.rank === 1 ? 'won' : ''}">${m.rank === 1 ? '<h2>🏆 Master of the Forge!</h2>' : `<h2>#${m.rank} of ${m.of}</h2>`}<div class="fg-big">⭐ ${m.points}</div>
      <p>Forged ${m.rack.length} weapon${m.rack.length === 1 ? '' : 's'} · ${m.stats.dmg} Arena damage · best quality ${m.stats.best}%${m.stats.perfect ? ` · ${m.stats.perfect} perfect steps` : ''}</p>
      ${aw.map((a) => `<div class="fg-award-ph">${a.icon} <b>${esc(a.title)}</b></div>`).join('')}<h4>Your rack</h4>${rackBody(v)}</div>`;
  }
  async function startStep() {
    const v = PH.v; if (PH.busy || !v) return; const c = v.me.cur; if (!c) return;
    PH.busy = true;
    const step = c.step, r = await PH.ctx.act({ op: 'begin', step, mat: step === 'smelt' ? c.mat || PH.ore || 'copper' : undefined });
    PH.busy = false;
    if (!r || !r.ok) { toast((r && r.error) || 'Try again.'); PH.ctx.haptic('error'); return; }
    PH.ctx.haptic('turn');
    openMini(step, step === 'smelt' ? c.mat || PH.ore : c.mat);
  }
  function openMini(step, mat) {
    const v = PH.v, c = v.me.cur, W = v.weapons.find((w) => w.key === c.type);
    window.FORGE_MINI.open(step, { zone: v.zone, tool: v.me.tools[PH.toolFor[step]] || 0, w: { type: c.type, mat: mat || c.mat || 'iron', grip: 'leather' }, tier: v.tier, part: (c.pours || 0) + 1, parts: W.parts.length, min: v.stepInfo[step].min, haptic: PH.ctx.haptic }, async (score) => {
      const r = await PH.ctx.act({ op: 'score', step, score });
      if (!r || !r.ok) { toast((r && r.error) || 'That didn’t count.'); return; }
      if (r.part && r.part < r.of) {
        toast(`Mould ${r.part} of ${r.of} filled!`);
        setTimeout(async () => { if (!PH.v || PH.v.phase !== 'forge') return; const b = await PH.ctx.act({ op: 'begin', step: 'pour' }); if (b && b.ok) { PH.v.me.cur.pours = r.part; openMini('pour', mat); } }, 500);
        return;
      }
      toast(`${PH.v.stepInfo[step].icon} ${score}${score >= 95 ? ' 🌟' : ''}`);
    });
  }
  async function doJob() {
    const r = await PH.ctx.act({ op: 'jobStart' }); if (!r || !r.ok) { toast((r && r.error) || 'Not now.'); return; }
    window.FORGE_MINI.open('job', { min: 3100, haptic: PH.ctx.haptic }, async (score) => { const x = await PH.ctx.act({ op: 'job', score }); if (x && x.ok) { toast(`🐴 +${x.coins} 🪙`); PH.ctx.haptic('success'); } else toast((x && x.error) || 'No pay this time.'); });
  }
  async function onClick(e) {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled || !PH.ctx) return;
    const a = b.dataset.a, k = b.dataset.k, id = b.dataset.id, ctx = PH.ctx;
    const send = async (m, ok) => { const r = await ctx.act(m); if (r && r.ok) { ctx.haptic('select'); if (ok) toast(ok); } else { ctx.haptic('error'); toast((r && r.error) || 'Not now.'); } return r; };
    if (a === 'tab') { PH.tab = k; ctx.haptic('tap'); render(); }
    else if (a === 'ore') { PH.ore = k; ctx.haptic('tap'); render(); }
    else if (a === 'grip') { PH.grip = k; ctx.haptic('tap'); render(); }
    else if (a === 'gem') { PH.gem = k; ctx.haptic('tap'); render(); }
    else if (a === 'start') startStep();
    else if (a === 'finish') {
      const name = (PH.el.querySelector('#fg-name') || {}).value || '', sel = (window.FORGE_SHOP && FORGE_SHOP.sel()) || {};
      const r = await send({ op: 'assemble', grip: sel.grip || 'leather', gem: sel.gem || null, paint: sel.paint || 'natural', name });
      if (r && r.ok) { ctx.haptic('win'); toast('⚒️ Finished! Onto the rack it goes.'); }
    }
    else if (a === 'sheet') { PH.tab = PH.tab === k ? 'forge' : k; ctx.haptic('tap'); render(); }
    else if (a === 'teach') { if (window.FORGE_SHOP) FORGE_SHOP.teach(); PH.tab = 'forge'; render(); }
    else if (a === 'job') doJob();
    else if (a === 'buyTool') send({ op: 'buy', kind: 'tool', key: k }, '🧰 Upgraded!');
    else if (a === 'buyGem') send({ op: 'buy', kind: 'gem', key: k }, '💎 Into your pouch!');
    else if (a === 'stance') send({ op: 'stance', v: k });
    else if (a === 'mvp') send({ op: 'mvp', id }, '🔮 Called it!');
    else if (a === 'bet') send({ op: 'bet', id }, '🪙 Bet placed!');
    else if (a === 'pick') send({ op: 'pick', id }, '⚔️ Weapon chosen!');
  }
  // The forge on the phone is the workshop scene (public/box/games/forge-shop.js) with a thin HUD on
  // top: the order and the clock, a quality meter while a step runs, and Shop / Rack / How on the floor.
  function renderWorkshop(v, el) {
    const c = v.me.cur, W = c && v.weapons.find((w) => w.key === c.type), steps = (c && c.steps) || [], i = c && c.step === 'done' ? steps.length : steps.indexOf(c && c.step);
    const sheet = PH.tab === 'shop' ? shopBody(v) : PH.tab === 'rack' ? rackBody(v) : '';
    const assembling = c && c.step === 'assemble';
    BOX.morph(el, `<div class="fg-ws">
      <div class="fg-ws-host" data-keep></div>
      <div class="fg-hud-top"><div class="fg-hud-order"><small>ORDER ${v.tier + 1}/${v.tiers} · FOR ${v.orderFor ? esc(v.orderFor.name.toUpperCase()) : 'YOU'}</small><b>${W ? esc(W.name) : ''}</b></div>
        <div class="fg-hud-steps">${steps.map((k, j) => `<i class="${j < i ? 'ok' : j === i ? 'now' : ''}" title="${esc(v.stepInfo[k].name)}">${v.stepInfo[k].icon}</i>`).join('')}</div>
        <div class="fg-hud-r"><span class="fg-coins">🪙 ${v.me.coins}</span><span class="fg-ph-clock">${v.endsIn ? timer(v.endsIn) : ''}</span></div></div>
      <div class="fg-hud-meter"><i></i></div>
      ${assembling ? `<div class="fg-hud-name"><input id="fg-name" maxlength="24" placeholder="Name it (optional)" autocomplete="off"><button class="btn fg-finish" data-a="finish">⚒️ FINISH</button></div>` : ''}
      <div class="fg-hud-bot ${v.shopOpen ? '' : 'solo'}">${v.shopOpen ? `<button data-a="sheet" data-k="shop" class="${PH.tab === 'shop' ? 'on' : ''} fg-shopbtn">🛒 Shop</button>` : ''}<button data-a="teach">❓ Show me again</button></div>
      ${sheet ? `<div class="fg-sheet"><div class="fg-sheet-in">${sheet}<button class="btn ghost" data-a="sheet" data-k="${PH.tab}">Back to the forge</button></div></div>` : ''}
    </div>`);
    FORGE_SHOP.mount(el.querySelector('.fg-ws-host'), { act: (m) => PH.ctx.act(m), haptic: (k) => PH.ctx.haptic(k), toast, job: () => doJob() });
    FORGE_SHOP.update(v);
  }
  // Your own squad's battle on the phone (the same timeline the TV plays).
  function phoneBattle(v) {
    const host = PH.el && PH.el.querySelector('.fg-battle-host'); if (!host || !window.FORGE_WAR || !v.siege || !v.siege.lane) return;
    let cv = host.querySelector('canvas'); if (!cv) { cv = document.createElement('canvas'); host.appendChild(cv); PH.battleT0 = performance.now() - Math.max(0, (v.siege.playMs || 32000) - (v.endsIn || 0)); }
    const made = v.me.rack.filter((w) => w.tier === v.tier).pop();
    PH.battle = { cv, lane: v.siege.lane, play: (v.siege.playMs || 32000) / 1000, show: made ? { w: made, who: v.orderFor ? `Made for ${v.orderFor.name}` : 'Your new weapon' } : null };
    if (PH.battleRaf) return;
    const loop = () => {
      const B = PH.battle; if (!B || !document.body.contains(B.cv)) { PH.battleRaf = 0; return; }
      PH.battleRaf = requestAnimationFrame(loop);
      const W = B.cv.clientWidth, H = B.cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return;
      if (B.cv.width !== Math.round(W * d)) { B.cv.width = Math.round(W * d); B.cv.height = Math.round(H * d); }
      const g = B.cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
      const t = (performance.now() - PH.battleT0) / 1000, M = PH.v && PH.v.siege && PH.v.siege.monster;
      FORGE_WAR.lane(g, 0, 0, W, H, B.lane, FORGE_WAR.clock(B.lane, t, B.play), { now: performance.now() / 1000, showcase: B.show, theme: M && (M.boss || M.key === 'golems') ? 'ember' : 'meadow' });
    };
    PH.battleRaf = requestAnimationFrame(loop);
  }
  function render() {
    const v = PH.v, el = PH.el; if (!v || !el || !v.me) return;
    if (window.FORGE_MINI && FORGE_MINI.running && v.phase !== 'forge') FORGE_MINI.close();
    let body = '', tabs = '';
    if (v.phase === 'forge' && window.FORGE_SHOP) { renderWorkshop(v, el); return; }
    if (window.FORGE_SHOP && FORGE_SHOP.mounted) FORGE_SHOP.unmount();
    if (v.phase === 'forge') {
      tabs = `<div class="fg-tabs">${[['forge', '⚒️ Forge'], ['shop', '🛒 Shop'], ['rack', `🗡️ Rack (${v.me.rack.length})`]].map(([k, l]) => `<button class="${PH.tab === k ? 'on' : ''}" data-a="tab" data-k="${k}">${l}</button>`).join('')}</div>`;
      body = PH.tab === 'shop' ? shopBody(v) : PH.tab === 'rack' ? rackBody(v) : forgeBody(v);
    } else if (v.phase === 'call') body = callBody(v);
    else if (v.phase === 'arena' || v.phase === 'results') body = siegeBody(v);
    else if (v.phase === 'tourneyCall') body = tourneyCallBody(v);
    else if (v.phase === 'royale') body = `<div class="fg-watch"><h3>💥 Battle royale!</h3><p>${v.out ? 'You fell, but you can still bet in the bracket.' : 'Watch the TV: 16 smiths make the bracket.'}</p></div>`;
    else if (v.phase === 'duelCall') body = duelCallBody(v);
    else if (v.phase === 'duel') body = duelBody(v);
    else if (v.phase === 'over') body = overBody(v);
    BOX.morph(el, `<div class="fg-ph">${phHeader(v)}${tabs}<div class="fg-ph-body">${body}</div></div>`);
    if (v.phase === 'arena') phoneBattle(v); else PH.battle = null;
  }

  BOX.games.forge = {
    name: 'JustForge', icon: '⚒️',
    // a big game with its own address (/forge) and title screen; /box/tv?game=forge still works (small-game frame)
    standalone: true, smallToo: true, path: 'forge', title: titleScreen,
    about: 'Run a smithy on Forge Row: smelt, pour, hammer, quench and grind ever-mightier weapons on your phone, then send your hero into the Arena with them.',
    how: [
      'Everyone runs a forge on Forge Row (the TV). Each round brings a new order, harder every time: Dagger, Short Sword, Hand Axe… up to the Greatsword.',
      'Forge it on your phone in five mini-games: 🔥 Smelt (hold to pump the bellows, keep the heat in the band), 🫗 Pour (fill each mould to the line), 🔨 Hammer (strike as the ring closes), 🌊 Quench (plunge at the right glow) and ⚙️ Grind (trace the edge).',
      'Then 🧵 the hilt: a grip (power, speed or guard), a gem if you have one, and a name. Your scores make its quality ★; the ore makes its strength.',
      'Coins buy better ores (Bronze, Iron, Steel, Starsteel, Emberglass), tools that make a mini-game easier, and gems. Done early? Shoe horses for extra coins.',
      'After each weapon your hero carries it into the Arena with everyone else against a monster wave. Pick a stance (⚔️ Aggressive, 🛡️ Defensive or 🔄 Counter) and call who deals the most damage.',
      'The finale is the Grand Tournament: bring your best weapon into a bracket of duels (a battle royale first in big rooms). ⚔️ beats 🛡️, 🛡️ beats 🔄, 🔄 beats ⚔️. Not fighting? Bet on who wins.',
      'Points come from the weapons you forge, the damage you deal and how far you get in the tournament. Most points: Master of the Forge!',
    ],
    fx: { order: 'chime', forged: 'pop', call: 'drum', siege: 'roar', won: 'win', lost: 'fall', tourney: 'reveal', royale: 'roar', duelCall: 'drum', duel: 'whoosh', win: 'win' },
    music: (s) => ({ forge: 'play', call: 'tense', arena: 'action', results: 'reveal', tourneyCall: 'tense', royale: 'action', duelCall: 'tense', duel: 'action', over: 'finale' }[s && s.phase] || 'lobby'),
    // ---------------- lobby ----------------
    lobbyTv(el, L) {
      if (!el.querySelector('.fg-lobby')) {
        el.innerHTML = `<div class="fg-lobby"><canvas class="fg-lb-cv"></canvas><div class="fg-lb-main"><h1 class="fg-logo"><span class="a">Just</span><span class="b">Forge</span></h1><p class="fg-tag">Fire up your forges. The Arena is waiting.</p>
          <div class="fg-lb-row"><div class="fg-join"><img id="qr" alt="QR code to join"><div class="fg-code-l">Room code</div><div class="fg-code" id="code"></div><div class="fg-url">or go to <b id="url"></b></div><small>Your phone is your forge</small></div>
          <div class="fg-lb-set"><h3>📜 Guild rules</h3><div class="fg-settings" id="settings"></div></div></div>
          <div class="fg-roster" id="roster"></div><div class="fg-err" id="lobby-err"></div>
          <button class="btn big fg-start" id="start">⚒️ Light the forges</button>
          <div class="fg-links"><button class="link" id="add-bots">+ 5 test bots</button> <button class="link" id="pick">🎮 Another game</button></div></div></div>`;
        el.querySelector('#start').onclick = async () => { const r = await L.start(); el.querySelector('#lobby-err').textContent = r && r.ok ? '' : (r && r.error) || ''; };
        el.querySelector('#add-bots').onclick = () => L.bots(5);
        el.querySelector('#pick').onclick = () => L.pick();
        const cv = el.querySelector('.fg-lb-cv'), S = {}, t0 = performance.now();
        const step = () => { if (!document.body.contains(cv)) return; const W = cv.clientWidth, H = cv.clientHeight; if (W && cv.width !== W) { cv.width = W; cv.height = H; } if (W) drawTitle(cv.getContext('2d'), W, H, (performance.now() - t0) / 1000, S); requestAnimationFrame(step); };
        step();
      }
      el.querySelector('#code').textContent = L.code; const u = el.querySelector('#url'); if (u) u.textContent = String(L.joinUrl || '').replace(/^https?:\/\//, '');
      const q = el.querySelector('#qr'); if (q.dataset.u !== L.qr) { q.src = L.qr; q.dataset.u = L.qr; }
      const set = el.querySelector('#settings'), sig = JSON.stringify(L.settings);
      if (set.dataset.sig !== sig && !set.contains(document.activeElement)) {
        set.dataset.sig = sig;
        set.innerHTML = L.fields.map((f) => `<label>${esc(f.label)}<select data-set="${esc(f.key)}">${f.options.map((o) => `<option value="${esc(String(o.value))}" ${String(L.settings[f.key]) === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`).join('');
        for (const s of set.querySelectorAll('[data-set]')) s.onchange = () => L.set(s.dataset.set, s.value);
      }
      BOX.morph(el.querySelector('#roster'), L.players.map((p) => `<span class="chip">${face(p, 30)} ${nm(p.name)}</span>`).join('') || '<span class="muted">Scan the code to join! Solo works too: three champions await.</span>');
    },
    // ---------------- TV ----------------
    tv(el, s) {
      if (!s) return;
      TV.s = s; TV.el = el;
      if (!el.querySelector('.fg-tv')) { el.innerHTML = '<div class="fg-tv"><header class="fg-top"></header><main class="fg-main"></main></div>'; TV.mode = ''; }
      if (!TV.raf) tvLoop();
      BOX.morph(el.querySelector('.fg-top'), topBar(s));
      const main = el.querySelector('.fg-main');
      if (s.phase === 'arena') startPlayback('siege' + s.tier, (s.siege && s.siege.playMs) || 32000, s.endsIn);
      if (s.phase === 'duel') startPlayback('duel' + (s.tour && s.tour.roundNo) + ':' + (s.tour && s.tour.ladder), (s.tour && s.tour.playMs) || 16000, s.endsIn);
      if (s.phase === 'royale') startPlayback('royale', (s.tour && s.tour.royale && s.tour.royale.playMs) || 22000, s.endsIn);
      if (s.phase === 'call' && TV.mode !== 'call') TV.callAt = performance.now();
      if (s.phase === 'arena' || s.phase === 'duel' || s.phase === 'royale') {
        if (TV.mode !== s.phase) main.innerHTML = '<div class="fg-stage"><canvas class="fg-play"></canvas></div>';
        TV.mode = s.phase; return;
      }
      if (TV.mode !== s.phase) main.innerHTML = '';
      TV.mode = s.phase;
      const html = s.phase === 'forge' ? tvForge(s) : s.phase === 'call' ? tvCall(s) : s.phase === 'results' ? tvResults(s) : s.phase === 'tourneyCall' ? tvTourneyCall(s) : s.phase === 'duelCall' ? tvDuelCall(s) : s.phase === 'over' ? tvOver(s) : '';
      BOX.morph(main, html);
    },
    onFx(f) { if (f.kind === 'forged' && f.stars >= 5) BOX.sfx('chime'); },
    // ---------------- phone ----------------
    phone(el, v, ctx) {
      if (!v || !v.me) return;
      PH.el = el; PH.v = v; PH.ctx = ctx;
      if (!el.dataset.fgBound) { el.dataset.fgBound = '1'; el.addEventListener('click', onClick); }
      const sig = v.phase + ':' + v.tier;
      if (PH.sig !== sig) {
        const was = PH.sig; PH.sig = sig;
        if (was && v.phase === 'forge') { PH.tab = 'forge'; PH.grip = 'leather'; PH.gem = ''; ctx.haptic('turn'); }
        if (v.phase === 'call' || v.phase === 'duelCall' || v.phase === 'tourneyCall') ctx.haptic('warn');
        if (v.phase === 'results' && v.siege) ctx.haptic(v.siege.won ? 'success' : 'error');
        if (v.phase === 'over') ctx.haptic('win');
      }
      if (v.phase === 'duelCall') { const k = 'd' + (v.tour && v.tour.roundNo) + (v.tour && v.tour.ladder); if (PH.dk !== k) { PH.dk = k; if (PH.sig === sig) ctx.haptic('warn'); } }
      render();
    },
  };
})();
