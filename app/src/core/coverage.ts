import type { CameraProfile, CaptureEvent, PassInfo, Project, XY } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { cameraAxes, footprint, fPx, gsdRange, nadirGsd, shiftOverlap, USABLE_RANGE_RATIO } from './camera.ts';
import { isStructure } from './structures.ts';
import { planHeight } from './planner.ts';
import { inPoly, rad, type Frame, type Poly } from './geo.ts';
import { toPoly } from './avoid.ts';
import { elevation } from './elevation.ts';
import { regionGround } from './heights.ts';
import { FACADE_INCIDENCE, grade, summarise, type Suitability, type View, WALL_GSD_RATIO } from './suitability.ts';
import { hidden, prisms, wallSamples, wallsOf, type Prism, type V3, type Wall } from './visibility.ts';

/** One ground or roof sample. `gsdCm` is the best pixel size across the view; `angleDeg` the largest angle between two views. */
export type Cell = { xy: XY; views: number; zM: number; roof: boolean; gsdCm: number | null; angleDeg: number; oblique: number; hiddenViews: number };
export type WallCell = { at: V3; wall: number; views: number; gsdCm: number | null; hiddenViews: number; /** Estimated suitability for reconstruction: 2 good, 1 weak, 0 none. */ grade: 0 | 1 | 2; centres: number; angleDeg: number };
export type FacadeCoverage = { walls: Wall[]; cells: WallCell[]; share1: number; share3: number; byWall: { views: number; share3: number; good: number; gsdCm: number | null }[]; suitability: Suitability };
export type Coverage = {
  cells: Cell[]; cellM: number;
  /** Share of region cells seen from at least 1, 3 and 5 different camera positions. */
  share1: number; share3: number; share5: number; mean: number;
  /** For 8 wall directions (wall faces N, NE, ...): share of cells where 3+ positions see an unobstructed wall within 70 deg incidence. */
  walls: number[]; wallMean: number;
  /** Mean number of occupied 45 deg view-azimuth sectors among views at least 15 deg off nadir. */
  sectors: number;
  /** Real walls of the entered buildings. null when there are none with a known height. */
  facades: FacadeCoverage | null;
  /** Objects without a height: they may hide more than shown. */
  unknownSolids: string[]; terrainOcclusion: boolean; hiddenShare: number;
};
export const WALL_INCIDENCE = 70;

/**
 * Projects every photo with its real position and angles. A sample behind a building or a terrain ridge is not counted as seen.
 * Only entered objects can hide something: a missing building is unknown, not empty space.
 */
