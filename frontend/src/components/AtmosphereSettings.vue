<script setup lang="ts">
import { computed, nextTick, ref, watch, watchEffect } from 'vue';
import type { EffectHost } from '../player/effects/host';
import AppIcon from './AppIcon.vue';
import EffectAction from './EffectAction.vue';

const { host } = defineProps<{ host: EffectHost }>();
const { prefs, entries, selected, definitions, adjusted, issues, online, busy } = host;
const scenes = computed(() => entries.value.filter(entry => entry.kind === 'scene'));
const bound = computed(() => host.recipe.value.composition === 'bound');
const groups = computed(() => {
  if (!bound.value) return [{ title: prefs.value.enabled ? '当前搭配' : '已保存的搭配', native: false, ids: selected.value }];
  const parts = host.recipe.value.effects.map(effect => effect.id);
  const covers = selected.value.filter(id => !parts.includes(id));
  return [
    { title: '场景动效', native: true, ids: parts },
    ...(covers.length ? [{ title: '已添加的封面装饰', native: false, ids: covers }] : []),
  ];
});
const available = computed(() => entries.value.filter(entry => host.canAdd(entry.id) && !selected.value.includes(entry.id)));
const libraries = computed(() => [
  { id: 'cover', title: '添加封面装饰', items: available.value.filter(entry => entry.slot === 'cover') },
  { id: 'other', title: '更多效果', items: available.value.filter(entry => entry.slot !== 'cover') },
].filter(group => group.items.length));
const openLibrary = ref('');
watch(() => prefs.value.scene, () => { openLibrary.value = ''; });
const currentScene = computed(() => scenes.value.find(scene => scene.id === prefs.value.scene)?.label ?? host.recipe.value.label);
const hasBackground = computed(() => selected.value.some(id => definitions.value[id]?.slot === 'background'));
const effectName = (id: string) => definitions.value[id]?.label ?? entries.value.find(entry => entry.id === id)?.label ?? id;
const sceneOpen = ref(false);
const sceneToggle = ref<HTMLButtonElement>();
const slotNames = { background: '房间背景', ambient: '环境叠层', cover: '封面舞台', 'lyric-edge': '歌词周边' };
const scenePreview = computed(() => scenes.value.find(scene => scene.id === prefs.value.scene)?.preview);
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
  if (pending.value !== id) return;
  pending.value = '';
  if (prefs.value.scene === id && !issues.value[id]) {
    sceneOpen.value = false;
    await nextTick();
    sceneToggle.value?.focus({ preventScroll: true });
  }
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
    const target = panel.value?.querySelector<HTMLElement>('[data-effect-action="' + CSS.escape(id) + '"]');
    (target ?? panel.value?.querySelector<HTMLElement>('.library-toggle') ?? sceneToggle.value)?.focus();
  }
}
</script>

