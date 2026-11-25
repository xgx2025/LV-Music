<script lang="ts">
const contours = makeContours();
function makeContours() {
  return Array.from({ length: 28 }, (_, row) => Array.from({ length: 121 }, (_, column) => {
    const phase = column / 120 * Math.PI * 4;
    const crest = (.5 + .5 * Math.sin(phase + row * .052)) ** 2;
    const ripple = Math.cos(phase * 3 - row * .09) * 6 + Math.sin(phase * 2 + row * .11) * 9;
    return `${column ? 'L' : 'M'}${column * 12},${(68 + row * 4.7 - crest * (45 + row * .9) + ripple).toFixed(1)}`;
  }).join(' '));
}
</script>
<script setup lang="ts">
defineProps<{ renderer: string; running: boolean; lyricsView: boolean; pulse: number }>();

const drops = Array.from({ length: 34 }, (_, index) => ({
  left: `${(index * 47) % 107}%`, top: `${(index * 37) % 102 - 18}%`,
  height: `${19 + (index * 17) % 62}px`, duration: `${1.35 + index % 6 * .37}s`, delay: `${-.63 - index * .81}s`,
}));
</script>
<template>
  <div class="scene" :class="[renderer, { edge: lyricsView }]" :style="{ '--motion': running ? 'running' : 'paused' }" aria-hidden="true">
    <template v-if="renderer === 'sunset-light'">
      <i class="solar-disc"></i><i class="window-light"></i>
      <div class="horizon"><i></i><i></i></div>
    </template>
    <div v-else-if="renderer === 'city'" class="night-window"><i class="shop-lamp"></i></div>
    <i v-else-if="renderer === 'reflection'" class="edge-glint"></i>
    <template v-else-if="renderer === 'rainfall'">
      <i v-for="drop in drops" :key="drop.left" class="droplet" :style="{ left: drop.left, top: drop.top, height: drop.height, animationDuration: drop.duration, animationDelay: drop.delay }"></i>
    </template>
    <template v-else>
      <svg class="sound-terrain" viewBox="0 0 720 226" preserveAspectRatio="none" focusable="false">
        <g class="contours"><path v-for="(path, index) in contours" :key="index" :d="path" :class="{ ridge: index % 7 === 0 }" /></g>
      </svg>
      <i v-if="pulse" :key="pulse" class="print-pass"></i>
    </template>
  </div>
