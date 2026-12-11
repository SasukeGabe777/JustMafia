'use strict';
// The phone lock (public/box/phone-lock.js) with REAL touch events (Input.dispatchTouchEvent) on an
// emulated iPhone and an emulated Android phone:
//  - the join screen is a normal page; once in a room the page is locked
//  - a swipe on something that doesn't scroll (the header, a full-screen game overlay) never moves the page
//  - a swipe on a game screen taller than the phone still scrolls it; pinch is blocked
//  - games' window.scrollTo(0, 0) still jumps to the top
//  - Android: tapping Join asks for full screen; iPhone doesn't (no Fullscreen API for pages there)
//   node tools/e2e-phone-lock.js        (headless; its own server on port 3987)
const assert = require('node:assert/strict');
const path = require('node:path');
const { Browser, startServer, cleanup, wait } = require('./cdp');
const PORT = Number(process.env.PORT) || 3987, URL = `http://localhost:${PORT}`;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
let passed = 0; const ok = (m) => { passed++; console.log('  ✓ ' + m); };
async function phone(browser, ua, platform) {
  const ph = await browser.page();
  await ph.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 3, mobile: true });
  await ph.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await ph.send('Emulation.setUserAgentOverride', { userAgent: ua, platform });
  return ph;
}
const center = (ph, sel) => ph.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const b = el.getBoundingClientRect(); const top = Math.max(b.top, 0), bot = Math.min(b.bottom, innerHeight); return { x: b.left + b.width / 2, y: top + (bot - top) / 2 }; })()`);
async function tap(ph, sel) {
  const r = await center(ph, sel); assert(r, sel + ' is on screen');
  await ph.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y, id: 1 }] }); await wait(40);
  await ph.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(150);
}
// a finger drag from an element's middle; returns how many touchmoves the page cancelled
async function drag(ph, sel, dx, dy) {
  const r = await center(ph, sel); assert(r, sel + ' is on screen');
  await ph.eval(`window.__moves = 0; window.__blocked = 0; true`);
  await ph.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y, id: 3 }] });
  for (let i = 1; i <= 8; i++) { await ph.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x + (dx * i) / 8, y: r.y + (dy * i) / 8, id: 3 }] }); await wait(16); }
  await ph.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(250);
  return ph.eval(`({ moves: window.__moves, blocked: window.__blocked })`);
}
async function pinch(ph, x, y) {
  await ph.eval(`window.__moves = 0; window.__blocked = 0; true`);
  await ph.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 20, y, id: 5 }, { x: x + 20, y, id: 6 }] });
  for (let i = 1; i <= 6; i++) { await ph.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 20 - i * 15, y, id: 5 }, { x: x + 20 + i * 15, y, id: 6 }] }); await wait(16); }
  await ph.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(200);
  return ph.eval(`({ moves: window.__moves, blocked: window.__blocked })`);
}
// counts touchmoves and whether the lock cancelled them (the lock listens first, in the capture phase)
const SPY = `window.addEventListener('touchmove', (e) => { window.__moves++; if (e.defaultPrevented) window.__blocked++; }, { passive: true }); window.__fs = 0; const rf = document.documentElement.requestFullscreen; document.documentElement.requestFullscreen = function () { window.__fs++; return Promise.resolve(); }; true`;
const scrolled = (ph) => ph.eval(`({ body: document.querySelector('#game').scrollTop, doc: document.documentElement.scrollTop, win: window.scrollY, x: document.body.scrollLeft + window.scrollX })`);

(async () => {
  process.chdir(path.join(__dirname, '..'));
  await startServer(PORT);
  const browser = new Browser({ debugPort: Number(process.env.DEBUG_PORT) || 9367 }); await browser.launch();
  try {
    const tv = await browser.page(); await tv.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await tv.go(`${URL}/box/tv?game=forge&new=1&practice=0`); await tv.until(`/^[A-Z]{4}$/.test((document.querySelector('#code') || {}).textContent || '')`, 'lobby', 20000);
    const code = await tv.eval(`document.querySelector('#code').textContent`);

    for (const [label, ua, platform] of [['iPhone', IPHONE, 'iPhone'], ['Android', ANDROID, 'Linux armv8l']]) {
      const ph = await phone(browser, ua, platform);
      await ph.go(`${URL}/j/${code}`); await ph.until(`!document.querySelector('#join').hidden`, 'join');
      await ph.eval(`localStorage.setItem('box.tour', '1'); true`); // no first-join tour over the screen
      await ph.eval(SPY);
      assert(!(await ph.eval(`document.documentElement.classList.contains('ph-locked')`)), 'the join screen is not locked');
      await ph.eval(`document.querySelector('#j-name').value = '${label === 'iPhone' ? 'Ivy' : 'Andy'}'; true`);
      await tap(ph, '#j-go'); await ph.until(`!document.querySelector('#game').hidden`, 'in the room', 8000); await wait(300);
      assert(await ph.eval(`document.documentElement.classList.contains('ph-locked')`), 'locked in the room');
      ok(`${label}: the join screen is a normal page; joining locks it`);
      const fs = await ph.eval(`window.__fs`);
      if (label === 'Android') { assert.equal(fs, 1, 'tapping Join asked for full screen once'); ok('Android: tapping Join asks for full screen (no app needed)'); }
      else { assert.equal(fs, 0, 'no full-screen call on iPhone'); ok('iPhone: no full-screen call (Safari has none for pages)'); }

      // a short screen: a drag anywhere never moves the page
      await ph.eval(`document.querySelector('#game').scrollTop = 0; true`);
      let d = await drag(ph, '#game .ph-head', 0, 220); let s = await scrolled(ph);
      assert(d.moves > 0 && d.blocked === d.moves, `${label}: pull-down on the header is cancelled (${JSON.stringify(d)})`);
      assert.deepEqual([s.body, s.doc, s.win, s.x], [0, 0, 0, 0], 'the page did not move: ' + JSON.stringify(s));
      d = await drag(ph, '#game .ph-head', -200, 0); s = await scrolled(ph);
      assert(d.blocked === d.moves && s.x === 0, `${label}: a sideways swipe is cancelled (${JSON.stringify(d)})`);
      ok(`${label}: pull-down and sideways swipes never move the page`);

      // a tall game screen: a drag over it scrolls it; a full-screen overlay on top: a drag does nothing
      await ph.eval(`(() => { const t = document.createElement('div'); t.id = 'tall'; t.style.cssText = 'height:2400px;background:linear-gradient(#333,#999)'; document.querySelector('#g-body').appendChild(t); return true; })()`); await wait(100);
      d = await drag(ph, '#tall', 0, -300); s = await scrolled(ph);
      assert(d.blocked === 0 && s.body > 100, `${label}: a tall screen scrolls (${JSON.stringify(d)} ${JSON.stringify(s)})`);
      assert.equal(s.doc + s.win, 0, 'only the body scrolled, not the document');
      ok(`${label}: a screen taller than the phone still scrolls (body ${s.body}px)`);
      await wait(1500); // the swipe's momentum settles
      await ph.eval(`window.scrollTo(0, 0); true`); await wait(200); s = await scrolled(ph); assert.equal(s.body, 0, 'window.scrollTo(0, 0) reached the body');
      ok(`${label}: games' window.scrollTo(0, 0) still jumps to the top`);
      d = await drag(ph, '#tall', 0, 200); s = await scrolled(ph);
      assert(d.blocked === d.moves && s.body === 0, `${label}: pulling down at the top is cancelled (no pull-to-refresh) ${JSON.stringify(d)}`);
      ok(`${label}: pulling down at the top is cancelled (no pull-to-refresh or bounce)`);
      await ph.eval(`(() => { const o = document.createElement('div'); o.id = 'ov'; o.style.cssText = 'position:fixed;inset:0;z-index:50;background:rgba(0,0,80,.6)'; o.innerHTML = '<canvas width=300 height=300></canvas>'; document.body.appendChild(o); return true; })()`);
      d = await drag(ph, '#ov', 0, -300); s = await scrolled(ph);
      assert(d.blocked === d.moves && s.body === 0, `${label}: a swipe on a full-screen game overlay is cancelled ${JSON.stringify(d)} ${JSON.stringify(s)}`);
      ok(`${label}: a swipe on a full-screen game overlay (a mini-game) does nothing to the page`);
      d = await pinch(ph, 195, 400); assert(d.moves > 0 && d.blocked === d.moves, `${label}: pinch cancelled ${JSON.stringify(d)}`);
      ok(`${label}: pinch zoom is cancelled`);
      await ph.eval(`document.querySelector('#ov').remove(); document.querySelector('#tall').remove(); true`);
      await ph.shot('phone-lock-' + label.toLowerCase());
      assert.equal(ph.errors.length, 0, 'no page errors: ' + ph.errors.join('\n'));
    }
    assert.equal(tv.errors.length, 0, 'no TV errors: ' + tv.errors.join('\n'));
    ok('no page errors');
    console.log(`\nAll ${passed} phone-lock checks passed.`);
  } finally { cleanup(); }
  process.exit(0);
})().catch((e) => { console.error(e); cleanup(); process.exit(1); });

