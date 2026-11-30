/** Publish immutable official packages and atomically replace their static catalog (Node 24+). */
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assetName, check, directory, validId, validVersion, validateCatalog, validateManifest } from '../frontend/src/player/effects/contract.ts';

const builtins = JSON.parse(await readFile(new URL('../frontend/src/player/effects/builtins.json', import.meta.url), 'utf8'));
const [action, first, second, ...versions] = process.argv.slice(2);
const publish = action === 'publish';
if (!(publish && first && second && versions.length === 0) &&
    !(action === 'allow' && first && validId(second) && versions.every(validVersion) && new Set(versions).size === versions.length)) {
  throw new Error('publish <package-dir> <static-root> | allow <static-root> <id> [version ...]');
}
const root = resolve(publish ? second : first);
const catalogPath = join(root, 'catalog.json');
const staging = join(root, '.catalog-update');

async function currentReleases() {
  try { return validateCatalog(JSON.parse(await readFile(catalogPath, 'utf8'))); }
  catch (error) {
    if (error.code === 'ENOENT' && publish) return [];
    throw error;
  }
}

function releaseInfo(m) {
  check(!builtins.some(b => b.id === m.id), '此标识已由内置作品使用');
  check(typeof m.description === 'string' && m.description.trim(), '作品需要说明');
  check(!m.preview || assetName(m.preview), '预览图路径无效');
  const { id, version, kind, label, description, hostApiMajor, schemaVersion } = m;
  const dir = directory(id, version);
  return { id, version, kind, label, description, hostApiMajor, schemaVersion, manifest: dir + 'manifest.json',
    ...(m.composition === 'bound' && {boundEffects: m.effects.map(effect => effect.id)}),
    ...(m.preview && {preview: dir + m.preview.slice(2)}), ...(m.slot && {slot: m.slot}) };
}

async function install(source, releases) {
  const bytes = await readFile(join(source, 'manifest.json'));
  const m = validateManifest(JSON.parse(bytes));
  const release = releaseInfo(m);
  if (m.kind === 'scene') {
    for (const d of m.effects) {
      check([...builtins, ...releases].some(b => b.kind === 'effect' && b.id === d.id && b.version === d.version &&
        b.hostApiMajor === m.hostApiMajor && b.schemaVersion === 1), '配方引用的效果版本尚未上架：' + d.id);
    }
  }

  const folder = join(root, m.id);
  await mkdir(folder, {recursive: true});
  // Keep work IDs stable across a withdrawal and later republication.
  const previous = (await readdir(folder)).find(validVersion);
  if (previous) {
    const prior = JSON.parse(await readFile(join(folder, previous, 'manifest.json'), 'utf8'));
    check(m.kind === prior.kind, '作品类型冲突');
  }
  const files = new Set();
  if (m.preview) files.add(m.preview.slice(2));
  if (m.kind === 'effect') {
    if (m.renderer.kind === 'module') files.add(m.renderer.entry.slice(2));
    else check(builtins.some(b => b.renderer?.id === m.renderer.id), '内置渲染器不存在');
    if (m.fallback) files.add(m.fallback.src.slice(2));
  }
  const pack = join(staging, 'package');
  await mkdir(pack);
  await writeFile(join(pack, 'manifest.json'), bytes);
  for (const name of files) {
    const content = await readFile(join(source, name));
    check(content.length, '发布文件为空：' + name);
    await writeFile(join(pack, name), content);
  }
  if (m.renderer?.kind === 'module') {
    const module = await import(pathToFileURL(join(pack, m.renderer.entry)).href);
    check(typeof module.mount === 'function', '入口必须导出 mount');
  }
  const target = join(folder, m.version);
  try { await rename(pack, target); }
  catch (error) {
    if (!['EEXIST','ENOTEMPTY','EPERM'].includes(error.code)) throw error;
    files.add('manifest.json');
    check((await readdir(target)).length === files.size, '已发版本不可覆盖');
    for (const file of files) {
      check((await readFile(join(target,file))).equals(await readFile(join(pack,file))), '已发版本不可覆盖');
    }
  }
  return [...releases.filter(r => r.id !== m.id || r.version !== m.version), release];
}

async function allow(releases, id) {
  const selected = [];
  for (const version of versions) {
    const active = releases.find(r => r.id === id && r.version === version);
    if (active) { selected.push(active); continue; }
    const manifest = validateManifest(JSON.parse(await readFile(join(root, id, version, 'manifest.json'), 'utf8')));
    check(manifest.id === id && manifest.version === version, '版本路径与清单不符');
    selected.push(releaseInfo(manifest));
  }
  return [...releases.filter(r => r.id !== id), ...selected];
}

await mkdir(root, {recursive: true});
try { await mkdir(staging); }
catch (error) {
  if (error.code === 'EEXIST') throw new Error('目录已锁定，请在当前发布结束后重试');
  throw error;
}
try {
  const current = await currentReleases();
  const releases = publish ? await install(first, current) : await allow(current, second);
  releases.sort((a,b) => a.id.localeCompare(b.id,'en') || a.version.localeCompare(b.version,'en',{numeric:true}));
  const snapshot = {complete: true, releases};
  validateCatalog(snapshot);
  const next = join(staging, 'catalog.json');
  await writeFile(next, JSON.stringify(snapshot, null, 2) + '\n');
  await rename(next, catalogPath);
  console.log('已更新', catalogPath);
} finally { await rm(staging, {recursive: true, force: true}); }
