import { effectScope, nextTick } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { moods, parseMood, useListeningMood } from '../src/player/listeningMood';

afterEach(() => vi.unstubAllGlobals());

it('recognizes registered moods and falls back for unknown preferences', () => {
  for (const mood of moods) expect(parseMood(mood.id)).toBe(mood.id);
  expect(parseMood(null)).toBe('none');
  expect(parseMood('obsolete')).toBe('none');
});

it('restores and saves the selected mood independently of the player theme', async () => {
  const storage = { getItem: vi.fn(() => 'rain'), setItem: vi.fn() };
  vi.stubGlobal('localStorage', storage);
  const scope = effectScope();
  const mood = scope.run(useListeningMood)!;
  expect(mood.value).toBe('rain');
  mood.value = 'print';
  await nextTick();
  expect(storage.setItem).toHaveBeenCalledWith('lvdong.player.listeningMood', 'print');
  scope.stop();
});
