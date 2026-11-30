import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const output = process.argv[2];
if (!output) throw new Error('build.mjs <new-output-directory>');
const source = name => new URL(name, import.meta.url);
const image = await readFile(source('window.webp'));
const photo = 'data:image/webp;base64,' + image.toString('base64');
const still = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100%" height="100%">
<defs><linearGradient id="sill" x2="0" y2="1"><stop offset=".938" stop-color="white"/><stop offset="1"/></linearGradient>
<linearGradient id="sky" x2="0" y2="1"><stop offset=".03" stop-color="#292929"/><stop offset=".20" stop-color="white"/></linearGradient>
<mask id="bottom"><rect width="1672" height="941" fill="url(#sill)"/></mask><mask id="top"><rect width="100%" height="100%" fill="url(#sky)"/></mask>
<image id="window" width="1672" height="941" mask="url(#bottom)" xlink:href="${photo}"/></defs>
<style>.portrait{display:none}@media(max-aspect-ratio:4/5){.desktop{display:none}.portrait{display:inline}}</style>
<g mask="url(#top)"><svg class="desktop" width="100%" height="100%" viewBox="0 0 1672 1050" preserveAspectRatio="xMinYMax slice"><use xlink:href="#window"/></svg>
<svg class="portrait" width="100%" height="100%" viewBox="120 0 840 1050" preserveAspectRatio="xMinYMax slice"><use xlink:href="#window"/></svg></g></svg>`;
const shader = await readFile(source('window.frag'), 'utf8');
const runtime = await readFile(source('renderer.mjs'), 'utf8');
await mkdir(output);
await Promise.all([
  copyFile(source('manifest.json'), join(output, 'manifest.json')),
  copyFile(source('preview.webp'), join(output, 'preview.webp')),
  writeFile(join(output, 'still.svg'), still),
  writeFile(join(output, 'renderer.mjs'), `const photoURL = ${JSON.stringify(photo)};\nconst fragment = ${JSON.stringify(shader)};\n${runtime}`),
]);
