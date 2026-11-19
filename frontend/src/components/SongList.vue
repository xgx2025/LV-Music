<script setup lang="ts">
import { ref } from "vue";
import SongRowActions from "./SongRowActions.vue";
import { songKey, type Song } from "../types";
import { usePlayerStore } from "../stores/player";
import CoverArt from "./CoverArt.vue";

withDefaults(defineProps<{
  songs: Song[];
  qqPlaybackAvailable?: boolean;
  offerQqConnection?: boolean;
  showLocalQueue?: boolean;
  showTableHeader?: boolean;
  rowOffset?: number;
}>(), { qqPlaybackAvailable: true, rowOffset: 0 });
defineEmits<{ connect: [song: Song] }>();

const player = usePlayerStore();
const notice = ref("");
function enqueue(song: Song) {
  player.enqueue(song);
  notice.value = `已加入播放队列：${song.songName || "未命名歌曲"}`;
}
</script>

<template>
  <div class="song-list">
    <div v-if="showTableHeader" class="song-table-head">
      <span>歌曲 / 歌手</span><span>专辑</span><span>时长</span><span>操作</span>
    </div>
    <article
      v-for="(song, index) in songs"
      :key="songKey(song)"
      :data-song-key="songKey(song)"
      class="song-row"
      :aria-current="player.current && songKey(player.current) === songKey(song) ? 'true' : undefined"
    >
      <span class="row-number">{{ String(rowOffset + index + 1).padStart(2, "0") }}</span>
      <CoverArt :path="song.coverUrl" :name="song.songName" />
      <div class="song-title">
        <strong v-if="song.provider === 'qq'">{{ song.songName || "未命名歌曲" }}</strong>
        <RouterLink v-else :to="`/song/${song.songId}`"><strong>{{ song.songName || "未命名歌曲" }}</strong></RouterLink>
        <small>{{ song.singers?.map(s => s.name || "未知歌手").join(" / ") || "未知歌手" }}<template v-if="song.provider === 'qq' && !showTableHeader"> · QQ 音乐</template></small>
      </div>
      <span class="song-album">{{ song.albumName || "单曲" }}</span>
      <span class="song-duration">{{ song.duration || "—" }}</span>
      <SongRowActions
        :song="song"
        :show-queue="showLocalQueue || song.provider === 'qq'"
        :show-favorite="song.provider !== 'qq'"
        :playback-disabled="song.provider === 'qq' && !qqPlaybackAvailable"
        :offer-qq-connection="offerQqConnection"
        @enqueue="enqueue"
        @connect="$emit('connect', $event)"
      />
    </article>
  </div>
  <span class="sr-only" role="status">{{ notice }}</span>
</template>
