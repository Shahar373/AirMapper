import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import * as THREE from 'three';
import { fromBlob } from 'geotiff';
import proj4 from 'proj4';
import maplibreWorker from 'bundled-worker:maplibre-gl/dist/maplibre-gl-worker.mjs';
import geometryWorker from 'bundled-worker:./src/geometry-worker.js';

const $ = id => document.getElementById(id);
const blobUrl = (text, type = 'text/javascript') => URL.createObjectURL(new Blob([text], { type }));
const results = window.__results = [];
function report(name, status, detail) {
  results.push({ name, status, detail: String(detail) });
  const tr = $('out').insertRow();
  for (const v of [name, status, detail]) { const td = tr.insertCell(); td.textContent = v; td.dir = 'auto'; }
  tr.cells[1].className = status;
}
const timeout = (p, ms = 15000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`timeout ${ms} ms`)), ms))]);
async function check(name, fn) {
  try { report(name, 'pass', await timeout(fn())); } catch (e) { report(name, 'fail', e?.message || e?.type || e); }
}
const image = (url, cors) => new Promise((ok, no) => {
  const i = new Image(); if (cors) i.crossOrigin = 'anonymous';
  i.onload = () => ok(i); i.onerror = () => no(new Error('image load error')); i.src = url;
});
const once = (worker, msg) => new Promise((ok, no) => { worker.onmessage = e => ok(e.data); worker.onerror = e => no(new Error(e.message || 'worker error')); if (msg) worker.postMessage(msg); });

const TXT = {
  en: { dir: 'ltr', title: 'AirMapper file:// feasibility prototype', intro: 'Research prototype, not the product. Each row is one browser capability tested from this page.', file: 'Import a GeoTIFF', save: 'Download test CSV', run: 'Run again', lang: 'עברית' },
  he: { dir: 'rtl', title: 'אב טיפוס לבדיקת הפעלה ישירה מקובץ', intro: 'אב טיפוס מחקרי, לא המוצר. כל שורה בודקת יכולת דפדפן אחת. ללא בידוד: 3.6 m/s. עם בידוד: \u20663.6 m/s\u2069.', file: 'ייבוא GeoTIFF', save: 'הורדת CSV לבדיקה', run: 'הרצה חוזרת', lang: 'English' },
};
function setLang(l) {
  const t = TXT[l]; document.documentElement.lang = l; document.documentElement.dir = t.dir;
  $('title').textContent = t.title; $('intro').textContent = t.intro; $('fileLabel').textContent = t.file;
  $('save').textContent = t.save; $('run').textContent = t.run; $('lang').textContent = t.lang; $('lang').onclick = () => setLang(l === 'en' ? 'he' : 'en');
}
$('save').onclick = () => { const a = document.createElement('a'); a.href = blobUrl('\uFEFFname,value\nשלום,1\n', 'text/csv'); a.download = 'airmapper-test.csv'; a.click(); };
$('run').onclick = () => location.reload();
$('file').onchange = () => check('Import local GeoTIFF', async () => {
  const f = $('file').files[0], t = performance.now(), img = await (await fromBlob(f)).getImage();
  const W = img.getWidth(), H = img.getHeight(), w = [Math.max(0, W - 1024), Math.max(0, H - 1024), W, H]; // south-east corner
  const [band] = await img.readRasters({ window: w });
  let lo = Infinity, hi = -Infinity; for (const v of band) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return `${f.name}: ${img.getWidth()} x ${img.getHeight()}, window min ${lo.toFixed(1)} max ${hi.toFixed(1)}, ${Math.round(performance.now() - t)} ms, origin ${img.getOrigin().slice(0, 2)}`;
});

