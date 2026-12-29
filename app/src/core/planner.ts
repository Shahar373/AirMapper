import type { Area, CapturePurpose, CaptureEvent, Issue, Mission, PassInfo, Project, Settings, Waypoint, XY } from './types.ts';
import { CAMERAS, MAVIC_AIR_2 } from './defaults.ts';
import { cameraAxes, centreOffset, footprint, fPx, heightForGsd, nadirGsd, spacingFor } from './camera.ts';
import { bearing, buffer, dist, inPoly, insideParts, localFrame, norm360, rad, type Frame, type Poly } from './geo.ts';
import { barriers, blocked, cornerEnvelope, detour, envelopeBlocked, toPoly, type Barrier } from './avoid.ts';
import { RATES } from './energy.ts';
import { elevation } from './elevation.ts';
import { predictCaptures } from './execution.ts';
import { follow, type Band, type Knot } from './follow.ts';
import { regionGround } from './heights.ts';
import { exposureWindow, GIMBAL_LEG_M, holdLengths, solveCapture } from './capture.ts';
import { gimbalBlurPx, isConstant, maxGap, patternCycles } from './pattern.ts';
import { pitchAt } from './schedule.ts';
import { isStructure, structurePlan, structureTargets } from './structures.ts';
import { option, type Chain, type Item, type Line, type Option, type PassGeometry, type PassSpec, type PreparedPass } from './strokes.ts';
import { hidden, prisms, wallSamples, wallsOf } from './visibility.ts';
import { simulate } from './simulate.ts';
import { FACADE_INCIDENCE, MIN_CENTRES, WALL_GSD_RATIO } from './suitability.ts';

export const planHeight = (s: Settings) => s.planBy === 'gsd' ? heightForGsd(CAMERAS[s.camera], s.gsdCm / 100) : s.heightM;
export const isGrid = (t: Settings['type']) => t !== 'manual';

export function projectFrame(p: Project): Frame {
  return localFrame(p.takeoff?.at ?? p.areas.find(a => a.kind === 'region')?.ring[0] ?? p.mission?.waypoints[0]?.at ?? p.areas[0]?.ring[0] ?? p.pois[0]?.at ?? { lat: 0, lon: 0 });
}
/** Everything the generated geometry depends on. */
export const settingsKey = (p: Project) => JSON.stringify([p.settings, p.takeoff, p.terrain.map(l => [l.id, l.role, l.reference, l.datum]), p.areas.map(({ name: _n, ...a }) => a), p.battery.windSpeed, p.battery.windFromDeg]);

export type { PassGeometry, PassSpec } from './strokes.ts';
/** Settings of one region or building: the project settings with its own changes. */
export const settingsOf = (p: Project, a: Area): Settings => a.overrides ? { ...p.settings, ...a.overrides } : p.settings;
const NADIR = -85;
/** The acquisition geometry behind each strategy name. */
export function passSpecs(s: Settings, b: number): PassSpec[] {
  const base = { front: s.frontOverlap, side: s.sideOverlap, lineSpacingM: null }, nadir: PassSpec = { purpose: 'nadir', bearing: b, pitch: -90, ...base };
  const kind = (pitch: number): CapturePurpose => pitch <= NADIR ? 'nadir' : 'oblique', cycles = patternCycles(s);
  if (cycles) { const main = mainPitch(cycles); return [{ purpose: kind(main), bearing: b, pitch: main, ...base, cycles, obliqueFront: s.sparseFrontOverlap }]; }
  if (s.type === 'nadir' || s.type === 'corridor') return [nadir];
  if (s.type === 'oblique') return [{ purpose: kind(s.obliquePitch), bearing: b, pitch: s.obliquePitch, ...base }];
  if (s.type === 'double') return [b, b + 90].map(x => ({ purpose: kind(s.doublePitch), bearing: norm360(x), pitch: s.doublePitch, ...base }));
  if (s.type === 'multiangle') { const main = Math.min(...s.stopPitches), down = s.stopPitches.filter(x => x <= NADIR).map(pitch => ({ pitch, yaw: 0 })), tilted = s.stopPitches.filter(x => x > NADIR), views = [...down, ...s.stopYaws.flatMap((yaw, k) => (k % 2 ? [...tilted].reverse() : tilted).map(pitch => ({ pitch, yaw })))]; /* fewest gimbal and yaw movements */ return [{ purpose: kind(main), bearing: b, pitch: main, ...base, views }]; }
  const crossing = (x: number): PassSpec => ({ purpose: 'oblique', bearing: norm360(x), pitch: s.sparsePitch, front: s.sparseFrontOverlap, side: null, lineSpacingM: s.sparseLineSpacingM });
  if (s.type === 'sparse') return [nadir, crossing(b + 90)];
  if (s.type === 'selective' || s.type === 'adaptive') return [nadir, { ...crossing(b), near: true }, { ...crossing(b + 90), near: true }];
  return [];
}
/** The pitch that has to meet the requested overlap: nadir when the pattern has it, otherwise the first one. */
export const mainPitch = (cycles: number[][]) => { const all = cycles.flat(), n = all.filter(x => x <= NADIR); return n.length ? Math.min(...n) : all[0]!; };
/** Spacing and speed from the projected footprint. Used by the generator and by the validation messages. */
export function passGeometry(s: Settings, spec: PassSpec, h: number, line = 0): PassGeometry | null {
  const cam = CAMERAS[s.camera], hdg = s.heading === 'fixed' ? s.headingDeg : spec.bearing, fp = footprint(cam, h, hdg, spec.pitch), c = spec.cycles?.[line % spec.cycles.length];
  if (!fp) return null;
  let need = spacingFor(fp, spec.front, spec.bearing), rows = 1;
  if (c) {
    need = Infinity; for (const pt of new Set(c)) { const q = footprint(cam, h, hdg, pt); if (!q) return null; need = Math.min(need, spacingFor(q, pt === spec.pitch ? spec.front : spec.obliqueFront ?? spec.front, spec.bearing) / maxGap(c, pt)); }
    rows = maxGap(spec.cycles!.map(x => x.includes(spec.pitch) ? 1 : 0), 1);
  }
  const x = solveCapture({ s, cam, needM: spec.photoSpacingM ?? need, gsd: nadirGsd(cam, h), cycle: c ?? null });
  return { photoSpacingM: x.spacingM, maxLineSpacingM: spec.lineSpacingM ?? spacingFor(fp, spec.side!, spec.bearing + 90) / rows, speed: x.speed, limit: x.limit, footprint: fp, solution: x };
}

type Interval = [number, number];
const merge = (xs: Interval[]): Interval[] => {
  const out: Interval[] = [];
  for (const [a, b] of xs.sort((p, q) => p[0] - q[0])) { const l = out[out.length - 1]; if (l && a <= l[1] + 1e-6) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out;
};
function scan(p: Poly, v: number): Interval[] {
  const xs: number[] = [];
  for (const r of [p.ring, ...p.holes]) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j]!, b = r[i]!;
    if ((a[1] > v) !== (b[1] > v)) xs.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
  }
  xs.sort((a, b) => a - b);
  return Array.from({ length: Math.floor(xs.length / 2) }, (_, i) => [xs[2 * i]!, xs[2 * i + 1]!]);
}
/** Along-line extent of the polygon within the strip that one flight line is responsible for. */
function stripIntervals(p: Poly, v0: number, v1: number): Interval[] {
  const vs = new Set<number>(); for (let k = 0; k <= 8; k++) vs.add(v0 + (v1 - v0) * k / 8);
  for (const r of [p.ring, ...p.holes]) for (const q of r) if (q[1] >= v0 && q[1] <= v1) { vs.add(q[1] - 1e-6); vs.add(q[1] + 1e-6); }
  return merge([...vs].flatMap(v => scan(p, v)));
}
type Row = { v: number; i: number; ints: Interval[] };
type Leg = { v: number; i: number; a: number; b: number; dir: 1 | -1 };

/** Order of lines. `cells` finishes one side of a concave area before moving to the other; otherwise lines are swept through gaps. */
function order(lines: Row[], flipV: boolean, flipU: boolean, cells: boolean, oneWay: boolean): Leg[] {
  const ls = flipV ? [...lines].reverse() : lines, first: 1 | -1 = flipU ? -1 : 1;
  if (!cells) {
    let dir = first; const out: Leg[] = [];
    for (const l of ls) { const xs = dir > 0 ? l.ints : [...l.ints].reverse(); for (const [a, b] of xs) out.push({ v: l.v, i: l.i, a, b, dir }); if (!oneWay && xs.length) dir = -dir as 1 | -1; }
    return out;
  }
  const groups: { v: number; i: number; a: number; b: number }[][] = []; let open: { v: number; i: number; a: number; b: number }[][] = [];
  for (const l of ls) {
    const next: typeof open = [];
    for (const [a, b] of l.ints) {
      const prev = open.filter(g => { const e = g[g.length - 1]!; return e.a < b && e.b > a; });
      const siblings = prev.length === 1 ? l.ints.filter(([c, d]) => { const e = prev[0]![prev[0]!.length - 1]!; return e.a < d && e.b > c; }).length : 0;
      const g = prev.length === 1 && siblings === 1 ? prev[0]! : (groups.push([]), groups[groups.length - 1]!);
      g.push({ v: l.v, i: l.i, a, b }); next.push(g);
    }
    open = next;
  }
  const out: Leg[] = [], left = [...groups]; let at: XY | null = null;
  while (left.length) {
    let bi = 0, bRev = false, bDir: 1 | -1 = first, best = Infinity;
    left.forEach((g, i) => { for (const rev of at ? [false, true] : [false]) for (const d of (at && !oneWay ? [1, -1] : [first]) as (1 | -1)[]) { const s = rev ? g[g.length - 1]! : g[0]!, c = at ? dist(at, [d > 0 ? s.a : s.b, s.v]) : i; if (c < best) { best = c; bi = i; bRev = rev; bDir = d; } } });
    const g = left.splice(bi, 1)[0]!; let dir = bDir;
    for (const l of bRev ? [...g].reverse() : g) { out.push({ ...l, dir }); at = [dir > 0 ? l.b : l.a, l.v]; if (!oneWay) dir = -dir as 1 | -1; }
  }
  return out;
}
const legEnds = (l: Leg): [XY, XY] => l.dir > 0 ? [[l.a, l.v], [l.b, l.v]] : [[l.b, l.v], [l.a, l.v]];
const pathLength = (ls: Leg[]) => ls.reduce((s, l, i) => { const [p, q] = legEnds(l); return s + dist(p, q) + (i ? dist(legEnds(ls[i - 1]!)[1], p) : 0); }, 0);

