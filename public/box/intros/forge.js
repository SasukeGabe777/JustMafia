'use strict';
// JustForge intro cutscene (format: the API comment at the top of public/box/show.js): the workshop at
// night, the hammer falling, then the roll call of tonight's smiths and the how-to. Subtitles and
// music only: the Forgemaster is a silent host (voice.silent), so no voice clips are needed.
(function () {
  BOX.intros = BOX.intros || {};
  BOX.intros.forge = {
    theme: { accent: '#ff7a2a', accent2: '#ffc94a', accent3: '#9ad7ff', ink: '#f4e6d0', panel: 'rgba(30, 18, 12, 0.92)', fade: '#0e0806', confetti: ['#ff7a2a', '#ffc94a', '#fff3c0', '#c2410f'] },
    // The Forgemaster hosts (the same old smith who teaches on the phones; public/box/games/forge-art.js).
    host: { name: 'The Forgemaster', voice: { silent: true, rate: 1 }, draw(g, a) { if (window.FORGE_ART) window.FORGE_ART.forgemaster(g, a); } },
    lines: { roll: 'Tonight’s smiths!', play: 'Light the forges. It’s {title}!' },
    tutorial: [
      { icon: '📜', title: 'A new order every round', text: 'Each round the Guild posts an order, harder every time: a Dagger first, up to a mighty Greatsword.', phone: 'Your phone is your forge.' },
      { icon: '🔥', title: 'Forge it step by step', text: 'Smelt (hold to pump the bellows), Pour (stop on the line), Hammer (strike as the ring closes), Quench (plunge at the right glow), Grind (trace the edge).', phone: 'Tap the big button to start each step.' },
      { icon: '💎', title: 'Ores, tools and gems', text: 'Coins buy better ores, tools that make a step easier, and gems for the hilt. Done early? Shoe horses for extra coins.', phone: 'The shop is the 🛒 tab.' },
      { icon: '⚔️', title: 'Into the Arena', text: 'Your hero carries your new weapon into the Arena with everyone else, against a wave of monsters. Pick a stance and call the MVP.', phone: 'Pick ⚔️ Aggressive, 🛡️ Defensive or 🔄 Counter.' },
      { icon: '🏟️', title: 'The Grand Tournament', text: 'At the end, bring your best weapon to a bracket of duels. Aggressive beats Defensive, Defensive beats Counter, Counter beats Aggressive. Most points wins!', phone: 'Not fighting? Bet on who wins.' },
    ],
    stage(g, s) {
      const S = (BOX.intros.forge._s = BOX.intros.forge._s || {});
      if (window.FORGE_TITLE_DRAW) window.FORGE_TITLE_DRAW(g, 1920, 1080, s.t, S);
      else { g.fillStyle = '#140c08'; g.fillRect(-600, -300, 3120, 1700); }
    },
  };
})();
