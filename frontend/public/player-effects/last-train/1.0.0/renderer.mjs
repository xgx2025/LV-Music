const artwork = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100%\" height=\"100%\">\r\n  <style>\r\n    @media (max-width: 760px) { .trackside { transform: scale(.19, .33); transform-origin: 0 58% } }\r\n  </style>\r\n  <defs>\r\n    <linearGradient id=\"cabin\" x1=\"0\" y1=\"0\" x2=\".25\" y2=\"1\">\r\n      <stop stop-color=\"#ffe9b7\"/><stop offset=\".2\" stop-color=\"#e7c18a\"/>\r\n      <stop offset=\".63\" stop-color=\"#c89969\"/><stop offset=\"1\" stop-color=\"#946d54\"/>\r\n    </linearGradient>\r\n    <linearGradient id=\"wet-glass\" x2=\"0\" y2=\"1\">\r\n      <stop stop-color=\"#f4c794\" stop-opacity=\".42\"/><stop offset=\"1\" stop-color=\"#da9b65\" stop-opacity=\"0\"/>\r\n    </linearGradient>\r\n    <linearGradient id=\"distance\">\r\n      <stop stop-color=\"white\" stop-opacity=\".8\"/><stop offset=\".56\" stop-color=\"white\"/>\r\n      <stop offset=\"1\" stop-color=\"white\" stop-opacity=\"0\"/>\r\n    </linearGradient>\r\n    <mask id=\"verge\" maskUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"350\" height=\"120\">\r\n      <rect width=\"350\" height=\"120\" fill=\"url(#distance)\"/>\r\n    </mask>\r\n    <g id=\"lit-window\">\r\n      <rect x=\"-1\" y=\"-1\" width=\"47\" height=\"27\" rx=\"3.4\" fill=\"#302e30\" opacity=\".85\"/>\r\n      <rect width=\"45\" height=\"24\" rx=\"2.5\" fill=\"url(#cabin)\"/>\r\n      <path d=\"M1 2h43\" stroke=\"#fff2c9\" stroke-width=\"1.6\"/>\r\n      <path d=\"M6 0h8l-6 24H2Z\" fill=\"#fff4cf\" opacity=\".16\"/>\r\n      <path d=\"M22 0v24\" stroke=\"#594a3e\" stroke-width=\"1.8\"/>\r\n      <path d=\"M0 23h45\" stroke=\"#e8bc86\" stroke-width=\"1\"/>\r\n      <path d=\"M-1 29h46l-9 11H-5Z\" fill=\"url(#wet-glass)\" opacity=\".57\"/>\r\n    </g>\r\n    <g id=\"carriage\">\r\n      <path d=\"M-6-4H175M-8 29h182\" stroke=\"#b3af98\" stroke-width=\"1\" opacity=\".38\"/>\r\n      <use href=\"#lit-window\"/>\r\n      <use href=\"#lit-window\" x=\"52\" opacity=\".72\"/>\r\n      <use href=\"#lit-window\" x=\"125\"/>\r\n      <!-- A seat back and a half-drawn blind break the rhythm of the lit panes. -->\r\n      <path d=\"M29 23v-5q4-4 9-1l2 6ZM54 1h41v7H54Z\" fill=\"#584a43\" opacity=\".83\"/>\r\n      <path d=\"M104-2v28m12-28v28\" fill=\"none\" stroke=\"#957f68\" opacity=\".65\"/>\r\n    </g>\r\n    <g id=\"passage\" mask=\"url(#verge)\" opacity=\".74\">\r\n      <g transform=\"translate(0 59) skewY(-6) skewX(-9)\">\r\n        <g>\r\n          <animate attributeName=\"opacity\" calcMode=\"discrete\" values=\"1;0;1\" keyTimes=\"0;.16;.84\" dur=\"44s\" repeatCount=\"indefinite\"/>\r\n          <animateTransform attributeName=\"transform\" type=\"translate\" values=\"0 0;-640 0;-640 0;360 0;0 0\" keyTimes=\"0;.15;.83;.84;1\" dur=\"44s\" repeatCount=\"indefinite\"/>\r\n          <use href=\"#carriage\"/>\r\n          <use href=\"#carriage\" x=\"209\" opacity=\".84\"/>\r\n          <use href=\"#carriage\" x=\"419\" opacity=\".88\"/>\r\n          <path d=\"M599 6v13\" stroke=\"#df8265\" stroke-width=\"3\" stroke-linecap=\"round\"/>\r\n        </g>\r\n      </g>\r\n    </g>\r\n  </defs>\r\n  <g class=\"trackside\">\r\n    <use href=\"#passage\" y=\"50%\"/>\r\n  </g>\r\n</svg>\r\n";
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
