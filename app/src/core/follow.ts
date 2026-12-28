// Straight pieces that keep a flight line inside a height band above uneven ground.
import type { XY } from './types.ts';
export type Band = { lo: number; hi: number; z: number };
export type Knot = { t: number; z: number };
/**
 * Starts with one straight piece and adds a knot where the line leaves the band most, until it stays inside or no knot fits.
 * `band` returns null where the ground is unknown; those places are not used and are reported by the height check.
 */
export function follow(at: (t: number) => XY, length: number, band: (q: XY) => Band | null, o: { step: number; z0?: number; z1?: number; snap?: (t: number) => number; minGap: number; max?: number }): { knots: Knot[]; residualM: number } {
  const n = Math.max(1, Math.min(4000, Math.ceil(length / o.step))), s = Array.from({ length: n + 1 }, (_, i) => { const t = length * i / n; return { t, b: band(at(t)) }; });
  const known = s.filter(x => x.b), first = known[0]?.b, last = known[known.length - 1]?.b;
  if (!first || !last) return { knots: [{ t: 0, z: o.z0 ?? NaN }, { t: length, z: o.z1 ?? NaN }], residualM: 0 };
  const knots: Knot[] = [{ t: 0, z: o.z0 ?? first.z }, { t: length, z: o.z1 ?? last.z }], snap = o.snap ?? (t => t), dead = new Set<number>(); let residual = 0;
  const near = (t: number) => { let b = known[0]!; for (const x of known) if (Math.abs(x.t - t) < Math.abs(b.t - t)) b = x; return b.b!; };
  for (let k = 0; k <= (o.max ?? 200); k++) {
    let worst = 0.02, at_ = -1, j = 0; residual = 0;
    known.forEach((x, i) => { while (j < knots.length - 2 && knots[j + 1]!.t <= x.t) j++; const a = knots[j]!, c = knots[j + 1]!, z = a.z + (c.z - a.z) * (c.t > a.t ? (x.t - a.t) / (c.t - a.t) : 0), e = Math.max(x.b!.lo - z, z - x.b!.hi); residual = Math.max(residual, e); if (e > worst && !dead.has(i)) { worst = e; at_ = i; } });
    if (at_ < 0) break;
    const t = snap(known[at_]!.t); if (knots.some(q => Math.abs(q.t - t) < o.minGap) || t <= 0 || t >= length) { dead.add(at_); continue; }
    knots.push({ t, z: Math.min(Math.max(near(t).z, near(t).lo), near(t).hi) }); knots.sort((a, b) => a.t - b.t);
  }
  return { knots, residualM: Math.max(0, residual) };
}