export type HeightPlan = {
  /** Upper planned height above the reference surface and the smallest height the overlap has to work at. */
  h: number; hMin: number; altM: number; minAltM: number; band: ((q: XY) => Band | null) | null; hardLo: boolean; problem?: Issue;
};
/** Turns the altitude mode into heights for one area. Overlap is always planned for the smallest height above ground. */
export function heightPlan(p: Project, f: Frame, a: Area, s: Settings, pitches: number[], level?: { h: number; topM: number }): HeightPlan {
  const g = regionGround(p, a), e = elevation(p, f), relief = g.maxM - g.minM, r1 = (x: number) => Math.round(x * 10) / 10, T = Math.max(0.5, s.terrainToleranceM);
  const bad = (h: number, low: number): Issue | undefined => low < 8 ? { code: 'relief-too-large', severity: 'error', params: { name: a.name, relief: r1(relief), height: r1(h), low: r1(low) } } : undefined;
  if (level) return { h: level.h, hMin: level.h, altM: level.topM + level.h, minAltM: level.topM + level.h, band: null, hardLo: false };
  let h = planHeight(s); const mode = s.altitudeMode;
  // Level flight also crosses the ground around the area: run-ups, margins and the offset of oblique lines.
  let low = g.minM; if (mode === 'region' && e.hasTerrain) { const m = s.marginM + s.turnM + 2 + Math.max(0, ...pitches.map(x => centreOffset(h, x))), r = buffer(toPoly(f, a), m).ring; r.forEach((q, i) => { const n = r[(i + 1) % r.length]!, k = Math.max(1, Math.ceil(dist(q, n) / 8)); for (let j = 0; j < k; j++) { const x = e.ground([q[0] + (n[0] - q[0]) * j / k, q[1] + (n[1] - q[1]) * j / k]); if (x.known) low = Math.min(low, x.zM); } }); }
  if (mode === 'gsd') h = s.gsdCm / 100 * fPx(CAMERAS[s.camera]) * Math.min(...pitches.map(x => Math.sin(rad(-x))));
  if (mode === 'takeoff') return { h: h - g.minM, hMin: h - g.maxM, altM: h, minAltM: h, band: null, hardLo: false, ...(bad(h, h - g.maxM) ? { problem: bad(h, h - g.maxM)! } : {}) };
  if (mode === 'profile') {
    if (!s.profile.length) return { h, hMin: h, altM: h, minAltM: h, band: null, hardLo: false, problem: { code: 'profile-empty', severity: 'error' } };
    const lo = Math.min(...s.profile.map(x => x.heightM)), hi = Math.max(...s.profile.map(x => x.heightM)), pr = bad(lo, lo - g.maxM); return { h: hi - g.minM, hMin: lo - g.maxM, altM: lo, minAltM: lo, band: null, hardLo: false, ...(pr ? { problem: pr } : {}) };
  }
  if (mode === 'surface' && !e.hasSurface) return { h, hMin: h, altM: h, minAltM: h, band: null, hardLo: false, problem: { code: 'surface-missing', severity: 'error' } };
  if (mode !== 'region' && e.hasTerrain) {
    const pr = bad(h, h - 2 * T), ringMax = (q: XY) => { let z = e.surface(q); for (let k = 0; k < 8; k++) { const y = e.surface([q[0] + 8 * Math.sin(k * Math.PI / 4), q[1] + 8 * Math.cos(k * Math.PI / 4)]); if (y !== null) z = Math.max(z ?? -Infinity, y); } return z; };
    const at = (q: XY): number | null => { if (mode === 'surface') return ringMax(q); const x = e.ground(q); return x.known ? x.zM : null; };
    return { h, hMin: h - 2 * T, altM: g.maxM + h - T, minAltM: g.minM + h - 2 * T, hardLo: mode === 'surface', band: q => { const z = at(q); return z === null ? null : { lo: z + h - 2 * T, hi: z + h, z: z + h - T }; }, ...(pr ? { problem: pr } : {}) };
  }
  const all = g.maxM - low, base = g.offsetM - g.minM + low, pr = bad(h, h - all); return { h, hMin: h - all, altM: h + base, minAltM: h + base, band: null, hardLo: false, ...(pr ? { problem: pr } : {}) };
}

const axes = (b: number) => { const u: XY = [Math.sin(rad(b)), Math.cos(rad(b))], w: XY = [u[1], -u[0]]; return { uv: (q: XY): XY => [q[0] * u[0] + q[1] * u[1], q[0] * w[0] + q[1] * w[1]], toXY: (q: XY): XY => [q[0] * u[0] + q[1] * w[0], q[0] * u[1] + q[1] * w[1]] }; };
function rowsOf(p: Project, f: Frame, target: Poly, s: Settings, spec: PassSpec, geo: PassGeometry, near: Poly[] | null) {
  const { uv, toXY } = axes(spec.bearing), conv = (a: Poly): Poly => ({ ring: a.ring.map(uv), holes: a.holes.map(x => x.map(uv)) }), poly = conv(target), skip = p.areas.filter(a => a.kind === 'nocapture').map(a => conv(toPoly(f, a))), close = near?.map(conv);
  const vs = poly.ring.map(q => q[1]), v0 = Math.min(...vs) - s.marginM, v1 = Math.max(...vs) + s.marginM, W = v1 - v0, n = Math.max(1, Math.ceil(W / geo.maxLineSpacingM - 1e-6)) + 1, sp = W / (n - 1), rows: Row[] = [];
  for (let i = 0; i < n; i++) {
    const v = v0 + i * sp, inside = Math.min(Math.max(v, v0 + s.marginM), v1 - s.marginM), from = Math.min(v - sp / 2, inside - 0.01), to = Math.max(v + sp / 2, inside + 0.01);
    let ints = stripIntervals(poly, from, to).map(([a, b]) => [a - s.marginM, b + s.marginM] as Interval);
    ints = merge(ints);
    if (close) { const c = merge(close.flatMap(k => stripIntervals(k, from, to))); ints = ints.flatMap(([a, b]) => c.flatMap(([x, y]) => Math.min(b, y) - Math.max(a, x) > 0.5 ? [[Math.max(a, x), Math.min(b, y)] as Interval] : [])); }
    for (const k of skip) ints = ints.flatMap(([a, b]) => { const cut = insideParts([a, v], [b, v], k); let t = 0; const out: Interval[] = []; for (const [x, y] of [...cut, [1, 1] as Interval]) { if (x - t > 1e-6) out.push([a + t * (b - a), a + x * (b - a)]); t = y; } return out; });
    rows.push({ v, i, ints });
  }
  return { rows, spacing: sp, toXY };
}
type Job = { target: Area; s: Settings; type: Settings['type']; poly: Poly; level?: { h: number; topM: number } };
/** Surroundings of the buildings that touch a region. */
const nearTargets = (p: Project, f: Frame, region: Poly, s: Settings) => prisms(p, f).solids.filter(o => o.kind === 'building' && (s.targetId === null || s.targetId === o.id)).map(o => buffer(o.poly, s.selectiveBufferM)).filter(b => b.ring.some(q => inPoly(q, region)) || region.ring.some(q => inPoly(q, b)));

