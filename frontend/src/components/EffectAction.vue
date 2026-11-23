<script setup lang="ts">
import { computed, onBeforeUnmount, useId } from 'vue';
import AppIcon from './AppIcon.vue';

const props = defineProps<{
  effectId: string;
  effectName: string;
  kind: 'add' | 'remove' | 'replace';
  disabled?: boolean;
  pending?: boolean;
}>();
const emit = defineEmits<{ activate: [event: MouseEvent] }>();
const hint = defineModel<string>('hint', { required: true });
const hintId = useId();
const actions = {
  add: { icon: 'plus', label: '添加', tip: '添加到当前场景' },
  remove: { icon: 'minus', label: '移除', tip: '从当前场景移除' },
  replace: { icon: 'exchange', label: '替换当前背景', tip: '替换当前背景' },
} as const;
const action = computed(() => actions[props.kind]);
let pointerVisited = false;
function showHint() {
  if (!props.disabled && !props.pending) hint.value = hintId;
}
function pointerMove(event: PointerEvent) {
  // A row moving under a stationary pointer after an edit is not a new hover.
  if (pointerVisited || event.pointerType !== 'mouse' || !(event.movementX || event.movementY)) return;
  pointerVisited = true;
  showHint();
}
function pointerLeave(event: PointerEvent) {
  pointerVisited = false;
  if (!(event.currentTarget as HTMLElement).querySelector(':focus-visible')) hideHint();
}
function hideHint() {
  if (hint.value === hintId) hint.value = '';
}
function activate(event: MouseEvent) {
  hideHint();
  if (!props.pending) emit('activate', event);
}
onBeforeUnmount(hideHint);
</script>

<template>
  <span class="effect-action" @pointermove="pointerMove" @pointerleave="pointerLeave">
    <button type="button" class="action-target" :class="kind" :data-effect-action="effectId"
      :aria-label="action.label + effectName" :aria-describedby="hint === hintId ? hintId : undefined"
      :aria-busy="pending || undefined" :disabled="disabled"
      @focus="($event.target as HTMLElement).matches(':focus-visible') && showHint()" @blur="hideHint" @click="activate">
      <span class="action-face">
        <AppIcon :name="pending ? 'spinner' : action.icon" />
        <span v-if="kind === 'replace' && !pending" class="touch-label">替换背景</span>
      </span>
    </button>
    <span v-if="hint === hintId" :id="hintId" role="tooltip" class="action-hint">{{ action.tip }}</span>
  </span>
</template>

<style scoped>
.effect-action { position: relative; display: inline-flex; flex: none; margin-inline-start: auto; }
.effect-action .action-target {
  display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 0;
  border: 0; border-radius: 50%; box-shadow: none; color: var(--room-accent); background: transparent;
}
.effect-action .action-target.remove { color: var(--cover-near); }
.effect-action .action-target:hover:not(:disabled) { color: var(--room-accent); background: transparent; }
.action-face {
  display: inline-flex; align-items: center; justify-content: center; min-width: 30px; height: 30px;
  border: 1px solid var(--settings-line); border-radius: 50px; background: var(--settings-fill);
}
.action-face .app-icon { margin: 0; width: 16px; height: 16px; font-size: 16px; }
.action-target:is(:hover, :focus-visible):not(:disabled) .action-face { border-color: currentColor; background: var(--control-hover); }
.action-target:focus-visible { outline-offset: -2px; }
.touch-label { display: none; }
.action-hint {
  position: absolute; z-index: 1; right: 100%; top: 50%; transform: translateY(-50%);
  width: max-content; padding: 4px 9px; border: 1px solid var(--settings-line); border-radius: 6px;
  color: var(--cover-near); background: var(--cover-surface); box-shadow: 0 3px 10px #0002; font-size: 12px;
}
@media (hover: none), (pointer: coarse), (max-width: 760px) {
  .replace .touch-label { display: inline; padding-inline: 9px; font-size: 12px; }
  .replace .action-face:has(.touch-label) .app-icon { display: none; }
  .action-target.replace { border-radius: 10px; }
}
</style>
