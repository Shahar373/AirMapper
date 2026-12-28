// Builds ../dist: classic scripts only, everything local, opens from file://.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeExamples } from './examples.ts';
const root = fileURLToPath(new URL('..', import.meta.url)), out = fileURLToPath(new URL('../../dist/', import.meta.url)); process.chdir(root);
const base = { bundle: true, minify: true, format: 'iife', target: 'chrome120', charset: 'utf8', legalComments: 'none', logLevel: 'warning', logOverride: { 'empty-import-meta': 'silent' } };
rmSync(out, { recursive: true, force: true }); for (const d of ['', 'js', 'css', 'vendor', 'assets', 'examples']) mkdirSync(out + d, { recursive: true });
// A worker cannot be loaded from file://, so it is stored as text and started from a Blob URL.
const worker = (await build({ ...base, entryPoints: ['node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs'], write: false })).outputFiles[0].text;
await build({ ...base, outfile: out + 'vendor/maplibre-gl.js', stdin: { resolveDir: root, contents: `import * as m from 'maplibre-gl'; import w from 'worker-text'; m.setWorkerUrl(URL.createObjectURL(new Blob([w], { type: 'text/javascript' }))); window.maplibregl = m;` },
  plugins: [{ name: 'worker-text', setup(b) { b.onResolve({ filter: /^worker-text$/ }, () => ({ path: 'w', namespace: 'w' })); b.onLoad({ filter: /.*/, namespace: 'w' }, () => ({ contents: worker, loader: 'text' })); } }] });
const jobs = (await build({ ...base, entryPoints: ['src/ui/worker.ts'], write: false })).outputFiles[0].text, text = (name, code) => ({ name, setup(b) { b.onResolve({ filter: new RegExp(`^${name}$`) }, () => ({ path: name, namespace: name })); b.onLoad({ filter: /.*/, namespace: name }, () => ({ contents: code, loader: 'text' })); } });
await build({ ...base, entryPoints: ['src/ui/main.ts'], outfile: out + 'js/airmapper.js', plugins: [text('worker-code', jobs)] });
for (const f of ['generator.html', 'litchi-fixtures.js']) { mkdirSync(out + 'field-tests', { recursive: true }); copyFileSync(`../fixtures/litchi/${f}`, `${out}field-tests/${f}`); }
copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl.css', out + 'vendor/maplibre-gl.css'); copyFileSync('static/airmapper.css', out + 'css/airmapper.css'); copyFileSync('static/index.html', out + 'index.html'); cpSync('static/assets', out + 'assets', { recursive: true });
for (const f of ['README_HE.html', 'GUIDE_HE.html']) copyFileSync('static/' + f, out + f);
// Engineering documents that belong to the release.
mkdirSync(out + 'docs'); for (const f of ['SMART3D_CAPABILITY_MATRIX.md', 'FEATURE_MATRIX.md', 'KNOWN_LIMITATIONS.md', 'PERFORMANCE.md', 'TEST_RESULTS.md', 'field-tests/FIELD_TEST_PLAN.md', ...readdirSync('../docs/guides').map(f => 'guides/' + f)]) writeFileSync(out + 'docs/' + f.split('/').pop(), readFileSync('../docs/' + f, 'utf8').replaceAll('](../', ']('));
const lock = JSON.parse(readFileSync('package-lock.json')).packages, runtime = Object.entries(lock).filter(([k, v]) => k.startsWith('node_modules/') && !v.dev && !v.optional);
writeFileSync(out + 'vendor/THIRD_PARTY_LICENSES.txt', runtime.map(([dir, v]) => { const l = readdirSync(dir).find(f => /^licen[cs]e/i.test(f)); return `${dir.slice(13)} ${v.version} (${v.license ?? 'see text'})\n\n${l ? readFileSync(`${dir}/${l}`, 'utf8').trim() : 'License text is not included in the package.'}`; }).join('\n\n----------------\n\n') + '\n');
await writeExamples(out + 'examples/');
const list = (d, p = '') => readdirSync(d).flatMap(f => statSync(d + f).isDirectory() ? list(`${d}${f}/`, `${p}${f}/`) : [[p + f, statSync(d + f).size]]); for (const [f, n] of list(out)) console.log(String(n).padStart(9), f);