function gridPass(p: Project, f: Frame, job: Job, spec: PassSpec, hp: HeightPlan): PreparedPass | null {
  const { s, target } = job, geo = passGeometry(s, spec, hp.hMin); if (!geo) return null;
  const { rows, spacing, toXY } = rowsOf(p, f, job.poly, s, spec, geo, spec.near ? nearTargets(p, f, job.poly, s) : null), corners = s.entry === 'auto' ? [0, 1, 2, 3] : [s.entry], geos = spec.cycles?.map((_, i) => passGeometry(s, spec, hp.hMin, i)!) ?? [geo];
  const line = (l: Leg): Line => { const [a, b] = legEnds(l), course = norm360(spec.bearing + (l.dir < 0 ? 180 : 0)), cycle = spec.cycles?.[l.i % spec.cycles.length] ?? null, pitch = cycle && isConstant(cycle) ? cycle[0]! : spec.pitch; return { kind: 'line', a: toXY(a), b: toXY(b), course, hdg: s.heading === 'fixed' ? s.headingDeg : course, pitch, cycle: cycle && !isConstant(cycle) ? cycle : null, geo: geos[l.i % geos.length]!, altM: null, shift: true, slackM: 0 }; };
  const options = corners.map(c => { const o = [false, true].map(cells => order(rows, (c & 1) > 0, (c & 2) > 0, cells, s.oneWay)); return option((pathLength(o[1]!) < pathLength(o[0]!) - 1 ? o[1]! : o[0]!).map(line)); });
  return { target, type: job.type, s, spec, geo, lineSpacing: spacing, options, h: hp.h, hMin: hp.hMin, altM: hp.altM, band: hp.band, hardLo: hp.hardLo, minAltM: hp.minAltM };
}
/** Pieces of a segment outside a polygon. */
function outsideParts(a: XY, b: XY, k: Poly): [XY, XY][] { const at = (t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], L = dist(a, b), out: [XY, XY][] = []; let t = 0; for (const [x, y] of [...insideParts(a, b, k), [1, 1] as Interval]) { if ((x - t) * L > 1) out.push([at(t), at(x)]); t = y; } return out; }
/** Photo lines parallel to a centreline. The number of lines follows from the width, the footprint and the minimum number of lines. */
function corridorPass(p: Project, f: Frame, job: Job, hp: HeightPlan): PreparedPass | null {
  const { s, target } = job, c = target.corridor!, spec = passSpecs(s, 0)[0]!, geo = passGeometry(s, spec, hp.hMin); if (!geo) return null;
  const raw = c.line.map(q => f.xy(q)), keep = raw.map((q, i) => i === 0 || dist(q, raw[i - 1]!) > 0.5), pts = raw.filter((_, i) => keep[i]), wid = (c.widths ?? raw.map(() => c.widthM)).filter((_, i) => keep[i]); if (pts.length < 2) return null;
  const W = Math.max(...wid), xs = geo.footprint.map(q => q[0]), across = Math.max(...xs) - Math.min(...xs), sp = geo.maxLineSpacingM; let n = Math.max(1, Math.round(s.corridorMinLines));
  while (n < 200 && (n - 1) * Math.min(sp, n > 1 ? W / (n - 1) : sp) + across * 0.9 < W) n++;
  const spread = n > 1 ? Math.min(W, (n - 1) * sp) : 0;
  const skip = p.areas.filter(a => a.kind === 'nocapture').map(a => toPoly(f, a));
  const side = (k: number): XY[] => { const o = n > 1 ? (k / (n - 1) - 0.5) * spread : 0; return pts.map((q, i) => { const p0 = pts[i - 1], p1 = pts[i + 1], u = (a: XY, b: XY): XY => { const L = dist(a, b); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; }, a = p0 ? u(p0, q) : u(q, p1!), b = p1 ? u(q, p1) : a, m: XY = [a[1] + b[1], -(a[0] + b[0])], L = Math.hypot(...m) || 1, cos = Math.max(0.35, (m[0] * a[1] - m[1] * a[0]) / L), w = o * (wid[i]! / W) / cos; return [q[0] + m[0] / L * w, q[1] + m[1] / L * w]; }); };
  const line = (r: XY[], rev: boolean): Item[] => { const q = rev ? [...r].reverse() : [...r]; const ext = (i: number, j: number, m: number): XY => { const L = dist(q[i]!, q[j]!) || 1; return [q[i]![0] + (q[i]![0] - q[j]![0]) / L * m, q[i]![1] + (q[i]![1] - q[j]![1]) / L * m]; }, e = q.map((x, i) => i === 0 ? ext(0, 1, s.marginM) : i === q.length - 1 ? ext(i, i - 1, s.marginM) : x); return e.slice(1).flatMap((b, i): Item[] => { const a = e[i]!; if (dist(a, b) < 1) return []; const course = bearing(a, b); let free: [XY, XY][] = [[a, b]]; for (const k of skip) free = free.flatMap(([x, y]) => outsideParts(x, y, k)); return free.map(([a, b]): Item => ({ kind: 'line', a, b, course, hdg: s.heading === 'fixed' ? s.headingDeg : course, pitch: spec.pitch, cycle: null, geo, altM: null, shift: true, slackM: 0 })); }); };
  const lines = Array.from({ length: n }, (_, k) => side(k)), options = [0, 1, 2, 3].map(c4 => option((c4 & 1 ? [...lines].reverse() : lines).flatMap((l, i) => line(l, !s.oneWay && i % 2 > 0 !== (c4 & 2) > 0 || s.oneWay && (c4 & 2) > 0))));
  return { target, type: 'corridor', s, spec, geo, lineSpacing: n > 1 ? spread / (n - 1) : 0, options, h: hp.h, hMin: hp.hMin, altM: hp.altM, band: hp.band, hardLo: hp.hardLo, minAltM: hp.minAltM };
}
/**
 * Oblique lines near buildings, chosen one after another. A line is added while it shows wall samples that fewer than three positions have
 * seen well, best gain per metre first. "Well" uses the limits of the suitability estimate: view angle and pixel size, not visibility alone. It stops at the requested share. Ground coverage never depends on it: the nadir grid stays complete.
 */
