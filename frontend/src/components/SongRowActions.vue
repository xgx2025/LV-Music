<script setup lang="ts">
import { computed } from "vue";
import { songKey, type Song } from "../types";
import { usePlayerStore } from "../stores/player";
import AppIcon from "./AppIcon.vue";
import FavoriteButton from "./FavoriteButton.vue";

const props = defineProps<{ song: Song; showQueue?: boolean; showFavorite?: boolean; playbackDisabled?: boolean; offerQqConnection?: boolean }>();
defineEmits<{ enqueue: [song: Song]; connect: [song: Song] }>();
const player = usePlayerStore();
const current = computed(() => player.current && songKey(player.current) === songKey(props.song));
const queued = computed(() => player.queue.some(item => songKey(item) === songKey(props.song)));
const playIcon = computed(() => current.value && player.busy ? 'stop' : current.value && player.playing ? 'pause' : 'play');
const playLabel = computed(() => ({ stop: '取消加载', pause: '暂停', play: '播放' })[playIcon.value]);
function play() {
  void player.activateTrack(player.enqueue(props.song));
}
</script>

<template>
  <div class="song-actions">
    <button v-if="playbackDisabled && offerQqConnection" type="button" class="row-connect" :aria-label="`连接 QQ 音乐后播放 ${song.songName}`" @click="$emit('connect', song)">连接 QQ 音乐</button>
    <button v-else type="button" class="row-play" :disabled="playbackDisabled" :title="playbackDisabled ? '请先连接 QQ 音乐账号' : playLabel" :aria-label="`${playLabel} ${song.songName}`" @click="play">
      <AppIcon :name="playIcon" />
    </button>
    <button v-if="showQueue" type="button" class="row-enqueue" :disabled="queued" :title="queued ? '已在播放队列' : '加入队列'" :aria-label="`${queued ? '已在播放队列' : '加入队列'} ${song.songName}`" @click="$emit('enqueue', song)">
      <AppIcon v-if="queued" name="check" />
      <svg v-else viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h15M4 11h10M4 16h6m8-4v8m-4-4h8" /></svg>
    </button>
    <FavoriteButton v-if="showFavorite" :song-id="song.songId" />
  </div>
</template>
