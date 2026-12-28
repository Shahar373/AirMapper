// Free elevation tiles, and tile addresses for user layers. Nothing is requested before the user asks for it.
import type { LL, MapLayer, TerrainLayer } from '../core/types.ts';
import { encodeGrid } from '../core/terrain.ts';
import { newId } from '../core/defaults.ts';
import { RasterError, type Box } from './raster.ts';

/** Mapterhorn tiles up to zoom 12 come from Copernicus GLO-30, a surface model with EGM2008 heights. Vertical accuracy: under 4 m (90%) in the product handbook. */
export const ELEVATION = { url: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp', size: 512, zoom: 12, name: 'Copernicus GLO-30 (Mapterhorn)', uncertaintyM: 4, credit: '© Mapterhorn. Contains modified Copernicus data: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.' };
const tx = (lon: number, z: number) => (lon + 180) / 360 * 2 ** z, ty = (lat: number, z: number) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
export const terrarium = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;
export type TileReader = (url: string) => Promise<{ data: ArrayLike<number>; size: number }>;
/** Heights for a box. `read` returns RGBA pixels. A missing tile leaves unknown cells; no tile at all is an error. */
export async function onlineTerrain(box: Box, read: TileReader): Promise<TerrainLayer> {
  const z = ELEVATION.zoom, x0 = Math.floor(tx(box.lon0, z)), x1 = Math.floor(tx(box.lon1, z)), y0 = Math.floor(ty(box.lat1, z)), y1 = Math.floor(ty(box.lat0, z)); if ((x1 - x0 + 1) * (y1 - y0 + 1) > 16) throw new RasterError('online-large');
  const tiles = new Map<string, Awaited<ReturnType<TileReader>>>(), jobs: Promise<void>[] = []; let last: unknown = null; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push(read(ELEVATION.url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))).then(t => { tiles.set(`${x},${y}`, t); }, e => { last = e; })); await Promise.all(jobs); if (!tiles.size) throw last instanceof RasterError ? last : new RasterError('online-failed');
  const lat = (box.lat0 + box.lat1) / 2, res = 40075016.686 * Math.cos(lat * Math.PI / 180) / 2 ** z / ELEVATION.size, W = Math.max(2, Math.min(400, Math.ceil((box.lon1 - box.lon0) * 111320 * Math.cos(lat * Math.PI / 180) / res) + 1)), H = Math.max(2, Math.min(400, Math.ceil((box.lat1 - box.lat0) * 110900 / res) + 1)), dLon = (box.lon1 - box.lon0) / (W - 1), dLat = (box.lat1 - box.lat0) / (H - 1);
  const px = (i: number, j: number) => { const n = ELEVATION.size, x = Math.floor(i / n), y = Math.floor(j / n), t = tiles.get(`${x},${y}`); if (!t) return NaN; const s = t.size / n, k = (Math.floor((j - y * n) * s) * t.size + Math.floor((i - x * n) * s)) * 4; return terrarium(t.data[k]!, t.data[k + 1]!, t.data[k + 2]!); };
  const v = new Float32Array(W * H); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const u = tx(box.lon0 + c * dLon, z) * ELEVATION.size - 0.5, w = ty(box.lat0 + r * dLat, z) * ELEVATION.size - 0.5, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j; v[r * W + c] = (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b; }
  return { id: newId('t'), name: ELEVATION.name, role: 'surface', kind: 'DSM', reference: 'orthometric', datum: 'EGM2008', uncertaintyM: ELEVATION.uncertaintyM, source: ELEVATION.credit, date: '2011-2015', crs: 'EPSG:3857', nativeResM: 30, resampleErrorM: 0, lat0: box.lat0, lon0: box.lon0, dLat, dLon, width: W, height: H, ...encodeGrid(v) };
}
/** Tile address in the form that the map uses, or an error code. */
export function tileTemplate(kind: MapLayer['kind'], url: string, layer = ''): { url: string } | { error: string } {
  const u = url.trim(); if (!/^https?:\/\/[^\s/]+/i.test(u)) return { error: 'layer-url' };
  if (kind === 'xyz') { const r = u.replace(/\$\{([xyz])\}/g, '{$1}').replace(/%7B([xyz])%7D/gi, '{$1}'); return ['{z}', '{x}'].every(k => r.includes(k)) && (r.includes('{y}') || r.includes('{-y}')) ? r.includes('{-y}') ? { error: 'layer-tms' } : { url: r } : { error: 'layer-xyz' }; }
  if (kind === 'wmts') { let r = u.replace(/\{TileMatrixSet\}/gi, 'GoogleMapsCompatible').replace(/\{TileMatrix\}/gi, '{z}').replace(/\{TileRow\}/gi, '{y}').replace(/\{TileCol\}/gi, '{x}').replace(/\{Style\}/gi, 'default'); if (!r.includes('{z}')) { if (!layer.trim()) return { error: 'layer-name' }; r = `${r.replace(/[?&]$/, '')}${r.includes('?') ? '&' : '?'}SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${encodeURIComponent(layer.trim())}&STYLE=default&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg`; } return ['{z}', '{x}', '{y}'].every(k => r.includes(k)) ? { url: r } : { error: 'layer-xyz' }; }
  if (/\{bbox-epsg-3857\}/i.test(u)) return { url: u }; const [base, query = ''] = u.split('?') as [string, string?], q = new URLSearchParams(query), get = (k: string) => [...q].find(([n]) => n.toUpperCase() === k)?.[1], layers = layer.trim() || get('LAYERS') || ''; if (!layers) return { error: 'layer-name' };
  const known = new Set(['SERVICE', 'REQUEST', 'VERSION', 'LAYERS', 'STYLES', 'SRS', 'CRS', 'BBOX', 'WIDTH', 'HEIGHT', 'FORMAT', 'TRANSPARENT']), rest = [...q].filter(([k]) => !known.has(k.toUpperCase())).map(([k, v]) => `&${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('');
  return { url: `${base}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${layers.split(',').map(encodeURIComponent).join(',')}&STYLES=${encodeURIComponent(get('STYLES') ?? '')}&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=${get('FORMAT') ?? 'image/png'}&TRANSPARENT=TRUE${rest}` };
}
/** One tile address at a place, to test a service. */
export function tileAt(url: string, at: LL, zoom: number): string {
  const z = Math.max(0, Math.round(zoom)), x = Math.floor(tx(at.lon, z)), y = Math.floor(ty(at.lat, z)), R = 20037508.342789244, s = 2 * R / 2 ** z, b = [-R + x * s, R - (y + 1) * s, -R + (x + 1) * s, R - y * s].join(',');
  return url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)).replace(/\{bbox-epsg-3857\}/i, b);
}
export type Diagnosis = { code: 'ok' | 'offline' | 'blocked' | 'http' | 'not-image' | 'timeout'; status?: number; text?: string };
/** Tells the usual reasons for an empty layer apart. A refused request gives a web page no reason, so "blocked" names both possible causes. */
export async function diagnose(url: string, get: typeof fetch = fetch, online = true): Promise<Diagnosis> {
  try { const r = await get(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) return { code: 'http', status: r.status }; const type = r.headers.get('content-type') ?? ''; if (/^image\//.test(type)) return { code: 'ok' }; const text = (await r.text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160); return { code: 'not-image', text }; }
  catch (e) { return { code: (e as Error).name === 'TimeoutError' ? 'timeout' : online ? 'blocked' : 'offline' }; }
}
