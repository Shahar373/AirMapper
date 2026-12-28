import pc from 'polygon-clipping';
import type { LL, XY } from './types.ts';

export const rad = (d: number) => d * Math.PI / 180;
export const deg = (r: number) => r * 180 / Math.PI;
export const norm360 = (d: number) => ((d % 360) + 360) % 360;
/** Smallest unsigned angle between two headings. */
export const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
export const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const bearing = (a: XY, b: XY) => norm360(deg(Math.atan2(b[0] - a[0], b[1] - a[1])));

const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), B = A * (1 - F), EP2 = E2 / (1 - E2);
function ecef(p: LL): [number, number, number] {
  const la = rad(p.lat), lo = rad(p.lon), n = A / Math.sqrt(1 - E2 * Math.sin(la) ** 2);
  return [n * Math.cos(la) * Math.cos(lo), n * Math.cos(la) * Math.sin(lo), n * (1 - E2) * Math.sin(la)];
}
/** Local east/north metres on the plane tangent to WGS 84 at `origin`. Distance error is below 1 cm at 10 km. */
export interface Frame { origin: LL; xy(p: LL): XY; ll(p: XY): LL }
export function localFrame(origin: LL): Frame {
  const [x0, y0, z0] = ecef(origin), sa = Math.sin(rad(origin.lat)), ca = Math.cos(rad(origin.lat)), so = Math.sin(rad(origin.lon)), co = Math.cos(rad(origin.lon));
  return {
    origin,
    xy(p) {
      const [x, y, z] = ecef(p), dx = x - x0, dy = y - y0, dz = z - z0;
      return [-so * dx + co * dy, -sa * co * dx - sa * so * dy + ca * dz];
    },
    ll([e, n]) {
      const u = -(e * e + n * n) / (2 * A);   // drop from the tangent plane back to the ellipsoid
      const x = x0 - so * e - sa * co * n + ca * co * u, y = y0 + co * e - sa * so * n + ca * so * u, z = z0 + ca * n + sa * u;
      const p = Math.hypot(x, y), t = Math.atan2(z * A, p * B);
      return { lat: deg(Math.atan2(z + EP2 * B * Math.sin(t) ** 3, p - E2 * A * Math.cos(t) ** 3)), lon: deg(Math.atan2(y, x)) };
    },
  };
}

export type Poly = { ring: XY[]; holes: XY[][] };

export function ringArea(r: XY[]): number {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j]![0] - r[i]![0]) * (r[j]![1] + r[i]![1]);
  return s / 2;
}
export const polyArea = (p: Poly) => Math.abs(ringArea(p.ring)) - p.holes.reduce((s, h) => s + Math.abs(ringArea(h)), 0);

export function inRing(p: XY, r: XY[]): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export const inPoly = (p: XY, q: Poly) => inRing(p, q.ring) && !q.holes.some(h => inRing(p, h));

/** Parameters t in (0,1) where segment a-b crosses the edges of a polygon. */
function crossings(a: XY, b: XY, q: Poly): number[] {
  const out: number[] = [], dx = b[0] - a[0], dy = b[1] - a[1];
  for (const r of [q.ring, ...q.holes]) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const c = r[j]!, d = r[i]!, ex = d[0] - c[0], ey = d[1] - c[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((c[0] - a[0]) * ey - (c[1] - a[1]) * ex) / den, s = ((c[0] - a[0]) * dy - (c[1] - a[1]) * dx) / den;
    if (t > 0 && t < 1 && s >= 0 && s <= 1) out.push(t);
  }
  return out.sort((x, y) => x - y);
}
/** Parts of segment a-b inside a polygon, as [t0, t1] with t in 0..1. */
export function insideParts(a: XY, b: XY, q: Poly): [number, number][] {
  const ts = [0, ...crossings(a, b, q), 1], out: [number, number][] = [];
  for (let i = 1; i < ts.length; i++) {
    const t0 = ts[i - 1]!, t1 = ts[i]!;
    if (t1 - t0 < 1e-9) continue;
    const m = (t0 + t1) / 2;
    if (!inPoly([a[0] + m * (b[0] - a[0]), a[1] + m * (b[1] - a[1])], q)) continue;
    const last = out[out.length - 1];
    if (last && t0 - last[1] < 1e-9) last[1] = t1; else out.push([t0, t1]);
  }
  return out;
}
export const segmentHits = (a: XY, b: XY, q: Poly) => dist(a, b) < 1e-9 ? inPoly(a, q) : insideParts(a, b, q).length > 0;

type MP = [number, number][][][];
const close = (r: XY[]): XY[] => [...r, r[0]!];
const toMP = (p: Poly): [number, number][][] => [close(p.ring), ...p.holes.map(close)];
const fromMP = (m: MP): Poly[] => m.map(p => ({ ring: p[0]!.slice(0, -1) as XY[], holes: p.slice(1).map(h => h.slice(0, -1) as XY[]) }));

