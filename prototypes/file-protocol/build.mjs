import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, writeFileSync, readFileSync, statSync, existsSync, readdirSync } from 'node:fs';
const base = { bundle: true, minify: true, format: 'iife', target: 'chrome120', legalComments: 'none', logLevel: 'warning', logOverride: { 'empty-import-meta': 'silent' } };
// Workers cannot be loaded from file://, so each worker is bundled to text and started from a Blob URL.
const workers = { name: 'bundled-worker', setup(b) {
  b.onResolve({ filter: /^bundled-worker:/ }, a => ({ path: a.path.slice(15), namespace: 'bundled-worker' }));
  b.onLoad({ filter: /.*/, namespace: 'bundled-worker' }, async a => {
    const r = await build({ ...base, entryPoints: [a.path], write: false });
    return { contents: r.outputFiles[0].text, loader: 'text' };
  });
} };
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
await build({ ...base, entryPoints: ['src/app.js'], outfile: 'dist/lib.js', plugins: [workers], loader: { '.png': 'dataurl' } });
writeFileSync('dist/app.css', readFileSync('dist/lib.css', 'utf8') + readFileSync('src/app.css', 'utf8'));
copyFileSync('dist/lib.js', 'dist/app.js'); rmSync('dist/lib.js'); rmSync('dist/lib.css');
for (const f of ['index.html', 'module-probe.js', 'file-worker.js']) copyFileSync(`src/${f}`, `dist/${f}`);
const deps = Object.keys(JSON.parse(readFileSync('package.json')).dependencies);
writeFileSync('dist/THIRD_PARTY_LICENSES.txt', deps.map(d => {
  const dir = `node_modules/${d}`, l = readdirSync(dir).find(f => /^licen[cs]e/i.test(f)), v = JSON.parse(readFileSync(`${dir}/package.json`));
  return `${d} ${v.version} (${v.license})\n\n${l ? readFileSync(`${dir}/${l}`, 'utf8') : 'See package'}`;
}).join('\n\n----------------\n\n'));
for (const f of readdirSync('dist')) console.log(f, statSync(`dist/${f}`).size);
