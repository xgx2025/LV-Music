import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

export type PlayerThemePreference = 'dark' | 'light' | 'system';
const storageKey = 'lvdong.player.theme';
const parse = (value: string | null): PlayerThemePreference => value === 'light' || value === 'system' ? value : 'dark';

export function usePlayerTheme() {
  let saved: PlayerThemePreference = 'dark';
  try { saved = parse(localStorage.getItem(storageKey)); } catch { /* In-memory settings work when storage is blocked. */ }
  const preference = ref<PlayerThemePreference>(saved);
  const media = matchMedia('(prefers-color-scheme: dark)');
  const systemDark = ref(media.matches);
  const theme = computed(() => preference.value === 'system' ? systemDark.value ? 'dark' : 'light' : preference.value);
  const onSystemChange = (event: MediaQueryListEvent) => { systemDark.value = event.matches; };
  const onStorageChange = (event: StorageEvent) => { if (event.key === storageKey || event.key === null) preference.value = parse(event.newValue); };
  watch(preference, value => { try { localStorage.setItem(storageKey, value); } catch { /* The current selection still applies. */ } }, { flush: 'sync' });
  onMounted(() => { media.addEventListener('change', onSystemChange); window.addEventListener('storage', onStorageChange); });
  onBeforeUnmount(() => { media.removeEventListener('change', onSystemChange); window.removeEventListener('storage', onStorageChange); });
  return { preference, theme };
}
