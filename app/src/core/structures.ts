// Routes around, along and above one building. All distances are measured from the entered footprint.
import type { Area, Issue, MissionType, Project, Settings, StructureType, XY } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { fPx } from './camera.ts';
import { solveCapture } from './capture.ts';
import { bearing, buffer, deg, dist, norm360, rad, type Frame } from './geo.ts';
import { obstacleTop } from './heights.ts';
import { prisms, wallsOf, type Prism } from './visibility.ts';
import { option, type Item, type Line, type Option, type PassGeometry, type Pose, type PreparedPass } from './strokes.ts';

export const STRUCTURE_TYPES: StructureType[] = ['orbit', 'levels', 'perimeter', 'facade', 'roof', 'structure'];
export const isStructure = (t: MissionType): t is StructureType => (STRUCTURE_TYPES as string[]).includes(t);
/** Buildings that a structure strategy works on. */
export const structureTargets = (p: Project) => p.areas.filter(a => a.kind === 'building' && (a.overrides?.type !== undefined ? isStructure(a.overrides.type) : isStructure(p.settings.type) && (p.settings.targetId === null || p.settings.targetId === a.id)));

export type FacadeGeometry = {
  distanceM: number; gsd: number; pitch: number;
  /** Wall strip seen from height z: from z + down to z + up. */
  up: number; down: number; stepM: number; levelStepM: number; widthM: number;
};
/** What one camera position sees of a vertical wall at distance D. */
export function facadeGeometry(s: Settings, D: number): FacadeGeometry {
  const cam = CAMERAS[s.camera], f = fPx(cam), W = cam.widthPx / 2 / f, H = cam.heightPx / 2 / f, v = Math.atan(H), a = rad(s.facadePitch), lim = rad(80);
  const up = Math.tan(Math.min(lim, a + v)) * D, down = Math.tan(Math.max(-lim, a - v)) * D, nearest = D / (Math.cos(a) + H * Math.abs(Math.sin(a))), widthM = 2 * W * nearest;
  return { distanceM: D, gsd: D / Math.cos(a) / f, pitch: s.facadePitch, up, down, widthM, stepM: Math.floor(widthM * (1 - s.facadeFront) * 100) / 100, levelStepM: (up - down) * (1 - s.facadeSide) };
}
export const standoff = (s: Settings) => s.standoffM ?? s.facadeGsdCm / 100 * fPx(CAMERAS[s.camera]) * Math.cos(rad(s.facadePitch));
/** Flight heights (relative to take-off) that cover a wall from base to top, with the parts that stay uncovered. */
export function facadeLevels(s: Settings, g: FacadeGeometry, base: number, top: number, maxAlt: number) {
  const lo = base + s.lowestM, bottom = Math.max(lo, Math.min(base - g.down, maxAlt)), upper = Math.min(maxAlt, Math.max(lo, top - g.up)); let zs: number[];
  if (s.levels !== null) { const n = Math.max(1, Math.round(s.levels)), a = Math.min(bottom, upper), b = Math.max(bottom, upper); zs = n === 1 ? [(a + b) / 2] : Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)); }
  else if (bottom >= upper) zs = [Math.max(lo, Math.min(maxAlt, (bottom + upper) / 2))];
  else { const n = Math.ceil((upper - bottom) / g.levelStepM - 1e-6) + 1; zs = Array.from({ length: n }, (_, i) => bottom + (upper - bottom) * i / (n - 1)); }
  if (s.levels !== null && zs.length > 1 && Math.abs(zs[0]! - zs[zs.length - 1]!) < 0.5) zs = [zs[0]!];
  const step = zs.length > 1 ? (zs[zs.length - 1]! - zs[0]!) / (zs.length - 1) : 0;
  return { zs, uncoveredBottomM: Math.max(0, zs[0]! + g.down - base), uncoveredTopM: Math.max(0, top - (zs[zs.length - 1]! + g.up)), overlap: zs.length > 1 ? Math.max(0, 1 - step / (g.up - g.down)) : 1 };
}
const ringLength = (r: XY[]) => r.reduce((s, a, i) => s + dist(a, r[(i + 1) % r.length]!), 0);
/** Points at equal steps along a closed ring, starting `offset` metres in. */
function along(r: XY[], n: number, offset: number): XY[] {
  const L = ringLength(r), out: XY[] = []; for (let k = 0; k < n; k++) { let t = (offset + k * L / n) % L; for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!, l = dist(a, b); if (t <= l || i === r.length - 1) { const u = l ? Math.min(1, t / l) : 0; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); break; } t -= l; } } return out;
}
function nearestOn(r: XY[], q: XY): XY { let best = Infinity, out: XY = r[0]!; for (let i = 0; i < r.length; i++) { const a = r[i]!, b = r[(i + 1) % r.length]!, dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), c: XY = [a[0] + t * dx, a[1] + t * dy], d = dist(q, c); if (d < best) { best = d; out = c; } } return out; }