const area = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [.01, 0], [.01, .01], [.005, .004], [0, .01], [0, 0]]] } };
const LINE = [[0, 0], [.01, .008]];
function mapTest(name, style, center, zoom, ready) {
  return check(name, () => new Promise((ok, no) => {
    const t = performance.now(), errors = [];
    const map = new maplibregl.Map({ container: 'ml', style, center, zoom, pitch: 40, attributionControl: { compact: false } });
    window.__map = map;
    map.on('error', e => { errors.push(e.error?.message || 'error'); if (errors.length > 3) no(new Error(errors[0])); });
    map.once('idle', () => ok(`${Math.round(performance.now() - t)} ms to idle; ${ready(map)}; errors ${errors.length}`));
  }));
}

async function main() {
  report('Environment', 'info', `${location.protocol} origin=${self.origin} isSecureContext=${isSecureContext} ${navigator.userAgent}`);
  report('Classic script (IIFE bundle)', 'pass', 'this script is running');
  report('<script type="module" src> from disk', window.__moduleRan ? 'pass' : 'fail', window.__moduleRan ? 'ran' : 'did not run');
  await check('fetch() of a sibling file', async () => (await fetch('app.css')).status);
  await check('Worker from a sibling file', () => once(new Worker('file-worker.js')));
  await check('localStorage', async () => { const v = +(localStorage.getItem('n') || 0); localStorage.setItem('n', v + 1); return `value from previous load: ${v}`; });
  await check('IndexedDB', () => new Promise((ok, no) => {
    const r = indexedDB.open('airmapper-proto', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => no(r.error);
    r.onsuccess = () => { const s = r.result.transaction('kv', 'readwrite').objectStore('kv'), g = s.get('n'); g.onsuccess = () => { s.put((g.result || 0) + 1, 'n'); ok(`value from previous load: ${g.result || 0}`); }; };
  }));
  report('File System Access API', 'showSaveFilePicker' in window ? 'pass' : 'fail', `showSaveFilePicker=${'showSaveFilePicker' in window} (presence only; needs a user gesture)`);
  report('Restricted APIs present', 'info', `serviceWorker=${'serviceWorker' in navigator} caches=${'caches' in window} crypto.subtle=${!!crypto.subtle} randomUUID=${!!crypto.randomUUID} OPFS=${!!navigator.storage?.getDirectory}`);

  await check('Blob worker + clipping: 600-vertex concave area minus 40 zones', async () => {
    const ring = (cx, cy, r, n, k = 0) => { const p = Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n, q = r * (1 + k * Math.sin(9 * a)); return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }); return [[...p, p[0]]]; };
    const holes = Array.from({ length: 40 }, (_, i) => [ring(-350 + 100 * (i % 8), -200 + 100 * Math.floor(i / 8), 20, 24)]);
    return JSON.stringify(await once(new Worker(blobUrl(geometryWorker)), { subject: [ring(0, 0, 600, 600, .15)], holes }));
  });
  await check('Proj4: EPSG:2039 and EPSG:32636', async () => {
    proj4.defs('EPSG:2039', '+proj=tmerc +lat_0=31.7343936111111 +lon_0=35.2045169444444 +k=1.0000067 +x_0=219529.584 +y_0=626907.39 +ellps=GRS80 +towgs84=23.772,17.49,17.859,-0.3132,-1.85274,1.67299,-5.4262 +units=m +no_defs');
    proj4.defs('EPSG:32636', '+proj=utm +zone=36 +datum=WGS84 +units=m +no_defs');
    const p = [35, 32], a = proj4('EPSG:4326', 'EPSG:2039', p), b = proj4('EPSG:4326', 'EPSG:32636', p), back = proj4('EPSG:2039', 'EPSG:4326', a);
    return `35E 32N -> ITM ${a.map(v => v.toFixed(2))}; UTM36N ${b.map(v => v.toFixed(2))}; round trip error ${Math.hypot(back[0] - p[0], back[1] - p[1]).toExponential(1)} deg`;
  });
  await check('Three.js WebGL', async () => {
    const r = new THREE.WebGLRenderer({ canvas: $('three'), antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(56.8, 300 / 220, 1, 1000);
    r.setClearColor(0xe8eef4); c.position.set(60, 60, 90); c.lookAt(0, 0, 0);
    s.add(new THREE.GridHelper(100, 10), new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(30, 20, 20)), new THREE.LineBasicMaterial({ color: 0x0b5cad })));
    const frustums = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 3, 4), new THREE.MeshBasicMaterial({ color: 0xc2410c }), 2000);
    for (let i = 0; i < 2000; i++) frustums.setMatrixAt(i, new THREE.Matrix4().setPosition(i % 50 * 2 - 50, 30, Math.floor(i / 50) * 2 - 40));
    s.add(frustums); const t = performance.now(); r.render(s, c); r.getContext().finish();
    return `2000 instanced markers, first frame ${Math.round(performance.now() - t)} ms, ${r.getContext().getParameter(r.getContext().VERSION)}`;
  });
  maplibregl.setWorkerUrl(blobUrl(maplibreWorker));
  await mapTest('MapLibre offline (inline style, GeoJSON)', { version: 8, sources: { a: { type: 'geojson', data: area } }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef2f6' } }, { id: 'a', type: 'fill', source: 'a', paint: { 'fill-color': '#0b5cad', 'fill-opacity': .5 } }] }, [.005, .005], 14, m => `features rendered ${m.queryRenderedFeatures({ layers: ['a'] }).length}`);
  await check('Leaflet offline', async () => {
    const m = L.map('lf').fitBounds([[0, 0], [.01, .01]]); window.__leaflet = m;
    L.geoJSON(area).addTo(m); L.polyline(LINE.map(p => [p[1], p[0]])).addTo(m);
    return `${document.querySelectorAll('#lf path').length} vector paths`;
  });
  if (new URLSearchParams(location.search).has('offline')) { window.__done = true; return; }

  // Online section. The view is a whole-city view, not a mission location.
  const C = [34.88, 32.09];
  const tile = z => { const n = 2 ** z, r = C[1] * Math.PI / 180; return [z, Math.floor((C[0] + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n)]; };
  await check('Elevation tiles readable via canvas (Terrarium)', async () => {
    const [z, x, y] = tile(12), i = await image(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, true);
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }).getContext('2d'); c.drawImage(i, 0, 0);
    const d = c.getImageData(0, 0, 256, 256).data; let lo = 1e9, hi = -1e9; for (let k = 0; k < d.length; k += 4) { const h = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768; lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return `elevation range ${lo.toFixed(1)}..${hi.toFixed(1)} m`;
  });
  try {
    const [z, x, y] = tile(12), r = await timeout(fetch(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`)), b = await r.blob();
    window.__osm = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
    report('OSM standard tile (tile.openstreetmap.org)', 'info', `HTTP ${r.status}, ${b.size} bytes. HTTP 200 is not success here: look at the picture (results/osm-tile.png)`);
  } catch (e) { report('OSM standard tile (tile.openstreetmap.org)', 'fail', e.message); }
  await check('Municipal buildings query (GeoJSON)', async () => {
    const u = 'https://services9.arcgis.com/tfeLX7LFVABzD11G/arcgis/rest/services/' + encodeURIComponent('נתונים_פיזיים') + '/FeatureServer/2/query?where=BldgHgt%3E20&outFields=BldgHgt&resultRecordCount=50&outSR=4326&f=geojson';
    const j = await (await fetch(u)).json(); return `${j.features.length} buildings, first height ${j.features[0].properties.BldgHgt} m`;
  });
  await check('Overpass API', async () => { const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent('[out:json][timeout:10];node(1);out;') }); return `HTTP ${r.status}`; });
  await check('COG on a host without CORS (Copernicus S3)', async () => (await fetch('https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N32_00_E034_00_DEM/Copernicus_DSM_COG_10_N32_00_E034_00_DEM.tif', { headers: { Range: 'bytes=0-99' } })).status);
  window.__map.remove();
  await mapTest('MapLibre + OpenFreeMap vector tiles', 'https://tiles.openfreemap.org/styles/liberty', C, 13, m => `features rendered ${m.queryRenderedFeatures().length}`);
  window.__done = true;
}
setLang('en'); main();
