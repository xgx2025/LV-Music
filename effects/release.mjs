/** Node 24+. Database credentials come from mysql's normal client configuration. */
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateManifest, validId, validVersion, check, assetName, directory } from '../frontend/src/player/effects/contract.ts';

const [action,source,...args] = process.argv.slice(2);
const builtin = JSON.parse(await readFile(new URL('../frontend/src/player/effects/builtins.json',import.meta.url),'utf8'));
const sqlText = s => 'CONVERT(0x' + Buffer.from(s,'utf8').toString('hex') + ' USING utf8mb4)';
function sql(query) {
  check(process.env.EFFECTS_DATABASE,'请指定 EFFECTS_DATABASE');
  return execFileSync('mysql',[...(process.env.EFFECTS_LOGIN_PATH ? ['--login-path='+process.env.EFFECTS_LOGIN_PATH] : []),
    ...(process.env.EFFECTS_DB_HOST ? ['--protocol=TCP','--host='+process.env.EFFECTS_DB_HOST] : []),
    ...(process.env.EFFECTS_DB_PORT ? ['--port='+process.env.EFFECTS_DB_PORT] : []),
    ...(process.env.EFFECTS_DB_USER ? ['--user='+process.env.EFFECTS_DB_USER] : []),
    '--batch','--skip-column-names','--default-character-set=utf8mb4','--database='+process.env.EFFECTS_DATABASE],
    {input:query,encoding:'utf8'}).trim();
}
async function install() {
  const m = validateManifest(JSON.parse(await readFile(join(source,'manifest.json'),'utf8')));
  check(!builtin.some(b => b.id === m.id),'此标识已由内置作品使用');
  const {description,preview} = m;
  check(typeof description === 'string' && description.length > 0 && description.length <= 512 && m.label.length <= 128,'作品需要有效的名称和说明');
  check(!preview || assetName(preview),'预览图路径无效');
  const files = new Set(['manifest.json']);
  if (preview) files.add(preview.slice(2));
  if (m.kind === 'effect') {
    if (m.renderer.kind === 'module') files.add(m.renderer.entry.slice(2));
    else check(builtin.some(b => b.renderer?.id === m.renderer.id),'内置渲染器不存在');
    if (m.fallback) files.add(m.fallback.src.slice(2));
  }
  const conditions = [`NOT EXISTS (SELECT 1 FROM player_effect_release WHERE work_id=${sqlText(m.id)} AND kind<>${sqlText(m.kind)})`];
  if (m.kind === 'scene') for (const d of m.effects) {
    if (!builtin.some(b => b.kind === 'effect' && b.id === d.id && b.version === d.version))
      conditions.push(`EXISTS (SELECT 1 FROM player_effect_release WHERE kind='effect' AND published AND host_api_major=1 AND schema_version=1 AND work_id=${sqlText(d.id)} AND work_version=${sqlText(d.version)})`);
  }
  const folder = resolve(args[0],m.id);
  const target = join(folder,m.version);
  await mkdir(folder,{recursive:true});
  const stage = await mkdtemp(join(folder,'.upload-'));
  try {
    for (const file of files) {
      const bytes = await readFile(join(source,file));
      check(bytes.length,'发布文件为空 ' + file);
      await writeFile(join(stage,file),bytes);
    }
    if (m.kind === 'effect' && m.renderer.kind === 'module') {
      const module = await import(pathToFileURL(join(stage,m.renderer.entry)).href);
      check(typeof module.mount === 'function','入口必须导出 mount');
    }
    try { await rename(stage,target); }
    catch (error) {
      // An identical retry can finish a previous interrupted SQL publication.
      const existing = await readdir(target);
      check(existing.length === files.size,'版本已存在且内容不同');
      for (const file of files) check((await readFile(join(target,file))).equals(await readFile(join(stage,file))),'已发布版本不可覆盖');
    }
    const dir = directory(m.id,m.version);
    const values = [m.id,m.version,m.kind,m.label,description].map(sqlText);
    values.push(String(m.schemaVersion),String(m.hostApiMajor),sqlText(dir+'manifest.json'),
      preview ? sqlText(dir+preview.slice(2)) : 'NULL',m.slot ? sqlText(m.slot) : 'NULL','TRUE');
    const where = conditions.join(' AND ');
    const result = sql(`START TRANSACTION;
      INSERT INTO player_effect_release(work_id,work_version,kind,label,description,schema_version,host_api_major,manifest_path,preview_path,mount_slot,published)
      SELECT ${values.join(',')} FROM DUAL WHERE ${where}
      ON DUPLICATE KEY UPDATE published=TRUE;
      SELECT IF((${where}) AND EXISTS(SELECT 1 FROM player_effect_release WHERE work_id=${sqlText(m.id)} AND work_version=${sqlText(m.version)} AND published),1,0);
      COMMIT;`);
    check(result === '1','依赖版本不可用或作品类型冲突，目录未更新');
    console.log(m.id,m.version,'published');
  } finally { await rm(stage,{recursive:true,force:true}); }
}
if (action === 'publish' && source && args.length === 1) await install();
else if (action === 'allow' && validId(source) && args.every(validVersion) && new Set(args).size === args.length) {
  const id = sqlText(source);
  const allowed = args.length ? 'work_version IN ('+args.map(sqlText).join(',')+')' : 'FALSE';
  const count = sql(`START TRANSACTION;
    SELECT work_version FROM player_effect_release WHERE work_id=${id} FOR UPDATE;
    SET @found=(SELECT COUNT(*) FROM player_effect_release WHERE work_id=${id} AND ${allowed});
    UPDATE player_effect_release SET published=(${allowed}) WHERE work_id=${id} AND @found=${args.length};
    SELECT @found;
    COMMIT;`).split(/\r?\n/).at(-1);
  check(Number(count) === args.length,'未知版本，目录未更新');
  console.log(source,'allowed',...args);
} else throw new Error('publish <package-dir> <static-root> | allow <id> [version ...]');
