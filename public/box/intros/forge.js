'use strict';
// JustForge intro cutscene (format: the API comment at the top of public/box/show.js): the Forgemaster
// in his workshop welcomes the apprentices, then the roll call of tonight's smiths and the how-to.
// Subtitles and music only: the Forgemaster is a silent host (voice.silent), so no voice clips are needed.
(function () {
  BOX.intros = BOX.intros || {};
  const S = {};
  // The workshop behind him (the title scene), and the Forgemaster himself in front of it.
  function shot(g, s, x, scale) {
    s.cam(960, 540, 1);
    if (window.FORGE_TITLE_DRAW) window.FORGE_TITLE_DRAW(g, 1920, 1080, s.t, S); else { g.fillStyle = '#140c08'; g.fillRect(0, 0, 1920, 1080); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 1920, 1080);
    s.host(x, 1080, scale);
  }
  BOX.intros.forge = {
    theme: { accent: '#ff7a2a', accent2: '#ffc94a', accent3: '#9ad7ff', ink: '#f4e6d0', panel: 'rgba(30, 18, 12, 0.92)', fade: '#0e0806', confetti: ['#ff7a2a', '#ffc94a', '#fff3c0', '#c2410f'] },
    // The Forgemaster hosts (the same old smith who teaches on the phones; public/box/games/forge-art.js).
    host: { name: 'The Forgemaster', voice: { silent: true, rate: 1 }, draw(g, a) { if (window.FORGE_ART) window.FORGE_ART.forgemaster(g, a); } },
    lines: {
      welcome: 'Welcome to my forge! I’m the Forgemaster, and tonight you are all my apprentices.',
      tease: 'Orders are coming in. Smelt, pour, hammer and sharpen, then send your squad into battle with what you made!',
      roll: 'Tonight’s smiths!', play: 'Light the forges. It’s {title}!',
    },
    castOpening: [
      { ms: 5200, say: 'welcome', sayAt: 300, pose: [[0, 'wave', 2200]], draw(g, s) { shot(g, s, 560, 1.35); } },
      { ms: 5200, say: 'tease', sayAt: 200, pose: [[0, 'point', 2600]], draw(g, s) { shot(g, s, 560, 1.35); } },
    ],
    tutorial: [
      { icon: '📜', title: 'A new order every round', text: 'Each round a customer orders a weapon, harder every time: a Dagger first, up to a mighty Greatsword.', phone: 'Your phone is your forge.' },
      { icon: '🔥', title: 'Forge it step by step', text: 'Smelt, Pour, Hammer, Quench and Grind. I’ll show you each step the first time.', phone: 'Do what the Forgemaster shows you.' },
      { icon: '⚔️', title: 'Into battle', text: 'Your squad fights with the weapons you made. Better weapons, better battles!', phone: 'Watch your squad fight on your phone.' },
      { icon: '🏟️', title: 'The Grand Tournament', text: 'At the end, bring your best weapon to a bracket of duels. Most points wins!', phone: 'Not fighting? Bet on who wins.' },
    ],
    stage(g, s) {
      if (window.FORGE_TITLE_DRAW) window.FORGE_TITLE_DRAW(g, 1920, 1080, s.t, S);
      else { g.fillStyle = '#140c08'; g.fillRect(-600, -300, 3120, 1700); }
    },
  };
})();
