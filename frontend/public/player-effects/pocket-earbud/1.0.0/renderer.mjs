const artwork = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 300 300\" width=\"100%\" height=\"100%\">\n  <defs>\n    <linearGradient id=\"stem\">\n      <stop stop-color=\"#958b75\"/><stop offset=\".2\" stop-color=\"#ded6bb\"/><stop offset=\".45\" stop-color=\"#fffbee\"/>\n      <stop offset=\".74\" stop-color=\"#e5deca\"/><stop offset=\"1\" stop-color=\"#aaa492\"/>\n    </linearGradient>\n    <radialGradient id=\"shell\" cx=\".32\" cy=\".24\" r=\".85\">\n      <stop stop-color=\"#fffbed\"/><stop offset=\".56\" stop-color=\"#e7dfc7\"/><stop offset=\"1\" stop-color=\"#a49b86\"/>\n    </radialGradient>\n    <pattern id=\"mesh\" width=\"2.6\" height=\"2.6\" patternUnits=\"userSpaceOnUse\">\n      <rect width=\"2.6\" height=\"2.6\" fill=\"#77786c\"/><circle cx=\".9\" cy=\"1\" r=\".78\" fill=\"#282f30\"/>\n    </pattern>\n    <path id=\"wire\" d=\"M-3 157C6 173 -1 212 18 213 37 214 22 172 26 157\" fill=\"none\"/>\n  </defs>\n  <!-- The two ends meet the sleeve edge and strain relief on the same horizontal. -->\n  <g transform=\"translate(0 157)\">\n    <g>\n      <animateTransform attributeName=\"transform\" type=\"skewX\" values=\"0;3;0;-2;0\" keyTimes=\"0;.25;.5;.75;1\" calcMode=\"spline\" keySplines=\".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1\" dur=\"5.4s\" repeatCount=\"indefinite\"/>\n      <g transform=\"translate(0 -157)\" stroke-linecap=\"round\">\n        <use href=\"#wire\" transform=\"translate(1.2 1.8)\" stroke=\"#201d1a\" stroke-width=\"3.8\" opacity=\".38\"/>\n        <use href=\"#wire\" stroke=\"#777569\" stroke-width=\"3.5\"/>\n        <use href=\"#wire\" stroke=\"#e8e2cb\" stroke-width=\"2.3\"/>\n        <use href=\"#wire\" transform=\"translate(-.32 -.35)\" stroke=\"#fff8e9\" stroke-width=\".67\"/>\n      </g>\n    </g>\n  </g>\n  <g transform=\"translate(26 157) rotate(-18)\">\n    <path d=\"M-3 -35Q-8 -48 4 -48Q12 -44 7 -34L3.5 -4 2 2H-1L-1 -3Z\" fill=\"#241e18\" opacity=\".34\" transform=\"translate(1.3 1.5)\"/>\n    <path d=\"M-2.1 -9H2.4L1.3 1.3H-1.3Z\" fill=\"#c6c3ad\" stroke=\"#8e8b79\" stroke-width=\".65\"/>\n    <path d=\"M-4.7 -33Q0 -37 5 -32L3 -6Q0 -3.8 -2.5 -6Z\" fill=\"url(#stem)\" stroke=\"#8b8676\" stroke-width=\".8\"/>\n    <path d=\"M-2.4 -8Q0 -6.8 3.1 -8\" stroke=\"#698987\" stroke-width=\"1.4\" fill=\"none\"/>\n    <path d=\"M-4.6 -30Q-13 -30 -13 -40Q-14 -50 -4 -52Q6 -54 10 -47Q13 -40 7 -35Q3 -31 -4.6 -30Z\" fill=\"url(#shell)\" stroke=\"#827b6b\" stroke-width=\".85\"/>\n    <ellipse cx=\"1.7\" cy=\"-42.7\" rx=\"8.6\" ry=\"9.7\" transform=\"rotate(24 1.7 -42.7)\" fill=\"#bbb8a8\" stroke=\"#fff8e3\" stroke-width=\"1.25\"/>\n    <ellipse cx=\"1.7\" cy=\"-42.7\" rx=\"6.6\" ry=\"7.8\" transform=\"rotate(24 1.7 -42.7)\" fill=\"url(#mesh)\" stroke=\"#606359\" stroke-width=\"1\"/>\n    <path d=\"m-10 -40 .8 2.4m1 -4 .8 2.4\" stroke=\"#65675c\" stroke-width=\"1.1\" stroke-linecap=\"round\"/>\n    <text x=\".5\" y=\"-19\" font-family=\"sans-serif\" font-size=\"4\" fill=\"#706f64\" text-anchor=\"middle\">L</text>\n  </g>\n</svg>\n";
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
