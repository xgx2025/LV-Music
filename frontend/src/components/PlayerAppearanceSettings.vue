<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { PlayerThemePreference } from '../player/usePlayerTheme';
import type { EffectHost } from '../player/effects/host';
import AtmosphereSettings from './AtmosphereSettings.vue';
import AppIcon from './AppIcon.vue';

defineProps<{
  preference: PlayerThemePreference;
  effects: EffectHost;
  paletteStatus: 'idle' | 'loading' | 'ready' | 'unavailable';
}>();
defineEmits<{ change: [value: PlayerThemePreference]; close: []; retry: [] }>();
const focused = defineModel<boolean>('focused', { required: true });
const tabs = [{ id: 'appearance', label: '外观' }, { id: 'atmosphere', label: '播放氛围' }] as const;
const tab = defineModel<typeof tabs[number]['id']>('tab', { required: true });
const options: { value: PlayerThemePreference; label: string }[] = [
  { value: 'dark', label: '暗色' }, { value: 'light', label: '亮色' }, { value: 'system', label: '跟随系统' },
];
const panel = ref<HTMLDialogElement>();
const compact = matchMedia('(max-width: 760px)');

function present() {
  const dialog = panel.value;
  if (!dialog) return;
  // A phone sheet isolates background controls. The desktop popover leaves playback controls reachable.
  if (dialog.open) dialog.close();
  if (compact.matches) dialog.showModal();
  else dialog.show();
  dialog.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
}
function navigateTabs(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'Home') tab.value = 'appearance';
  else if (event.key === 'End') tab.value = 'atmosphere';
  else tab.value = tab.value === 'appearance' ? 'atmosphere' : 'appearance';
  void nextTick(() => panel.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
}
onMounted(() => {
  present();
  compact.addEventListener('change', present);
});
onBeforeUnmount(() => {
  compact.removeEventListener('change', present);
  panel.value?.close();
});
</script>

<template>
  <dialog ref="panel" id="player-appearance-settings" class="player-appearance-settings" aria-labelledby="settings-title"
    @cancel.prevent="$emit('close')" @click.self="$emit('close')">
    <header class="settings-header">
      <h2 id="settings-title">播放器设置</h2>
      <button type="button" class="settings-close" aria-label="关闭播放器设置" @click="$emit('close')"><AppIcon name="close" /></button>
    </header>
    <div class="settings-tabs" role="tablist" aria-label="设置分类" @keydown="navigateTabs">
      <button v-for="item in tabs" :id="'tab-' + item.id" :key="item.id" type="button" role="tab"
        :aria-selected="tab === item.id" :aria-controls="'panel-' + item.id" :tabindex="tab === item.id ? 0 : -1"
        @click="tab = item.id">{{ item.label }}</button>
    </div>
    <div v-show="tab === 'appearance'" id="panel-appearance" class="settings-body" role="tabpanel" aria-labelledby="tab-appearance">
      <fieldset>
        <legend>外观主题</legend>
        <div class="appearance-options">
          <label v-for="option in options" :key="option.value" class="appearance-option" :class="{ selected: preference === option.value }">
            <span class="appearance-swatch" :class="'swatch-' + option.value" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="appearance-option-label">{{ option.label }}
              <input type="radio" name="player-theme" :value="option.value" :checked="preference === option.value" @change="$emit('change', option.value)" />
            </span>
          </label>
        </div>
      </fieldset>
      <p v-if="paletteStatus === 'unavailable'" class="palette-note" role="status">封面取色失败，已使用默认配色。
        <button type="button" class="text-action" @click="$emit('retry')">重试取色</button></p>
      <p v-else-if="paletteStatus === 'loading'" class="palette-note" role="status">正在提取封面配色…</p>
      <label class="setting-switch focus-listening-option">
        <span><strong>专注聆听</strong><small>突出歌词，弱化周围的视觉效果</small></span>
        <span class="focus-state">{{ focused ? '已开启' : '已关闭' }}</span>
        <input id="focus-listening" v-model="focused" aria-label="专注聆听" type="checkbox" role="switch" />
      </label>
    </div>
    <div v-show="tab === 'atmosphere'" id="panel-atmosphere" class="settings-body" role="tabpanel" aria-labelledby="tab-atmosphere">
      <AtmosphereSettings :host="effects" />
    </div>
  </dialog>
</template>

