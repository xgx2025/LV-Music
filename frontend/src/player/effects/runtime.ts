import { h, render } from 'vue';
import ListeningScene from '../../components/ListeningScene.vue';
import GrooveStrip from '../../components/GrooveStrip.vue';
import RoomAtmosphere from '../../components/RoomAtmosphere.vue';
import nightWindow from '../../assets/night-window.webp';
import edgeGlint from '../../assets/edge-glint.png';
import { assetUrl, resource } from './library';
import { check, type Effect, type Mount, type Params, type Renderer, type RendererState, type Signals } from './contract';

const modules = new Map<string, Mount>();
const sceneArtwork: Readonly<Partial<Record<string, string>>> = { city: nightWindow, reflection: edgeGlint };

function layerImage(url: string, signal: AbortSignal) {
  return resource(url, signal, async response => {
    const blob = await response.blob();
    signal.throwIfAborted();
    const image = new Image();
    image.alt = '';
    const source = URL.createObjectURL(blob);
    const release = () => URL.revokeObjectURL(source);
    signal.addEventListener('abort', release, { once: true });
    try {
      image.src = source;
      await image.decode();
      signal.throwIfAborted();
      return image;
    } catch (error) {
      signal.removeEventListener('abort', release);
      release();
      throw error;
    }
  });
}

function builtin(id: string, surface: HTMLElement): Renderer {
  let previous: Signals | undefined, pulse = 0;
  return {
    update({signals}) {
      const s = signals as Signals;
      const running = s.playing && s.visible && !s.reduced;
      const step = s.line ?? Math.floor(s.position / 4);
      if (previous && running && previous.playing && previous.visible && previous.trackKey === s.trackKey
        && previous.seekRevision === s.seekRevision && Math.abs(s.position - previous.position) < 1.6
        && step === (previous.line ?? Math.floor(previous.position / 4)) + 1) pulse++;
      else if (!running || previous?.trackKey !== s.trackKey || previous?.seekRevision !== s.seekRevision) pulse = 0;
      previous = s;
      if (id === 'original-light') render(h(RoomAtmosphere,{artwork:s.artwork,trackKey:s.trackKey,primary:s.primary,secondary:s.secondary,paletteStatus:s.paletteStatus,playing:running}),surface);
      else if (id === 'groove') render(h(GrooveStrip,{step}),surface);
      else {
        check(['city','reflection','rainfall','sunset-light','contour'].includes(id),'未安装此内置渲染器');
        render(h(ListeningScene,{renderer:id,running,lyricsView:s.lyricsView,pulse}),surface);
      }
    },
    destroy() { render(null,surface); },
  };
}
export class FrameClock {
  private callbacks = new Set<(delta: number)=>void>();
  private frame = 0;
  private last = 0;
  private tick = (now: number) => {
    this.frame = 0;
    const delta = this.last ? Math.min(64, now-this.last) : 0;
    this.last = now;
    for (const cb of this.callbacks) cb(delta);
    if (this.callbacks.size && !this.frame) this.frame = requestAnimationFrame(this.tick);
  };
  toggle(cb: (delta:number)=>void, on: boolean) {
    if (on) this.callbacks.add(cb); else this.callbacks.delete(cb);
    if (!this.callbacks.size) { cancelAnimationFrame(this.frame); this.frame = this.last = 0; }
    else if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }
}

