                                                                                                           

// Each facet samples a slightly offset part of the same cover. The centre stays clear.
export function mount({surface,initial}              )           {
  const glass = document.createElement('div');
  glass.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit';
  const facets = [
    ['polygon(0 0,35% 0,8% 100%,0 100%)','112deg',-1],
    ['polygon(88% 0,100% 0,100% 100%,58% 100%)','-68deg',1],
  ]         ;
  const panes = facets.map(([clip,angle,direction]) => {
    const pane = document.createElement('div'), image = document.createElement('img');
    pane.style.cssText = `position:absolute;inset:0;clip-path:${clip};backdrop-filter:contrast(1.15);overflow:hidden`;
    image.alt = ''; image.referrerPolicy = 'no-referrer';
    image.style.cssText = 'width:100%;height:100%;object-fit:cover;opacity:.68';
    const sheen = document.createElement('div');
    sheen.style.cssText = `position:absolute;inset:-12%;background:linear-gradient(${angle},transparent 10%,#d0f5ff47 32%,#fff9 33%,transparent 35%,#ffc9af40 49%,transparent 57%);mix-blend-mode:screen`;
    pane.append(image,sheen); glass.append(pane);
    return {image,sheen,direction};
  });
  surface.append(glass);
  let phase = 0, elapsed = 0, intensity = 0, artwork                    ;
  function draw() {
    const offset = Math.sin(phase) * intensity;
    for (const {image,sheen,direction} of panes) {
      image.style.transform = `translateX(${direction * (1.8 + offset) * intensity}%) scale(${1 + intensity * .075})`;
      sheen.style.transform = `translateX(${direction * offset * 9}%)`;
    }
  }
  function update({params,signals}               ) {
    intensity = Number(params.intensity);
    if (artwork !== signals.artwork) {
      artwork = signals.artwork;
      for (const {image} of panes) {
        image.hidden = !artwork;
        if (artwork) image.src = artwork; else image.removeAttribute('src');
      }
    }
    glass.style.opacity = String(intensity);
    glass.style.filter = signals.theme === 'light' ? 'contrast(1.12)' : 'brightness(1.08)';
    draw();
  }
  update(initial);
  return {
    update,
    frame(deltaMs) {
      elapsed += deltaMs;
      if (elapsed < 32) return;
      phase = (phase + elapsed / 3800) % (Math.PI*2); elapsed = 0;
      draw();
    },
    destroy() {
      for (const {image} of panes) image.removeAttribute('src');
      glass.remove();
    },
  };
}