export function coverage(p: Project, caps: CaptureEvent[], f: Frame, maxCells = 1500): Coverage {
  const cam = CAMERAS[p.settings.camera], F0 = fPx(cam), Wx = cam.widthPx / 2 / F0, Hy = cam.heightPx / 2 / F0, skip = p.areas.filter(a => a.kind === 'nocapture').map(a => toPoly(f, a)), e = elevation(p, f), { solids, unknown } = prisms(p, f), roofs = solids.filter(o => o.kind === 'building');
  const regions = p.areas.filter(a => a.kind === 'region').map(a => ({ poly: toPoly(f, a), ground: regionGround(p, a) }));
  const boxes = regions.map(({ poly }) => { const x = poly.ring.map(q => q[0]), y = poly.ring.map(q => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const; });
  const cellM = Math.max(1, Math.sqrt(boxes.reduce((s, b) => s + (b[2] - b[0]) * (b[3] - b[1]), 0) / maxCells)), cells: Cell[] = []; let relief = 0;
  regions.forEach(({ poly, ground }: { poly: Poly; ground: ReturnType<typeof regionGround> }, i) => { relief = Math.max(relief, ground.maxM - ground.minM); const b = boxes[i]!; for (let x = b[0] + cellM / 2; x < b[2]; x += cellM) for (let y = b[1] + cellM / 2; y < b[3]; y += cellM) if (inPoly([x, y], poly) && !skip.some(k => inPoly([x, y], k))) { const o = roofs.find(r => x >= r.box[0] && x <= r.box[2] && y >= r.box[1] && y <= r.box[3] && inPoly([x, y], r.poly)), g = ground.source === 'terrain' ? e.ground([x, y]) : null; cells.push({ xy: [x, y], zM: o ? o.topM : g?.known ? g.zM : ground.offsetM, roof: !!o, views: 0, gsdCm: null, angleDeg: 0, oblique: 0, hiddenViews: 0 }); } });
  // Several photos from one position are one viewpoint.
  const groups = new Map<string, { at: V3; caps: CaptureEvent[] }>();
  for (const c of caps) { const q = f.xy(c.at), k = `${Math.round(q[0] * 2)},${Math.round(q[1] * 2)},${Math.round(c.heightM * 2)}`; (groups.get(k) ?? groups.set(k, { at: [q[0], q[1], c.heightM], caps: [] }).get(k)!).caps.push(c); }
  const B = Math.max(10, cellM * 2), index = new Map<string, number[]>(); cells.forEach((c, i) => { const k = `${Math.floor(c.xy[0] / B)},${Math.floor(c.xy[1] / B)}`; (index.get(k) ?? index.set(k, []).get(k)!).push(i); });
  const cosLim = Math.cos(rad(WALL_INCIDENCE)), dirs = Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4), Math.cos(i * Math.PI / 4)] as XY), W = cells.map(() => new Array<number>(8).fill(0)), mask = new Uint8Array(cells.length), rays: V3[][] = cells.map(() => []), lowest = cells.reduce((m, c) => Math.min(m, c.zM), Infinity), terrainOcclusion = e.hasTerrain && relief > 5; let tried = 0, hiddenN = 0;
  const shaded = (s: V3, c: V3) => { if (solids.length && hidden(s, c, solids)) return true; if (!terrainOcclusion) return false; const L = Math.hypot(c[0] - s[0], c[1] - s[1]), step = Math.max(e.stepM, L / 24); for (let d = step; d < L; d += step) { const t = d / L, z = s[2] + (c[2] - s[2]) * t; if (z > s[2] + relief) return false; const g = e.ground([s[0] + (c[0] - s[0]) * t, s[1] + (c[1] - s[1]) * t]); if (g.known && g.zM > z + 0.3) return true; } return false; };
  const speeds = new Map((p.mission?.passes ?? []).map(q => [q.id, q.mode === 'stop' ? 0 : Math.max(q.speed, ...(q.speeds ?? []))])), views = [...groups.values()].map(g => ({ at: g.at, speed: Math.max(0, ...g.caps.map(c => speeds.get(c.passId ?? '') ?? 0)), cams: g.caps.map(c => ({ ...cameraAxes(c.headingDeg, c.pitchDeg), sin: Math.sin(rad(-c.pitchDeg)), oblique: c.pitchDeg > -75, fp: footprint(cam, Math.max(0.1, c.heightM - (Number.isFinite(lowest) ? lowest : 0)), c.headingDeg, c.pitchDeg) })) }));
  for (const v of views) {
    // Bounding box of what the photo can reach on the lowest ground, then an exact test for every sample in it.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const c of v.cams) for (const q of c.fp ?? []) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); } if (x0 > x1) continue; x0 = Math.min(x0, 0); y0 = Math.min(y0, 0); x1 = Math.max(x1, 0); y1 = Math.max(y1, 0);
    for (let gx = Math.floor((v.at[0] + x0) / B); gx <= Math.floor((v.at[0] + x1) / B); gx++) for (let gy = Math.floor((v.at[1] + y0) / B); gy <= Math.floor((v.at[1] + y1) / B); gy++) for (const i of index.get(`${gx},${gy}`) ?? []) {
      const c = cells[i]!, dx = c.xy[0] - v.at[0], dy = c.xy[1] - v.at[1], h = v.at[2] - c.zM; if (h <= 0.1) continue; let depth = 0, obl = false;
      for (const a of v.cams) { const z = dx * a.f[0] + dy * a.f[1] - h * a.f[2]; if (z <= 0 || z > USABLE_RANGE_RATIO * h / Math.max(1e-6, a.sin) || Math.abs(dx * a.r[0] + dy * a.r[1]) > Wx * z || Math.abs(dx * a.d[0] + dy * a.d[1] - h * a.d[2]) > Hy * z) continue; if (!depth || z < depth) depth = z; obl ||= a.oblique; }
      if (!depth) continue; tried++; if (shaded([c.xy[0], c.xy[1], c.zM + 0.05], v.at)) { hiddenN++; c.hiddenViews++; continue; }
      c.views++; if (obl) c.oblique++; const L = Math.hypot(dx, dy, h), g = depth / F0 * 100; if (c.gsdCm === null || g < c.gsdCm) c.gsdCm = g; const R = rays[i]!, r: V3 = [-dx / L, -dy / L, h / L];
      // The widest angle is kept among a few extreme rays, which is enough for a map of angular diversity.
      if (R.length < 24) R.push(r); else { let k = 0, m = -1; R.forEach((q, n) => { let s = 0; for (const t of R) s += q[0] * t[0] + q[1] * t[1] + q[2] * t[2]; if (s > m) { m = s; k = n; } }); let s = 0; for (const t of R) s += r[0] * t[0] + r[1] * t[1] + r[2] * t[2]; if (s < m) R[k] = r; }
      const w = W[i]!; for (let k = 0; k < 8; k++) if (-(dx * dirs[k]![0] + dy * dirs[k]![1]) / L >= cosLim) w[k]!++;
      if (Math.hypot(dx, dy) > h * 0.268) mask[i]! |= 1 << (Math.floor((Math.atan2(-dx, -dy) + 2 * Math.PI) / (Math.PI / 4)) % 8);
    }
  }
  const walls = new Array<number>(8).fill(0); let sectors = 0;
  cells.forEach((c, i) => { for (let k = 0; k < 8; k++) { if (W[i]![k]! >= 3) walls[k]!++; if (mask[i]! & 1 << k) sectors++; } let cos = 1; const R = rays[i]!; for (let a = 0; a < R.length; a++) for (let b = a + 1; b < R.length; b++) cos = Math.min(cos, R[a]![0] * R[b]![0] + R[a]![1] * R[b]![1] + R[a]![2] * R[b]![2]); c.angleDeg = Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI; });
  const N = cells.length || 1, share = (k: number) => cells.filter(c => c.views >= k).length / N;
  return { cells, cellM, share1: share(1), share3: share(3), share5: share(5), mean: cells.reduce((s, c) => s + c.views, 0) / N, walls: walls.map(x => x / N), wallMean: walls.reduce((s, x) => s + x, 0) / N / 8, sectors: sectors / N, facades: facadeCoverage(p, cam, roofs, views, shaded, maxCells), unknownSolids: unknown, terrainOcclusion, hiddenShare: tried ? hiddenN / tried : 0 };
}
type ViewGroup = { at: V3; cams: (ReturnType<typeof cameraAxes>)[]; speed: number };
/** Wall samples seen within the incidence limit, with nothing entered in between. */
function facadeCoverage(p: Project, cam: CameraProfile, buildings: Prism[], views: ViewGroup[], shaded: (s: V3, c: V3) => boolean, max: number): FacadeCoverage | null {
  if (!buildings.length) return null; const walls = buildings.flatMap(wallsOf), F0 = fPx(cam), Wx = cam.widthPx / 2 / F0, Hy = cam.heightPx / 2 / F0, cosLim = Math.cos(rad(WALL_INCIDENCE));
  const need = { maxGsdCm: wallGsdLimit(p), maxBlurPx: p.settings.maxBlurPx }, all: View[][] = [], cells = wallSamples(walls, 1.5, max).map(({ at, normal, wall }): WallCell => {
    const c: WallCell = { at, wall, views: 0, gsdCm: null, hiddenViews: 0, grade: 0, centres: 0, angleDeg: 0 }, seen: View[] = []; all.push(seen);
    for (const v of views) {
      const dx = at[0] - v.at[0], dy = at[1] - v.at[1], dz = at[2] - v.at[2], front = -(dx * normal[0] + dy * normal[1]); if (front <= 0) continue; const L = Math.hypot(dx, dy, dz); if (L > 250 || front / L < cosLim) continue; let depth = 0;
      for (const a of v.cams) { const z = dx * a.f[0] + dy * a.f[1] + dz * a.f[2]; if (z <= 0 || Math.abs(dx * a.r[0] + dy * a.r[1]) > Wx * z || Math.abs(dx * a.d[0] + dy * a.d[1] + dz * a.d[2]) > Hy * z) continue; if (!depth || z < depth) depth = z; }
      if (!depth) continue; if (shaded(at, v.at)) { c.hiddenViews++; continue; } c.views++; const g = depth / F0 * 100 / (front / L); if (c.gsdCm === null || g < c.gsdCm) c.gsdCm = g; seen.push({ ray: [-dx / L, -dy / L, -dz / L], at: v.at, cos: front / L, gsdCm: g, blurPx: v.speed / p.settings.shutterInv / (depth / F0) });
    }
    const r = grade(seen, FACADE_INCIDENCE, need); c.grade = r.grade; c.centres = r.centres; c.angleDeg = r.angleDeg; return c;
  });
  const n = cells.length || 1, byWall = walls.map((_, k) => { const x = cells.filter(c => c.wall === k), g = x.flatMap(c => c.gsdCm === null ? [] : [c.gsdCm]); return { views: x.reduce((s, c) => s + c.views, 0) / (x.length || 1), share3: x.filter(c => c.views >= 3).length / (x.length || 1), good: x.filter(c => c.grade === 2).length / (x.length || 1), gsdCm: g.length ? g.reduce((a, b) => a + b, 0) / g.length : null }; });
  return { walls, cells, share1: cells.filter(c => c.views >= 1).length / n, share3: cells.filter(c => c.views >= 3).length / n, byWall, suitability: summarise(all, need) };
}

