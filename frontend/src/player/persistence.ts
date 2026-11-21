import type { Song } from "../types";

export type PlayMode = "sequence" | "single" | "random";

interface PlaybackSnapshot {
  currentKey?: string;
  position: number;
  playMode: PlayMode;
  volume: number;
  previousVolume: number;
}

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* Playback remains usable when browser storage is unavailable. */ }
}

function isStoredSong(value: unknown): value is Song {
  if (!value || typeof value !== "object") return false;
  const song = value as Partial<Song>;
  return typeof song.songId === "string" && song.songId.length > 0
    && (song.provider === undefined || song.provider === "local" || song.provider === "qq")
    && (song.provider !== "qq" || typeof song.providerSongId === "string")
    && Array.isArray(song.singers)
    && song.singers.every(singer => singer && (typeof singer.name === "string" || singer.name === null));
}

function validVolume(value: unknown): value is number {
  return typeof value === "number" && value >= 0 && value <= 1;
}

export function playerStorage(userId: string) {
  const prefix = `lvdong.vue.player.v1:${userId}`;
  const queueKey = `${prefix}:queue`;
  const playbackKey = `${prefix}:playback`;
  return {
    load(): PlaybackSnapshot & { queue: Song[] } {
      const queue = read(queueKey);
      const raw = read(playbackKey);
      const state = (raw && typeof raw === "object" ? raw : {}) as Partial<PlaybackSnapshot>;
      const volume = validVolume(state.volume) ? state.volume : 0.75;
      return {
        queue: Array.isArray(queue) ? queue.filter(isStoredSong) : [],
        currentKey: typeof state.currentKey === "string" ? state.currentKey : undefined,
        position: typeof state.position === "number" && Number.isFinite(state.position) && state.position >= 0 ? state.position : 0,
        playMode: state.playMode === "sequence" || state.playMode === "random" ? state.playMode : "single",
        volume,
        previousVolume: volume || (validVolume(state.previousVolume) && state.previousVolume > 0 ? state.previousVolume : 0.75),
      };
    },
    saveQueue: (queue: Song[]) => write(queueKey, queue),
    savePlayback: (state: PlaybackSnapshot) => write(playbackKey, state),
  };
}
