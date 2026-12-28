// Simple solids for occlusion: footprints extruded from their ground to a flat top. Missing buildings are not modelled, so
// "not hidden" always means "not hidden by the objects that were entered".
import type { Area, Project, XY } from './types.ts';
import { bearing, dist, insideParts, inPoly, ringArea, type Frame, type Poly } from './geo.ts';
import { toPoly } from './avoid.ts';
import { regionGround } from './heights.ts';

export type V3 = [number, number, number];
export type Prism = { id: string; name: string; kind: 'building' | 'obstacle'; poly: Poly; baseM: number; topM: number; box: [number, number, number, number]; area: Area };
/** Buildings and obstacles with a known height. `unknown` lists those that cannot be modelled. */
export function prisms(p: Project, f: Frame): { solids: Prism[]; unknown: string[] } {
  const solids: Prism[] = [], unknown: string[] = [];
  for (const a of p.areas) {
    if (a.kind !== 'building' && a.kind !== 'obstacle') continue; const h = a.obstacleHeight?.valueM ?? null; if (h === null) { unknown.push(a.name); continue; }
    const poly = toPoly(f, a), g = regionGround(p, a), xs = poly.ring.map(q => q[0]), ys = poly.ring.map(q => q[1]);
    solids.push({ id: a.id, name: a.name, kind: a.kind, poly, baseM: g.minM, topM: h + g.maxM, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], area: a });
  }
  return { solids, unknown };
}
/** True when a solid stands between a surface point and the camera. */
export function hidden(s: V3, c: V3, solids: Prism[]): boolean {
  for (const o of solids) {
    if (Math.max(s[0], c[0]) < o.box[0] || Math.min(s[0], c[0]) > o.box[2] || Math.max(s[1], c[1]) < o.box[1] || Math.min(s[1], c[1]) > o.box[3] || Math.min(s[2], c[2]) >= o.topM) continue;
    for (const [t0, t1] of insideParts([s[0], s[1]], [c[0], c[1]], o.poly)) if (Math.min(s[2] + (c[2] - s[2]) * t0, s[2] + (c[2] - s[2]) * t1) < o.topM - 1e-6) return true;
  }
  return false;
}
export type Wall = { building: string; name: string; index: number; a: XY; b: XY; normal: XY; facingDeg: number; lengthM: number; baseM: number; topM: number };
/** Walls of a footprint. Consecutive edges in the same direction become one wall. Normals point outwards. */
export function wallsOf(o: Prism): Wall[] {
  const r = ringArea(o.poly.ring) < 0 ? o.poly.ring : [...o.poly.ring].reverse(), n = r.length, pts: XY[] = [];   // clockwise or not is settled by the inside test below
  for (let i = 0; i < n; i++) { const a = r[(i + n - 1) % n]!, b = r[i]!, c = r[(i + 1) % n]!; if (dist(a, b) < 1e-6) continue; if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / (dist(a, b) * dist(b, c) || 1) > 0.02) pts.push(b); }
  const v = pts.length >= 3 ? pts : r;
  return v.map((a, i) => { const b = v[(i + 1) % v.length]!, L = dist(a, b) || 1e-9; let m: XY = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; if (inPoly([(a[0] + b[0]) / 2 + m[0] * 0.02, (a[1] + b[1]) / 2 + m[1] * 0.02], o.poly)) m = [-m[0], -m[1]]; return { building: o.id, name: o.name, index: i, a, b, normal: m, facingDeg: bearing([0, 0], m), lengthM: L, baseM: o.baseM, topM: o.topM }; });
}
export type WallSample = { at: V3; normal: XY; wall: number };
export function wallSamples(ws: Wall[], stepM: number, max = 4000): WallSample[] {
  const area = ws.reduce((s, w) => s + w.lengthM * (w.topM - w.baseM), 0), d = Math.max(stepM, Math.sqrt(area / max));
  return ws.flatMap((w, k) => { const nx = Math.max(1, Math.round(w.lengthM / d)), nz = Math.max(1, Math.round((w.topM - w.baseM) / d)), out: WallSample[] = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const t = (i + 0.5) / nx; out.push({ at: [w.a[0] + (w.b[0] - w.a[0]) * t + w.normal[0] * 0.03, w.a[1] + (w.b[1] - w.a[1]) * t + w.normal[1] * 0.03, w.baseM + (w.topM - w.baseM) * (j + 0.5) / nz], normal: w.normal, wall: k }); } return out; });
}
