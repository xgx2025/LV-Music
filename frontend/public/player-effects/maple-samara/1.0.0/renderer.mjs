const artwork = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100%\" height=\"100%\">\r\n  <style>\r\n    @media (max-width: 760px) {\r\n      .far-seed { display: none }\r\n      .wind-lane { transform: scale(.44, .62); transform-origin: 0 43% }\r\n    }\r\n  </style>\r\n  <defs>\r\n    <linearGradient id=\"wing\" x1=\".15\" y1=\"1\" x2=\".82\" y2=\"0\">\r\n      <stop stop-color=\"#9d5939\"/><stop offset=\".27\" stop-color=\"#bc7950\"/>\r\n      <stop offset=\".68\" stop-color=\"#e9ad69\"/><stop offset=\"1\" stop-color=\"#ffe0a0\"/>\r\n    </linearGradient>\r\n    <radialGradient id=\"nut\" cx=\".32\" cy=\".21\" r=\".84\">\r\n      <stop stop-color=\"#e3bd7c\"/><stop offset=\".45\" stop-color=\"#a16c42\"/><stop offset=\"1\" stop-color=\"#563a2a\"/>\r\n    </radialGradient>\r\n    <!-- All rotation originates at the nut. The pale outer rib survives an edge-on turn. -->\r\n    <g id=\"samara\">\r\n      <path d=\"M-2 1C-3-9 1-18 9-28 20-41 34-49 43-48 45-35 35-21 25-14 17-8 8-7 3 1Z\" fill=\"url(#wing)\" stroke=\"#7b5036\" stroke-width=\"1\"/>\r\n      <path d=\"M0-1Q10-30 42-47\" fill=\"none\" stroke=\"#ffe4aa\" stroke-width=\"1.6\"/>\r\n      <g fill=\"none\" stroke=\"#835837\" opacity=\".68\" stroke-width=\".65\">\r\n        <path d=\"M3-6Q10-13 20-14T39-35M4-10Q15-16 24-20T41-42M7-15Q20-24 28-27T42-45M11-23Q23-30 35-38\"/>\r\n      </g>\r\n      <path d=\"M-4 3C-8 0-6-6-2-8 3-10 7-6 6-2 5 2 0 6-4 3Z\" fill=\"url(#nut)\" stroke=\"#624630\"/>\r\n      <path d=\"M-3 1Q-2-4 3-6\" fill=\"none\" stroke=\"#efd395\" opacity=\".75\"/>\r\n    </g>\r\n    <g id=\"turning-wing\">\r\n      <g transform=\"rotate(8)\">\r\n        <animateTransform attributeName=\"transform\" type=\"rotate\" values=\"8;-19;18;-9;8\" dur=\"5.7s\" repeatCount=\"indefinite\"/>\r\n        <g>\r\n          <animateTransform attributeName=\"transform\" type=\"scale\" values=\"1 1;.12 1;-.80 1;-.13 1;1 1\" dur=\"3.6s\" repeatCount=\"indefinite\"/>\r\n          <use href=\"#samara\"/>\r\n        </g>\r\n      </g>\r\n    </g>\r\n    <g id=\"distant-wing\" transform=\"scale(.52)\">\r\n      <g transform=\"rotate(-17)\">\r\n        <animateTransform attributeName=\"transform\" type=\"rotate\" values=\"-17;12;-25;-17\" dur=\"4.3s\" repeatCount=\"indefinite\"/>\r\n        <use href=\"#samara\"/>\r\n      </g>\r\n    </g>\r\n  </defs>\r\n  <g class=\"wind-lane\">\r\n    <use href=\"#turning-wing\" x=\"6%\" y=\"37%\">\r\n      <animate attributeName=\"x\" values=\"6%;8%;5%;8.5%;8%;3%;4%;6%\" keyTimes=\"0;.16;.31;.48;.59;.60;.81;1\" dur=\"17s\" repeatCount=\"indefinite\"/>\r\n      <animate attributeName=\"y\" values=\"37%;48%;59%;73%;83%;4%;20%;37%\" keyTimes=\"0;.16;.31;.48;.59;.60;.81;1\" dur=\"17s\" repeatCount=\"indefinite\"/>\r\n      <animate attributeName=\"opacity\" values=\"1;1;0;0;1;1\" keyTimes=\"0;.49;.58;.62;.72;1\" dur=\"17s\" repeatCount=\"indefinite\"/>\r\n    </use>\r\n  </g>\r\n  <use class=\"far-seed\" href=\"#distant-wing\" x=\"13%\" y=\"13%\" opacity=\".62\">\r\n    <animate attributeName=\"x\" values=\"13%;15%;18%;11%;13%\" keyTimes=\"0;.36;.58;.6;1\" dur=\"23s\" repeatCount=\"indefinite\"/>\r\n    <animate attributeName=\"y\" values=\"13%;23%;34%;-3%;13%\" keyTimes=\"0;.36;.58;.6;1\" dur=\"23s\" repeatCount=\"indefinite\"/>\r\n    <animate attributeName=\"opacity\" values=\".62;.62;0;0;.62;.62\" keyTimes=\"0;.39;.56;.65;.79;1\" dur=\"23s\" repeatCount=\"indefinite\"/>\r\n  </use>\r\n</svg>\r\n";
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
