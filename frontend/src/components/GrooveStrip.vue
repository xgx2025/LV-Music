<script setup lang="ts">
import { computed } from 'vue';
const props = defineProps<{ step: number }>();
const marks = computed(() => Array.from({ length: 20 }, (_, index) => {
  const serial = props.step + index - 19;
  return { serial, height: 3 + Math.abs(Math.round(Math.sin(serial * 1.7) * 9)) };
}));
</script>
<template>
  <span class="groove-strip" aria-hidden="true"><TransitionGroup name="etch"><i v-for="mark in marks" :key="mark.serial" :style="{ height: mark.height + 'px' }"></i></TransitionGroup></span>
</template>
<style scoped>
.groove-strip { position: relative; display: flex; align-items: center; justify-content: space-evenly; height: 14px; flex: 1; overflow: hidden; border-block: 1px solid color-mix(in srgb, var(--room-accent) 30%, transparent); background: color-mix(in srgb, var(--room-accent) 8%, transparent); mask-image: linear-gradient(90deg, transparent, black 23% 94%, transparent); }
.groove-strip i { width: 4px; border-inline: 1px solid var(--room-accent); opacity: .8; }
.etch-move, .etch-enter-active { transition: transform .4s, opacity .4s; }
.etch-enter-from { opacity: 0; transform: translateX(5px); }
.groove-strip.mobile-print { flex: 0 1 70px; }
@media(min-width: 761px) { .groove-strip.mobile-print { display: none; } }
@media(prefers-reduced-motion: reduce) {
  .groove-strip i { display: none; }
  .groove-strip::after { content: ''; width: 100%; height: 7px; background: repeating-linear-gradient(90deg, var(--room-accent) 0 1px, transparent 1px 4px, var(--room-accent) 4px 5px, transparent 5px 11px); }
}
</style>
