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

const buildings = Array.from({ length: 28 }, (_, index) => ({
  left: `${index * 3.8 - 1}%`, width: `${2.3 + index % 4 * .55}%`,
  height: `${22 + (index * 37) % 77}%`, color: ['#5ce9ff', '#fd64a5', '#ffa872'][index % 3],
}));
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
    <template v-else-if="renderer === 'city'">
      <div class="skyline"><i v-for="building in buildings" :key="building.left" :style="{ left: building.left, width: building.width, height: building.height, '--sign': building.color }"></i></div>
    </template>
    <i v-else-if="renderer === 'reflection'" class="wet-street"></i>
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
.scene:is(.city,.sunset-light,.contour)::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 28%, color-mix(in srgb,var(--cover-surface) 85%,transparent) 66%, color-mix(in srgb,var(--cover-surface) 74%,transparent) 89%, transparent 120%); }
.scene i, .scene svg { position: absolute; }
.sunset-light { background: radial-gradient(ellipse at 8% 44%,#ff7d37aa,transparent 53%), linear-gradient(160deg,#94365688,transparent 65%); }
.solar-disc { width: clamp(190px,32vw,550px); aspect-ratio: 1; left: -5%; top: 9%; border-radius: 50%; background: linear-gradient(#fff4aa 4%,#ffce68 48%,#fc7049 92%); box-shadow: 0 0 65px #ff9b6580; mask-image: linear-gradient(#000 0 56%,transparent 56% 57%,#000 57% 66%,transparent 66% 68%,#000 68% 76%,transparent 76% 79%,#000 79% 85%,transparent 85% 89%,#000 89% 94%,transparent 94%); animation: sundown 12s ease-in-out infinite alternate; }
.window-light { inset: -20% 18% -18% -20%; background: linear-gradient(117deg,transparent 27%,#ffdd9438 29% 34%,transparent 35% 38%,#ffe4aa77 39%,#ffa35b2b 46%,transparent 47%); animation: slant 7s ease-in-out infinite alternate; }
.horizon { position: absolute; inset: 55% 0 0; opacity: .8; }
.horizon i { inset: 0; background: linear-gradient(#a84559,#6f354a 64%,transparent); clip-path: polygon(0 20%,12% 7%,23% 26%,34% 19%,43% 36%,60% 22%,72% 39%,87% 29%,100% 40%,100% 100%,0 100%); }
.horizon i + i { inset: 18% 0 -1%; background: linear-gradient(#613549,var(--cover-surface) 82%); clip-path: polygon(0 17%,14% 38%,24% 26%,41% 55%,58% 40%,72% 58%,89% 44%,100% 54%,100% 100%,0 100%); }
.city { background: radial-gradient(ellipse at 8% 52%,#cf397f99,transparent 41%),radial-gradient(ellipse at 38% 37%,#0ca9b7aa,transparent 53%), linear-gradient(145deg,#182049aa,transparent); }
.skyline { position: absolute; inset: 30% 0 28%; }
.skyline i { bottom: 0; border-left: 2px solid var(--sign); border-top: 1px solid var(--sign); background: #172438; box-shadow: -4px 0 12px color-mix(in srgb,var(--sign) 30%,transparent); }
.skyline i::before { content: ''; position: absolute; inset: 5% 10%; background: repeating-linear-gradient(0deg,transparent 0 6px,#172438 6px 12px),repeating-linear-gradient(90deg,var(--sign) 0 3px,transparent 3px 9px); opacity: .39; }
.wet-street { inset: 72% -2% 0; background: repeating-linear-gradient(0deg,transparent 0 4px,#14264088 5px 7px),linear-gradient(99deg,#142640 2%,#fb6faaad 9%,#182c4b 16%,#3bdce0bf 29%,#27354d 36%,#ed689ba8 47%,#263348 58%); mask-image: linear-gradient(#000,transparent); animation: reflections 4s ease-in-out infinite alternate; }
.droplet { width: 1.5px; border-radius: 99px; background: linear-gradient(transparent,#9bf2ff99 60%,#e8fcff); box-shadow: 1px 1px 3px #5ad9ff55; transform: rotate(14deg); animation: rainfall linear infinite; }
.contour { --ink: #78ffd6; --ridge: #d9ff9e; background: radial-gradient(ellipse at 17% 65%,#007765a6,transparent 54%),linear-gradient(145deg,#103d4d99,transparent); }
.sound-terrain { left: 0; bottom: 11%; width: 100%; height: 52%; fill: none; stroke: var(--ink); }
.contours { animation: travelling-groove 16s linear infinite; }
.contours path { stroke-width: 1.25px; vector-effect: non-scaling-stroke; opacity: .79; }
.contours .ridge { stroke: var(--ridge); stroke-width: 2px; opacity: 1; }
.print-pass { inset: 31% auto 12% 0; width: 18%; background: linear-gradient(90deg,transparent,color-mix(in srgb,var(--ink) 20%,transparent) 96%,var(--ridge)); mask-image: linear-gradient(transparent,#000 50%,transparent); animation: engraving 1.35s ease-out both; }
:global(.listening-player[data-theme='light']) .contour { --ink: #006e71; --ridge: #234fa1; }
.scene :is(.solar-disc,.window-light,.wet-street,.droplet,.contours,.print-pass) { animation-play-state: var(--motion); }
@keyframes sundown { to { transform: translate(4%,9%); } }
@keyframes slant { from { transform: translateX(-5%); } to { transform: translateX(10%); } }
@keyframes reflections { to { transform: translateX(1.5%) scaleX(1.02); } }
@keyframes rainfall { from { transform: translate(0,-5vh) rotate(14deg); opacity: 0; } 14%,78% { opacity: .9; } to { transform: translate(-6vh,19vh) rotate(14deg); opacity: 0; } }
@keyframes travelling-groove { to { transform: translateX(-720px); } }
@keyframes engraving { from { transform: translateX(-100%); } to { transform: translateX(520%); opacity: 0; } }
@keyframes scene-in { from { opacity: 0; } }
@media(max-width: 760px) {
  .solar-disc { left: -16%; top: 9%; }
  .scene:is(.city,.sunset-light,.contour)::after { background: linear-gradient(0deg,var(--cover-surface) 0%,transparent 26% 84%,color-mix(in srgb,var(--cover-surface) 60%,transparent)); }
  .scene.edge::after { background: radial-gradient(ellipse at 46% 46%,var(--cover-surface) 3%,color-mix(in srgb,var(--cover-surface) 90%,transparent) 38%,transparent 78%); }
  .sound-terrain { bottom: 15%; height: 39%; width: 155%; }
  .skyline { width: 170%; }
}
@media(prefers-reduced-motion: reduce) { .scene, .scene * { animation: none !important; } .print-pass { display: none; } }
</style>
