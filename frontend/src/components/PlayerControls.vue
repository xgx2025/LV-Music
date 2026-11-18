<script setup lang="ts">
import { computed, ref } from "vue";
import { usePlayerStore } from "../stores/player";
import AppIcon from "./AppIcon.vue";
const props = defineProps<{ expanded: boolean; queueOpen: boolean }>();
defineEmits<{ queue: []; expand: [] }>();
const p = usePlayerStore();
const time = (n: number) => `${Math.floor(n / 60)}:${Math.floor(n % 60).toString().padStart(2, '0')}`;
const progress = computed(() => `${p.duration ? p.position / p.duration * 100 : 0}%`);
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
      <span class="timeline-rail" @pointermove="preview" @pointerleave="hoverPosition = undefined"><input aria-label="播放进度" :aria-valuetext="`${time(p.position)}，共 ${time(p.duration)}`" type="range" min="0" :max="p.duration || 1" step="0.1" :value="p.position" :disabled="!p.duration" @input="p.seek(Number(($event.target as HTMLInputElement).value))" /><span v-if="hoverPosition !== undefined" class="timeline-preview" :style="{ left: `clamp(18px, ${hoverRatio * 100}%, calc(100% - 18px))` }" aria-hidden="true">{{ time(hoverPosition) }}</span></span>
      <span>{{ time(p.duration) }}</span>
    </label>
    <div class="listening-transport">
      <button class="mode-control" :aria-label="`播放模式：${p.modeLabel}`" :title="`${p.modeLabel}，点击切换`" @click="p.cycleMode()"><AppIcon :name="p.playMode === 'single' ? 'repeat-one' : p.playMode === 'random' ? 'shuffle' : 'repeat'" /><span v-if="expanded">{{ p.modeLabel }}</span></button>
      <div class="listening-playback">
        <button aria-label="上一首" :disabled="!p.queue.length" @click="p.previous()"><AppIcon name="previous" /></button>
        <button class="listening-play" :aria-label="p.busy ? '取消准备' : p.playing ? '暂停' : '播放'" :disabled="!p.queue.length" @click="p.toggle()"><AppIcon :name="p.busy ? 'stop' : p.playing ? 'pause' : 'play'" /></button>
        <button aria-label="下一首" :disabled="!p.queue.length" @click="p.next()"><AppIcon name="next" /></button>
      </div>
      <div class="listening-tools">
        <div class="listening-volume"><button :aria-label="p.volume === 0 ? '恢复音量' : '静音'" :aria-pressed="p.volume === 0" @click="p.toggleMute()"><AppIcon :name="p.volume === 0 ? 'volume-off' : p.volume < .5 ? 'volume-low' : 'volume'" /></button><input aria-label="音量" type="range" min="0" max="1" step="0.01" :value="p.volume" @input="p.setVolume(Number(($event.target as HTMLInputElement).value))" /></div>
        <button class="listening-queue-toggle" :aria-expanded="queueOpen" aria-controls="listening-queue" aria-label="播放队列" @click="$emit('queue')"><AppIcon name="list" /><span>{{ p.queue.length }}</span></button>
        <button v-if="!expanded" aria-label="展开播放器" @click="$emit('expand')"><AppIcon name="chevron-up" /></button>
      </div>
    </div>
  </div>
