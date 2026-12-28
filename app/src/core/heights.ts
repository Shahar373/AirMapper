import type { Area, HeightValue, LL, Project, TerrainLayer } from './types.ts';
import { sample, terrainReference } from './terrain.ts';
import { inRing } from './geo.ts';

export type HeightResult =
  | { ok: true; valueM: number; uncertaintyM: number | null }
  | { ok: false; reason: 'unknown' | 'reference-mismatch' | 'datum-mismatch' | 'datum-missing' };

/**
 * Ground height of `target` minus ground height of `takeoff`.
 * Only like is subtracted from like: same reference and same named datum. Anything else is an explicit failure.
 */
export function groundDifference(target: HeightValue, takeoff: HeightValue | null): HeightResult {
  if (target.valueM === null) return { ok: false, reason: 'unknown' };
  if (target.reference === 'takeoff') return { ok: true, valueM: target.valueM, uncertaintyM: target.uncertaintyM };
  if (!takeoff || takeoff.valueM === null) return { ok: false, reason: 'unknown' };
  if (target.reference !== takeoff.reference || target.reference === 'agl') return { ok: false, reason: 'reference-mismatch' };
  if (!target.datum || !takeoff.datum) return { ok: false, reason: 'datum-missing' };
  if (target.datum.trim().toLowerCase() !== takeoff.datum.trim().toLowerCase()) return { ok: false, reason: 'datum-mismatch' };
  const u = target.uncertaintyM === null || takeoff.uncertaintyM === null ? null : Math.hypot(target.uncertaintyM, takeoff.uncertaintyM);
  return { ok: true, valueM: target.valueM - takeoff.valueM, uncertaintyM: u };
}
export type AreaGround = {
  /** Reference level of the area relative to take-off. With terrain data this is its lowest ground, so height above ground never exceeds the plan. */
  offsetM: number; minM: number; maxM: number; assumed: boolean; uncertaintyM: number | null; source: 'terrain' | 'manual' | 'assumed'; problem?: string;
  /** Part of the area without terrain data, 0..1. */
  missing: number;
};
const cache = new WeakMap<Area, { terrain: unknown; takeoff: unknown; v: AreaGround }>();
/** Take-off relative ground height used for planning. `assumed` marks the flat-ground assumption; it is not a measurement. */
export function regionGround(p: Project, a: Area): AreaGround {
  const old = cache.get(a); if (old && old.terrain === p.terrain && old.takeoff === p.takeoff) return old.v;
  const v = areaGround(p, a); cache.set(a, { terrain: p.terrain, takeoff: p.takeoff, v }); return v;
}
function areaGround(p: Project, a: Area): AreaGround {
  let missing = 1;
  // Every point takes the first layer that knows it, the same rule as Elevation.ground. Two layers may each cover a part of the area.
  const layers = [...p.terrain].sort((x, y) => (x.role === 'ground' ? 0 : 1) - (y.role === 'ground' ? 0 : 1)).map(l => ({ l, zM: terrainReference(p, l).zM })).filter((x): x is { l: TerrainLayer; zM: number } => x.zM !== null);
  if (layers.length) {
    let mn = Infinity, mx = -Infinity, n = 0, hit = 0; const used = new Set<TerrainLayer>(), add = (q: LL, count: boolean) => { if (count) n++; for (const { l, zM } of layers) { const z = sample(l, q); if (z === null) continue; if (count) hit++; used.add(l); mn = Math.min(mn, z - zM); mx = Math.max(mx, z - zM); return; } };
    const la = a.ring.map(q => q.lat), lo = a.ring.map(q => q.lon), y0 = Math.min(...la), y1 = Math.max(...la), x0 = Math.min(...lo), x1 = Math.max(...lo), ring = a.ring.map(q => [q.lon, q.lat] as [number, number]), K = 24;
    a.ring.forEach(q => add(q, true)); for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) { const lat = y0 + (y1 - y0) * i / K, lon = x0 + (x1 - x0) * j / K; if (inRing([lon, lat], ring)) add({ lat, lon }, true); }
    // Highest and lowest places of a bilinear surface are grid nodes, so those are read directly, and points along the border.
    for (const { l } of layers) {
      const i0 = Math.max(0, Math.ceil((x0 - l.lon0) / l.dLon)), i1 = Math.min(l.width - 1, Math.floor((x1 - l.lon0) / l.dLon)), j0 = Math.max(0, Math.ceil((y0 - l.lat0) / l.dLat)), j1 = Math.min(l.height - 1, Math.floor((y1 - l.lat0) / l.dLat)), skip = Math.max(1, Math.ceil(Math.sqrt(Math.max(0, i1 - i0 + 1) * Math.max(0, j1 - j0 + 1) / 40000)));
      for (let j = j0; j <= j1; j += skip) for (let i = i0; i <= i1; i += skip) { const q = { lat: l.lat0 + j * l.dLat, lon: l.lon0 + i * l.dLon }; if (inRing([q.lon, q.lat], ring)) add(q, false); }
      a.ring.forEach((q, i) => { const z = a.ring[(i + 1) % a.ring.length]!, m = Math.min(200, Math.ceil(Math.max(Math.abs(z.lat - q.lat) / l.dLat, Math.abs(z.lon - q.lon) / l.dLon))); for (let k = 1; k < m; k++) add({ lat: q.lat + (z.lat - q.lat) * k / m, lon: q.lon + (z.lon - q.lon) * k / m }, false); });
    }
    if (used.size) { const u = [...used].map(l => l.uncertaintyM); return { offsetM: mn, minM: mn, maxM: mx, assumed: false, uncertaintyM: u.includes(null) ? null : Math.max(...u as number[]), source: 'terrain', missing: 1 - hit / n }; }
  }
  const r = groundDifference(a.ground, p.takeoff?.ground ?? null); if (!p.terrain.length) missing = 0;
  return r.ok ? { offsetM: r.valueM, minM: r.valueM, maxM: r.valueM, assumed: false, uncertaintyM: r.uncertaintyM, source: 'manual', missing } : { offsetM: 0, minM: 0, maxM: 0, assumed: true, uncertaintyM: null, source: 'assumed', problem: r.reason, missing };
}
/** Top of an obstacle relative to take-off, or null when unknown. Uses the highest ground below it and adds every stated uncertainty. */
export function obstacleTop(p: Project, a: Area): { topM: number | null; groundAssumed: boolean } {
  const h = a.obstacleHeight, g = regionGround(p, a);
  return { topM: !h || h.valueM === null ? null : h.valueM + g.maxM + (h.uncertaintyM ?? 0) + (g.uncertaintyM ?? 0), groundAssumed: g.assumed };
}