</template>
<style scoped>
.scene { position: absolute; inset: 0; z-index: -1; pointer-events: none; overflow: hidden; isolation: isolate; animation: scene-in .45s ease-out; }
.scene:is(.sunset-light,.contour)::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 28%, color-mix(in srgb,var(--cover-surface) 85%,transparent) 66%, color-mix(in srgb,var(--cover-surface) 74%,transparent) 89%, transparent 120%); }
.scene i, .scene svg { position: absolute; }
.sunset-light { background: radial-gradient(ellipse at 8% 44%,#ff7d37aa,transparent 53%), linear-gradient(160deg,#94365688,transparent 65%); }
.solar-disc { width: clamp(190px,32vw,550px); aspect-ratio: 1; left: -5%; top: 9%; border-radius: 50%; background: linear-gradient(#fff4aa 4%,#ffce68 48%,#fc7049 92%); box-shadow: 0 0 65px #ff9b6580; mask-image: linear-gradient(#000 0 56%,transparent 56% 57%,#000 57% 66%,transparent 66% 68%,#000 68% 76%,transparent 76% 79%,#000 79% 85%,transparent 85% 89%,#000 89% 94%,transparent 94%); animation: sundown 12s ease-in-out infinite alternate; }
.window-light { inset: -20% 18% -18% -20%; background: linear-gradient(117deg,transparent 27%,#ffdd9438 29% 34%,transparent 35% 38%,#ffe4aa77 39%,#ffa35b2b 46%,transparent 47%); animation: slant 7s ease-in-out infinite alternate; }
.horizon { position: absolute; inset: 55% 0 0; opacity: .8; }
.horizon i { inset: 0; background: linear-gradient(#a84559,#6f354a 64%,transparent); clip-path: polygon(0 20%,12% 7%,23% 26%,34% 19%,43% 36%,60% 22%,72% 39%,87% 29%,100% 40%,100% 100%,0 100%); }
.horizon i + i { inset: 18% 0 -1%; background: linear-gradient(#613549,var(--cover-surface) 82%); clip-path: polygon(0 17%,14% 38%,24% 26%,41% 55%,58% 40%,72% 58%,89% 44%,100% 54%,100% 100%,0 100%); }
.scene.city {
  container-type: size;
  --window-crop: 24%;
  --window-opacity: 1;
  --room-shade: color-mix(in srgb, var(--cover-surface) 90%, transparent);
  background: var(--cover-surface);
}
/* Crop the photograph and its lamplight together, including on tall viewports. */
.night-window {
  position: absolute;
  width: max(100cqw, calc(100cqh * 1672 / 941));
  aspect-ratio: 1672 / 941;
  top: 50%;
  left: var(--window-crop);
  transform: translate(calc(0% - var(--window-crop)), -50%);
  background: var(--scene-artwork) center / cover no-repeat;
  opacity: var(--window-opacity);
}
.shop-lamp {
  left: 8.8%;
  top: 43%;
  width: 16%;
  height: 11%;
  transform: rotate(6deg);
  background: radial-gradient(ellipse, #ffd09877, #eab07124 38%, transparent 72%);
  opacity: .48;
  animation: lamplight 12s ease-in-out -4s infinite alternate;
}
.scene.city::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(0deg, var(--room-shade), transparent 24% 83%, color-mix(in srgb, var(--cover-surface) 52%, transparent)),
    linear-gradient(90deg, transparent 12%, color-mix(in srgb, var(--cover-surface) 10%, transparent) 33%, var(--room-shade) 79%);
}
.listening-player[data-theme='light'] .scene.city { --window-opacity: .84; }
.edge-glint {
  --glint-ink: color-mix(in srgb, var(--player-cover-color, var(--room-accent)) 19%, #f1dfc3);
  --glint-strength: .78;
  left: -3%;
  bottom: 13%;
  width: min(48%, 740px);
  height: 23%;
  background: color-mix(in srgb, var(--glint-ink) 72%, transparent);
  mask: var(--scene-artwork) center / 100% 100% no-repeat;
  opacity: var(--glint-strength);
  animation: reflected-light 13s ease-in-out -4s infinite alternate;
}
/* A few thin catches follow the broken diagonal already present in the wet glass. */
.edge-glint::after {
  content: '';
  position: absolute;
  inset: 0;
  clip-path: polygon(0 66%, 13% 59%, 22% 56%, 38% 46%, 57% 34%, 38% 47.1%, 22% 57.4%, 13% 60.6%, 0 68%);
  background: linear-gradient(90deg, var(--glint-ink) 7%, transparent 16% 20%, var(--glint-ink) 25%, transparent 31%, var(--glint-ink) 38%, transparent 51%);
}
.listening-player[data-theme='light'] .edge-glint {
  --glint-ink: color-mix(in srgb, var(--player-cover-color, var(--room-accent)) 34%, #816d55);
  --glint-strength: .5;
}
.listening-player.is-focused .scene.reflection { opacity: .45; }
.droplet { width: 1.5px; border-radius: 99px; background: linear-gradient(transparent,#9bf2ff99 60%,#e8fcff); box-shadow: 1px 1px 3px #5ad9ff55; transform: rotate(14deg); animation: rainfall linear infinite; }
.contour { --ink: #78ffd6; --ridge: #d9ff9e; background: radial-gradient(ellipse at 17% 65%,#007765a6,transparent 54%),linear-gradient(145deg,#103d4d99,transparent); }
.sound-terrain { left: 0; bottom: 11%; width: 100%; height: 52%; fill: none; stroke: var(--ink); }
.contours { animation: travelling-groove 16s linear infinite; }
.contours path { stroke-width: 1.25px; vector-effect: non-scaling-stroke; opacity: .79; }
.contours .ridge { stroke: var(--ridge); stroke-width: 2px; opacity: 1; }
.print-pass { inset: 31% auto 12% 0; width: 18%; background: linear-gradient(90deg,transparent,color-mix(in srgb,var(--ink) 20%,transparent) 96%,var(--ridge)); mask-image: linear-gradient(transparent,#000 50%,transparent); animation: engraving 1.35s ease-out both; }
.listening-player[data-theme='light'] .contour { --ink: #006e71; --ridge: #234fa1; }
.scene :is(.solar-disc,.window-light,.shop-lamp,.edge-glint,.droplet,.contours,.print-pass) { animation-play-state: var(--motion); }
@keyframes sundown { to { transform: translate(4%,9%); } }
@keyframes slant { from { transform: translateX(-5%); } to { transform: translateX(10%); } }
@keyframes lamplight { from { opacity: .28; } to { opacity: .76; } }
@keyframes reflected-light {
  from { transform: translate(-.45%, .7%); opacity: calc(var(--glint-strength) * .82); }
  to { transform: translate(.65%, -.4%); opacity: var(--glint-strength); }
}
@keyframes rainfall { from { transform: translate(0,-5vh) rotate(14deg); opacity: 0; } 14%,78% { opacity: .9; } to { transform: translate(-6vh,19vh) rotate(14deg); opacity: 0; } }
@keyframes travelling-groove { to { transform: translateX(-720px); } }
@keyframes engraving { from { transform: translateX(-100%); } to { transform: translateX(520%); opacity: 0; } }
@keyframes scene-in { from { opacity: 0; } }
@media(max-width: 760px) {
  .solar-disc { left: -16%; top: 9%; }
  .scene:is(.sunset-light,.contour)::after { background: linear-gradient(0deg,var(--cover-surface) 0%,transparent 26% 84%,color-mix(in srgb,var(--cover-surface) 60%,transparent)); }
  .scene:is(.sunset-light,.contour).edge::after { background: radial-gradient(ellipse at 46% 46%,var(--cover-surface) 3%,color-mix(in srgb,var(--cover-surface) 90%,transparent) 38%,transparent 78%); }
  .sound-terrain { bottom: 15%; height: 39%; width: 155%; }
  .scene.city { --window-crop: 10%; }
  .scene.city:not(.edge) .night-window {
    width: max(100cqw, calc(116cqh * 1672 / 941));
    top: 58%;
  }
  .scene.city::after {
    background: linear-gradient(0deg, var(--room-shade) 2%, color-mix(in srgb, var(--cover-surface) 64%, transparent) 23%, transparent 56% 76%, var(--room-shade));
  }
  .scene.city.edge { --window-crop: 13%; }
  .scene.city.edge::after {
    background:
      linear-gradient(0deg, var(--room-shade), transparent 28% 76%, var(--room-shade)),
      linear-gradient(90deg, transparent, color-mix(in srgb, var(--cover-surface) 58%, transparent) 36%, var(--room-shade));
  }
  .edge-glint { left: -7%; bottom: 18%; width: 50%; height: 17%; }
  .scene.reflection.edge { opacity: .48; }
  .rainfall .droplet:nth-child(3n) { display: none; }
  .rainfall.edge { mask-image: linear-gradient(90deg, #000, #0003 12%, #0001 55%, #000a 88%, #000); }
}
@media(prefers-reduced-motion: reduce) {
  .scene, .scene * { animation: none !important; }
  .print-pass { display: none; }
  .droplet { opacity: .46; }
}
</style>
