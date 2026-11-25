import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [sourceDir, outputDir] = process.argv.slice(2);
if (!outputDir) throw new Error('build.mjs <artwork-directory> <new-output-directory>');
const source = resolve(sourceDir);
const output = resolve(outputDir);
const artwork = await readFile(join(source, 'artwork.svg'), 'utf8');
const still = artwork.replace(/\s*<animate(?:Transform)?\b[^>]*\/>/g, '');
const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
let preview;
if (manifest.slot === 'ambient') {
  // Thumbnails reuse the painted objects at icon scale, independent of room layout.
  const layout = await readFile(join(source, 'thumbnail.svg'), 'utf8');
  preview = layout.replace('<defs/>', () => still.match(/<defs>[\s\S]*?<\/defs>/)[0]);
} else {
  const previewBox = (await readFile(join(source, 'preview-box.txt'), 'utf8')).trim();
  preview = still.replace('viewBox="0 0 300 300"', `viewBox="${previewBox}"`);
}
const runtime = await readFile(new URL('./renderer.mjs', import.meta.url), 'utf8');

await mkdir(output);
await copyFile(join(source, 'manifest.json'), join(output, 'manifest.json'));
await writeFile(join(output, 'still.svg'), still);
await writeFile(join(output, 'preview.svg'), preview);
await writeFile(join(output, 'renderer.mjs'), `const artwork = ${JSON.stringify(artwork)};\n${runtime}`);
