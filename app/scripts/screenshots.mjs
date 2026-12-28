// Takes the documentation screenshots from ../dist through file://. Uses the packaged examples (open sea) and the online basemap.
import { createRequire } from 'node:module'; import { mkdirSync, readFileSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = fileURLToPath(new URL('../../dist/', import.meta.url)), out = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url)); mkdirSync(out, { recursive: true });
const proxy = process.env.HTTPS_PROXY, browser = await chromium.launch({ ...(proxy ? { proxy: { server: proxy } } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function shot(name, { lang = 'he', theme = 'dark', file, at }, act) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 }), p = await c.newPage(), k = s => p.locator(`[data-key="${s}"]`); p.setDefaultTimeout(15000);
  await p.goto(pathToFileURL(dist + 'index.html').href); await p.waitForFunction(() => window.AirMapper?.map()?.isStyleLoaded());
  if (lang === 'en') await k('tb-lang').click(); if (theme === 'light') await k('tb-theme').click();
  if (at) await p.evaluate(a => AirMapper.map().jumpTo(a), at);
  if (file) { await p.evaluate(([n, t]) => AirMapper.openText(n, t), [file, readFileSync(`${dist}examples/${file}.airmapper.json`, 'utf8')].map((x, i) => i ? x : x + '.airmapper.json')); await p.waitForFunction(() => !AirMapper.state.busy); }
  await act?.(p, k); await p.evaluate(() => new Promise(r => { const m = AirMapper.map(); m.loaded() ? r() : m.once('idle', r); setTimeout(r, 8000); })); await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}${name}.png` }); await c.close(); console.log(name);
}
const wide = { center: [34.9, 32.0], zoom: 8.2 };
await Promise.all([
  [['01-main-map', { at: wide }], ['02-hebrew-ui', { file: 'example-constraints' }], ['03-english-ui', { lang: 'en', file: 'example-constraints' }], ['04-grid', { file: 'example-nadir-grid' }]],
  [['05-double-grid', { file: 'example-double-grid' }], ['06-fixed-oblique', { file: 'example-fixed-oblique' }, async (p, k) => { await k('tab-analysis').click(); }], ['07-battery-comparison', { file: 'example-sparse-oblique' }, async (p, k) => { await k('compare').click(); await k('apply-eco').waitFor(); }], ['08-waypoint-editor', { file: 'example-nadir-grid' }, async (p, k) => { await k('tab-waypoints').click(); await p.locator('.wp').nth(1).click(); await p.locator('.wp').nth(4).click({ modifiers: ['Shift'] }); }]],
  [['09-export-validation', { file: 'example-sparse-oblique' }, async (p, k) => { await k('tb-export').click(); }], ['10-manual-settings', { lang: 'en', file: 'example-sparse-oblique' }, async (p, k) => { await k('tb-export').click(); await k('ex-manual').click(); }], ['11-dark-theme', { lang: 'en', file: 'example-sparse-oblique' }], ['12-light-theme', { theme: 'light', file: 'example-sparse-oblique' }]],
].map(async g => { for (const a of g) await shot(...a); }));
await browser.close();
