// Local GeoTIFF files: elevation grids and orthophotos. Files are read in windows, never as a whole, and stay on this computer.
import { fromBlob, type GeoTIFFImage } from 'geotiff';
import proj4 from 'proj4';
import type { LL, MapLayer, TerrainLayer } from '../core/types.ts';
import { encodeGrid } from '../core/terrain.ts';
import { newId } from '../core/defaults.ts';
import './coords.ts';

export class RasterError extends Error { code: string; params: Record<string, string | number>; constructor(code: string, params: Record<string, string | number> = {}) { super(code); this.code = code; this.params = params; } }
export type RasterInfo = {
  image: GeoTIFFImage; name: string; width: number; height: number; bands: number; bits: number; float: boolean; noData: number | null;
  /** null: the file does not say, or uses a system that is not supported. */
  crs: string | null; crsNote: string; vertical: { reference: TerrainLayer['reference']; datum: string | null };
  /** Left edge, top edge and pixel size in the units of the file; dy is negative for north-up files. */
  x0: number; y0: number; dx: number; dy: number; resM: number; date: string;
  /** Smallest stored overview that is still useful for a picture. */
  overview: RasterInfo | null;
};
/** Systems offered when a file names none. */
export const CRS_LIST = ['EPSG:4326', 'EPSG:3857', 'EPSG:2039', 'EPSG:32636'] as const;
export function crsKnown(code: string): boolean {
  if ((CRS_LIST as readonly string[]).includes(code)) return true; const m = code.match(/^EPSG:32([67])(\d\d)$/), z = Number(m?.[2]); if (!m || z < 1 || z > 60) return false;
  proj4.defs(code, `+proj=utm +zone=${z}${m[1] === '7' ? ' +south' : ''} +datum=WGS84 +units=m +no_defs`); return true;
}
/** Vertical systems with a fixed meaning. Everything else stays unknown until the user states it. */
const VERTICAL: Record<number, { reference: TerrainLayer['reference']; datum: string }> = { 3855: { reference: 'orthometric', datum: 'EGM2008' }, 5773: { reference: 'orthometric', datum: 'EGM96' }, 5030: { reference: 'ellipsoidal', datum: 'WGS 84' }, 4979: { reference: 'ellipsoidal', datum: 'WGS 84' }, 5703: { reference: 'orthometric', datum: 'NAVD88' } };
export async function openRaster(file: Blob, name: string): Promise<RasterInfo> {
  let image: GeoTIFFImage; const views: GeoTIFFImage[] = []; try { const t = await fromBlob(file), n = await t.getImageCount(); image = await t.getImage(0); for (let k = 1; k < Math.min(n, 20); k++) { const v = await t.getImage(k), type = Number((v.getFileDirectory().hasTag('NewSubfileType') ? v.getFileDirectory().getValue('NewSubfileType') : 0) ?? 0); if (type === 1 && v.getSamplesPerPixel() === image.getSamplesPerPixel()) views.push(v); } } catch { throw new RasterError('tiff-read'); }
  const width = image.getWidth(), height = image.getHeight(), k = (image.getGeoKeys() ?? {}) as Record<string, number>, dir = image.getFileDirectory(); let o: number[], r: number[];
  const tr = dir.hasTag('ModelTransformation') ? dir.getValue('ModelTransformation') as ArrayLike<number> | undefined : undefined; if (tr && (Math.abs(tr[1]!) > 1e-9 * Math.abs(tr[0]!) || Math.abs(tr[4]!) > 1e-9 * Math.abs(tr[5]!))) throw new RasterError('tiff-rotated');
  try { o = image.getOrigin(); r = image.getResolution(); } catch { throw new RasterError('tiff-no-location'); }
  const dx = r[0]!, dy = r[1]!, half = k.GTRasterTypeGeoKey === 2 ? 0.5 : 0, code = Number(k.ProjectedCSTypeGeoKey ?? 0) || Number(k.GeographicTypeGeoKey ?? 0); if (!(dx > 0) || !dy) throw new RasterError('tiff-no-location');
  if (k.ProjLinearUnitsGeoKey && k.ProjLinearUnitsGeoKey !== 9001) throw new RasterError('tiff-units'); if (k.VerticalUnitsGeoKey && k.VerticalUnitsGeoKey !== 9001) throw new RasterError('tiff-units');
  let crs: string | null = code && code !== 32767 ? `EPSG:${code === 4979 ? 4326 : code}` : null; const crsNote = crs ?? ''; if (crs && !crsKnown(crs)) crs = null;
  const bits = image.getBitsPerSample(0), stampRaw = dir.hasTag('DateTime') ? await dir.loadValue('DateTime') : '', x0 = o[0]! - half * dx, y0 = o[1]! - half * dy, stamp = String(stampRaw ?? '').slice(0, 10).replace(/:/g, '-');
  const info: RasterInfo = { image, name, width, height, bands: image.getSamplesPerPixel(), bits, float: image.getSampleFormat(0) === 3, noData: image.getGDALNoData(), crs, crsNote, vertical: VERTICAL[Number(k.VerticalCSTypeGeoKey ?? (code === 4979 ? 4979 : 0))] ?? { reference: 'unknown', datum: null }, x0, y0, dx, dy, resM: 0, date: /^\d{4}-\d\d-\d\d$/.test(stamp) ? stamp : '', overview: null };
  const small = views.filter(v => v.getWidth() >= 3072 || v.getHeight() >= 3072).sort((a, b) => a.getWidth() - b.getWidth())[0]; if (small) { const w = small.getWidth(), h = small.getHeight(); info.overview = { ...info, image: small, width: w, height: h, dx: dx * width / w, dy: dy * height / h }; }
  info.resM = crs ? resolution(info, crs) : Math.abs(dx); return info;
}
const conv = (crs: string) => crs === 'EPSG:4326' ? { fwd: (p: LL): [number, number] => [p.lon, p.lat], inv: (x: number, y: number): LL => ({ lat: y, lon: x }) } : (c => ({ fwd: (p: LL) => c.forward([p.lon, p.lat]) as [number, number], inv: (x: number, y: number): LL => { const [lon, lat] = c.inverse([x, y]); return { lat: lat!, lon: lon! }; } }))(proj4('EPSG:4326', crs));
/** Pixel size on the ground at the middle of the file, metres. */
export function resolution(i: RasterInfo, crs: string): number { const c = conv(crs), x = i.x0 + i.width / 2 * i.dx, y = i.y0 + i.height / 2 * i.dy, a = c.inv(x, y), b = c.inv(x + i.dx, y); return Math.hypot((b.lon - a.lon) * 111320 * Math.cos(a.lat * Math.PI / 180), (b.lat - a.lat) * 110900); }
/** Corners in the order top left, top right, bottom right, bottom left. */
export function corners(i: RasterInfo, crs: string): LL[] { const c = conv(crs), X = i.x0 + i.width * i.dx, Y = i.y0 + i.height * i.dy, r = [c.inv(i.x0, i.y0), c.inv(X, i.y0), c.inv(X, Y), c.inv(i.x0, Y)]; if (r.some(p => !(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180))) throw new RasterError('tiff-crs-range'); return r; }

