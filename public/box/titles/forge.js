'use strict';
// JustForge title scene (format: public/box/title.js), used when the game opens in the small-game frame
// (/box/tv?game=forge). The big /forge address draws the same scene (FORGE_TITLE_DRAW, public/box/games/forge.js).
(function () {
  BOX.titles.forge = {
    logo: 'JustForge', tagline: 'Smelt, pour, hammer and grind. Then take it to the Arena.', start: '⚒️ Light the forge', meta: '1–100 smiths · 15–45 min',
    font: "'Lilita One', sans-serif",
    theme: { card: 'rgba(20, 12, 8, 0.84)', button: '#ff7a2a', buttonInk: '#1a0e08', border: '#ffc94a' },
    init() { return {}; },
    draw(g, W, H, t, S) {
      if (window.FORGE_TITLE_DRAW) return window.FORGE_TITLE_DRAW(g, W, H, t, S);
      g.fillStyle = '#140c08'; g.fillRect(0, 0, W, H);
    },
  };
})();
