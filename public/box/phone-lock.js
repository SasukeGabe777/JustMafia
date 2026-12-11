'use strict';
// Phone lock: once a player is in a room, the phone page stops behaving like a web page and
// behaves like a game controller. Every game gets this for free; no Home Screen app needed.
//  - the page itself never moves: no pull-to-refresh, no rubber-band bounce, no sideways drift,
//    no pinch or double-tap zoom (iPhone Safari ignores user-scalable=no, so gestures are blocked here)
//  - a drag only scrolls inside something that really scrolls (a long list, a sheet, the game screen
//    when its content is taller than the phone); a drag anywhere else (a canvas, a mini-game
//    overlay, a button pad) does nothing to the page
//  - Android: tapping Join (or the first tap in the game) asks for full screen (no browser bars);
//    iPhone has no Fullscreen API for pages, so it gets the locked page with the bars as they are
//  - the screen stays awake during the game (Wake Lock API, where the browser has it)
// On: <html class="ph-locked"> while #game is showing (see box.css). Off on the join screen, so
// typing the code and name works as usual. Opt out for a drag area: data-free-touch on any ancestor.
(function () {
  const root = document.documentElement;
  const game = document.getElementById('game');
  if (!game) return;
  const touch = () => ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const isIOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const locked = () => root.classList.contains('ph-locked');

  // ---------- on / off with the game screen ----------
  function sync() {
    const on = !game.hidden;
    if (on === locked()) return;
    root.classList.toggle('ph-locked', on);
    if (on) { window.scrollTo(0, 0); wake(); } else unwake();
  }
  new MutationObserver(sync).observe(game, { attributes: true, attributeFilter: ['hidden'] });
  // While locked the game panel scrolls, not the window: games' window.scrollTo(0, 0) (a new tab, a
  // new game) is passed on to it so they keep jumping to the top.
  const winScrollTo = window.scrollTo.bind(window);
  window.scrollTo = function (a, b) {
    if (!locked()) return winScrollTo(a, b);
    if (a && typeof a === 'object') game.scrollTo(a); else game.scrollTo(a || 0, b || 0);
  };

  // ---------- drags: only real scrollers scroll ----------
  // Walk up from the touched element: a box that can scroll the way the finger is moving keeps
  // the drag; otherwise the page would take it (bounce, refresh, address bar), so it is cancelled.
  function scroller(el, dx, dy) {
    for (; el && el !== root; el = el.parentElement) {
      if (el.nodeType !== 1) continue;
      if (el.hasAttribute('data-free-touch')) return true;
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true; // sliders, text fields
      const cs = getComputedStyle(el);
      if (Math.abs(dy) >= Math.abs(dx)) {
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          // at the very top pulling down, or the very bottom pushing up: nothing left to scroll here
          const top = el.scrollTop <= 0, end = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
          if (!((dy > 0 && top) || (dy < 0 && end))) return true;
        }
      } else if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        const left = el.scrollLeft <= 0, end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
        if (!((dx > 0 && left) || (dx < 0 && end))) return true;
      }
    }
    return false;
  }
  let sx = 0, sy = 0, start = null, allow = null;
  document.addEventListener('touchstart', (e) => {
    if (!locked() || !e.touches || e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; start = e.target; allow = null;
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', (e) => {
    if (!locked() || !e.cancelable) return;
    if (e.touches && e.touches.length > 1) { e.preventDefault(); return; } // pinch
    const t = e.touches && e.touches[0]; if (!t) return;
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (allow === null) { if (Math.abs(dx) + Math.abs(dy) < 3) return; allow = scroller(start, dx, dy); }
    if (!allow) e.preventDefault();
  }, { passive: false, capture: true });
  // iPhone pinch zoom
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => { if (locked()) e.preventDefault(); }, { passive: false });

  // ---------- Android full screen (needs a tap) ----------
  const canFull = () => !isIOS && !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const standalone = () => !!((window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone);
  let asked = false; // once per page load: a player who backs out of full screen is not pulled back in
  function full(force) {
    if (asked || (!force && !locked()) || !touch() || !canFull() || isFull() || standalone()) return;
    asked = true;
    try { const p = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refused */ }
  }
  document.addEventListener('pointerup', () => full(false), true);
  // The Join buttons are taps too: ask right away (the game screen shows a moment later).
  for (const id of ['j-go', 'j-next', 'j-watch', 'j-watch2']) {
    const b = document.getElementById(id); if (b) b.addEventListener('click', () => full(true));
  }

  // ---------- keep the screen awake ----------
  let lock = null;
  async function wake() {
    if (!locked() || lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { lock = null; }
  }
  function unwake() { try { if (lock) lock.release(); } catch (e) { /* gone */ } lock = null; }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });

  sync();
  window.PHONE_LOCK = { sync, isFull, standalone };
})();
