type Rgb = [number, number, number];
export interface CoverAppearance { accent: string; lyric: string; muted: string; near: string; surface: string; onAccent: string }
export const defaultCoverAppearance: CoverAppearance = { accent: 'rgb(213, 185, 158)', lyric: 'rgb(242, 228, 210)', muted: 'rgb(156, 167, 179)', near: 'rgb(186, 192, 200)', surface: 'rgb(17, 23, 34)', onAccent: 'rgb(18, 25, 33)' };
const rgb = (color: Rgb) => `rgb(${color.map(Math.round).join(', ')})`;
const mix = (a: Rgb, b: Rgb, ratio: number): Rgb => a.map((channel, i) => channel * (1 - ratio) + b[i]! * ratio) as Rgb;
const luminance = (color: Rgb) => color.map(channel => { const v = channel / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, value, i) => sum + value * [ .2126, .7152, .0722 ][i]!, 0);
const contrast = (a: Rgb, b: Rgb) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
function readable(color: Rgb, background: Rgb, ratio = 4.5, target: Rgb = [255, 255, 255]): Rgb {
  for (let step = 0; step <= 20; step++) { const candidate = mix(color, target, step / 20); if (contrast(candidate, background) >= ratio) return candidate; }
  return target;
}
function hsl([r, g, b]: Rgb): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min, light = (max + min) / 2;
  if (!delta) return [0, 0, light];
  const hue = max === r ? ((g - b) / delta + (g < b ? 6 : 0)) / 6 : max === g ? ((b - r) / delta + 2) / 6 : ((r - g) / delta + 4) / 6;
  return [hue, delta / (1 - Math.abs(2 * light - 1)), light];
}
function fromHsl(hue: number, saturation: number, light: number): Rgb {
  const a = saturation * Math.min(light, 1 - light);
  return [0, 8, 4].map(offset => { const k = (offset + hue * 12) % 12; return 255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }) as Rgb;
}
function readableTone(hue: number, saturation: number, light: number, background: Rgb, ratio: number, direction: 1 | -1): Rgb {
  // Change lightness rather than mixing white/black into the artwork's hue.
  for (let step = 0; step <= 100; step++) {
    const l = Math.max(0, Math.min(1, light + direction * step * .01));
    const color = fromHsl(hue, saturation, l);
    if (contrast(color.map(Math.round) as Rgb, background.map(Math.round) as Rgb) >= ratio) return color;
  }
  return direction === 1 ? [255, 255, 255] : [0, 0, 0];
}

/** Preserve the artwork hue while generating dark ink and a lightly tinted paper surface. */
export function lightCoverAppearance(dark: CoverAppearance): CoverAppearance {
  const color = dark.accent.match(/\d+/g)!.map(Number) as Rgb;
  const [hue, saturation] = hsl(color);
  const surface = fromHsl(hue, saturation * .18, .965);
  const ink: Rgb = [0, 0, 0], white: Rgb = [255, 255, 255];
  const accent = readableTone(hue, saturation, .43, white, 4.5, -1);
  return {
    accent: rgb(readable(accent, white, 4.5, ink)),
    lyric: rgb(readableTone(hue, saturation, .39, surface, 7, -1)),
    muted: rgb(readable(fromHsl(hue, saturation * .2, .4), surface, 4.5, ink)),
    near: rgb(readable(fromHsl(hue, saturation * .25, .33), surface, 4.5, ink)),
    surface: rgb(surface), onAccent: rgb(white),
  };
}

/** Prefer a substantial colored region over black borders, white lettering or a tiny bright mark. */
export function deriveCoverAppearance(pixels: ArrayLike<number>): CoverAppearance {
  const bins = new Map<string, { sum: Rgb; weight: number }>();
  let total = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = (pixels[i + 3] ?? 0) / 255;
    if (alpha < .5) continue;
    const sample: Rgb = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    const key = sample.map(channel => Math.floor(channel / 32)).join(':');
    const bin = bins.get(key) || { sum: [0, 0, 0] as Rgb, weight: 0 };
    bin.sum = bin.sum.map((channel, j) => channel + sample[j]! * alpha) as Rgb;
    bin.weight += alpha; total += alpha; bins.set(key, bin);
  }
  if (!total) return { ...defaultCoverAppearance };
  const swatches = [...bins.values()].map(bin => ({ color: bin.sum.map(value => value / bin.weight) as Rgb, weight: bin.weight }));
  const colored = swatches.filter(swatch => { const [, saturation, light] = hsl(swatch.color); return swatch.weight / total >= .035 && saturation > .16 && light > .09 && light < .91; });
  const dominant = (colored.length ? colored : swatches).sort((a, b) => {
    const score = (swatch: typeof a) => Math.sqrt(swatch.weight / total) * (.5 + hsl(swatch.color)[1]);
    return score(b) - score(a);
  })[0]!;
  const [hue, saturation] = hsl(dominant.color);
  const s = colored.length ? Math.max(.42, Math.min(.9, saturation * .95)) : 0;
  const surface = fromHsl(hue, s * .25, .085);
  const onAccent: Rgb = [18, 25, 33];
  const accent = readableTone(hue, s, .64, onAccent, 4.5, 1);
  return {
    accent: rgb(readable(accent, onAccent)),
    lyric: rgb(readableTone(hue, s, .67, surface, 7, 1)),
    near: rgb(readable(mix(accent, [190, 197, 206], .62), surface)),
    muted: rgb(readable(mix(accent, [139, 151, 165], .82), surface)),
    surface: rgb(surface), onAccent: rgb(onAccent),
  };
}
