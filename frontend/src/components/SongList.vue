<script setup lang="ts">
import { ref } from "vue";
import SongRowActions from "./SongRowActions.vue";
import type { Song } from "../types";
import { songKey } from "../types";
import { usePlayerStore } from "../stores/player";
import CoverArt from "./CoverArt.vue";
withDefaults(defineProps<{ songs: Song[]; qqPlaybackAvailable?: boolean }>(), { qqPlaybackAvailable: true });
const notice = ref("");
function enqueue(song: Song) { player.enqueue(song); notice.value = `已加入播放队列：${song.songName}`; }
const player = usePlayerStore();
</script>
<template><div class="song-list"><article v-for="(song, i) in songs" :key="songKey(song)" class="song-row" :aria-current="player.current && songKey(player.current) === songKey(song) ? 'true' : undefined"><span class="row-number">{{ String(i + 1).padStart(2, "0") }}</span><CoverArt :path="song.coverUrl" :name="song.songName" /><div class="song-title"><strong v-if="song.provider === 'qq'">{{ song.songName }}</strong><RouterLink v-else :to="`/song/${song.songId}`"><strong>{{ song.songName }}</strong></RouterLink><small>{{ song.singers?.map(s => s.name).join(' / ') || '未知歌手' }}<template v-if="song.provider === 'qq'"> · QQ 音乐</template></small></div><span class="song-album">{{ song.albumName || "单曲" }}</span><span class="song-duration">{{ song.duration }}</span><SongRowActions :song="song" :show-queue="song.provider === 'qq'" :show-favorite="song.provider !== 'qq'" :playback-disabled="song.provider === 'qq' && !qqPlaybackAvailable" @enqueue="enqueue" /></article></div><span class="sr-only" role="status">{{ notice }}</span></template>
