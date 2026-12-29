// Builds ../dist: classic scripts only, everything local, opens from file://.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeExamples } from './examples.ts';
import { page } from './markdown.mjs';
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
// Hebrew field guides: the Markdown files in ../docs are the source, the package gets pages.
const css = readFileSync('static/README_HE.html', 'utf8').match(/<style>([^]*?)<\/style>/)[1]; for (const [from, to] of [['OWNER_VALIDATION_HE', 'FIELD_VALIDATION_HE'], ['LITCHI_IMPORT_CHECKLIST_HE', 'LITCHI_CHECKLIST_HE']]) writeFileSync(`${out}${to}.html`, page(readFileSync(`../docs/field-tests/${from}.md`, 'utf8').replaceAll('LITCHI_IMPORT_CHECKLIST_HE.md', 'LITCHI_CHECKLIST_HE.html').replaceAll('FIELD_TEST_PLAN.md', 'docs/FIELD_TEST_PLAN.md'), css));
// Engineering documents that belong to the release, in one flat folder. A link to a document that is not in the package becomes plain text.
mkdirSync(out + 'docs'); const docs = ['SMART3D_CAPABILITY_MATRIX.md', 'FEATURE_MATRIX.md', 'KNOWN_LIMITATIONS.md', 'PERFORMANCE.md', 'TEST_RESULTS.md', 'field-tests/FIELD_TEST_PLAN.md', 'field-tests/OWNER_VALIDATION_HE.md', 'field-tests/LITCHI_IMPORT_CHECKLIST_HE.md', 'releases/V1_RC1.md', 'research/SMART3D_FINAL_STUDY.md', 'research/ENERGY_MODEL.md', 'research/LITCHI_CAPABILITIES.md', 'research/LITCHI_CSV_SPEC.md', 'research/SOURCES.md', ...['guides', 'reviews'].flatMap(d => readdirSync('../docs/' + d).map(f => `${d}/${f}`))], base_ = f => f.split('/').pop(), known = new Set(docs.map(base_));
for (const f of docs) writeFileSync(out + 'docs/' + base_(f), readFileSync('../docs/' + f, 'utf8').replace(/\[([^\]]+)\]\((?!https?:|#)([^)#]+)(#[^)]*)?\)/g, (m, text, to, hash = '') => known.has(base_(to)) ? `[${text}](${base_(to)}${hash})` : text));
mkdirSync(out + 'screenshots'); for (const f of ['01-main-map', '09-export-validation', '13-terrain-profile', '16-3d-building', '19-adaptive-hybrid', '22-coverage-layer']) copyFileSync(`../docs/screenshots/${f}.png`, `${out}screenshots/${f}.png`);
const lock = JSON.parse(readFileSync('package-lock.json')).packages, runtime = Object.entries(lock).filter(([k, v]) => k.startsWith('node_modules/') && !v.dev && !v.optional);
writeFileSync(out + 'vendor/THIRD_PARTY_LICENSES.txt', runtime.map(([dir, v]) => { const l = readdirSync(dir).find(f => /^licen[cs]e/i.test(f)); return `${dir.slice(13)} ${v.version} (${v.license ?? 'see text'})\n\n${l ? readFileSync(`${dir}/${l}`, 'utf8').trim() : 'License text is not included in the package.'}`; }).join('\n\n----------------\n\n') + '\n');
await writeExamples(out + 'examples/');
const list = (d, p = '') => readdirSync(d).flatMap(f => statSync(d + f).isDirectory() ? list(`${d}${f}/`, `${p}${f}/`) : [[p + f, statSync(d + f).size]]); for (const [f, n] of list(out)) console.log(String(n).padStart(9), f);