<template>
  <section ref="panel" class="atmosphere-settings" aria-label="播放氛围">
    <label class="setting-switch master">
      <strong>播放氛围</strong>
      <span class="switch-status">{{ prefs.enabled ? '已开启' : '已关闭' }}</span>
      <input aria-label="播放氛围" type="checkbox" role="switch" :checked="prefs.enabled" @change="host.toggle()" />
    </label>
    <p v-if="!prefs.enabled" class="paused-note">当前组合已保留。重新开启后恢复。</p>
    <button ref="sceneToggle" type="button" class="scene-summary" aria-controls="scene-options" :aria-expanded="sceneOpen"
      @click="sceneOpen = !sceneOpen">
      <span class="scene-art" :data-scene="prefs.scene" aria-hidden="true"><img v-if="scenePreview" :src="scenePreview" alt="" /></span>
      <span class="scene-summary-copy"><small>当前场景{{ adjusted ? ' · 已调整' : '' }}</small><strong>{{ currentScene }}</strong></span>
      <span class="scene-command">{{ sceneOpen ? '收起场景' : '切换场景' }}</span>
    </button>
    <div v-show="sceneOpen" id="scene-options" class="scene-options" role="group" aria-label="当前场景">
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
    <section v-for="(group, index) in groups" :key="group.title" class="settings-section">
      <div class="section-title"><h3 :id="'mix-heading-' + index">{{ group.title }} <span v-if="!group.native">{{ group.ids.length }}</span></h3>
        <button v-if="adjusted && index === 0" :disabled="busy" class="text-action" type="button" @click="host.reset()">恢复场景默认</button>
      </div>
      <div class="mix" role="group" :aria-labelledby="'mix-heading-' + index" :class="{ suspended: !prefs.enabled, native: group.native }">
        <p v-if="!group.ids.length" class="empty-mix">还没有效果，可从下方添加。</p>
        <div v-for="id in group.ids" :key="id" class="item">
          <div v-if="!group.native" class="effect-row">
            <span class="state-mark" :class="{ attention: issues[id] }" aria-hidden="true">
              <AppIcon :name="!prefs.enabled ? 'pause' : issues[id] ? 'info' : 'check'" />
            </span>
            <div class="effect-copy"><strong>{{ effectName(id) }}</strong>
              <small>{{ !prefs.enabled ? '已暂停' : issues[id] ? '需查看' : '已启用' }}<template v-if="definitions[id]"> · {{ slotNames[definitions[id]!.slot] }}</template></small>
            </div>
            <EffectAction v-model:hint="hint" :effect-id="id" :effect-name="effectName(id)" kind="remove"
              :pending="pending === id" @activate="changeEffect(id, false, $event)" /></div>
          <p v-if="issues[id]" role="status">{{ effectName(id) }} · {{ issues[id] }} <button class="text-action" type="button" @click="host.retry(id)">重试</button></p>
          <label v-for="s in definitions[id]?.settings" :key="s.key" class="parameter" :class="{ 'setting-switch': s.type === 'switch' }">{{ s.label }}
            <template v-if="s.type === 'range'"><output>{{ host.values(definitions[id]!)[s.key] }}</output>
              <input type="range" :aria-label="s.label" :min="s.min" :max="s.max" :step="s.step" :value="host.values(definitions[id]!)[s.key]" :disabled="busy || !prefs.enabled"
                @input="host.setParam(id, s.key, ($event.target as HTMLInputElement).valueAsNumber)" />
            </template>
            <input v-else-if="s.type === 'switch'" type="checkbox" role="switch" :checked="Boolean(host.values(definitions[id]!)[s.key])" :disabled="busy || !prefs.enabled"
              @change="host.setParam(id, s.key, ($event.target as HTMLInputElement).checked)" />
            <select v-else :value="host.values(definitions[id]!)[s.key]" :disabled="busy || !prefs.enabled" @change="host.setParam(id, s.key, ($event.target as HTMLSelectElement).value)">
              <option v-for="v in s.options" :key="v">{{ v }}</option>
            </select>
          </label>
        </div>
      </div>
    </section>
    <div v-for="library in libraries" :key="library.id" class="library">
      <button class="library-toggle" type="button" :aria-expanded="openLibrary === library.id"
        :aria-controls="'library-' + library.id" @click="openLibrary = openLibrary === library.id ? '' : library.id">
        {{ library.title }}
        <span>{{ library.items.length }} 项 <AppIcon :name="openLibrary === library.id ? 'chevron-up' : 'chevron-down'" /></span>
      </button>
      <div v-if="openLibrary === library.id" :id="'library-' + library.id">
        <div v-for="entry in library.items" :key="entry.id" class="item">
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
      </div>
    </div>
    <p v-if="online" role="status">{{ online }} <button class="text-action" type="button" @click="host.refresh()">重试</button></p>
    <span class="sr-only" role="status">{{ busy ? '正在准备效果…' : feedback }}</span>
  </section>
</template>

