import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [effectDirectory, sceneDirectory] = process.argv.slice(2);
if (!effectDirectory || !sceneDirectory) throw new Error('build.mjs <new-effect-directory> <new-scene-directory>');

const source = name => new URL(name, import.meta.url);
const photograph = await readFile(source('../../frontend/src/assets/night-window.webp'));
const renderer = await readFile(source('renderer.mjs'), 'utf8');
const fragment = await readFile(source('window.frag'), 'utf8');
const effect = resolve(effectDirectory);
const scene = resolve(sceneDirectory);

await mkdir(effect);
await mkdir(scene);
await writeFile(join(effect, 'renderer.mjs'), [
  `const streetImage = 'data:image/webp;base64,${photograph.toString('base64')}';`,
  `const fragmentSource = ${JSON.stringify(fragment)};`,
  renderer,
].join('\n'));
await Promise.all([
  copyFile(source('manifest.json'), join(effect, 'manifest.json')),
  copyFile(source('still.webp'), join(effect, 'still.webp')),
  copyFile(source('preview.webp'), join(effect, 'preview.webp')),
  copyFile(source('../rain-webgl/manifest.json'), join(scene, 'manifest.json')),
  copyFile(source('preview.webp'), join(scene, 'preview.webp')),
]);
