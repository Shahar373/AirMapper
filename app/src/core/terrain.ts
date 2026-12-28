// Elevation grids. A grid is only ever compared with itself, or with a height that states the same reference and datum.
import type { LL, Project, TerrainLayer } from './types.ts';

export type Grid = { w: number; h: number; v: Float32Array };
const cache = new WeakMap<TerrainLayer, Grid>();
export const NODATA = -32768;
export function decodeGrid(l: TerrainLayer): Grid {
  const old = cache.get(l); if (old) return old;
  const s = atob(l.data), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const q = new DataView(b.buffer), n = l.width * l.height, v = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = q.getInt16(2 * i, true); v[i] = x === NODATA ? NaN : x * l.scaleM + l.offsetM; }
  const g = { w: l.width, h: l.height, v }; cache.set(l, g); return g;
}
/** Packs heights in metres; NaN becomes no-data. The step is 1 cm where the range allows it. */
export function encodeGrid(v: ArrayLike<number>): { data: string; scaleM: number; offsetM: number } {
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < v.length; i++) { const x = v[i]!; if (x === x) { if (x < lo) lo = x; if (x > hi) hi = x; } }
  if (lo > hi) lo = hi = 0; const offsetM = Math.round((lo + hi) / 2 * 100) / 100, scaleM = Math.max(0.01, Math.ceil((hi - lo) / 65000 * 1000) / 1000), q = new DataView(new ArrayBuffer(v.length * 2));
  for (let i = 0; i < v.length; i++) q.setInt16(2 * i, v[i] === v[i] ? Math.round((v[i]! - offsetM) / scaleM) : NODATA, true);
  const b = new Uint8Array(q.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { data: btoa(s), scaleM, offsetM };
}
const at = (l: TerrainLayer, p: LL) => {
  const x = (p.lon - l.lon0) / l.dLon, y = (p.lat - l.lat0) / l.dLat; if (!(x >= -1e-9 && y >= -1e-9 && x <= l.width - 1 + 1e-9 && y <= l.height - 1 + 1e-9)) return null;
  const i = Math.max(0, Math.min(l.width - 2, Math.floor(x))), j = Math.max(0, Math.min(l.height - 2, Math.floor(y))); return { i, j, x: x - i, y: y - j };
};
/** Bilinear height, or null outside the grid and next to missing cells. Missing is never 0 and never extrapolated. */
export function sample(l: TerrainLayer, p: LL): number | null {
  const c = at(l, p); if (!c) return null; const { w, v } = decodeGrid(l), k = c.j * w + c.i, a = v[k]!, b = v[k + 1]!, d = v[k + w]!, e = v[k + w + 1]!;
  const z = (a * (1 - c.x) + b * c.x) * (1 - c.y) + (d * (1 - c.x) + e * c.x) * c.y; return z === z ? z : null;
}
/** Highest of the four surrounding cells: an upper bound for the bilinear surface inside the cell. */
export function sampleMax(l: TerrainLayer, p: LL): number | null {
  const c = at(l, p); if (!c) return null; const { w, v } = decodeGrid(l), k = c.j * w + c.i, z = Math.max(v[k]!, v[k + 1]!, v[k + w]!, v[k + w + 1]!); return z === z ? z : null;
}
export const cellM = (l: TerrainLayer) => Math.min(l.dLat * 110900, l.dLon * 111320 * Math.cos(l.lat0 * Math.PI / 180));

/**
 * Height of the take-off point in the layer's own system. Order: the layer itself (any datum cancels), then a typed height that states the same
 * reference and datum. Without a take-off point the first region corner is the reference and `assumed` is true.
 */
export function terrainReference(p: Project, l: TerrainLayer): { zM: number | null; assumed: boolean; from: 'layer' | 'typed' | 'region' | 'none' } {
  if (!p.takeoff) { const r = p.areas.find(a => a.kind === 'region')?.ring[0], z = r ? sample(l, r) : null; return { zM: z, assumed: true, from: z === null ? 'none' : 'region' }; }
  const z = sample(l, p.takeoff.at); if (z !== null) return { zM: z, assumed: false, from: 'layer' };
  const g = p.takeoff.ground; if (g.valueM !== null && g.reference === l.reference && g.datum && l.datum && g.datum.trim().toLowerCase() === l.datum.trim().toLowerCase()) return { zM: g.valueM, assumed: false, from: 'typed' };
  return { zM: null, assumed: true, from: 'none' };
}
