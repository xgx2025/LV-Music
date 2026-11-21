import { validId, type Params } from './contract';
export interface Overrides { added: string[]; removed: string[]; params: Record<string, Params> }
export interface Preferences { version: 1; enabled: boolean; scene: string; scenes: Record<string, Overrides> }
export const preferenceKey = 'lvdong.player.atmosphere.v1';
export const emptyOverrides = (): Overrides => ({added:[], removed:[], params:{}});
export function save(key: string, value: unknown) { try { localStorage.setItem(key,JSON.stringify(value)); } catch { /* In-memory preferences remain active. */ } }
export function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function ids(input: unknown) { return Array.isArray(input) ? [...new Set(input.filter(validId))] : []; }
export function restorePreferences(): Preferences {
  const p = read(preferenceKey) as Preferences | null;
  if (p?.version === 1 && validId(p.scene) && typeof p.enabled === 'boolean') {
    const scenes: Record<string, Overrides> = {};
    for (const [id,o] of Object.entries(p.scenes || {})) {
      if (!validId(id) || !o) continue;
      scenes[id] = {added:ids(o.added), removed:ids(o.removed), params:Object.fromEntries(Object.entries(o.params || {}).filter(([key,v]) => validId(key) && v && typeof v === 'object'))};
    }
    return {version:1,enabled:p.enabled,scene:p.scene,scenes};
  }
  let scene = 'original';
  try { const old = localStorage.getItem('lvdong.player.listeningMood'); if (old && ['sunset','rain','print'].includes(old)) scene = old; } catch {}
  const prefs: Preferences = {version:1,enabled:true,scene,scenes:{}};
  save(preferenceKey,prefs);
  return prefs;
}
