<script setup lang="ts">
import { computed, inject } from "vue";
import { iconClasses, type IconName } from "./icons";
import { controlIcons } from '../player/controlIcons';
const props = withDefaults(defineProps<{ name: IconName; filled?: boolean }>(), { filled: false });
// The original profile and creator dialogs used Font Awesome 6.0.0.
const inheritedVersion = inject<number>("original-icon-version", 4);
const playerIcons = inject('player-control-icons', false);
const version = computed(() => props.name === "robot" || props.name === "guitar" ? 6 : inheritedVersion);
const iconClass = computed(() => props.name === "heart" && props.filled ? "fa-heart" : iconClasses[props.name]);
</script>
<template>
  <svg v-if="playerIcons && controlIcons[name]" class="app-icon player-control-icon" :data-icon="name" width="20" height="20" viewBox="0 0 24 24" :fill="(name === 'heart' && filled) || ['play', 'previous', 'next', 'stop'].includes(name) ? 'currentColor' : 'none'" stroke="currentColor" :stroke-width="name === 'pause' ? 3.5 : 1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="controlIcons[name]" /></svg>
  <i v-else class="app-icon fa" :class="[iconClass, { 'font-awesome-6': version === 6, 'icon-spin': name === 'spinner' }]" :data-icon="name" :data-icon-version="version" aria-hidden="true"></i>
</template>
