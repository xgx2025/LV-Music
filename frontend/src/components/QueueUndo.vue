<script setup lang="ts">
import { usePlayerStore } from "../stores/player";
const player = usePlayerStore();
</script>

<template>
  <div class="queue-undo" v-if="player.lastRemoval">
    <span role="status">已移除《{{ player.lastRemoval.song.songName || '未命名歌曲' }}》</span>
    <button type="button" @click="player.undoRemoval()">撤销</button>
  </div>
</template>

<style scoped>
.queue-undo { display: flex; align-items: center; justify-content: space-between; gap: 10px; border-block: 1px solid currentColor; padding: 4px 8px; font-size: 13px; }
.queue-undo span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.queue-undo button { flex: none; color: inherit; background: transparent; border: 0; text-decoration: underline; }
</style>