function adaptivePass(p: Project, f: Frame, job: Job, specs: PassSpec[], hp: HeightPlan, nadir: PreparedPass): PreparedPass | null {
  const { s } = job, all = prisms(p, f).solids, own = all.filter(o => o.kind === 'building' && (s.targetId === null || s.targetId === o.id) && (o.poly.ring.some(q => inPoly(q, job.poly)))), samples = wallSamples(own.flatMap(wallsOf), 3, 1200); if (!samples.length) return null;
  const cam = CAMERAS[s.camera], F0 = fPx(cam), Wx = cam.widthPx / 2 / F0, Hy = cam.heightPx / 2 / F0, seen = new Uint8Array(samples.length), NEED = MIN_CENTRES, maxGsd = WALL_GSD_RATIO * nadirGsd(cam, hp.h) * 100;
  const look = (q: XY, hdg: number, pitch: number): number[] => { const g = elevation(p, f).ground(q), z = hp.band ? g.zM + hp.h : hp.altM, A = cameraAxes(hdg, pitch), out: number[] = []; samples.forEach((w, i) => { const dx = w.at[0] - q[0], dy = w.at[1] - q[1], dz = w.at[2] - z, D = dx * A.f[0] + dy * A.f[1] + dz * A.f[2]; if (D <= 0 || D > 2.5 * hp.h || Math.abs(dx * A.r[0] + dy * A.r[1]) > Wx * D || Math.abs(dx * A.d[0] + dy * A.d[1] + dz * A.d[2]) > Hy * D) return; const L = Math.hypot(dx, dy, dz); const cos = -(dx * w.normal[0] + dy * w.normal[1]) / L; if (cos < Math.cos(rad(FACADE_INCIDENCE)) || D / F0 * 100 / cos > maxGsd || hidden(w.at, [q[0], q[1], z], all)) return; out.push(i); }); return out; };
  const photos = (l: Line): XY[] => { const L = dist(l.a, l.b), n = Math.max(1, Math.ceil(L / l.geo.photoSpacingM)), c = centreOffset(hp.h, l.pitch); return Array.from({ length: n + 1 }, (_, i): XY => { const t = (i * l.geo.photoSpacingM - (n * l.geo.photoSpacingM - L) / 2) / (L || 1); return [l.a[0] + (l.b[0] - l.a[0]) * t - c * Math.sin(rad(l.hdg)), l.a[1] + (l.b[1] - l.a[1]) * t - c * Math.cos(rad(l.hdg))]; }); };
  const add = (hits: number[][]) => { for (const h of hits) for (const i of h) if (seen[i]! < 250) seen[i]!++; };
  for (const it of nadir.options[0]!.items) if (it.kind === 'line') add(photos(it).map(q => look(q, it.hdg, it.pitch)));
  const cand = specs.flatMap(spec => { const g = gridPass(p, f, { ...job, s: { ...s, entry: 0 } }, spec, hp); return g ? g.options[0]!.items.flatMap(it => it.kind === 'line' ? [0, 180].map(d => { const l: Line = { ...it, hdg: norm360(spec.bearing + d) }; return { l, hits: photos(l).map(q => look(q, l.hdg, l.pitch)) }; }) : []) : []; });
  const share = () => { let n = 0; for (const x of seen) if (x >= NEED) n++; return n / samples.length; }, chosen: Line[] = [];
  while (share() < s.facadeTarget && cand.length) {
    let bi = -1, bg = 0; cand.forEach((c, i) => { const add_ = new Map<number, number>(); for (const h of c.hits) for (const k of h) add_.set(k, (add_.get(k) ?? 0) + 1); let g = 0; for (const [k, n] of add_) g += Math.min(n, Math.max(0, NEED - seen[k]!)); g /= dist(c.l.a, c.l.b) + 30; if (g > bg) { bg = g; bi = i; } });
    if (bi < 0) break; const c = cand.splice(bi, 1)[0]!; chosen.push(c.l); add(c.hits);
  }
  const spec = specs[0]!, geo = passGeometry(s, spec, hp.hMin)!;
  // Nearest line next, flown in either direction with the heading that the photos need.
  const tour = (at: XY): Option => { const left = [...chosen], items: Item[] = []; while (left.length) { let bi = 0, rev = false, b = Infinity; left.forEach((l, i) => { for (const r of [false, true]) { const d = dist(at, r ? l.b : l.a); if (d < b) { b = d; bi = i; rev = r; } } }); const l = left.splice(bi, 1)[0]!, x: Line = rev ? { ...l, a: l.b, b: l.a, course: norm360(l.course + 180) } : l; items.push(x); at = x.b; } return option(items); };
  const box = own.reduce((b, o) => [Math.min(b[0]!, o.box[0]), Math.min(b[1]!, o.box[1]), Math.max(b[2]!, o.box[2]), Math.max(b[3]!, o.box[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  return { target: job.target, type: 'adaptive', s, spec, geo, lineSpacing: geo.maxLineSpacingM, options: chosen.length ? ([[0, 1], [2, 1], [0, 3], [2, 3]] as const).map(([i, j]) => tour([box[i]!, box[j]!])) : [option([])], h: hp.h, hMin: hp.hMin, altM: hp.altM, band: hp.band, hardLo: hp.hardLo, minAltM: hp.minAltM, share: share() };
}
/** Picks the order of areas and one entry option per pass with the shortest total transit. Areas with a lower priority number come first. */
function sequence(passes: PreparedPass[][], rank: number[], home: XY | null): { pass: PreparedPass; items: Item[] }[] {
  const perms = (n: number): number[][] => n <= 1 ? [[...Array(n).keys()]] : perms(n - 1).flatMap(q => Array.from({ length: n }, (_, i) => [...q.slice(0, i), n - 1, ...q.slice(i)]));
  let orders: number[][];
  if (passes.length <= 5) orders = perms(passes.length).filter(o => o.every((x, i) => !i || rank[o[i - 1]!]! <= rank[x]!));
  else {                                      // nearest neighbour for many areas
    const c = passes.map(ps => ps[0]?.options[0]?.start ?? [0, 0] as XY), left = c.map((_, i) => i), o: number[] = []; let at = home ?? c[0]!;
    while (left.length) { left.sort((a, b) => rank[a]! - rank[b]! || dist(at, c[a]!) - dist(at, c[b]!)); const i = left.shift()!; o.push(i); at = c[i]!; }
    orders = [o];
  }
  let best: { pass: PreparedPass; items: Item[] }[] = [], cost = Infinity;
  for (const o of orders) {
    const seq = o.flatMap(i => passes[i]!).filter(x => x.options.some(q => q.items.length)); let states: { c: number; at: XY | null; path: number[] }[] = [{ c: 0, at: home, path: [] }];
    for (const ps of seq) states = ps.options.map((q, k) => {
      const from = states.reduce((m, st) => st.c + (st.at ? dist(st.at, q.start) : 0) < m.c + (m.at ? dist(m.at, q.start) : 0) ? st : m);
      return { c: from.c + (from.at ? dist(from.at, q.start) : 0) + q.length, at: q.end, path: [...from.path, k] };
    });
    const end = states.reduce((m, st) => st.c + (home && st.at ? dist(st.at, home) : 0) < m.c + (home && m.at ? dist(m.at, home) : 0) ? st : m), c = end.c + (home && end.at ? dist(end.at, home) : 0);
    if (c < cost) { cost = c; best = seq.map((ps, i) => ({ pass: ps, items: ps.options[end.path[i]!]!.items })); }
  }
  return best;
}

/** Flight on the line behind the last photo: until it has been read out, and long enough for a leg that Litchi accepts. */
const overrun = (n: number, d: number, speed: number, s: Settings) => Math.max(Math.min(1, 0.3 * d), Math.min(MIN_LEG_M, 0.6 * d), Math.min(THROUGH * d, speed * exposureWindow(s)), n === 0 ? MIN_LEG_M : Math.min(MIN_LEG_M - n * d, THROUGH * d));
type Run = { start: XY; n: number; d: number; dir: XY; needM: number };
/** Turns one target line into photo runs: shifts oblique lines back so image centres fall on the target, then removes blocked parts. */
function makeRuns(pp: PreparedPass, l: Line, bs: Barrier[]): { runs: Run[]; lostM: number } {
  const c = l.shift ? centreOffset((pp.h + pp.hMin) / 2, l.pitch) : 0, shift: XY = [-c * Math.sin(rad(l.hdg)), -c * Math.cos(rad(l.hdg))], p: XY = [l.a[0] + shift[0], l.a[1] + shift[1]], q: XY = [l.b[0] + shift[0], l.b[1] + shift[1]];
  const dir: XY = [Math.sin(rad(l.course)), Math.cos(rad(l.course))], at = (o: XY, t: number): XY => [o[0] + dir[0] * t, o[1] + dir[1] * t], d = l.geo.photoSpacingM, L = dist(p, q);
  const n = Math.ceil(L / d - 1e-6), ext = (n * d - L) / 2, S = at(p, -ext), E = at(S, n * d), tail = Math.max(1, overrun(n, d, l.geo.speed, pp.s));
  if (!blocked(at(S, -0.5), at(E, tail + 0.1), bs)) return { runs: [{ start: S, n, d, dir, needM: L }], lostM: 0 };
  let free: Interval[] = [[0, L]];
  for (const b of bs) free = free.flatMap(([a, z]) => { const A = at(p, a), Z = at(p, z), cut = z - a < 1e-6 ? [] : insideParts(A, Z, b.zone); let t = 0; const out: Interval[] = []; for (const [x, y] of [...cut, [1, 1] as Interval]) { if (x - t > 1e-9) out.push([a + t * (z - a), a + x * (z - a)]); t = y; } return out; });
  const runs: Run[] = [];
  for (const [a, z] of free) {
    const len = z - a - 1 - tail; if (len < 0) continue;    // room before the first photo, and for the way behind the last one
    const k = Math.floor(len / d + 1e-9), s0 = at(p, a + 1 + (len - k * d) / 2);
    runs.push({ start: s0, n: k, d, dir, needM: 0 });
  }
  const core = (a: number, z: number) => Math.max(0, Math.min(z, L - l.slackM) - Math.max(a, l.slackM));
  return { runs, lostM: core(0, L) - free.reduce((t, [a, z]) => t + core(a, z), 0) };
}

export type GenerateResult = { mission: Mission | null; issues: Issue[] };
export type GenerateOptions = { bearing?: number; /** Quick version for comparing directions: terrain following is skipped. */ flat?: boolean; specs?: (bearing: number) => PassSpec[] };

/** Distance by which a photo leg stops before the next photo when a waypoint splits a line: the interval restarts there without a double photo. */
const SPLIT_M = 0.2;
const up2 = (x: number) => Math.ceil(x * 100 - 1e-6) / 100;
/**
 * Speed and time interval, both with the two decimals of the file, for a leg of length L that must give exactly n photos no further apart
 * than `spacing`. With `restart` the next capture leg begins at its end, so the last gap must respect the interval as well.
 */
export function timedLeg(L: number, n: number, spacing: number, vMax: number, minS: number, restart = true): { speed: number; valueS: number } | null {
  for (let c = Math.round(vMax * 100); c >= Math.max(10, vMax * 40); c--) { const speed = c / 100; for (const valueS of [Math.floor(spacing / speed * 100 + 1e-6) / 100, up2(L / n / speed + 1e-4)]) { const step = speed * valueS; if (valueS >= minS - 1e-9 && step <= spacing + 1e-6 && (n - 1) * step <= L + 1e-6 && n * step > L + 0.003 && (!restart || (L - (n - 1) * step) / speed >= minS - 0.015)) return { speed, valueS }; } }
  return null;
}
/** Part of a photo spacing that a capture leg may continue behind its last photo without risking another one. */
const THROUGH = 0.8;
export type JobList = { passes: PreparedPass[][]; rank: number[]; issues: Issue[]; failed: boolean };
/** One entry per region or structure, each with its own settings. */
function jobs(p: Project, f: Frame, b: number, opt: GenerateOptions): JobList {
  const out: JobList = { passes: [], rank: [], issues: [], failed: false }, bad = (i: Issue) => { out.issues.push(i); if (i.severity === 'error') out.failed = true; };
  const grid = (job: Job, specs: PassSpec[]) => {
    const pitches = specs.flatMap(x => x.cycles?.flat() ?? [x.pitch]), hp = heightPlan(p, f, job.target, job.s, pitches, job.level); if (hp.problem) { bad(hp.problem); return []; }
    if (job.type === 'corridor') { if (!job.target.corridor) { bad({ code: 'corridor-needs-line', severity: 'error', params: { name: job.target.name } }); return []; } const c = corridorPass(p, f, job, hp); return c ? [c] : []; }
    if ((job.type === 'selective' || job.type === 'adaptive') && !nearTargets(p, f, job.poly, job.s).length) { bad({ code: 'needs-building', severity: 'error', params: { name: job.target.name } }); return []; }
    if (job.type === 'adaptive') { const n = gridPass(p, f, job, specs[0]!, hp); if (!n) { bad({ code: 'pitch-horizon', severity: 'error' }); return []; } if (opt.flat) return [n]; const x = adaptivePass(p, f, job, specs.slice(1), hp, n); if (x && x.share !== undefined) bad({ code: 'adaptive-share', severity: x.share < job.s.facadeTarget ? 'warning' : 'info', params: { name: job.target.name, share: Math.round(x.share * 100), want: Math.round(job.s.facadeTarget * 100), lines: x.options[0]!.items.length } }); return x ? [n, x] : [n]; }
    const ps = specs.map(sp => gridPass(p, f, job, sp, hp)); if (ps.some(x => x === null)) { bad({ code: 'pitch-horizon', severity: 'error' }); return []; } return ps as PreparedPass[];
  };
  for (const a of p.areas) {
    if (a.kind !== 'region') continue; const s = settingsOf(p, a); if (s.type === 'manual' && !opt.specs || isStructure(s.type)) continue;
    out.passes.push(grid({ target: a, s, type: s.type, poly: toPoly(f, a) }, (opt.specs ?? (x => passSpecs(s, x)))(s.bearing ?? b))); out.rank.push(a.priority ?? 5);
  }
  for (const a of structureTargets(p)) {
    const s = settingsOf(p, a), plan = structurePlan(p, f, a, s, s.type as never, planHeight(s)); plan.issues.forEach(bad); const ps = plan.passes;
    if (plan.roof) { const r: PreparedPass[] = grid({ target: a, s: { ...s, marginM: 0 }, type: 'roof', poly: { ring: plan.roof.ring, holes: [] }, level: plan.roof }, [{ purpose: 'nadir', bearing: s.bearing ?? b, pitch: -90, front: s.frontOverlap, side: s.sideOverlap, lineSpacingM: null }]); ps.push(...r); }
    out.passes.push(ps); out.rank.push(a.priority ?? 5);
  }
  return out;
}
function build(p: Project, f: Frame, b: number, opt: GenerateOptions): GenerateResult {
  const s = p.settings, list = jobs(p, f, b, opt), issues: Issue[] = [...list.issues]; if (list.failed) return { mission: null, issues };
  const home = p.takeoff ? f.xy(p.takeoff.at) : null, seq = sequence(list.passes, list.rank, home), e = elevation(p, f), straight = seq.some(x => x.pass.s.execution === 'stop' || !!x.pass.spec.views);
  if (straight && seq.some(x => x.pass.s.execution !== 'stop' && !x.pass.spec.views)) issues.push({ code: 'mixed-path', severity: 'info' });
  const once = new Set<string>(), wps: Waypoint[] = [], caps: CaptureEvent[] = [], passes: PassInfo[] = [], pos: XY[] = []; let lost = 0, blockedLegs = 0, id = 0, residual = 0, removed = 0;
  const bsFor = new Map<number, Barrier[]>(), getBs = (alt: number) => { const k = Math.round(alt * 100) / 100; let v = bsFor.get(k); if (!v) bsFor.set(k, v = barriers(p, f, k)); return v; };
  const push = (at: XY, o: Partial<Waypoint> & { heightM: number }) => {
    pos.push(at); wps.push({ id: `w${++id}`, at: f.ll(at), heightRef: 'takeoff', speed: s.transitSpeed, heading: { mode: 'course' }, pitch: { mode: 'fixed', deg: -90 }, poiId: null, cornerM: 0, trigger: { kind: 'none' }, actions: [], role: 'transit', passId: null, ...o });
  };
  const link = (to: XY, alt: number, pitch: number, role: Waypoint['role'] = 'transit', from = pos[pos.length - 1] ?? home) => {
    if (!from) return;
    const z0 = wps.length ? wps[wps.length - 1]!.heightM : alt, low = Math.min(z0, alt), high = Math.max(z0, alt), way = detour(from, to, getBs(low));
    if (way === null) {
      // Below, the way is closed (for example from a roof to a wall): move at the greater height and change height in place.
      const over = high - low > 1 ? detour(from, to, getBs(high)) : null; if (over === null) { blockedLegs++; return; }
      const o = { role, heightM: high, pitch: { mode: 'fixed' as const, deg: pitch } }; if (z0 < high) push(from, o); for (const q of over) push(q, o); if (alt < high) push(to, o); return;
    }
    way.forEach((q, i) => push(q, { heightM: Math.max(low, z0 + (alt - z0) * (i + 1) / (way.length + 1)), role, pitch: { mode: 'fixed', deg: pitch } }));
  };
  const shot = (q: XY, z: number, hdg: number, pitch: number, pid: string) => caps.push({ id: `c${caps.length + 1}`, at: f.ll(q), heightM: z, headingDeg: norm360(hdg), pitchDeg: pitch, purpose: pitch <= NADIR ? 'nadir' : 'oblique', passId: pid });
  seq.forEach(({ pass, items }, k) => {
    const pid = `p${k + 1}`, ps = pass.s, stop = ps.execution === 'stop' || !!pass.spec.views, before = caps.length; let lines = 0, loZ = Infinity, hiZ = -Infinity;
    const zOf = (q: XY, fixed: number | null) => { if (fixed !== null) return fixed; const x = opt.flat ? null : pass.band?.(q); return x ? Math.round(x.z * 10) / 10 : pass.altM; };
    const stopAt = (q: XY, z: number, hdg: number, views: { pitch: number; yaw: number }[]) => {
      const heading = { mode: 'fixed' as const, deg: hdg }, dly = ps.cameraDelayS > 0 ? [{ type: 'stay' as const, value: ps.cameraDelayS }] : [];
      if (views.length === 1) push(q, { heightM: z, heading, passId: pid, role: 'stop', pitch: { mode: 'fixed', deg: views[0]!.pitch }, speed: ps.speed ?? Math.min(5, s.transitSpeed), actions: [{ type: 'stay', value: ps.settleS }, { type: 'photo', value: 0 }, ...dly] });
      else { let yaw = 0, tilt = NaN; push(q, { heightM: z, heading, passId: pid, role: 'stop', pitch: { mode: 'free' }, speed: ps.speed ?? Math.min(5, s.transitSpeed), actions: views.flatMap(v => { const out: Waypoint['actions'] = []; if (v.yaw !== yaw) { yaw = v.yaw; out.push({ type: 'rotate', value: norm360(hdg + yaw) }); } if (v.pitch !== tilt) { tilt = v.pitch; out.push({ type: 'tilt', value: tilt }); } out.push({ type: 'stay', value: ps.settleS }, { type: 'photo', value: 0 }); return out; }) }); }
      views.forEach(v => shot(q, z, hdg + v.yaw, v.pitch, pid));
    };
    // A run-in on top of the waypoint before it would be removed later and the gimbal would lose its time, so a shorter one is used then.
    // A straight run-in, or, where a barrier leaves no room for it, a short one from another side so that the gimbal can still settle.
    const approach = (q: XY, u: XY, turnM: number, rest: number, bs: Barrier[]) => ([[u, turnM], ...(rest ? [u, [-u[1], u[0]], [u[1], -u[0]], [-u[0], -u[1]]].map(w => [w, rest]) : [])] as [XY, number][]).filter(x => x[1] > 0).map(([w, m]): XY => [q[0] - w[0] * m, q[1] - w[1] * m]).find(x => !blocked(x, q, bs) && !(rest && pos.length && dist(pos[pos.length - 1]!, x) < MIN_LEG_M)) ?? null;
    // One waypoint for every photo. The interval of each leg is longer than the leg, so only the photo at its start is taken.
    const chain = (poses: { q: XY; z: number; hdg: number; pitch: number }[], geo: PassGeometry, dirIn: XY) => {
      const v = geo.speed, bs = getBs(Math.min(...poses.map(x => x.z))), first = poses[0]!, last = poses[poses.length - 1]!, rest = geo.solution.hold?.settleS ? Math.max(GIMBAL_LEG_M, v * geo.solution.hold.settleS) : 0, a = approach(first.q, dirIn, ps.turnM, rest, bs), common = (x: typeof first) => ({ heightM: x.z, heading: { mode: 'fixed' as const, deg: x.hdg }, pitch: { mode: 'fixed' as const, deg: x.pitch }, passId: pid, speed: v });
      link(a ?? first.q, first.z, first.pitch); if (a) push(a, { ...common(first), role: 'runin', cornerM: ps.turnM });
      // The gimbal must not turn towards the next line before the last photo has been read out.
      const reach = Math.max(1, v * exposureWindow(ps)), on = (x: typeof first, y: typeof first, t: number): XY => [x.q[0] + (y.q[0] - x.q[0]) * t, x.q[1] + (y.q[1] - x.q[1]) * t], same = (x: typeof first, y: typeof first) => x.pitch === y.pitch && x.hdg === y.hdg;
      for (let i = 0; i < poses.length; i++) {
        const x = poses[i]!;
        // Photos with one pitch on one straight, evenly climbing line need a single waypoint, as long as the leg ends where the gimbal is still held.
        let j = i; if (geo.solution.hold) { while (j + 1 < poses.length && same(x, poses[j + 1]!)) j++; for (let k = i + 1; k < j; k++) { const t = (k - i) / (j - i), q = on(x, poses[j]!, t), y = poses[k]!; if (dist(q, y.q) > 0.02 || Math.abs(x.z + (poses[j]!.z - x.z) * t - y.z) > 0.05) { j = i; break; } } }
        const z = poses[j]!, nx = poses[j + 1], L = nx ? dist(z.q, nx.q) : reach, turn = nx && nx.pitch !== z.pitch && geo.solution.hold ? holdLengths(geo.solution.hold, v) : null, held = turn !== null && turn.hold + turn.move + turn.settle <= L + 0.02;
        if (turn && !held) holdFail++;
        if (j > i && !held && nx) j = i;                 // the leg would run into the next photo
        const end = poses[j]!, alone = j === i, next = poses[j + 1], D = next ? dist(end.q, next.q) : reach; removed += j - i;
        // Around a corner two positions are closer than the planned step, so that leg is flown slower. A speed set by hand is kept and checked.
        let pace = v; if (ps.speed === null && next && alone && !held) {
          pace = Math.min(v, D / ps.intervalS); const cam = CAMERAS[ps.camera], exp = 1 / ps.shutterInv, turnDeg = Math.abs(next.pitch - end.pitch);
          // Between two levels of a structure the gimbal turns as well. The planned speed of a pattern already allows for that.
          if (turnDeg > 0 && !pass.spec.cycles) pace = Math.min(pace, ps.maxBlurPx / ((geo.solution.checks.find(c => c.id === 'blur')?.value ?? 0) / v + gimbalBlurPx(cam, turnDeg / D, exp)), D * ps.gimbalRate / turnDeg);
          pace = Math.max(0.1, Math.floor(pace * 100 + 1e-6) / 100);
        }
        push(x.q, { ...common(x), speed: pace, role: 'capture', cornerM: 0.2, trigger: { kind: 'distance', valueM: alone ? Math.ceil((held ? turn.hold : D) + 1) : dist(x.q, end.q) / (j - i) } }); if (alone) once.add(`w${id}`); for (let k = i; k <= j; k++) { const y = poses[k]!; shot(y.q, y.z, y.hdg, y.pitch, pid); }
        if (held && next) for (const [m, who] of [[turn.hold, end], ...(turn.settle ? [[L - turn.settle, next] as const] : [])] as [number, typeof first][]) push(on(end, next, m / L), { ...common(who), heightM: end.z + (next.z - end.z) * m / L, role: 'capture', cornerM: 0.2 });
        i = j;
      }
      const prev = poses[poses.length - 2] ?? first, L = dist(prev.q, last.q), u: XY = L > 0.01 ? [(last.q[0] - prev.q[0]) / L, (last.q[1] - prev.q[1]) / L] : dirIn, z = ([u, [-u[1], u[0]], [u[1], -u[0]], [-u[0], -u[1]]] as XY[]).map((w): XY => [last.q[0] + w[0] * reach, last.q[1] + w[1] * reach]).find(q => !blocked(last.q, q, bs)); if (z) push(z, { ...common(last), role: 'runout', cornerM: 0.2, speed: s.transitSpeed });
    };
    let holdFail = 0;
    for (const it of items) {
      if (it.kind === 'chain') {
        // Positions inside a barrier are dropped; the rest is flown in pieces.
        const parts: Chain['poses'][] = [[]]; for (const x of it.poses) { const bs = getBs(x.altM), l = parts[parts.length - 1]!; if (blocked(x.q, x.q, bs)) { lost += it.geo.photoSpacingM; if (l.length) parts.push([]); continue; } if (l.length && !stop && blocked(l[l.length - 1]!.q, x.q, bs)) parts.push([]); parts[parts.length - 1]!.push(x); }
        for (const part of parts) { if (!part.length) continue; lines++; for (const x of part) { loZ = Math.min(loZ, x.altM); hiZ = Math.max(hiZ, x.altM); }
          if (stop) for (const x of part) { link(x.q, x.altM, x.pitch); stopAt(x.q, x.altM, x.hdg, [{ pitch: x.pitch, yaw: 0 }]); }
          else { const u = part[1] ? bearing(part[0]!.q, part[1].q) : part[0]!.hdg; chain(part.map(x => ({ q: x.q, z: x.altM, hdg: x.hdg, pitch: x.pitch })), it.geo, [Math.sin(rad(u)), Math.cos(rad(u))]); } }
        continue;
      }
      const l = it, low = l.altM ?? pass.minAltM, bs = getBs(low), { runs, lostM } = makeRuns(pass, l, bs); lost += lostM; if (runs.length) lines++;
      for (const r0 of runs) {
        let r = r0; const at = (o: XY, t: number): XY => [o[0] + r.dir[0] * t, o[1] + r.dir[1] * t], pitchOf = (i: number) => l.cycle ? l.cycle[i % l.cycle.length]! : pass.spec.schedule ? pitchAt(pass.spec.schedule, i) : l.pitch;
        const note = (z: number) => { loZ = Math.min(loZ, z); hiZ = Math.max(hiZ, z); return z; };
        if (stop) { const z0 = note(zOf(r.start, l.altM)); link(r.start, z0, l.pitch); for (let i = 0; i <= r.n; i++) { const q = at(r.start, i * r.d); stopAt(q, note(zOf(q, l.altM)), l.hdg, pass.spec.views ?? [{ pitch: pitchOf(i), yaw: 0 }]); } continue; }
        if (l.cycle) { chain(Array.from({ length: r.n + 1 }, (_, i) => { const q = at(r.start, i * r.d); return { q, z: note(zOf(q, l.altM)), hdg: l.hdg, pitch: pitchOf(i) }; }), l.geo, r.dir); continue; }
        // A line at constant pitch: photos at equal distances, split only where the height has to change.
        const fit = (): { m: number; z: number }[] => {
          const len = r.n * r.d, flat = l.altM !== null || !pass.band || !!opt.flat; if (flat || r.n === 0) { const z = zOf(r.start, l.altM); return [{ m: 0, z }, { m: r.n, z }]; }
          const o = follow(t => at(r.start, t), len, pass.band!, { step: Math.min(e.stepM, r.d), snap: t => Math.round(t / r.d) * r.d, minGap: r.d * 0.9 }); residual = Math.max(residual, o.residualM);
          let ks: Knot[] = o.knots; if (pass.hardLo) ks = lift(ks, t => pass.band!(at(r.start, t))?.lo ?? -Infinity, e.stepM); return ks.map(x => ({ m: Math.round(x.t / r.d), z: Number.isFinite(x.z) ? Math.round(x.z * 10) / 10 : pass.altM }));
        };
        let ks = fit(); if ((ks.length - 2) * SPLIT_M > r.n * r.d - r.needM + 1e-9 && ks.length > 2) { r = { ...r, start: at(r.start, -r.d / 2), n: r.n + 1 }; ks = fit(); }
        const heading = { mode: 'fixed' as const, deg: l.hdg }, common = { heading, passId: pid, speed: l.geo.speed, pitch: { mode: 'fixed' as const, deg: l.pitch } }, over = overrun(r.n, r.d, l.geo.speed, ps), ts: number[] = [0]; for (let j = 1; j < ks.length - 1; j++) ts.push(ts[j - 1]! + (ks[j]!.m - ks[j - 1]!.m) * r.d - SPLIT_M);
        const lastJ = ks.length - 2;
        const tEnd = ts[lastJ]! + (r.n - ks[lastJ]!.m) * r.d, end = at(r.start, tEnd), z0 = note(ks[0]!.z), z1 = note(ks[ks.length - 1]!.z), earlier = wps[wps.length - 1]?.pitch, turns = earlier?.mode === 'fixed' && earlier.deg !== l.pitch, rest = turns && ps.patternMode === 'hold' && ps.gimbalSettleS ? Math.max(GIMBAL_LEG_M, l.geo.speed * ps.gimbalSettleS) : turns && dist(pos[pos.length - 1]!, r.start) < GIMBAL_LEG_M ? GIMBAL_LEG_M : 0, a = approach(r.start, r.dir, ps.turnM, rest, bs), z = at(end, over + ps.turnM);
        const outOk = ps.turnM > 0 && !blocked(end, z, bs);
        link(a ?? r.start, z0, l.pitch);
        if (a) push(a, { ...common, heightM: z0, role: 'runin', cornerM: ps.turnM });
        const single = r.n === 0, legLen = tEnd + over;
        for (let j = 0; j <= lastJ; j++) {
          const from = ts[j]!, to = j === lastJ ? tEnd : ts[j + 1]!, za = note(ks[j]!.z), zb = ks[j + 1]!.z;
          // The capture restarts a little before the next photo place, so the last gap of a split leg is shorter. The leg is flown slower instead of too close in time.
const m = j < lastJ ? ks[j + 1]!.m - ks[j]!.m : 0, timed = ps.trigger === 'time', auto = m > 0 && ps.speed === null, fit = auto && timed ? timedLeg(to - from, m, r.d, l.geo.speed, ps.intervalS) : null, v = !auto ? l.geo.speed : fit ? fit.speed : Math.max(0.1, Math.min(l.geo.speed, Math.floor((r.d - SPLIT_M) / ps.intervalS * 100) / 100)), every = fit?.valueS ?? ps.intervalS, step = fit ? v * every : r.d;
          push(at(r.start, from), { ...common, speed: v, heightM: za, role: 'capture', cornerM: 0.2, trigger: timed ? { kind: 'time', valueS: single ? Math.ceil(legLen / l.geo.speed) + ps.intervalS : every } : { kind: 'distance', valueM: single ? Math.ceil(legLen + 1) : up2(r.d) } });
          const until = j === lastJ ? r.n : ks[j + 1]!.m - 1; for (let i = ks[j]!.m; i <= until; i++) { const t = from + (i - ks[j]!.m) * step; shot(at(r.start, t), za + (zb - za) * (to > from ? Math.min(1, (t - from) / (to - from + (j === lastJ ? over : 0))) : 0), l.hdg, l.pitch, pid); }
        }
        // The capture leg may run on to the turn when no further photo falls on it; then the waypoint behind the last photo is not needed.
        const through = outOk && ps.trigger === 'distance' && !single && over + ps.turnM <= THROUGH * r.d && ks[lastJ]!.z === z1; if (through) removed++;
        if (!through) push(at(end, over), { ...common, heightM: z1, role: 'runout', cornerM: outOk ? 0.2 : 1, speed: outOk ? l.geo.speed : s.transitSpeed });
        if (outOk) push(z, { ...common, heightM: z1, role: 'runout', cornerM: ps.turnM, speed: s.transitSpeed });
      }
    }
    if (holdFail) issues.push({ code: 'hold-too-short', severity: 'error', params: { count: holdFail } });
    const cyc = pass.spec.cycles?.some(c => !isConstant(c)), g0 = pass.geo;
    passes.push({ id: pid, regionId: pass.target.id, purpose: pass.spec.purpose, bearingDeg: pass.spec.bearing, pitchDeg: pass.spec.pitch, photoSpacingM: g0.photoSpacingM, lineSpacingM: pass.lineSpacing, speed: g0.speed, lines, photos: caps.length - before, type: pass.type, heightM: pass.h, minHeightM: pass.hMin, headingDeg: ps.heading === 'fixed' ? ps.headingDeg : null, targetId: pass.target.kind === 'building' ? pass.target.id : null, mode: stop ? 'stop' : items[0]?.kind === 'chain' ? 'chain' : cyc ? ps.patternMode : 'line', ...(pass.spec.cycles ? { cycles: pass.spec.cycles, spacings: pass.spec.cycles.map((_, i) => passGeometry(ps, pass.spec, pass.hMin, i)!.photoSpacingM), speeds: pass.spec.cycles.map((_, i) => passGeometry(ps, pass.spec, pass.hMin, i)!.speed) } : pass.spec.views ? { cycles: [pass.spec.views.map(v => v.pitch)] } : {}), ...(pass.distanceM ? { distanceM: pass.distanceM } : {}), ...(pass.share !== undefined ? { share: pass.share } : {}) });
  });
  if (!wps.length) return { mission: null, issues: [...issues, { code: 'nothing-to-capture', severity: 'error' }] };
  if (home) link(home, wps[wps.length - 1]!.heightM, wps[wps.length - 1]!.pitch.mode === 'fixed' ? (wps[wps.length - 1]!.pitch as { deg: number }).deg : -90, 'return');
  const mission: Mission = { type: s.type, origin: 'auto', path: straight ? 'straight' : 'curved', waypoints: wps, captures: caps, passes, lostCaptureM: lost, settingsKey: settingsKey(p), gridBearingDeg: b, ...(removed ? { savedWaypoints: removed } : {}) };
  if (!opt.flat) {
    if (s.altitudeMode === 'profile') applyProfile(p, f, mission, pos);
    if (e.hasTerrain) { const n = clearTransits(p, f, wps, pos, home, () => `w${++id}`); if (n) issues.push({ code: 'terrain-waypoints', severity: 'info', params: { count: n } }); }
    const moved = spread(wps, pos, caps, f, (a, b, alt) => !!blocked(a, b, getBs(alt))); if (moved) issues.push({ code: 'leg-spread', severity: 'info', params: { count: moved, distance: MIN_LEG_M } });
    // A leg that must give one photo stays shorter than its interval, also where its end had to move.
    wps.forEach((w, i) => { if (once.has(w.id) && w.trigger.kind === 'distance' && i + 1 < wps.length) w.trigger = { kind: 'distance', valueM: Math.max(w.trigger.valueM, Math.ceil(dist(pos[i]!, pos[i + 1]!) + 1)) }; });
    limitGimbal(wps, pos, s.gimbalRate); if (!straight) limitTransitions(wps, pos, new Map(seq.map((x, k) => [`p${k + 1}`, x.pass]))); const slow = limitClimb(wps, pos); if (slow.length) issues.push({ code: 'climb-limits-speed', severity: 'info', params: { count: slow.length }, waypoints: slow });
    if (residual > 0.5) issues.push({ code: 'terrain-residual', severity: 'warning', params: { height: Math.round(residual * 10) / 10 } });
  }
  const turns = straight ? null : fitCorners(wps, pos, (e, i) => !!envelopeBlocked(e, getBs(Math.min(...[i - 1, i, i + 1].map(k => wps[k]!.heightM)))));
  if (turns?.reduced.length) issues.push({ code: 'corner-reduced', severity: 'info', params: { count: turns.reduced.length }, waypoints: turns.reduced });
  if (turns?.shortLeg.length) issues.push({ code: 'corner-short-leg', severity: 'info', params: { count: turns.shortLeg.length, asked: s.turnM, used: Math.min(...turns.shortLeg.map(i => wps[i]!.cornerM)) }, waypoints: turns.shortLeg });
  if (blockedLegs) issues.push({ code: 'no-route', severity: 'error', params: { count: blockedLegs } });
  return { mission, issues };
}
/** Raises knots until no sample lies below its lower limit. */
function lift(ks: Knot[], lo: (t: number) => number, step: number): Knot[] {
  const out = ks.map(k => ({ ...k }));
  for (let round = 0; round < 4; round++) for (let j = 0; j < out.length - 1; j++) { const a = out[j]!, b = out[j + 1]!; let up = 0; const n = Math.max(1, Math.ceil((b.t - a.t) / step)); for (let i = 0; i <= n; i++) { const t = a.t + (b.t - a.t) * i / n; up = Math.max(up, lo(t) - (a.z + (b.z - a.z) * i / n)); } if (up > 1e-6) { a.z += up; b.z += up; } }
  return out;
}
/** Manual altitude profile: height above take-off against the share of the route from first to last waypoint. */
function applyProfile(p: Project, f: Frame, m: Mission, pos: XY[]) {
  const pr = [...p.settings.profile].sort((a, b) => a.at - b.at), cum = [0]; for (let i = 1; i < pos.length; i++) cum.push(cum[i - 1]! + dist(pos[i - 1]!, pos[i]!)); const total = cum[cum.length - 1]! || 1;
  const z = (t: number) => { const j = pr.findIndex(x => x.at >= t); if (j < 0) return pr[pr.length - 1]!.heightM; if (j === 0) return pr[0]!.heightM; const a = pr[j - 1]!, b = pr[j]!; return a.heightM + (b.heightM - a.heightM) * (b.at > a.at ? (t - a.at) / (b.at - a.at) : 1); };
  m.waypoints.forEach((w, i) => { w.heightM = Math.round(z(cum[i]! / total) * 10) / 10; }); const c = predictCaptures(m, [], CAMERAS[p.settings.camera], f).captures; if (c.length === m.captures.length) m.captures.forEach((x, i) => { x.heightM = c[i]!.heightM; });
}
/** Adds waypoints to flight legs without photos where a straight leg would come too close to the terrain or leave the height limit. */
function clearTransits(p: Project, f: Frame, wps: Waypoint[], pos: XY[], home: XY | null, id: () => string): number {
  const e = elevation(p, f), s = p.settings; let added = 0;
  const band = (q: XY): Band | null => { const g = e.ground(q), top = e.surface(q); if (!g.known && top === null) return null; const lo = Math.max(g.known ? g.zM + (g.uncertaintyM ?? 0) : -Infinity, top ?? -Infinity) + s.obstacleMarginM + 1, hi = Math.max(lo + 1, g.known ? g.zM + s.maxHeightM - 1 : Infinity); return { lo, hi, z: Number.isFinite(hi) ? (lo + hi) / 2 : lo + 5 }; };
  const need = (a: XY, b: XY, za: number, zb: number) => follow(t => { const L = dist(a, b) || 1; return [a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]; }, dist(a, b), band, { step: e.stepM, z0: za, z1: zb, minGap: 5, max: 30 }).knots.slice(1, -1);
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i]!, b = wps[i + 1]!, L = dist(pos[i]!, pos[i + 1]!); if (a.trigger.kind !== 'none' || L < 12 || a.role === 'stop' && b.role === 'stop' && a.passId === b.passId && L < 40) continue;
    const ks = need(pos[i]!, pos[i + 1]!, a.heightM, b.heightM); if (!ks.length) continue; const from = pos[i]!, to = pos[i + 1]!;
    const extra = ks.map((k): Waypoint => ({ ...a, id: id(), at: f.ll([from[0] + (to[0] - from[0]) * k.t / L, from[1] + (to[1] - from[1]) * k.t / L]), heightM: Math.round(k.z * 10) / 10, role: b.role === 'return' ? 'return' : 'transit', passId: null, actions: [], heading: { mode: 'course' }, cornerM: 1, speed: s.transitSpeed }));
    wps.splice(i + 1, 0, ...extra); pos.splice(i + 1, 0, ...ks.map((k): XY => [from[0] + (to[0] - from[0]) * k.t / L, from[1] + (to[1] - from[1]) * k.t / L])); i += extra.length; added += extra.length;
  }
  if (home) for (const end of [false, true]) {          // flight out and home: extra points before the first and after the last waypoint
    const i = end ? wps.length - 1 : 0, w = wps[i]!, L = dist(home, pos[i]!); if (L < 12) continue; const a = end ? pos[i]! : home, b = end ? home : pos[i]!, ks = need(a, b, w.heightM, w.heightM); if (!ks.length) continue;
    const at = ks.map((k): XY => [a[0] + (b[0] - a[0]) * k.t / L, a[1] + (b[1] - a[1]) * k.t / L]), extra = ks.map((k, j): Waypoint => ({ ...w, id: id(), at: f.ll(at[j]!), heightM: Math.round(k.z * 10) / 10, role: end ? 'return' : 'transit', passId: null, actions: [], trigger: { kind: 'none' }, heading: { mode: 'course' }, pitch: w.pitch.mode === 'free' ? { mode: 'fixed', deg: -90 } : w.pitch, cornerM: 1, speed: s.transitSpeed }));
    if (end) { wps.push(...extra); pos.push(...at); } else { wps.unshift(...extra); pos.unshift(...at); } added += extra.length;
  }
  return added;
}
/** Litchi refuses legs shorter than 0.6 m. The value keeps a little distance from that after rounding. */
const MIN_LEG_M = 0.65;
/** Removes connecting waypoints that lie almost on their neighbour, and moves a photo stop away from the one before it. Returns the number of moved stops. */
function spread(wps: Waypoint[], pos: XY[], caps: CaptureEvent[], f: Frame, closed: (a: XY, b: XY, alt: number) => boolean): number {
  // The end of a capture leg may move on to the start of the next one when the gimbal keeps its angle and no further photo falls on the longer leg.
  const joins = (i: number) => { const u = wps[i - 1], w = wps[i]!, v = wps[i + 1]; if (!u || !v || u.trigger.kind === 'none' || v.role !== 'capture' || v.passId !== u.passId || JSON.stringify([u.pitch, u.heading]) !== JSON.stringify([v.pitch, v.heading]) || JSON.stringify(u.pitch) !== JSON.stringify(w.pitch)) return false; const step = u.trigger.kind === 'distance' ? u.trigger.valueM : u.trigger.valueS * u.speed, was = dist(pos[i - 1]!, pos[i]!); return Math.floor((dist(pos[i - 1]!, pos[i + 1]!) + 1e-3) / step) === Math.floor((was + 1e-3) / step); };
  const spare = (i: number) => { const w = wps[i]!, a = pos[i - 1], c = pos[i + 1]; return (w.passId === null || w.role === 'runout' && (wps[i - 1]?.role === 'runout' || joins(i)) || w.role === 'runin' && wps[i - 1]?.role === 'runout') && w.trigger.kind === 'none' && !w.actions.length && (!a || !c || !closed(a, c, Math.min(wps[i - 1]!.heightM, w.heightM, wps[i + 1]!.heightM))); }; let moved = 0;
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i]!, b = wps[i + 1]!, L = dist(pos[i]!, pos[i + 1]!); if (Math.hypot(L, b.heightM - a.heightM) >= MIN_LEG_M) continue;
    const drop = spare(i + 1) ? i + 1 : spare(i) ? i : -1; if (drop >= 0) { wps.splice(drop, 1); pos.splice(drop, 1); i = Math.max(-1, i - 2); continue; }
    // A connecting waypoint that is needed to pass a barrier goes to the nearest clear place at the smallest allowed distance.
    const free = (w: Waypoint) => w.passId === null && w.trigger.kind === 'none' && !w.actions.length, k = free(b) ? i + 1 : free(a) ? i : -1;
    if (k >= 0) {
      const c = pos[k === i ? i + 1 : i]!, q = pos[k]!, alt = Math.min(...[k - 1, k, k + 1].map(j => wps[j]?.heightM ?? Infinity));
      const spot = Array.from({ length: 24 }, (_, j): XY => [c[0] + Math.sin(j * Math.PI / 12) * MIN_LEG_M, c[1] + Math.cos(j * Math.PI / 12) * MIN_LEG_M]).filter(x => ![pos[k - 1], pos[k + 1]].some(y => y && (closed(x, y, alt) || y !== c && dist(x, y) < MIN_LEG_M))).sort((x, y) => dist(x, q) - dist(y, q))[0];
      if (spot) { pos[k] = spot; wps[k]!.at = f.ll(spot); } continue;
    }
    if (a.role !== 'stop' || b.role !== 'stop') continue; const next = pos[i + 2], [from, on] = L > 0.01 ? [pos[i]!, pos[i + 1]!] : next && dist(pos[i]!, next) > 0.01 ? [pos[i]!, next] : [pos[i - 1] ?? pos[i]!, pos[i + 1]!], D = dist(from, on); if (D < 0.01) continue;
    const to: XY = [pos[i]![0] + (on[0] - from[0]) / D * MIN_LEG_M, pos[i]![1] + (on[1] - from[1]) / D * MIN_LEG_M]; if (closed(pos[i]!, to, b.heightM) || next && closed(to, next, Math.min(b.heightM, wps[i + 2]!.heightM))) continue;
    const old = b.at; b.at = f.ll(to); pos[i + 1] = to; for (const c of caps) if (c.passId === b.passId && c.at.lat === old.lat && c.at.lon === old.lon && c.heightM === b.heightM) c.at = b.at; moved++;
  }
  return moved;
}
/** Slows connecting legs on which the gimbal has to turn faster than the planning rate. */
function limitGimbal(wps: Waypoint[], pos: XY[], rate: number) {
  for (let i = 0; i < wps.length - 1; i++) { const a = wps[i]!, b = wps[i + 1]!; if (a.trigger.kind !== 'none' || a.actions.length || b.actions.length || a.pitch.mode !== 'fixed' || b.pitch.mode !== 'fixed') continue; const v = dist(pos[i]!, pos[i + 1]!) * rate / Math.max(1e-6, Math.abs(a.pitch.deg - b.pitch.deg)); if (v < a.speed && v > 0) a.speed = Math.max(0.1, Math.floor(v * 100) / 100); }
}
/** Slows the way from one line to the next when it would bring two photos closer together than the interval, or leave the gimbal no time to settle. */
function limitTransitions(wps: Waypoint[], pos: XY[], passes: Map<string, PreparedPass>) {
  const T = (i: number) => dist(pos[i]!, pos[i + 1]!) / wps[i]!.speed, slow = (from: number, to: number, want: number) => { let have = 0; for (let i = from; i < to; i++) have += T(i); if (have > 1e-6 && have < want) for (let i = from; i < to; i++) wps[i]!.speed = Math.max(0.1, Math.floor(wps[i]!.speed * have / want * 100) / 100); };
  let last = -1; const shots = (i: number) => { const w = wps[i]!, L = dist(pos[i]!, pos[i + 1]!), step = w.trigger.kind === 'distance' ? w.trigger.valueM : w.trigger.kind === 'time' ? w.trigger.valueS * w.speed : Infinity; return (L - Math.floor((L + 1e-3) / step) * step) / w.speed; };
  for (let j = 0; j < wps.length - 1; j++) {
    const w = wps[j]!; if (w.trigger.kind === 'none') continue; const s = passes.get(w.passId ?? '')?.s; if (!s) { last = j; continue; }
    if (last >= 0 && last < j - 1) {
      let k = j; while (k > last + 1 && wps[k - 1]!.pitch.mode === 'fixed' && w.pitch.mode === 'fixed' && Math.abs((wps[k - 1]!.pitch as { deg: number }).deg - w.pitch.deg) < 0.5) k--;
      const moved = k > last + 1 || wps[last]!.pitch.mode === 'fixed' && w.pitch.mode === 'fixed' && (wps[last]!.pitch as { deg: number }).deg !== w.pitch.deg; if (moved && k < j && s.patternMode === 'hold') slow(k, j, s.gimbalSettleS);
      slow(last + 1, j, s.intervalS - shots(last));
    }
    // Two photo legs that meet without a connecting leg: a leg with a single photo is flown slower when the next photo would come too early.
    if (last >= 0 && last === j - 1 && s.speed === null) { const u = wps[last]!, L = dist(pos[last]!, pos[j]!); if (u.trigger.kind === 'distance' && u.trigger.valueM > L && L / u.speed < s.intervalS) u.speed = Math.max(0.1, Math.floor(L / s.intervalS * 100) / 100); }
    last = j;
  }
}
/** Slows legs whose climb or descent would exceed the planning rates (3 m/s up, 2 m/s down; published limits are 4 and 3). */
function limitClimb(wps: Waypoint[], pos: XY[]): number[] {
  const out: number[] = []; for (let i = 0; i < wps.length - 1; i++) { const w = wps[i]!, dz = wps[i + 1]!.heightM - w.heightM, L = dist(pos[i]!, pos[i + 1]!); if (Math.abs(dz) < 0.05 || L < 0.05) continue; const v = (dz > 0 ? RATES.climb : RATES.descend) * L / Math.abs(dz); if (v >= w.speed) continue; const slow = Math.max(0.1, Math.floor(v * 100) / 100); if (w.trigger.kind === 'time') { const step = w.trigger.valueS * w.speed, x = timedLeg(L, Math.floor((L + 1e-3) / step) + 1, step + 0.005, slow, w.trigger.valueS, false); w.trigger = { kind: 'time', valueS: x?.valueS ?? Math.ceil(step / slow * 100) / 100 }; w.speed = x?.speed ?? slow; } else w.speed = slow; out.push(i); } return out;
}
/**
 * Limits every corner to less than half of the shorter neighbouring leg, then shrinks it until its whole swept area is clear.
 * Both kinds of change are returned so that they can be reported. A corner that stays blocked is found again by the mission check.
 */