export type Box = { lat0: number; lon0: number; lat1: number; lon1: number };
export const boxOf = (pts: LL[], marginM = 0): Box => { const la = pts.map(p => p.lat), lo = pts.map(p => p.lon), a = marginM / 110900, b = marginM / (111320 * Math.cos(la[0]! * Math.PI / 180)); return { lat0: Math.min(...la) - a, lon0: Math.min(...lo) - b, lat1: Math.max(...la) + a, lon1: Math.max(...lo) + b }; };
const MAX_READ = 260e6;
/** Pixel window that covers a box, or the whole file. */
function windowOf(i: RasterInfo, crs: string, box: Box | null): [number, number, number, number] {
  if (!box) return [0, 0, i.width, i.height]; const c = conv(crs), xs: number[] = [], ys: number[] = []; for (let k = 0; k <= 8; k++) for (const p of [{ lat: box.lat0, lon: box.lon0 + (box.lon1 - box.lon0) * k / 8 }, { lat: box.lat1, lon: box.lon0 + (box.lon1 - box.lon0) * k / 8 }, { lat: box.lat0 + (box.lat1 - box.lat0) * k / 8, lon: box.lon0 }, { lat: box.lat0 + (box.lat1 - box.lat0) * k / 8, lon: box.lon1 }]) { const q = c.fwd(p); xs.push((q[0] - i.x0) / i.dx); ys.push((q[1] - i.y0) / i.dy); }
  const w: [number, number, number, number] = [Math.max(0, Math.floor(Math.min(...xs)) - 1), Math.max(0, Math.floor(Math.min(...ys)) - 1), Math.min(i.width, Math.ceil(Math.max(...xs)) + 1), Math.min(i.height, Math.ceil(Math.max(...ys)) + 1)];
  if (w[2] - w[0] < 2 || w[3] - w[1] < 2) throw new RasterError('tiff-outside'); return w;
}
/** Calls `use` for horizontal bands of the window. Each band is a multiple of `k` rows, so blocks of k by k pixels stay whole. */
async function bands(i: RasterInfo, w: [number, number, number, number], k: number, samples: number[] | null, rgb: boolean, use: (data: ArrayLike<number>, width: number, rows: number, row0: number, n: number) => void, progress?: (share: number) => void) {
  const W = w[2] - w[0], H = w[3] - w[1]; if (W * H > MAX_READ) throw new RasterError('tiff-large', { mp: Math.round(W * H / 1e6), max: MAX_READ / 1e6 });
  const rows = Math.max(k, Math.floor(Math.min(4e6 / W, 2048) / k) * k);
  for (let y = 0; y < H; y += rows) {
    const h = Math.min(rows, H - y), window: [number, number, number, number] = [w[0], w[1] + y, w[2], w[1] + y + h]; let d: ArrayLike<number>;
    try { d = (rgb ? await i.image.readRGB({ window, interleave: true, enableAlpha: true }) : await i.image.readRasters({ window, interleave: true, samples: samples! })) as unknown as ArrayLike<number>; } catch { throw new RasterError('tiff-decode'); }
    use(d, W, h, y, Math.round(d.length / (W * h))); progress?.((y + h) / H); await new Promise(r => setTimeout(r));
  }
}
export type TerrainOptions = { crs: string; kind: TerrainLayer['kind']; reference: TerrainLayer['reference']; datum: string | null; uncertaintyM: number | null; box: Box | null; progress?: (share: number) => void };
const GRID = 512;
/** Resamples a height file to the project grid. Surface models keep the highest value of every block, ground models the mean. */
export async function importTerrain(i: RasterInfo, o: TerrainOptions): Promise<TerrainLayer> {
  if (!crsKnown(o.crs)) throw new RasterError('tiff-crs', { crs: o.crs }); if (i.bands > 2) throw new RasterError('tiff-not-heights', { bands: i.bands });
  corners(i, o.crs); const w = windowOf(i, o.crs, o.box), W = w[2] - w[0], H = w[3] - w[1], k = Math.max(1, Math.floor(Math.max(W, H) / GRID)), bw = Math.ceil(W / k), bh = Math.ceil(H / k), hi = new Float32Array(bw * bh).fill(-Infinity), lo = new Float32Array(bw * bh).fill(Infinity), sum = new Float64Array(bw * bh), n = new Uint32Array(bw * bh), surface = o.kind !== 'DTM';
  await bands(i, w, k, [0], false, (d, width, rows, row0) => { for (let y = 0; y < rows; y++) for (let x = 0; x < width; x++) { const z = d[y * width + x]!; if (z !== z || i.noData !== null && Math.abs(z - i.noData) <= 1e-6 * Math.abs(i.noData) || z < -1000 || z > 9500) continue; const b = Math.floor((row0 + y) / k) * bw + Math.floor(x / k); if (z > hi[b]!) hi[b] = z; if (z < lo[b]!) lo[b] = z; sum[b]! += z; n[b]!++; } }, o.progress);
  if (!n.some(x => x > 0)) throw new RasterError('tiff-empty');
  // A block with missing pixels is unknown when less than half of it was measured.
  const full = (b: number) => { const x = b % bw, y = Math.floor(b / bw); return Math.min(k, W - x * k) * Math.min(k, H - y * k); }, z = Float32Array.from(hi, (h, b) => n[b]! * 2 >= full(b) && n[b]! ? surface ? h : sum[b]! / n[b]! : NaN); let err = 0; for (let b = 0; b < z.length; b++) if (z[b] === z[b]) err = Math.max(err, surface ? z[b]! - lo[b]! : Math.max(hi[b]! - z[b]!, z[b]! - lo[b]!));
  const c = conv(o.crs), X = (col: number) => i.x0 + (w[0] + (col + 0.5) * k) * i.dx, Y = (row: number) => i.y0 + (w[1] + (row + 0.5) * k) * i.dy, edge: LL[] = []; for (let t = 0; t <= 8; t++) for (const [a, b] of [[t / 8, 0], [t / 8, 1], [0, t / 8], [1, t / 8]] as const) edge.push(c.inv(X(a * (bw - 1)), Y(b * (bh - 1))));
  let e = boxOf(edge); if (o.box) e = { lat0: Math.max(e.lat0, o.box.lat0), lon0: Math.max(e.lon0, o.box.lon0), lat1: Math.min(e.lat1, o.box.lat1), lon1: Math.min(e.lon1, o.box.lon1) }; const step = i.resM * k, mx = 111320 * Math.cos((e.lat0 + e.lat1) / 2 * Math.PI / 180), width = Math.max(2, Math.min(GRID, Math.round((e.lon1 - e.lon0) * mx / step) + 1)), height = Math.max(2, Math.min(GRID, Math.round((e.lat1 - e.lat0) * 110900 / step) + 1)), dLon = (e.lon1 - e.lon0) / (width - 1), dLat = (e.lat1 - e.lat0) / (height - 1);
  const out = new Float32Array(width * height); for (let r = 0; r < height; r++) for (let q = 0; q < width; q++) out[r * width + q] = pick(z, bw, bh, c.fwd({ lat: e.lat0 + r * dLat, lon: e.lon0 + q * dLon }), (x, y) => [((x - i.x0) / i.dx - w[0]) / k - 0.5, ((y - i.y0) / i.dy - w[1]) / k - 0.5], surface);
  return { id: newId('t'), name: i.name, role: surface ? 'surface' : 'ground', kind: o.kind, reference: o.reference, datum: o.datum, uncertaintyM: o.uncertaintyM, source: i.name, date: i.date, crs: o.crs, nativeResM: i.resM, resampleErrorM: Math.round(err * 100) / 100, lat0: e.lat0, lon0: e.lon0, dLat, dLon, width, height, ...encodeGrid(out) };
}
function pick(z: Float32Array, w: number, h: number, q: [number, number], cell: (x: number, y: number) => [number, number], max: boolean): number {
  const [x, y] = cell(q[0], q[1]); if (x < -0.501 || y < -0.501 || x > w - 0.499 || y > h - 0.499) return NaN; const u = Math.max(0, Math.min(w - 1, x)), v = Math.max(0, Math.min(h - 1, y)), i = Math.min(Math.max(0, w - 2), Math.floor(u)), j = Math.min(Math.max(0, h - 2), Math.floor(v)), a = u - i, b = v - j, i1 = Math.min(w - 1, i + 1), j1 = Math.min(h - 1, j + 1), s: [number, number][] = [[z[j * w + i]!, (1 - a) * (1 - b)], [z[j * w + i1]!, a * (1 - b)], [z[j1 * w + i]!, (1 - a) * b], [z[j1 * w + i1]!, a * b]];
  const t = s.filter(x => x[1] > 1e-6); return max ? Math.max(...t.map(x => x[0])) : t.reduce((m, x) => m + x[0] * x[1], 0);
}
/** Reduced picture of an orthophoto. Pixels without data become transparent. */
export async function readImage(i: RasterInfo, crs: string, maxPx = 3072, progress?: (share: number) => void): Promise<{ rgba: Uint8ClampedArray<ArrayBuffer>; width: number; height: number; corners: LL[]; resolutionM: number }> {
  if (!crsKnown(crs)) throw new RasterError('tiff-crs', { crs }); if (i.bits !== 8) throw new RasterError('tiff-bits', { bits: i.bits }); const c = corners(i, crs);
  const src = i.overview && Math.max(i.overview.width, i.overview.height) >= maxPx ? i.overview : i;
  const k = Math.max(1, Math.ceil(Math.max(src.width, src.height) / maxPx)), w = Math.ceil(src.width / k), h = Math.ceil(src.height / k), sum = new Float32Array(w * h * 4), n = new Uint16Array(w * h);
  await bands(src, [0, 0, src.width, src.height], k, null, true, (d, W, rows, row0, s) => { for (let y = 0; y < rows; y++) { const by = Math.floor((row0 + y) / k) * w; for (let x = 0; x < W; x++) { const p = (y * W + x) * s, b = by + Math.floor(x / k), q = b * 4; n[b]!++; if (s > 3 && d[p + 3]! < 128 || i.noData !== null && d[p] === i.noData && d[p + 1] === i.noData && d[p + 2] === i.noData) continue; sum[q]! += d[p]!; sum[q + 1]! += d[p + 1]!; sum[q + 2]! += d[p + 2]!; sum[q + 3]!++; } } }, progress);
  const rgba = new Uint8ClampedArray(w * h * 4); for (let b = 0; b < n.length; b++) { const q = b * 4, m = sum[q + 3]!; if (m * 2 < n[b]! || !m) continue; rgba[q] = sum[q]! / m; rgba[q + 1] = sum[q + 1]! / m; rgba[q + 2] = sum[q + 2]! / m; rgba[q + 3] = 255; }
  // The last block of a row or column may reach past the file, so the corners move with it.
  const g = conv(crs), X = src.x0 + w * k * src.dx, Y = src.y0 + h * k * src.dy; return { rgba, width: w, height: h, corners: [c[0]!, g.inv(X, src.y0), g.inv(X, Y), g.inv(src.x0, Y)], resolutionM: i.resM * k };
}
export const imageLayer = (i: RasterInfo, crs: string, url: string, r: { corners: LL[]; resolutionM: number }): MapLayer => ({ id: newId('l'), name: i.name, kind: 'image', url, attribution: '', opacity: 1, visible: true, maxZoom: 22, resolutionM: r.resolutionM, date: i.date, source: i.name, corners: r.corners, crs });
