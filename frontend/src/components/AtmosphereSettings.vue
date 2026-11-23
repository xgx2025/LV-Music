<script setup lang="ts">
import { computed, nextTick, ref, watchEffect } from 'vue';
import type { EffectHost } from '../player/effects/host';
import AppIcon from './AppIcon.vue';
import EffectAction from './EffectAction.vue';

const { host } = defineProps<{ host: EffectHost }>();
const { prefs, entries, selected, definitions, adjusted, issues, online, busy } = host;
const scenes = computed(() => entries.value.filter(entry => entry.kind === 'scene'));
const available = computed(() => entries.value.filter(entry => entry.kind === 'effect' && !selected.value.includes(entry.id)));
const currentScene = computed(() => scenes.value.find(scene => scene.id === prefs.value.scene)?.label ?? host.recipe.value.label);
const hasBackground = computed(() => selected.value.some(id => definitions.value[id]?.slot === 'background'));
const effectName = (id: string) => definitions.value[id]?.label ?? entries.value.find(entry => entry.id === id)?.label ?? id;
const panel = ref<HTMLElement>();
const hint = ref('');
const pending = ref('');
const feedback = ref('');

// Escape dismisses the visible hint first, including one opened by the mouse.
watchEffect(onCleanup => {
  if (!hint.value) return;
  function dismiss(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    hint.value = '';
    event.preventDefault();
    event.stopPropagation();
  }
  window.addEventListener('keydown', dismiss, true);
  onCleanup(() => window.removeEventListener('keydown', dismiss, true));
});

async function chooseScene(id: string) {
  pending.value = id;
  feedback.value = '';
  await host.changeScene(id);
  if (pending.value === id) pending.value = '';
}
async function changeEffect(id: string, add: boolean, event: MouseEvent) {
  const button = event.currentTarget;
  const keyboard = button === document.activeElement && event.detail === 0;
  pending.value = id;
  feedback.value = '';
  if (add) await host.enable(id);
  else await host.disable(id);
  if (pending.value !== id) return;
  pending.value = '';
  if (selected.value.includes(id) !== add) return;
  feedback.value = (add ? '已添加' : '已移除') + effectName(id);
  await nextTick();
  if (keyboard && (document.activeElement === document.body || document.activeElement === panel.value?.closest('dialog'))) {
    panel.value?.querySelector<HTMLElement>('[data-effect-action="' + CSS.escape(id) + '"]')?.focus();
  }
}
</script>

<template>
  <section ref="panel" class="atmosphere-settings" aria-label="播放氛围">
    <label class="setting-switch master">
      <span><strong>播放氛围</strong><small>{{ prefs.enabled ? '已开启' : '已关闭' }} · {{ currentScene }}{{ adjusted ? ' · 已调整' : '' }}</small></span>
      <input aria-label="播放氛围" type="checkbox" role="switch" :checked="prefs.enabled" @change="host.toggle()" />
    </label>
    <p v-if="!prefs.enabled" class="paused-note">当前组合已保留。开启播放氛围后可添加效果。</p>
    <div class="section-title"><h3>当前场景</h3>
      <button v-if="adjusted" class="text-action" type="button" @click="host.reset()">恢复场景默认</button>
    </div>
    <div class="scene-options" role="group" aria-label="当前场景">
      <button v-for="scene in scenes" :key="scene.id" type="button" class="scene-choice"
        :aria-pressed="prefs.scene === scene.id" :disabled="!scene.available" @click="chooseScene(scene.id)">
        <span class="scene-art" :data-scene="scene.id" aria-hidden="true"><img v-if="scene.preview" :src="scene.preview" alt="" loading="lazy" /></span>
        <span>{{ scene.label }}<small v-if="!scene.available">版本不兼容</small><small v-else-if="busy && pending === scene.id">正在切换…</small></span>
        <AppIcon v-if="prefs.scene === scene.id" name="check" />
      </button>
    </div>
    <template v-for="scene in scenes" :key="scene.id">
      <p v-if="issues[scene.id]" role="status">{{ scene.label }} · {{ issues[scene.id] }}
        <button class="text-action" type="button" @click="chooseScene(scene.id)">重试</button></p>
    </template>
    <div class="section-title"><h3>已启用的效果 <span>{{ selected.length }}</span></h3></div>
    <p v-if="!selected.length">当前场景尚未添加效果。</p>
    <div v-for="id in selected" :key="id" class="item">
      <div class="effect-row"><strong>{{ effectName(id) }}</strong>
        <EffectAction v-model:hint="hint" :effect-id="id" :effect-name="effectName(id)" kind="remove"
          :pending="pending === id" @activate="changeEffect(id, false, $event)" /></div>
      <p v-if="issues[id]" role="status">{{ issues[id] }} <button class="text-action" type="button" @click="host.retry(id)">重试</button></p>
      <label v-for="s in definitions[id]?.settings" :key="s.key" class="parameter">{{ s.label }}
        <template v-if="s.type === 'range'"><output>{{ host.values(definitions[id]!)[s.key] }}</output>
          <input type="range" :aria-label="s.label" :min="s.min" :max="s.max" :step="s.step" :value="host.values(definitions[id]!)[s.key]" :disabled="busy"
            @input="host.setParam(id, s.key, ($event.target as HTMLInputElement).valueAsNumber)" />
        </template>
        <input v-else-if="s.type === 'switch'" type="checkbox" :checked="Boolean(host.values(definitions[id]!)[s.key])" :disabled="busy"
          @change="host.setParam(id, s.key, ($event.target as HTMLInputElement).checked)" />
        <select v-else :value="host.values(definitions[id]!)[s.key]" :disabled="busy" @change="host.setParam(id, s.key, ($event.target as HTMLSelectElement).value)">
          <option v-for="v in s.options" :key="v">{{ v }}</option>
        </select>
      </label>
    </div>
    <div class="section-title"><h3>可添加的效果 <span>{{ available.length }}</span></h3></div>
    <p v-if="!available.length">当前目录中的效果均已添加。</p>
    <div v-for="entry in available" :key="entry.id" class="item">
      <div class="effect-row">
        <img v-if="entry.preview" class="effect-preview" :src="entry.preview" alt="" loading="lazy" />
        <div class="effect-copy">
          <strong>{{ entry.label }}</strong>
          <p v-if="entry.description">{{ entry.description }}</p>
          <p v-if="!entry.available">版本不兼容</p>
        </div>
        <EffectAction v-model:hint="hint" :effect-id="entry.id" :effect-name="entry.label"
          :kind="entry.slot === 'background' && hasBackground ? 'replace' : 'add'"
          :disabled="!prefs.enabled || !entry.available" :pending="pending === entry.id" @activate="changeEffect(entry.id, true, $event)" />
      </div>
      <p v-if="issues[entry.id]" role="status">{{ issues[entry.id] }}</p>
    </div>
    <p v-if="online" role="status">{{ online }} <button class="text-action" type="button" @click="host.refresh()">重试</button></p>
    <span class="sr-only" role="status">{{ busy ? '正在准备效果…' : feedback }}</span>
  </section>
