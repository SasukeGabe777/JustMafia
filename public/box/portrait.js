'use strict';
// Your JustGameBox character everywhere in the box: the same character you design in the shop
// (/shop) and in JustMafia (MTArt.drawCharacter = drawSmooth in /avatar.js), wearing that game's
// gear (public/shared/gear.js wearables, drawn by /wear-art.js). Load after /avatar.js,
// /wear-art.js and /shared/gear.js. Players with no saved look keep their emoji; bots get a
// made-up character (seeded by their id) so a room never mixes styles.
//
//   who = a player object ({ id, name, avatar, look?, gear? }) or a player id. Game states that
//   only carry id/name/avatar are fine: the look and gear come from the room roster, which
//   tv.js / play.js keep current with BOX.setRoster(players).
//
//   BOX.face(who, size = 32, opts)  -> '<img class="bx-face">' head-and-shoulders, or the emoji
//   BOX.body(who, h = 96, opts)     -> '<img class="bx-body">' full figure (width ≈ 0.72 h), or the emoji
//   BOX.faceUrl / BOX.bodyUrl(who, size, opts) -> cached data-URL PNG, '' without a look
//   BOX.drawChar(ctx, x, y, who, o) -> draws the animated character on a canvas, feet at (x, y)
//                                      (o: the MTArt.drawCharacter options: scale, t, walking,
//                                      facing, jump, expression…; noArms: skip the arms). false when there is no look.
//   BOX.armLook(who) -> { sleeve, skin, w, hand, sw, y, len, ink } to draw those arms yourself (or null)
//   BOX.lookOf(who) -> { look, gear } or null;  BOX.hasLook(who)
//   opts / o: game (default: the game on screen), mood (an expression: 'grin', 'sad'…),
//             plain (no game wearables), fill (img fills its parent), cls (extra classes),
//             flip (face left)
//   BOX.portrait.url(look, size) / .html(player, size, opts): the older API (same pictures).
(function () {
  const root = window.BOX = window.BOX || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEYS = ['body', 'color', 'skin', 'hat', 'hair', 'hairColor', 'facialHair', 'eyes', 'face', 'features', 'expression', 'outfit', 'accessory', 'pants', 'shoes', 'shoeStyle', 'effect', 'pet'];
  const hasLookObj = (look) => !!(look && typeof look === 'object' && !Array.isArray(look) && (look.skin || look.outfit || look.hair || look.color));

  // ---- the room roster (id -> { look, gear, name, avatar, bot }) ----
  const roster = new Map(), byName = new Map();
  root.setRoster = function (list) {
    if (!Array.isArray(list)) return;
    for (const p of list) {
      if (!p || typeof p.id !== 'string') continue;
      const old = roster.get(p.id) || {};
      const e = { id: p.id, name: p.name || old.name, avatar: p.avatar || old.avatar, bot: p.bot != null ? !!p.bot : !!old.bot, color: p.color || old.color,
        look: 'look' in p ? p.look : old.look, gear: 'gear' in p ? p.gear : old.gear };
      roster.set(p.id, e); if (e.name) byName.set(String(e.name), e.id);
    }
  };
  // A made-up character for bots (stable per id), so they look like everyone else.
  const SKINS = ['#ffe0c4', '#f3c9a0', '#d9a273', '#b07a4f', '#8a5634', '#5c3a21'], HAIRC = ['#241b18', '#543626', '#976332', '#e5c16e', '#ba593c', '#713f95', '#b33b38'];
  const COLORS = ['#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#2c5fd6', '#9b59b6', '#e84393'];
  const OUTF = ['shirt', 'jacket', 'overalls', 'shirt', 'jacket', 'dress'], MOODS = ['smile', 'grin', 'smirk', 'wink', 'smile'];
  function hash(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; }
  function botLook(id, color) {
    const h = hash(id), r = (n, k) => hash(id + ':' + k) % n, fem = (h & 1) === 1;
    const hair = fem ? ['long', 'bob', 'ponytail', 'wavy', 'bun', 'curly'][r(6, 1)] : ['short', 'sidePart', 'messy', 'curly', 'buzzCut', 'afro'][r(6, 1)];
    const outfit = OUTF[r(fem ? 6 : 5, 2)];
    return { body: fem ? 'female' : 'male', skin: SKINS[r(6, 3)], hair, hairColor: HAIRC[r(7, 4)], color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : COLORS[r(9, 5)], outfit,
      expression: MOODS[r(5, 6)], eyes: ['#342b25', '#416f91', '#477849'][r(3, 7)], pants: ['#2d2f3a', '#355879', '#765439'][r(3, 8)], shoes: '#33251d', hat: 'none', accessory: 'none', face: 'round' };
  }
  function resolve(who) {
    if (who == null) return null;
    const p = typeof who === 'string' ? { id: who } : who;
    const r = (p.id && roster.get(p.id)) || (p.name && byName.has(String(p.name)) ? roster.get(byName.get(String(p.name))) : null) || null;
    let look = hasLookObj(p.look) ? p.look : r && hasLookObj(r.look) ? r.look : null;
    const bot = p.bot || (r && r.bot);
    if (!look && bot) look = botLook(p.id || p.name || 'bot', p.color || (r && r.color));
    // Roster gear is { game: { slot } }; a game's own p.gear is usually just { slot } for that game.
    const gear = (r && r.gear) || (p.gear && typeof p.gear === 'object' ? p.gear : null);
    return { look, gear, avatar: p.avatar || (r && r.avatar) || '🙂', name: p.name || (r && r.name) || '' };
  }
  const gameOnScreen = () => { const m = typeof document !== 'undefined' && document.body && / ?g-([a-z0-9]+)/.exec(document.body.className); return m ? m[1] : ''; };
  function wearFor(res, o) {
    if (o.plain || !res.gear || !window.MT_GEAR) return [];
    const game = o.game || gameOnScreen(); if (!game) return [];
    return window.MT_GEAR.wearOf(game, res.gear);
  }
  root.lookOf = (who) => { const r = resolve(who); return r && r.look ? { look: r.look, gear: r.gear } : null; };
  root.hasLook = (who) => !!(window.MTArt && root.lookOf(who));

  // ---- pictures (cached data URLs) ----
  const cache = new Map(), MAX = 400;
  const dpr = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  function cleanLook(look) { const c = {}; for (const k of KEYS) if (typeof look[k] === 'string') c[k] = look[k].slice(0, 40); return c; }
  // frame 'face': head and shoulders (y -72…-25); 'body': the whole figure (y -82…+3, x ±30).
  function picture(look, wear, frame, size, o, fi) { // fi: a pet animation frame (see Pets below)
    if (!window.MTArt || typeof document === 'undefined') return '';
    const clean = cleanLook(look); if (o.mood) clean.expression = String(o.mood).slice(0, 20);
    if (frame === 'face') delete clean.effect;
    const w = frame === 'face' ? size : Math.round(size * 0.72), h = size;
    const key = frame + '|' + size + '|' + JSON.stringify(clean) + '|' + wear.map((x) => x.id || x.shape).join(',') + (o.flip ? '|f' : '') + (fi != null ? '|p' + fi : '');
    const store = fi != null ? petFrames : cache;
    if (store.has(key)) return store.get(key);
    let out = '';
    try {
      const k = dpr(), cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const g = cv.getContext('2d'); g.scale(k, k);
      if (o.flip) { g.translate(w, 0); g.scale(-1, 1); }
      if (frame === 'face') { const s = h / 47; window.MTArt.drawCharacter(g, w / 2, 72 * s, clean, { scale: s, t: 0.4, wear, petT: petTime(fi) }); }
      else { const s = h / 85; window.MTArt.drawCharacter(g, w / 2, 82 * s, clean, { scale: s, t: 0.4, wear, petT: petTime(fi) }); }
      out = cv.toDataURL('image/png');
    } catch (e) { out = ''; }
    if (store.size >= (fi != null ? PET_MAX : MAX)) store.delete(store.keys().next().value);
    store.set(key, out);
    return out;
  }
  // ---- Pets (docs/justgold.md "Pets"): animated pictures ----
  // A pet's idle loop repeats every MTArt.PET_LOOP seconds. Pictures of a look with a pet carry
  // data-pet; one requestAnimationFrame loop (about 6 fps) swaps their src through PET_FRAMES
  // cached frames of that loop, drawn lazily a few per tick. Only the pet moves (the character
  // keeps its still pose). Off when prefers-reduced-motion is set, the page is hidden, or the
  // picture is tiny; at most PET_LIVE pictures at once.
  const PET_FRAMES = 24, PET_FPS = 6, PET_MAX = 1200, PET_MIN = 28, PET_LIVE = 40, PET_NEW = 6;
  const petFrames = new Map(), petJobs = new Map(), petList = [];
  const petLoop = () => (window.MTArt && window.MTArt.PET_LOOP) || 4;
  const petTime = (fi) => (fi == null ? 1.9 : fi * petLoop() / PET_FRAMES); // 1.9 s: a calm still pose
  const petOff = () => !window.MTArt || !window.MTArt.drawPet || (window.MTArt.petsReduced && window.MTArt.petsReduced());
  function petAttr(r, o, frame, size) {
    const pet = r && r.look && r.look.pet;
    if (!pet || pet === 'none' || size < PET_MIN || petOff()) return '';
    const wear = wearFor(r, o), key = frame + '|' + size + '|' + JSON.stringify(cleanLook(r.look)) + '|' + (o.mood || '') + '|' + wear.map((x) => x.id || x.shape).join(',') + (o.flip ? '|f' : '');
    let id = petJobs.get(key);
    if (id == null) { id = petList.length; petList.push({ look: r.look, wear, frame, size, o: { mood: o.mood, flip: o.flip } }); petJobs.set(key, id); }
    petStart();
    return ' data-pet="' + id + '"';
  }
  let petRaf = 0, petLast = 0, petIdle = 0;
  function petStart() { if (!petRaf && typeof requestAnimationFrame === 'function') { petIdle = 0; petRaf = requestAnimationFrame(petTick); } }
  function petTick(now) {
    petRaf = requestAnimationFrame(petTick);
    if (now - petLast < 1000 / PET_FPS || document.hidden) return;
    petLast = now;
    const imgs = document.querySelectorAll('img[data-pet]');
    if (!imgs.length) { if (++petIdle > PET_FPS * 3) { cancelAnimationFrame(petRaf); petRaf = 0; } return; }
    petIdle = 0;
    const base = Math.floor(now / 1000 * PET_FRAMES / petLoop());
    let fresh = 0;
    for (let i = 0; i < imgs.length && i < PET_LIVE; i++) {
      const im = imgs[i], id = +im.dataset.pet, job = petList[id]; if (!job) continue;
      const fi = (base + id * 7) % PET_FRAMES;
      const key = 'ready|' + id + '|' + fi;
      let url = petFrames.get(key);
      if (url == null) { if (fresh >= PET_NEW) continue; fresh++; url = picture(job.look, job.wear, job.frame, job.size, job.o, fi); petFrames.set(key, url); }
      if (url && im.getAttribute('src') !== url) im.setAttribute('src', url);
    }
  }
  const clampSize = (n, d) => Math.max(12, Math.min(640, Math.round(Number(n) || d)));
  root.faceUrl = (who, size = 64, o = {}) => { const r = resolve(who); return r && r.look ? picture(r.look, wearFor(r, o), 'face', clampSize(size, 64), o) : ''; };
  root.bodyUrl = (who, h = 120, o = {}) => { const r = resolve(who); return r && r.look ? picture(r.look, wearFor(r, o), 'body', clampSize(h, 120), o) : ''; };
  root.face = function (who, size = 32, o = {}) {
    size = clampSize(size, 32);
    const r = resolve(who), src = r && r.look ? picture(r.look, wearFor(r, o), 'face', size, o) : '';
    const dim = o.fill ? 'width:100%;height:100%' : `width:${size}px;height:${size}px`;
    if (src) return `<img class="bx-face${o.cls ? ' ' + esc(o.cls) : ''}"${petAttr(r, o, 'face', size)} src="${src}" alt="${esc(r.name)}" draggable="false" style="${dim}">`;
    return `<span class="bx-emo${o.cls ? ' ' + esc(o.cls) : ''}" style="${o.fill ? '' : `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.78)}px;line-height:${size}px`}">${esc((r && r.avatar) || (who && who.avatar) || '🙂')}</span>`;
  };
  root.body = function (who, h = 96, o = {}) {
    h = clampSize(h, 96);
    const r = resolve(who), src = r && r.look ? picture(r.look, wearFor(r, o), 'body', h, o) : '';
    if (src) return `<img class="bx-body${o.cls ? ' ' + esc(o.cls) : ''}"${petAttr(r, o, 'body', h)} src="${src}" alt="${esc(r.name)}" draggable="false" style="width:${Math.round(h * 0.72)}px;height:${h}px">`;
    return `<span class="bx-emo bx-emo-body${o.cls ? ' ' + esc(o.cls) : ''}" style="width:${Math.round(h * 0.72)}px;height:${h}px;font-size:${Math.round(h * 0.55)}px;line-height:${h}px">${esc((r && r.avatar) || (who && who.avatar) || '🙂')}</span>`;
  };
  // o.emoji: a player with no saved look still gets a body (a plain one in their colour, the same
  // walk and pose as everyone) with their emoji as the head, instead of returning false.
  root.drawChar = function (ctx, x, y, who, o = {}) {
    if (!ctx || !window.MTArt) return false;
    const r = resolve(who); if (!r) return false;
    if (!r.look) {
      if (!o.emoji) return false;
      const look = emojiLook(who, r);
      window.MTArt.drawCharacter(ctx, x, y, look, { t: 0, ...o, wear: [] });
      // the head: where drawSmooth puts it (HY = -44 above the feet, plus its bob, jump and lean)
      const t = o.t || 0, s = o.scale || 1, bob = o.walking ? Math.abs(Math.sin(t * 11)) * 2.5 : Math.sin(t * 2.2 + (o.seed || 0)) * 0.7;
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s); if (o.lean) ctx.rotate(o.lean); ctx.translate(0, -bob - (o.jump || 0)); if (o.spin) ctx.rotate(o.spin);
      ctx.fillStyle = '#000'; ctx.font = '31px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(r.avatar || '🙂', 0, -45);
      ctx.restore();
      return true;
    }
    const look = o.mood ? { ...r.look, expression: o.mood } : r.look;
    window.MTArt.drawCharacter(ctx, x, y, look, { t: 0, ...o, wear: o.wear || wearFor(r, o) });
    return true;
  };
  // The plain body under an emoji head: the player's colour (or one picked from their id), shaved
  // head so no hair pokes out around the emoji.
  function emojiLook(who, r) {
    const id = (typeof who === 'string' ? who : who && (who.id || who.name)) || r.name || 'x', p = typeof who === 'object' && who ? who : {};
    const c = [p.color, (roster.get(p.id) || {}).color].find((v) => /^#[0-9a-f]{6}$/i.test(v || '')) || COLORS[hash(id + ':c') % COLORS.length];
    return { body: 'male', skin: '#f3c9a0', hair: 'bald', hairColor: '#543626', color: c, outfit: 'shirt', expression: 'smile', pants: '#2d2f3a', shoes: '#33251d', hat: 'none', accessory: 'none', face: 'round' };
  }

  // The arms of a character drawn with o.noArms (a game draws its own, e.g. holding a gun): MTArt.armLook of the look.
  // o.emoji: the plain body's arms for a player with no look.
  root.armLook = function (who, o = {}) {
    const r = resolve(who); if (!r || !window.MTArt || !window.MTArt.armLook) return null;
    if (r.look) return window.MTArt.armLook(r.look);
    return o.emoji ? window.MTArt.armLook(emojiLook(who, r)) : null;
  };

  // The older API, kept for the lobby roster, party board and phone header.
  function url(look, size = 96) { return hasLookObj(look) ? picture(look, [], 'face', clampSize(size, 96), {}) : ''; }
  function html(player, size = 32, opts = {}) { return root.face(player, size, opts); }
  // A few shared styles (no stylesheet edits needed on the pages that use it).
  if (typeof document !== 'undefined' && !document.getElementById('bx-face-css')) {
    const st = document.createElement('style'); st.id = 'bx-face-css';
    st.textContent = '.bx-face{display:inline-block;vertical-align:middle;border-radius:50%;object-fit:contain;flex:none;user-select:none}.bx-body{display:inline-block;vertical-align:bottom;object-fit:contain;flex:none;user-select:none;filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))}.bx-emo{display:inline-block;vertical-align:middle;text-align:center;flex:none}.chip .av .bx-face{margin:-4px 0;background:rgba(255,255,255,.14)}.pb-av .bx-face{border-radius:50%}.h-me .bx-face,#h-av .bx-face{background:rgba(255,255,255,.14)}';
    (document.head || document.documentElement).appendChild(st);
  }
  root.portrait = { url, html, hasLook: hasLookObj };
})();