</template>
<style scoped>
.listening-controls { min-width: 0; width: 100%; }
.listening-timeline { display: flex; align-items: center; gap: 14px; font-size: 10px; font-variant-numeric: tabular-nums; color: var(--room-muted, #647181); }
.listening-timeline span { min-width: 32px; }
.listening-timeline span:last-child { text-align: right; }
.listening-timeline .timeline-rail { position: relative; display: flex; align-items: center; flex: 1; width: auto; min-width: 0; height: 20px; }
.listening-timeline .timeline-preview { position: absolute; bottom: 25px; transform: translateX(-50%); padding: 5px 8px; border: 1px solid #ffffff20; border-radius: 5px; background: #202b36; color: #e5d3be; font: 10px 'Consolas', monospace; box-shadow: 0 5px 20px #0003; pointer-events: none; }
.listening-controls input[type='range'] { appearance: none; -webkit-appearance: none; height: 3px; border: 0; padding: 0; cursor: pointer; accent-color: var(--room-accent, #294e63); background: #87929a35; border-radius: 10px; }
.listening-timeline input[type='range'] { flex: 1; width: 100%; background: linear-gradient(to right, var(--room-accent, #294e63) var(--progress), #87929a35 var(--progress)); }
.listening-controls input[type='range']::-webkit-slider-thumb { appearance: none; width: 10px; height: 10px; border-radius: 50%; background: var(--room-accent, #294e63); transition: transform .2s; }
.listening-controls input[type='range']::-moz-range-thumb { width: 10px; height: 10px; border: 0; border-radius: 50%; background: var(--room-accent, #294e63); }
.listening-controls input[type='range']:hover::-webkit-slider-thumb { transform: scale(1.3); }
.listening-controls input:disabled { opacity: .35; cursor: not-allowed; }
.listening-transport { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 18px; margin-top: 12px; }
.listening-controls button { display: inline-flex; align-items: center; justify-content: center; gap: 9px; min-width: 44px; min-height: 44px; padding: 9px; border: 0; color: inherit; background: transparent; box-shadow: none; border-radius: 50%; }
.listening-controls button:hover:not(:disabled) { color: var(--room-accent, #294e63); background: #8c969512; }
.listening-controls button:active:not(:disabled) { transform: scale(.93); }
.listening-controls .app-icon { margin: 0; }
.listening-controls .mode-control { justify-self: start; border-radius: 10px; font-size: 11px; color: var(--room-muted, #647181); }
.listening-playback, .listening-tools, .listening-volume { display: flex; align-items: center; }
.listening-playback { gap: 24px; }
.listening-controls .listening-play { width: 54px; height: 54px; color: #1c2221; background: var(--room-accent, #d6af78); font-size: 17px; box-shadow: 0 4px 20px #0000000d; }
.listening-controls .listening-play:hover:not(:disabled) { background: var(--room-accent, #d6af78); color: #1c2221; transform: scale(1.06); }
.listening-tools { justify-content: end; gap: 16px; }
.listening-volume input { width: 66px; }
.listening-queue-toggle span { font-variant-numeric: tabular-nums; font-size: 10px; }
.listening-player .listening-controls button[aria-expanded='true'], .listening-player .listening-controls button[aria-pressed='true'] { color: var(--room-accent, #294e63); background: #8c969515; }
.listening-controls:not(.is-room) { display: flex; flex-direction: column-reverse; }
.listening-controls:not(.is-room) .listening-transport { margin: 0; }
.listening-controls:not(.is-room) .listening-play { width: 40px; height: 40px; min-height: 40px; background: var(--mini-accent, #294e63); color: var(--mini-on-accent, #fff); font-size: 13px; }
.listening-controls:not(.is-room) .listening-play:hover:not(:disabled) { background: var(--mini-accent, #294e63); color: var(--mini-on-accent, #fff); }
.listening-controls:not(.is-room) .listening-timeline { margin-top: 2px; }
@media(min-width: 761px) { .listening-controls:not(.is-room) .listening-timeline { width: 48%; margin-left: auto; margin-right: auto; } }
@media(max-width: 1000px) { .listening-tools { gap: 4px; } .listening-volume input { width: 44px; } .mode-control span { display: none; } }
@media(max-width: 760px) {
  .listening-volume { display: none; }
  .listening-playback { gap: 14px; }
  .listening-transport { gap: 6px; }
  .listening-controls:not(.is-room) .listening-timeline, .listening-controls:not(.is-room) .mode-control, .listening-controls:not(.is-room) .listening-playback > button:first-child, .listening-controls:not(.is-room) .listening-tools > button:last-child { display: none; }
  .listening-controls:not(.is-room) .listening-transport { display: flex; justify-content: end; gap: 4px; }
  .listening-controls:not(.is-room) .listening-playback { gap: 2px; }
  .listening-controls:not(.is-room) .listening-playback > button:last-child { display: none; }
  .is-room .listening-transport { margin-top: 18px; }
  .is-room .listening-playback { gap: 10px; }
  .is-room .listening-play { width: 58px; height: 58px; }
}
.is-room .listening-transport { margin-top: 4px; }
.is-room .listening-playback { gap: 18px; }
.is-room .listening-play { min-width: 44px; min-height: 44px; width: 44px; height: 44px; background: var(--room-accent, #dbc7b2); color: var(--cover-on-accent, #242c34); font-size: 14px; box-shadow: 0 0 0 4px #d5b99e06, 0 5px 18px #0002; }
.is-room .listening-play:hover:not(:disabled) { background: var(--room-accent, #dbc7b2); color: var(--cover-on-accent, #242c34); }
.is-room .mode-control { font-size: 10px; }
.is-room .listening-timeline { gap: 10px; font-size: 9px; }
.is-room .listening-timeline input { height: 2px; }
.is-room input[type='range']::-webkit-slider-thumb { width: 7px; height: 7px; }
.is-room input[type='range']::-moz-range-thumb { width: 7px; height: 7px; }
@media(max-width: 760px) { .is-room .listening-playback { gap: 6px; } .is-room .listening-transport { margin-top: 5px; } }
@media(prefers-reduced-motion: reduce) { .listening-controls *, .listening-controls *::before { transition: none !important; } }
</style>
