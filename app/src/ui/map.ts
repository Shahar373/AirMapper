import type * as ML from 'maplibre-gl';
import type { Area, LL, MapLayer, XY } from '../core/types.ts';
import { circleRing, dist, inRing, localFrame, ringArea } from '../core/geo.ts';
import { footprint } from '../core/camera.ts';
import { CAMERAS } from '../core/defaults.ts';
import { insertWaypoint } from '../core/edit.ts';
import { diagnose, tileAt, type Diagnosis } from '../io/online.ts';
import { CELL_LAYERS, CLEARANCE, FACADE, legClearance, SHADOW, shadows } from './overlays.ts';
import { areaText, lengthText, val } from '../i18n.ts';
import { notify, select, selectWaypoint, setMission, setPrefs, SLOW_MS, state, update, type Basemap, type Prefs } from './store.ts';
import { corridorRing, finishDraft, mapClick } from './draw.ts';

declare const maplibregl: typeof ML;
export const COLORS: Record<string, string> = { region: '#19b5ff', nocapture: '#f2b134', nofly: '#ff4d5e', obstacle: '#c77dff', building: '#d9a066' };
const ROUTE: Record<string, string> = { capture: '#22d3ee', turn: '#94a9c4', transit: '#94a9c4', outbound: '#7bd88f', return: '#7bd88f' };
let map: ML.Map | null = null, cv: HTMLCanvasElement, g: CanvasRenderingContext2D, onStatus: (s: 'ok' | 'failed' | 'tiles') => void = () => {}, styleOk = false, req = 0;
export const getMap = () => map;

const blank = (): ML.StyleSpecification => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': getComputedStyle(document.documentElement).getPropertyValue('--map').trim() || '#0f1b2a' } }] });
const raster = (tiles: string, attribution: string, maxzoom: number): ML.StyleSpecification => ({ version: 8, sources: { r: { type: 'raster', tiles: [tiles], tileSize: 256, attribution, maxzoom } }, layers: [{ id: 'r', type: 'raster', source: 'r' }] });
export const EOX = { url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg', attribution: '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017)' };
const VECTOR: Partial<Record<Basemap, string>> = { streets: 'liberty', light: 'positron', dark: 'dark' };
const escape = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