/** Pixel size that the project asks for: on walls for a structure mission, on the ground otherwise. */
export const targetGsdCm = (p: Project) => isStructure(p.settings.type) ? p.settings.facadeGsdCm : nadirGsd(CAMERAS[p.settings.camera], planHeight(p.settings)) * 100;
/**
 * Coarsest pixel accepted on a wall. A wall seen from a flight above the ground is far away and foreshortened: at an angle a from its normal the
 * pixel on it is 2 / sin(2a) times the ground pixel, so never finer than twice. Three times still accepts the whole range up to 60 degrees.
 * A structure mission flies in front of the wall and asks for a wall pixel directly, so twice the request is the limit there.
 */
export const wallGsdLimit = (p: Project) => (isStructure(p.settings.type) ? 2 : WALL_GSD_RATIO) * targetGsdCm(p);
export type PassOverlap = { front: number; sideAdjacent: number; sideSameDirection: number; alternating: boolean; gsd: ReturnType<typeof gsdRange> };
/** Overlap that a pass really has, from projected footprints. Same-direction overlap uses every second line on alternating oblique routes. */
export function passOverlap(p: Project, q: PassInfo, h: number): PassOverlap | null {
  const s = { ...p.settings, ...p.areas.find(a => a.id === q.regionId)?.overrides }, cam = CAMERAS[s.camera], fp = footprint(cam, h, s.heading === 'fixed' ? s.headingDeg : q.bearingDeg, q.pitchDeg);
  if (!fp) return null;
  const alternating = s.heading === 'course' && !s.oneWay && q.pitchDeg > -85;
  return { front: shiftOverlap(fp, q.photoSpacingM, q.bearingDeg), sideAdjacent: shiftOverlap(fp, q.lineSpacingM, q.bearingDeg + 90), sideSameDirection: shiftOverlap(fp, q.lineSpacingM * (alternating ? 2 : 1), q.bearingDeg + 90), alternating, gsd: gsdRange(cam, h, q.pitchDeg) };
}
/** Planning index 0-100 for ranking plans of the same site. It describes geometry, not reconstruction accuracy. */
export const geometryIndex = (c: Coverage, gsd: number, refGsd: number) => !c.cells.length && c.facades ? 100 * (0.7 * c.facades.suitability.good + 0.3 * c.facades.share1) : 100 * (0.4 * c.share5 + 0.4 * (c.facades ? c.facades.suitability.good : c.wallMean) + 0.2 * Math.min(1, refGsd / gsd));
