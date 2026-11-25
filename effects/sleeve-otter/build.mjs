import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { join, resolve } from 'node:path';

if (!process.argv[2]) throw new Error('build.mjs <new-output-directory>');
const output = resolve(process.argv[2]);
const source = name => new URL(name, import.meta.url);
const image = await readFile(source('preview.webp'));
const code = stripTypeScriptTypes(await readFile(source('renderer.ts'), 'utf8'));
await mkdir(output);
await writeFile(join(output, 'renderer.mjs'), `const pendantSource = 'data:image/webp;base64,${image.toString('base64')}';\n${code}`);
for (const file of ['manifest.json', 'preview.webp', 'still.webp']) {
  await copyFile(source(file), join(output, file));
}