</template>

<style scoped>
.master { padding-bottom: 14px; border-bottom: 1px solid var(--settings-line); }
.section-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; margin-top: 10px; }
h3 { margin: 0; font-size: 14px; font-weight: 600; }
h3 span { margin-left: 4px; color: var(--cover-muted); font-size: 12px; font-weight: 400; font-variant-numeric: tabular-nums; }
.scene-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.atmosphere-settings .scene-choice { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 54px; padding: 6px; border: 1px solid var(--settings-line); border-radius: 10px; color: var(--cover-near); background: var(--settings-fill); text-align: start; font-size: 13px; }
.atmosphere-settings .scene-choice:hover:not(:disabled), .atmosphere-settings .scene-choice[aria-pressed='true'] { border-color: var(--room-accent); color: var(--room-accent); background: var(--control-hover); }
.scene-choice > span:nth-child(2) { min-width: 0; overflow-wrap: anywhere; }
.scene-choice small { display: block; font-size: 11px; }
.scene-choice .app-icon { margin-left: auto; font-size: 12px; }
.scene-art { width: 34px; height: 38px; flex: none; overflow: hidden; border-radius: 5px; background: linear-gradient(135deg,var(--room-accent),var(--cover-surface)); }
.scene-art img, .effect-preview { width: 100%; height: 100%; object-fit: cover; }
.scene-art[data-scene='original'] { background: repeating-radial-gradient(circle at 20% 90%, transparent 0 4px,#dfbf9433 5px,transparent 6px), linear-gradient(135deg,#504e50,#182633); }
.scene-art[data-scene='sunset'] { background: linear-gradient(155deg,transparent 62%,#654057 63% 74%,#493141 75%), radial-gradient(circle at 34% 42%,#ffd48f 0 23%,transparent 25%), linear-gradient(#ad6576,#efa479); }
.scene-art[data-scene='rain'] { background: repeating-linear-gradient(110deg,transparent 0 5px,#8bb8ca3b 6px,transparent 7px), linear-gradient(160deg,#192f47 32%,#476889 66%,#4f4765 75%,#192b45); }
.scene-art[data-scene='print'] { background: repeating-radial-gradient(ellipse at 10% 105%,#73c3b2 0 1px,#204842 2px 5px); }
.item { border-bottom: 1px solid var(--settings-line); }
.effect-row { min-height: 46px; display: flex; align-items: center; gap: 10px; }
.effect-row strong { font-size: 13px; font-weight: 500; overflow-wrap: anywhere; }
.effect-preview { width: 38px; height: 38px; border-radius: 6px; }
.effect-copy { min-width: 0; padding-block: 7px; }
.atmosphere-settings p { margin: 4px 0 8px; font-size: 12px; line-height: 1.6; color: var(--cover-muted); }
.effect-copy p { margin: 2px 0 0; }
.atmosphere-settings .paused-note { padding-top: 10px; }
.parameter { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 12px; font-size: 13px; }
.parameter output, .parameter input[type='checkbox'] { margin-left: auto; }
.parameter output { font-variant-numeric: tabular-nums; color: var(--room-accent); }
.parameter input { accent-color: var(--room-accent); }
.parameter input[type='range'] { width: 100%; min-height: 32px; margin: 0; }
.parameter select { max-width: 100%; min-height: 44px; margin-left: auto; color: inherit; background: var(--cover-surface); border: 1px solid var(--settings-line); border-radius: 6px; }
</style>
