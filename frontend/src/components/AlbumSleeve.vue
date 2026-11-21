<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import CoverArt from './CoverArt.vue';

const props = defineProps<{
  trackKey: string;
  cover?: string | null;
  name?: string | null;
  playing: boolean;
  busy: boolean;
  disabled: boolean;
}>();
defineEmits<{ toggle: [] }>();
const host = ref<HTMLElement>(), scanRevision = ref(0);
let pointerFrame = 0;
let pendingPointer: { element: HTMLElement; x: number; y: number } | undefined;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function moveSleeve(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || reduced()) return;
  const element = event.currentTarget as HTMLElement, rect = element.getBoundingClientRect();
  pendingPointer = { element, x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
  if (pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    if (!pendingPointer) return;
    const { element, x, y } = pendingPointer;
    element.style.setProperty('--tilt-x', `${(y - .5) * -7}deg`);
    element.style.setProperty('--tilt-y', `${(x - .5) * 9}deg`);
    element.style.setProperty('--shine-x', `${x * 100}%`);
    element.style.setProperty('--shine-y', `${y * 100}%`);
  });
}
function resetSleeve() {
  cancelAnimationFrame(pointerFrame); pointerFrame = 0; pendingPointer = undefined;
  const style = host.value?.style;
  style?.setProperty('--tilt-x', '0deg'); style?.setProperty('--tilt-y', '0deg');
  style?.setProperty('--shine-x', '25%'); style?.setProperty('--shine-y', '15%');
}
function retireSleeve(element: Element) {
  const button = element as HTMLButtonElement;
  // The outgoing sleeve remains visible during the overlap, but cannot be operated.
  button.inert = true; button.disabled = true; button.setAttribute('aria-hidden', 'true');
}
watch(() => props.trackKey, () => {
  // Capture focus before Vue retires the previous button; disabling it blurs it.
  const previous = document.activeElement;
  if (!(previous instanceof HTMLElement) || !previous.matches('.album-art') || !host.value?.contains(previous)) return;
  void nextTick(() => {
    if (document.activeElement === previous || document.activeElement === document.body)
      host.value?.querySelector<HTMLButtonElement>('.album-art:not([inert])')?.focus({ preventScroll: true });
  });
});
watch(() => props.playing, playing => { if (playing) scanRevision.value++; });
onBeforeUnmount(() => cancelAnimationFrame(pointerFrame));
</script>

<template>
  <div ref="host" class="album-frame album-sleeve" :class="{ 'sleeve-playing': playing && !disabled, 'sleeve-empty': disabled }" @pointermove="moveSleeve" @pointerleave="resetSleeve" @pointercancel="resetSleeve">
    <div class="sleeve-floor-shadow" aria-hidden="true"></div>
    <div class="record-air" aria-hidden="true"><span></span><span></span></div>
    <div class="record-carriage"><div class="album-record" aria-hidden="true"><div class="record-label"><CoverArt :path="cover" :name="name" /><span></span></div></div></div>
    <div class="sleeve-art-stage">
      <Transition name="album-change" @before-leave="retireSleeve">
        <button :key="trackKey" class="album-art" :data-track-key="trackKey" :aria-label="busy ? '取消准备' : playing ? '暂停当前歌曲' : '播放当前歌曲'" :disabled="disabled" @click="$emit('toggle')">
          <CoverArt :path="cover" :name="name" />
          <span class="sleeve-edge-light" aria-hidden="true"><span class="sleeve-edge-mask"><i></i></span></span>
          <span :key="scanRevision" class="sleeve-scan" aria-hidden="true"></span>
          <span class="album-hover" aria-hidden="true"><AppIcon :name="busy ? 'stop' : playing ? 'pause' : 'play'" /></span>
        </button>
      </Transition>
      <div class="cover-effects" data-effect-slot="cover" aria-hidden="true"></div>
    </div>
    <div class="sleeve-highlight" aria-hidden="true"></div>
    <div class="album-underlight" aria-hidden="true"></div>
  </div>
</template>

