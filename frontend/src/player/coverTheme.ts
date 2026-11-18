import { ref, watch, type Ref } from "vue";
import { defaultCoverAppearance, deriveCoverAppearance, type CoverAppearance } from './coverPalette';
import { coverSamplingUrl } from '../api/legacy';

// Canvas reads are best-effort: cross-origin or unreadable artwork keeps the original theme.
export function useCoverTheme(source: Ref<string | undefined>) {
  return useCoverPalette(source).base;
}

export function useCoverPalette(source: Ref<string | undefined>) {
  const color = ref<string>(), secondary = ref<string>();
  const status = ref<'idle' | 'loading' | 'ready' | 'unavailable'>('idle'), retry = ref(0);
  const appearance = ref<CoverAppearance>({ ...defaultCoverAppearance });
  const cache = new Map<string, { base: string; secondary?: string; appearance: CoverAppearance }>();
  watch(() => [source.value, retry.value] as const, ([url], _previous, cleanup) => {
    const reset = () => { color.value = secondary.value = undefined; appearance.value = { ...defaultCoverAppearance }; status.value = url ? 'unavailable' : 'idle'; };
    if (!url) { reset(); return; }
    const cached = cache.get(url);
    if (cached) { color.value = cached.base; secondary.value = cached.secondary; appearance.value = cached.appearance; status.value = 'ready'; return; }
    status.value = 'loading';
    // Keep the previous complete palette until the next artwork has been decoded.
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    let active = true;
    cleanup(() => { active = false; image.onload = image.onerror = null; });
    image.onload = () => {
      if (!active) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) { reset(); return; }
        context.drawImage(image, 0, 0, 16, 16);
        const pixels = context.getImageData(0, 0, 16, 16).data;
        let red = 0, green = 0, blue = 0, weight = 0;
        const swatches = new Map<string, { red: number; green: number; blue: number; weight: number }>();
        for (let i = 0; i < pixels.length; i += 4) {
          const alpha = pixels[i + 3]! / 255;
          red += pixels[i]! * alpha; green += pixels[i + 1]! * alpha; blue += pixels[i + 2]! * alpha; weight += alpha;
          if (!alpha) continue;
          const key = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!].map(channel => Math.floor(channel / 48)).join(':');
          const swatch = swatches.get(key) || { red: 0, green: 0, blue: 0, weight: 0 };
          swatch.red += pixels[i]! * alpha; swatch.green += pixels[i + 1]! * alpha; swatch.blue += pixels[i + 2]! * alpha; swatch.weight += alpha;
          swatches.set(key, swatch);
        }
        if (weight) {
          appearance.value = deriveCoverAppearance(pixels);
          status.value = 'ready';
          const average = [red, green, blue].map(value => value / weight);
          color.value = `rgb(${average.map(value => Math.round(value * .55)).join(", ")})`;
          const candidates = [...swatches.values()].filter(swatch => swatch.weight >= weight * .04);
          const score = (swatch: typeof candidates[number]) => Math.hypot(...[swatch.red, swatch.green, swatch.blue].map((value, i) => value / swatch.weight - average[i]!)) * Math.sqrt(swatch.weight);
          const accent = candidates.sort((a, b) => score(b) - score(a))[0];
          if (accent) secondary.value = `rgb(${[accent.red, accent.green, accent.blue].map(value => Math.round(value / accent.weight * .5)).join(', ')})`;
          cache.set(url, { base: color.value, secondary: secondary.value, appearance: appearance.value });
          if (cache.size > 24) cache.delete(cache.keys().next().value!);
        } else reset();
      } catch { reset(); /* Cross-origin artwork must never interrupt playback. */ }
    };
    image.onerror = () => { if (active) reset(); };
    image.src = coverSamplingUrl(url);
  }, { immediate: true });
  return { base: color, secondary, appearance, status, retryPalette: () => { retry.value++; } };
}
