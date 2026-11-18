<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps<{
  artwork?: string;
  trackKey: string;
  primary: string;
  secondary?: string;
  paletteStatus: 'idle' | 'loading' | 'ready' | 'unavailable';
  playing: boolean;
}>();

// Fixed positions keep the atmosphere stable across renders and theme changes.
const motes = [
  [16, 27, 2, 23, -7, 14], [38, 18, 1.5, 29, -19, -10],
  [9, 53, 2.5, 26, -12, 18], [46, 35, 1.5, 31, -4, -16],
  [29, 69, 2, 21, -15, 12], [49, 59, 1.5, 28, -22, -14],
  [21, 43, 1, 25, -10, -12], [35, 81, 2.5, 32, -25, 16],
  [6, 76, 1.5, 27, -5, 10], [42, 46, 1, 24, -17, -18],
];
const tide = ref<{ id: number; signature: string; primary: string; secondary: string }>();
let settledSignature = '', revision = 0;
let tideTimer: ReturnType<typeof setTimeout> | undefined;
function clearTide() { clearTimeout(tideTimer); tide.value = undefined; }

watch(() => [props.trackKey, props.artwork, props.paletteStatus, props.primary, props.secondary] as const, () => {
  const signature = `${props.trackKey}|${props.artwork || ''}`;
  // A newer request immediately retires the old wave, even while its palette loads.
  if (tide.value && tide.value.signature !== signature) clearTide();
  if (props.paletteStatus === 'loading') return;
  const changed = !!settledSignature && settledSignature !== signature;
  settledSignature = signature;
  if (!changed || props.trackKey === 'empty' || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  clearTide();
  tide.value = { id: ++revision, signature, primary: props.primary, secondary: props.secondary || props.primary };
  // A bounded fallback also cleans up when animations are disabled or backgrounded.
  tideTimer = setTimeout(clearTide, 2600);
}, { immediate: true, flush: 'post' });
onBeforeUnmount(clearTide);
</script>

<template>
  <div class="room-atmosphere" :class="{ 'is-active': playing }" :style="{ '--atmosphere-primary': primary, '--atmosphere-secondary': secondary || primary }" aria-hidden="true">
    <Transition name="echo-change"><img v-if="artwork" :key="artwork" class="room-cover-echo" :src="artwork" alt="" referrerpolicy="no-referrer" /></Transition>
    <div class="aurora-field"><div class="room-orb orb-one aurora-band"></div><div class="room-orb orb-two aurora-band"></div></div>
    <div v-if="tide" :key="tide.id" class="color-tide" :data-track="trackKey" :data-artwork="artwork" :style="{ '--tide-primary': tide.primary, '--tide-secondary': tide.secondary }" @animationend.self="clearTide"></div>
    <div class="room-atmosphere-shade"></div>
    <div class="dust-field"><i v-for="(mote, i) in motes" :key="i" class="dust-mote" :style="{ left: `${mote[0]}%`, top: `${mote[1]}%`, '--mote-size': `${mote[2]}px`, '--mote-duration': `${mote[3]}s`, '--mote-delay': `${mote[4]}s`, '--mote-drift': `${mote[5]}px` }"></i></div>
    <div class="room-grain"></div>
  </div>
</template>

<style>
@property --atmosphere-primary { syntax: '<color>'; inherits: true; initial-value: #d5b99e; }
@property --atmosphere-secondary { syntax: '<color>'; inherits: true; initial-value: #7598a6; }
.room-atmosphere { transition: --atmosphere-primary 2.2s ease, --atmosphere-secondary 2.2s ease; }
.room-atmosphere .room-cover-echo { opacity: .24; }
.aurora-field { position: absolute; inset: 0; overflow: hidden; contain: paint; opacity: .82; transition: opacity 1.6s; }
.room-atmosphere .aurora-field .aurora-band {
  position: absolute; width: min(1150px, 108vw); height: 74vh; top: -6%; left: -25%; bottom: auto; right: auto;
  border-radius: 48%; filter: blur(30px); opacity: .8; mix-blend-mode: screen;
  background: radial-gradient(ellipse at 50% 50%, transparent 36%, color-mix(in srgb, var(--atmosphere-primary) 45%, transparent) 49%, color-mix(in srgb, var(--atmosphere-primary) 16%, transparent) 61%, transparent 73%);
  transform: rotate(-27deg) scale(1.04); transform-origin: 40% 60%;
  animation: aurora-unfold 26s ease-in-out infinite alternate; animation-play-state: paused;
}
.room-atmosphere .aurora-field .aurora-band.orb-two {
  width: min(1050px, 92vw); height: 58vh; top: 31%; left: -14%; opacity: .55; filter: blur(36px);
  background: radial-gradient(ellipse at 50% 50%, transparent 34%, color-mix(in srgb, var(--atmosphere-secondary) 60%, transparent) 48%, color-mix(in srgb, var(--atmosphere-primary) 14%, transparent) 60%, transparent 74%);
  transform: rotate(22deg); animation-name: aurora-return; animation-duration: 32s; animation-delay: -11s;
}
.room-atmosphere.is-active .aurora-band { animation-play-state: running; }
.room-atmosphere:not(.is-active) .aurora-field { opacity: .5; }
.room-atmosphere .room-atmosphere-shade { background: radial-gradient(ellipse at 28% 45%, transparent 12%, color-mix(in srgb, var(--cover-surface) 22%, transparent) 48%, color-mix(in srgb, var(--cover-surface) 76%, transparent) 100%), linear-gradient(90deg, transparent 25%, color-mix(in srgb, var(--cover-surface) 44%, transparent) 70%); }
.color-tide { position: absolute; left: 29%; top: 44%; width: 130vmax; height: 110vmax; margin: -55vmax 0 0 -65vmax; border-radius: 50%; pointer-events: none; opacity: 0; background: radial-gradient(ellipse, color-mix(in srgb, var(--tide-primary) 30%, transparent), color-mix(in srgb, var(--tide-secondary) 23%, transparent) 28%, transparent 66%); animation: cover-color-tide 2.4s cubic-bezier(.18,.65,.25,1) both; }
.dust-field { position: absolute; inset: 0; pointer-events: none; mask-image: radial-gradient(ellipse at 29% 45%, #000 8%, #000b 35%, transparent 66%); opacity: .72; transition: opacity 1.5s; }
.dust-mote { position: absolute; width: var(--mote-size); height: var(--mote-size); border-radius: 50%; background: color-mix(in srgb, var(--atmosphere-primary) 28%, #fff); box-shadow: 0 0 6px color-mix(in srgb, var(--atmosphere-primary) 60%, transparent); opacity: 0; animation: dust-in-light var(--mote-duration) linear var(--mote-delay) infinite; animation-play-state: paused; }
.room-atmosphere.is-active .dust-mote { animation-play-state: running; }
.room-atmosphere:not(.is-active) .dust-field { opacity: .2; }
.listening-player[data-theme='light'] .aurora-field { opacity: .4; }
.listening-player.is-expanded[data-theme='light'] .aurora-field .aurora-band { mix-blend-mode: multiply; opacity: .65; }
.listening-player.is-expanded[data-theme='light'] .aurora-field .aurora-band.orb-two { opacity: .4; }
.listening-player[data-theme='light'] .dust-field { opacity: .28; }
.listening-player[data-theme='light'] .dust-mote { background: var(--room-accent); box-shadow: none; }
.listening-player[data-theme='light'] .color-tide { --tide-strength: .35; }
@keyframes aurora-unfold { 0% { transform: translate3d(-2%, 1%, 0) rotate(-27deg) scale(1.04, .94); } 50% { transform: translate3d(4%, 5%, 0) rotate(-19deg) scale(1.12, 1.08); } 100% { transform: translate3d(1%, -2%, 0) rotate(-32deg) scale(1.03, 1.12); } }
@keyframes aurora-return { 0% { transform: translate3d(0, 0, 0) rotate(22deg) scale(1, .9); } 50% { transform: translate3d(-4%, -5%, 0) rotate(31deg) scale(1.08, 1.1); } 100% { transform: translate3d(5%, 2%, 0) rotate(16deg) scale(.96, 1.05); } }
@keyframes dust-in-light { 0%, 100% { opacity: 0; transform: translate3d(0, 16px, 0); } 20% { opacity: .15; } 45% { opacity: .65; } 75% { opacity: .22; } 99% { transform: translate3d(var(--mote-drift), -46px, 0); opacity: 0; } }
@keyframes cover-color-tide { 0% { transform: scale(.14); opacity: 0; } 18% { opacity: var(--tide-strength, .8); } 55% { opacity: calc(var(--tide-strength, .8) * .56); } 100% { transform: scale(1.12); opacity: 0; } }
@media(max-width: 760px) {
  .room-atmosphere .aurora-field .aurora-band { width: 160vw; height: 65vh; left: -65%; top: -4%; filter: blur(24px); }
  .room-atmosphere .aurora-field .aurora-band.orb-two { width: 150vw; height: 48vh; left: -48%; top: 24%; filter: blur(28px); }
  .dust-mote:nth-child(n+6) { display: none; }
  .dust-field { mask-image: radial-gradient(ellipse at 45% 35%, #000 10%, transparent 72%); }
  .color-tide { left: 48%; top: 32%; }
}
@media(prefers-reduced-motion: reduce) {
  .room-atmosphere { transition: none !important; }
  .room-atmosphere .aurora-band { animation: none !important; }
  .dust-field, .color-tide { display: none; }
}
</style>
