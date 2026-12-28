// Opens dist/index.html through file:// in real Chromium, twice, and once with the network disabled.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url)), page0 = pathToFileURL(join(here, 'dist/index.html')).href;
const out = join(here, 'results'); mkdirSync(out, { recursive: true });
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'am-')), { viewport: { width: 1280, height: 900 }, acceptDownloads: true,
  ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
const page = await ctx.newPage(), consoleErrors = [];
page.on('console', m => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 240)));
const run = async (query = '') => { await page.goto(page0 + query); await page.waitForFunction('window.__done', null, { timeout: 90000 }); return page.evaluate('window.__results'); };
const first = await run('?offline'), second = await run();
await page.screenshot({ path: join(out, 'en.png'), fullPage: true });
const osm = await page.evaluate('window.__osm'); if (osm) writeFileSync(join(out, 'osm-tile.png'), Buffer.from(osm.split(',')[1], 'base64'));
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
const saved = readFileSync(await dl.path(), 'utf8');
let tiff = null;
if (process.argv[2]) { await page.setInputFiles('#file', process.argv[2]); await page.waitForFunction("window.__results.some(r=>r.name==='Import local GeoTIFF')"); tiff = (await page.evaluate('window.__results')).at(-1); }
await page.click('#lang'); await page.screenshot({ path: join(out, 'he.png') });
const rtl = await page.evaluate("getComputedStyle(document.body).direction");
await ctx.setOffline(true); const offline = await run('?offline');
const report = { browser: ctx.browser()?.version() ?? await page.evaluate('navigator.userAgent'), date: new Date().toISOString().slice(0, 10), firstLoad: first, secondLoad: second, offlineLoad: offline,
  extra: { download: `${dl.suggestedFilename()} ${JSON.stringify(saved)}`, geotiff: tiff, hebrewDirection: rtl }, consoleErrors: [...new Set(consoleErrors)] };
writeFileSync(join(out, 'chromium-linux.json'), JSON.stringify(report, null, 1));
for (const r of [...second, tiff].filter(Boolean)) console.log(r.status.padEnd(5), r.name, '|', r.detail);
console.log('OFFLINE', offline.map(r => `${r.status}:${r.name}`).join('; ')); console.log(report.extra, report.consoleErrors);
await ctx.close();