<style scoped>
.player-appearance-settings {
  --settings-line: color-mix(in srgb, var(--cover-near) 22%, transparent);
  --settings-fill: color-mix(in srgb, var(--cover-near) 6%, transparent);
  --settings-pad: 22px;
  position: fixed;
  z-index: 12;
  inset: 66px clamp(24px, 4.5vw, 80px) auto auto;
  width: 400px;
  max-width: calc(100vw - 24px);
  max-height: min(740px, calc(100dvh - 80px));
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--settings-line);
  border-radius: 18px;
  background: var(--cover-surface);
  color: var(--cover-near);
  box-shadow: 0 16px 56px #0004;
  text-align: start;
  font-size: 14px;
}
.player-appearance-settings[open] { display: flex; flex-direction: column; }
.settings-header, .settings-tabs { flex: 0 0 auto; }
.settings-header { padding: 12px 12px 4px var(--settings-pad); display: flex; align-items: center; justify-content: space-between; }
.settings-header h2 { margin: 0; font-size: 19px; font-weight: 600; letter-spacing: .03em; }
.settings-close { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; }
.player-appearance-settings button, .player-appearance-settings :deep(.text-action) { color: inherit; border: 0; box-shadow: none; background: transparent; }
.player-appearance-settings button:hover:not(:disabled), .player-appearance-settings :deep(.text-action:hover:not(:disabled)) { color: var(--room-accent); background: var(--control-hover); }
.settings-tabs { display: flex; gap: 22px; padding: 0 var(--settings-pad); border-bottom: 1px solid var(--settings-line); }
.settings-tabs button { position: relative; min-height: 44px; padding-inline: 4px; font-size: 14px; border-radius: 3px; }
.settings-tabs button[aria-selected='true'] { color: var(--room-accent); font-weight: 650; }
.settings-tabs button[aria-selected='true']::after { content: ''; position: absolute; inset: auto 4px 0; height: 3px; border-radius: 2px; background: currentColor; }
.settings-body { padding: 18px var(--settings-pad) 22px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
fieldset { min-width: 0; border: 0; padding: 0; margin: 0; }
legend { font-weight: 600; padding: 0; margin-bottom: 12px; }
.appearance-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.appearance-option { min-width: 0; padding: 5px; border: 1px solid var(--settings-line); border-radius: 10px; cursor: pointer; }
.appearance-option:hover, .appearance-option.selected { border-color: var(--room-accent); background: var(--control-hover); }
.appearance-option:focus-within { outline: 2px solid var(--room-accent); outline-offset: 2px; }
.appearance-swatch { display: grid; align-content: center; gap: 4px; height: 46px; padding-inline: 10px; border-radius: 6px; background: linear-gradient(120deg, #36424c, #16212a); }
.appearance-swatch i { width: 60%; height: 2px; background: #97a5ae; border-radius: 2px; }
.appearance-swatch i:nth-child(2) { width: 85%; background: #dfb58f; }
.appearance-swatch i:last-child { width: 42%; }
.swatch-light { background: linear-gradient(120deg,#f6eee1,#e5e7e7); }
.swatch-light i { background: #7a858d; }
.swatch-light i:nth-child(2) { background: #846244; }
.swatch-system { background: linear-gradient(115deg,#253039 50%,#e9e4dd 50%); }
.appearance-option-label { display: flex; justify-content: space-between; align-items: center; padding: 6px 3px 2px; font-size: 12px; }
.appearance-option input { width: 14px; height: 14px; margin: 0; accent-color: var(--room-accent); }
.focus-listening-option { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--settings-line); }
.focus-state { margin-left: auto; flex: none; font-size: 12px; color: var(--cover-near); }
:deep(.setting-switch) { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; cursor: pointer; }
:deep(.setting-switch strong), :deep(.setting-switch small) { display: block; }
:deep(.setting-switch small), .palette-note { margin: 4px 0 0; font-size: 12px; line-height: 1.6; color: var(--cover-muted); }
:deep(.setting-switch input) { appearance: none; flex: none; position: relative; width: 38px; height: 22px; padding: 0; margin: 0; border: 1px solid var(--cover-muted); border-radius: 12px; background: var(--settings-fill); color: var(--cover-near); cursor: pointer; }
:deep(.setting-switch input::before) { content: ''; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: currentColor; }
:deep(.setting-switch input:checked) { color: var(--cover-on-accent); background: var(--room-accent); border-color: var(--room-accent); }
:deep(.setting-switch input:checked::before) { left: 19px; }
.player-appearance-settings :deep(.text-action) { min-height: 44px; padding: 4px 8px; color: var(--room-accent); font-size: 12px; }
@media (max-height: 680px) { .player-appearance-settings { top: 54px; max-height: calc(100dvh - 62px); } }
@media (max-width: 760px) {
  .player-appearance-settings { --settings-pad: 18px; inset: auto 0 0; width: 100%; max-width: none; max-height: min(82dvh, calc(100dvh - env(safe-area-inset-top) - 8px)); border-radius: 20px 20px 0 0; }
  .settings-body { padding-bottom: calc(20px + env(safe-area-inset-bottom)); }
  .player-appearance-settings::backdrop { background: rgb(8 13 20 / 46%); }
}
@media (forced-colors: active) {
  :deep(.setting-switch input) { appearance: auto; }
  :deep(.setting-switch input::before) { display: none; }
}
</style>
