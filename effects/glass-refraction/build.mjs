import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { validateManifest } from '../../frontend/src/player/effects/contract.ts';

if (!process.argv[2]) throw new Error('build.mjs <new-output-directory>');
const output = resolve(process.argv[2]);
const source = name => new URL(name,import.meta.url);
const manifest = validateManifest(JSON.parse(await readFile(source('manifest.json'),'utf8')));
const code = stripTypeScriptTypes(await readFile(source('renderer.ts'),'utf8'));
await mkdir(output);
await writeFile(join(output,manifest.renderer.entry),code);
for (const file of ['manifest.json','glass-still.svg','preview.svg']) await copyFile(source(file),join(output,file));
console.log(manifest.id,manifest.version,output);