export type StructurePlan = { passes: PreparedPass[]; roof: { ring: XY[]; h: number; topM: number } | null; issues: Issue[] };
export function structurePlan(p: Project, f: Frame, a: Area, s: Settings, type: StructureType, planH: number): StructurePlan {
  const issues: Issue[] = [], fail = (code: string, params: Issue['params'] = {}): StructurePlan => ({ passes: [], roof: null, issues: [{ code, severity: 'error', params: { name: a.name, ...params } }] });
  const solid = prisms({ ...p, areas: [a] }, f).solids[0] as Prism | undefined; if (!solid) return fail('structure-height-unknown');
  const base = solid.baseM, top = solid.topM, D = standoff(s), need = (s.obstacleMarginM + s.horizontalUncertaintyM + 0.01) * 1.02, maxAlt = base + s.maxHeightM, g = facadeGeometry(s, D), round = (x: number) => Math.round(x * 10) / 10;
  const passes: PreparedPass[] = [], safeTop = obstacleTop(p, a).topM!;
  if (type !== 'roof' && D < need) return fail('standoff-margin', { distance: round(D), need: round(need + 0.05) });
  // `timed`: only straight facade lines follow a time trigger. A chain of waypoints takes one photo at each of them.
  const interval = (stepM: number, gsd: number, timed = false): PassGeometry => { const x = solveCapture({ s: timed ? s : { ...s, trigger: 'distance' }, cam: CAMERAS[s.camera], needM: stepM, gsd }); return { photoSpacingM: x.spacingM, maxLineSpacingM: g.levelStepM, speed: x.speed, limit: x.limit, footprint: [], solution: x }; };
  const pass = (kind: StructureType, geo: PassGeometry, options: Option[], zs: number[], pitch: number, dist_: number): PreparedPass => ({ target: a, type: kind, s, spec: { purpose: 'oblique', bearing: 0, pitch, front: s.facadeFront, side: s.facadeSide, lineSpacingM: null }, geo, lineSpacing: zs.length > 1 ? Math.abs(zs[1]! - zs[0]!) : 0, options, h: Math.max(...zs) - base, hMin: Math.min(...zs) - base, altM: Math.max(...zs), band: null, hardLo: false, minAltM: Math.min(...zs), distanceM: dist_ });
  const report = (l: ReturnType<typeof facadeLevels>) => { if (l.uncoveredBottomM > 0.3) issues.push({ code: 'facade-bottom', severity: 'warning', params: { name: a.name, height: round(l.uncoveredBottomM) } }); if (l.uncoveredTopM > 0.3) issues.push({ code: 'facade-top', severity: 'warning', params: { name: a.name, height: round(l.uncoveredTopM) } }); if (l.zs.length > 1 && l.overlap < s.facadeSide - 0.005) issues.push({ code: 'facade-level-overlap', severity: 'warning', params: { name: a.name, percent: Math.round(l.overlap * 100), want: Math.round(s.facadeSide * 100) } }); };

  if (type === 'facade') {
    const walls = wallsOf(solid).filter(w => s.facades === null || s.facades.includes(w.index)); if (!walls.length) return fail('facade-none');
    const l = facadeLevels(s, g, base, top, maxAlt), geo = interval(g.stepM, g.gsd, true), ext = g.stepM; report(l);
    const stack = (w: typeof walls[number], flip: boolean, down: boolean): Line[] => (down ? [...l.zs].reverse() : l.zs).map((z, k) => {
      const u: XY = [(w.b[0] - w.a[0]) / w.lengthM, (w.b[1] - w.a[1]) / w.lengthM], P = (q: XY, e: number): XY => [q[0] + w.normal[0] * D + u[0] * e, q[1] + w.normal[1] * D + u[1] * e], ends: [XY, XY] = [P(w.a, -ext), P(w.b, ext)], [A, B] = (k % 2 > 0) !== flip ? [ends[1], ends[0]] : ends;
      return { kind: 'line', a: A, b: B, course: bearing(A, B), hdg: norm360(w.facingDeg + 180), pitch: s.facadePitch, cycle: null, geo, altM: z, shift: false, slackM: ext };
    });
    const options: Option[] = []; for (let k = 0; k < walls.length; k++) for (const flip of [false, true]) { const order = [...walls.slice(k), ...walls.slice(0, k)]; if (flip) order.reverse(); let up = false; options.push(option(order.flatMap(w => { const x = stack(w, flip, up); if (l.zs.length % 2) up = !up; return x; }))); }
    passes.push(pass('facade', geo, options, l.zs, s.facadePitch, D));
  }
  if (type === 'perimeter' || type === 'structure') {
    const ring = buffer(solid.poly, D - 0.01).ring, l = facadeLevels(s, g, base, top, maxAlt), geo = interval(g.stepM, g.gsd), n = Math.max(6, Math.ceil(ringLength(ring) / g.stepM)); report(l);
    const far = wallsOf(solid).filter(w => { const m: XY = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; return dist(nearestOn(ring, m), m) > 1.5 * D; }).length; if (far) issues.push({ code: 'walls-far', severity: 'warning', params: { name: a.name, count: far } });
    passes.push(pass('perimeter', geo, rings(n, l.zs, (k, off) => { const q = along(ring, n, off)[k]!; return { q, hdg: bearing(q, nearestOn(solid.poly.ring, q)), pitch: s.facadePitch }; }, ringLength(ring), geo), l.zs, s.facadePitch, D));
  }
  if (type === 'orbit' || type === 'levels') {
    const [x0, y0, x1, y1] = solid.box, c: XY = [(x0 + x1) / 2, (y0 + y1) / 2], R = Math.max(...solid.poly.ring.map(q => dist(q, c))) + D, mid = (base + top) / 2, clampZ = (z: number) => Math.max(base + s.lowestM, Math.min(maxAlt, z));
    const high = clampZ(mid + R * Math.tan(rad(Math.min(80, Math.abs(s.obliquePitch))))), low = clampZ(Math.max(mid, base + s.lowestM)), count = type === 'orbit' ? 1 : Math.max(2, Math.round(s.levels ?? 3)), zs = count === 1 ? [high] : Array.from({ length: count }, (_, i) => low + (high - low) * i / (count - 1));
    const step = Math.min(rad(15), g.stepM / R), n = Math.max(8, Math.ceil(2 * Math.PI / step)), geo = interval(Math.floor(2 * R * Math.sin(Math.PI / n) * 100) / 100, g.gsd);
    if (clampZ(1e9) - 0.1 < high && Math.abs(deg(Math.atan2(high - mid, R))) < Math.abs(s.obliquePitch) - 3) issues.push({ code: 'orbit-flatter', severity: 'info', params: { name: a.name, pitch: Math.round(-deg(Math.atan2(high - mid, R))), want: s.obliquePitch } });
    passes.push(pass(type, geo, rings(n, zs, (k, off) => { const t = 2 * Math.PI * k / n + off / R, q: XY = [c[0] + R * Math.sin(t), c[1] + R * Math.cos(t)]; return { q, hdg: bearing(q, c), pitch: 0 }; }, 2 * Math.PI * R, geo, z => Math.max(-90, Math.min(0, -deg(Math.atan2(z - mid, R))))), zs, Math.round(-deg(Math.atan2(zs[zs.length - 1]! - mid, R))), D));
  }
  let roof: StructurePlan['roof'] = null;
  if (type === 'roof' || type === 'structure') { const least = safeTop - top + s.obstacleMarginM + 0.1, h = s.roofHeightM ?? Math.max(least, planH - (top - base)); if (h < least) return fail('roof-margin', { height: round(h), need: round(least + 0.05) }); roof = { ring: buffer(solid.poly, 2).ring, h, topM: top }; }
  return { passes, roof, issues };
}
/** Closed rings on several levels, flown as one spiral. Options differ in start point and direction. */
function rings(n: number, zs: number[], pose: (k: number, offset: number) => { q: XY; hdg: number; pitch: number }, length: number, geo: PassGeometry, pitchAt?: (z: number) => number): Option[] {
  const out: Option[] = [];
  for (let start = 0; start < 8; start++) for (const dir of [1, -1]) for (const down of zs.length > 1 ? [false, true] : [false]) {
    const poses: Pose[] = [], base = Array.from({ length: n }, (_, k) => pose(k, 0)), k0 = Math.round(start * n / 8);
    (down ? [...zs].reverse() : zs).forEach(z => { for (let k = 0; k < n; k++) { const x = base[(((k0 + dir * k) % n) + n) % n]!; poses.push({ q: x.q, hdg: x.hdg, pitch: pitchAt ? Math.round(pitchAt(z) * 10) / 10 : x.pitch, altM: z }); } });
    out.push(option([{ kind: 'chain', poses, geo } satisfies Item]));
  }
  void length; return out;
}
