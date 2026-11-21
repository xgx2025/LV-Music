import { describe,it,expect,vi } from 'vitest';
import { choose, parameters, validateManifest, validateCatalog, directory } from '../src/player/effects/contract';
import { FrameClock } from '../src/player/effects/runtime';
import builtins from '../src/player/effects/builtins.json';
import glass from '../../effects/glass-refraction/manifest.json';
describe('v1 作品契约', () => {
  it('雨夜锁定三个可分别装载的效果', () => {
    const scene = validateManifest(builtins.find(s => s.id === 'rain'));
    expect(scene.kind === 'scene' && scene.effects.map(d => choose(builtins,d.id,d)?.id)).toEqual(['city','reflection','rainfall']);
  });
  it('折射参数可生成控件并修正旧偏好', () => {
    const m = validateManifest(glass);
    expect(m.kind === 'effect' && parameters(m.settings,{intensity:2,gone:true})).toEqual({intensity:1});
    expect(() => validateManifest({...glass,renderer:{kind:'module',entry:'../foreign.mjs'}})).toThrow();
  });
  it('保留锁定的兼容版，撤回后只在相同主版本内选择', () => {
    const versions = ['1.2.0','2.0.0','1.10.0'].map(version => ({...glass,version}));
    const dep = {id:glass.id,version:'1.2.0',major:1,params:{}};
    expect(choose(versions,glass.id,dep)?.version).toBe('1.2.0');
    expect(choose(versions.slice(1),glass.id,dep)?.version).toBe('1.10.0');
    expect(choose([{...glass,hostApiMajor:2}],glass.id)).toBeUndefined();
  });
  it('只接受完整的受控目录', () => {
    const row = {...glass,description:'',preview:directory(glass.id,glass.version)+'preview.svg',manifest:directory(glass.id,glass.version)+'manifest.json'};
    expect(validateCatalog({complete:true,releases:[row]})).toEqual([row]);
    expect(() => validateCatalog({releases:[]})).toThrow();
    expect(() => validateCatalog({complete:true,releases:[row,row]})).toThrow();
  });
});

it('多个效果共用一帧，全部暂停后取消回调并在恢复时跳过后台时长', () => {
  let tick: FrameRequestCallback;
  const schedule = vi.fn((cb:FrameRequestCallback) => { tick = cb; return 42; });
  const cancel = vi.fn();
  vi.stubGlobal('requestAnimationFrame',schedule);
  vi.stubGlobal('cancelAnimationFrame',cancel);
  try {
    const clock = new FrameClock();
    const a = vi.fn(), b = vi.fn();
    clock.toggle(a,true); clock.toggle(b,true);
    expect(schedule).toHaveBeenCalledTimes(1);
    tick!(200); tick!(216);
    expect(a.mock.calls).toEqual([[0],[16]]);
    expect(b.mock.calls).toEqual(a.mock.calls);
    clock.toggle(a,false); clock.toggle(b,false);
    expect(cancel).toHaveBeenCalledWith(42);
    clock.toggle(b,true); tick!(30000);
    expect(b).toHaveBeenLastCalledWith(0);
    expect(a).toHaveBeenCalledTimes(2);
  } finally { vi.unstubAllGlobals(); }
});
