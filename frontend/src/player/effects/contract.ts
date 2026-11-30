export type Params = Record<string, string | number | boolean>;
export type Slot = 'background' | 'ambient' | 'cover' | 'lyric-edge';
export interface SettingBase { key: string; label: string }
export type Setting = SettingBase & (
  { type: 'range'; min: number; max: number; step: number; default: number } |
  { type: 'switch'; default: boolean } | { type: 'enum'; options: string[]; default: string }
);
interface Identity { id: string; label: string; version: string; schemaVersion: number; hostApiMajor: number }
export interface Dependency { id: string; version: string; major: number; params: Params }
export interface Scene extends Identity { kind: 'scene'; composition?: 'bound'; effects: Dependency[] }
export interface Effect extends Identity {
  kind: 'effect'; slot: Slot; group?: string; signals?: (keyof Signals)[]; settings: Setting[]; requires: string[];
  renderer: {kind:'builtin'; id:string} | {kind:'module'; entry:string};
  fallback?: {kind:'image'; src:string};
}
export type Manifest = Scene | Effect;
export interface Release extends Identity {
  boundEffects?: string[];
  slot?: Slot;
  kind: 'scene' | 'effect'; description: string; manifest: string; preview?: string;
}
export interface Signals {
  trackKey: string; artwork?: string; primary: string; secondary?: string;
  paletteStatus: 'idle'|'loading'|'ready'|'unavailable'; theme: 'light'|'dark';
  playing: boolean; visible: boolean; reduced: boolean; focused: boolean; lyricsView: boolean;
  position: number; line: number | null; seekRevision: number;
}
export interface RendererState { signals: Readonly<Partial<Signals>>; params: Readonly<Params>; width: number; height: number }
export interface Renderer {
  update(state: RendererState): void;
  frame?(deltaMs: number): void;
  destroy(): void;
}
export interface MountContext {
  surface: HTMLElement; signal: AbortSignal; initial: RendererState; fail(reason: string): void;
}
export type Mount = (context: MountContext) => Renderer | Promise<Renderer>;

export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
export function validId(s: unknown): s is string {
  return typeof s === 'string' && /^[a-z][a-z0-9-]{0,62}$/.test(s) && !Object.hasOwn(Object.prototype, s);
}
export function validVersion(s: unknown): s is string {
  return typeof s === 'string' && /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(s);
}
export function assetName(s: unknown): s is string {
  return typeof s === 'string' && /^\.\/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(s);
}
export function directory(id: string, version: string) { return `/player-effects/${id}/${version}/`; }

export function parameters(settings: Setting[], values: Params = {}): Params {
  return Object.fromEntries(settings.map(s => {
    const v = values[s.key];
    if (s.type === 'range' && typeof v === 'number' && Number.isFinite(v)) {
      const snapped = s.min + Math.round((v - s.min) / s.step) * s.step;
      return [s.key, Math.max(s.min, Math.min(s.max, Number(snapped.toFixed(8))))];
    }
    if (s.type === 'switch' && typeof v === 'boolean' || s.type === 'enum' && typeof v === 'string' && s.options.includes(v)) return [s.key, v];
    return [s.key, s.default];
  }));
}
export function validateManifest(input: unknown): Manifest {
  const m = input as Manifest;
  check(m && validId(m.id) && validVersion(m.version) && typeof m.label === 'string' && m.label.trim() && m.schemaVersion === 1 && m.hostApiMajor === 1, '清单身份或接口版本不受支持');
  if (m.kind === 'scene') {
    check(m.composition === undefined || m.composition === 'bound', '场景组合方式无效');
    check(Array.isArray(m.effects) && m.effects.every(d => d && validId(d.id) && validVersion(d.version) && d.major === Number(d.version.split('.')[0]) && d.params && typeof d.params === 'object' && !Array.isArray(d.params)), '场景配方无效');
    check(new Set(m.effects.map(d => d.id)).size === m.effects.length, '场景重复引用效果');
  } else {
    check(m.kind === 'effect' && ['ambient','background','cover','lyric-edge'].includes(m.slot) && (!m.group || validId(m.group)), '效果位置无效');
    const knownSignals: (keyof Signals)[] = ['trackKey','artwork','primary','secondary','paletteStatus','theme','playing','visible','reduced','focused','lyricsView','position','line','seekRevision'];
    check(!m.signals || Array.isArray(m.signals) && m.signals.every(key => knownSignals.includes(key)), '信号声明无效');
    check(Array.isArray(m.requires) && m.requires.every(validId), '设备能力声明无效');
    check(!m.fallback || m.fallback.kind === 'image' && assetName(m.fallback.src),'静态替代路径无效');
    check(m.renderer?.kind === 'builtin' ? validId(m.renderer.id) : m.renderer?.kind === 'module' && assetName(m.renderer.entry) && m.renderer.entry.endsWith('.mjs') && m.fallback?.kind === 'image' && assetName(m.fallback.src), '渲染器或静态画面无效');
    check(Array.isArray(m.settings) && new Set(m.settings.map(s => s.key)).size === m.settings.length, '参数声明重复');
    for (const s of m.settings) {
      check(validId(s.key) && typeof s.label === 'string' && s.label.trim(), '参数名称无效');
      if (s.type === 'range') check([s.min,s.max,s.step,s.default].every(Number.isFinite) && s.min < s.max && s.step > 0 && s.default >= s.min && s.default <= s.max, '滑杆范围无效');
      else if (s.type === 'switch') check(typeof s.default === 'boolean', '开关默认值无效');
      else check(s.type === 'enum' && Array.isArray(s.options) && s.options.every(o => typeof o === 'string') && s.options.includes(s.default), '枚举无效');
    }
  }
  return m;
}

export function validateCatalog(input: unknown): Release[] {
  const snapshot = input as {complete: boolean; releases: Release[]};
  check(snapshot?.complete === true && Array.isArray(snapshot.releases), '未取得完整发布目录');
  const seen = new Map<string,string>();
  const versions = new Set<string>();
  for (const r of snapshot.releases) {
    check(r && validId(r.id) && validVersion(r.version) && ['effect','scene'].includes(r.kind) && typeof r.label === 'string' && typeof r.description === 'string' && Number.isInteger(r.hostApiMajor) && Number.isInteger(r.schemaVersion), '目录条目损坏');
    const dir = directory(r.id,r.version);
    check(r.boundEffects === undefined || r.kind === 'scene' && Array.isArray(r.boundEffects) &&
      r.boundEffects.every(validId), '场景绑定目录无效');
    check(r.manifest === dir + 'manifest.json' && (!r.preview || r.preview.startsWith(dir) && assetName('./' + r.preview.slice(dir.length))), '发布地址不受支持');
    check(!versions.has(dir) && (!seen.has(r.id) || seen.get(r.id) === r.kind), '目录标识冲突');
    seen.set(r.id,r.kind); versions.add(dir);
  }
  return snapshot.releases;
}
export function choose<T extends Identity>(versions: T[], id: string, dep?: Dependency): T | undefined {
  const allowed = versions.filter(r => r.id === id && r.hostApiMajor === 1 && r.schemaVersion === 1 && (!dep || Number(r.version.split('.')[0]) === dep.major));
  const locked = dep && allowed.find(r => r.version === dep.version);
  return locked || allowed.sort((a,b) => b.version.localeCompare(a.version,'en',{numeric:true}))[0];
}
