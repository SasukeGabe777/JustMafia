// Big-screen controller: connects to the server, feeds the Town renderer,
// shows the HUD/narration, and provides host controls.
(function () {
  const $ = (s) => document.querySelector(s);
  const RR = window.MT_ROLES;
  const ROLES = RR.ROLES;
  const socket = io();
  const town = new window.Town($('#town'));
  if (/[?&]debug\b/.test(location.search)) window.__town = town; // tests/inspection only

  let state = null;
  let clockOffset = 0;
  let baseUrl = location.origin;
  let lastNarrationId = 0;
  let lastCineId = 0;
  let lastGlitchUntil = 0;
  let lastTickSecond = null;
  let qrFor = null;

  const PHASES = {
    accusation:'The accusation', defense:'The defense', emergencyIntro:'Emergency town vote',
    lobby: 'Waiting for players',
    draft: 'Choosing the roles',
    roleReveal: 'Check your phones!',
    night: 'Night {d}',
    dawn: 'Night {d}',
    morning: 'Day {d}',
    discussion: 'Day {d} · Discussion',
    voting: 'Day {d} · Voting',
    verdict: 'Day {d} · The Verdict',
    execution: 'Day {d} · The Verdict',
    gameover: 'Game over',
  };

  // ---------- prefs & session ----------
  // The narrator is subtitles only by default (voice: false); turn "Read narration aloud" on in ⚙️ to hear
  // it. Prefs saved before this default (no v2) start subtitles-only once too.
  const prefs = (() => {
    const base = { voice: false, sfx: true, music: true, voiceName: '', volVoice: 100, volMusic: 80, volSfx: 100, musicMix: 'mix', v2: true };
    try { const saved = JSON.parse(localStorage.getItem('mt.hostPrefs') || '{}'); if (!saved.v2) { saved.voice = false; saved.v2 = true; } return Object.assign(base, saved); } catch { return base; }
  })();
  const savePrefs = () => { try { localStorage.setItem('mt.hostPrefs', JSON.stringify(prefs)); } catch { /* ignore */ } };
  const getSession = () => { try { return JSON.parse(localStorage.getItem('mt.host') || 'null'); } catch { return null; } };
  const setSession = (s) => { try { localStorage.setItem('mt.host', JSON.stringify(s)); } catch { /* ignore */ } };
  SFX.enabled = prefs.sfx; SFX.musicOn = prefs.music; SFX.setVolume(prefs.volSfx / 100); SFX.setMusicVolume(prefs.volMusic / 100);
  // The soundtrack follows the game: each phase has a mood, played in the current world's song.
  // A cinematic scene (or the Judge's music choice) takes over while it runs.
  let state0Theme = null;
  // Peaceful days, suspicious (still upbeat) nights, a tense song for votes, a march at the gallows.
  const PHASE_MOOD = { lobby: 'lobby', draft: 'lobby', roleReveal: 'reveal', night: 'night', dawn: 'dawn', morning: 'day', discussion: 'day', accusation: 'vote', defense: 'vote', voting: 'vote', verdict: 'vote', execution: 'trial', gameover: 'triumph' };
  window.MT_PHASE_MOOD = () => (state ? PHASE_MOOD[state.phase] || 'day' : null);
  function phaseMusic(force) {
    if (!state) return;
    if (!force && town && town.cinema && (town.cinema.scene || town.cinema.judgeMood)) return;
    SFX.music(window.MT_PHASE_MOOD(), 110, state.theme);
  }
  window.addEventListener('pointerdown', () => setTimeout(() => phaseMusic(), 50)); // browsers start audio only after a tap or click

  fetch('/api/info').then((r) => r.json()).then((info) => { baseUrl = info.baseUrl; renderLobby(); }).catch(() => {});

  // ---------- connection ----------
  // The page opens on the title screen (Continue picks a saved town back up). It goes straight
  // back in after a reload, with ?resume (sent here by JustGameBox) or after a dropped connection.
  let firstConnect = true;
  socket.on('connect', () => {
    const s = getSession(), q = new URLSearchParams(location.search);
    const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    const straight = firstConnect ? q.has('resume') || !!(nav && nav.type === 'reload') : $('#title').hidden;
    firstConnect = false;
    if (q.has('resume')) history.replaceState(null, '', location.pathname);
    if (s && straight) socket.emit('host:resume', s, (r) => (r && r.ok ? enterGame() : showTitle()));
    else showTitle();
  });
  // Continue: the town saved on this screen.
  $('#title-continue').addEventListener('click', () => {
    const s = getSession(); if (!s) return showTitle();
    SFX.unlock();
    socket.emit('host:resume', s, (r) => {
      if (r && r.ok) return enterGame();
      setSession(null); showTitle(); toast('That town has closed. Start a new game.');
    });
  });
  $('#title-how-btn').addEventListener('click', () => { const h = $('#title-how'); h.hidden = !h.hidden; $('#title-how-btn').setAttribute('aria-expanded', String(!h.hidden)); });
  // For the JustGameBox bridge (mafia-box.js): the socket, the latest state and the toast.
  window.MT_HOST = { socket, state: () => state, toast: (m) => toast(m), session: () => getSession() };

  socket.on('host:state', (st) => {
    clockOffset = st.serverNow - Date.now();
    if (document.documentElement.dataset.theme !== st.theme) document.documentElement.dataset.theme = st.theme || ''; // themed menus (CSS)
    const phaseChanged = !state || state.phase !== st.phase;
    state = st;
    if (st.narratorMode === 'human' && speaking) stopSpeaking();
    if (phaseChanged || !state0Theme || state0Theme !== st.theme) { state0Theme = st.theme; phaseMusic(); }
    const g = st.governance;
    $('#judge-announcement').hidden = !(g && g.announcement);
    $('#judge-announcement').textContent = g && g.announcement || '';
    const p = st.presentation || {};
    if (p.glitchUntil && p.glitchUntil !== lastGlitchUntil) SFX.play('glitch');
    lastGlitchUntil = p.glitchUntil || 0;
    $('#hud-harmony').hidden = !((st.composition || {}).conductor);
    $('#hud-harmony').textContent = `Harmony: ${p.harmony || 0} objectives · ${p.harmonyGoal || 2} per blessing`;
    $('#go-town').textContent = st.townName;
    town.applyState(st);
    if (st.cinematic && st.cinematic.id !== lastCineId) {
      lastCineId = st.cinematic.id;
      town.playCinematic(st.cinematic);
    }
    if (st.narration && st.narration.id !== lastNarrationId) {
      lastNarrationId = st.narration.id;
      showNarration(st.narration);
    }
    if (st.phase === 'lobby' || (st.narratorMode === 'human' && !(st.narration && st.narration.custom))) { if (st.phase === 'lobby') lastNarrationId = 0; if (!st.narration) $('#narration').hidden = true; }
    if (phaseChanged) lastTickSecond = null;
    renderHud();
    renderLobby();
    renderGameOver();
    renderDrawer();
    draftTv.render(st); // the role draft overlay (deck, card vote, deal)
    renderUnlock(st);
    renderCredits(st);
  });

  // Game over → "You just unlocked!" (after the victory celebration). One card at a time:
  // it floats up face down, flips to show the new role, then flies into the deck, which
  // counts up. Every new card then lines up below, and Play again lights up.
  // The new roles join the deck from the next game. Shown once per unlock.
  const VICTORY_MS = 11000; // the victory scenes run ~9.5–10.6 s
  let unlockShown = 0, unlockTimers = [];
  const later = (ms, fn) => unlockTimers.push(setTimeout(fn, ms));
  function renderUnlock(st) {
    const u = st.unlock, box = $('#unlock');
    if (!u || st.phase !== 'gameover') { box.hidden = true; return; }
    if (unlockShown === u.id) return;
    unlockShown = u.id;
    unlockTimers.forEach(clearTimeout); unlockTimers = [];
    later(VICTORY_MS, () => {
      if (!state || state.phase !== 'gameover') return;
      const roles = u.roles, beat = roles.length > 8 ? 1700 : roles.length > 4 ? 2100 : 2600; // big jumps go a bit quicker; each card is readable for ≥1 s
      $('#unlock-sub').textContent = `Tier ${u.tier} of ${u.maxTier} · ${roles.length} new role${roles.length === 1 ? '' : 's'} for your deck`;
      $('#unlock-name').textContent = '';
      const spot = $('#unlock-spot'), deck = $('#unlock-deck'), list = $('#unlock-cards'), count = $('#unlock-count');
      spot.innerHTML = ''; list.innerHTML = '';
      list.style.setProperty('--cw', `min(130px, ${Math.floor(88 / Math.max(5, roles.length))}vw)`);
      let n = u.deckBefore || 0; count.textContent = n;
      $('#unlock-actions').classList.remove('ready');
      box.classList.remove('done'); box.hidden = false; SFX.play('saved');
      roles.forEach((k, i) => {
        const t0 = 900 + i * beat;
        later(t0, () => { // float up, face down
          spot.innerHTML = '';
          const c = MT_DRAFT.cardEl(k, st.theme, { full: false }); c.classList.add('unlock-card'); spot.appendChild(c);
        });
        later(t0 + 450, () => { // flip
          const c = spot.querySelector('.dcard'); if (!c) return;
          c.classList.add('up'); SFX.play('flip');
          $('#unlock-name').textContent = `${(ROLES[k] || {}).emoji || ''} ${MT_THEMES.roleName(st.theme, k, (ROLES[k] || {}).name || k)}`;
        });
        later(t0 + beat - 500, () => { // into the deck
          const c = spot.querySelector('.dcard'); if (!c) return;
          c.classList.add('to-deck');
          deck.classList.remove('bump'); void deck.offsetWidth; deck.classList.add('bump');
          count.textContent = ++n;
          const mini = MT_DRAFT.cardEl(k, st.theme, { full: false, up: true }); mini.classList.add('unlock-mini'); list.appendChild(mini);
        });
      });
      later(900 + roles.length * beat, () => { // all in: Play again
        spot.innerHTML = ''; $('#unlock-name').textContent = 'They’re in the deck. Ready for the next game?';
        box.classList.add('done'); $('#unlock-actions').classList.add('ready'); SFX.play('saved');
      });
    });
  }
  $('#unlock-again').addEventListener('click', () => { $('#unlock').hidden = true; act('lobby'); });
  $('#unlock-close').addEventListener('click', () => { $('#unlock').hidden = true; });
  const draftTv = MT_DRAFT.TV($('#draft'));

  // ---------- game over: highlight replays, then the movie credits ----------
  // Starts once per game, after the victory scene (and the unlock reveal, if any).
  let creditsFor = null, creditsTimer = null, replaying = false;
  function renderCredits(st) {
    if (st.phase !== 'gameover' || !st.credits) { if (st.phase !== 'gameover') { $('#credits').hidden = true; $('#replay-banner').hidden = true; creditsFor = null; clearTimeout(creditsTimer); } return; }
    const key = st.credits.title + st.credits.cast.map((c) => c.id).join();
    if (creditsFor === key) return;
    creditsFor = key; clearTimeout(creditsTimer);
    const roles = st.unlock ? st.unlock.roles.length : 0, beat = roles > 8 ? 1700 : roles > 4 ? 2100 : 2600;
    const delay = VICTORY_MS + (roles ? 900 + roles * beat + 5000 : 1500);
    creditsTimer = setTimeout(() => playHighlights(st.credits), delay);
  }
  function playHighlights(cr) {
    if (!state || state.phase !== 'gameover') return;
    $('#unlock').hidden = true;
    const list = (cr.highlights || []).filter((h) => town.chars.get(h.targetId));
    const next = (i) => {
      if (!state || state.phase !== 'gameover') return;
      if (i >= list.length || !town.cinema) { $('#replay-banner').hidden = true; replaying = false; rollCredits(cr); return; }
      const h = list[i]; replaying = true; renderGameOver();
      $('#replay-title').textContent = h.title; $('#replay-banner').hidden = false;
      town.cinema.play('murder', { victimId: h.targetId, outcome: h.type === 'saved' ? 'protected' : 'kill' }, {});
      const wait = () => { if (town.cinema && town.cinema.active) setTimeout(wait, 400); else next(i + 1); };
      setTimeout(wait, 1500);
    };
    next(0);
  }
  function rollCredits(cr) {
    if (!state || state.phase !== 'gameover') return;
    const esc2 = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const roll = $('#cr-roll');
    roll.innerHTML = `<p class="cr-pre">${esc2(cr.town)} presents</p><h1 class="cr-title">${esc2(cr.title)}</h1>
      <h2>The Cast</h2><div class="cr-cast">${cr.cast.map((c) => `<div class="cr-actor team-${c.team}${c.alive ? '' : ' fallen'}"><canvas data-cr-av="${esc2(c.id)}" width="120" height="150"></canvas><div><b>${esc2(c.name)}</b><span class="cr-role">as the ${esc2(c.roleName)}</span><span class="cr-fate">${c.alive ? '✓ ' : '✝ '}${esc2(c.fate)}</span></div></div>`).join('')}</div>
      ${cr.awards.length ? `<h2>Awards</h2><div class="cr-awards">${cr.awards.map((a) => `<div class="cr-award"><span class="cr-trophy">${a.emoji}</span><b>${esc2(a.label)}</b><span>${esc2(a.name)}</span><small>${esc2(a.detail)}</small></div>`).join('')}</div>` : ''}
      <h2>By the numbers</h2><ul class="cr-stats">${cr.stats.map((s) => `<li>${esc2(s)}</li>`).join('')}</ul>
      <p class="cr-end">Thanks for playing</p>`;
    roll.querySelectorAll('[data-cr-av]').forEach((cv) => {
      const c = cr.cast.find((x) => x.id === cv.dataset.crAv); if (!c) return;
      const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
      MTArt.drawCharacter(g, 60, 140, c.avatar, { scale: 1.6, t: 0, theme: state.theme, expression: c.alive ? undefined : 'sad' });
    });
    $('#credits').hidden = false; renderGameOver();
    roll.style.animation = 'none'; void roll.offsetHeight;
    const secs = Math.max(30, Math.round(roll.scrollHeight / 55));
    roll.style.animation = `crRoll ${secs}s linear forwards`;
    SFX.music('triumph', 110, state.theme);
  }
  $('#cr-skip').addEventListener('click', () => { $('#credits').hidden = true; renderGameOver(); });
  $('#cr-again').addEventListener('click', () => { $('#credits').hidden = true; act('lobby'); });

  socket.on('host:haunt', (evt) => town.haunt(evt));
  socket.on('host:chill', (evt) => town.chill(evt));
  socket.on('host:react', (r) => town.react(r.playerId, r.emoji));

  // Judge scene controls (presentation only).
  const houseOfPlayer = (house) => (house == null ? undefined : house);
  socket.on('host:scene', (m) => {
    if (!town.cinema) return;
    const owner = m.house != null ? town.ownerOf(m.house) : null;
    town.cinema.play(m.scene, { house: houseOfPlayer(m.house), victimId: owner ? owner.id : undefined, outcome: m.outcome, title: m.scene === 'introduction' ? state.townName : m.title || 'The End', mood: 'triumph' }, { manual: true });
  });
  socket.on('host:camera', (m) => {
    if (town.cinema && town.cinema.active) return; // a scene is driving the camera
    if (m.spot) town.focusSpot(m.spot, 1.6);
    else town.focusHouse(m.house, 1.6, m.zoom);
  });
  socket.on('host:music', (m) => { if (town.cinema) town.cinema.judgeMood = m.mood; SFX.music(m.mood, town.cinema ? town.cinema.kit().root : 110, town.themeId); });
  socket.on('host:stop', () => { if (town.cinema) town.cinema.stop(); town.focusSpot('overview', 1.2); });
  socket.on('host:narration', (m) => { if (m.skip) { stopSpeaking(); $('#narration').hidden = true; } });

  function showTitle() {
    const s = getSession();
    $('#title-continue').hidden = !s; $('#title-code').textContent = s ? s.code : '';
    $('#title').hidden = false;
    $('#hud').hidden = true;
    $('#lobby').hidden = true;
  }

  function enterGame() {
    $('#title').hidden = true;
    $('#hud').hidden = false;
  }

  // Create a town. If the server doesn't answer (it's down, or an online server is still
  // waking up), say so instead of doing nothing.
  $('#create').addEventListener('click', () => {
    SFX.unlock();
    const btn = $('#create'), label = btn.textContent;
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = socket.connected ? 'Creating…' : 'Connecting…';
    socket.timeout(30000).emit('host:create', {}, (err, r) => {
      btn.disabled = false; btn.textContent = label;
      if (err) return toast('Can’t reach the game server. If this is the online version, it may still be waking up: wait a minute and try again.');
      if (!r || !r.ok) return toast('Could not create a room.');
      setSession({ code: r.code, hostKey: r.hostKey });
      enterGame();
    });
  });

  // Browsers need a user gesture before audio can play.
  window.addEventListener('pointerdown', () => SFX.unlock(), { once: true });

  function act(type, extra = {}) {
    if (displayOnly()) return toast('Use the selected Judge’s private console to control this game.');
    socket.emit('host:action', { type, ...extra }, (r) => { if (r && r.ok === false && r.error) toast(r.error); });
  }

  // ---------- narration ----------
  // At the gallows the narrator (voice and subtitle) waits for the moment of death, so the
  // role is revealed when the body drops, not while the gallows is still being set up.
  const DEATH_REVEAL_KEYS = ['eliminated', 'swapped', 'executionerSave', 'jesterLaughs', 'jesterWin'];
  let heldNarration = null, heldTimer = null;
  window.MT_NARRATION_RELEASE = () => {
    if (!heldNarration) return;
    const n = heldNarration; heldNarration = null; clearTimeout(heldTimer);
    showNarration(n, true);
  };
  function showNarration(n, released) {
    const execScene = state && state.phase === 'execution' && state.cinematic && state.cinematic.type === 'execution' && !state.settings.skipCinematics;
    if (!released && execScene && DEATH_REVEAL_KEYS.includes(n.key)) {
      if (heldNarration) window.MT_NARRATION_RELEASE();
      heldNarration = n; clearTimeout(heldTimer);
      heldTimer = setTimeout(window.MT_NARRATION_RELEASE, 26000); // never lose a line if the scene is skipped
      return;
    }
    if (!released && heldNarration && n.key !== heldNarration.key) window.MT_NARRATION_RELEASE(); // a new line: say the held one first
    const box = $('#narration');
    const el = $('#narration-text');
    box.hidden = false;
    el.textContent = n.text;
    el.classList.remove('enter');
    void el.offsetWidth;
    el.classList.add('enter');
    // Big moments land with the music: a deep hit on deaths and verdicts, a swell for a win.
    if (/^(kill|multiKill|eliminated|hhStrike|hhExecute|crafterStrike)/.test(n.key || '')) SFX.play('boom');
    else if (/Win$/.test(n.key || '')) SFX.play('swell');
    else if (n.key === 'jesterLaughs') SFX.play('laugh');
    else if (n.key === 'judgeKill') SFX.play('boom');
    else if (n.key === 'revive') SFX.play('saved');
    speak(n.text, n.say);
  }

  // ---------- the narrator's voice ----------
  // Browsers ship very different voices. The "Natural"/"Online"/"Neural" ones (Microsoft Edge
  // has many, free) sound human; old desktop voices sound robotic. We pick the most natural
  // English voice, matching each world's accent where we can, and keep pitch and speed close
  // to normal (bending them is what makes a voice sound robotic). The Host controls panel
  // lets you pick a voice by hand.
  const VOICES = {
    classic: { accent: /en-GB/i, like: /ryan|thomas|george|daniel|male/i, rate: 0.97 },
    noir: { accent: /en-US/i, like: /guy|davis|christopher|eric|male/i, rate: 0.93 },
    tabletop: { accent: /en-GB/i, like: /ryan|thomas|george|male/i, rate: 0.98 },
    space: { accent: /en-US/i, like: /aria|jenny|ava|female/i, rate: 1.02 },
    fantasy: { accent: /en-GB/i, like: /sonia|libby|maisie|female/i, rate: 0.96 },
    dragons: { accent: /en-GB/i, like: /ryan|thomas|male/i, rate: 0.94 },
    dungeon: { accent: /en-GB/i, like: /thomas|ryan|male/i, rate: 0.94 },
    spies: { accent: /en-GB/i, like: /ryan|thomas|male/i, rate: 1.0 },
    fbi: { accent: /en-US/i, like: /guy|andrew|christopher|male/i, rate: 1.0 },
    snow: { accent: /en-(GB|IE|AU)/i, like: /libby|sonia|emily|female/i, rate: 0.97 },
    blocky: { accent: /en-US/i, like: /ana|jenny|aria/i, rate: 1.04 },
    realistic: { accent: /en-US/i, like: /andrew|brian|ava|emma|jenny|aria/i, rate: 0.98 },
  };
  const natural = (v) => /natural|neural|online/i.test(v.name);
  const robotic = (v) => /^Microsoft (David|Zira|Mark|Hazel|George|Susan)( Desktop)?\b/i.test(v.name) && !natural(v);
  function allVoices() { return window.speechSynthesis ? speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)) : []; }
  function voiceFor(theme) {
    const p = VOICES[theme] || VOICES.classic, vs = allVoices();
    const chosen = prefs.voiceName && vs.find((v) => v.name === prefs.voiceName);
    if (chosen) return { v: chosen, rate: 1 };
    const score = (v) => (natural(v) ? 100 : 0) + (/google/i.test(v.name) ? 40 : 0) - (robotic(v) ? 30 : 0) + (p.accent.test(v.lang) ? 12 : 0) + (p.like.test(v.name) ? 8 : 0) + (v.localService ? 0 : 2);
    const v = vs.slice().sort((a, b) => score(b) - score(a))[0] || null;
    return { v, rate: p.rate };
  }
  function fillVoices() {
    const sel = $('#pref-voice-name'); if (!sel) return;
    const vs = allVoices().sort((a, b) => (natural(b) - natural(a)) || a.name.localeCompare(b.name));
    sel.innerHTML = '<option value="">🎙️ Recorded narrator (natural, recommended)</option>' + vs.map((v) => `<option value="${v.name.replace(/"/g, '&quot;')}">${natural(v) ? '★ ' : ''}${v.name.replace(/</g, '&lt;')}</option>`).join('');
    sel.value = vs.some((v) => v.name === prefs.voiceName) ? prefs.voiceName : '';
    $('#voice-tip').textContent = !sel.value ? 'The recorded narrator has a voice for every world. Pick a browser voice instead to hear player names read out (★ = more natural).' : vs.some((v) => natural(v) || /google/i.test(v.name)) ? '★ = natural-sounding voice. Microsoft Edge has the most natural ones.'
      : 'This browser only has robotic voices. For a natural narrator, open the game in Microsoft Edge (free “Natural” voices), or Chrome for its Google voices.';
  }
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = fillVoices;
  setTimeout(fillVoices, 300);

  // Lines are queued and read in full: a new line waits for the current one instead of
  // cutting it off. Long sentences are split (some browsers stop after ~15 seconds), and a
  // watchdog moves on if the browser never reports that it finished.
  //
  // The recorded narrator: every static narrator line is a pre-rendered clip in /audio/voice
  // (tools/voice-gen.js, `npm run voices`), one natural voice per world. The server sends each
  // line's spoken form (`say`: no player names or numbers, public/shared/narration-say.js); the
  // screen still shows the full line. The browser's own voice is the last resort: it reads a line
  // with no clips at all (a Judge's typed line), or everything when a browser voice is picked by
  // hand in Host controls.
  let speakToken = 0, speakQueue = [], speaking = false, curAudio = null;
  const clipsReady = (window.fetch ? fetch('/audio/voice/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null))
    .catch(() => null).then((m) => (m && m.clips ? m : { clips: {} }));
  let clipManifest = null; clipsReady.then((m) => { clipManifest = m; });
  const recorded = () => !prefs.voiceName && !!window.MT_SAY;
  function clipFor(text) {
    const S = window.MT_SAY; if (!S || !clipManifest) return null;
    const h = S.keyOf(text, S.voiceFor(state && state.theme)), c = clipManifest.clips[h];
    return c ? { url: '/audio/voice/' + c.g + '/' + h + '.webm', ms: c.ms } : null;
  }
  const voiceVol = () => Math.max(0, Math.min(1, (prefs.volVoice == null ? 100 : prefs.volVoice) / 100));
  window.addEventListener('mt-caption', (e) => { const d = e.detail; if (d && typeof d === 'object') speak(d.text, d.say); else speak(d); });
  function stopSpeaking() {
    speakToken++; speakQueue = []; speaking = false;
    if (window.speechSynthesis) speechSynthesis.cancel();
    if (curAudio) { try { curAudio.pause(); curAudio.removeAttribute('src'); } catch { /* gone */ } curAudio = null; }
    SFX.duck(false);
  }
  const browserParts = (text) => (String(text).replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '').match(/[^.!?…]+[.!?…]*["”’)]*\s*/g) || [String(text)])
    .flatMap((s) => s.length > 180 ? s.split(/(?<=[,;:])\s+/) : [s]).map((s) => s.trim()).filter(Boolean);
  // speak(text, say): say = the line's spoken clips (from the server or a cutscene caption).
  function speak(text, say) {
    if (state && state.narratorMode === 'human') return;
    if (!prefs.voice || !text) return;
    speakQueue.push({ text: String(text), say: Array.isArray(say) ? say.filter(Boolean) : null });
    while (speakQueue.length > 3) speakQueue.shift(); // far behind: skip the oldest lines, never the current one
    if (!speaking) nextLine();
  }
  // A queued line -> parts: { clip, t } (recorded) or { t } (browser voice).
  function partsOf(item) {
    if (recorded() && item.say && item.say.length) {
      const parts = item.say.map((t) => { const c = clipFor(t); return c ? { clip: c, t } : { t }; });
      if (parts.some((p) => p.clip)) return parts; // a single missing clip is read by the browser voice
    }
    return window.speechSynthesis ? browserParts(item.text).map((t) => ({ t })) : [];
  }
  function nextLine() {
    const item = speakQueue.shift();
    if (!item) { speaking = false; SFX.duck(false); return; }
    speaking = true; SFX.duck(true);
    const token = speakToken;
    // The very first line may wait (briefly) for the clip list.
    Promise.race([clipsReady, new Promise((r) => setTimeout(r, 1500))]).then(() => { if (token === speakToken) playParts(partsOf(item), token); });
  }
  function playParts(parts, token) {
    const style = state && state.settings.narratorStyle, { v: voice, rate } = voiceFor(state && state.theme);
    const say = (i) => {
      if (token !== speakToken) return;
      if (i >= parts.length) { setTimeout(() => { if (token === speakToken) nextLine(); }, 450); return; }
      const p = parts[i];
      let done = false, guard = 0;
      const go = () => { if (done) return; done = true; clearTimeout(guard); if (curAudio && curAudio === p.a) curAudio = null; setTimeout(() => say(i + 1), p.clip ? 250 : /[.…!?]["”’)]*$/.test(p.t) ? 380 : 180); };
      if (p.clip) {
        const a = p.a = new Audio(p.clip.url); a.volume = voiceVol(); curAudio = a;
        guard = setTimeout(go, p.clip.ms + 2500); // never stuck on a clip that does not report its end
        a.onended = go; a.onerror = go;
        a.play().catch(go);
        return;
      }
      if (!window.speechSynthesis) { go(); return; }
      const u = new SpeechSynthesisUtterance(p.t);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = rate * (style === 'comedy' ? 1.06 : 1); u.pitch = 1; u.volume = voiceVol();
      guard = setTimeout(go, 2500 + p.t.length * 95 / u.rate);
      u.onend = go; u.onerror = go;
      speechSynthesis.speak(u);
    };
    say(0);
  }

  // ---------- HUD ----------
  function remainingMs() {
    if (!state) return null;
    if (state.paused) return state.remainingMs;
    if (!state.endsAt) return null;
    return Math.max(0, state.endsAt - (Date.now() + clockOffset));
  }

  function renderHud() {
    if (!state) return;
    $('#hud-town').textContent = state.townName;
    $('#hud-phase').textContent = (PHASES[state.phase] || state.phase).replace('{d}', state.day);
    // New player help: one plain line about what everyone should be doing now.
    const helpLine = window.MT_HELP && MT_HELP.tvLine(state);
    $('#hud-help').hidden = !helpLine; $('#hud-help').textContent = helpLine || '';
    const how = $('#lobby-how');
    how.hidden = !state.help;
    if (state.help && !how.children.length) how.innerHTML = MT_HELP.LOBBY_STEPS.map((s) => `<li>${s}</li>`).join('');
    const active = state.players.filter((p) => !p.spectator);
    const alive = active.filter((p) => p.alive && !p.left).length;
    const dead = active.length - alive;
    $('#hud-counts').textContent = state.phase === 'lobby' ? `👥 ${active.length}` : `🧍 ${alive} alive${dead ? ` · 👻 ${dead}` : ''}`;

    const comp = state.composition;
    const showComp = comp && state.phase !== 'lobby';
    $('#composition').hidden = !showComp;
    if (showComp) {
      $('#composition').textContent = RR.ROLE_ORDER.filter((r) => comp[r])
        .map((r) => `${ROLES[r].emoji} ${comp[r] > 1 || ['mafia', 'villager'].includes(r) ? comp[r] + ' ' : ''}${MT_THEMES.roleName(state.theme, r, ROLES[r].name)}${comp[r] > 1 && r !== 'mafia' && !(MT_THEMES.THEMES[state.theme] || {}).roleNames ? 's' : ''}`)
        .join('  ·  ');
    }
    $('#btn-pause').textContent = state.paused ? '▶ Resume' : '⏸ Pause';
    updateTimer();
    placeComposition();
  }
  // The roles in play sit just under the day/night heading (and its help lines), never behind them.
  function placeComposition() {
    const c = $('#composition'), h = $('#hud-left'); if (!c || !h || c.hidden) return;
    requestAnimationFrame(() => { const b = h.getBoundingClientRect().bottom; c.style.top = Math.max(92, Math.round(b + 14)) + 'px'; });
  }
  window.addEventListener('resize', () => placeComposition());
  if (window.ResizeObserver && $('#hud-left')) new ResizeObserver(() => placeComposition()).observe($('#hud-left'));

  function updateTimer() {
    const el = $('#hud-timer');
    if (!state) return;
    const timed = ['roleReveal', 'night', 'discussion', 'voting', 'accusation', 'defense', 'emergencyIntro'].includes(state.phase);
    if (state.paused) { el.hidden = false; el.textContent = '⏸ Paused'; el.classList.remove('urgent'); return; }
    const ms = remainingMs();
    if (!timed || ms == null) {
      el.hidden = !(timed && !state.settings.autoAdvance && state.phase !== 'night');
      if (!el.hidden) { el.textContent = state.phase === 'voting' ? 'Voting open' : 'Judge: press N'; el.classList.remove('urgent'); }
      return;
    }
    const s = Math.ceil(ms / 1000);
    el.hidden = false;
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const urgent = s <= 10 && state.phase !== 'night';
    el.classList.toggle('urgent', urgent);
    if (urgent && s > 0 && s !== lastTickSecond) { lastTickSecond = s; SFX.play('tick'); }
  }
  setInterval(updateTimer, 200);

  // ---------- lobby ----------
  // One code for the night: a town reached from a JustGameBox room shows that room's code (the
  // one everybody already scanned); /j/CODE sends a phone to wherever the group is playing now.
  let boxCode = null;
  socket.on('host:boxLink', (info) => { const c = (info && info.box) || null; if (c !== boxCode) { boxCode = c; renderLobby(); } });
  const joinCode = () => boxCode || (state ? state.code : '');
  function joinUrl() {
    const base = (state && state.joinBase) || baseUrl;
    return `${base}/j/${joinCode()}`;
  }

  function renderLobby() {
    if (!state) return;
    const show = state.phase === 'lobby';
    $('#lobby').hidden = !show;
    if (!show) { $('#attract').hidden = true; return; }
    $('#attract').hidden = state.players.length > 0; // empty lobby: the title over a slow flyover
    $('#attract-title').textContent = state.townName || 'Mafia Town';
    const hof = state.hallOfFame || [];
    $('#hof').hidden = !hof.length;
    if (hof.length) $('#hof').innerHTML = `<h3>🏛 Hall of Fame</h3><ol>${hof.map((h, i) => `<li><span>${['🥇', '🥈', '🥉'][i] || '·'} <b>${h.name.replace(/[<>&]/g, '')}</b>${h.title ? ` <small>${h.title}</small>` : ''}</span><span>${h.wins}W · ${h.games}G${h.mvps ? ` · 🏆${h.mvps}` : ''}</span></li>`).join('')}</ol>`;
    const url = joinUrl();
    if (qrFor !== url) { qrFor = url; $('#qr').src = `/api/qr?text=${encodeURIComponent(url)}`; }
    $('#room-code').textContent = joinCode();
    $('#join-url').textContent = url.replace(/^https?:\/\//, '');
    const n = state.players.filter((p) => !p.spectator && !p.left).length;
    const need = state.minPlayers - n;
    $('#lobby-count').textContent = need > 0 ? `${n} joined · need ${need} more` : `${n} player${n === 1 ? '' : 's'} ready`;
    $('#lobby-start').disabled = displayOnly() || need > 0 || !!state.setupError;
    $('#lobby-bots').disabled = displayOnly();
    $('#lobby-error').textContent = need > 0 ? '' : state.setupError || '';
  }

  $('#lobby-start').addEventListener('click', () => { SFX.unlock(); act('start'); });
  $('#lobby-bots').addEventListener('click', () => act('addBots', { count: 5 }));

  // ---------- graphics: HD (sharp) or Retro (chunky low-res + palette filter) ----------
  {
    const get = () => { try { return localStorage.getItem('mt.gfx') === 'retro' ? 'retro' : 'hd'; } catch { return 'hd'; } };
    const btn = $('#btn-gfx');
    if (btn) {
      btn.textContent = `🎨 Graphics: ${get() === 'retro' ? 'Retro' : 'HD'}`;
      btn.addEventListener('click', () => { try { localStorage.setItem('mt.gfx', get() === 'retro' ? 'hd' : 'retro'); } catch { /* private mode */ } location.reload(); });
    }
  }

  // ---------- game over ----------
  // The panel waits for the victory celebration to finish, so it doesn't cover the square.
  let goRetry = null;
  function renderGameOver() {
    const celebrating = (town.cinema && town.cinema.scene && /^victory/.test(town.cinema.scene.id)) || replaying || !$('#credits').hidden; // victory, replays and credits own the screen
    if (celebrating && state.phase === 'gameover') { clearTimeout(goRetry); goRetry = setTimeout(renderGameOver, 400); }
    const show = state.phase === 'gameover' && state.winner && !celebrating;
    $('#gameover').hidden = !show;
    if (state.phase !== 'gameover') $('#rundown').hidden = true;
    if (!show) return;
    const t = $('#go-title');
    const W = RR.WINNERS[state.winner] || RR.WINNERS.draw;
    const themedTeam = state.winner === 'mafia' ? MT_THEMES.teamName(state.theme, 'mafia', W.name) : W.name;
    t.textContent = state.winner === 'draw' ? '🤝 A Draw!' : `${W.emoji} ${themedTeam} ${state.winner === 'mafia' && themedTeam === W.name ? 'Win' : 'Wins'}!`;
    t.className = state.winner === 'town' ? 'town' : 'mafia';
    const evil = state.players.filter((p) => p.role && ROLES[p.role] && ROLES[p.role].team !== 'town')
      .map((p) => `${ROLES[p.role].emoji} ${p.name}${MT_THEMES.THEMES[state.theme] && MT_THEMES.THEMES[state.theme].roleNames ? ` (${MT_THEMES.roleName(state.theme, p.role, ROLES[p.role].name)})` : ''}`);
    $('#go-sub').textContent = (evil.length ? `Not on the town's side: ${evil.join(', ')}` : '') + (state.campaign ? `  ·  📖 Chapter ${state.campaign.chapter}/${state.campaign.total}: Town ${state.campaign.town} – Mafia ${state.campaign.mafia}${state.campaign.done ? ' (final)' : ''}` : '');
  }
  $('#go-again').addEventListener('click', () => act('lobby'));
  // Optional after-game story (only shown when someone clicks it).
  const showRundown = (rd) => { $('#rd-headline').textContent = `Rundown · ${rd.headline}`; $('#rd-body').innerHTML = MT_RUNDOWN.html(rd); $('#rd-body').scrollTop = 0; $('#rundown').hidden = false; };
  $('#go-rundown').addEventListener('click', () => socket.emit('room:rundown', {}, (r) => {
    if (!r || !r.ok) return toast((r && r.error) || 'The rundown is not available.');
    showRundown(r.rundown);
  }));
  socket.on('host:rundown', (m) => { if (m && m.show && m.rundown) showRundown(m.rundown); else $('#rundown').hidden = true; });
  $('#rd-close').addEventListener('click', () => { $('#rundown').hidden = true; });

  // ---------- drawer ----------
  const drawer = $('#drawer');
  const toggleDrawer = (open) => { drawer.classList.toggle('closed', open === undefined ? !drawer.classList.contains('closed') : !open); renderDrawer(); };
  $('#gear').addEventListener('click', () => toggleDrawer());
  $('#drawer-close').addEventListener('click', () => toggleDrawer(false));

  drawer.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'lobby' && state && !['lobby', 'gameover'].includes(state.phase) && !confirmInline(b)) return;
    act(a, a === 'extend' ? { seconds: 30 } : {});
  }));
  // Open the Judge console signed in to THIS town (code and key in the link, never stale ones).
  $('#judge-open').addEventListener('click', () => { const s = getSession(); window.open(s ? `/judge#${s.code}.${s.hostKey}` : '/judge', 'mafia-judge'); });
  // The room code and host key, for typing into a Judge console on another device.
  $('#judge-key-btn').addEventListener('click', (e) => {
    const box = $('#judge-key'), s = getSession();
    if (!box.hidden) { box.hidden = true; e.target.textContent = '🔑 Show host key'; return; }
    if (!e.target.dataset.armed) { e.target.dataset.armed = '1'; e.target.textContent = 'Secret! Click again'; setTimeout(() => { delete e.target.dataset.armed; if (box.hidden) e.target.textContent = '🔑 Show host key'; }, 3000); return; }
    delete e.target.dataset.armed;
    if (!s) { toast('Create a town first.'); return; }
    $('#judge-key-code').textContent = s.code; $('#judge-key-value').textContent = s.hostKey;
    box.hidden = false; e.target.textContent = 'Hide host key';
  });
  $('#judge-key-copy').addEventListener('click', () => { const s = getSession(); if (!s) return; const txt = s.hostKey; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Host key copied.'), () => toast('Select the key and copy it.')); });
  $('#judge-qr-btn').addEventListener('click', (e) => {
    const img = $('#judge-qr');
    if (!img.hidden) { img.hidden = true; e.target.textContent = 'Phone QR'; return; }
    if (!e.target.dataset.armed) { e.target.dataset.armed = '1'; e.target.textContent = 'Secret! Click again'; setTimeout(() => { delete e.target.dataset.armed; if (img.hidden) e.target.textContent = 'Phone QR'; }, 3000); return; }
    delete e.target.dataset.armed;
    const s = getSession();
    if (!s) return;
    const base = (state && state.joinBase) || baseUrl;
    img.src = `/api/qr?text=${encodeURIComponent(`${base}/judge#${s.code}.${s.hostKey}`)}`;
    img.hidden = false;
    e.target.textContent = 'Hide QR';
  });
  $('#btn-pause').addEventListener('click', () => act(state && state.paused ? 'resume' : 'pause'));
  // Always available on the big screen, even with a Judge (or a stuck game): two clicks each.
  const twoClick = (btn, armedText, fn) => btn.addEventListener('click', () => {
    if (!btn.dataset.armed) { btn.dataset.armed = btn.textContent; btn.textContent = armedText; setTimeout(() => { if (btn.dataset.armed) { btn.textContent = btn.dataset.armed; delete btn.dataset.armed; } }, 3000); return; }
    btn.textContent = btn.dataset.armed; delete btn.dataset.armed; fn();
  });
  twoClick($('#btn-reclaim'), 'Click again: end game, remove Judge', () => socket.emit('host:reclaim', {}, (r) => { if (!r || !r.ok) toast((r && r.error) || 'Could not take back control.'); else toast('This screen runs the room again. Back in the lobby.'); }));
  twoClick($('#btn-newtown'), 'Click again: new town, new code', () => socket.timeout(30000).emit('host:create', {}, (err, r) => {
    if (err || !r || !r.ok) return toast('Can’t reach the game server. Wait a moment and try again.');
    setSession({ code: r.code, hostKey: r.hostKey }); enterGame(); toggleDrawer(false); toast(`New town! Players join with code ${r.code}.`);
  }));
  $('#btn-full').addEventListener('click', toggleFullscreen);

  // Two-click confirm without using blocking browser dialogs.
  function confirmInline(btn) {
    if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = '⟲ Back to lobby'; return true; }
    btn.dataset.armed = '1';
    btn.textContent = 'Click again to end game';
    setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = '⟲ Back to lobby'; } }, 3000);
    return false;
  }


  $('#pref-voice').checked = prefs.voice;
  $('#pref-sfx').checked = prefs.sfx;
  $('#pref-voice').addEventListener('change', (e) => { prefs.voice = e.target.checked; savePrefs(); if (!prefs.voice) stopSpeaking(); });
  $('#pref-music').checked = prefs.music;
  // Your own music (my-music/ folder on the server), mixed with the composed soundtrack.
  const MOOD_NAMES = { lobby: 'lobby', day: 'day', night: 'night', dawn: 'dawn', reveal: 'reveal', vote: 'vote', trial: 'gallows', suspense: 'murder', eerie: 'ghosts', triumph: 'victory' };
  function myMusicInfo() {
    const M = window.MT_MUSIC; if (!M) return;
    const s = M.customSummary(), now = M.nowPlaying();
    $('#my-music-info').textContent = s.total
      ? `Your music: ${s.total} song${s.total === 1 ? '' : 's'} (${Object.entries(s.by).map(([k, n]) => `${MOOD_NAMES[k] || k} ${n}`).join(', ')}).${s.failed.length ? ` Can't play: ${s.failed.join(', ')}.` : ''}${now && now.mine ? ` Now playing: ${now.name}.` : ''}`
      : 'Your music: none yet. Add songs to the my-music folder (see my-music/README.md).';
  }
  $('#pref-music-mix').value = prefs.musicMix || 'mix';
  $('#pref-music-mix').addEventListener('change', (e) => { prefs.musicMix = e.target.value; savePrefs(); if (window.MT_MUSIC) window.MT_MUSIC.setCustom(window.MT_MUSIC_LIST || [], prefs.musicMix); myMusicInfo(); });
  fetch('/api/music').then((r) => r.json()).then((d) => { window.MT_MUSIC_LIST = d.tracks || []; if (window.MT_MUSIC) window.MT_MUSIC.setCustom(window.MT_MUSIC_LIST, prefs.musicMix || 'mix'); myMusicInfo(); }).catch(() => {});
  setInterval(myMusicInfo, 5000);
  // Volume sliders (saved on this screen).
  for (const [id, key, apply] of [['vol-voice', 'volVoice', () => {}], ['vol-music', 'volMusic', (v) => SFX.setMusicVolume(v / 100)], ['vol-sfx', 'volSfx', (v) => SFX.setVolume(v / 100)]]) {
    const el = $('#' + id), outEl = $('#' + id + '-out');
    el.value = prefs[key]; outEl.textContent = prefs[key] + '%';
    el.addEventListener('input', () => { prefs[key] = Number(el.value); outEl.textContent = el.value + '%'; apply(prefs[key]); savePrefs(); });
  }
  $('#vol-voice').addEventListener('change', () => { stopSpeaking(); speak('This is how loud I will be.', ['This is how loud I will be.']); });
  $('#vol-sfx').addEventListener('change', () => SFX.play('vote'));
  $('#pref-music').addEventListener('change', (e) => { prefs.music = e.target.checked; savePrefs(); SFX.musicOn = prefs.music; if (prefs.music) { SFX.unlock(); phaseMusic(true); } });
  $('#pref-voice-name').addEventListener('change', (e) => { prefs.voiceName = e.target.value; savePrefs(); fillVoices(); });
  $('#voice-test').addEventListener('click', () => { SFX.unlock(); stopSpeaking(); const was = prefs.voice; prefs.voice = true; speak(`Welcome to ${(state && state.settings && state.settings.townName) || 'Mafia Town'}. Night is falling. Trust no one.`, ['Welcome to town. Night is falling. Trust no one.']); prefs.voice = was; });
  $('#pref-sfx').addEventListener('change', (e) => { prefs.sfx = e.target.checked; SFX.enabled = prefs.sfx; savePrefs(); });
  $('#join-base').addEventListener('change', (e) => act('joinBase', { url: e.target.value }));

  function renderDrawer() {
    if (!state || drawer.classList.contains('closed')) return;
    const jb = $('#join-base');
    if (document.activeElement !== jb) { jb.value = state.joinBase || ''; jb.placeholder = baseUrl; }
    const lobby = state.phase === 'lobby';
    const managed = displayOnly();
    drawer.querySelectorAll('[data-act]').forEach((b) => { b.disabled = managed; });
    $('#btn-reclaim').hidden = !managed && !state.governance.vacant;
    $('#btn-pause').disabled = managed; $('#judge-open').disabled = managed; $('#judge-qr-btn').disabled = managed; $('#judge-key-btn').disabled = managed; if (managed) $('#judge-key').hidden = true; jb.disabled = managed;
    if (managed) $('#judge-qr').hidden = true;
    drawer.querySelector('[data-act="start"]').disabled = managed || !lobby;
    drawer.querySelector('[data-act="openVoting"]').disabled = managed || state.phase !== 'discussion';
    drawer.querySelector('[data-act="closeVoting"]').disabled = managed || state.phase !== 'voting';

    $('#drawer-count').textContent = `(${state.players.length})`;
    const ul = $('#player-list');
    ul.innerHTML = '';
    for (const p of state.players) {
      const li = document.createElement('li');
      const status = p.left ? 'left' : p.spectator ? 'next round' : !p.alive ? 'ghost' : p.isBot ? 'bot' : '';
      li.innerHTML = `<span class="dot ${p.connected ? '' : 'off'}"></span><span class="nm"></span><span class="tag">${status}</span>${p.left ? '' : '<button>Remove</button>'}`;
      li.querySelector('.nm').textContent = p.name;
      const btn = li.querySelector('button');
      if (btn) btn.disabled = managed;
      if (btn) btn.addEventListener('click', () => act('kick', { id: p.id }));
      ul.appendChild(li);
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }
  function displayOnly() { return !!(state && state.governance && (state.governance.judgeId || state.governance.vacant)); }

  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (!state) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); act(state.paused ? 'resume' : 'pause'); }
    else if (k === 'n') act('skip');
    else if (k === 'h') toggleDrawer();
    else if (k === 'f') toggleFullscreen();
  });

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
  }
})();
