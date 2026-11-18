import { describe, expect, it } from 'vitest';
import { defaultCoverAppearance, deriveCoverAppearance, lightCoverAppearance } from '../src/player/coverPalette';
const samples = (...regions: [number[], number][]) => regions.flatMap(([color, count]) => Array.from({ length: count }, () => [...color, 255]).flat());
const channels = (value: string) => value.match(/\d+/g)!.map(Number);
const luminance = (value: string) => channels(value).map(v => v / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i]!, 0);
const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
const saturation = (value: string) => { const c = channels(value).map(v => v / 255), max = Math.max(...c), min = Math.min(...c); return max === min ? 0 : (max - min) / (1 - Math.abs(max + min - 1)); };
describe('artwork appearance', () => {
  it('follows distinct cover hues without selecting black margins or white lettering', () => {
    const red = deriveCoverAppearance(samples([[0, 0, 0], 55], [[255, 255, 255], 20], [[185, 40, 50], 25]));
    const blue = deriveCoverAppearance(samples([[0, 0, 0], 55], [[255, 255, 255], 20], [[30, 75, 185], 25]));
    expect(channels(red.accent)[0]).toBeGreaterThan(channels(red.accent)[2]!);
    expect(channels(blue.accent)[2]).toBeGreaterThan(channels(blue.accent)[0]!);
  });
  it('does not let a tiny bright logo override the substantial cover color', () => {
    const result = deriveCoverAppearance(samples([[40, 135, 95], 98], [[255, 0, 0], 2]));
    const [r, g] = channels(result.accent);
    expect(g).toBeGreaterThan(r!);
  });
  it.each([[185, 40, 50], [30, 75, 185], [40, 135, 95]])('retains visible artwork color in lyrics and play buttons in both themes for %j', (r, g, b) => {
    const dark = deriveCoverAppearance(samples([[r, g, b], 100]));
    const light = lightCoverAppearance(dark);
    const originalSaturation = saturation(`rgb(${r}, ${g}, ${b})`);
    for (const palette of [dark, light]) {
      expect(saturation(palette.lyric)).toBeGreaterThan(originalSaturation * .85);
      expect(saturation(palette.accent)).toBeGreaterThan(originalSaturation * .85);
      expect(contrast(palette.lyric, palette.surface)).toBeGreaterThanOrEqual(7);
      expect(contrast(palette.accent, palette.onAccent)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each([[10, 20, 150], [250, 220, 20], [30, 230, 90], [190, 25, 140], [8, 8, 8], [250, 250, 250]])('keeps text and button icons readable for %j', (r, g, b) => {
    const palette = deriveCoverAppearance(samples([[r, g, b], 100]));
    expect(contrast(palette.lyric, palette.surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(palette.muted, palette.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.accent, palette.onAccent)).toBeGreaterThanOrEqual(4.5);
  });
  it('keeps monochrome artwork neutral', () => {
    const palette = deriveCoverAppearance(samples([[20, 20, 20], 50], [[230, 230, 230], 50]));
    const [r, g, b] = channels(palette.accent);
    expect(r).toBe(g); expect(g).toBe(b);
  });
  it('falls back for empty or fully transparent artwork', () => {
    expect(deriveCoverAppearance([])).toEqual(defaultCoverAppearance);
    expect(deriveCoverAppearance([255, 0, 0, 0])).toEqual(defaultCoverAppearance);
  });
  it.each([[10, 20, 150], [250, 220, 20], [30, 230, 90], [190, 25, 140], [8, 8, 8], [250, 250, 250]])('generates readable light-mode text and white button icons for %j', (r, g, b) => {
    const palette = lightCoverAppearance(deriveCoverAppearance(samples([[r, g, b], 100])));
    expect(luminance(palette.surface)).toBeGreaterThan(.8);
    expect(contrast(palette.lyric, palette.surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(palette.muted, palette.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.accent, palette.onAccent)).toBeGreaterThanOrEqual(4.5);
  });
});