/** Loads the chosen basemap over an empty style, so editing works before, without and after it. */
export async function setBasemap(p: Prefs) {
  if (!map) return; const id = ++req; styleOk = false; map.setStyle(blank(), { diff: false }); redraw();
  if (p.basemap === 'none') { onStatus('ok'); return; }
  try {
    if (p.basemap === 'satellite') map.setStyle(raster(EOX.url, EOX.attribution, 14), { diff: false });
    else if (p.basemap === 'custom') map.setStyle(raster(p.customUrl, escape(p.customAttr), 19), { diff: false });
    else { const r = await fetch(`https://tiles.openfreemap.org/styles/${VECTOR[p.basemap]}`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(String(r.status)); const style = await r.json(); if (id !== req) return; map.setStyle(style, { diff: false }); }
    styleOk = true; onStatus('ok');
  } catch { if (id === req) { onStatus('failed'); redraw(); } }
}
export function initMap(el: HTMLElement, status: typeof onStatus): boolean {
  onStatus = status; const v = state.prefs.view;
  try { map = new maplibregl.Map({ container: el, style: blank(), center: v?.center ?? [35, 31.6], zoom: v?.zoom ?? 7, maxPitch: 60, attributionControl: false, boxZoom: false, doubleClickZoom: false, canvasContextAttributes: { antialias: true } }); } catch { return false; }
  map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-right'); map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left'); map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
  cv = document.createElement('canvas'); cv.className = 'overlay'; map.getCanvasContainer().appendChild(cv); // Drawn by the CPU on purpose: on computers without a graphics card this measured 3 to 7 times faster per frame.
  g = cv.getContext('2d', { willReadFrequently: true })!;
  map.on('render', draw); map.on('resize', draw); let tileErrors = 0;
  map.on('error', e => { const id = (e as unknown as { sourceId?: string }).sourceId; if (id?.startsWith('user-')) { if (!layerState.has(id.slice(5))) void inspect(id.slice(5)); return; } if (styleOk && ++tileErrors === 4) onStatus('tiles'); }); map.on('styledata', () => { tileErrors = 0; syncLayers(); });
  map.on('moveend', () => { const c = map!.getCenter(), view = { center: [c.lng, c.lat] as [number, number], zoom: map!.getZoom() }; state.prefs.view = view; clearTimeout(viewTimer); viewTimer = window.setTimeout(() => setPrefs({ view }), 600); });
  interactions(map); return true;
}
/** Result of the last test of a user layer; a layer without a problem has no entry. */
export const layerState = new Map<string, Diagnosis>(); const seen = new Map<string, string>();
/** Loads one tile of a layer by itself to find out why the map shows nothing. */
export async function inspect(id: string): Promise<void> { const l = state.project.layers.find(x => x.id === id); if (!l || l.kind === 'image' || !map) return; layerState.set(id, { code: 'ok' }); const c = map.getCenter(), d = await diagnose(tileAt(l.url, { lat: c.lat, lon: c.lng }, Math.min(l.maxZoom, map.getZoom() + 1)), fetch, navigator.onLine); layerState.set(id, d); notify(); }
/** Puts the project's picture and tile layers on the map, in the order of the list: the first is on top. */
export function syncLayers() {
  if (!map || !map.style || !map.getStyle()) return; const want = [...state.project.layers].filter(l => l.visible).reverse(), ids = new Set(want.map(l => 'user-' + l.id));
  try {
    for (const l of map.getStyle().layers) if (l.id.startsWith('user-') && (!ids.has(l.id) || seen.get(l.id) !== sign(want.find(w => 'user-' + w.id === l.id)!))) { map.removeLayer(l.id); map.removeSource(l.id); }
    for (const l of want) { const id = 'user-' + l.id; if (!map.getSource(id)) { map.addSource(id, l.kind === 'image' ? { type: 'image', url: l.url, coordinates: l.corners!.map(c => [c.lon, c.lat]) as [[number, number], [number, number], [number, number], [number, number]] } : { type: 'raster', tiles: [l.url], tileSize: 256, maxzoom: l.maxZoom, attribution: escape(l.attribution) }); map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': l.opacity, 'raster-fade-duration': 0 } }); seen.set(id, sign(l)); } else if (map.getPaintProperty(id, 'raster-opacity') !== l.opacity) map.setPaintProperty(id, 'raster-opacity', l.opacity); }
    const order = map.getStyle().layers.map(l => l.id).filter(i => i.startsWith('user-')); if (order.join() !== want.map(l => 'user-' + l.id).join()) for (const l of want) map.moveLayer('user-' + l.id);
  } catch { /* The style is still loading; styledata calls this again. */ }
}
const sign = (l: MapLayer) => `${l.url.length}${l.url.slice(0, 300)}|${l.maxZoom}|${l.attribution}`;
let viewTimer = 0, frame = 0;
export const redraw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
const px = (p: LL): XY => { const q = map!.project([p.lon, p.lat]); return [q.x, q.y]; };

export function fit(points?: LL[]) {
  const p = state.project, pts = points ?? [...p.areas.flatMap(a => a.ring), ...p.pois.map(x => x.at), ...(p.takeoff ? [p.takeoff.at] : []), ...(p.mission?.waypoints.map(w => w.at) ?? [])]; if (!map || !pts.length) return;
  const b = new maplibregl.LngLatBounds(); for (const q of pts) b.extend([q.lon, q.lat]); const box = map.getContainer().getBoundingClientRect(), mid = box.left + box.width / 2; let left = 40, right = 40;
  if (box.width > 1000) for (const id of ['tools', 'inspector', 'mission']) { const r = document.getElementById(id)?.getBoundingClientRect(); if (!r?.width) continue; if (r.left < mid) left = Math.max(left, r.right - box.left + 30); else right = Math.max(right, box.right - r.left + 30); }
  map.fitBounds(b, { padding: { top: 90, bottom: state.prefs.profile ? 290 : 80, left, right }, maxZoom: 18.5, duration: 0 });
}
export const goTo = (at: LL) => map?.jumpTo({ center: [at.lon, at.lat], zoom: Math.max(map.getZoom(), 16) });

// ---------- drawing ----------
const path = (pts: XY[], close = true) => { pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); if (close) g.closePath(); };
function label(text: string, x: number, y: number, bg = 'rgba(10,18,30,.82)') { g.font = '600 12px "Segoe UI", system-ui, sans-serif'; const w = g.measureText(text).width + 12; g.fillStyle = bg; g.beginPath(); g.roundRect(x - w / 2, y - 10, w, 20, 5); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 0.5); }
function draw() {
  if (!map) return; const W = map.getContainer().clientWidth, H = map.getContainer().clientHeight, r = devicePixelRatio;
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); const p = state.project, a = state.analysis, m = p.mission, sel = state.selection, pr = state.prefs;
  if (!styleOk) grid(W, H);
  if (a && pr.cells.length) cells(a);
  for (const q of p.areas) {
    const on = sel.kind === 'area' && sel.id === q.id, col = COLORS[q.kind]!; g.beginPath(); path(q.ring.map(px)); for (const o of q.holes) path(o.map(px));
    g.fillStyle = col + (q.kind === 'region' ? '1f' : '3d'); g.fill('evenodd'); g.strokeStyle = col; g.lineWidth = on ? 3 : 2; g.setLineDash(q.kind === 'nocapture' ? [8, 5] : []); g.stroke(); g.setLineDash([]);
    if (q.corridor && on) { g.beginPath(); path(q.corridor.line.map(px), false); g.setLineDash([3, 4]); g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); }
  }
  if (a && pr.cells.includes('facade')) walls(a);
  const shots = a?.predicted?.captures ?? []; let shown: Set<number> | null = null;
  if (m && state.wps.size) { shown = new Set(); m.waypoints.forEach((w, i) => { if (state.wps.has(w.id)) shown!.add(i); }); }
  if (a && shots.length && (pr.footprints || shown)) {
    const cam = CAMERAS[p.settings.camera], f = a.frame, list = shown && !pr.footprints ? shots.filter(c => m!.waypoints.some((w, i) => shown!.has(i) && Math.abs(w.at.lat - c.at.lat) < 2e-6 && Math.abs(w.at.lon - c.at.lon) < 2e-6)) : shots, step = Math.ceil(list.length / 1500);
    g.lineWidth = 1; list.forEach((c, i) => { if (i % step) return; const fp = footprint(cam, c.heightM, c.headingDeg, c.pitchDeg); if (!fp) return; const o = f.xy(c.at); g.beginPath(); path(fp.map(q => px(f.ll([q[0] + o[0], q[1] + o[1]])))); g.fillStyle = c.purpose === 'nadir' ? 'rgba(34,211,238,.035)' : 'rgba(255,150,60,.05)'; g.strokeStyle = c.purpose === 'nadir' ? 'rgba(34,211,238,.35)' : 'rgba(255,150,60,.4)'; g.fill(); g.stroke(); });
  }
  // A route that is being replaced is drawn faintly, so that it is not read as the answer to the last change.
  if (m) { g.globalAlpha = state.stopped || state.busy && performance.now() - state.since > SLOW_MS ? 0.4 : 1; route(W, H, pr.numbers, pr.photos); g.globalAlpha = 1; }
  for (const q of p.areas) if (q.kind !== 'region') { const c = q.ring.map(px), x = c.reduce((s, z) => s + z[0], 0) / c.length, y = c.reduce((s, z) => s + z[1], 0) / c.length; label(q.kind === 'building' || q.kind === 'obstacle' ? `\u2068${q.name}\u2069 · ${q.obstacleHeight?.valueM == null ? '?' : val(q.obstacleHeight.valueM, 'm', 0)}` : q.name, x, y); }
  for (const o of p.pois) { const [x, y] = px(o.at), on = sel.kind === 'poi' && sel.id === o.id; g.beginPath(); g.arc(x, y, on ? 11 : 9, 0, 7); g.fillStyle = '#ffb020'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#1b1200'; g.font = '700 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', x, y + 0.5); label(o.name, x, y - 20); }
  if (p.takeoff) { const [x, y] = px(p.takeoff.at); g.beginPath(); g.arc(x, y, 12, 0, 7); g.fillStyle = '#1fa463'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = sel.kind === 'takeoff' ? 3.5 : 2; g.stroke(); g.fillStyle = '#fff'; g.font = '700 13px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', x, y + 0.5); }
  if (sel.kind === 'area' && state.tool === 'select') { const q = p.areas.find(x => x.id === sel.id); if (q) handles(q); }
  if (state.probe !== null && a?.legs) { const l = a.legs.find(x => x.samples.length && state.probe! <= x.samples[x.samples.length - 1]!.d); if (l) { const s = l.samples.find(x => x.d >= state.probe!)!, z = px(a.frame.ll(s.q)); dot(z, 7, '#ffd166'); } }
  drafting(); if (box) { g.setLineDash([5, 4]); g.strokeStyle = '#fff'; g.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]); g.setLineDash([]); }
}
/** Cell layers. With several on at once every cell is divided into stripes, so none hides another. */
function cells(a: typeof state.analysis) {
  const f = a.frame, on = CELL_LAYERS.filter(l => state.prefs.cells.includes(l.id)), c = a.coverage;
  if (c && on.length) { const s = c.cellM / 2, w = c.cellM / on.length, paths = new Map<string, Path2D>(), k = on.map(l => l.classes()); for (const q of c.cells) on.forEach((l, i) => { const col = k[i]![l.of(q)]!.color, d = paths.get(col) ?? paths.set(col, new Path2D()).get(col)!, x0 = q.xy[0] - s + i * w, y0 = q.xy[1] - s; [[x0, y0], [x0 + w, y0], [x0 + w, y0 + 2 * s], [x0, y0 + 2 * s]].forEach((z, n) => { const v = px(f.ll(z as XY)); n ? d.lineTo(v[0], v[1]) : d.moveTo(v[0], v[1]); }); d.closePath(); }); g.globalAlpha = 0.62; for (const [col, d] of paths) { g.fillStyle = col; g.fill(d); } g.globalAlpha = 1; }
  if (state.prefs.cells.includes('shadow')) { g.fillStyle = SHADOW.color; g.globalAlpha = 0.5; for (const q of shadows()) { g.beginPath(); path(q.ring.map(z => px(f.ll(z)))); for (const o of q.holes) path(o.map(z => px(f.ll(z)))); g.fill('evenodd'); } g.globalAlpha = 1; }
}
function walls(a: typeof state.analysis) { const w = a.coverage?.facades; if (!w) return; const k = FACADE.classes(); g.lineCap = 'round'; w.walls.forEach((q, i) => { const u = px(a.frame.ll([q.a[0] + q.normal[0] * 0.6, q.a[1] + q.normal[1] * 0.6])), v = px(a.frame.ll([q.b[0] + q.normal[0] * 0.6, q.b[1] + q.normal[1] * 0.6])); g.beginPath(); g.moveTo(...u); g.lineTo(...v); g.strokeStyle = '#0008'; g.lineWidth = 9; g.stroke(); g.strokeStyle = k[FACADE.of(w.byWall[i]!.good)]!.color; g.lineWidth = 6; g.stroke(); }); g.lineCap = 'butt'; }
function route(W: number, H: number, numbers: boolean, photos: boolean) {
  const p = state.project, m = p.mission!, a = state.analysis, pts = m.waypoints.map(w => px(w.at)), kinds = a?.mission ? a : null; g.lineJoin = 'round';
  const seg = (u: XY, v: XY, col: string, w: number, dash: number[] = []) => { g.beginPath(); g.moveTo(...u); g.lineTo(...v); g.setLineDash(dash); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = w + 2; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.setLineDash([]); };
  if (p.takeoff && pts.length) { const h = px(p.takeoff.at); seg(h, pts[0]!, ROUTE.outbound!, 1.5, [6, 5]); seg(pts[pts.length - 1]!, h, ROUTE.return!, 1.5, [2, 5]); }
  if (p.takeoff && state.prefs.returns && kinds?.returns) { const h = px(p.takeoff.at); for (const x of kinds.returns.paths) if (pts[x.waypoint]) seg(pts[x.waypoint]!, h, x.status === 'conflict' ? '#ff5468' : x.status === 'unknown' ? '#ffc04d' : '#3ecf8e', 1.6, [10, 6]); }
  const clear = state.prefs.cells.includes('clearance') && a?.mission ? legClearance(a) : null, ck = CLEARANCE.classes(), colour = new Map<number, string>(); if (clear) a.legs.forEach((l, i) => { if (l.from >= 0 && l.to >= 0) colour.set(l.from, ck[CLEARANCE.of(clear[i]!)]!.color); });
  for (let i = 0; i < pts.length - 1; i++) {
    const cap = m.waypoints[i]!.trigger.kind !== 'none' || m.waypoints[i]!.role === 'stop' && m.waypoints[i + 1]!.role === 'stop', pitch = m.waypoints[i]!.pitch, obl = pitch.mode === 'fixed' && pitch.deg > -85; const u = pts[i]!, v = pts[i + 1]!;
    seg(u, v, colour.get(i) ?? (cap ? obl ? '#ff9a3c' : ROUTE.capture! : ROUTE.transit!), clear ? 4 : cap ? 2.6 : 1.6); const L = Math.hypot(v[0] - u[0], v[1] - u[1]);
    if (L > 60) { const an = Math.atan2(v[1] - u[1], v[0] - u[0]), x = (u[0] + v[0]) / 2, y = (u[1] + v[1]) / 2; g.save(); g.translate(x, y); g.rotate(an); g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -5); g.lineTo(-5, 5); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore(); }
  }
  const shots = kinds?.predicted?.captures ?? [];
  // One path per colour: thousands of single strokes are slow without a graphics card.
  if (photos && shots.length) { let last: XY = [-99, -99]; const dots = { nadir: new Path2D(), other: new Path2D() }; for (const c of shots) { const q = px(c.at); if (q[0] < -9 || q[1] < -9 || q[0] > W + 9 || q[1] > H + 9 || Math.hypot(q[0] - last[0], q[1] - last[1]) < 3) continue; last = q; const d = c.purpose === 'nadir' ? dots.nadir : dots.other; d.moveTo(q[0] + 2.6, q[1]); d.arc(q[0], q[1], 2.6, 0, 7); } g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; for (const [d, col] of [[dots.nadir, '#e8fbff'], [dots.other, '#ffe0bd']] as const) { g.fillStyle = col; g.fill(d); g.stroke(d); } }
  let last: XY = [-99, -99];
  pts.forEach((q, i) => {
    const w = m.waypoints[i]!, on = state.wps.has(w.id); if (q[0] < -20 || q[1] < -20 || q[0] > W + 20 || q[1] > H + 20) return; const room = Math.hypot(q[0] - last[0], q[1] - last[1]) > 20, big = on || numbers && room && w.role !== 'runin' && w.role !== 'runout' || i === 0 || i === pts.length - 1;
    g.beginPath(); g.arc(q[0], q[1], on ? 11 : big ? 9.5 : 3.5, 0, 7); g.fillStyle = on ? '#fff' : i === 0 ? '#1fa463' : i === pts.length - 1 ? '#d9485f' : '#0f7fd6'; g.fill(); g.strokeStyle = on ? '#0f7fd6' : '#fff'; g.lineWidth = on ? 3 : 1.4; g.stroke();
    if (big) { last = q; g.fillStyle = on ? '#0b5fa5' : '#fff'; g.font = `700 ${i > 98 ? 8 : 10}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), q[0], q[1] + 0.5); }
  });
}
function handles(q: Area) {
  if (q.shape) { const c = px(q.shape.center), e = px(q.ring[Math.floor(q.ring.length / 4)]!); for (const z of [c, e]) dot(z, 6, '#fff'); return; }
  for (const [k, r] of (q.corridor ? [q.corridor.line] : [q.ring, ...q.holes]).entries()) r.forEach((v, i) => { if (q.corridor && !k && i === r.length - 1) { dot(px(v), 6, '#fff'); return; } const n = r[(i + 1) % r.length]!, a = px(v), b = px(n); dot(a, 6, '#fff'); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 40) dot([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 4, '#19b5ff'); });
}
const dot = (z: XY, r: number, fill: string) => { g.beginPath(); g.arc(z[0], z[1], r, 0, 7); g.fillStyle = fill; g.fill(); g.strokeStyle = '#0f7fd6'; g.lineWidth = 2; g.stroke(); };
function drafting() {
  const d = state.draft, tool = state.tool; if (!d.length) return; const all = state.cursor ? [...d, state.cursor] : d, f = localFrame(d[0]!), col = COLORS[state.drawKind] ?? '#19b5ff'; let pts = all;
  if (tool === 'rectangle' && all.length > 1) { const [a, b] = [all[0]!, all[1]!]; pts = [a, { lat: a.lat, lon: b.lon }, b, { lat: b.lat, lon: a.lon }]; } if (tool === 'circle' && all.length > 1) pts = circleRing(f, all[0]!, dist(f.xy(all[0]!), f.xy(all[1]!)));
  const open = tool === 'line' || tool === 'distance', s = pts.map(px); g.beginPath(); path(s, !open && s.length > 2); if (!open) { g.fillStyle = col + '33'; g.fill(); } g.strokeStyle = open || tool === 'area' ? '#ffd166' : col; g.lineWidth = 2.500; g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]); for (const q of d) dot(px(q), 5, '#fff');
  const xy = pts.map(f.xy), e = px(all[all.length - 1]!);
  if (open && xy.length > 1) label(lengthText(xy.slice(1).reduce((k, q, i) => k + dist(xy[i]!, q), 0)), e[0], e[1] - 22); else if (!open && xy.length > 2) label(areaText(Math.abs(ringArea(xy))) + (tool === 'circle' ? '  r ' + lengthText(dist(f.xy(all[0]!), f.xy(all[1]!))) : ''), e[0], e[1] - 22);
}
/** Metric grid in place of a basemap. */
function grid(W: number, H: number) {
  const c = map!.getCenter(), mpp = 156543.034 * Math.cos(c.lat * Math.PI / 180) / 2 ** (map!.getZoom() + 1), raw = mpp * 90, e = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * e).find(k => k >= raw)!; if (map!.getPitch() > 5 || step > 200000) return;
  const f = localFrame({ lat: Math.round(c.lat * 10) / 10, lon: Math.round(c.lng * 10) / 10 }), o = f.xy({ lat: c.lat, lon: c.lng }), n = Math.ceil(Math.hypot(W, H) * mpp / step / 2) + 1; g.strokeStyle = 'rgba(130,170,210,.22)'; g.lineWidth = 1; const R = n * step, x0 = Math.round(o[0] / step) * step, y0 = Math.round(o[1] / step) * step;
  for (let i = -n; i <= n; i++) for (const [a, b] of [[[x0 + i * step, y0 - R], [x0 + i * step, y0 + R]], [[x0 - R, y0 + i * step], [x0 + R, y0 + i * step]]] as [XY, XY][]) { g.beginPath(); g.moveTo(...px(f.ll(a))); g.lineTo(...px(f.ll(b))); g.stroke(); }
}

// ---------- interaction ----------
type Hit = { kind: 'wp'; i: number } | { kind: 'vertex'; ring: number; i: number } | { kind: 'mid'; ring: number; i: number } | { kind: 'centre' } | { kind: 'edge' } | { kind: 'poi'; id: string } | { kind: 'takeoff' } | { kind: 'area'; id: string } | null;
let box: [number, number, number, number] | null = null;
const close = (a: XY, b: XY, r: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= r;
function hit(q: XY): Hit {
  const p = state.project, s = state.selection;
  if (s.kind === 'area') { const a = p.areas.find(x => x.id === s.id); if (a) { if (a.shape) { if (close(px(a.shape.center), q, 9)) return { kind: 'centre' }; if (close(px(a.ring[Math.floor(a.ring.length / 4)]!), q, 9)) return { kind: 'edge' }; } else { const rs = a.corridor ? [a.corridor.line] : [a.ring, ...a.holes]; for (let k = 0; k < rs.length; k++) { const r = rs[k]!; for (let i = 0; i < r.length; i++) if (close(px(r[i]!), q, 9)) return { kind: 'vertex', ring: k, i }; for (let i = 0; i < r.length - (a.corridor ? 1 : 0); i++) { const u = px(r[i]!), v = px(r[(i + 1) % r.length]!); if (close([(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], q, 7) && !close(u, v, 40)) return { kind: 'mid', ring: k, i }; } } } } }
  if (p.takeoff && close(px(p.takeoff.at), q, 13)) return { kind: 'takeoff' };
  const w = p.mission?.waypoints ?? []; let b = -1, bd = 12; for (let i = 0; i < w.length; i++) { const z = px(w[i]!.at), d = Math.hypot(z[0] - q[0], z[1] - q[1]) - (state.wps.has(w[i]!.id) ? 3 : 0); if (d < bd) { bd = d; b = i; } } if (b >= 0) return { kind: 'wp', i: b };
  for (const o of p.pois) if (close(px(o.at), q, 12)) return { kind: 'poi', id: o.id };
  for (const a of [...p.areas].reverse()) if (inRing(q, a.ring.map(px)) && !a.holes.some(o => inRing(q, o.map(px)))) return { kind: 'area', id: a.id };
  return null;
}
const circle = (center: LL, radiusM: number) => ({ shape: { type: 'circle' as const, center, radiusM }, ring: circleRing(localFrame(center), center, radiusM) });
const setArea = (id: string, fn: (a: Area) => Area, tag: string) => update(p => ({ ...p, areas: p.areas.map(a => { if (a.id !== id) return a; const b = fn(a); return b.ring.length < 3 ? a : b; }) }), tag);
function interactions(mp: ML.Map) {
  type Drag = { hit: NonNullable<Hit>; from: LL; start: XY; moved: boolean; tag: string; base: Map<string, LL> }; let drag: Drag | null = null, seq = 0, swallow = false; const at = (e: ML.MapMouseEvent): LL => ({ lat: e.lngLat.lat, lon: e.lngLat.lng });
  mp.on('mousedown', e => {
    swallow = false; if (e.originalEvent.button !== 0 || state.tool !== 'select') return; const q: XY = [e.point.x, e.point.y], h = hit(q);
    if (e.originalEvent.shiftKey && h?.kind !== 'wp') { e.preventDefault(); box = [q[0], q[1], q[0], q[1]]; return; }
    if (!h || h.kind === 'area') return; e.preventDefault();
    if (h.kind === 'wp') { const w = state.project.mission!.waypoints, o = e.originalEvent; if (o.ctrlKey || o.metaKey || o.shiftKey) { selectWaypoint(h.i, o.ctrlKey || o.metaKey, o.shiftKey); swallow = true; return; } if (!state.wps.has(w[h.i]!.id)) selectWaypoint(h.i, false, false); }
    drag = { hit: h, from: at(e), start: q, moved: false, tag: 'drag' + ++seq, base: new Map(state.project.mission?.waypoints.filter(w => state.wps.has(w.id)).map(w => [w.id, w.at])) };
  });
  mp.on('mousemove', e => {
    const q: XY = [e.point.x, e.point.y], p = at(e);
    if (box) { box[2] = q[0]; box[3] = q[1]; redraw(); return; }
    if (state.tool !== 'select') { state.cursor = p; mp.getCanvas().style.cursor = 'crosshair'; if (state.draft.length) redraw(); return; }
    if (!drag) { const h = hit(q); mp.getCanvas().style.cursor = h ? h.kind === 'area' ? 'pointer' : 'move' : ''; return; }
    if (!drag.moved && close(drag.start, q, 3)) return; const d = drag, first = !d.moved; d.moved = true; const s = state.selection, h = d.hit;
    if (h.kind === 'wp') { const f = localFrame(d.from), k = f.xy(p); setMission(m => ({ ...m, origin: m.origin === 'auto' ? 'edited' : m.origin, waypoints: m.waypoints.map(w => { const b = d.base.get(w.id); if (!b) return w; const z = f.xy(b); return { ...w, at: f.ll([z[0] + k[0], z[1] + k[1]]) }; }) }), d.tag); }
    else if (h.kind === 'takeoff') { if (first) select({ kind: 'takeoff' }); update(o => o.takeoff ? { ...o, takeoff: { ...o.takeoff, at: p } } : o, d.tag); }
    else if (h.kind === 'poi') { if (first) select({ kind: 'poi', id: h.id }); update(o => ({ ...o, pois: o.pois.map(x => x.id === h.id ? { ...x, at: p } : x) }), d.tag); }
    else if (s.kind === 'area') {
      if (h.kind === 'centre') setArea(s.id, a => ({ ...a, ...circle(p, a.shape!.radiusM) }), d.tag); else if (h.kind === 'edge') setArea(s.id, a => ({ ...a, ...circle(a.shape!.center, Math.max(1, dist([0, 0], localFrame(a.shape!.center).xy(p)))) }), d.tag);
      else if (h.kind === 'vertex' || h.kind === 'mid') { setArea(s.id, a => { if (a.corridor) { const c = a.corridor, mid = h.kind === 'mid', line = mid ? [...c.line.slice(0, h.i + 1), p, ...c.line.slice(h.i + 1)] : c.line.map((v, i) => i === h.i ? p : v), widths = c.widths && mid ? [...c.widths.slice(0, h.i + 1), (c.widths[h.i]! + c.widths[h.i + 1]!) / 2, ...c.widths.slice(h.i + 1)] : c.widths; return { ...a, corridor: { ...c, line, widths }, ring: corridorRing(line, c.widthM, widths) }; } const rs = [a.ring, ...a.holes].map((r, k) => k !== h.ring ? r : h.kind === 'mid' ? [...r.slice(0, h.i + 1), p, ...r.slice(h.i + 1)] : r.map((v, i) => i === h.i ? p : v)); return { ...a, ring: rs[0]!, holes: rs.slice(1) }; }, d.tag); if (h.kind === 'mid') d.hit = { kind: 'vertex', ring: h.ring, i: h.i + 1 }; }
    }
  });
  const up = (e: ML.MapMouseEvent) => {
    if (box) { const [a, b, c, d] = box, x0 = Math.min(a, c), x1 = Math.max(a, c), y0 = Math.min(b, d), y1 = Math.max(b, d); box = null; swallow = true; const add = e.originalEvent.ctrlKey ? [...state.wps] : []; state.wps = new Set([...add, ...(state.project.mission?.waypoints ?? []).filter(w => { const q = px(w.at); return q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1; }).map(w => w.id)]); select(state.wps.size ? { kind: 'waypoints' } : { kind: 'none' }); return; }
    if (drag?.moved) swallow = true; if (drag && !drag.moved) { const h = drag.hit; if (h.kind === 'poi') select({ kind: 'poi', id: h.id }); if (h.kind === 'takeoff') select({ kind: 'takeoff' }); if (h.kind === 'wp' && state.wps.size > 1) selectWaypoint(h.i, false, false); swallow = true; } drag = null;
  };
  mp.on('mouseup', up);
  mp.on('click', e => { if (swallow) { swallow = false; return; } if (state.tool !== 'select') { mapClick(at(e), state.draft.length > 2 && close(px(state.draft[0]!), [e.point.x, e.point.y], 10)); return; } const h = hit([e.point.x, e.point.y]); if (h?.kind === 'area') select({ kind: 'area', id: h.id }); else if (!h) select({ kind: 'none' }); });
  mp.on('dblclick', e => { if (state.tool !== 'select') { if (state.draft.length > 1) state.draft = state.draft.slice(0, -1); finishDraft(); return; } const m = state.project.mission; if (!m) return; const q: XY = [e.point.x, e.point.y], w = m.waypoints.map(x => px(x.at)); for (let i = 0; i < w.length - 1; i++) { const a = w[i]!, b = w[i + 1]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 24) continue; const k = ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L / L; if (k > 0.1 && k < 0.9 && close(q, [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])], 6)) { setMission(x => insertWaypoint(x, i + 1, at(e))); return; } } });
  mp.on('contextmenu', e => { const h = hit([e.point.x, e.point.y]), s = state.selection; if (state.tool === 'select' && h?.kind === 'vertex' && s.kind === 'area') setArea(s.id, a => { if (a.corridor) { const c = a.corridor; if (c.line.length < 3) return a; const line = c.line.filter((_, i) => i !== h.i), widths = c.widths?.filter((_, i) => i !== h.i) ?? null; return { ...a, corridor: { ...c, line, widths }, ring: corridorRing(line, c.widthM, widths) }; } const rs = [a.ring, ...a.holes].map((r, k) => k === h.ring && r.length > 3 ? r.filter((_, i) => i !== h.i) : r); return { ...a, ring: rs[0]!, holes: rs.slice(1) }; }, ''); });
}
