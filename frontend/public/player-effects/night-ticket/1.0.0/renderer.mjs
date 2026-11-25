const artwork = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 300\" width=\"100%\" height=\"100%\">\n  <defs>\n    <linearGradient id=\"stock\" x2=\".25\" y2=\"1\" gradientUnits=\"objectBoundingBox\">\n      <stop stop-color=\"#fff0ca\"/><stop offset=\".6\" stop-color=\"#ebd4a6\"/><stop offset=\"1\" stop-color=\"#bea886\"/>\n    </linearGradient>\n    <pattern id=\"fibres\" width=\"5\" height=\"4\" patternUnits=\"userSpaceOnUse\">\n      <path d=\"M.5 1h1.3m.9 2h.8\" stroke=\"#78674b\" opacity=\".23\" stroke-width=\".45\"/>\n    </pattern>\n    <path id=\"ticket\" d=\"M0 7 5 3 9 5 14 2 18 4 23 1 28 3 33 1 38 3 43 0 48 2 53 0H93V41H0Z\"/>\n    <clipPath id=\"trim\"><use href=\"#ticket\"/></clipPath>\n    <clipPath id=\"pocket\"><rect width=\"292\" height=\"300\"/></clipPath>\n  </defs>\n  <g clip-path=\"url(#pocket)\">\n  <g transform=\"translate(214 256) rotate(-9 45 24)\">\n    <use href=\"#ticket\" transform=\"translate(-.5 2)\" fill=\"#31221d\" opacity=\".45\"/>\n    <use href=\"#ticket\" fill=\"url(#stock)\" stroke=\"#7a6650\" stroke-width=\".8\"/>\n    <g clip-path=\"url(#trim)\">\n      <use href=\"#ticket\" fill=\"url(#fibres)\"/>\n      <path d=\"M0 9H94M0 33H94\" stroke=\"#384e49\" stroke-width=\"1.2\"/>\n      <path d=\"M5 31H58\" stroke=\"#817054\" stroke-width=\".6\"/>\n      <text x=\"6\" y=\"20\" fill=\"#34423c\" font-family=\"Georgia,serif\" font-weight=\"bold\" font-size=\"9\" letter-spacing=\".6\">NIGHT LINE</text>\n      <text x=\"6\" y=\"28\" fill=\"#424739\" font-family=\"monospace\" font-size=\"5.6\" letter-spacing=\".8\">23:48 · 07</text>\n      <path d=\"M61 1V41\" stroke=\"#896f52\" stroke-dasharray=\"1.5 2\"/>\n      <g fill=\"none\" stroke=\"#ac4935\" transform=\"translate(84 35) rotate(-16)\">\n        <ellipse rx=\"21\" ry=\"17\" stroke-width=\"1.8\"/><ellipse rx=\"18.2\" ry=\"14.2\" stroke-width=\".7\"/>\n        <path d=\"M-15 -4H15M-15 5H15\" stroke-width=\"1.5\"/>\n        <text y=\"2.5\" text-anchor=\"middle\" fill=\"#ac4935\" stroke=\"none\" font-family=\"monospace\" font-weight=\"bold\" font-size=\"7\">USED</text>\n      </g>\n    </g>\n    <!-- The lower left corner lifts along the crease. -->\n    <g transform=\"translate(0 30)\">\n      <g>\n        <animateTransform attributeName=\"transform\" type=\"scale\" values=\"1 1;1 .53;1 1;1 .84;1 1\" dur=\"1.25s\" repeatCount=\"1\"/>\n        <path d=\"M0 0 14 11H0Z\" fill=\"#a88c69\"/>\n        <path d=\"M0 0 14 11 1.1 8.2Z\" fill=\"#fff1d0\"/>\n        <path d=\"m.5 0 14 11\" stroke=\"#fff5dc\" stroke-width=\".6\"/>\n      </g>\n    </g>\n  </g>\n  </g>\n  <!-- A narrow pocket lip catches the far end of the stub. -->\n  <path d=\"m292 247 .5 49\" stroke=\"#312926\" stroke-width=\"2.2\" opacity=\".54\"/>\n  <path d=\"m293 247 .5 49\" stroke=\"#e0ccab\" stroke-width=\"1\" opacity=\".85\"/>\n</svg>\n";
// The build embeds the official SVG so the module also works from a cached Blob URL.
export function mount({ surface, initial }) {
  const svg = new DOMParser().parseFromString(artwork, 'image/svg+xml').documentElement;
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  holder.attachShadow({ mode: 'open' }).append(svg);
  surface.append(holder);
  svg.pauseAnimations();

  // Align the SVG timeline on discontinuities, leaving normal playback to the browser.
  let running = false;
  let track, seek, enabled;
  function update({ signals, params, width, height }) {
    const active = Boolean(width && height && signals.visible && !signals.focused && params.motion);
    const play = Boolean(active && signals.playing);
    if (active !== enabled || track !== signals.trackKey || seek !== signals.seekRevision || play !== running) {
      svg.setCurrentTime(active ? signals.position ?? 0 : 0);
      if (play) svg.unpauseAnimations();
      else svg.pauseAnimations();
    }
    running = play;
    enabled = active;
    track = signals.trackKey;
    seek = signals.seekRevision;
  }
  update(initial);
  return { update, destroy() { holder.remove(); } };
}
