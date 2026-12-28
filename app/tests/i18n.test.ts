import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { hasText, setLang, t, val } from '../src/i18n.ts';
const src = (d: string) => readdirSync(new URL(`../src/${d}/`, import.meta.url)).filter(f => f.endsWith('.ts')).map(f => readFileSync(new URL(`../src/${d}/${f}`, import.meta.url), 'utf8')).join('\n');
const all = (s: string, re: RegExp) => [...s.matchAll(re)].map(m => m[1]!);
test('every issue and error code has text in both languages', () => {
  const core = src('core'), li = src('litchi'), io = src('io');
  const issues = [...all(core, /\bcode: '([\w-]+)'/g), ...all(core, /(?<![.\w])add\('([\w-]+)'/g), ...all(li, /\b(?:code: |mark\()'((?:lt|im)-[\w-]+)'/g), ...['nofly', 'obstacle'].flatMap(k => ['leg', 'outbound', 'return'].map(p => `${k}-${p}`)), 'height-reference-mismatch', 'height-datum-mismatch', 'height-datum-missing', ...['interval', 'blur', 'gimbal-blur', 'gimbal-rate', 'settle', 'hold'].map(k => 'timing-' + k)].filter(c => !['timing-', 'height-', 'takeoffLanding', 'gimbal', 'yaw', 'hover', 'transit'].includes(c));
  const errors = [...all(li + io, /Error\('([\w-]+)'/g)]; assert.ok(issues.length > 60 && errors.length > 12); for (const c of issues) assert.ok(hasText('i-' + c), 'i-' + c); for (const c of errors) assert.ok(hasText('e-' + c), 'e-' + c);
  for (const c of all(li.slice(li.indexOf('export function checklist')), /code: '([\w-]+)', value/g)) assert.ok(hasText('ck-' + c), 'ck-' + c);
});
test('every literal key used by the interface exists', () => { for (const k of all(src('ui'), /\bt\('([\w-]+)'/g).filter(x => !x.endsWith('-'))) assert.ok(hasText(k), k); });
test('placeholders match between languages; numbers are isolated from Hebrew text', () => {
  const text = readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8'); for (const m of text.matchAll(/'([\w-]+)': \['((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\]/g)) { const p = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(x => x[1]).sort().join(); assert.equal(p(m[2]!), p(m[3]!), m[1]); }
  setLang('he'); assert.match(t('i-height-above-limit', { height: 60, max: 50 }), /\u206660\u2069.*\u206650\u2069/); assert.equal(val(-60, '°'), '\u2066−60°\u2069'); setLang('en'); assert.match(t('i-height-above-limit', { height: 60, max: 50 }), /60/);
});
test('strings use no Hebrew in English text', () => { const text = readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8'); for (const m of text.matchAll(/'([\w-]+)': \['((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'\]/g)) if (m[1] !== 'language') assert.ok(!/[\u0590-\u05ff]/.test(m[3]!), m[1]); });