/** polygon-clipping can fail on nearly coincident edges. Coordinates are snapped to a grid and, on failure, to coarser grids (0.1, 1, 10 mm). */
function robust(op: (first: [number, number][][], ...rest: [number, number][][][]) => unknown, ps: Poly[]): Poly[] {
  let error: unknown;
  for (const g of [1e4, 1e3, 730, 100]) {
    const snap = (r: XY[]): XY[] => r.map(p => [Math.round(p[0] * g) / g, Math.round(p[1] * g) / g]);
    try { const m = ps.map(p => toMP({ ring: snap(p.ring), holes: p.holes.map(snap) })); return fromMP(op(m[0]!, ...m.slice(1)) as MP); } catch (e) { error = e; }
  }
  throw error;
}
export const union = (ps: Poly[]): Poly[] => ps.length ? robust(pc.union as never, ps) : [];
export const difference = (a: Poly, b: Poly[]): Poly[] => b.length ? robust(pc.difference as never, [a, ...b]) : [a];
export const intersection = (a: Poly, b: Poly): Poly[] => robust(pc.intersection as never, [a, b]);

const turn = (a: XY, b: XY, c: XY) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** True for a simple ring that turns one way only and goes round once. */
export function isConvex(r: XY[]): boolean {
  let sign = 0, total = 0; const n = r.length;
  for (let i = 0; i < n; i++) {
    const a = r[i]!, b = r[(i + 1) % n]!, c = r[(i + 2) % n]!, s = turn(a, b, c); if (dist(a, b) < 1e-9) return false;
    if (Math.abs(s) > 1e-9) { if (sign && Math.sign(s) !== sign) return false; sign = Math.sign(s); }
    total += angleDiff(bearing(a, b), bearing(b, c));
  }
  return n >= 3 && Math.abs(total - 360) < 1;
}
export function convexHull(pts: XY[]): XY[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q: XY[]) => { const h: XY[] = []; for (const x of q) { while (h.length > 1 && turn(h[h.length - 2]!, h[h.length - 1]!, x) <= 0) h.pop(); h.push(x); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
/** Outward buffer. Corners use a circumscribed 16-gon, so the result is never closer than `m`. Holes are filled. */
export function buffer(p: Poly, m: number): Poly {
  if (m <= 0) return { ring: p.ring, holes: [] };
  m += 0.01;                                   // covers the snapping of coordinates
  const parts: Poly[] = [{ ring: p.ring, holes: [] }], R = m / Math.cos(Math.PI / 16), n = p.ring.length;
  if (isConvex(p.ring)) return { ring: convexHull(p.ring.flatMap(a => Array.from({ length: 16 }, (_, k) => [a[0] + R * Math.cos(k * Math.PI / 8), a[1] + R * Math.sin(k * Math.PI / 8)] as XY))), holes: [] };
  for (let i = 0; i < n; i++) {
    const a = p.ring[i]!, b = p.ring[(i + 1) % n]!, L = dist(a, b);
    parts.push({ ring: Array.from({ length: 16 }, (_, k) => [a[0] + R * Math.cos(k * Math.PI / 8), a[1] + R * Math.sin(k * Math.PI / 8)] as XY), holes: [] });
    if (L < 1e-9) continue;
    const nx = (b[1] - a[1]) / L * m, ny = -(b[0] - a[0]) / L * m;
    parts.push({ ring: [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], holes: [] });
  }
  const u = union(parts).sort((x, y) => Math.abs(ringArea(y.ring)) - Math.abs(ringArea(x.ring)));
  return { ring: u[0]!.ring, holes: [] };
}

/** Intersection of two convex rings (Sutherland-Hodgman). */
export function clipConvex(subject: XY[], clip: XY[]): XY[] {
  const s = ringArea(clip) < 0 ? 1 : -1; let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i]!, b = clip[(i + 1) % clip.length]!, side = (p: XY) => -s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const inp = out; out = [];
    for (let k = 0; k < inp.length; k++) {
      const p = inp[k]!, q = inp[(k + 1) % inp.length]!, dp = side(p), dq = side(q);
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
  }
  return out;
}
export const circleRing = (f: Frame, c: LL, radius: number, n = 48): LL[] => {
  const [x, y] = f.xy(c);
  return Array.from({ length: n }, (_, i) => f.ll([x + radius * Math.sin(2 * Math.PI * i / n), y + radius * Math.cos(2 * Math.PI * i / n)]));
};
/** True if a ring crosses itself. */
export function selfIntersects(r: XY[]): boolean {
  const n = r.length, o = (a: XY, b: XY, c: XY) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = r[i]!, b = r[i + 1]!, c = r[j]!, d = r[(j + 1) % n]!;
    if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
  }
  return false;
}
/** Area within half a width of a polyline. */
export function corridor(line: XY[], width: number): Poly {
  const w = width / 2, parts: Poly[] = [], R = w / Math.cos(Math.PI / 16);
  line.forEach((a, i) => { const b = line[i + 1]; if (i > 0 && b) parts.push({ ring: Array.from({ length: 16 }, (_, k) => [a[0] + R * Math.cos(k * Math.PI / 8), a[1] + R * Math.sin(k * Math.PI / 8)] as XY), holes: [] }); if (!b) return; const L = dist(a, b); if (L < 1e-6) return; const nx = (b[1] - a[1]) / L * w, ny = -(b[0] - a[0]) / L * w; parts.push({ ring: [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], holes: [] }); });
  const u = union(parts).sort((x, y) => Math.abs(ringArea(y.ring)) - Math.abs(ringArea(x.ring)));
  return u[0] ?? { ring: [], holes: [] };
}
