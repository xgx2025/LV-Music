import { effectScope, nextTick, ref, shallowRef } from 'vue';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useEffectHost } from '../src/player/effects/host';
import { cachedCatalog, refreshCatalog } from '../src/player/effects/library';
import published from '../public/player-effects/catalog.json';
import teaScene from '../../effects/rainy-tea/manifest.json';
import teaWindow from '../../effects/tea-window/manifest.json';
import { preferenceKey, restorePreferences } from '../src/player/effects/preferences';
import type { Effect, Signals } from '../src/player/effects/contract';

const { prepare } = vi.hoisted(() => ({prepare:vi.fn()}));
vi.mock('../src/player/effects/runtime',() => ({FrameClock:class {},prepareLayer:prepare}));
const stored = new Map<string,string>();
const signals = shallowRef<Signals>({position:80,line:12,reduced:false,visible:true,playing:false,focused:false,theme:'dark',trackKey:'local:A',seekRevision:0,lyricsView:false,primary:'#fff',paletteStatus:'idle'});
const parent = {append:vi.fn()}, root = shallowRef({querySelector:()=>parent} as unknown as HTMLElement);
const scope = () => {
  const life = effectScope();
  const expanded = ref(false);
  const host = life.run(() => useEffectHost(root,expanded,signals))!;
  return {life,host,expanded};
};
function layer(effect:Effect) {
  return {effect,surface:{parentElement:parent,style:{}},staticMode:false,update:vi.fn(),dispose:vi.fn()};
}
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({complete:true,releases:[]})));
  vi.stubGlobal('localStorage',{getItem:(key:string)=>stored.get(key) ?? null,setItem:(key:string,v:string)=>stored.set(key,v)});
  prepare.mockReset().mockImplementation(async e=>layer(e));
});
afterEach(() => vi.unstubAllGlobals());

it('恢复绑定场景的原配组件，隔离专属效果并按场景保存参数', async () => {
  const scenes = {
    'rainy-tea': { added: ['city', 'rainfall'], removed: ['tea-window'], params: { 'tea-window': { steam: false } } },
    print: { added: ['tea-window'], removed: ['contour'], params: {} },
  };
  stored.set(preferenceKey, JSON.stringify({ version: 1, enabled: true, scene: 'rainy-tea', scenes }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('catalog.json')) return Response.json(published);
    if (url.includes('/rainy-tea/')) return Response.json(teaScene);
    if (url.includes('/tea-window/')) return Response.json(teaWindow);
    throw Error('意外请求 ' + url);
  }));
  const { host, expanded, life } = scope();
  expanded.value = true;
  await vi.waitFor(() => expect(host.selected.value).toEqual(['tea-window']));
  expect(host.values(host.definitions.value['tea-window']!).steam).toBe(false);
  expect(host.canAdd('glass-refraction')).toBe(true);
  await host.disable('tea-window');
  await host.enable('city');
  expect(host.selected.value).toEqual(['tea-window']);
  await host.changeScene('print');
  expect(host.selected.value).toEqual(['contour', 'groove']);
  expect(host.canAdd('petal-ripple')).toBe(false);
  await host.enable('tea-window');
  expect(host.selected.value).toEqual(['contour', 'groove']);
  await host.changeScene('rainy-tea');
  expect(host.values(host.definitions.value['tea-window']!).steam).toBe(false);
  await host.reset();
  expect(host.values(host.definitions.value['tea-window']!).steam).toBe(true);
  life.stop();
});

it('重开设置从同源静态文件读取完整快照，损坏的响应保留上次目录', async () => {
  const fetchFile = vi.mocked(fetch);
  fetchFile.mockResolvedValueOnce(Response.json(published));
  const signal = new AbortController().signal;
  expect(await refreshCatalog(signal)).toEqual(published.releases);
  expect(fetchFile).toHaveBeenCalledWith('/player-effects/catalog.json',expect.objectContaining({cache:'no-store',signal}));
  fetchFile.mockResolvedValueOnce(Response.json({releases:[]}));
  await expect(refreshCatalog(signal)).rejects.toThrow('未取得完整发布目录');
  expect(cachedCatalog()).toEqual(published.releases);
});