export function fitCorners(wps: Waypoint[], pos: XY[], hits?: (envelope: [XY, XY, XY], i: number) => boolean) {
  const reduced: number[] = [], shortLeg: number[] = [];
  for (let i = 0; i < wps.length; i++) {
    const w = wps[i]!; if (i === 0 || i === wps.length - 1 || w.role === 'stop') { w.cornerM = 0; continue; }
    const a = pos[i - 1]!, b = pos[i]!, c = pos[i + 1]!, wish = w.role === 'transit' || w.role === 'return' ? 1 : w.cornerM || 0.2, lim = 0.45 * Math.min(dist(a, b), dist(b, c));
    let r = Math.floor(Math.max(0.2, Math.min(wish, lim)) * 100) / 100; if (r < wish - 0.01 && wish > 1) shortLeg.push(i);
    if (hits?.(cornerEnvelope(a, b, c, r), i)) { reduced.push(i); while (r > 0.2 && hits(cornerEnvelope(a, b, c, r), i)) r = Math.max(0.2, Math.floor(r * 70) / 100); }
    w.cornerM = r;
  }
  return { reduced, shortLeg };
}

/** Generates the mission for the current settings. Never changes a setting: conflicts come back as issues. */
export function generate(p: Project, opt: GenerateOptions = {}): GenerateResult {
  const s = p.settings, regions = p.areas.filter(a => a.kind === 'region' && (opt.specs || settingsOf(p, a).type !== 'manual' && !isStructure(settingsOf(p, a).type))), targets = structureTargets(p);
  if (s.type === 'manual' && !opt.specs) return { mission: null, issues: [] };
  if (!regions.length && !targets.length) return { mission: null, issues: [isStructure(s.type) ? { code: 'no-building', severity: 'info' } : { code: 'no-region', severity: 'info' }] };
  const f = projectFrame(p), fixed = opt.bearing ?? s.bearing;
  if (!(planHeight(s) > 0)) return { mission: null, issues: [{ code: 'height-invalid', severity: 'error' }] };
  if (estimatePhotos(p, f) > 20000) return { mission: null, issues: [{ code: 'too-large', severity: 'error' }] };
  if (fixed !== null) return build(p, f, norm360(fixed), opt);
  // With terrain following or line selection the direction is chosen with a quick version, then built in full.
  const quick = elevation(p, f).hasTerrain || p.areas.some(a => settingsOf(p, a).type === 'adaptive'), trial = quick ? { ...opt, flat: true } : opt;
  const cands = new Set<number>(); for (let a = 0; a < 180; a += 15) cands.add(a);
  for (const r of [...regions, ...targets]) { const ring = r.ring.map(q => f.xy(q)); if (ring.length <= 12) ring.forEach((q, i) => cands.add(Math.round(bearing(q, ring[(i + 1) % ring.length]!) * 10 % 1800) / 10)); }
  let best: GenerateResult | null = null, cost = Infinity;
  const tryAngle = (a: number) => {
    const r = build(p, f, a, trial); if (!r.mission) { best ??= r; return; }
    const m = simulate(p, r.mission), c = (s.optimizeFor === 'energy' ? m.wh : s.optimizeFor === 'time' ? m.seconds : m.distanceM) + r.issues.filter(i => i.severity !== 'info').length * 1e6 + r.mission.lostCaptureM * 1e-3;
    if (c < cost - 1e-6) { cost = c; best = r; }
  };
  const grid = regions.some(r => settingsOf(p, r).bearing === null && settingsOf(p, r).type !== 'corridor') || targets.some(t => ['roof', 'structure'].includes(settingsOf(p, t).type));
  if (!grid) return build(p, f, 0, opt);
  for (const a of cands) tryAngle(a);
  const b0 = (best as GenerateResult | null)?.mission?.gridBearingDeg;
  if (b0 !== null && b0 !== undefined) for (const d of [-7, -3, 3, 7]) tryAngle(norm360(b0 + d));
  const got = best as GenerateResult | null; return quick && got?.mission ? build(p, f, got.mission.gridBearingDeg!, opt) : got!;
}
function estimatePhotos(p: Project, f: Frame) {
  return p.areas.filter(a => a.kind === 'region').reduce((sum, a) => { const s = settingsOf(p, a); if (isStructure(s.type)) return sum; const g = regionGround(p, a), h = Math.max(8, planHeight(s) - (g.maxM - g.minM)), r = a.ring.map(q => f.xy(q)), xs = r.map(q => q[0]), ys = r.map(q => q[1]), box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); return sum + passSpecs(s, 0).map(x => passGeometry(s, x, h)).filter(x => x !== null).reduce((t, q) => t + box / (q.photoSpacingM * q.maxLineSpacingM), 0); }, 0);
}
