<script setup lang="ts">
import { usePlayerStore } from "../stores/player";
import MusicLibraryNav from "../components/MusicLibraryNav.vue";
import CoverArt from "../components/CoverArt.vue";
import { songKey } from "../types";
import { ref } from "vue";
import QueueUndo from "../components/QueueUndo.vue";
const player = usePlayerStore();
const clearDialog = ref<HTMLDialogElement>();
</script>
<template>
  <section class="inner-page">
    <MusicLibraryNav />
    <div class="section-heading">
      <h2>
        播放队列 <span class="count">{{ player.queue.length }}</span>
      </h2>
      <button class="danger-button" :disabled="!player.queue.length" @click="clearDialog?.showModal()">
        清空队列
      </button>
    </div>
    <p class="subtle">队列保存在当前浏览器，同一账号重新登录后可继续使用。</p>
    <dialog ref="clearDialog" class="clear-dialog" aria-labelledby="clear-title" aria-describedby="clear-description">
      <h2 id="clear-title">清空播放队列？</h2>
      <p id="clear-description">将移除 {{ player.queue.length }} 首歌曲并停止播放。</p>
      <form method="dialog"><button autofocus>取消</button><button class="danger-button" @click="player.clear()">确认清空</button></form>
    </dialog>
    <QueueUndo v-if="!player.expanded" />
    <div v-if="!player.queue.length" class="empty-state">
      <h3>给下一首留个位置</h3>
      <p>在发现页搜索音乐，加入你的播放队列。</p>
      <RouterLink class="primary" to="/">发现音乐</RouterLink><RouterLink to="/qq-playlists">从 QQ 歌单添加</RouterLink>
    </div>
    <ol v-else class="queue-list">
      <li
        v-for="(song, i) in player.queue"
        :key="songKey(song)"
        :class="{ active: player.index === i }"
      >
        <span class="row-number">{{ i + 1 }}</span
        ><CoverArt :path="song.coverUrl" :name="song.songName" />
        <div class="song-title">
          <strong>{{ song.songName }}</strong
          ><small>{{ song.singers.map((s) => s.name).join(" / ") }}</small>
        </div>
        <span v-if="player.index === i" class="queue-state">{{
          player.busy ? "准备中" : player.playing ? "正在播放" : "已选中"
        }}</span
        ><button
          :aria-label="`${player.trackAction(i)} ${song.songName}`"
          @click="player.activateTrack(i)"
        >
          {{ player.trackAction(i) }}</button
        ><button class="danger-button"
          :aria-label="`移除 ${song.songName}`"
          @click="player.remove(i)"
        >
          移除
        </button>
      </li>
    </ol>
  </section>
</template>
<style scoped>
.clear-dialog { width: min(360px, calc(100% - 32px)); padding: 24px; border: 1px solid var(--line); border-radius: 16px; color: inherit; background: var(--surface); }
.clear-dialog::backdrop { background: #18263666; }
.clear-dialog h2 { margin: 0; font-size: 20px; }
.clear-dialog p { color: var(--muted); }
.clear-dialog form { display: flex; gap: 8px; justify-content: flex-end; margin-top: 22px; }
</style>
