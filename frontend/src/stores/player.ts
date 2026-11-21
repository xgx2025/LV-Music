import { computed, onScopeDispose, ref, watch } from "vue";
import { defineStore } from "pinia";
import type { Song } from "../types";
import { songKey } from "../types";
import { qqMusic } from "../api/qqMusic";
import { AudioEngine } from "../player/engine";
import { playerStorage, type PlayMode } from "../player/persistence";
import { prepareLegacy, type MediaSource } from "../api/legacy";
import { useSessionStore } from "./session";
import { RequestError } from "../api/http";

export const usePlayerStore = defineStore("player", () => {
  const engine = new AudioEngine();
  const session = useSessionStore();
  const buffering = ref(false), seekRevision = ref(0);
  const queue = ref<Song[]>([]),
    index = ref(-1),
    playing = ref(false),
    busy = ref(false);
  const position = ref(0),
    duration = ref(0),
    volume = ref(0.75),
    message = ref(""),
    expanded = ref(false);
  const playMode = ref<PlayMode>("single");
  const preview = ref(false);
  const modeLabel = computed(() => ({ sequence: "顺序播放", single: "单曲循环", random: "随机播放" })[playMode.value]);
  let previousVolume = volume.value;
  const current = computed(() => queue.value[index.value]);
  const lastRemoval = ref<{ song: Song; index: number }>();
  let undoTimer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let loaded = false;
  let pendingSeek = 0;
  let checkpoint = 0;
  let storage: ReturnType<typeof playerStorage> | undefined;
  // Isolated tests inject a resolver; the shipped UI resolves authenticated Boot media.
  let resolver = async (song: Song, signal: AbortSignal): Promise<MediaSource> => {
    const version = session.revision;
    if (!session.authenticated) throw new RequestError("http", "请先登录后播放音乐", 401);
    if (song.provider === "qq") {
      const source = await qqMusic.playback(song, signal);
      return { url: source.url, hls: false, preview: source.preview };
    }
    const prepare = () => prepareLegacy(song.songId, session.accessToken, signal, text => { message.value = text; });
    try { return await prepare(); }
    catch (error) {
      if (!(error instanceof RequestError) || error.status !== 401 || !session.authenticated || signal.aborted) throw error;
      await session.refresh();
      if (version !== session.revision || signal.aborted) throw new Error("登录状态已改变");
      return prepare();
    }
  };

  function savePlayback() {
    checkpoint = position.value;
    storage?.savePlayback({
      currentKey: current.value && songKey(current.value),
      position: checkpoint,
      playMode: playMode.value,
      volume: volume.value,
      previousVolume,
    });
  }
  function saveCurrentPosition() {
    if (!loaded || pendingSeek) return;
    position.value = engine.audio.currentTime;
    if (position.value !== checkpoint) savePlayback();
  }
  function applyPendingSeek() {
    if (!pendingSeek || !Number.isFinite(engine.audio.duration) || engine.audio.duration <= 0) return;
    engine.seek(pendingSeek < engine.audio.duration ? pendingSeek : 0);
    pendingSeek = 0;
    saveCurrentPosition();
  }

  engine.audio.addEventListener("timeupdate", () => {
    if (!loaded || pendingSeek) return;
    position.value = engine.audio.currentTime;
    if (Math.abs(position.value - checkpoint) >= 2) savePlayback();
  });
  engine.audio.addEventListener("durationchange", () => {
    duration.value = Number.isFinite(engine.audio.duration)
      ? engine.audio.duration
      : 0;
    applyPendingSeek();
  });
  engine.audio.addEventListener("waiting", () => { buffering.value = true; });
  engine.audio.addEventListener("seeking", () => { seekRevision.value++; });
  engine.audio.addEventListener("playing", () => {
    if (!loaded) return;
    buffering.value = false;
    playing.value = true;
    message.value = preview.value ? "当前播放为试听片段" : "";
  });
  engine.audio.addEventListener("pause", () => {
    playing.value = false;
    saveCurrentPosition();
  });
  engine.audio.addEventListener("error", () => {
    playing.value = false;
    busy.value = false;
    loaded = false;
    message.value = "音频加载失败，请检查媒体服务、凭证或网络后重试";
  });
  engine.audio.addEventListener("ended", () => {
    if (index.value < 0 || !current.value || !loaded) return;
    if (playMode.value === "single") {
      seek(0);
      void engine.play().catch(() => { playing.value = false; message.value = "浏览器未开始播放，请再次点击播放"; });
    } else void next();
  });
  function cycleMode() {
    playMode.value = playMode.value === "sequence" ? "single" : playMode.value === "single" ? "random" : "sequence";
    savePlayback();
  }
  function next() {
    const count = queue.value.length;
    if (!count) return;
    if (index.value < 0) return select(0);
    // Select among the other tracks without retry loops, including a one-track queue.
    const target = playMode.value === "random" && count > 1
      ? (index.value + 1 + Math.floor(Math.random() * (count - 1))) % count
      : (index.value + 1) % count;
    return select(target);
  }
  function previous() {
    if (queue.value.length) return select(index.value < 0 ? 0 : (index.value - 1 + queue.value.length) % queue.value.length);
  }
  function enqueue(song: Song) {
    const found = queue.value.findIndex((item) => songKey(item) === songKey(song));
    if (found >= 0) return found;
    queue.value.push(song);
    storage?.saveQueue(queue.value);
    return queue.value.length - 1;
  }
  function enqueueMany(songs: Song[]) {
    const keys = new Set(queue.value.map(songKey));
    let added = 0;
    for (const song of songs) {
      const key = songKey(song);
      if (keys.has(key)) continue;
      keys.add(key); queue.value.push(song); added++;
    }
    if (added) storage?.saveQueue(queue.value);
    return added;
  }
  async function select(target: number, resumeAt = 0) {
    if (!queue.value[target]) return;
    controller?.abort();
    controller = new AbortController();
    const request = controller;
    loaded = false;
    pendingSeek = 0;
    engine.clear();
    playing.value = false;
    position.value = resumeAt;
    duration.value = 0;
    preview.value = false;
    index.value = target;
    savePlayback();
    busy.value = true;
    message.value = "正在连接媒体服务…";
    try {
      const source = await resolver(queue.value[target]!, request.signal);
      if (request.signal.aborted) return;
      preview.value = source.preview === true;
      if (!(await engine.load(source)) || request.signal.aborted) return;
      loaded = true;
      pendingSeek = resumeAt;
      applyPendingSeek();
      await engine.play();
    } catch (error) {
      if (!request.signal.aborted)
        message.value =
          error instanceof Error ? error.message : "播放未开始，请重试";
    } finally {
      if (controller === request) busy.value = false;
    }
  }
  async function toggle() {
    if (busy.value) {
      const resumeAt = position.value;
      stop();
      position.value = resumeAt;
      return;
    }
    if (playing.value) engine.pause();
    else if (loaded) {
      try {
        await engine.play();
      } catch {
        message.value = "浏览器未开始播放，请再次点击播放";
      }
    } else if (current.value) await select(index.value, position.value);
    else if (queue.value.length) await select(0);
  }
  function stop() {
    controller?.abort();
    loaded = false;
    pendingSeek = 0;
    engine.clear();
    busy.value = false;
    playing.value = false;
    position.value = 0;
    duration.value = 0;
    message.value = "";
    preview.value = false;
  }
  function activateTrack(target: number) {
    if (queue.value[target]) return target === index.value ? toggle() : select(target);
  }
  function trackAction(target: number) {
    return target === index.value && busy.value ? "取消加载" : target === index.value && playing.value ? "暂停" : "播放";
  }
  function forgetRemoval() {
    clearTimeout(undoTimer);
    lastRemoval.value = undefined;
  }
  function remove(target: number) {
    const song = queue.value[target];
    if (!song) return;
    const removingCurrent = target === index.value;
    forgetRemoval();
    lastRemoval.value = { song, index: target };
    undoTimer = setTimeout(forgetRemoval, 6000);
    if (removingCurrent) {
      stop();
      index.value = -1;
    } else if (target < index.value) index.value--;
    queue.value.splice(target, 1);
    storage?.saveQueue(queue.value);
    if (removingCurrent) savePlayback();
  }
  function undoRemoval() {
    const removed = lastRemoval.value;
    forgetRemoval();
    if (!removed || queue.value.some(item => songKey(item) === songKey(removed.song))) return;
    const target = Math.min(removed.index, queue.value.length);
    if (target <= index.value) index.value++;
    queue.value.splice(target, 0, removed.song);
    storage?.saveQueue(queue.value);
  }
  function setVolume(value: number) {
    if (!Number.isFinite(value)) return;
    volume.value = Math.min(1, Math.max(0, value));
    engine.audio.volume = volume.value;
    if (volume.value > 0) previousVolume = volume.value;
    savePlayback();
  }
  function toggleMute() {
    setVolume(volume.value > 0 ? 0 : previousVolume);
  }
  function clear() {
    forgetRemoval();
    stop();
    queue.value = [];
    index.value = -1;
    storage?.saveQueue(queue.value);
    savePlayback();
  }
  function seek(value: number) {
    if (!Number.isFinite(value)) return;
    engine.seek(value);
    saveCurrentPosition();
  }

  watch(() => session.authenticated ? session.user?.id : undefined, userId => {
    saveCurrentPosition();
    forgetRemoval();
    if (loaded || busy.value || current.value) stop();
    storage = userId ? playerStorage(userId) : undefined;
    const saved = storage?.load();
    queue.value = saved?.queue ?? [];
    index.value = saved?.currentKey ? queue.value.findIndex(song => songKey(song) === saved.currentKey) : -1;
    position.value = checkpoint = index.value >= 0 ? saved?.position ?? 0 : 0;
    playMode.value = saved?.playMode ?? "single";
    volume.value = saved?.volume ?? 0.75;
    previousVolume = saved?.previousVolume ?? volume.value;
    engine.audio.volume = volume.value;
    expanded.value = false;
  }, { immediate: true, flush: "sync" });

  globalThis.addEventListener?.("pagehide", saveCurrentPosition);
  onScopeDispose(() => globalThis.removeEventListener?.("pagehide", saveCurrentPosition));

  return {
    queue,
    index,
    current,
    playing,
    buffering,
    seekRevision,
    busy,
    position,
    duration,
    volume,
    message,
    expanded,
    playMode,
    modeLabel,
    cycleMode,
    next,
    previous,
    enqueue,
    enqueueMany,
    preview,
    select,
    toggle,
    stop,
    remove,
    lastRemoval,
    undoRemoval,
    activateTrack,
    trackAction,
    setVolume,
    toggleMute,
    clear,
    seek,
    setResolver: (next: typeof resolver) => {
      resolver = next;
    },
    engine,
  };
});
