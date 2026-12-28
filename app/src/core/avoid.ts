import type { Project, XY } from './types.ts';
import { buffer, dist, inPoly, inRing, segmentHits, type Frame, type Poly } from './geo.ts';
import { obstacleTop } from './heights.ts';

export type Barrier = { id: string; name: string; kind: 'nofly' | 'obstacle' | 'building'; raw: Poly; zone: Poly; nodes: XY[]; box: [number, number, number, number] };

export const toPoly = (f: Frame, a: { ring: { lat: number; lon: number }[]; holes: { lat: number; lon: number }[][] }): Poly =>
  ({ ring: a.ring.map(p => f.xy(p)), holes: a.holes.map(h => h.map(p => f.xy(p))) });

/** Drops vertices that deviate less than `tol` from the line between kept neighbours. */
function simplify(r: XY[], tol: number): XY[] {
  const keep = new Array(r.length).fill(false); keep[0] = true; const mid = Math.floor(r.length / 2); keep[mid] = true;
  const rec = (i: number, j: number) => {
    const a = r[i]!, b = r[j % r.length]!, L = dist(a, b) || 1e-9; let best = tol, at = -1;
    for (let k = i + 1; k < j; k++) { const p = r[k]!, e = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L; if (e > best) { best = e; at = k; } }
    if (at > 0) { keep[at] = true; rec(i, at); rec(at, j); }
  };
  rec(0, mid); rec(mid, r.length);
  return r.filter((_, i) => keep[i]);
}
/** Buffered shape of an area. Areas are never changed in place, so the result can be kept with the object. */
const cache = new WeakMap<object, Map<string, Pick<Barrier, 'raw' | 'zone' | 'nodes' | 'box'>>>();
function shape(f: Frame, a: Project['areas'][number], m: number) {
  const key = `${f.origin.lat},${f.origin.lon},${m}`, all = cache.get(a) ?? cache.set(a, new Map()).get(a)!, old = all.get(key); if (old) return old; if (all.size > 20) all.clear();
  const raw = toPoly(f, { ring: a.ring, holes: [] }), zone = buffer(raw, m), xs = zone.ring.map(q => q[0]), ys = zone.ring.map(q => q[1]);
  const v = { raw, zone, nodes: simplify(buffer(raw, m + 1).ring, 0.8), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Barrier['box'] }; all.set(key, v); return v;
}
/** No-fly areas always block. Obstacles block when the flight height is not clearly above them, or when their height is unknown. */
export function barriers(p: Project, f: Frame, flightHeightM: number): Barrier[] {
  const s = p.settings, out: Barrier[] = [];
  for (const a of p.areas) {
    if (a.kind !== 'nofly' && a.kind !== 'obstacle' && a.kind !== 'building') continue;
    if (a.kind !== 'nofly') { const { topM } = obstacleTop(p, a); if (topM !== null && flightHeightM >= topM + s.obstacleMarginM) continue; }
    out.push({ id: a.id, name: a.name, kind: a.kind, ...shape(f, a, a.kind === 'nofly' ? s.noFlyMarginM + s.horizontalUncertaintyM : s.obstacleMarginM + s.horizontalUncertaintyM) });
  }
  return out;
}
export function blocked(a: XY, b: XY, bs: Barrier[]): Barrier | null {
  for (const o of bs) {
    const [x0, y0, x1, y1] = o.box;
    if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) continue;
    // The straight line misses the box when all four corners lie on one side of it. This is cheap and rules out most areas.
    const dx = b[0] - a[0], dy = b[1] - a[1], c1 = dx * (y0 - a[1]) - dy * (x0 - a[0]), c2 = dx * (y0 - a[1]) - dy * (x1 - a[0]), c3 = dx * (y1 - a[1]) - dy * (x0 - a[0]), c4 = dx * (y1 - a[1]) - dy * (x1 - a[0]);
    if (c1 > 0 && c2 > 0 && c3 > 0 && c4 > 0 || c1 < 0 && c2 < 0 && c3 < 0 && c4 < 0) continue;
    if (segmentHits(a, b, o.zone)) return o;
  }
  return null;
}
/** True when a triangle and a polygon share any area. Exact: edges are intersected, nothing is sampled. */
export function triangleHits(a: XY, b: XY, c: XY, z: Poly): boolean {
  return segmentHits(a, b, z) || segmentHits(b, c, z) || segmentHits(c, a, z) || z.ring.some(q => inRing(q, [a, b, c]));
}
/**
 * Area that a rounded corner can sweep. Litchi does not publish its curve. Any curve that leaves the first leg at the cut point,
 * joins the second leg at the other cut point and does not overshoot stays inside this triangle.
 */
