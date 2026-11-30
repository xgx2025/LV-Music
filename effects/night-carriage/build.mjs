import { createRequire } from 'node:module';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const { build } = require('vite');
const [effectDir, sceneDir] = process.argv.slice(2);
if (!effectDir || !sceneDir) throw new Error('build.mjs <new-effect-directory> <new-scene-directory>');
const source = name => fileURLToPath(new URL(name, import.meta.url));
const license = await readFile(resolve(require.resolve('three'), '../../LICENSE'), 'utf8');
await mkdir(effectDir);
await mkdir(sceneDir);
await build({
  configFile: false,
  root: source('.'),
  publicDir: false,
  resolve: { alias: { three: require.resolve('three').replace(/three\.cjs$/, 'three.module.js') } },
  build: {
    outDir: resolve(effectDir), emptyOutDir: false,
    lib: { entry: source('renderer.mjs'), formats: ['es'], fileName: () => 'renderer.mjs' },
    minify: 'oxc', reportCompressedSize: false,
    rolldownOptions: { output: { banner: '/*!\n' + license + '\n*/' } },
  },
});
for (const name of ['manifest.json', 'still.webp', 'preview.webp']) {
  await copyFile(source(name), join(effectDir, name));
}
await copyFile(source('../window-seat/manifest.json'), join(sceneDir, 'manifest.json'));
await copyFile(source('preview.webp'), join(sceneDir, 'preview.webp'));
