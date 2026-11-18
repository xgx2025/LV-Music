<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { usePlayerStore } from "../stores/player";
import { songKey } from "../types";
import CoverArt from "./CoverArt.vue";
import AppIcon from "./AppIcon.vue";
import QueueUndo from "./QueueUndo.vue";
defineEmits<{ close: [] }>();
const p = usePlayerStore(), list = ref<HTMLElement>();
// Random mode cannot promise a specific next track; single-repeat keeps the current one.
const next = computed(() => p.playMode === 'random' ? undefined : p.queue[p.index < 0 ? 0 : p.playMode === 'single' ? p.index : (p.index + 1) % p.queue.length]);
watch(() => p.index, async () => { await nextTick(); list.value?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }); });
</script>
<template>
  <aside id="listening-queue" class="room-queue" aria-label="播放队列">
    <header><div><span class="queue-eyebrow">UP NEXT</span><h2>接下来听 <small>{{ p.queue.length }}</small></h2></div><button aria-label="关闭队列" @click="$emit('close')"><AppIcon name="close" /></button></header>
    <div v-if="next" class="queue-preview"><CoverArt :path="next.coverUrl" :name="next.songName" /><div><span>{{ p.playMode === 'single' && p.index >= 0 ? '单曲循环' : '下一首' }}</span><strong>{{ next.songName }}</strong><small>{{ next.singers.map(s => s.name).join(' / ') }}</small></div></div>
    <p v-else-if="p.queue.length" class="queue-random">随机播放，让下一首带来惊喜。</p>
    <ol v-if="p.queue.length" ref="list" class="room-queue-list">
      <li v-for="(song, i) in p.queue" :key="songKey(song)" :style="{ '--row-delay': `${Math.min(i, 5) * 35}ms` }" :aria-current="p.index === i ? 'true' : undefined">
        <button class="queue-song" :aria-label="`${p.trackAction(i)} ${song.songName}`" @click="p.activateTrack(i)"><span class="queue-number">{{ p.index === i ? '·' : String(i + 1).padStart(2, '0') }}</span><div><strong>{{ song.songName }}</strong><small>{{ p.index === i && p.busy ? '准备中…' : p.index === i && p.playing ? '正在播放' : song.singers.map(s => s.name).join(' / ') }}</small></div><AppIcon v-if="p.index === i" :name="p.busy ? 'stop' : p.playing ? 'pause' : 'play'" /></button>
        <button class="queue-remove" :aria-label="`移除 ${song.songName}`" @click="p.remove(i)"><AppIcon name="close" /></button>
      </li>
    </ol>
    <div v-else class="queue-empty"><AppIcon name="music" /><h3>给下一首留个位置</h3><p>从搜索或歌单添加喜欢的音乐。</p></div>
    <footer><span>此刻的音乐，按你的心意排列。</span><RouterLink to="/queue">管理队列</RouterLink></footer>
    <QueueUndo />
  </aside>
</template>
<style scoped>
.room-queue { display: flex; flex-direction: column; height: 100%; padding: 24px 20px 16px; color: #e4e5e4; background: #18222ded; backdrop-filter: blur(30px); border: 1px solid #ffffff12; border-radius: 14px; box-shadow: 0 20px 70px #0003; min-width: 0; }
.room-queue header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.queue-eyebrow { font: 9px Georgia, serif; letter-spacing: .2em; color: #b6ad9e; }
.room-queue h2 { margin-top: 6px; font-size: 16px; font-weight: 500; }
.room-queue h2 small { margin-left: 6px; font: 11px monospace; color: #b6ad9e; }
.room-queue button { color: inherit; border: 0; background: transparent; box-shadow: none; padding: 10px; min-width: 44px; min-height: 44px; }
.room-queue button:hover:not(:disabled) { color: #edcc9f; background: #ffffff08; }
.room-queue .app-icon { margin: 0; }
.queue-preview { display: flex; align-items: center; gap: 14px; border-bottom: 1px solid #ffffff12; margin: 22px 0 12px; padding-bottom: 24px; }
.queue-preview :deep(.cover-art) { flex: 0 0 60px; width: 60px; height: 60px; border-radius: 7px; }
.queue-preview > div { min-width: 0; }
.queue-preview span { display: block; color: #d6af78; font-size: 10px; margin-bottom: 6px; }
.queue-preview strong, .queue-song strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; }
.queue-preview small, .queue-song small { display: block; font-size: 11px; margin-top: 5px; color: #aaa9a1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.queue-random { font-size: 12px; color: #aaa9a1; margin-block: 24px; }
.room-queue-list { list-style: none; padding: 0; margin: 0 -8px; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #ffffff25 transparent; }
.room-queue-list li { display: flex; align-items: center; border-radius: 8px; }
.room-queue-list li[aria-current='true'] { background: #d6af7810; color: #edcc9f; }
.room-queue .queue-song { display: flex; align-items: center; gap: 10px; text-align: left; flex: 1; min-width: 0; padding: 12px 8px; }
.queue-song > div { flex: 1; min-width: 0; }
.queue-song > .app-icon { font-size: 11px; }
.queue-number { width: 24px; flex-shrink: 0; font: 10px monospace; color: #aaa9a1; }
.queue-remove { font-size: 10px; opacity: .65; }
.room-queue footer { display: flex; flex-direction: column; gap: 10px; padding-top: 18px; margin-top: 10px; border-top: 1px solid #ffffff12; font-size: 10px; color: #aaa9a1; }
.room-queue footer a { width: fit-content; min-height: 36px; display: inline-flex; align-items: center; color: #edcc9f; }
.queue-empty { flex: 1; display: flex; flex-direction: column; justify-content: center; text-align: center; color: #aaa9a1; font-size: 12px; }
.queue-empty > .app-icon { font-size: 32px; color: #d6af78; }
.queue-empty h3 { margin: 20px 0 0; color: #eeeae2; font-size: 16px; font-weight: 400; }
@media(max-width: 760px) { .room-queue { border-radius: 22px 22px 0 0; padding-bottom: calc(20px + env(safe-area-inset-bottom)); } }
</style>
