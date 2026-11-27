const artwork = "<svg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" width=\"100%\" height=\"100%\" aria-hidden=\"true\">\n  <defs>\n    <linearGradient id=\"silk\" x1=\".2\" y1=\"1\" x2=\".8\" y2=\"0\">\n      <stop stop-color=\"#cf8c91\"/><stop offset=\".42\" stop-color=\"#f4c7be\"/>\n      <stop offset=\".81\" stop-color=\"#fff1de\"/><stop offset=\"1\" stop-color=\"#fff8ed\"/>\n    </linearGradient>\n    <g id=\"petal\">\n      <path d=\"M-10 5C-7-1-2-8 4-8Q8-9 8-5Q12-7 12-3C12 3 1 8-10 5Z\" fill=\"url(#silk)\" stroke=\"#be8582\" stroke-width=\".55\"/>\n      <path d=\"M-9 5Q1 2 8-4M-3 3Q1 0 2-4\" fill=\"none\" stroke=\"#b96f78\" stroke-width=\".55\" opacity=\".58\"/>\n    </g>\n    <g id=\"fall\">\n      <animateTransform attributeName=\"transform\" type=\"translate\" dur=\"16s\" repeatCount=\"indefinite\"\n        values=\"52 10;76 43;66 65;99 97;88 119;105 145;111 145;126 144;126 144\"\n        keyTimes=\"0;.12;.21;.32;.42;.54;.58;.85;1\"/>\n      <g>\n        <animateTransform attributeName=\"transform\" type=\"rotate\" dur=\"16s\" repeatCount=\"indefinite\"\n          values=\"-47;8;-36;16;-29;0;6;6\" keyTimes=\"0;.14;.25;.38;.49;.54;.61;1\"/>\n        <g>\n          <animateTransform attributeName=\"transform\" type=\"scale\" dur=\"16s\" repeatCount=\"indefinite\"\n            values=\".8 .8;.86 .16;.95 .8;.94 .21;1 .85;1 .24;1 .42;1 .35\"\n            keyTimes=\"0;.13;.23;.34;.46;.54;.58;1\"/>\n          <use xlink:href=\"#petal\"/>\n        </g>\n      </g>\n    </g>\n    <ellipse id=\"ring\" cx=\"0\" cy=\"0\" rx=\"1\" ry=\"1\" fill=\"none\" stroke=\"currentColor\" vector-effect=\"non-scaling-stroke\"/>\n  </defs>\n  <symbol id=\"pool\" viewBox=\"0 0 220 194\" preserveAspectRatio=\"xMidYMax meet\">\n    <g transform=\"translate(64 155) rotate(-5)\">\n      <path d=\"M-9 1Q-2 3 9 0\" fill=\"none\" stroke=\"#677e78\" stroke-width=\".7\"/>\n      <use xlink:href=\"#petal\" transform=\"scale(.61 .23)\"/>\n    </g>\n    <g opacity=\"0\">\n      <animate attributeName=\"opacity\" dur=\"16s\" repeatCount=\"indefinite\" values=\"0;1;1;0;0\" keyTimes=\"0;.055;.76;.88;1\"/>\n      <!-- Mirroring about the waterline at y=145 makes both silhouettes meet at landing. -->\n      <g opacity=\".34\" transform=\"translate(0 217.5) scale(1 -.5)\"><use xlink:href=\"#fall\"/></g>\n      <use xlink:href=\"#fall\"/>\n    </g>\n    <g transform=\"translate(105 146)\" color=\"#fff1d2\">\n      <g opacity=\"0\">\n        <animate attributeName=\"opacity\" values=\"0;0;.83;0;0\" keyTimes=\"0;.54;.555;.75;1\" dur=\"16s\" repeatCount=\"indefinite\"/>\n        <g><animateTransform attributeName=\"transform\" type=\"scale\" values=\"1 1;1 1;56 8;56 8\" keyTimes=\"0;.54;.75;1\" dur=\"16s\" repeatCount=\"indefinite\"/><use xlink:href=\"#ring\"/></g>\n      </g>\n      <g opacity=\"0\">\n        <animate attributeName=\"opacity\" values=\"0;0;.56;0;0\" keyTimes=\"0;.565;.585;.79;1\" dur=\"16s\" repeatCount=\"indefinite\"/>\n        <g><animateTransform attributeName=\"transform\" type=\"scale\" values=\"1 1;1 1;42 6;42 6\" keyTimes=\"0;.565;.79;1\" dur=\"16s\" repeatCount=\"indefinite\"/><use xlink:href=\"#ring\"/></g>\n      </g>\n    </g>\n  </symbol>\n  <style>\n    .near { display:none }\n    @media (max-aspect-ratio:4/5) { .wide { display:none } .near { display:inline } }\n  </style>\n  <use class=\"wide\" xlink:href=\"#pool\" x=\"0%\" y=\"18%\" width=\"21%\" height=\"62%\"/>\n  <use class=\"near\" xlink:href=\"#pool\" x=\"0%\" y=\"19%\" width=\"38%\" height=\"59%\"/>\n</svg>\n";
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
