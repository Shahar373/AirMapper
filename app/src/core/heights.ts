import type { Area, HeightValue, LL, Project } from './types.ts';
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
  for (const l of [...p.terrain].sort((x, y) => (x.role === 'ground' ? 0 : 1) - (y.role === 'ground' ? 0 : 1))) {
    const ref = terrainReference(p, l); if (ref.zM === null) continue;
    const zs: number[] = []; let n = 0; const add = (q: LL) => { n++; const z = sample(l, q); if (z !== null) zs.push(z - ref.zM!); };
    a.ring.forEach(add); const la = a.ring.map(q => q.lat), lo = a.ring.map(q => q.lon), y0 = Math.min(...la), y1 = Math.max(...la), x0 = Math.min(...lo), x1 = Math.max(...lo), ring = a.ring.map(q => [q.lon, q.lat] as [number, number]), K = 24;
    for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) { const lat = y0 + (y1 - y0) * i / K, lon = x0 + (x1 - x0) * j / K; if (inRing([lon, lat], ring)) add({ lat, lon }); }
    if (zs.length) { const mn = Math.min(...zs); return { offsetM: mn, minM: mn, maxM: Math.max(...zs), assumed: false, uncertaintyM: l.uncertaintyM, source: 'terrain', missing: 1 - zs.length / n }; }
  }
  const r = groundDifference(a.ground, p.takeoff?.ground ?? null); if (!p.terrain.length) missing = 0;
  return r.ok ? { offsetM: r.valueM, minM: r.valueM, maxM: r.valueM, assumed: false, uncertaintyM: r.uncertaintyM, source: 'manual', missing } : { offsetM: 0, minM: 0, maxM: 0, assumed: true, uncertaintyM: null, source: 'assumed', problem: r.reason, missing };
}
/** Top of an obstacle relative to take-off, or null when unknown. Uses the highest ground below it and adds every stated uncertainty. */
export function obstacleTop(p: Project, a: Area): { topM: number | null; groundAssumed: boolean } {
  const h = a.obstacleHeight, g = regionGround(p, a);
  return { topM: !h || h.valueM === null ? null : h.valueM + g.maxM + (h.uncertaintyM ?? 0) + (g.uncertaintyM ?? 0), groundAssumed: g.assumed };
}
