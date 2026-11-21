<script setup lang="ts">
import { computed } from 'vue';
import type { EffectHost } from '../player/effects/host';
import { builtins } from '../player/effects/library';
const {host} = defineProps<{host:EffectHost}>();
const {prefs,entries,selected,definitions,adjusted,issues,online,busy} = host;
const available = computed(() => entries.value.filter(e => e.kind === 'effect' && !selected.value.includes(e.id)));
function action(id:string) {
  const e = builtins.find(e => e.id === id) ?? entries.value.find(e => e.id === id);
  return e && 'slot' in e && e.slot === 'background' && selected.value.some(k => definitions.value[k]?.slot === 'background') ? '替换当前背景' : '添加';
}
</script>
<template>
  <section class="atmosphere-settings" aria-label="播放氛围">
    <label class="master"><strong>播放氛围</strong><input type="checkbox" role="switch" :checked="prefs.enabled" @change="host.toggle()" /></label>
    <label class="scene-select">当前场景
      <select :value="prefs.scene" @change="host.changeScene(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = prefs.scene">
        <option v-for="e in entries.filter(e => e.kind === 'scene')" :key="e.id" :value="e.id" :disabled="!e.available">{{ e.label }}{{ e.id === prefs.scene && adjusted ? ' · 已调整' : '' }}{{ !e.available ? ' · 版本不兼容' : '' }}</option>
      </select>
    </label>
    <p v-for="e in entries.filter(e => e.kind === 'scene' && issues[e.id])" :key="e.id" role="status">{{ e.label }} · {{ issues[e.id] }} <button @click="host.changeScene(e.id)">重试</button></p>
    <button v-if="adjusted" type="button" class="restore" @click="host.reset()">恢复场景默认</button>
    <h3>已启用的效果</h3>
    <p v-if="!selected.length">当前组合为空</p>
    <div v-for="id in selected" :key="id" class="item">
      <div class="line"><strong>{{ definitions[id]?.label || entries.find(e => e.id === id)?.label || id }}</strong>
        <button type="button" :aria-label="'移除' + (definitions[id]?.label || id)" @click="host.disable(id)">移除</button></div>
      <p v-if="issues[id]" role="status">{{ issues[id] }} <button @click="host.retry(id)">重试</button></p>
      <label v-for="s in definitions[id]?.settings" :key="s.key" class="parameter">{{ s.label }}
        <template v-if="s.type === 'range'"><output>{{ host.values(definitions[id]!)[s.key] }}</output>
          <input type="range" :aria-label="s.label" :min="s.min" :max="s.max" :step="s.step" :value="host.values(definitions[id]!)[s.key]" :disabled="busy" @input="host.setParam(id,s.key,($event.target as HTMLInputElement).valueAsNumber)" />
        </template>
        <input v-else-if="s.type === 'switch'" type="checkbox" :checked="Boolean(host.values(definitions[id]!)[s.key])" :disabled="busy" @change="host.setParam(id,s.key,($event.target as HTMLInputElement).checked)" />
        <select v-else :value="host.values(definitions[id]!)[s.key]" :disabled="busy" @change="host.setParam(id,s.key,($event.target as HTMLSelectElement).value)">
          <option v-for="v in s.options" :key="v">{{ v }}</option></select>
      </label>
    </div>
    <h3>可添加的效果</h3>
    <div v-for="e in available" :key="e.id" class="item">
      <div class="line"><img v-if="e.preview" :src="e.preview" alt="" loading="lazy" /><strong>{{ e.label }}</strong>
        <button :disabled="!prefs.enabled || !e.available" :aria-label="action(e.id) + e.label" @click="host.enable(e.id)">{{ e.available ? action(e.id) : '版本不兼容' }}</button></div>
      <p v-if="e.description">{{ e.description }}</p>
      <p v-if="issues[e.id]" role="status">{{ issues[e.id] }}</p>
    </div>
    <p v-if="busy" role="status">正在准备效果…</p>
    <p v-if="online" role="status">{{ online }} <button @click="host.refresh()">重试</button></p>
  </section>
</template>
<style scoped>
.atmosphere-settings { margin-top: 16px; border-top: 1px solid color-mix(in srgb,var(--cover-near) 24%,transparent); font-size: 12px; }
.master,.line,.parameter,.scene-select { display:flex; align-items:center; gap:8px; }
.master { min-height:44px; justify-content:space-between; }
.atmosphere-settings input { accent-color:var(--room-accent); }
.scene-select { flex-wrap:wrap; color:var(--cover-near); }
.scene-select span { margin-left:auto; font-size:10px; }
select { width:100%; padding:8px; color:var(--cover-lyric); background:var(--cover-surface); border:1px solid var(--cover-muted); border-radius:5px; }
h3 { font-size:11px; font-weight:500; margin:18px 0 4px; color:var(--cover-near); }
.item { border-bottom:1px solid color-mix(in srgb,var(--cover-near) 15%,transparent); }
.line { min-height:40px; }
.line strong { font-weight:500; }
.line img { width:36px; height:28px; object-fit:cover; border-radius:3px; }
.line button { margin-left:auto; }
.atmosphere-settings button { height:auto; width:auto; padding:4px 8px; min-height:36px; background:transparent; border:none; color:var(--room-accent); font-size:12px; }
.atmosphere-settings p { margin:0 0 8px; color:var(--cover-near); font-size:11px; }
.parameter { flex-wrap:wrap; padding:4px 0 10px; }
.parameter output { margin-left:auto; font-variant-numeric:tabular-nums; }
.parameter input[type=range] { width:100%; }
</style>
