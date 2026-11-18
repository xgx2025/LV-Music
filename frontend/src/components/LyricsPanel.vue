<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { coverUrl } from "../api/legacy";
import { usePlayerStore } from "../stores/player";
import { parseLyrics, lyricIndex, type LyricLine } from "../player/lyrics";
import { qqMusic } from "../api/qqMusic";
import { useSessionStore } from "../stores/session";
const props = withDefaults(defineProps<{ path?: string | null; active?: boolean; qqSongId?: string | null; immersive?: boolean }>(), { active: true, immersive: false });
const emit = defineEmits<{ lineStep: [index: number | null] }>();
const player = usePlayerStore();
const session = useSessionStore();
const failed = ref(false), retry = ref(0);
const lines = ref<LyricLine[]>([]), plain = ref(""), status = ref(""), container = ref<HTMLElement>();
const following = ref(true);
const current = computed(() => props.active === false ? -1 : lyricIndex(lines.value, player.position));
watch(() => lines.value.length ? Math.max(0, current.value + 1) : null, index => emit('lineStep', index), { immediate: true });
// LRC timestamps describe a whole line, so the trace follows the line, not individual words.
const lineProgress = computed(() => {
  const start = lines.value[current.value]?.time;
  const end = lines.value[current.value + 1]?.time ?? player.duration;
  return start === undefined || end <= start ? 0 : Math.max(0, Math.min(1, (player.position - start) / (end - start)));
});
watch(() => [props.path, props.qqSongId, session.revision, retry.value] as const, async ([path, qqSongId], _, cleanup) => {
  const controller = new AbortController(); cleanup(() => controller.abort());
  lines.value = []; plain.value = ""; failed.value = false;
  following.value = true;
  const url = coverUrl(path || null);
  if (!url && !qqSongId) { status.value = "暂无歌词"; return; }
  status.value = "正在加载歌词…";
  try {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    let text: string;
    if (qqSongId) text = (await qqMusic.lyrics(qqSongId, signal)).lyric;
    else {
      const response = await fetch(url!, { signal });
      if (!response.ok) throw new Error();
      text = await response.text();
    }
    if (controller.signal.aborted) return;
    lines.value = parseLyrics(text);
    if (!lines.value.length) plain.value = text;
    status.value = text.trim() ? "" : "暂无歌词";
  } catch { if (!controller.signal.aborted) { status.value = "歌词暂时无法加载，不影响播放"; failed.value = true; } }
}, { immediate: true });
async function follow(behavior?: ScrollBehavior) {
  await nextTick();
  const row = container.value?.querySelector<HTMLElement>('[aria-current="true"]');
  if (row && container.value) container.value.scrollTo({ top: row.offsetTop - container.value.offsetTop - container.value.clientHeight * (props.immersive ? .45 : .5) + row.clientHeight / 2, behavior: behavior || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') });
}
watch(current, () => { if (following.value) void follow(); });
watch(container, (element, _old, cleanup) => {
  if (!element || !props.immersive) return;
  const observer = new ResizeObserver(() => { if (following.value) void follow('auto'); });
  observer.observe(element);
  cleanup(() => observer.disconnect());
});
function browse() { if (props.immersive) following.value = false; }
function browseKeyboard(event: KeyboardEvent) { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) browse(); }
function seek(time: number) { player.seek(time); following.value = true; void follow(); }
</script>
<template>
  <section class="lyrics-panel" :class="{ 'immersive-lyrics': immersive, 'is-following': following }" :style="immersive ? { '--line-progress': lineProgress } : undefined" aria-label="歌词">
    <div v-if="status" class="lyric-status"><span v-if="immersive" class="lyric-overline">LET THE MUSIC SPEAK</span><p role="status">{{ status }}</p><p v-if="immersive && !failed" class="lyric-hint">让旋律，填满此刻。</p><button v-if="failed" type="button" @click="retry++">重新加载歌词</button></div>
    <div v-if="!status && lines.length" ref="container" class="lyrics-scroll" tabindex="0" aria-label="滚动查看歌词" @wheel.passive="browse" @touchstart.passive="browse" @pointerdown="browse" @keydown="browseKeyboard">
      <button v-for="(line, i) in lines" :key="i" :aria-current="current === i" :class="{ 'near-line': Math.abs(current - i) <= 1, 'distant-line': Math.abs(current - i) > 3, 'instrumental-line': !line.text.trim() }" :disabled="active === false || !player.duration" :title="`从 ${Math.floor(line.time / 60)}:${Math.floor(line.time % 60).toString().padStart(2, '0')} 播放`" @click="seek(line.time)"><span class="lyric-text">{{ line.text || '· · ·' }}</span><small v-if="immersive" aria-hidden="true">{{ Math.floor(line.time / 60) }}:{{ Math.floor(line.time % 60).toString().padStart(2, '0') }}</small></button>
    </div>
    <pre v-else-if="!status" class="plain-lyrics">{{ plain }}</pre>
  </section>
</template>
<style scoped>
.immersive-lyrics { position: relative; width: 100%; height: 100%; min-height: 0; margin: 0; padding: 0; background: transparent; border: 0; box-shadow: none; text-align: left; }
.immersive-lyrics .lyrics-scroll { position: relative; height: 100%; padding: 38vh 0; padding-block: 42cqh 48cqh; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; mask-image: linear-gradient(transparent, #000 13%, #000 79%, transparent); scroll-behavior: auto; }
.immersive-lyrics .lyrics-scroll::-webkit-scrollbar { display: none; }
.immersive-lyrics .lyrics-scroll button { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; min-height: 49px; padding: 12px 18px 12px 22px; border: 0; border-radius: 0; box-shadow: none; background: transparent; color: #939ba4; text-align: left; font-size: 17px; font-weight: 400; letter-spacing: .035em; line-height: 1.65; transition: color .35s, opacity .35s, transform .35s; }
.immersive-lyrics .lyrics-scroll button.near-line { color: #b1b7be; }
.immersive-lyrics .lyrics-scroll button.distant-line { color: #74808e; }
.immersive-lyrics .lyrics-scroll button.instrumental-line span { font-size: 16px; letter-spacing: .35em; }
.immersive-lyrics .lyrics-scroll button span { flex: 1; }
.immersive-lyrics .lyrics-scroll button:disabled { opacity: 1; cursor: default; }
.immersive-lyrics .lyrics-scroll button[aria-current='true'] { color: #f2e4d2; font-weight: 500; text-shadow: 0 0 22px #e8b18b30; transform: translateX(3px); }
.immersive-lyrics .lyrics-scroll button[aria-current='true']::before { content: ''; position: absolute; left: 1px; top: calc(50% - 2px); width: 4px; height: 4px; border-radius: 50%; background: #d5b99e; box-shadow: 0 0 12px #d5b99e70; }
.immersive-lyrics .lyrics-scroll button:hover:not(:disabled) { color: #e5cab0; background: transparent; transform: translateX(3px); }
.immersive-lyrics .lyrics-scroll button:focus-visible { outline-offset: -3px; border-radius: 6px; }
.immersive-lyrics .lyrics-scroll small { opacity: 0; font: 10px monospace; color: #d6af78; transition: opacity .2s; }
.immersive-lyrics .lyrics-scroll button:is(:hover, :focus-visible) small { opacity: 1; }
.lyric-status { height: 100%; display: flex; flex-direction: column; justify-content: center; }
.lyric-status > p { margin-block: 10px; }
.immersive-lyrics .lyric-status > p { color: #ede8df; font-size: 21px; font-weight: 400; }
.lyric-overline { font: 10px Georgia, serif; letter-spacing: .24em; color: #b2a28b; margin-bottom: 10px; }
.immersive-lyrics .lyric-status > .lyric-hint { color: #aba9a0; font-size: 14px; letter-spacing: .08em; }
.immersive-lyrics .lyric-status button { align-self: start; margin-top: 14px; border: 1px solid #ffffff20; background: transparent; color: #d6af78; }
.immersive-lyrics .plain-lyrics { height: 100%; overflow-y: auto; white-space: pre-wrap; font-family: inherit; font-size: 17px; line-height: 2.4; color: #dad5cb; margin: 0; padding-block: 60px; }
@media(max-width: 760px) { .immersive-lyrics .lyrics-scroll button { font-size: 16px; min-height: 47px; padding-block: 11px; } }
@media(prefers-reduced-motion: reduce) { .immersive-lyrics * { transition: none !important; } }
</style>