export interface Layer {
  effect: Effect; surface: HTMLElement; staticMode: boolean;
  update(signals: Signals, params: Params): void; dispose(): void;
}
export async function prepareLayer(effect: Effect, parent: HTMLElement, signals: Signals, params: Params,
  clock: FrameClock, transaction: AbortSignal, restore: boolean, report: (message:string)=>void): Promise<Layer> {
  const controller = new AbortController();
  const signal = controller.signal;
  const surface = document.createElement('div');
  surface.className = 'effect-layer';
  surface.dataset.effect = effect.id;
  surface.style.visibility = 'hidden';
  parent.append(surface);
  let renderer: Renderer | undefined, still: HTMLImageElement | undefined;
  let current = signals, values = params, ready = false;
  let failure: string | undefined;
  let width = parent.clientWidth, height = parent.clientHeight;
  const state = (): RendererState => ({
    signals: effect.renderer.kind === 'builtin' ? current :
      Object.freeze(Object.fromEntries((effect.signals ?? []).map(key => [key,current[key]]))),
    params: Object.freeze({...values}), width, height,
  });
  function fallback(message: string) {
    if (signal.aborted) return;
    failure = message;
    if (!ready) return;
    clock.toggle(frame,false);
    const broken = renderer;
    renderer = undefined;
    try { broken?.destroy(); } catch { /* A failed renderer cannot retain its surface. */ } finally {
      surface.replaceChildren(...(still ? [still] : []));
      report(message + (still ? '，显示静态画面' : '，已暂时停用'));
    }
  }
  function frame(delta:number) {
    try { renderer?.frame?.(delta); } catch { fallback('效果绘制中断'); }
  }
  function update(s: Signals, p: Params) {
    current = s; values = p;
    try { renderer?.update(state()); } catch { fallback('效果更新失败'); }
    clock.toggle(frame,Boolean(ready && renderer?.frame && s.playing && s.visible && !s.reduced && width && height));
  }
  surface.addEventListener('webglcontextlost',() => fallback('图形上下文已丢失'),{capture:true,signal});
  const size = new ResizeObserver(() => {
    width = parent.clientWidth; height = parent.clientHeight;
    update(current,values);
  });
  const dispose = () => {
    transaction.removeEventListener('abort',dispose);
    controller.abort(); size.disconnect(); clock.toggle(frame,false);
    try { renderer?.destroy(); } catch { /* Continue disposing the rest of the composition. */ } finally {
      renderer = undefined; surface.remove();
    }
  };
  transaction.addEventListener('abort',dispose,{once:true});
  try {
    transaction.throwIfAborted();
    if (effect.fallback) still = await layerImage(assetUrl(effect,effect.fallback.src),signal);
    signal.throwIfAborted();
    if (signals.reduced && still) surface.append(still);
    else {
      try {
        for (const capability of effect.requires) {
          const available = capability === 'cover-artwork' && signals.artwork ||
            capability === 'backdrop-filter' && CSS.supports('backdrop-filter','blur(1px)') ||
            capability === 'webgl2' && typeof WebGL2RenderingContext !== 'undefined';
          check(available, '设备缺少能力 ' + capability);
        }
        if (effect.renderer.kind === 'builtin') {
          const artwork = sceneArtwork[effect.renderer.id];
          if (artwork) {
            const image = await layerImage(artwork, signal);
            signal.throwIfAborted();
            surface.style.setProperty('--scene-artwork', `url("${image.src}")`);
          }
          renderer = builtin(effect.renderer.id,surface);
        } else {
          const urlKey = assetUrl(effect,effect.renderer.entry);
          const mount = modules.get(urlKey) ?? await resource(urlKey,signal,async response => {
            check(/javascript/.test(response.headers.get('Content-Type') || ''),'模块类型错误');
            const url = URL.createObjectURL(await response.blob());
            try {
              const module = await import(/* @vite-ignore */ url);
              check(typeof module.mount === 'function','模块缺少 mount 接口');
              return module.mount as Mount;
            } finally { URL.revokeObjectURL(url); }
          });
          signal.throwIfAborted();
          modules.set(urlKey,mount);
          renderer = await mount({surface,initial:state(),signal,fail:fallback});
        }
        signal.throwIfAborted();
        check(typeof renderer.update === 'function' && typeof renderer.destroy === 'function','模块生命周期不完整');
        renderer.update(state());
        check(!failure,failure || '效果未能挂载');
      } catch (error) {
        if (!restore || !still || signal.aborted) throw error;
        renderer?.destroy(); renderer = undefined; surface.replaceChildren(still);
        report((error instanceof Error ? error.message : '装载失败') + '，显示静态画面');
      }
    }
    signal.throwIfAborted();
    transaction.removeEventListener('abort',dispose);
    ready = true;
    size.observe(parent);
    return {effect,surface,staticMode:signals.reduced,update,dispose};
  } catch (error) { dispose(); throw error; }
}
