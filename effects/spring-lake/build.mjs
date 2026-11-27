import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { lakeView } from './water.mjs';

const output = process.argv[2];
if (!output) throw new Error('build.mjs <new-output-directory>');
const source = name => new URL(name, import.meta.url);
const image = await readFile(source('painting.webp'));
const canopy = await readFile(source('canopy.webp'));
const limb = await readFile(source('limb.webp'));
const spray = await readFile(source('blossom-spray.webp'));
const composition = (await readFile(source('composition.svg'), 'utf8'))
  .replace('PAINTING_WEBP', image.toString('base64'))
  .replace('CANOPY_WEBP', canopy.toString('base64'))
  .replace('LIMB_WEBP', limb.toString('base64'))
  .replace('SPRAY_WEBP', spray.toString('base64'))
  .replace('<!-- LAKE_VIEWS -->', [
    lakeView({ name: 'wide', width: 1280, branchX: -112, scale: .74, landscapeX: -8 }),
    lakeView({ name: 'portrait', width: 400, branchX: -65, scale: .51, landscapeX: -78 }),
  ].join('\n'));
const still = composition.replace(/\s*<animate(?:Transform)?\b[^>]*\/>/g, '');
const runtime = await readFile(source('../sleeve-art/renderer.mjs'), 'utf8');
await mkdir(output);
await Promise.all([
  copyFile(source('manifest.json'), join(output, 'manifest.json')),
  copyFile(source('preview.webp'), join(output, 'preview.webp')),
  writeFile(join(output, 'still.svg'), still),
  writeFile(join(output, 'renderer.mjs'), `const artwork = ${JSON.stringify(composition)};\n${runtime}`),
]);
