import type { CaptureEvent, PassInfo, Project, XY } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { footprint, gsdRange, makeViewTest, shiftOverlap } from './camera.ts';
import { inPoly, rad, type Frame, type Poly } from './geo.ts';
import { toPoly } from './avoid.ts';
import { regionGround } from './heights.ts';

export type Cell = { xy: XY; views: number };
export type Coverage = {
  cells: Cell[]; cellM: number;
  /** Share of region cells seen from at least 1, 3 and 5 different camera positions. */
  share1: number; share3: number; share5: number; mean: number;
  /** For 8 wall directions (wall faces N, NE, ...): share of cells where 3+ positions see an unobstructed wall within 70 deg incidence. */
  walls: number[]; wallMean: number;
  /** Mean number of occupied 45 deg view-azimuth sectors among views at least 15 deg off nadir. */
  sectors: number;
};
export const WALL_INCIDENCE = 70;

export function coverage(p: Project, caps: CaptureEvent[], f: Frame, maxCells = 1500): Coverage {
  const cam = CAMERAS[p.settings.camera], skip = p.areas.filter(a => a.kind === 'nocapture').map(a => toPoly(f, a));
  const regions = p.areas.filter(a => a.kind === 'region').map(a => ({ poly: toPoly(f, a), ground: regionGround(p, a).offsetM }));
  const boxes = regions.map(({ poly }) => { const x = poly.ring.map(q => q[0]), y = poly.ring.map(q => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as const; });
  const cellM = Math.max(1, Math.sqrt(boxes.reduce((s, b) => s + (b[2] - b[0]) * (b[3] - b[1]), 0) / maxCells));
  const pts: { xy: XY; ground: number }[] = [];
  regions.forEach(({ poly, ground }: { poly: Poly; ground: number }, i) => { const b = boxes[i]!; for (let x = b[0] + cellM / 2; x < b[2]; x += cellM) for (let y = b[1] + cellM / 2; y < b[3]; y += cellM) if (inPoly([x, y], poly) && !skip.some(k => inPoly([x, y], k))) pts.push({ xy: [x, y], ground }); });
  // Several photos from one position are one viewpoint.
  const groups = new Map<string, { xy: XY; h: number; caps: CaptureEvent[] }>();
  for (const c of caps) { const q = f.xy(c.at), k = `${Math.round(q[0] * 2)},${Math.round(q[1] * 2)},${Math.round(c.heightM * 2)}`; (groups.get(k) ?? groups.set(k, { xy: q, h: c.heightM, caps: [] }).get(k)!).caps.push(c); }
  const grounds = [...new Set(regions.map(r => r.ground))], views = [...groups.values()].map(g => ({ ...g, tests: grounds.map(z => g.caps.map(c => makeViewTest(cam, Math.max(0.1, g.h - z), c.headingDeg, c.pitchDeg))) }));
  const cosLim = Math.cos(rad(WALL_INCIDENCE)), dirs = Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4), Math.cos(i * Math.PI / 4)] as XY), walls = new Array<number>(8).fill(0), cells: Cell[] = []; let sectors = 0;
  for (const { xy, ground } of pts) {
    const gi = grounds.indexOf(ground), w = new Array<number>(8).fill(0); let n = 0, mask = 0;
    for (const v of views) {
      const dx = xy[0] - v.xy[0], dy = xy[1] - v.xy[1]; let seen = false;
      for (const t of v.tests[gi]!) if (t(dx, dy)) { seen = true; break; }
      if (!seen) continue;
      n++; const h = v.h - ground, L = Math.hypot(dx, dy, h);
      for (let k = 0; k < 8; k++) if (-(dx * dirs[k]![0] + dy * dirs[k]![1]) / L >= cosLim) w[k]!++;
      if (Math.hypot(dx, dy) > h * 0.268) mask |= 1 << (Math.floor((Math.atan2(-dx, -dy) + 2 * Math.PI) / (Math.PI / 4)) % 8);
    }
    cells.push({ xy, views: n }); for (let k = 0; k < 8; k++) if (w[k]! >= 3) walls[k]!++; for (let k = 0; k < 8; k++) if (mask & 1 << k) sectors++;
  }
  const N = cells.length || 1, share = (k: number) => cells.filter(c => c.views >= k).length / N;
  return { cells, cellM, share1: share(1), share3: share(3), share5: share(5), mean: cells.reduce((s, c) => s + c.views, 0) / N, walls: walls.map(x => x / N), wallMean: walls.reduce((s, x) => s + x, 0) / N / 8, sectors: sectors / N };
}

export type PassOverlap = { front: number; sideAdjacent: number; sideSameDirection: number; alternating: boolean; gsd: ReturnType<typeof gsdRange> };
/** Overlap that a pass really has, from projected footprints. Same-direction overlap uses every second line on alternating oblique routes. */
export function passOverlap(p: Project, q: PassInfo, h: number): PassOverlap | null {
  const s = p.settings, cam = CAMERAS[s.camera], fp = footprint(cam, h, s.heading === 'fixed' ? s.headingDeg : q.bearingDeg, q.pitchDeg);
  if (!fp) return null;
  const alternating = s.heading === 'course' && !s.oneWay && q.pitchDeg > -85;
  return { front: shiftOverlap(fp, q.photoSpacingM, q.bearingDeg), sideAdjacent: shiftOverlap(fp, q.lineSpacingM, q.bearingDeg + 90), sideSameDirection: shiftOverlap(fp, q.lineSpacingM * (alternating ? 2 : 1), q.bearingDeg + 90), alternating, gsd: gsdRange(cam, h, q.pitchDeg) };
}
/** Planning index 0-100 for ranking plans of the same site. It describes geometry, not reconstruction accuracy. */
export const geometryIndex = (c: Coverage, gsd: number, refGsd: number) => 100 * (0.4 * c.share5 + 0.4 * c.wallMean + 0.2 * Math.min(1, refGsd / gsd));
