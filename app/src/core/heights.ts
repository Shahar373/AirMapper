import type { Area, HeightValue, Project } from './types.ts';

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
/** Take-off relative ground height used for planning. `assumed` marks the flat-ground assumption; it is not a measurement. */
export function regionGround(p: Project, a: Area): { offsetM: number; assumed: boolean; uncertaintyM: number | null; problem?: string } {
  const r = groundDifference(a.ground, p.takeoff?.ground ?? null);
  return r.ok ? { offsetM: r.valueM, assumed: false, uncertaintyM: r.uncertaintyM } : { offsetM: 0, assumed: true, uncertaintyM: null, problem: r.reason };
}
/** Top of an obstacle relative to take-off, or null when unknown. */
export function obstacleTop(p: Project, a: Area): { topM: number | null; groundAssumed: boolean } {
  const h = a.obstacleHeight, g = regionGround(p, a);
  return { topM: !h || h.valueM === null ? null : h.valueM + g.offsetM + (h.uncertaintyM ?? 0) + (g.uncertaintyM ?? 0), groundAssumed: g.assumed };
}
