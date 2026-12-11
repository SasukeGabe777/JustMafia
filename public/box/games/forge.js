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
    if (A.props) A.props.furnace(g, W * 0.16, H * 0.92, H * 0.5, H * 0.5, t, 0.8, [255, 150, 40]); else A.furnace(g, W * 0.16, H * 0.92, H * 0.85, t, 0.75);
    const ax = W * 0.42, ay = H * 0.92, as = Math.min(W * 0.32, H * 0.55);
    A.anvil(g, ax, ay, as);
    const cyc = (t % 1.1) / 1.1, hx = ax + as * 0.05, hy = ay - as * 0.42;
    A.weapon(g, { type: 'longsword', mat: 'steel', grip: 'leather' }, ax - as * 0.45, hy - 4, as * 0.95, 0, { hot: 0.85 });
    if (cyc < 0.06 && t - S.lastHit > 0.5) { S.lastHit = t; S.sp.spawn(hx, hy - 6, 26, 1.3); }
    // the hammer, held by its handle end to the right: it lifts slowly (the head rises up and back), then
    // falls fast so the head's face lands flat on top of the glowing blade
    const lift = cyc < 0.12 ? 1 - cyc / 0.12 : Math.sin(Math.min(1, (cyc - 0.12) / 0.88) * Math.PI / 2), ang = 1.25 * lift;
    const hl = as * 0.42, hw = as * 0.07, hh = as * 0.16, bladeTop = hy - 4 - as * 0.058;
    g.save(); g.translate(hx + hl, bladeTop - hh / 2); g.rotate(ang);
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#1a0e08';
    g.beginPath(); g.rect(-hl, -hw / 3, hl + as * 0.04, hw * 0.66); g.fillStyle = '#7a5230'; g.fill(); g.stroke(); // the handle
    g.beginPath(); g.rect(-hl - hw, -hh / 2, hw * 2, hh); const mg = g.createLinearGradient(-hl - hw, 0, -hl + hw, 0); mg.addColorStop(0, '#9aa3ad'); mg.addColorStop(1, '#4a4e56'); g.fillStyle = mg; g.fill(); g.stroke(); // the head (its face points down)
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-hl - hw + 3, -hh / 2 + 3, hw * 0.5, hh - 6);
    g.restore();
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
  // The customer's extra wish, and the wave's weakness (both on the TV and the phone).
  const reqLine = (R) => (R ? `<p class="fg-req">📜 Request: ${R.icon} ${esc(R.text)} · <b>+🪙 ${R.bounty || R.bonus}</b></p>` : '');
  const WNAME = { dagger: 'daggers', shortsword: 'short swords', axe: 'axes', shortbow: 'shortbows', spear: 'spears', mace: 'maces', longsword: 'longswords', longbow: 'longbows', warhammer: 'warhammers', greatsword: 'greatswords' };
  function traitLine(s, big) {
    const M = s.monster, T = M && s.traits && s.traits[M.trait]; if (!T) return '';
    const vs = Object.entries(T.vs), good = vs.filter(([, k]) => k >= 1.2).map(([w]) => WNAME[w] || w), badW = vs.filter(([, k]) => k <= 0.8).map(([w]) => WNAME[w] || w);
    return `<p class="fg-trait${big ? ' big' : ''}">${T.icon} <b>${esc(T.name)}</b>: ${esc(T.about)}${big ? `<br><span class="good">💪 ${esc(good.join(', '))}</span>${badW.length ? ` <span class="bad">🚫 ${esc(badW.join(', '))}</span>` : ''}` : ''}</p>`;
  }
  function tvForge(s) {
    const W = s.weapon, list = s.stations || [], size = list.length > 60 ? 'mini' : list.length > 20 ? 'small' : '';
    const done = list.filter((x) => x.done).length;
    const C = s.career;
    const order = W ? `<div class="fg-order"><div class="fg-order-pic">${wimg(C ? legendW(C.here) : { type: W.key, mat: 'steel', grip: 'leather' }, 150)}</div><div><small>${C ? `STOP ${C.here.i + 1} · ${esc(C.here.place.toUpperCase())} · ${esc(C.here.who.toUpperCase())} NEEDS` : `ORDER ${s.tier + 1} OF ${s.tiers} · ${s.orderFor ? esc(s.orderFor.title.toUpperCase()) + ' NEEDS A' : 'YOUR OWN'}`}</small><h2>${C ? '✨ ' : ''}${esc(W.name)}</h2>
      <p>${W.parts.length} mould${W.parts.length > 1 ? 's' : ''} · then the ${s.monster ? esc(s.monster.name) + ' ' + s.monster.icon : 'Arena'}${s.bounty ? ` · bounty 🪙 ${s.bounty}` : ''}</p>${reqLine(s.request)}${traitLine(s)}<p class="fg-done-n">✅ ${done} of ${list.length} smiths done</p></div></div>` : '';
    return `<div class="fg-forge"><div class="fg-forge-l">${order}<div class="fg-row-title">🔥 Forge Row</div><div class="fg-stations ${size}">${list.map((st) => station(s, st, size)).join('')}</div></div>
      <aside class="fg-side"><h3>🏅 Top smiths</h3>${leaders(s)}<h3>📣 The Row</h3>${ticker(s)}</aside></div>`;
  }
  function tvCall(s) {
    const M = s.monster, c = s.stanceCount || {}, total = Object.values(c).reduce((a, b) => a + b, 0) || 1;
    return `<div class="fg-call"><div class="fg-gate"><canvas class="fg-mon-cv" data-keep></canvas></div><div class="fg-call-info"><small>THE ARENA · WAVE ${s.tier + 1} OF ${s.tiers}</small><h2>${M ? M.icon + ' ' + esc(M.name) : ''}</h2>
      ${M && M.boss ? `<p class="fg-boss">☠️ BOSS: at half health it ${M.phase === 'summon' ? 'calls for help' : 'flies into a rage'}!</p>` : ''}${traitLine(s, true)}
      <p>Pick the weapon you lead with on your phone (play to the monster’s weakness), a stance, and call who will deal the most damage!</p>
      <div class="fg-stance-bars">${Object.entries(s.stances).map(([k, x]) => `<div><span>${x.icon} ${esc(x.name)}</span><i style="width:${Math.round(100 * (c[k] || 0) / total)}%"></i><b>${c[k] || 0}</b></div>`).join('')}</div></div></div>`;
  }
  function tvResults(s) {
    const S = s.siege; if (!S) return '';
    const top = S.heroes.slice().sort((a, b) => b.dmg - a.dmg), mvp = top[0], max = (mvp && mvp.dmg) || 1;
    const C = s.career;
    return `<div class="fg-res ${S.won ? 'won' : 'lost'}"><h2>${S.endless ? (S.won ? `🛡️ Wave ${S.wave} held! Wave ${S.wave + 1} is coming…` : `💀 The crew fell on wave ${S.wave}: ${S.reached} wave${S.reached === 1 ? '' : 's'} survived${S.record ? ' · ✨ A NEW RECORD!' : ''}`) : C ? (S.won ? `🏆 The road past ${esc(C.here.place)} is clear! ✨ ${esc(C.here.name)} is legend` : `💨 The ${esc(S.monster.name)} held ${esc(C.here.place)}… once more!`) : S.won ? `🏆 The ${esc(S.monster.name)} are beaten!` : `💨 The ${esc(S.monster.name)} held the Arena…`}</h2>
      <div class="fg-res-row">${mvp ? `<div class="fg-mvp"><small>MVP</small>${BOX.body ? BOX.body({ id: mvp.id, name: mvp.name }, 220, { mood: 'grin' }) : ''}<b>${nm(mvp.name)}</b>${wimg(mvp.w, 90)}<span>${nm(mvp.w.name)} · ${mvp.dmg} damage</span></div>` : ''}
      <ol class="fg-dmg">${top.slice(0, 10).map((h) => `<li>${face(h, 34)}<b>${nm(h.name)}</b><i style="width:${Math.round(100 * h.dmg / max)}%"></i><span>${h.dmg}${h.ko != null ? ' 💫' : ''}</span></li>`).join('')}</ol>
      <aside class="fg-side"><h3>🏅 Standings</h3>${leaders(s, 8)}</aside></div></div>`;
  }
  function tvEndlessIntro(s) {
    const E = s.endless || {};
    return `<div class="fg-endless"><div class="fg-endless-in"><small>THE FINALE</small><h2>♾️ The Endless Siege</h2>
      <p>Everyone together, each with their strongest weapon. Wave after wave, every one tougher than the last, until the crew falls.</p>
      <p class="fg-endless-rec">${E.best ? `🏆 Record to beat: <b>${E.best} waves</b>` : 'No record yet: set one!'}</p>
      <div class="fg-best">${(s.standings || []).slice(0, 10).map((r) => `<div class="fg-bcard">${face(r, 48)}<b>${nm(r.name)}</b>${r.best ? wimg(r.best, 64) : ''}</div>`).join('')}</div>
      <p class="fg-fine">📱 Cheer from your phones during the fights!</p></div></div>`;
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
  // Career: where the crew got to, and its hall of legends.
  const townLine = (C) => (C.town ? `<p class="fg-townline">🏘️ Town funds 🪙 ${C.town.funds}${Object.entries(C.town.defs).map(([k, d]) => ` · ${d.icon} ${'★'.repeat(C.town.b[k])}${'☆'.repeat(3 - C.town.b[k])}`).join('')}${C.endless ? ` · ♾️ record ${C.endless}` : ''}</p>` : '');
  function careerPanel(C) {
    if (!C) return '';
    return `<div class="fg-career"><h3>${C.region ? C.region.icon + ' ' + esc(C.region.name) : '🛤️ The Road of Legends'}${C.age > 1 ? ` · Age ${C.age}` : ''} · next: stop ${C.stop + 1}${C.saved ? ' · 💾 saved' : ''}</h3>${townLine(C)}
      <div class="fg-roadmap">${C.road.map((r) => `<div class="fg-rstop ${r.done ? 'done' : ''} ${r.here ? 'here' : ''}"><div class="fg-rpic">${wimg(legendW(r), 64)}</div><b>${esc(r.name)}</b><small>${esc(r.place)}</small></div>`).join('<i class="fg-rpath"></i>')}</div>
      ${C.legends.length ? `<p class="fg-hall">🏛️ Legends forged: ${C.legends.map((l) => `<span>${esc(l.name)}${l.lap ? ` ★${l.lap + 1}` : ''}${l.by ? ` <em>by ${nm(l.by)}</em>` : ''}</span>`).join(' · ')}</p>` : ''}</div>`;
  }
  function tvOver(s) {
    const st = s.standings || [], pod = [st[1], st[0], st[2]];
    if (s.career) return `<div class="fg-over"><h2>🛤️ ${s.career.wins ? `${s.career.wins} stop${s.career.wins > 1 ? 's' : ''} cleared tonight!` : 'The road was hard tonight…'}</h2>${careerPanel(s.career)}
      <div class="fg-awards">${(s.awards || []).map((a) => `<div class="fg-award">${a.id ? face(a, 44) : '<span class="fg-npc">🛤️</span>'}<div><b>${a.icon} ${esc(a.title)}</b><span>${nm(a.name)}</span><small>${nm(a.why || '')}</small></div></div>`).join('')}</div>
      <ol class="fg-final">${st.slice(0, 10).map((r, i) => `<li><em>${i + 1}</em>${face(r, 28)}<b>${nm(r.name)}</b><span>${r.points}</span></li>`).join('')}</ol></div>`;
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
  // Which land a battle is fought in: the Career stop's, a land for each Endless wave, or the Arena's.
  const ENDLESS_LANDS = ['meadow', 'forest', 'frost', 'desert', 'crystal', 'mushroom', 'cloud', 'ember'];
  function landOf(s, S) {
    if (S && S.endless) return ENDLESS_LANDS[(S.wave - 1) % ENDLESS_LANDS.length];
    if (s.career && s.career.here) return s.career.here.biome || 'meadow';
    return S && S.monster && (S.monster.boss || S.monster.key === 'golems') ? 'ember' : 'meadow';
  }
  const clean = (x) => String(x || '').replace(/[<>]/g, '');
  // Cheers from the phones float up the TV during a battle.
  function drawCheers(g, W, H, s) {
    const list = s.cheers || [], now = performance.now();
    TV.cheerSeen = TV.cheerSeen || new Map();
    for (const ch of list) if (!TV.cheerSeen.has(ch.k)) TV.cheerSeen.set(ch.k, { ...ch, t0: now, x: 0.06 + Math.random() * 0.88 });
    for (const [k, ch] of TV.cheerSeen) {
      const a = (now - ch.t0) / 2600; if (a > 1) { TV.cheerSeen.delete(k); continue; }
      const x = W * ch.x + Math.sin(a * 9 + ch.x * 20) * 14, y = H * (0.98 - a * 0.55);
      g.globalAlpha = a < 0.8 ? 1 : (1 - a) / 0.2; g.font = `${Math.round(H * 0.06)}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch.e, x, y);
      g.font = `800 ${Math.round(H * 0.018)}px 'Fredoka', sans-serif`; g.fillStyle = '#fff'; g.strokeStyle = '#1a0e08'; g.lineWidth = 3; const nmx = clean(ch.name).slice(0, 10); g.strokeText(nmx, x, y + H * 0.04); g.fillText(nmx, x, y + H * 0.04); g.globalAlpha = 1;
    }
  }
  function drawSiege(g, W, H, s) {
    const S = s.siege; if (!S || !S.show || !window.FORGE_WAR) return;
    const now = performance.now() / 1000, t = elapsed(), play = (S.playMs || 32000) / 1000, lanes = S.show, n = lanes.length || 1;
    const top = Math.round(H * 0.075), cols = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = Math.max(4, Math.round(H * 0.008));
    const cw = (W - gap * (cols + 1)) / cols, ch = (H - top - gap * (rows + 1)) / rows;
    g.fillStyle = '#140c08'; g.fillRect(0, 0, W, H);
    const theme = landOf(s, S);
    lanes.forEach((L, i) => {
      const c = i % cols, r = Math.floor(i / cols), rowN = Math.min(cols, n - r * cols), x = gap + c * (cw + gap) + (cols - rowN) * (cw + gap) / 2, y = top + gap + r * (ch + gap);
      const title = S.crew ? `${L.name} · ${L.squad.length} smith${L.squad.length > 1 ? 's' : ''}` : `${BOX.filterText ? BOX.filterText(L.name) : L.name}'s squad · ${(s.stances[L.stance] || {}).icon || ''} ${L.squad.length}`;
      FORGE_WAR.lane(g, x, y, cw, ch, L, FORGE_WAR.clock(L, t, play), { now, theme, title, compact: n > 2 });
      g.strokeStyle = '#1a0e08'; g.lineWidth = 3; g.strokeRect(x, y, cw, ch);
    });
    drawCheers(g, W, H, s);
    g.fillStyle = 'rgba(20,12,8,0.92)'; g.fillRect(0, 0, W, top);
    g.font = `900 ${Math.round(top * 0.55)}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff3d6';
    g.fillText(S.endless ? `♾️ ENDLESS SIEGE · WAVE ${S.wave}: the ${S.monster ? S.monster.icon + ' ' + S.monster.name : ''}${S.best ? ` · record ${S.best}` : ''}` : S.crew && s.career ? `🛤️ ${s.career.here.place}: the crew vs the ${S.monster ? S.monster.icon + ' ' + S.monster.name : ''}` : `⚔️ Battle ${(S.tier || 0) + 1}: every squad vs the ${S.monster ? S.monster.icon + ' ' + S.monster.name : ''}${S.of > n ? ` · showing ${n} of ${S.of}` : ''}`, W / 2, top * 0.72);
  }
  // ---- Co-op Career: the Road of Legends ----
  // The crew walks the road to the next stop; whoever lives there waits by the signpost and asks for the
  // legend (shown glowing beside them). Stops behind carry a flag; the ones ahead wait in the haze.
  const legendW = (r) => ({ type: r.type, mat: r.mat, grip: 'silk', legend: r.key || r.legend || 'x', twin: r.twin || null, glow: r.glow, name: r.name });
  function roadSky(g, W, H, i, t) {
    const dusk = Math.min(1, (i % 10) / 9), sky = g.createLinearGradient(0, 0, 0, H * 0.7);
    sky.addColorStop(0, dusk < 0.5 ? '#7ec8f0' : dusk < 0.85 ? '#f0a070' : '#3a2a5a'); sky.addColorStop(1, dusk < 0.5 ? '#d8f0ff' : dusk < 0.85 ? '#ffe0a8' : '#c86a5a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const sun = dusk < 0.85 ? '#fff6c8' : '#f0f0ff'; g.fillStyle = sun; g.beginPath(); g.arc(W * 0.82, H * (0.14 + dusk * 0.22), H * 0.06, 0, 7); g.fill();
  }
  function hills(g, W, H, off, y, amp, col, seed) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 20) { const u = (x + off) / W; g.lineTo(x, y - amp * (0.5 + 0.3 * Math.sin(u * 5.3 + seed) + 0.2 * Math.sin(u * 13.1 + seed * 2))); }
    g.lineTo(W, H); g.closePath(); g.fill();
  }
  function drawRoad(g, W, H, s) {
    const C = s.career; if (!C) return;
    const now = performance.now() / 1000, t = elapsed(), dur = 12, k = Math.min(1, t / (dur * 0.55)), here = C.here;
    const walkOff = C.stop * W * 0.9; // each stop has its own stretch of land; the camera holds still while the crew walks in
    const gy = H * 0.74, B = FORGE_WAR.scene(g, 0, 0, W, H, now, here.biome || 'meadow', gy, walkOff);
    // the road: a dirt band with ruts and stones
    g.fillStyle = B.road; g.beginPath(); g.moveTo(0, gy - H * 0.05); g.bezierCurveTo(W * 0.3, gy - H * 0.07, W * 0.6, gy - H * 0.03, W, gy - H * 0.06); g.lineTo(W, gy + H * 0.08); g.bezierCurveTo(W * 0.6, gy + H * 0.1, W * 0.3, gy + H * 0.06, 0, gy + H * 0.08); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(90,60,30,0.35)'; g.lineWidth = 3; for (const dy of [-0.02, 0.04]) { g.beginPath(); g.moveTo(0, gy + H * dy); g.bezierCurveTo(W * 0.3, gy + H * (dy - 0.015), W * 0.6, gy + H * (dy + 0.015), W, gy + H * dy); g.stroke(); }
    for (let i = 0; i < 18; i++) { const x = ((i * 157 - walkOff) % W + W) % W; g.fillStyle = 'rgba(120,90,60,0.5)'; g.beginPath(); g.ellipse(x, gy + H * (0.07 - (i % 4) * 0.03), 6, 3, 0, 0, 7); g.fill(); }
    // milestones of the stops passed (flags slide away behind the crew)
    for (const r of C.road) { if (!r.done) continue; const x = W * 0.68 - (C.stop - r.i) * W * 0.9; if (x < -80 || x > W + 80) continue; g.fillStyle = '#5a3a20'; g.fillRect(x - 3, gy - H * 0.2, 6, H * 0.2); g.fillStyle = '#2f8a4a'; g.beginPath(); g.moveTo(x + 3, gy - H * 0.2); g.lineTo(x + H * 0.07, gy - H * 0.17); g.lineTo(x + 3, gy - H * 0.14); g.fill(); }
    // the stop: a signpost, the asker and the legend they want
    const sx = W * 0.72, ss = H * 0.3;
    g.fillStyle = '#6a4426'; g.fillRect(sx + ss * 0.55, gy - ss * 0.9, ss * 0.05, ss * 0.9);
    g.save(); g.translate(sx + ss * 0.575, gy - ss * 0.78); g.rotate(-0.04); g.fillStyle = '#e8cfa0'; g.fillRect(-ss * 0.42, -ss * 0.09, ss * 0.84, ss * 0.18); g.strokeStyle = '#3a2414'; g.lineWidth = 3; g.strokeRect(-ss * 0.42, -ss * 0.09, ss * 0.84, ss * 0.18);
    g.fillStyle = '#3a2414'; g.font = `800 ${Math.round(ss * 0.075)}px 'Fredoka', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(here.place, 0, 0, ss * 0.8); g.restore();
    if (window.FORGE_WAR) FORGE_WAR.leader(g, { id: 'npc-' + here.i, name: here.who, look: here.look }, sx, gy, ss * 0.62, { t: now, facing: -1 });
    // the crew walks in from the left
    const crew = (s.standings || []).slice(0, 8), n = crew.length || 1;
    // Feet that don't skate: the step rate is set so a planted foot moves back exactly as fast as the walker
    // moves forward (a foot swings ±3·STRIDE·scale at 11 rad/s of the character's clock).
    const STRIDE = 2.2, size = H * 0.17, cs = size / 60;
    crew.forEach((p, i) => {
      const x0 = -W * 0.1 - i * W * 0.06, tx = W * (0.5 - i * 0.055) - (i % 2) * W * 0.01, x = lerp(x0, tx, k), y = gy + H * (0.02 + (i % 2) * 0.035);
      const v = (tx - x0) / (dur * 0.55), rate = (v * Math.PI / 2) / (3 * STRIDE * cs) / 11; // character-clock seconds per second
      if (window.FORGE_WAR) FORGE_WAR.leader(g, { id: p.id, name: p.name }, x, y, size, { t: k < 1 ? now * rate + i * 0.37 : now + i * 0.37, walk: k < 1, stride: STRIDE, facing: 1, w: p.best || null, mood: 'smile' });
    });
    void n;
    FORGE_WAR.weather(g, 0, 0, W, H, now, here.biome || 'meadow');
    // the region and the Age, top left; the fork in the road and the votes, bottom
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(H * 0.035)}px 'Fredoka', sans-serif`;
    const rt = `${C.region ? C.region.icon + ' ' + C.region.name : ''}${C.age > 1 ? ' · Age ' + C.age : ''}`, rw = g.measureText(rt).width + H * 0.05;
    g.fillStyle = 'rgba(20,12,8,0.75)'; g.beginPath(); g.roundRect(H * 0.02, H * 0.02, rw, H * 0.06, H * 0.03); g.fill(); g.fillStyle = '#ffe8b0'; g.fillText(rt, H * 0.045, H * 0.05);
    if (C.paths && C.votes) {
      const bw = W * 0.3, by = H * 0.86, bh = H * 0.11;
      [['safe', 0], ['peril', 1]].forEach(([k, j]) => {
        const bx = W / 2 + (j ? H * 0.02 : -bw - H * 0.02), R = C.pathRule[k], win = (C.votes.peril > C.votes.safe) === (k === 'peril');
        g.fillStyle = k === 'peril' ? 'rgba(90,16,16,0.86)' : 'rgba(16,50,30,0.86)'; g.beginPath(); g.roundRect(bx, by, bw, bh, H * 0.02); g.fill();
        if (win) { g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.stroke(); }
        g.fillStyle = '#fff'; g.font = `800 ${Math.round(H * 0.03)}px 'Fredoka', sans-serif`; g.fillText(`${R.icon} ${C.paths[j]}`, bx + H * 0.02, by + bh * 0.33, bw - H * 0.12);
        g.font = `600 ${Math.round(H * 0.022)}px 'Fredoka', sans-serif`; g.fillStyle = '#e8d8c0'; g.fillText(k === 'peril' ? 'Tougher monsters · ×1.5 coins · ×2 town funds' : 'Easier monsters · less pay', bx + H * 0.02, by + bh * 0.72, bw - H * 0.12);
        g.textAlign = 'right'; g.font = `400 ${Math.round(H * 0.05)}px 'Lilita One', sans-serif`; g.fillStyle = '#ffd23f'; g.fillText(String(C.votes[k]), bx + bw - H * 0.02, by + bh / 2); g.textAlign = 'left';
      });
      g.textAlign = 'center'; g.font = `800 ${Math.round(H * 0.026)}px 'Fredoka', sans-serif`; g.fillStyle = '#fff'; g.strokeStyle = '#1a0e08'; g.lineWidth = 4; g.strokeText('📱 Vote for the trail on your phone!', W / 2, by - H * 0.025); g.fillText('📱 Vote for the trail on your phone!', W / 2, by - H * 0.025);
    }
    // when the crew arrives: the ask, in a speech bubble, and the legend glowing above the post
    if (k >= 1) {
      const a = Math.min(1, (t - dur * 0.55) * 2), bw = W * 0.5, bx = W * 0.47, by = H * 0.08, bh = H * 0.3;
      g.save(); g.globalAlpha = a;
      g.fillStyle = 'rgba(255,250,236,0.96)'; g.strokeStyle = '#3a2414'; g.lineWidth = 4; g.beginPath(); g.roundRect(bx, by, bw, bh, 24); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(sx - ss * 0.05, by + bh); g.lineTo(sx + ss * 0.05, by + bh); g.lineTo(sx, gy - ss * 0.7); g.closePath(); g.fill();
      g.fillStyle = '#8a3a10'; g.font = `800 ${Math.round(H * 0.03)}px 'Fredoka', sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(`${here.icon} ${here.who}`, bx + 24, by + 18);
      g.fillStyle = '#2a1a10'; g.font = `600 ${Math.round(H * 0.028)}px 'Fredoka', sans-serif`;
      const words = here.ask.split(' '), lines = []; let line = ''; for (const wd of words) { const tt = line ? line + ' ' + wd : wd; if (g.measureText(tt).width > bw * 0.62) { lines.push(line); line = wd; } else line = tt; } if (line) lines.push(line);
      lines.slice(0, 6).forEach((l, i) => g.fillText(l, bx + 24, by + 18 + H * 0.045 + i * H * 0.036));
      const wx = bx + bw * 0.83, wy = by + bh * 0.52, wl = Math.min(bh * 0.9, bw * 0.3);
      if (FA()) { g.save(); g.translate(wx, wy); g.rotate(-Math.PI / 4 + Math.sin(now * 1.5) * 0.05); const lw = legendW(here); if (FA().isBow(lw)) FA().weapon(g, lw, 0, 0, wl, Math.PI / 4, { t: now }); else FA().weapon(g, lw, -wl / 2, 0, wl, 0, { t: now, shine: now * 0.6 }); g.restore(); }
      g.fillStyle = '#c2410f'; g.font = `400 ${Math.round(H * 0.034)}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.fillText(here.name, wx, by + bh - H * 0.05);
      g.restore();
    }
    // the header: where we are on the road
    g.fillStyle = 'rgba(20,12,8,0.82)'; g.fillRect(0, 0, W, H * 0.065);
    g.fillStyle = '#ffd23f'; g.font = `400 ${Math.round(H * 0.04)}px 'Lilita One', sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`🛤️ The Road of Legends · stop ${here.i + 1}${here.lap ? ` · the Far Road ★${here.lap + 1}` : ''}${C.last === 'lost' ? ' · try again!' : ''}`, W * 0.02, H * 0.034);
    g.textAlign = 'right'; g.fillStyle = '#fff3d6'; g.font = `700 ${Math.round(H * 0.026)}px 'Fredoka', sans-serif`; g.fillText(C.saved ? '💾 Progress saved for this crew' : 'Sign in (🛍️) to save the crew’s road', W * 0.98, H * 0.034);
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
        try { if (s.phase === 'road') drawRoad(g, W, H, s); else if (s.phase === 'arena') drawSiege(g, W, H, s); else if (s.phase === 'duel') drawDuels(g, W, H, s); else if (s.phase === 'royale') drawRoyale(g, W, H, s); } catch (e) { console.error(e); }
      }
    }
    const mc = el.querySelector('canvas.fg-mon-cv'); if (mc) { try { drawGateMonster(mc, s); } catch (e) { console.error(e); } }
    const mw = el.querySelector('canvas.fg-mw'); if (mw) { try { ceremony(mw); } catch (e) { console.error(e); } }
  }

  // ---------------- the Masterwork ceremony ----------------
  // The Guild interrupts the broadcast: spotlights sweep, the weapon turns a slow 360° on a plinth so every
  // angle shows, and the herald names the smith who made it.
  // A Masterwork that awakens a spirit (60%) gets 4 s more: it trembles on the plinth, shakes harder and
  // harder, bursts in a flash of its element and turns on as a spirit weapon (a Null Spirit: the hall goes
  // dark, the blade turns black and dark lightning splits the screen).
  const MW_LEN = 11, AWAKE_AT = 3.0, AWAKE_POP = 5.4, AWAKE_EXTRA = 4;
  function ceremony(cv) {
    const q = TV.mwq || []; let M = TV.mw;
    if (!M && q.length) { M = TV.mw = q.shift(); M.t0 = performance.now(); M.img = null; try { BOX.sfx && BOX.sfx('chime'); } catch (e) {} }
    if (!M) { if (cv.style.display !== 'none') cv.style.display = 'none'; return; }
    const sp = FA().spiritOf ? FA().spiritOf(M.w) : null, SPA = sp ? FA().SPIRIT_ART[sp] : null, SPI = sp && M.w.spirit && M.w.spirit.name ? M.w.spirit : null, D = sp ? AWAKE_EXTRA : 0, LEN = MW_LEN + D;
    const t = (performance.now() - M.t0) / 1000; if (t > LEN) { TV.mw = null; return; }
    cv.style.display = 'block';
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(1.5, window.devicePixelRatio || 1); if (!W || !H) return;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const fade = Math.min(1, t / 0.6) * Math.min(1, (LEN - t) / 0.7), E = (k) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
    const awake = !!sp && t >= AWAKE_POP, shakeK = sp && t >= AWAKE_AT && t < AWAKE_POP ? Math.pow((t - AWAKE_AT) / (AWAKE_POP - AWAKE_AT), 2) : 0, popK = awake ? Math.max(0, 1 - (t - AWAKE_POP) / 0.8) : 0;
    const voidy = sp === 'null', ac = SPA ? SPA.a : '#ffd23f', acRgb = (() => { const n = parseInt(ac.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; })();
    if (popK > 0.9 && !M.popped) { M.popped = true; try { BOX.sfx && BOX.sfx(voidy ? 'boom' : 'win'); } catch (e) {} }
    g.globalAlpha = fade;
    // the whole hall shakes as the spirit wakes, and once more as it bursts out
    const quake = shakeK * 0.012 + popK * 0.02; if (quake) g.translate(Math.sin(t * 73) * W * quake, Math.cos(t * 61) * H * quake);
    // the hall: a deep backdrop, banners, sweeping spotlights
    const bg = g.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.75); bg.addColorStop(0, '#3a1a10'); bg.addColorStop(0.6, '#140806'); bg.addColorStop(1, '#050202'); g.fillStyle = bg; g.fillRect(-W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
    if (awake) { // the hall takes on the spirit's colour (the Null Spirit: it goes dark)
      const k = Math.min(1, (t - AWAKE_POP) / 0.6), tg = g.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.7);
      if (voidy) { tg.addColorStop(0, `rgba(40,10,70,${0.85 * k})`); tg.addColorStop(1, `rgba(0,0,0,${0.9 * k})`); }
      else { tg.addColorStop(0, `rgba(${acRgb},${0.3 * k})`); tg.addColorStop(1, 'rgba(0,0,0,0)'); }
      g.fillStyle = tg; g.fillRect(-W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) {
      const bx = W / 2 + side * W * (0.3 + i * 0.12), bw = W * 0.07, bh = H * (0.55 - i * 0.08) * E(t / 1.2);
      g.fillStyle = i ? '#6a0f14' : '#8a1418'; g.beginPath(); g.moveTo(bx - bw / 2, 0); g.lineTo(bx + bw / 2, 0); g.lineTo(bx + bw / 2, bh); g.lineTo(bx, bh - bw * 0.4); g.lineTo(bx - bw / 2, bh); g.closePath(); g.fill();
      g.strokeStyle = '#ffc94a'; g.lineWidth = 3; g.stroke(); g.font = `${Math.round(bw * 0.55)}px serif`; g.textAlign = 'center'; g.fillText('⚒️', bx, bh * 0.45);
    }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [ox, sp] of [[0.15, 0.7], [0.85, -0.6], [0.5, 0.35]]) {
      const ang = Math.sin(t * sp + ox * 9) * 0.35, sx = W * ox, tx = W / 2 + Math.tan(ang) * H * 0.7;
      const gr = g.createLinearGradient(sx, 0, tx, H * 0.8); gr.addColorStop(0, 'rgba(255,240,190,0.35)'); gr.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(sx - 8, -10); g.lineTo(sx + 8, -10); g.lineTo(tx + W * 0.12, H * 0.85); g.lineTo(tx - W * 0.12, H * 0.85); g.closePath(); g.fill();
    }
    g.restore();
    // the plinth and the turning weapon
    const cx = W * 0.5, py = H * 0.74;
    g.fillStyle = '#2a1a12'; g.beginPath(); g.ellipse(cx, py + H * 0.04, W * 0.13, H * 0.035, 0, 0, 7); g.fill();
    g.fillStyle = '#4a3020'; g.fillRect(cx - W * 0.12, py - H * 0.01, W * 0.24, H * 0.05);
    g.fillStyle = '#6a4a30'; g.beginPath(); g.ellipse(cx, py - H * 0.01, W * 0.12, H * 0.03, 0, 0, 7); g.fill();
    const glowA = 0.45 + shakeK * 0.4 + popK * 0.5, glowC = sp && (awake || shakeK > 0) ? (voidy && !awake ? '200,120,255' : acRgb) : '255,210,90';
    const glow = g.createRadialGradient(cx, py - H * 0.28, 0, cx, py - H * 0.28, H * (0.35 + shakeK * 0.1 + popK * 0.3)); glow.addColorStop(0, `rgba(${glowC},${Math.min(1, glowA)})`); glow.addColorStop(1, `rgba(${glowC},0)`); g.fillStyle = glow; g.fillRect(cx - H * 0.8, py - H, H * 1.6, H * 1.2);
    const L = H * 0.44, bow = FA().isBow(M.w);
    // the weapon is redrawn every frame (a spirit weapon's sparks move), then turned on the plinth
    if (!M.img) { const c = document.createElement('canvas'); c.width = Math.round(L * (sp ? 1.25 : bow ? 0.6 : 0.5)); c.height = Math.round(L * 1.12); M.img = c; M.drawn = false; }
    if (!M.drawn || sp) {
      const c = M.img, cg = c.getContext('2d'); cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, c.width, c.height);
      const o = awake ? { t } : { noSpirit: true };
      cg.translate(c.width / 2, c.height - L * 0.06); if (bow) { cg.translate(-L * 0.1, -L * 0.5); FA().weapon(cg, M.w, 0, 0, L * 0.95, 0, o); } else FA().weapon(cg, M.w, 0, 0, L, -Math.PI / 2, o);
      M.drawn = true;
    }
    const spinK = E((t - 0.8) / 1.2), th = t * 1.25 + (awake ? (t - AWAKE_POP) * 0.6 : 0), cs = Math.cos(th), sx = Math.max(0.04, Math.abs(cs)), rise = (1 - spinK) * H * 0.25;
    const img = M.img, iw = img.width, ih = img.height, by = py - H * 0.02 + rise - shakeK * H * 0.04 - (awake ? Math.min(1, (t - AWAKE_POP) / 0.5) * H * 0.04 : 0);
    g.save(); g.globalAlpha = fade * spinK;
    // trembling: the weapon jitters on the plinth, harder and harder
    if (shakeK) { g.translate(Math.sin(t * 95) * W * 0.008 * shakeK, Math.cos(t * 83) * H * 0.006 * shakeK); }
    for (let k = 5; k >= 0; k--) { // a little thickness: darker copies behind as it turns edge-on
      g.save(); g.translate(cx + Math.sin(th) * k * 1.2, by); g.scale(sx * (cs < 0 ? -1 : 1), 1); g.filter = k ? 'brightness(0.35)' : `brightness(${0.75 + 0.45 * sx})`; g.drawImage(img, -iw / 2, -ih, iw, ih); g.restore();
    }
    g.filter = 'none';
    // a glint that runs up the blade when it faces us
    if (sx > 0.85) { g.save(); g.globalCompositeOperation = 'lighter'; const gy = by - ih * ((t * 0.9) % 1); const gl = g.createRadialGradient(cx, gy, 0, cx, gy, W * 0.03); gl.addColorStop(0, 'rgba(255,255,255,0.9)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(cx - W * 0.04, gy - W * 0.04, W * 0.08, W * 0.08); g.restore(); }
    g.restore();
    // sparkles (the spirit's colour once it wakes)
    g.save(); g.globalCompositeOperation = 'lighter';
    const spark = awake ? (voidy ? '170,100,255' : acRgb) : '255,220,120';
    for (let i = 0; i < 26; i++) { const a = i * 2.4 + t * 0.6, r = W * (0.1 + (i % 5) * 0.03), x = cx + Math.cos(a) * r, y = py - H * 0.3 + Math.sin(a * 1.3) * H * 0.25, tw = 0.5 + 0.5 * Math.sin(t * 5 + i); g.fillStyle = `rgba(${spark},${0.7 * tw})`; g.beginPath(); g.arc(x, y, 2 + tw * 2.5, 0, 7); g.fill(); }
    // waking: motes of the element stream in from all sides and gather into the weapon
    if (shakeK > 0) for (let i = 0; i < 40; i++) {
      const k = ((t - AWAKE_AT) * (0.5 + (i % 5) * 0.12) + i * 0.13) % 1, a = i * 2.39, r = W * 0.45 * (1 - k), x = cx + Math.cos(a) * r, y = py - H * 0.28 + Math.sin(a) * r * 0.7;
      g.fillStyle = voidy ? `rgba(150,80,255,${0.8 * k})` : `rgba(${acRgb},${0.9 * k})`; g.beginPath(); g.arc(x, y, 2 + 4 * k * shakeK, 0, 7); g.fill();
    }
    g.restore();
    // the burst: a flash and a ring of the element (the Null Spirit: darkness swallows the light first)
    if (sp && t >= AWAKE_POP - 0.15 && t < AWAKE_POP + 1.2) {
      const a = t - AWAKE_POP;
      if (voidy) { g.fillStyle = `rgba(0,0,0,${a < 0 ? 0.9 : Math.max(0, 0.9 - a * 1.2)})`; g.fillRect(-W * 0.05, -H * 0.05, W * 1.1, H * 1.1); }
      else if (a >= 0) { g.fillStyle = `rgba(255,255,255,${Math.max(0, 0.85 - a * 1.6)})`; g.fillRect(-W * 0.05, -H * 0.05, W * 1.1, H * 1.1); }
      if (a >= 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = voidy ? `rgba(150,70,255,${Math.max(0, 1 - a)})` : `rgba(${acRgb},${Math.max(0, 1 - a)})`; g.lineWidth = H * 0.03 * (1 - a * 0.7); g.beginPath(); g.ellipse(cx, py - H * 0.28, W * 0.6 * E(a / 1.2), H * 0.45 * E(a / 1.2), 0, 0, 7); g.stroke(); g.restore(); }
    }
    // the Null Spirit: dark lightning splits the hall again and again
    if (voidy && awake) {
      const fr = Math.floor(t * 7); if (fr % 3 !== 2) {
        let h = fr * 2654435761 >>> 0; const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
        for (let b = 0; b < 2; b++) { let x = W * (0.15 + 0.7 * rnd()), y = 0; g.beginPath(); g.moveTo(x, y); const tx = cx + (rnd() - 0.5) * W * 0.1, ty = py - H * 0.3; for (let i = 1; i <= 9; i++) { x = x + (tx - x) / (10 - i) + (rnd() - 0.5) * W * 0.06; y = ty * i / 9; g.lineTo(x, y); }
          g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(150,80,255,0.75)'; g.lineWidth = 9; g.stroke(); g.restore(); g.strokeStyle = 'rgba(0,0,0,0.95)'; g.lineWidth = 3.5; g.stroke(); }
      }
    }
    // the herald's words
    const txt = (s, x, y, size, col, k, font = "'Lilita One', sans-serif") => { if (k <= 0) return; g.save(); g.globalAlpha = fade * Math.min(1, k); g.font = `400 ${Math.round(size)}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * 0.14; g.strokeStyle = '#1a0806'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.restore(); };
    txt('⚜️ HEAR YE, HEAR YE! THE GUILD OF THE ANVIL PRESENTS ⚜️', W / 2, H * 0.07, H * 0.035, '#ffe8b0', (t - 0.4) / 0.5);
    txt('A MASTERWORK', W / 2, H * 0.15, H * 0.085 * (1 + 0.15 * Math.max(0, 1 - (t - 1) / 0.3)), '#ffd23f', (t - 1) / 0.3);
    txt('“' + clean(M.w.name || '') + '”', W / 2, H * 0.24, H * 0.05, '#fff3d6', (t - 2) / 0.5);
    txt('★★★★★', W / 2, H * 0.31, H * 0.06, '#ffc94a', (t - 2.6) / 0.4);
    // the spirit's name
    // (beside the weapon, on the right, so the blade stays clear)
    if (sp && t >= AWAKE_AT && !awake) txt('Something stirs inside it…', W / 2, H * 0.37, H * 0.032, '#e8d8c0', (t - AWAKE_AT) / 0.5, "'Fredoka', sans-serif");
    if (awake) {
      txt(voidy ? '⚠️ MYTHIC ⚠️' : 'IT AWAKENS!', W * 0.79, H * 0.36, H * 0.042, voidy ? '#c9a0ff' : '#fff', (t - AWAKE_POP) / 0.3);
      txt(`${SPI ? SPI.icon + ' ' : ''}${(SPI ? SPI.name : sp).toUpperCase()}`, W * 0.79, H * 0.43, H * 0.058 * (1 + 0.25 * popK), voidy ? '#b47aff' : ac, (t - AWAKE_POP - 0.2) / 0.3);
    }
    // the smith steps up beside it (after the awakening, if there is one)
    const T0 = t - D, sk = E((T0 - 3.2) / 0.8), sxp = W * 0.22 - (1 - sk) * W * 0.3;
    if (sk > 0 && window.FORGE_WAR) { g.save(); g.globalAlpha = fade * sk; FORGE_WAR.leader(g, { id: M.smith, name: M.name }, sxp, py + H * 0.04, H * 0.3, { t: t, mood: 'grin', facing: 1 }); g.restore(); }
    txt('FORGED BY', sxp, py + H * 0.1, H * 0.03, '#e8d8c0', (T0 - 3.6) / 0.4, "'Fredoka', sans-serif");
    txt(clean(M.name || 'a smith'), sxp, py + H * 0.16, H * 0.06, '#ffd23f', (T0 - 3.8) / 0.4);
    // perks, the spirit's power and who it was made for, on the right
    const P = M.perkInfo || {}, by2 = {}; for (const k of Object.keys(P)) by2[P[k].key] = P[k];
    const perks = (M.w.perks || []).map((k) => by2[k]).filter(Boolean);
    let ry = H * 0.52; const rx = W * 0.79;
    txt(`💪 ${M.w.power}   ⚡ ${M.w.speed}   🛡️ ${M.w.guard}`, rx, ry, H * 0.038, '#fff', (T0 - 4.6) / 0.4, "'Fredoka', sans-serif"); ry += H * 0.07;
    if (SPI && SPI.about) { const words = String(SPI.about).split(' '), lines = ['']; for (const wd of words) { if ((lines[lines.length - 1] + ' ' + wd).length > 34) lines.push(wd); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + wd).trim(); } lines.forEach((ln, i) => { txt(ln, rx, ry, H * 0.028, voidy ? '#d8b8ff' : '#fff3d6', (T0 - 4.9) / 0.4, "'Fredoka', sans-serif"); ry += H * 0.04; }); ry += H * 0.015; }
    perks.forEach((p, i) => { txt(`${p.icon} ${p.name}`, rx, ry, H * 0.034, '#ffe066', (T0 - 5.2 - i * 0.3) / 0.4, "'Fredoka', sans-serif"); ry += H * 0.055; });
    if (M.for) txt(`for ${clean(M.for)}`, rx, ry + H * 0.02, H * 0.032, '#e8d8c0', (T0 - 6) / 0.4, "'Fredoka', sans-serif");
    txt('Let the realm remember this name!', W / 2, H * 0.95, H * 0.035, '#ffe8b0', (T0 - 6.8) / 0.6);
    g.globalAlpha = 1;
  }
  // (temporary) the spirit test page plays the ceremony on any canvas: FORGE_CEREMONY.play(m), .draw(cv)
  window.FORGE_CEREMONY = { play(m) { TV.mwq = [m]; TV.mw = null; }, draw: ceremony };

  // ======================= the phone =======================
  const PH = { tab: 'forge', ore: null, grip: 'leather', gem: '', v: null, ctx: null, el: null, busy: false, sig: '', toolFor: { smelt: 'bellows', pour: 'ladle', hammer: 'hammer', quench: 'tongs', grind: 'whetstone' } };
  const toast = (m) => PH.ctx && PH.ctx.toast && PH.ctx.toast(m);
  function weaponCard(v, w, extra = '') {
    if (!w) return '';
    return `<div class="fg-wcard">${wimg(w, 96)}<div><b>${nm(w.name)}</b>${stars(w.stars)}<div class="fg-wstats"><span>💪 ${w.power}</span><span>⚡ ${w.speed}</span><span>🛡️ ${w.guard}</span><span>✨ ${w.q}%</span></div>${perkTags(v, w)}${extra}</div></div>`;
  }
  // a weapon's perks (from perfect steps), as small tags
  function perkTags(v, w) {
    const P = (v && v.perkInfo) || {}, by = {}; for (const k of Object.keys(P)) by[P[k].key] = P[k];
    const list = (w.perks || []).map((k) => by[k]).filter(Boolean), S = w.spirit && w.spirit.name ? w.spirit : null;
    const sp = S ? `<span class="fg-spirit${S.mythic ? ' mythic' : ''}" style="--sp:${esc(S.color || '#fff')}" title="${esc(S.about || '')}">${S.icon} ${esc(S.name)}</span>` : '';
    return list.length || sp ? `<div class="fg-perks">${sp}${list.map((p) => `<span title="${esc(p.about)}">${p.icon} ${esc(p.name)}</span>`).join('')}</div>` : '';
  }
  const phHeader = (v) => `<div class="fg-ph-top"><span class="fg-coins">🪙 ${v.me.coins}</span><span>⭐ ${v.me.points}</span><span>#${v.me.rank || '–'} of ${v.me.of}</span><span class="fg-ph-clock">${v.endsIn ? timer(v.endsIn) : ''}</span></div>`;
  function forgeBody(v) {
    const c = v.me.cur, W = c && v.weapons.find((w) => w.key === c.type);
    if (!c || !W) return '<div class="card-box"><h3>Waiting for the next order…</h3></div>';
    const steps = v.steps, i = c.step === 'done' ? steps.length : steps.indexOf(c.step);
    const track = `<div class="fg-track">${steps.map((k, j) => `<div class="${j < i ? 'ok' : j === i ? 'now' : ''}"><i>${v.stepInfo[k].icon}</i><small>${esc(v.stepInfo[k].name)}</small></div>`).join('')}</div>`;
    const head = `<div class="fg-orderph">${wimg({ type: W.key, mat: c.mat || 'iron', grip: 'leather' }, 72, c.step === 'done' || !c.mat ? {} : { hot: 0.7 })}<div><small>${v.career ? `STOP ${v.career.here.i + 1}` : `ORDER ${v.tier + 1} OF ${v.tiers}`}</small><h3>${esc(v.career ? v.career.here.name : W.name)}</h3><span>${W.parts.length} mould${W.parts.length > 1 ? 's' : ''}${c.mat ? ' · ' + esc(ORE_NAME(v, c.mat)) : ''}</span></div></div>`;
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
  // The shop is the forge itself, seen from above: tap a station to upgrade its tool (or the chest for gems).
  const SHOP_SPOTS = [
    ['bellows', 'furnace', 18, 30, 34], ['ladle', 'crucible', 50, 26, 22], ['hammer', 'anvil', 80, 34, 24],
    ['tongs', 'trough', 22, 62, 26], ['whetstone', 'grindstone', 52, 58, 24], ['gems', 'chest', 82, 64, 22],
    ['drawknife', 'bench', 22, 88, 28], ['jig', 'rack', 52, 86, 22], ['wax', 'barrel', 80, 90, 18],
  ];
  function shopBody(v) {
    const m = v.me, sel = PH.shopSel || null;
    const spots = SHOP_SPOTS.map(([k, prop, x, y, h]) => {
      const t = v.tools[k], lv = k === 'gems' ? Object.values(m.gems).reduce((a, b) => a + b, 0) : m.tools[k] || 0;
      const afford = k === 'gems' ? Object.values(v.gems).some((gm) => m.coins >= gm.cost) : lv < 3 && m.coins >= v.toolCost[lv];
      return `<button class="fg-spot ${sel === k ? 'on' : ''} ${afford ? 'can' : ''}" data-a="shopSel" data-k="${k}" style="left:${x}%;top:${y}%;--h:${h}%">
        <img src="/box/games/forge-assets/props/${prop}.png" alt="">
        <span class="fg-spot-tag">${k === 'gems' ? '💎' : t.icon}${k === 'gems' ? (lv ? ' ×' + lv : '') : ` ${'★'.repeat(lv)}${'☆'.repeat(3 - lv)}`}</span></button>`;
    }).join('');
    let card = '<p class="fg-shop-hint">👆 Tap a station to upgrade it</p>';
    if (sel === 'gems') card = `<div class="fg-shop-card"><h4>💎 The gem chest</h4><p class="fg-muted">Set a gem in a hilt when you assemble.</p><div class="fg-shop">${Object.entries(v.gems).map(([k, gm]) => `<div class="fg-item"><span class="fg-ic">${gm.icon}</span><div><b>${esc(gm.name)} <em>×${m.gems[k] || 0}</em></b><small>${esc(gm.about)}</small></div><button class="btn small" data-a="buyGem" data-k="${k}" ${m.coins < gm.cost || (m.gems[k] || 0) >= 3 ? 'disabled' : ''}>🪙 ${gm.cost}</button></div>`).join('')}</div></div>`;
    else if (sel && v.tools[sel]) {
      const t = v.tools[sel], lv = m.tools[sel] || 0, cost = v.toolCost[lv];
      card = `<div class="fg-shop-card"><div class="fg-shop-big">${t.icon}</div><div><h4>${esc(t.name)}</h4><div class="fg-lv">${[0, 1, 2].map((i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}<small>Level ${lv} of 3</small></div><p>${esc(t.about)}</p>
        <small class="fg-muted">Helps the ${esc((v.stepInfo[t.step] || {}).name || t.step)} step.</small></div>
        <button class="btn big" data-a="buyTool" data-k="${sel}" ${lv >= 3 || m.coins < cost ? 'disabled' : ''}>${lv >= 3 ? 'MAXED' : `Upgrade · 🪙 ${cost}`}</button></div>`;
    }
    return `<div class="fg-shop3d"><div class="fg-shop-coins">🪙 ${m.coins}</div><div class="fg-room"><div class="fg-floor"></div>${spots}</div>${card}</div>`;
  }
  function shopListBody(v) {
    const m = v.me;
    return `<h4>🧰 Tools (make a mini-game easier)</h4><div class="fg-shop">${Object.entries(v.tools).map(([k, t]) => { const lv = m.tools[k] || 0, cost = v.toolCost[lv]; return `<div class="fg-item"><span class="fg-ic">${t.icon}</span><div><b>${esc(t.name)} <em>Lv ${lv}/3</em></b><small>${esc(t.about)}</small></div><button class="btn small" data-a="buyTool" data-k="${k}" ${lv >= 3 || m.coins < cost ? 'disabled' : ''}>${lv >= 3 ? 'MAX' : '🪙 ' + cost}</button></div>`; }).join('')}</div>
      <h4>💎 Gems (set one in a hilt)</h4><div class="fg-shop">${Object.entries(v.gems).map(([k, gm]) => `<div class="fg-item"><span class="fg-ic">${gm.icon}</span><div><b>${esc(gm.name)} <em>×${m.gems[k] || 0}</em></b><small>${esc(gm.about)}</small></div><button class="btn small" data-a="buyGem" data-k="${k}" ${m.coins < gm.cost || (m.gems[k] || 0) >= 3 ? 'disabled' : ''}>🪙 ${gm.cost}</button></div>`).join('')}</div>
      <p class="fg-muted">Better ores cost coins too: you pick one when you smelt. Coins come from forging, the Arena, odd jobs and bets.</p>`;
  }
  const rackBody = (v) => (v.me.rack.length ? `<div class="fg-rack">${v.me.rack.slice().reverse().map((w) => weaponCard(v, w)).join('')}</div>` : '<p class="fg-muted">Your weapon rack is empty. Forge something!</p>');
  const stancePick = (v, note = '') => `<h4>Your stance</h4><div class="fg-stances">${Object.entries(v.stances).map(([k, x]) => `<button class="fg-stance ${v.me.stance === k ? 'on' : ''}" data-a="stance" data-k="${k}"><i>${x.icon}</i><b>${esc(x.name)}</b><small>${esc(x.about)}</small></button>`).join('')}</div>${note}`;
  function callBody(v) {
    const M = v.monster, w = v.me.rack.find((x) => x.tier === v.tier) || v.me.rack[v.me.rack.length - 1];
    const T = M && v.traits && v.traits[M.trait], vsOf = (x) => (T && T.vs[x.type]) || 1;
    const rack = v.me.rack.slice().sort((a, b) => b.power * vsOf(b) - a.power * vsOf(a));
    const lead = rack.length > 1 ? `<h4>⚔️ Lead with <small>(you carry one into battle)</small></h4><div class="fg-rack pick">${rack.map((x) => { const k = vsOf(x); return `<button class="fg-pickw ${v.me.lead === x.id ? 'on' : ''}" data-a="lead" data-id="${esc(x.id)}">${weaponCard(v, x)}<span class="fg-vs ${k >= 1.15 ? 'good' : k <= 0.85 ? 'bad' : ''}">${k >= 1.15 ? '💪 Strong vs them' : k <= 0.85 ? '🚫 Weak vs them' : '➖ Even'} · ×${k.toFixed(2)}</span></button>`; }).join('')}</div>` : `<p>Your hero fights with:</p>${weaponCard(v, w)}`;
    return `<div class="fg-callph"><h3>${M ? M.icon + ' ' + esc(M.name) : 'The Arena'}</h3>${M && M.boss ? '<p class="fg-boss">☠️ A BOSS!</p>' : ''}${traitLine(v, true)}${v.bounty ? `<p>🏆 Beat them for a bounty of 🪙 ${v.bounty}</p>` : ''}${lead}${stancePick(v)}
      ${v.smiths && v.smiths.length ? `<h4>🔮 Who deals the most damage? <small>(+15 🪙 if right)</small></h4><div class="fg-mvps">${v.smiths.map((x) => `<button class="fg-mvp-b ${v.me.mvp === x.id ? 'on' : ''}" data-a="mvp" data-id="${esc(x.id)}">${face(x, 26)}<b>${nm(x.name)}</b><span>💪 ${x.power}</span></button>`).join('')}</div>` : ''}</div>`;
  }
  // Career: on the road, the next commission (who asks, what they ask for, the legend to forge).
  function roadBody(v) {
    const C = v.career; if (!C) return '<div class="fg-watch"><h3>🛤️ On the road…</h3></div>';
    const h = C.here;
    return `<div class="fg-roadph"><small>🛤️ STOP ${h.i + 1}${h.lap ? ` · THE FAR ROAD ★${h.lap + 1}` : ''} · ${esc(h.place.toUpperCase())}</small>
      <h3>${h.icon} ${esc(h.who)}</h3><blockquote>“${esc(h.ask)}”</blockquote>
      <div class="fg-legend">${wimg(legendW(h), 150)}<b>✨ ${esc(h.name)}</b><span>${esc(h.matName || h.mat)} · then the ${h.monster ? h.monster.icon + ' ' + esc(h.monster.name) : 'road'}</span></div>
      <p class="fg-fine">${C.last === 'lost' ? 'They beat us last time. Forge it better!' : 'Everyone forges their own copy. Then the whole crew fights together.'}</p>
      ${pathVote(v)}${townBody(v)}</div>`;
  }
  function pathVote(v) {
    const C = v.career; if (!C.paths) return '';
    const mine = PH.path || null;
    return `<h4>🛤️ Which trail?</h4><div class="fg-paths">${[['safe', 0], ['peril', 1]].map(([k, j]) => `<button class="fg-path ${k} ${mine === k ? 'on' : ''}" data-a="path" data-k="${k}"><b>${C.pathRule[k].icon} ${esc(C.paths[j])}</b><small>${k === 'peril' ? 'Tougher monsters · ×1.5 coins · ×2 town funds' : 'Easier monsters · less pay'}</small><em>${C.votes[k]} vote${C.votes[k] === 1 ? '' : 's'}</em></button>`).join('')}</div>`;
  }
  function townBody(v) {
    const C = v.career, T = C && C.town; if (!T) return '';
    return `<h4>🏘️ Your home town <small>(shared funds: 🪙 ${T.funds})</small></h4><div class="fg-town">${Object.entries(T.defs).map(([k, d]) => { const lv = T.b[k], cost = T.cost[lv]; return `<div class="fg-bld"><span class="fg-ic">${d.icon}</span><div><b>${esc(d.name)} <em>${'★'.repeat(lv)}${'☆'.repeat(3 - lv)}</em></b><small>${esc(d.about)} (${esc(d.per)} a level)</small></div><button class="btn small" data-a="build" data-k="${k}" ${lv >= 3 || T.funds < cost ? 'disabled' : ''}>${lv >= 3 ? 'MAX' : '🪙 ' + cost}</button></div>`; }).join('')}</div>`;
  }
  const CHEERS = ['🔥', '👏', '💪', '😱', '🛡️', '⚔️'];
  function cheerPad() { return `<div class="fg-cheers">${CHEERS.map((e) => `<button data-a="cheer" data-k="${e}">${e}</button>`).join('')}</div><p class="fg-fine">Tap to cheer: it pops up on the big screen!</p>`; }
  function siegeBody(v) {
    const S = v.siege; if (!S) return '<div class="fg-watch"><h3>⚔️ Watch the TV!</h3></div>';
    const me = S.me, L = v.me.last && v.me.last.kind === 'siege' ? v.me.last : null;
    if (!S.reveal) return `<div class="fg-watch fg-lookup"><div class="fg-lookup-ic">📺</div><h2>Look at the big screen!</h2><p>${S.endless ? `♾️ Endless Siege · wave ${S.wave}: ` : ''}${S.crew ? 'The crew' : 'Your squad'} vs the ${S.monster.icon} ${esc(S.monster.name)}</p>${cheerPad()}</div>`;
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
      ${aw.map((a) => `<div class="fg-award-ph">${a.icon} <b>${esc(a.title)}</b></div>`).join('')}${v.career ? `<p>🛤️ The crew is at stop ${v.career.stop + 1} of the Road of Legends${v.career.saved ? ' (saved)' : ' (sign in to save it)'}.</p>` : ''}<h4>Your rack</h4>${rackBody(v)}</div>`;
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
      if (r && r.ok) {
        ctx.haptic('win');
        const req = PH.v && PH.v.request, w = r.weapon || {};
        toast(w.stars >= 5 ? '🌟 A MASTERWORK! Look at the TV!' : w.req === true ? `📜 Request met: +🪙 ${req ? req.bonus : ''}!` : w.req === false ? '⚒️ Finished! (The request wasn’t met this time.)' : '⚒️ Finished! Onto the rack it goes.');
      }
    }
    else if (a === 'sheet') { PH.tab = PH.tab === k ? 'forge' : k; ctx.haptic('tap'); render(); }
    else if (a === 'teach') { if (window.FORGE_SHOP) FORGE_SHOP.teach(); PH.tab = 'forge'; render(); }
    else if (a === 'job') doJob();
    else if (a === 'shopSel') { PH.shopSel = PH.shopSel === k ? null : k; ctx.haptic('tap'); render(); }
    else if (a === 'buyTool') send({ op: 'buy', kind: 'tool', key: k }, '🧰 Upgraded!');
    else if (a === 'buyGem') send({ op: 'buy', kind: 'gem', key: k }, '💎 Into your pouch!');
    else if (a === 'stance') send({ op: 'stance', v: k });
    else if (a === 'mvp') send({ op: 'mvp', id }, '🔮 Called it!');
    else if (a === 'bet') send({ op: 'bet', id }, '🪙 Bet placed!');
    else if (a === 'pick') send({ op: 'pick', id }, '⚔️ Weapon chosen!');
    else if (a === 'lead') send({ op: 'lead', id }, '⚔️ You lead with it!');
    else if (a === 'path') { PH.path = k; send({ op: 'path', v: k }, k === 'peril' ? '💀 Living dangerously!' : '🛡️ Safety first!'); }
    else if (a === 'build') send({ op: 'build', key: k }, '🏘️ Built!');
    else if (a === 'cheer') { const now = performance.now(); if (now - (PH.cheerAt || 0) > 350) { PH.cheerAt = now; ctx.haptic('tap'); ctx.act({ op: 'cheer', e: k }); } }
  }
  // The forge on the phone is the workshop scene (public/box/games/forge-shop.js) with a thin HUD on
  // top: the order and the clock, a quality meter while a step runs, and Shop / Rack / How on the floor.
  function renderWorkshop(v, el) {
    const c = v.me.cur, W = c && v.weapons.find((w) => w.key === c.type), steps = (c && c.steps) || [], i = c && c.step === 'done' ? steps.length : steps.indexOf(c && c.step);
    const sheet = PH.tab === 'shop' ? shopBody(v) : PH.tab === 'rack' ? rackBody(v) : '';
    const assembling = c && c.step === 'assemble';
    BOX.morph(el, `<div class="fg-ws">
      <div class="fg-ws-host" data-keep></div>
      <div class="fg-hud-top"><div class="fg-hud-order"><small>${v.career ? `STOP ${v.career.here.i + 1} · FOR ${esc(v.career.here.who.toUpperCase())}` : `ORDER ${v.tier + 1}/${v.tiers} · FOR ${v.orderFor ? esc(v.orderFor.name.toUpperCase()) : 'YOU'}`}</small><b>${v.career ? '✨ ' + esc(v.career.here.name) : W ? esc(W.name) : ''}</b></div>
        <div class="fg-hud-steps">${steps.map((k, j) => `<i class="${j < i ? 'ok' : j === i ? 'now' : ''}" title="${esc(v.stepInfo[k].name)}">${v.stepInfo[k].icon}</i>`).join('')}</div>
        <div class="fg-hud-r"><span class="fg-coins">🪙 ${v.me.coins}</span><span class="fg-ph-clock">${v.endsIn ? timer(v.endsIn) : ''}</span></div></div>
      <div class="fg-hud-meter"><i></i></div>
      ${v.request && c && c.step !== 'done' ? `<div class="fg-hud-req">📜 ${v.request.icon} ${esc(v.request.text)} <b>+🪙 ${v.request.bonus}</b></div>` : ''}
      ${v.me.streak >= 1 && c && c.step !== 'done' ? `<div class="fg-hud-streak">🔥 ${v.me.streak} perfect in a row${v.me.streak % 3 === 2 ? ' · one more for a COMBO!' : ''}</div>` : ''}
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
    PH.battle = { cv, lane: v.siege.lane, play: (v.siege.playMs || 32000) / 1000, me: v.me.id, show: made ? { w: made, who: v.orderFor ? `Made for ${v.orderFor.name}` : made.legend ? 'Your legend' : 'Your new weapon' } : null };
    if (PH.battleRaf) return;
    const loop = () => {
      const B = PH.battle; if (!B || !document.body.contains(B.cv)) { PH.battleRaf = 0; return; }
      PH.battleRaf = requestAnimationFrame(loop);
      const W = B.cv.clientWidth, H = B.cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return;
      if (B.cv.width !== Math.round(W * d)) { B.cv.width = Math.round(W * d); B.cv.height = Math.round(H * d); }
      const g = B.cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
      const t = (performance.now() - PH.battleT0) / 1000, M = PH.v && PH.v.siege && PH.v.siege.monster;
      FORGE_WAR.lane(g, 0, 0, W, H, B.lane, FORGE_WAR.clock(B.lane, t, B.play), { now: performance.now() / 1000, showcase: B.show, me: B.me, theme: M && (M.boss || M.key === 'golems') ? 'ember' : 'meadow' });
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
    } else if (v.phase === 'road') body = roadBody(v);
    if (v.phase !== 'road') PH.path = null;
    else if (v.phase === 'call') body = callBody(v);
    else if (v.phase === 'arena' || v.phase === 'results') body = siegeBody(v);
    else if (v.phase === 'endlessIntro') body = `<div class="fg-watch fg-lookup"><div class="fg-lookup-ic">♾️</div><h2>The Endless Siege!</h2><p>Everyone fights together with their strongest weapon. How many waves can you hold?${v.endless && v.endless.best ? ` The record is ${v.endless.best}.` : ''}</p><p>📺 Watch the big screen!</p></div>`;
    else if (v.phase === 'tourneyCall') body = tourneyCallBody(v);
    else if (v.phase === 'royale') body = `<div class="fg-watch"><h3>💥 Battle royale!</h3><p>${v.out ? 'You fell, but you can still bet in the bracket.' : 'Watch the TV: 16 smiths make the bracket.'}</p></div>`;
    else if (v.phase === 'duelCall') body = duelCallBody(v);
    else if (v.phase === 'duel') body = duelBody(v);
    else if (v.phase === 'over') body = overBody(v);
    BOX.morph(el, `<div class="fg-ph">${phHeader(v)}${tabs}<div class="fg-ph-body">${body}</div></div>`);
    PH.battle = null; // the battle plays on the TV only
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
      // a masterwork that was just made gets its ceremony (once each, queued)
      TV.seen = TV.seen || new Set(); TV.mwq = TV.mwq || [];
      for (const m of s.master || []) if (!TV.seen.has(m.id)) { TV.seen.add(m.id); if (m.ago < 25000) TV.mwq.push({ ...m, perkInfo: s.perkInfo }); }
      if (!el.querySelector('canvas.fg-mw')) { const c = document.createElement('canvas'); c.className = 'fg-mw'; el.querySelector('.fg-tv').appendChild(c); }
      BOX.morph(el.querySelector('.fg-top'), topBar(s));
      const main = el.querySelector('.fg-main');
      if (s.phase === 'arena') startPlayback('siege' + s.tier + ':' + ((s.siege && s.siege.wave) || 0), (s.siege && s.siege.playMs) || 32000, s.endsIn);
      if (s.phase === 'duel') startPlayback('duel' + (s.tour && s.tour.roundNo) + ':' + (s.tour && s.tour.ladder), (s.tour && s.tour.playMs) || 16000, s.endsIn);
      if (s.phase === 'royale') startPlayback('royale', (s.tour && s.tour.royale && s.tour.royale.playMs) || 22000, s.endsIn);
      if (s.phase === 'road') startPlayback('road' + (s.career ? s.career.stop + ':' + s.tier : s.tier), 12000, s.endsIn);
      if (s.phase === 'call' && TV.mode !== 'call') TV.callAt = performance.now();
      if (s.phase === 'arena' || s.phase === 'duel' || s.phase === 'royale' || s.phase === 'road') {
        if (TV.mode !== s.phase) main.innerHTML = '<div class="fg-stage"><canvas class="fg-play"></canvas></div>';
        TV.mode = s.phase; return;
      }
      if (TV.mode !== s.phase) main.innerHTML = '';
      TV.mode = s.phase;
      const html = s.phase === 'forge' ? tvForge(s) : s.phase === 'call' ? tvCall(s) : s.phase === 'results' ? tvResults(s) : s.phase === 'tourneyCall' ? tvTourneyCall(s) : s.phase === 'duelCall' ? tvDuelCall(s) : s.phase === 'over' ? tvOver(s) : s.phase === 'endlessIntro' ? tvEndlessIntro(s) : '';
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
