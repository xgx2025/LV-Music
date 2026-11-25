import type { MountContext, RendererState } from '../../frontend/src/player/effects/contract.ts';

// The build embeds the transparent artwork so a blob-loaded module is self-contained.
declare const pendantSource: string;

export async function mount({ surface, signal, initial }: MountContext) {
  const clip = document.createElement('div');
  clip.className = 'otter-clip';
  clip.style.cssText = 'position:absolute;top:16%;right:.6%;width:24%;aspect-ratio:1;pointer-events:none';
  const pendant = new Image();
  pendant.alt = '';
  pendant.draggable = false;
  pendant.style.cssText = 'display:block;width:100%;height:100%;transform-origin:46% 7%;filter:drop-shadow(0 1.4px 1px #1d120d80)';
  pendant.src = pendantSource;
  await pendant.decode();
  signal.throwIfAborted();

  // The short wire passes through the jump ring and stays fixed to the sleeve.
  const wire = document.createElement('i');
  wire.style.cssText = 'position:absolute;left:45%;top:-6%;width:2.1%;height:13.5%;min-width:1px;border-radius:100%;background:linear-gradient(90deg,#554332,#f5dfaa 43%,#806441);box-shadow:.5px .5px 1px #372c1b99';
  const rivet = document.createElement('i');
  rivet.style.cssText = 'position:absolute;left:42%;top:-7%;width:8%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 38% 30%,#ffedb9,#ad8750 37%,#57412e 72%);box-shadow:0 .6px 1px #372c1b88';
  clip.append(pendant, wire, rivet);
  surface.append(clip);
  let track: string | undefined;
  let seek: number | undefined;
  let swung = false;
  let motion: Animation | undefined;
  function settle() {
    motion?.cancel();
    motion = undefined;
  }
  function update({ signals, params, width, height }: RendererState) {
    if (signals.trackKey !== track) {
      settle();
      track = signals.trackKey;
      swung = false;
    } else if (signals.seekRevision !== seek) {
      settle();
      swung = true;
    }
    seek = signals.seekRevision;
    if (signals.focused || params.swing === false || !signals.visible || !width || !height) {
      settle();
      if (signals.playing) swung = true;
      return;
    }
    if (!track || track === 'empty' || !signals.playing) {
      if (motion?.playState === 'running') motion.pause();
      return;
    }
    if (motion?.playState === 'paused') motion.play();
    if (swung) return;
    swung = true;
    if ((signals.position ?? 0) > 2.5) return;
    motion = pendant.animate(
      [0, -6, 3.8, -2.2, 1, -.35, 0].map(angle => ({
        transform: `rotate(${angle}deg)`, easing: 'ease-in-out',
      })),
      { duration: 2280 },
    );
  }
  update(initial);
  return { update, destroy() { settle(); clip.remove(); } };
}
