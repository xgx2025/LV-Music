import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue';
import { builtins, cachedCatalog, manifest, refreshCatalog } from './library';
import { check, choose, parameters, type Effect, type Params, type Scene, type Signals } from './contract';
import { emptyOverrides, preferenceKey, restorePreferences, save, type Preferences } from './preferences';
import { FrameClock, prepareLayer, type Layer } from './runtime';

const original = builtins.find(m => m.id === 'original') as Scene;
export function useEffectHost(root: Ref<HTMLElement | undefined>, expanded: Ref<boolean>, signals: Ref<Signals>) {
  const prefs = shallowRef(restorePreferences());
  const releases = shallowRef(cachedCatalog());
  const online = ref(''), issues = ref<Record<string,string>>({}), busy = ref(false);
  const recipe = shallowRef(original), selected = shallowRef<string[]>([]), definitions = shallowRef<Record<string,Effect>>({});
  const entries = computed(() => [...builtins,...releases.value].filter((r,i,all) => all.findIndex(a => a.id === r.id) === i).map(r => {
    const v = choose([...builtins,...releases.value],r.id);
    return {id:r.id,kind:r.kind,label:v?.label ?? r.label,available:!!v,preview:v && 'preview' in v ? v.preview as string : undefined,
      slot:v && 'slot' in v ? v.slot : undefined,
      description:v && 'description' in v ? v.description as string : ''};
  }));
  const overrides = computed(() => prefs.value.scenes[prefs.value.scene] || emptyOverrides());
  const sceneOnly = computed(() => new Set([
    ...releases.value.flatMap(r => r.boundEffects ?? []),
    ...builtins.flatMap(m => m.kind === 'scene' && m.composition === 'bound' ? m.effects.map(d => d.id) : []),
  ]));
  function canAdd(id: string, scene = recipe.value) {
    const entry = entries.value.find(r => r.id === id);
    if (!entry || entry.kind !== 'effect') return false;
    if (scene.effects.some(d => d.id === id)) return scene.composition !== 'bound';
    return !sceneOnly.value.has(id) && (scene.composition !== 'bound' || entry.slot === 'cover');
  }
  function reconcileComposition(scene: Scene, p: Preferences) {
    const o = p.scenes[p.scene];
    if (!o || scene.id !== p.scene) return;
    const rejected = o.added.filter(id => entries.value.some(r => r.id === id) && !canAdd(id, scene));
    const replacedBackground = rejected.some(id => entries.value.find(r => r.id === id)?.slot === 'background');
    o.added = o.added.filter(id => !rejected.includes(id));
    for (const id of rejected) delete o.params[id];
    o.removed = o.removed.filter(id => {
      const part = scene.effects.some(d => d.id === id);
      return !(part && (scene.composition === 'bound' ||
        replacedBackground && entries.value.find(r => r.id === id)?.slot === 'background'));
    });
  }
  const adjusted = computed(() => overrides.value.added.length + overrides.value.removed.length + Object.keys(overrides.value.params).length > 0);
  const layers = new Map<string,Layer>();
  const clock = new FrameClock();
  let reconcileAfterLoad = false;
  let operation: AbortController | undefined, discovery: AbortController | undefined, confirmed = false;
  function persist(p: Preferences) { prefs.value = p; save(preferenceKey,p); }
  function names(scene: Scene, p: Preferences) {
    const o = p.scenes[p.scene] || emptyOverrides();
    return [...new Set([...scene.effects.map(d => d.id),...o.added])].filter(id => !o.removed.includes(id));
  }
  function values(e: Effect, scene = recipe.value, p = prefs.value) {
    return parameters(e.settings,{...scene.effects.find(d => d.id === e.id)?.params,...p.scenes[p.scene]?.params[e.id]});
  }
  function clear() {
    operation?.abort(); busy.value = false;
    for (const layer of layers.values()) layer.dispose();
    layers.clear();
  }
  function forget(p: Preferences,scene: Scene,id: string) {
    const o = p.scenes[p.scene] ??= emptyOverrides();
    o.added = o.added.filter(key => key !== id);
    if (scene.effects.some(d => d.id === id) && !o.removed.includes(id)) o.removed.push(id);
    delete o.params[id];
  }
  async function apply(p = structuredClone(prefs.value), strictId?: string, retry?: string) {
    operation?.abort();
    const op = operation = new AbortController();
    const staged = new Map<string,Layer>();
    const keep = new Map<string,Layer>(), defs: Record<string,Effect> = {}, errors: Record<string,string> = {};
    const exists = (id:string) => entries.value.some(r => r.id === id);
    busy.value = true;
    try {
      let scene: Scene;
      try {
        // Keep the mounted recipe pinned until a new activation or a confirmed withdrawal.
        const newlyBound = recipe.value.composition !== 'bound' &&
          choose(releases.value, p.scene)?.boundEffects !== undefined;
        const running = layers.size && !newlyBound && recipe.value.id === p.scene && strictId !== p.scene && exists(p.scene);
        const m = running ? recipe.value : await manifest(p.scene,releases.value,op.signal);
        check(m.kind === 'scene','场景类型无效'); scene = m;
      } catch (e) {
        if (strictId || op.signal.aborted) throw e;
        errors[p.scene] = '当前场景暂不可用，显示原始听音室';
        if (confirmed && !exists(p.scene)) p.scene = original.id;
        scene = original;
      }
      reconcileComposition(scene,p);
      const ids = names(scene,p);
      // A re-enabled recipe effect wins over an earlier manual replacement.
      if (strictId && ids.includes(strictId)) ids.push(...ids.splice(ids.indexOf(strictId),1));
      for (const id of ids) {
        op.signal.throwIfAborted();
        const existing = layers.get(id);
        try {
          if (confirmed && !exists(id)) {
            if (p.scenes[p.scene]?.added.includes(id)) forget(p,scene,id);
            else errors[id] = '配方中的效果已下架';
            continue;
          }
          const dep = scene.effects.find(d => d.id === id);
          const reuse = existing && recipe.value.id === scene.id && existing.staticMode === signals.value.reduced && retry !== id;
          if (dep && !reuse && exists(id) && !choose([...builtins,...releases.value],id,dep)) {
            errors[id] = '配方没有可用的兼容版本'; continue;
          }
          const e = reuse ? existing.effect : await manifest(id,releases.value,op.signal,dep);
          check(e.kind === 'effect','引用的作品不是效果');
          defs[id] = e;
          if (!expanded.value || !p.enabled) continue;
          const parent = root.value?.querySelector<HTMLElement>(`[data-effect-slot="${e.slot}"]`);
          check(parent,'听音室尚未就绪');
          let layer = reuse ? existing : undefined;
          if (!layer) {
            layer = await prepareLayer(e,parent,signals.value,values(e,scene,p),clock,op.signal,
              !strictId || id !== strictId && strictId !== scene.id, message => {
                if (layer && layers.get(id) === layer) issues.value = {...issues.value,[id]:message};
                else errors[id] = message;
              });
            staged.set(id,layer);
          } else if (issues.value[id]) errors[id] = issues.value[id];
          for (const [key,other] of keep) {
            if (e.slot === 'background' && other.effect.slot === 'background' || e.group && other.effect.group === e.group) {
              keep.delete(key); forget(p,scene,key); delete defs[key];
            }
          }
          keep.set(id,layer);
        } catch (error) {
          op.signal.throwIfAborted();
          if (strictId === id || strictId === scene.id) throw error;
          errors[id] = error instanceof Error ? error.message : '效果暂不可用';
        }
      }
      if (expanded.value && p.enabled && Object.keys(errors).length && ![...keep.values()].some(l => l.effect.slot === 'background')) {
        const fallback = builtins.find(m => m.id === 'original-light') as Effect;
        const parent = root.value?.querySelector<HTMLElement>('[data-effect-slot="background"]');
        if (parent) {
          const prior = layers.get(fallback.id);
          const layer = prior ?? await prepareLayer(fallback,parent,signals.value,{},clock,op.signal,true,() => {});
          if (!prior) staged.set(fallback.id,layer);
          keep.set(fallback.id,layer);
        }
      }
      op.signal.throwIfAborted();
      for (const [id,layer] of layers) if (keep.get(id) !== layer) { layer.dispose(); layers.delete(id); }
      // Visual stacking always follows the recipe, even when preparation order changes.
      for (const id of new Set([...names(scene,p),...keep.keys()])) {
        const layer = keep.get(id);
        if (!layer) continue;
        staged.delete(id);
        layer.surface.parentElement!.append(layer.surface);
        layer.surface.style.visibility = '';
        layer.update(signals.value,values(layer.effect,scene,p));
        layers.set(id,layer);
      }
      recipe.value = scene; selected.value = names(scene,p); definitions.value = defs; issues.value = errors;
      persist(p);
    } catch (error) {
      if (!op.signal.aborted) issues.value[strictId || retry || p.scene] = error instanceof Error ? error.message : '效果加载失败';
    } finally {
      for (const layer of staged.values()) layer.dispose();
      if (op === operation) {
        busy.value = false;
        if (reconcileAfterLoad && expanded.value) { reconcileAfterLoad = false; void apply(); }
      }
    }
  }
  async function refresh() {
    discovery?.abort();
    const request = discovery = new AbortController();
    try {
      releases.value = await refreshCatalog(AbortSignal.any([request.signal,AbortSignal.timeout(10000)]));
      if (request.signal.aborted) return;
      confirmed = true; online.value = '';
      if (expanded.value && !busy.value) await apply();
      else if (expanded.value) reconcileAfterLoad = true;
    } catch {
      if (!request.signal.aborted) online.value = '目录暂时无法更新，保留上次的选择';
    }
  }
  function changeScene(id:string) { const p = structuredClone(prefs.value); p.scene = id; return apply(p,id); }
  function enable(id:string) {
    if (!canAdd(id)) return Promise.resolve();
    const p = structuredClone(prefs.value);
    const o = p.scenes[p.scene] ??= emptyOverrides();
    o.removed = o.removed.filter(key => key !== id);
    if (!recipe.value.effects.some(d => d.id === id) && !o.added.includes(id)) o.added.push(id);
    return apply(p,id);
  }
  function disable(id:string) {
    if (recipe.value.composition === 'bound' && recipe.value.effects.some(d => d.id === id)) return Promise.resolve();
    const p = structuredClone(prefs.value);
    forget(p,recipe.value,id);
    return apply(p);
  }
  function reset() { const p = structuredClone(prefs.value); delete p.scenes[p.scene]; return apply(p,p.scene); }
  function toggle() { const p = structuredClone(prefs.value); p.enabled = !p.enabled; return apply(p); }
  function setParam(id:string,key:string,value:Params[string]) {
    const e = definitions.value[id]; if (!e) return;
    const p = structuredClone(prefs.value);
    const o = p.scenes[p.scene] ??= emptyOverrides();
    const validated = parameters(e.settings,{...values(e),[key]:value});
    const patch = o.params[id] ??= {};
    const defaults = parameters(e.settings,recipe.value.effects.find(d => d.id === id)?.params);
    if (validated[key] === defaults[key]) delete patch[key]; else patch[key] = validated[key]!;
    if (!Object.keys(patch).length) delete o.params[id];
    layers.get(id)?.update(signals.value,validated); persist(p);
  }
  watch(expanded, open => { if (open) void apply(); else clear(); },{flush:'post'});
  watch(() => signals.value.reduced, () => { if (expanded.value) void apply(); });
  watch(signals,s => { for (const layer of layers.values()) layer.update(s,values(layer.effect)); });
  onScopeDispose(() => { discovery?.abort(); clear(); });
  void refresh();
  return {prefs,recipe,entries,selected,definitions,adjusted,issues,busy,online,values,canAdd,refresh,changeScene,enable,disable,reset,toggle,setParam,retry:(id:string)=>apply(undefined,undefined,id)};
}
export type EffectHost = ReturnType<typeof useEffectHost>;
