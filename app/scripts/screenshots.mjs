// Takes the documentation screenshots from ../dist through file://. Most of them use the synthetic demo projects of the package, which carry their own picture and terrain.
import { createRequire } from 'node:module'; import { mkdirSync, readFileSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = fileURLToPath(new URL('../../dist/', import.meta.url)), out = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url)); mkdirSync(out, { recursive: true });
// Smaller copies for the Hebrew guide inside the ZIP.
const assets = fileURLToPath(new URL('../static/assets/guide/', import.meta.url)), guide = { '18-alternating-pitch': 'smart3d', '13-terrain-profile': 'terrain', '16-3d-building': 'building', '22-coverage-layer': 'layers' }; mkdirSync(assets, { recursive: true });
const proxy = process.env.HTTPS_PROXY, browser = await chromium.launch({ ...(proxy ? { proxy: { server: proxy } } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function shot(name, { lang = 'he', theme = 'dark', file, at }, act) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 }), p = await c.newPage(), k = s => p.locator(`[data-key="${s}"]`); p.setDefaultTimeout(15000);
  await p.goto(pathToFileURL(dist + 'index.html').href); await p.waitForFunction(() => window.AirMapper?.map()?.isStyleLoaded());
  if (lang === 'en') await k('tb-lang').click(); if (theme === 'light') await k('tb-theme').click();
  if (at) await p.evaluate(a => AirMapper.map().jumpTo(a), at);
  if (file) { await p.evaluate(([n, t]) => AirMapper.openText(n, t), [file, readFileSync(`${dist}examples/${file}.airmapper.json`, 'utf8')].map((x, i) => i ? x : x + '.airmapper.json')); await p.waitForFunction(() => !AirMapper.state.busy); }
  await act?.(p, k); await p.evaluate(() => document.querySelectorAll('#toasts > *').forEach(x => x.remove())); await p.evaluate(() => new Promise(r => { const m = AirMapper.map(); m.loaded() ? r() : m.once('idle', r); setTimeout(r, 8000); })); await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}${name}.png` }); if (guide[name]) await p.screenshot({ path: `${assets}${guide[name]}.jpg`, type: 'jpeg', quality: 78, scale: 'css' }); await c.close(); console.log(name);
}
const click = (...keys) => async (p, k) => { for (const x of keys) { await k(x).first().click(); await p.waitForFunction(() => !AirMapper.state.busy); } };
const layer = l => async (p, k) => { await k('tab-layers').click(); await k('l-' + l).check(); };
const only = process.argv[2] && new RegExp(process.argv[2]);
const wide = { center: [34.9, 32.0], zoom: 8.2 };
await Promise.all([
  [['01-main-map', { at: wide }], ['02-hebrew-ui', { file: 'demo-construction-site' }], ['03-english-ui', { lang: 'en', file: 'demo-construction-site' }], ['04-grid', { file: 'example-nadir-grid' }]],
  [['05-double-grid', { file: 'example-double-grid' }], ['06-fixed-oblique', { file: 'example-fixed-oblique' }, async (p, k) => { await k('tab-analysis').click(); }], ['07-battery-comparison', { file: 'demo-construction-site' }, async (p, k) => { await k('compare').click(); await k('apply-eco').waitFor(); }], ['08-waypoint-editor', { file: 'demo-construction-site' }, async (p, k) => { await k('tab-waypoints').click(); await p.locator('.wp').nth(1).click(); await p.locator('.wp').nth(4).click({ modifiers: ['Shift'] }); }]],
  [['09-export-validation', { file: 'demo-construction-site' }, async (p, k) => { await k('tb-export').click(); }], ['10-manual-settings', { lang: 'en', file: 'demo-road' }, async (p, k) => { await k('tb-export').click(); await k('ex-manual').click(); }], ['11-dark-theme', { lang: 'en', file: 'demo-building-walls' }], ['12-light-theme', { theme: 'light', file: 'demo-construction-site' }]],
  [['13-terrain-profile', { file: 'demo-road' }, click('tb-profile')], ['14-terrain-profile-english', { lang: 'en', theme: 'light', file: 'demo-road' }, click('tb-profile')], ['15-3d-terrain', { file: 'demo-construction-site' }, click('tb-view3d')], ['16-3d-building', { file: 'demo-building-walls' }, click('tb-view3d')], ['17-building-facades', { file: 'demo-building-walls' }, layer('facade')]],
  [['18-alternating-pitch', { file: 'example-alternating-pitch' }, click('tab-analysis')], ['19-adaptive-hybrid', { lang: 'en', file: 'demo-construction-site' }, click('tab-analysis')], ['20-corridor', { file: 'demo-road' }], ['21-mixed-regions', { file: 'example-mixed-regions' }], ['22-coverage-layer', { file: 'demo-construction-site' }, layer('count')], ['23-shadow', { file: 'demo-building-walls' }, async (p, k) => { await layer('shadow')(p, k); await p.locator('.legend').last().scrollIntoViewIfNeeded().catch(() => {}); }]],
  [['24-what-limits', { file: 'example-double-grid' }, async (p, k) => { await k('compare').click(); await k('pl-limits').click(); await p.locator('dialog h3').first().waitFor(); }], ['25-split-into-flights', { file: 'example-double-grid' }, async (p, k) => { await k('compare').click(); await k('pl-split').click(); await p.waitForTimeout(6000); }], ['26-capability-matrix', { file: 'example-alternating-pitch' }, click('matrix')], ['27-field-tests', { file: 'example-alternating-pitch' }, click('matrix', 'to-tests')], ['28-sun-and-shadow-english', { lang: 'en', theme: 'light', file: 'demo-building-walls' }, layer('shadow')]],
].map(async g => { for (const a of g.filter(x => !only || only.test(x[0]))) await shot(...a); }));
await browser.close();
