import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const output = process.argv[2];
if (!output) throw new Error('build.mjs <new-output-directory>');
const source = name => new URL(name, import.meta.url);
const image = await readFile(source('sakura-shore.webp'));
const still = (await readFile(source('composition.svg'), 'utf8')).replace('SHORE_WEBP', image.toString('base64'));
const fragment = await readFile(source('lake.frag'), 'utf8');
const runtime = await readFile(source('renderer.mjs'), 'utf8');
const moduleSource = [
  `const shoreImage = 'data:image/webp;base64,${image.toString('base64')}';`,
  `const fragmentSource = ${JSON.stringify(fragment)};`,
  runtime,
].join('\n');
await mkdir(output);
await Promise.all([
  copyFile(source('manifest.json'), join(output, 'manifest.json')),
  copyFile(source('preview.webp'), join(output, 'preview.webp')),
  writeFile(join(output, 'still.svg'), still),
  writeFile(join(output, 'renderer.mjs'), moduleSource),
]);
