<script setup lang="ts">
import { computed, ref } from "vue";
import { usePlayerStore } from "../stores/player";
import AppIcon from "./AppIcon.vue";
const props = defineProps<{ expanded: boolean; queueOpen: boolean }>();
defineEmits<{ queue: []; expand: [] }>();
const p = usePlayerStore();
const playbackState = computed(() => p.busy ? 'loading' : p.playing ? 'playing' : 'paused');
const time = (n: number) => `${Math.floor(n / 60)}:${Math.floor(n % 60).toString().padStart(2, '0')}`;
const progress = computed(() => `${p.duration ? Math.max(0, Math.min(100, p.position / p.duration * 100)) : 0}%`);
const hoverPosition = ref<number>(), hoverRatio = ref(0);
function preview(event: PointerEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  hoverRatio.value = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  hoverPosition.value = p.duration ? hoverRatio.value * p.duration : undefined;
}
</script>
<template>
  <div class="listening-controls" :class="{ 'is-room': props.expanded }">
    <label class="listening-timeline" :style="{ '--progress': progress }">
      <span>{{ time(p.position) }}</span>
      <span class="timeline-rail" @pointermove="preview" @pointerleave="hoverPosition = undefined"><input aria-label="播放进度" :aria-valuetext="`${time(p.position)}，共 ${time(p.duration)}`" type="range" min="0" :max="p.duration || 1" step="0.1" :value="p.position" :disabled="!p.duration" @input="p.seek(Number(($event.target as HTMLInputElement).value))" /><span v-if="p.playing && p.duration" class="timeline-spark" :style="{ left: `clamp(5px, ${progress}, calc(100% - 5px))` }" aria-hidden="true"></span><span v-if="hoverPosition !== undefined" class="timeline-preview" :style="{ left: `clamp(18px, ${hoverRatio * 100}%, calc(100% - 18px))` }" aria-hidden="true">{{ time(hoverPosition) }}</span></span>
      <span>{{ time(p.duration) }}</span>
    </label>
    <div class="listening-transport">
      <div class="listening-playback">
        <button class="mode-control" :aria-label="`播放模式：${p.modeLabel}`" :title="`${p.modeLabel}，点击切换`" @click="p.cycleMode()"><AppIcon :name="p.playMode === 'single' ? 'repeat-one' : p.playMode === 'random' ? 'shuffle' : 'repeat'" /><span v-if="expanded">{{ p.modeLabel }}</span></button>
        <button title="上一首" aria-label="上一首" :disabled="!p.queue.length" @click="p.previous()"><AppIcon name="previous" /></button>
        <button class="listening-play" :data-state="playbackState" :aria-busy="p.busy" :title="p.busy ? '取消准备' : p.playing ? '暂停' : '播放'" :aria-label="p.busy ? '取消准备' : p.playing ? '暂停' : '播放'" :disabled="!p.queue.length" @click="p.toggle()"><span :key="playbackState" class="playback-glyph"><AppIcon :name="p.busy ? 'stop' : p.playing ? 'pause' : 'play'" /></span><span :key="`echo-${playbackState}`" class="playback-feedback" aria-hidden="true"></span></button>
        <button title="下一首" aria-label="下一首" :disabled="!p.queue.length" @click="p.next()"><AppIcon name="next" /></button>
      </div>
      <div class="listening-tools">
        <div class="listening-volume" :style="{ '--volume': `${p.volume * 100}%` }"><button :title="p.volume === 0 ? '恢复音量' : '静音'" :aria-label="p.volume === 0 ? '恢复音量' : '静音'" :aria-pressed="p.volume === 0" @click="p.toggleMute()"><AppIcon :name="p.volume === 0 ? 'volume-off' : p.volume < .5 ? 'volume-low' : 'volume'" /></button><input aria-label="音量" type="range" min="0" max="1" step="0.01" :value="p.volume" @input="p.setVolume(Number(($event.target as HTMLInputElement).value))" /></div>
        <button class="listening-queue-toggle" title="播放队列" :aria-expanded="queueOpen" aria-controls="listening-queue" aria-label="播放队列" @click="$emit('queue')"><AppIcon name="list" /><span>{{ p.queue.length }}</span></button>
        <button v-if="!expanded" class="listening-expand" title="展开播放器" aria-label="展开播放器" @click="$emit('expand')"><AppIcon name="chevron-up" /></button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.listening-controls { min-width: 0; width: 100%; }
