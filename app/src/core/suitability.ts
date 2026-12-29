// Seeing a wall is not the same as being able to reconstruct it. This estimate looks at what stereo matching needs: several separate camera
// centres, a usable angle between their rays, a moderate view angle on the surface, enough pixels and little blur.
// All limits are planning choices of this project. The result is an estimate from geometry and says nothing about texture, light or glass.
import type { V3 } from './visibility.ts';

/** One unobstructed view of a surface sample. `ray` points from the sample to the camera, `cos` is the cosine of the incidence angle. */
export type View = { ray: V3; at: V3; cos: number; gsdCm: number; blurPx: number };
export type Need = { maxGsdCm: number; maxBlurPx: number };
/** Incidence angle used for the estimate, and the limits shown for comparison. */
export const FACADE_INCIDENCE = 60, INCIDENCE_LIMITS = [30, 45, 60, 70] as const;
/** Two centres closer than this, seen from the surface, count as one. Pairs between PAIR_MIN and PAIR_MAX are usable for matching. */
export const SEPARATE_DEG = 2, PAIR_MIN = 5, PAIR_MAX = 40, MIN_CENTRES = 3, MIN_PAIRS = 2;
/** Coarsest accepted pixel on a wall, relative to the ground pixel of the flight. See wallGsdLimit in coverage.ts. */
export const WALL_GSD_RATIO = 3;
export type Grade = { grade: 0 | 1 | 2; centres: number; pairs: number; angleDeg: number; baselineM: number; gsdCm: number | null };
const rad = Math.PI / 180, dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** good: three separate centres and two usable pairs, sharp and fine enough. weak: one pair that can be triangulated. */
export function grade(views: View[], incidenceDeg: number, need: Need): Grade {
  const lim = Math.cos(incidenceDeg * rad) - 1e-9, near = Math.cos(SEPARATE_DEG * rad), ok = views.filter(v => v.cos >= lim && v.gsdCm <= need.maxGsdCm + 1e-9 && v.blurPx <= need.maxBlurPx * 1.02 + 1e-9).sort((a, b) => b.cos - a.cos), C: View[] = [];
  for (const v of ok) { if (C.length >= 40) break; if (C.every(c => dot(c.ray, v.ray) < near)) C.push(v); }
  let pairs = 0, angle = 0, base = 0; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const a = Math.acos(Math.min(1, Math.max(-1, dot(C[i]!.ray, C[j]!.ray)))) / rad, b = Math.hypot(C[i]!.at[0] - C[j]!.at[0], C[i]!.at[1] - C[j]!.at[1], C[i]!.at[2] - C[j]!.at[2]); if (a >= PAIR_MIN && a <= PAIR_MAX) pairs++; if (a > angle) { angle = a; base = b; } }
  return { grade: C.length >= MIN_CENTRES && pairs >= MIN_PAIRS ? 2 : pairs >= 1 ? 1 : 0, centres: C.length, pairs, angleDeg: angle, baselineM: base, gsdCm: ok.length ? Math.min(...ok.map(v => v.gsdCm)) : null };
}
export type LimitRow = { deg: number; seen: number; multi: number; good: number };
export type Suitability = {
  /** Shares of the wall surface at the standard incidence limit. */
  good: number; weak: number; none: number;
  /** The same questions at other incidence limits. The spread shows how much the answer depends on this choice. */
  limits: LimitRow[]; meanCentres: number; meanAngleDeg: number; meanBaselineM: number; meanGsdCm: number | null; need: Need;
};
export function summarise(all: View[][], need: Need): Suitability {
  const n = all.length || 1, rows = INCIDENCE_LIMITS.map(deg => { const lim = Math.cos(deg * rad) - 1e-9, g = all.map(v => grade(v, deg, need)); return { row: { deg, seen: all.filter(v => v.some(x => x.cos >= lim)).length / n, multi: all.filter(v => separate(v.filter(x => x.cos >= lim)) >= MIN_CENTRES).length / n, good: g.filter(x => x.grade === 2).length / n }, g }; });
  const g = rows[INCIDENCE_LIMITS.indexOf(FACADE_INCIDENCE)]!.g, mean = (f: (x: Grade) => number) => g.reduce((s, x) => s + f(x), 0) / n, px = g.flatMap(x => x.gsdCm === null ? [] : [x.gsdCm]);
  return { good: mean(x => +(x.grade === 2)), weak: mean(x => +(x.grade === 1)), none: mean(x => +(x.grade === 0)), limits: rows.map(r => r.row), meanCentres: mean(x => x.centres), meanAngleDeg: mean(x => x.angleDeg), meanBaselineM: mean(x => x.baselineM), meanGsdCm: px.length ? px.reduce((a, b) => a + b, 0) / px.length : null, need };
}
/** Camera centres that are really apart, up to the number that matters. */
function separate(v: View[]): number { const near = Math.cos(SEPARATE_DEG * rad), C: View[] = []; for (const x of v) { if (C.every(c => dot(c.ray, x.ray) < near)) C.push(x); if (C.length >= MIN_CENTRES) break; } return C.length; }
