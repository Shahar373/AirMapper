// Ground below any point, relative to take-off, and the height checks that use it.
import type { Mission, Project, XY } from './types.ts';
import { dist, inPoly, type Frame, type Poly } from './geo.ts';
import { toPoly } from './avoid.ts';
import { regionGround } from './heights.ts';
import { cellM, sample, sampleMax, terrainReference } from './terrain.ts';
import { segmentsOf } from './execution.ts';

export type Ground = { zM: number; known: boolean; uncertaintyM: number | null; source: 'terrain' | 'manual' | 'near' | 'assumed' };
export type Elevation = {
  ground(q: XY): Ground;
  /** Upper bound of the surface (DSM) near a point, relative to take-off. null when no surface model covers it. */
  surface(q: XY): number | null;
  /** True when at least one ground height is really known. */
  any: boolean; stepM: number; hasTerrain: boolean; hasSurface: boolean;
};
const NEAR = 60, cache = new WeakMap<Project, { frame: string; e: Elevation }>();
export function elevation(p: Project, f: Frame): Elevation {
  const key = `${f.origin.lat},${f.origin.lon}`, old = cache.get(p); if (old?.frame === key) return old.e;
  const layers = [...p.terrain].sort((a, b) => (a.role === 'ground' ? 0 : 1) - (b.role === 'ground' ? 0 : 1)).map(l => ({ l, ref: terrainReference(p, l) })).filter(x => x.ref.zM !== null);
  const surf = layers.filter(x => x.l.role === 'surface'), areas = p.areas.filter(a => a.kind === 'region').map(a => ({ poly: toPoly(f, a), g: regionGround(p, a) })), known = areas.filter(a => !a.g.assumed && a.g.source === 'manual');
  const ground = (q: XY): Ground => {
    if (layers.length) { const at = f.ll(q); for (const { l, ref } of layers) { const z = sample(l, at); if (z !== null) return { zM: z - ref.zM!, known: true, uncertaintyM: l.uncertaintyM, source: 'terrain' }; } }
    for (const a of known) if (inPoly(q, a.poly)) return { zM: a.g.offsetM, known: true, uncertaintyM: a.g.uncertaintyM, source: 'manual' };
    let best = NEAR, g: Ground | null = null; for (const a of known) { const d = ringDist(q, a.poly); if (d < best) { best = d; g = { zM: a.g.offsetM, known: false, uncertaintyM: null, source: 'near' }; } }
    return g ?? { zM: 0, known: false, uncertaintyM: null, source: 'assumed' };
  };
  const surface = (q: XY) => { if (!surf.length) return null; const at = f.ll(q); let z: number | null = null; for (const { l, ref } of surf) { const s = sampleMax(l, at); if (s !== null) z = Math.max(z ?? -Infinity, s - ref.zM! + (l.uncertaintyM ?? 0)); } return z; };
  const e: Elevation = { ground, surface, any: layers.length > 0 || known.length > 0, stepM: Math.max(1, Math.min(5, ...layers.map(x => cellM(x.l) / 3))), hasTerrain: layers.length > 0, hasSurface: surf.length > 0 };
  cache.set(p, { frame: key, e }); return e;
}
function ringDist(q: XY, p: Poly): number {
  let d = Infinity; const r = p.ring;
  for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0; d = Math.min(d, Math.hypot(a[0] + t * dx - q[0], a[1] + t * dy - q[1])); }
  return d;
}
export type HeightSample = { d: number; q: XY; altM: number; ground: Ground; surfaceM: number | null };
export type LegHeights = { from: number; to: number; samples: HeightSample[]; lengthM: number };
/** Samples ground along every leg, including the flight out and home. The step is at most a third of a terrain cell or 5 m, whichever is smaller. */
export function legHeights(p: Project, m: Mission, f: Frame): LegHeights[] {
  const e = elevation(p, f), w = m.waypoints; let d0 = 0;
  return segmentsOf(p, m, f).map(g => {
    const z0 = w[Math.max(0, g.from)]!.heightM, z1 = g.to < 0 ? w[g.from]!.heightM : w[g.to]!.heightM, n = Math.max(1, Math.min(2000, Math.ceil(g.lengthM / e.stepM)));
    const samples = Array.from({ length: n + 1 }, (_, i): HeightSample => { const t = i / n, q: XY = [g.a[0] + t * (g.b[0] - g.a[0]), g.a[1] + t * (g.b[1] - g.a[1])]; return { d: d0 + t * g.lengthM, q, altM: z0 + t * (z1 - z0), ground: e.ground(q), surfaceM: e.surface(q) }; });
    d0 += g.lengthM; return { from: g.from, to: g.to, samples, lengthM: g.lengthM };
  });
}
export type HeightCheck = {
  /** Waypoints whose height above known ground exceeds the limit, and the worst value. */
  above: number[]; worstAglM: number;
  /** Waypoints above the limit only if the unknown ground is as assumed. */
  maybeAbove: number[];
  /** Legs that exceed the limit between two waypoints that respect it. */
  legsAbove: number[]; worstLegAglM: number;
  /** Inside the limit, but not by more than the stated uncertainty. */
  marginal: number[]; low: number[]; collision: number[]; surfaceLow: number[]; minClearanceM: number | null; unknownM: number;
  /** Length of the route without a surface height although a surface model is loaded: its clearance is not checked there. */
  noSurfaceM: number; lengthM: number; minAglM: number | null; maxAglM: number | null;
};
/** Local height checks at every waypoint and along every leg. Each point is compared with the ground below that point. */
export function checkHeights(p: Project, m: Mission, f: Frame, legs = legHeights(p, m, f)): HeightCheck {
  const s = p.settings, limit = s.maxHeightM, e = elevation(p, f), out: HeightCheck = { above: [], worstAglM: 0, maybeAbove: [], legsAbove: [], worstLegAglM: 0, marginal: [], low: [], collision: [], surfaceLow: [], minClearanceM: null, unknownM: 0, noSurfaceM: 0, lengthM: 0, minAglM: null, maxAglM: null };
  m.waypoints.forEach((w, i) => {
    const g = e.ground(f.xy(w.at)), agl = w.heightM - g.zM;
    if (agl > limit + 1e-6) { if (g.known || !e.any) { out.above.push(i); out.worstAglM = Math.max(out.worstAglM, agl); } else out.maybeAbove.push(i); }
    else if (g.known && g.uncertaintyM && agl + g.uncertaintyM > limit) out.marginal.push(i);
    if (agl < 10) out.low.push(i);
  });
  const bad = new Set(out.above);
  for (const l of legs) {
    let over = 0, hit = false, close = false; const k = Math.max(0, l.from);
    l.samples.forEach((x, i) => {
      const agl = x.altM - x.ground.zM, part = i ? x.d - l.samples[i - 1]!.d : 0; out.lengthM += part; if (!x.ground.known) out.unknownM += part; if (e.hasSurface && x.surfaceM === null) out.noSurfaceM += part;
      if (x.ground.known) { out.minAglM = Math.min(out.minAglM ?? Infinity, agl); out.maxAglM = Math.max(out.maxAglM ?? -Infinity, agl); over = Math.max(over, agl - limit); if (agl <= (x.ground.uncertaintyM ?? 0) + s.horizontalUncertaintyM) hit = true; }
      if (x.surfaceM !== null) { const c = x.altM - x.surfaceM; out.minClearanceM = Math.min(out.minClearanceM ?? Infinity, c); if (c < s.obstacleMarginM) close = true; }
    });
    if (over > 0.05 && !bad.has(k) && !bad.has(Math.max(0, l.to))) { out.legsAbove.push(k); out.worstLegAglM = Math.max(out.worstLegAglM, over + limit); }
    if (hit) out.collision.push(k); if (close) out.surfaceLow.push(k);
  }
  return out;
}
/** Mission with every waypoint height relative to take-off. Heights above ground are converted where the ground is known. */
export function flown(p: Project, m: Mission, f: Frame): Mission {
  if (!m.waypoints.some(w => w.heightRef === 'agl')) return m; const e = elevation(p, f);
  return { ...m, waypoints: m.waypoints.map(w => w.heightRef === 'agl' ? { ...w, heightM: w.heightM + e.ground(f.xy(w.at)).zM } : w) };
}