<style>
@property --sleeve-bob { syntax: '<length>'; inherits: true; initial-value: 0px; }
@property --sleeve-rock { syntax: '<angle>'; inherits: true; initial-value: 0deg; }
@property --sleeve-energy { syntax: '<number>'; inherits: true; initial-value: 0; }
.listening-player.is-expanded .album-sleeve {
  --sleeve-energy: 0; --sleeve-rise: -4px;
  translate: 0 calc(var(--sleeve-bob) * var(--sleeve-energy));
  rotate: calc(var(--sleeve-rock) * var(--sleeve-energy));
  transition: transform .45s var(--room-ease), --sleeve-energy 1s ease;
  animation: room-appear .8s ease .05s both, sleeve-float 7.5s ease-in-out infinite;
  animation-play-state: running, paused;
}
.listening-player.is-expanded .album-sleeve.sleeve-playing { --sleeve-energy: 1; animation-play-state: running, running; }
.sleeve-art-stage { position: relative; width: 100%; aspect-ratio: 1; perspective: 1000px; isolation: isolate; z-index: 2; }
.sleeve-art-stage > .album-art { height: 100%; backface-visibility: hidden; }
.listening-player .album-sleeve .album-art::before { content: none; animation: none; }
.album-sleeve .album-art.album-change-enter-active { z-index: 4; transform-origin: 38% 60%; transition: opacity .45s ease, transform .7s var(--room-ease); }
.album-sleeve .album-art.album-change-leave-active { position: absolute; inset: 0; z-index: 3; transform-origin: 50% 65%; pointer-events: none; transition: opacity .4s ease, transform .55s var(--room-ease); }
.album-sleeve .album-change-enter-from { opacity: 0; filter: none; transform: translate3d(18px, 6px, -70px) rotateY(-18deg) rotateX(5deg) scale(.94); }
.album-sleeve .album-change-leave-to { opacity: 0; filter: none; transform: translate3d(-22px, -5px, -110px) rotateY(18deg) rotateZ(-2deg) scale(.94); }
.album-sleeve .sleeve-highlight { background: radial-gradient(ellipse at var(--shine-x, 25%) var(--shine-y, 15%), #ffffff22, transparent 65%); opacity: calc(.28 + var(--sleeve-energy) * .22); transition: opacity .5s; }
.album-sleeve:hover .sleeve-highlight { opacity: .75; }
.sleeve-floor-shadow { position: absolute; z-index: -2; left: -7%; width: 125%; bottom: -22px; height: 23px; border-radius: 50%; background: radial-gradient(ellipse, #0009, #0000 70%); filter: blur(9px); opacity: calc(.4 - var(--sleeve-energy) * .12); transform: translateY(calc(-1 * var(--sleeve-bob) * var(--sleeve-energy))) scaleX(calc(1 + var(--sleeve-energy) * .08)); pointer-events: none; }
.sleeve-edge-light { position: absolute; z-index: 4; inset: -1px; border-radius: 4px; pointer-events: none; opacity: calc(.32 + var(--sleeve-energy) * .55); filter: drop-shadow(0 0 4px color-mix(in srgb, var(--room-accent) 65%, transparent)); }
.sleeve-edge-mask { position: absolute; inset: 0; padding: 1.5px; overflow: hidden; border-radius: inherit; -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }
.sleeve-edge-mask i { position: absolute; inset: -55%; background: conic-gradient(from 0deg, transparent 0% 25%, var(--room-accent) 33%, #fff5 35%, #fff 36%, transparent 40% 75%, color-mix(in srgb, var(--room-accent) 65%, #fff) 83%, #fff 86%, transparent 90%); animation: sleeve-rim-orbit 12s linear infinite; animation-play-state: paused; }
.sleeve-playing .sleeve-edge-mask i { animation-play-state: running; }
.sleeve-scan { position: absolute; z-index: 3; inset: 0; border-radius: inherit; background: linear-gradient(112deg, transparent 28%, #ffffff08 40%, #ffffff36 48%, #ffffff08 55%, transparent 68%); background-size: 250% 100%; pointer-events: none; opacity: 0; animation: sleeve-surface-scan 1.5s var(--room-ease) .12s; }
.sleeve-empty .sleeve-edge-light, .sleeve-empty .sleeve-scan { display: none; }
.listening-player[data-theme='light'] .sleeve-edge-light { filter: drop-shadow(0 0 3px color-mix(in srgb, var(--room-accent) 40%, transparent)); opacity: calc(.25 + var(--sleeve-energy) * .35); }
.listening-player[data-theme='light'] .sleeve-floor-shadow { opacity: .16; }
@keyframes sleeve-float { 0%, 100% { --sleeve-bob: 0px; --sleeve-rock: -.25deg; } 45% { --sleeve-bob: var(--sleeve-rise); --sleeve-rock: .6deg; } 75% { --sleeve-bob: -1px; --sleeve-rock: -.4deg; } }
@keyframes sleeve-rim-orbit { to { transform: rotate(360deg); } }
@keyframes sleeve-surface-scan { 0% { background-position: 140% 0; opacity: 0; } 25% { opacity: .65; } 100% { background-position: -40% 0; opacity: 0; } }
@media(max-width: 760px) {
  .listening-player.is-expanded .album-sleeve { --sleeve-rise: -2.5px; }
  .sleeve-edge-mask { padding: 1px; }
  .album-sleeve .album-change-enter-from { transform: translate3d(10px, 4px, -45px) rotateY(-12deg) scale(.96); }
  .album-sleeve .album-change-leave-to { transform: translate3d(-12px, -3px, -70px) rotateY(12deg) scale(.96); }
}
@media(max-height: 500px) { .listening-player.is-expanded .album-sleeve { --sleeve-rise: -1.5px; } }
@media(prefers-reduced-motion: reduce) {
  .listening-player.is-expanded .album-sleeve { animation: none !important; translate: none; rotate: none; transform: none; transition: none !important; }
  .album-sleeve .sleeve-scan { display: none; }
  .album-sleeve .sleeve-edge-mask i { animation: none !important; }
  .album-sleeve .album-change-enter-from, .album-sleeve .album-change-leave-to { transform: none; }
}
</style>