<style scoped>
.library { border-top: 1px solid var(--settings-line); margin-top: 12px; }
.library-toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; min-height: 48px; padding: 0; text-align: start; font: inherit; font-weight: 600; color: var(--cover-lyric); border: 0; background: transparent; cursor: pointer; }
.library-toggle span { display: inline-flex; align-items: center; gap: 8px; color: var(--cover-muted); font-size: 12px; font-weight: 400; }
.library-toggle .app-icon { width: 12px; height: 12px; font-size: 10px; }
.library-toggle[aria-expanded="true"] { color: var(--room-accent); }
.mix.native { border-color: var(--settings-line); background: var(--settings-fill); }
.native .parameter { margin: 0; min-height: 48px; }
.native .parameter + .parameter { border-top: 1px solid var(--settings-line); }
.master { padding-bottom: 8px; }
.switch-status { margin-left: auto; font-size: 12px; color: var(--cover-near); }
.atmosphere-settings .scene-summary {
  display: flex; align-items: center; width: 100%; gap: 12px; padding: 10px 12px;
  background: var(--settings-fill); border: 1px solid var(--settings-line); border-radius: 10px; text-align: left;
}
.scene-summary .scene-art { width: 42px; height: 44px; }
.scene-summary-copy { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.scene-summary-copy small, .scene-command { font-size: 12px; color: var(--cover-muted); }
.scene-summary-copy strong { font-size: 15px; color: var(--cover-lyric); }
.scene-command { margin-left: auto; flex: none; color: var(--room-accent); }
.mix { border: 1px solid color-mix(in srgb, var(--room-accent) 36%, transparent); border-radius: 10px; padding-inline: 12px; background: color-mix(in srgb, var(--room-accent) 6%, transparent); }
.mix.suspended { background: var(--settings-fill); border-color: var(--settings-line); }
.mix .item:last-child { border-bottom: 0; }
.mix .effect-row { min-height: 52px; }
.effect-copy small { display: block; color: var(--cover-muted); font-size: 11px; }
.state-mark { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; color: var(--cover-on-accent); background: var(--room-accent); }
.state-mark .app-icon { width: 13px; height: 13px; margin: 0; font-size: 13px; }
.suspended .state-mark, .state-mark.attention { background: var(--settings-fill); color: var(--cover-near); }
.mix .empty-mix { padding-block: 10px; }

.section-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; margin-top: 10px; }
h3 { margin: 0; font-size: 14px; font-weight: 600; }
h3 span { margin-left: 4px; color: var(--cover-muted); font-size: 12px; font-weight: 400; font-variant-numeric: tabular-nums; }
.scene-options { margin-top: 8px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.atmosphere-settings .scene-choice { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 54px; padding: 6px; border: 1px solid var(--settings-line); border-radius: 10px; color: var(--cover-near); background: var(--settings-fill); text-align: start; font-size: 13px; }
.atmosphere-settings .scene-choice:hover:not(:disabled), .atmosphere-settings .scene-choice[aria-pressed='true'] { border-color: var(--room-accent); color: var(--room-accent); background: var(--control-hover); }
.scene-choice > span:nth-child(2) { min-width: 0; overflow-wrap: anywhere; }
.scene-choice small { display: block; font-size: 11px; }
.scene-choice .app-icon { margin-left: auto; font-size: 12px; }
.scene-art { width: 34px; height: 38px; flex: none; overflow: hidden; border-radius: 5px; background: linear-gradient(135deg,var(--room-accent),var(--cover-surface)); }
.scene-art img, .effect-preview { width: 100%; height: 100%; object-fit: cover; }
.scene-art[data-scene='original'] { background: repeating-radial-gradient(circle at 20% 90%, transparent 0 4px,#dfbf9433 5px,transparent 6px), linear-gradient(135deg,#504e50,#182633); }
.scene-art[data-scene='sunset'] { background: linear-gradient(155deg,transparent 62%,#654057 63% 74%,#493141 75%), radial-gradient(circle at 34% 42%,#ffd48f 0 23%,transparent 25%), linear-gradient(#ad6576,#efa479); }
.scene-art[data-scene='rain'] { background: #18232a url('../assets/night-window-preview.webp') center / cover no-repeat; }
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
