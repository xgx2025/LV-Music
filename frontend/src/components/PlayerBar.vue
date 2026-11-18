<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { usePlayerStore } from "../stores/player";
import { useSessionStore } from "../stores/session";
import { useCoverPalette } from "../player/coverTheme";
import { coverUrl } from "../api/legacy";
import { songKey } from "../types";
import AppIcon from "./AppIcon.vue";
import CoverArt from "./CoverArt.vue";
import FavoriteButton from "./FavoriteButton.vue";
import LyricsPanel from "./LyricsPanel.vue";
import PlayerControls from "./PlayerControls.vue";
import PlayerQueue from "./PlayerQueue.vue";
import PlayerAppearanceSettings from './PlayerAppearanceSettings.vue';
import { usePlayerTheme } from '../player/usePlayerTheme';
import { lightCoverAppearance } from '../player/coverPalette';
const p = usePlayerStore(), session = useSessionStore(), route = useRoute();
const host = ref<HTMLElement>(), queueOpen = ref(false), focused = ref(false), mobileView = ref<'art' | 'lyrics'>('art');
const settingsOpen = ref(false), changingTheme = ref(false);
const { preference, theme } = usePlayerTheme();
let themeTimer: ReturnType<typeof setTimeout> | undefined;
watch(theme, () => { changingTheme.value = true; clearTimeout(themeTimer); themeTimer = setTimeout(() => { changingTheme.value = false; }, 100); }, { flush: 'sync' });
const background = computed(() => coverUrl(p.current?.coverUrl || null));
const { base: coverColor, secondary: secondaryColor, appearance: darkAppearance, status: paletteStatus, retryPalette } = useCoverPalette(background);
const lightAppearance = computed(() => lightCoverAppearance(darkAppearance.value));
const appearance = computed(() => theme.value === 'light' ? lightAppearance.value : darkAppearance.value);
const themeStyle = computed(() => ({ '--player-cover-color': coverColor.value, '--cover-accent': appearance.value.accent, '--cover-lyric': appearance.value.lyric, '--cover-muted': appearance.value.muted, '--cover-near': appearance.value.near, '--cover-surface': appearance.value.surface, '--cover-on-accent': appearance.value.onAccent, '--mini-accent': lightAppearance.value.accent, '--mini-on-accent': lightAppearance.value.onAccent }));
const artist = computed(() => p.current?.singers.map(s => s.name).join(' / ') || '让喜欢的声音，陪你片刻');
const trackKey = computed(() => p.current ? songKey(p.current) : 'empty');
const currentLine = ref(''), clipMessage = ref('');
let clipTimer: ReturnType<typeof setTimeout> | undefined;
async function copyLyric() {
  if (!currentLine.value) return;
  try { await navigator.clipboard.writeText(currentLine.value); clipMessage.value = '这一句，已为你留住'; }
  catch { clipMessage.value = '暂时无法复制，请稍后重试'; }
  clearTimeout(clipTimer); clipTimer = setTimeout(() => { clipMessage.value = ''; }, 2400);
}
function moveSleeve(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || reduced()) return;
  const element = event.currentTarget as HTMLElement, rect = element.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
  element.style.setProperty('--tilt-x', `${(y - .5) * -5}deg`);
  element.style.setProperty('--tilt-y', `${(x - .5) * 5}deg`);
  element.style.setProperty('--shine-x', `${x * 100}%`);
  element.style.setProperty('--shine-y', `${y * 100}%`);
}
function resetSleeve(event: PointerEvent) { const style = (event.currentTarget as HTMLElement).style; style.setProperty('--tilt-x', '0deg'); style.setProperty('--tilt-y', '0deg'); }
watch(trackKey, () => { currentLine.value = ''; clipMessage.value = ''; });
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }));
let returnFocus: HTMLElement | null = null, coverAnimation: Animation | undefined;
let inertElements: { element: HTMLElement; inert: boolean }[] = [];
function releaseBackground() { inertElements.forEach(({ element, inert }) => { element.inert = inert; }); inertElements = []; }
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
watch(() => p.expanded, async (expanded) => {
  const previousArt = host.value?.querySelector<HTMLElement>(expanded ? '.mini-track .cover-art' : '.album-art .cover-art');
  const from = previousArt?.getBoundingClientRect();
  coverAnimation?.cancel();
  if (expanded) {
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focused.value = false; mobileView.value = 'art'; queueOpen.value = false; settingsOpen.value = false;
    document.querySelectorAll<HTMLElement>('.app-shell, .skip-link').forEach(element => { inertElements.push({ element, inert: element.inert }); element.inert = true; });
  } else { releaseBackground(); queueOpen.value = false; settingsOpen.value = false; }
  await nextTick();
  if (p.expanded !== expanded) return;
  const target = host.value?.querySelector<HTMLElement>(expanded ? '.album-art .cover-art' : '.mini-track .cover-art');
  if (target && from?.width && !reduced()) {
    const to = target.getBoundingClientRect();
    if (to.width) coverAnimation = target.animate([{ transformOrigin: 'top left', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transformOrigin: 'top left', transform: 'none' }], { duration: expanded ? 560 : 400, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  if (expanded) host.value?.querySelector<HTMLElement>('.room-collapse')?.focus({ preventScroll: true });
  else if (returnFocus?.isConnected && !returnFocus.closest('[inert]')) returnFocus.focus({ preventScroll: true });
  else host.value?.querySelector<HTMLElement>('.mini-track')?.focus({ preventScroll: true });
});
watch(() => route.fullPath, () => { p.expanded = false; queueOpen.value = false; });
function toggleQueue() { settingsOpen.value = false; if (!p.expanded) { p.expanded = true; void nextTick(() => { queueOpen.value = true; }); } else queueOpen.value = !queueOpen.value; }
function closeQueue() { queueOpen.value = false; void nextTick(() => host.value?.querySelector<HTMLElement>('.listening-queue-toggle')?.focus()); }
watch(queueOpen, async open => { if (open) { await nextTick(); host.value?.querySelector<HTMLElement>('.room-queue header button')?.focus({ preventScroll: true }); } });
function closeSettings() { settingsOpen.value = false; void nextTick(() => host.value?.querySelector<HTMLElement>('.room-settings-toggle')?.focus()); }
watch(settingsOpen, async open => { if (open) { queueOpen.value = false; await nextTick(); host.value?.querySelector<HTMLElement>('.player-appearance-settings input:checked')?.focus({ preventScroll: true }); } });
function outsideSettings(event: PointerEvent) { if (settingsOpen.value && event.target instanceof Node && !host.value?.querySelector('.room-settings')?.contains(event.target)) settingsOpen.value = false; }
function keyboard(event: KeyboardEvent) {
  if (event.key === 'Escape' && p.expanded && !document.querySelector('dialog[open]')) {
    if (settingsOpen.value) closeSettings(); else if (queueOpen.value) closeQueue(); else if (focused.value) focused.value = false; else p.expanded = false;
    event.preventDefault(); return;
  }
  if (p.expanded && event.key === 'Tab') {
    const scope = queueOpen.value && matchMedia('(max-width: 1199px)').matches ? host.value?.querySelector('.room-queue') : host.value;
    const elements = [...scope?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]') || []].filter(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
    const first = elements[0], last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) { last?.focus(); event.preventDefault(); }
    else if (!event.shiftKey && document.activeElement === last) { first?.focus(); event.preventDefault(); }
  }
  if (event.code !== 'Space' || event.repeat || event.isComposing || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || route.meta.authLayout || !p.queue.length) return;
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, button, a, [contenteditable], [role="textbox"], [role="slider"]')) return;
  event.preventDefault(); void p.toggle();
}
let suppressClickUntil = 0;
let gesture: { x: number; y: number; expanded: boolean } | undefined;
function gestureStart(event: TouchEvent) {
  gesture = undefined;
  if (event.touches.length !== 1 || (p.expanded && (event.target as HTMLElement).closest('button, a, .room-settings'))) return;
  const touch = event.touches[0]!; gesture = { x: touch.clientX, y: touch.clientY, expanded: p.expanded };
}
function gestureEnd(event: TouchEvent) {
  const start = gesture; gesture = undefined;
  if (!start || event.touches.length || event.changedTouches.length !== 1 || p.expanded !== start.expanded) return;
  const touch = event.changedTouches[0]!, dy = touch.clientY - start.y;
  if (Math.abs(dy) < 64 || Math.abs(touch.clientX - start.x) > Math.abs(dy) * .6) return;
  if ((!start.expanded && dy < 0) || (start.expanded && dy > 0)) { p.expanded = !p.expanded; suppressClickUntil = Date.now() + 400; }
}
function toggleExpanded() { if (Date.now() >= suppressClickUntil) p.expanded = !p.expanded; }
let horizontalStart: { x: number; y: number } | undefined;
function slideStart(event: TouchEvent) { const t = event.touches[0]; horizontalStart = t && event.touches.length === 1 ? { x: t.clientX, y: t.clientY } : undefined; }
function slideEnd(event: TouchEvent) { const t = event.changedTouches[0], start = horizontalStart; horizontalStart = undefined; if (!t || !start || event.touches.length) return; const dx = t.clientX - start.x, dy = t.clientY - start.y; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) mobileView.value = dx < 0 ? 'lyrics' : 'art'; }
onMounted(() => { document.addEventListener('keydown', keyboard); document.addEventListener('pointerdown', outsideSettings); });
onBeforeUnmount(() => { document.removeEventListener('keydown', keyboard); document.removeEventListener('pointerdown', outsideSettings); releaseBackground(); coverAnimation?.cancel(); clearTimeout(clipTimer); clearTimeout(themeTimer); });
</script>
<template>
  <section ref="host" class="listening-player" :class="{ 'is-expanded': p.expanded, 'is-playing': p.playing, 'is-focused': focused, 'queue-open': queueOpen }" :data-cover-palette="paletteStatus" :data-theme="theme" :data-changing-theme="changingTheme || undefined" :role="p.expanded ? 'dialog' : 'region'" :aria-modal="p.expanded ? true : undefined" :aria-label="p.expanded ? '流光听音室' : '常驻播放器'" :style="themeStyle">
    <template v-if="p.expanded">
      <div class="room-atmosphere" aria-hidden="true"><Transition name="echo-change"><img v-if="background" :key="background" class="room-cover-echo" :src="background" alt="" referrerpolicy="no-referrer" /></Transition><div class="room-orb orb-one" :style="{ backgroundColor: coverColor || '#7b5a66' }"></div><div class="room-orb orb-two" :style="{ backgroundColor: secondaryColor || '#355b78' }"></div><div class="room-atmosphere-shade"></div><div class="room-grain"></div></div>
      <header class="room-header" @touchstart.passive="gestureStart" @touchend.passive="gestureEnd" @touchcancel="gesture = undefined">
        <button class="room-collapse" aria-label="收起播放器" @click="p.expanded = false"><AppIcon name="chevron-down" /><span>收起</span></button>
        <div class="room-wordmark"><span class="room-brand">律动</span><span class="room-brand-line"></span><span>AFTER HOURS</span><span class="room-header-note">把这一刻，交给音乐。</span></div>
        <div class="room-header-actions"><button class="room-focus" :aria-pressed="focused" @click="focused = !focused; queueOpen = false"><span class="focus-symbol" aria-hidden="true"></span>{{ focused ? '退出专注' : '专注聆听' }}</button><div class="room-settings"><button class="room-settings-toggle" type="button" aria-label="播放器设置" :aria-expanded="settingsOpen" aria-controls="player-appearance-settings" @click="settingsOpen = !settingsOpen"><svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-linecap="round"/><rect x="6" y="3" width="3" height="4" rx="1" fill="var(--cover-surface)" stroke="currentColor"/><rect x="12" y="8" width="3" height="4" rx="1" fill="var(--cover-surface)" stroke="currentColor"/><rect x="6" y="13" width="3" height="4" rx="1" fill="var(--cover-surface)" stroke="currentColor"/></svg><span>设置</span></button><PlayerAppearanceSettings v-if="settingsOpen" :preference="preference" :palette-status="paletteStatus" @retry="retryPalette" @change="preference = $event" @close="closeSettings" /></div></div>
      </header>
      <div class="room-content">
        <main class="room-stage" :class="{ 'mobile-lyrics': mobileView === 'lyrics' }" @touchstart.passive="slideStart" @touchend.passive="slideEnd" @touchcancel="horizontalStart = undefined">
          <div class="album-column">
            <div class="album-overline"><span><i></i> 正在聆听</span><span>NO. {{ String(p.index + 1).padStart(2, '0') }}</span></div>
            <div class="album-frame" @pointermove="moveSleeve" @pointerleave="resetSleeve">
              <div class="album-record" aria-hidden="true"><div class="record-label"><CoverArt :path="p.current?.coverUrl" :name="p.current?.songName" /><span></span></div></div>
              <Transition name="album-change" mode="out-in"><button :key="trackKey" class="album-art" :aria-label="p.busy ? '取消准备' : p.playing ? '暂停当前歌曲' : '播放当前歌曲'" :disabled="!p.queue.length" @click="p.toggle()"><CoverArt :path="p.current?.coverUrl" :name="p.current?.songName" /><span class="album-hover" aria-hidden="true"><AppIcon :name="p.busy ? 'stop' : p.playing ? 'pause' : 'play'" /></span></button></Transition>
              <div class="sleeve-highlight" aria-hidden="true"></div>
              <div class="album-underlight" aria-hidden="true"></div>
            </div>
            <div class="album-imprint" aria-hidden="true"><span>SIDE A</span><span class="imprint-rule"></span><span>{{ p.current?.duration || 'YOUR PRIVATE SESSION' }}</span></div>
            <Transition name="track-change" mode="out-in"><div :key="trackKey" class="album-caption"><h1>{{ p.current?.songName || '下一首，留给你选择' }}</h1><p>{{ artist }}</p><span class="album-name">{{ p.current?.albumName || '属于你的片刻' }}</span></div></Transition>
            <div class="album-actions"><FavoriteButton v-if="p.current && p.current.provider !== 'qq'" :song-id="p.current.songId" /><RouterLink v-if="p.current && p.current.provider !== 'qq'" :to="`/song/${p.current.songId}`">歌曲详情</RouterLink><RouterLink v-else-if="p.current" to="/qq-playlists">回到我的歌单</RouterLink><RouterLink v-else to="/">发现音乐</RouterLink><span class="room-source">{{ p.current?.provider === 'qq' ? p.preview ? 'QQ 音乐 · 试听片段' : 'QQ 音乐' : '律动音乐' }}</span></div>
          </div>
          <div class="room-lyric-column"><div class="lyric-section-label"><span class="lyric-label-title">随歌而行 <small>THE LYRICS</small></span><button class="lyric-clip" aria-label="复制当前歌词" :disabled="!currentLine.trim()" @click="copyLyric"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="2" stroke="currentColor"/><path d="M12 4V3a1 1 0 0 0-1-1H4a2 2 0 0 0-2 2v8a1 1 0 0 0 1 1h1" stroke="currentColor"/></svg>摘句</button></div><div class="room-lyrics-container"><LyricsPanel immersive :path="p.current?.lyricUrl" :qq-song-id="p.current?.provider === 'qq' ? p.current.providerSongId : undefined" @line="currentLine = $event" /></div><div class="lyric-bottom-note"><span class="lyric-live"><i :class="{ active: p.playing }"></i>{{ p.busy ? '正在准备音乐' : p.playing ? '此刻正在唱' : '旋律，等你继续' }}</span><span>点击歌词，回到那一刻</span></div><Transition name="clip-toast"><span v-if="clipMessage" class="lyric-clip-toast" role="status">{{ clipMessage }}</span></Transition></div>
        </main>
        <button v-if="queueOpen" class="queue-backdrop" aria-label="关闭播放队列" tabindex="-1" @click="closeQueue"></button>
        <div class="room-queue-slot" :inert="!queueOpen"><PlayerQueue v-if="queueOpen" @close="closeQueue" /></div>
      </div>
      <div class="room-mobile-tabs" aria-label="播放视图"><button :aria-pressed="mobileView === 'art'" @click="mobileView = 'art'">封面</button><span></span><button :aria-pressed="mobileView === 'lyrics'" @click="mobileView = 'lyrics'">歌词</button></div>
      <div class="room-session-note"><span>PRIVATE LISTENING SESSION</span><span>{{ String(Math.max(p.index + 1, 0)).padStart(2, '0') }} <i>/</i> {{ String(p.queue.length).padStart(2, '0') }} TRACKS</span></div>
    </template>
    <footer class="listening-footer">
      <button v-if="!p.expanded" class="mini-track" aria-label="展开或收起正在播放" :aria-expanded="p.expanded" @click="toggleExpanded" @touchstart.passive="gestureStart" @touchend.passive="gestureEnd" @touchcancel="gesture = undefined"><CoverArt :path="p.current?.coverUrl" :name="p.current?.songName" /><span><strong>{{ p.current?.songName || '还没有正在播放的音乐' }}</strong><small>{{ p.current ? artist : '从发现页开始你的队列' }}</small></span><span class="mini-playing" :class="{ active: p.playing }" aria-hidden="true"><i></i><i></i><i></i></span></button>
      <PlayerControls :expanded="p.expanded" :queue-open="queueOpen" @queue="toggleQueue" @expand="toggleExpanded" />
    </footer>
    <p v-if="p.message" class="listening-message" role="status">{{ p.message }} <RouterLink v-if="!session.authenticated" :to="loginLink">前往登录</RouterLink></p>
  </section>
</template>