.listening-timeline { display: flex; align-items: center; gap: 16px; font-size: 11px; font-variant-numeric: tabular-nums; color: var(--room-muted, #647181); }
.listening-timeline > span:first-child, .listening-timeline > span:last-child { min-width: 34px; }
.listening-timeline > span:last-child { text-align: right; }
.timeline-rail { position: relative; display: flex; align-items: center; flex: 1; min-width: 0; height: 28px; }
.timeline-preview { position: absolute; bottom: 30px; transform: translateX(-50%); padding: 6px 9px; border: 1px solid var(--control-line); border-radius: 6px; background: var(--cover-surface, #fff); color: var(--room-accent); font-size: 11px; box-shadow: 0 5px 20px #0002; pointer-events: none; }
/* The transparent input is a generous hit area; only its track is painted. */
.listening-controls input[type='range'] { appearance: none; -webkit-appearance: none; height: 28px; border: 0; padding: 0; margin: 0; cursor: pointer; background: transparent !important; border-radius: 8px; --range-fill: var(--progress, var(--volume, 0%)); }
.timeline-rail input { width: 100%; min-width: 0; }
.listening-controls input[type='range']::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: linear-gradient(to right, var(--room-accent) var(--range-fill), var(--control-track) var(--range-fill)); }
.listening-controls input[type='range']::-moz-range-track { height: 4px; border-radius: 4px; background: linear-gradient(to right, var(--room-accent) var(--range-fill), var(--control-track) var(--range-fill)); }
.listening-controls input[type='range']::-webkit-slider-thumb { appearance: none; margin-top: -3px; width: 10px; height: 10px; border-radius: 50%; background: var(--room-accent); box-shadow: 0 0 0 3px var(--control-surface); transition: box-shadow .2s, transform .2s; }
.listening-controls input[type='range']::-moz-range-thumb { width: 10px; height: 10px; border: 0; border-radius: 50%; background: var(--room-accent); box-shadow: 0 0 0 3px var(--control-surface); }
.listening-controls input[type='range']:hover::-webkit-slider-thumb { transform: scale(1.2); box-shadow: 0 0 0 5px var(--control-hover); }
.listening-controls input:disabled { opacity: .35; cursor: not-allowed; }
.listening-transport { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 18px; margin-top: 6px; }
.listening-controls button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 44px; min-height: 44px; padding: 10px; border: 1px solid transparent; color: inherit; background: transparent; box-shadow: none; border-radius: 12px; transition: background-color .18s, color .18s, border-color .18s, transform .18s, box-shadow .18s; }
.listening-controls button:hover:not(:disabled) { color: var(--room-accent); background: var(--control-hover); border-color: var(--control-line); }
.listening-controls button:active:not(:disabled) { transform: scale(.94); }
.listening-controls button:disabled { opacity: .3; }
.listening-controls .app-icon { margin: 0; flex-shrink: 0; }
.listening-controls .mode-control { position: absolute; left: 0; font-size: 11px; color: var(--room-muted, #647181); }
.listening-playback, .listening-tools, .listening-volume { display: flex; align-items: center; }
.listening-playback { grid-column: 2; gap: 22px; }
.listening-playback > button:not(.listening-play) { border-radius: 50%; color: var(--control-ink); }
.listening-controls .listening-play { flex-shrink: 0; width: 60px; height: 60px; border-radius: 50%; color: var(--cover-on-accent, #fff); background: var(--room-accent); border: 1px solid color-mix(in srgb, var(--room-accent) 75%, white); box-shadow: 0 5px 18px #0002, 0 0 0 5px var(--control-hover); }
.listening-play .app-icon { width: 23px; height: 23px; }
.listening-play .app-icon[data-icon='play'] { transform: translateX(1px); }
.listening-controls .listening-play:hover:not(:disabled) { background: var(--room-accent); color: var(--cover-on-accent, #fff); border-color: var(--room-accent); transform: translateY(-2px); box-shadow: 0 8px 24px #0003, 0 0 0 7px var(--control-hover); }
.listening-controls .listening-play:active:not(:disabled) { transform: scale(.96); }
.listening-tools { grid-column: 3; justify-content: end; gap: 10px; }
.listening-volume { gap: 2px; }
.listening-volume input { width: 72px; }
.listening-controls .listening-queue-toggle { border-color: var(--control-line); background: var(--control-surface); padding-inline: 12px; }
.listening-queue-toggle span { font-variant-numeric: tabular-nums; font-size: 11px; }
.listening-controls button[aria-expanded='true'], .listening-controls button[aria-pressed='true'] { color: var(--room-accent); background: var(--control-hover); border-color: var(--control-line); }
.listening-controls:not(.is-room) { display: flex; flex-direction: column-reverse; }
.listening-controls:not(.is-room) .listening-transport { margin: 0; }
.listening-controls:not(.is-room) .listening-play { width: 44px; height: 44px; background: var(--mini-accent, #294e63); color: var(--mini-on-accent, #fff); box-shadow: 0 3px 10px #0001; }
.listening-controls:not(.is-room) .listening-play .app-icon { width: 19px; height: 19px; }
.listening-controls:not(.is-room) .listening-timeline { margin-top: 0; font-size: 10px; }
@media(min-width: 761px) {
  /* Share the footer grid so playback stays centered on the page. */
  .listening-controls:not(.is-room), .listening-controls:not(.is-room) .listening-transport { display: contents; }
  .listening-controls:not(.is-room) .listening-playback { position: relative; grid-column: 2; grid-row: 1; justify-self: center; gap: 12px; }
  .listening-controls:not(.is-room) .mode-control { left: auto; right: calc(100% + 8px); }
  .listening-controls:not(.is-room) .listening-timeline { grid-column: 2; grid-row: 2; width: 100%; gap: 10px; line-height: 1; }
  .listening-controls:not(.is-room) .listening-timeline > span:first-child,
  .listening-controls:not(.is-room) .listening-timeline > span:last-child { min-width: 30px; }
  .listening-controls:not(.is-room) .timeline-rail { height: 20px; }
  .listening-controls:not(.is-room) .listening-tools { grid-column: 3; grid-row: 1 / 3; gap: 8px; }
  .listening-controls:not(.is-room) .listening-expand { margin-left: 4px; border-left-color: var(--control-line); border-radius: 0; }
}
@media(max-width: 1000px) { .listening-tools { gap: 4px; } .listening-volume input { width: 48px; } .mode-control span { display: none; } }
@media(max-width: 760px) {
  .listening-volume { display: none; }
  .listening-transport { gap: 6px; }
  .listening-playback { gap: 12px; }
  .listening-controls:not(.is-room) .listening-timeline, .listening-controls:not(.is-room) .mode-control, .listening-controls:not(.is-room) .listening-playback > button[aria-label='上一首'], .listening-controls:not(.is-room) .listening-tools > button:last-child { display: none; }
  .listening-controls:not(.is-room) .listening-transport { display: flex; justify-content: end; gap: 6px; }
  .listening-controls:not(.is-room) .listening-playback > button:last-child { display: none; }
  .is-room .listening-play { width: 56px; height: 56px; }
  .is-room .listening-playback { gap: 4px; }
  .listening-controls .listening-queue-toggle { padding-inline: 9px; gap: 5px; }
}
@media(max-height: 500px) { .is-room .listening-play { width: 44px; height: 44px; } .timeline-rail { height: 24px; } .listening-transport { margin-top: 0; } }
@media(prefers-reduced-motion: reduce) { .listening-controls *, .listening-controls *::before { transition: none !important; } }
</style>
