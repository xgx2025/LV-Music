import { ref, watch } from 'vue';

export const moods = [
  { id: 'none', label: '无氛围', detail: '保留原有播放画面' },
  { id: 'sunset', label: '落日侧影', detail: '金色日轮沉向群山，斜光穿过唱片' },
  { id: 'rain', label: '雨夜靠窗', detail: '青蓝与玫红的楼影，在斜雨中倒映' },
  { id: 'print', label: '声纹拓印', detail: '荧光波峰流动，刻光随乐句扫过' },
] as const;
export type ListeningMood = typeof moods[number]['id'];
export function parseMood(value: string | null): ListeningMood {
  return moods.find(mood => mood.id === value)?.id ?? 'none';
}
export function useListeningMood() {
  const key = 'lvdong.player.listeningMood';
  const mood = ref<ListeningMood>('none');
  try { mood.value = parseMood(localStorage.getItem(key)); } catch {}
  watch(mood, value => { try { localStorage.setItem(key, value); } catch {} });
  return mood;
}