it.each([['none','original'],['sunset','sunset'],['rain','rain'],['print','print'],['obsolete','original']])('迁移 %s 且重复启动时优先恢复新版', (old,expected) => {
  stored.set('lvdong.player.listeningMood',old);
  expect(restorePreferences().scene).toBe(expected);
  stored.set('lvdong.player.listeningMood','different');
  expect(restorePreferences().scene).toBe(expected);
  expect(stored.has(preferenceKey)).toBe(true);
});
it('存储受限时仍可修改组合和总开关',async () => {
  vi.stubGlobal('localStorage',{getItem(){throw Error()},setItem(){throw Error()}});
  const {host,life} = scope();
  await host.changeScene('rain');
  await host.disable('rainfall');
  await host.toggle();
  expect(host.prefs.value.enabled).toBe(false);
  expect(host.selected.value).toEqual(['city','reflection']);
  life.stop();
});
it('雨夜换画后，跨场景保留已移除的回光和手动添加的旧背景标识', async () => {
  const scenes = {
    rain: { added: ['groove'], removed: ['reflection'], params: {} },
    print: { added: ['city', 'reflection'], removed: ['contour'], params: {} },
  };
  stored.set(preferenceKey, JSON.stringify({ version: 1, enabled: true, scene: 'rain', scenes }));
  const { host, expanded, life } = scope();
  expanded.value = true;
  await vi.waitFor(() => expect(host.selected.value).toEqual(['city', 'rainfall', 'groove']));
  await host.changeScene('print');
  expect(host.selected.value).toEqual(['groove', 'city', 'reflection']);
  expect(host.definitions.value.city?.label).toBe('夜窗留灯');
  expect(host.definitions.value.reflection?.label).toBe('边缘回光');
  await host.changeScene('rain');
  expect(host.prefs.value.scenes).toEqual(scenes);
  life.stop();
});
it('互斥替换挂载失败时保留正在使用的背景与偏好',async () => {
  const {host,expanded,life} = scope();
  expanded.value = true; await nextTick();
  await host.changeScene('rain');
  const before = stored.get(preferenceKey);
  prepare.mockImplementation(async e => { if (e.id==='sunset-light') throw Error('设备不支持'); return layer(e); });
  await host.enable('sunset-light');
  expect(stored.get(preferenceKey)).toBe(before);
  expect(host.selected.value).toContain('city');
  expect(host.issues.value['sunset-light']).toBe('设备不支持');
  prepare.mockImplementation(async e=>layer(e));
  await host.enable('sunset-light');
  expect(host.selected.value).toEqual(['reflection','rainfall','sunset-light']);
  await host.enable('city');
  expect(host.selected.value).toEqual(['city','reflection','rainfall']);
  life.stop();
});
it('迟到的挂载结果被释放，恢复默认只清除本场景',async () => {
  const {host,expanded,life} = scope();
  expanded.value = true; await nextTick();
  await host.changeScene('rain'); await host.disable('rainfall');
  let finish!: () => void;
  let discarded: ReturnType<typeof layer>;
  prepare.mockImplementation(async e => {
    if (e.id === 'sunset-light') {
      discarded = layer(e);
      await new Promise<void>(resolve=>{finish=resolve;});
      return discarded;
    }
    return layer(e);
  });
  const late = host.enable('sunset-light');
  await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
  await host.changeScene('print'); finish(); await late;
  expect(discarded!.dispose).toHaveBeenCalledTimes(1);
  await host.reset();
  await host.changeScene('rain');
  expect(host.selected.value).toEqual(['city','reflection']);
  life.stop();
});