export function cornerEnvelope(a: XY, b: XY, c: XY, r: number): [XY, XY, XY] {
  const la = dist(a, b) || 1e-9, lc = dist(b, c) || 1e-9, ra = Math.min(1, r / la), rc = Math.min(1, r / lc);
  return [[b[0] + (a[0] - b[0]) * ra, b[1] + (a[1] - b[1]) * ra], b, [b[0] + (c[0] - b[0]) * rc, b[1] + (c[1] - b[1]) * rc]];
}
export function envelopeBlocked(e: [XY, XY, XY], bs: Barrier[]): Barrier | null {
  const xs = e.map(q => q[0]), ys = e.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return bs.find(o => x1 >= o.box[0] && x0 <= o.box[2] && y1 >= o.box[1] && y0 <= o.box[3] && triangleHits(...e, o.zone)) ?? null;
}
/** Corner points around one set of barriers, with the sight lines between them. A sight line is tested once, when it is first needed. */
type Graph = { zones: Poly[]; nodes: XY[]; free: Int8Array };
const graphs: Graph[] = [];
function graphOf(bs: Barrier[]): Graph {
  const k = graphs.findIndex(g => g.zones.length === bs.length && g.zones.every((z, i) => z === bs[i]!.zone)); if (k >= 0) return graphs[k]!;
  const nodes = bs.flatMap(o => o.nodes).filter(n => !bs.some(o => inPoly(n, o.zone))), g = { zones: bs.map(o => o.zone), nodes, free: new Int8Array(nodes.length ** 2) }; graphs.push(g); if (graphs.length > 12) graphs.shift(); return g;
}
/** Shortest way from a to b around all barriers. Returns the points between them, or null when no way exists. */
export function detour(a: XY, b: XY, bs: Barrier[]): XY[] | null {
  if (!blocked(a, b, bs)) return [];
  if (bs.some(o => inPoly(a, o.zone) || inPoly(b, o.zone))) return null;
  const G = graphOf(bs), N = G.nodes.length, nodes: XY[] = [a, b, ...G.nodes], n = nodes.length, rest = nodes.map(q => dist(q, b));
  const g = new Array<number>(n).fill(Infinity), from = new Array<number>(n).fill(-1), done = new Array<boolean>(n).fill(false); g[0] = 0;
  const open = (u: number, i: number) => {
    if (u < 2 || i < 2) return !blocked(nodes[u]!, nodes[i]!, bs);
    const k = (u - 2) * N + i - 2; if (!G.free[k]) G.free[k] = G.free[(i - 2) * N + u - 2] = blocked(nodes[u]!, nodes[i]!, bs) ? 2 : 1; return G.free[k] === 1;
  };
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && g[i]! + rest[i]! < best) { best = g[i]! + rest[i]!; u = i; }
    if (u < 0) return null;
    if (u === 1) break;
    done[u] = true;
    for (let i = 1; i < n; i++) if (!done[i]) { const c = g[u]! + dist(nodes[u]!, nodes[i]!); if (c < g[i]! && c + rest[i]! < g[1]! && open(u, i)) { g[i] = c; from[i] = u; } }
  }
  const path: XY[] = [];
  for (let i = from[1]!; i > 0; i = from[i]!) path.unshift(nodes[i]!);
  return path;
}
