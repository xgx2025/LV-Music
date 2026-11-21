import builtinData from './builtins.json';
import { jsonRequest } from '../../api/http';
import { check, choose, directory, validateCatalog, validateManifest, type Dependency, type Manifest, type Release } from './contract';
import { read, save } from './preferences';

export const builtins = builtinData.map(validateManifest);
const cacheKey = 'lvdong.player.effects.catalog.v1';
function catalog(input: unknown) {
  const releases = validateCatalog(input);
  check(releases.every(r => !builtins.some(b => b.id === r.id)), '在线目录与内置作品冲突');
  return releases;
}
export function cachedCatalog(): Release[] {
  try { return catalog(read(cacheKey)); } catch { return []; }
}
export async function refreshCatalog(signal: AbortSignal) {
  const snapshot = await jsonRequest<unknown>('/player-effects/catalog.json', {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
  });
  const releases = catalog(snapshot);
  signal.throwIfAborted();
  save(cacheKey,snapshot);
  return releases;
}
// URLs are immutable, and only a successfully parsed/used resource enters the cache.
export async function resource<T>(url: string, signal: AbortSignal, decode: (response: Response)=>Promise<T>): Promise<T> {
  const cache = await globalThis.caches?.open('lvdong-effects-v1').catch(() => undefined);
  const hit = await cache?.match(url).catch(() => undefined);
  signal.throwIfAborted();
  if (hit) return decode(hit);
  const response = await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),redirect:'error',credentials:'omit'});
  check(response.ok,'效果资源暂不可用');
  const copy = response.clone();
  const result = await decode(response);
  signal.throwIfAborted();
  await cache?.put(url,copy).catch(() => undefined);
  return result;
}
export async function manifest(id: string, releases: Release[], signal: AbortSignal, dep?: Dependency): Promise<Manifest> {
  const builtin = choose(builtins,id,dep);
  if (builtin) return builtin;
  const r = choose(releases,id,dep);
  check(r,'当前没有兼容的发布版本');
  return resource(r.manifest,signal,async response => {
    const m = validateManifest(await response.json());
    check(m.id === id && m.kind === r.kind && m.version === r.version, '清单与目录不一致');
    return m;
  });
}
export function assetUrl(m: Manifest, file: string) { return directory(m.id,m.version) + file.slice(2); }
