<script setup lang="ts">
import type { PlayerThemePreference } from '../player/usePlayerTheme';
import AppIcon from './AppIcon.vue';
defineProps<{ preference: PlayerThemePreference; paletteStatus: 'idle' | 'loading' | 'ready' | 'unavailable' }>();
defineEmits<{ change: [value: PlayerThemePreference]; close: []; retry: [] }>();
const options: { value: PlayerThemePreference; label: string }[] = [{ value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }, { value: 'system', label: '跟随系统' }];
</script>
<template>
  <section id="player-appearance-settings" class="player-appearance-settings" aria-label="播放器设置">
    <header><h2>播放器设置</h2><button type="button" aria-label="关闭播放器设置" @click="$emit('close')"><AppIcon name="close" /></button></header>
    <fieldset><legend>外观主题</legend><div class="appearance-options"><label v-for="option in options" :key="option.value" class="appearance-option" :class="{ selected: preference === option.value }"><span class="appearance-swatch" :class="`swatch-${option.value}`" aria-hidden="true"><i></i><i></i><i></i></span><span class="appearance-option-label"><input type="radio" name="player-theme" :value="option.value" :checked="preference === option.value" @change="$emit('change', option.value)" />{{ option.label }}</span></label></div></fieldset>
    <p v-if="paletteStatus === 'unavailable'" role="status">封面配色暂不可用，正在使用默认配色。<button class="palette-retry" type="button" @click="$emit('retry')">重试取色</button></p><p v-else-if="paletteStatus === 'loading'" role="status">正在提取封面配色…</p><p v-else>封面配色随主题自动调整。</p><span class="appearance-storage-note">切换主题，不打断正在播放的音乐</span>
  </section>
</template>
<style scoped>
.player-appearance-settings { position: absolute; z-index: 12; right: 0; top: calc(100% - 4px); width: 310px; max-width: calc(100vw - 36px); padding: 18px; border: 1px solid color-mix(in srgb, var(--cover-lyric) 15%, transparent); border-radius: 14px; color: var(--cover-lyric); background: var(--cover-surface); box-shadow: 0 18px 60px #0003; text-align: left; }
.player-appearance-settings header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; }
.player-appearance-settings h2 { margin: 0; font-size: 14px; font-weight: 500; letter-spacing: .02em; }
.player-appearance-settings header button { width: 32px; height: 32px; min-width: 32px; min-height: 32px; padding: 8px; }
.player-appearance-settings fieldset { margin: 0; padding: 0; border: 0; }
.player-appearance-settings legend { padding: 0; margin-bottom: 12px; color: var(--cover-near); font-size: 11px; }
.appearance-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px; }
.appearance-option { display: flex; flex-direction: column; gap: 9px; cursor: pointer; padding: 7px; border: 1px solid color-mix(in srgb, var(--cover-muted) 20%, transparent); border-radius: 8px; transition: border-color .2s, background-color .2s; }
.appearance-option.selected { border-color: var(--room-accent); background: color-mix(in srgb, var(--room-accent) 8%, transparent); }
.appearance-option:focus-within { outline: 2px solid var(--room-accent); outline-offset: 3px; }
.appearance-swatch { position: relative; display: flex; flex-direction: column; justify-content: center; gap: 4px; height: 44px; border-radius: 4px; overflow: hidden; padding: 10px; background: linear-gradient(125deg, #394047, #141e28); }
.appearance-swatch i { width: 65%; height: 2px; border-radius: 2px; background: #9aabba; }
.appearance-swatch i:nth-child(2) { width: 82%; background: #ddc3a5; }
.appearance-swatch i:nth-child(3) { width: 50%; }
.swatch-light { background: linear-gradient(125deg, #f5eee4, #e5ebed); }
.swatch-light i { background: #87949c; }
.swatch-light i:nth-child(2) { background: #725a42; }
.swatch-system { background: linear-gradient(110deg, #26303a 50%, #efece6 50%); }
.appearance-option-label { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-size: 10px; }
.appearance-option input { width: 12px; height: 12px; margin: 0; min-width: 12px; accent-color: var(--room-accent); }
.appearance-option input:focus-visible { outline: 0; }
.player-appearance-settings p { margin: 18px 0 5px; color: var(--cover-near); font-size: 11px; }
.appearance-storage-note { color: var(--cover-muted); font-size: 9px; }
.player-appearance-settings .palette-retry { display: inline-flex; min-height: 36px; border: 0; padding: 6px 0; color: var(--room-accent); background: transparent; }
@media(prefers-reduced-motion: reduce) { .appearance-option { transition: none; } }
</style>
