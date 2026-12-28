import type { Area, CapturePurpose, CaptureEvent, GimbalSchedule, Issue, Mission, PassInfo, Project, Settings, Waypoint, XY } from './types.ts';
import { CAMERAS, MAVIC_AIR_2 } from './defaults.ts';
import { captureSpeedLimit, centreOffset, footprint, heightForGsd, nadirGsd, spacingFor, type SpeedLimit } from './camera.ts';
import { bearing, dist, insideParts, localFrame, norm360, rad, type Frame, type Poly } from './geo.ts';
import { barriers, blocked, cornerEnvelope, detour, envelopeBlocked, toPoly, type Barrier } from './avoid.ts';
import { regionGround } from './heights.ts';
import { pitchAt } from './schedule.ts';
import { simulate } from './simulate.ts';

export const planHeight = (s: Settings) => s.planBy === 'gsd' ? heightForGsd(CAMERAS[s.camera], s.gsdCm / 100) : s.heightM;
export const isGrid = (t: Settings['type']) => t !== 'manual';

export function projectFrame(p: Project): Frame {
  return localFrame(p.takeoff?.at ?? p.areas.find(a => a.kind === 'region')?.ring[0] ?? p.mission?.waypoints[0]?.at ?? p.areas[0]?.ring[0] ?? p.pois[0]?.at ?? { lat: 0, lon: 0 });
}
/** Everything the generated geometry depends on. */
export const settingsKey = (p: Project) => JSON.stringify([p.settings, p.takeoff, p.terrain.map(l => [l.id, l.role, l.reference, l.datum]), p.areas.map(({ name: _n, ...a }) => a), p.battery.windSpeed, p.battery.windFromDeg]);

export type PassSpec = {
  purpose: CapturePurpose; bearing: number; pitch: number; front: number; side: number | null; lineSpacingM: number | null;
  schedule?: GimbalSchedule; photoSpacingM?: number;
};
/** The acquisition geometry behind each strategy name. */
export function passSpecs(s: Settings, b: number): PassSpec[] {
  const base = { front: s.frontOverlap, side: s.sideOverlap, lineSpacingM: null };
  const kind = (pitch: number): CapturePurpose => pitch <= -85 ? 'nadir' : 'oblique';
  if (s.type === 'nadir') return [{ purpose: 'nadir', bearing: b, pitch: -90, ...base }];
  if (s.type === 'oblique') return [{ purpose: kind(s.obliquePitch), bearing: b, pitch: s.obliquePitch, ...base }];
  if (s.type === 'double') return [b, b + 90].map(x => ({ purpose: kind(s.doublePitch), bearing: norm360(x), pitch: s.doublePitch, ...base }));
  if (s.type === 'sparse') return [{ purpose: 'nadir', bearing: b, pitch: -90, ...base },
    { purpose: 'oblique', bearing: norm360(b + 90), pitch: s.sparsePitch, front: s.sparseFrontOverlap, side: null, lineSpacingM: s.sparseLineSpacingM }];
  return [];
}
export type PassGeometry = { photoSpacingM: number; maxLineSpacingM: number; speed: number; limit: SpeedLimit; footprint: XY[] };
/** Spacing and speed from the projected footprint. Used by the generator and by the validation messages. */
export function passGeometry(s: Settings, spec: PassSpec, h: number): PassGeometry | null {
  const cam = CAMERAS[s.camera], hdg = s.heading === 'fixed' ? s.headingDeg : spec.bearing, fp = footprint(cam, h, hdg, spec.pitch);
  if (!fp) return null;
  let d = spec.photoSpacingM ?? Math.floor(spacingFor(fp, spec.front, spec.bearing) * 100) / 100;
  const limit = captureSpeedLimit({ spacingM: d, intervalS: s.intervalS, exposureS: 1 / s.shutterInv, gsd: nadirGsd(cam, h), maxBlurPx: s.maxBlurPx, maxSpeed: MAVIC_AIR_2.maxSpeed });
  const speed = s.speed ?? Math.max(0.1, Math.floor(limit.speed * 100) / 100);
  if (s.trigger === 'time' && s.execution === 'continuous') d = Math.min(d, speed * s.intervalS);
  return { photoSpacingM: d, maxLineSpacingM: spec.lineSpacingM ?? spacingFor(fp, spec.side!, spec.bearing + 90), speed, limit, footprint: fp };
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
type Line = { v: number; ints: Interval[] };
type Leg = { v: number; a: number; b: number; dir: 1 | -1 };

/** Order of lines. `cells` finishes one side of a concave area before moving to the other; otherwise lines are swept through gaps. */
function order(lines: Line[], flipV: boolean, flipU: boolean, cells: boolean, oneWay: boolean): Leg[] {
  const ls = flipV ? [...lines].reverse() : lines, first: 1 | -1 = flipU ? -1 : 1;
  if (!cells) {
    let dir = first; const out: Leg[] = [];
    for (const l of ls) { const xs = dir > 0 ? l.ints : [...l.ints].reverse(); for (const [a, b] of xs) out.push({ v: l.v, a, b, dir }); if (!oneWay && xs.length) dir = -dir as 1 | -1; }
    return out;
  }
  const groups: { v: number; a: number; b: number }[][] = []; let open: { v: number; a: number; b: number }[][] = [];
  for (const l of ls) {
    const next: typeof open = [];
    for (const [a, b] of l.ints) {
      const prev = open.filter(g => { const e = g[g.length - 1]!; return e.a < b && e.b > a; });
      const siblings = prev.length === 1 ? l.ints.filter(([c, d]) => { const e = prev[0]![prev[0]!.length - 1]!; return e.a < d && e.b > c; }).length : 0;
      const g = prev.length === 1 && siblings === 1 ? prev[0]! : (groups.push([]), groups[groups.length - 1]!);
      g.push({ v: l.v, a, b }); next.push(g);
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

type Run = { start: XY; end: XY; n: number; d: number; dir: XY; hdg: number; course: number };
type PreparedPass = { region: Area; altM: number; h: number; spec: PassSpec; geo: PassGeometry; lines: Line[]; lineSpacing: number; options: Leg[][]; toXY(p: XY): XY };

function preparePass(p: Project, f: Frame, region: Area, spec: PassSpec, h: number): PreparedPass | null {
  const s = p.settings, geo = passGeometry(s, spec, h);
  if (!geo) return null;
  const u: XY = [Math.sin(rad(spec.bearing)), Math.cos(rad(spec.bearing))], w: XY = [u[1], -u[0]];
  const uv = (q: XY): XY => [q[0] * u[0] + q[1] * u[1], q[0] * w[0] + q[1] * w[1]], toXY = (q: XY): XY => [q[0] * u[0] + q[1] * w[0], q[0] * u[1] + q[1] * w[1]];
  const conv = (a: Poly): Poly => ({ ring: a.ring.map(uv), holes: a.holes.map(x => x.map(uv)) }), poly = conv(toPoly(f, region));
  const skip = p.areas.filter(a => a.kind === 'nocapture').map(a => conv(toPoly(f, a)));
  const vs = poly.ring.map(q => q[1]), v0 = Math.min(...vs) - s.marginM, v1 = Math.max(...vs) + s.marginM, W = v1 - v0;
  const n = Math.max(1, Math.ceil(W / geo.maxLineSpacingM - 1e-6)) + 1, sp = W / (n - 1), lines: Line[] = [];
  for (let i = 0; i < n; i++) {
    const v = v0 + i * sp, inside = Math.min(Math.max(v, v0 + s.marginM), v1 - s.marginM);
    let ints = stripIntervals(poly, Math.min(v - sp / 2, inside - 0.01), Math.max(v + sp / 2, inside + 0.01)).map(([a, b]) => [a - s.marginM, b + s.marginM] as Interval);
    ints = merge(ints);
    for (const k of skip) ints = ints.flatMap(([a, b]) => { const cut = insideParts([a, v], [b, v], k); let t = 0; const out: Interval[] = []; for (const [x, y] of [...cut, [1, 1] as Interval]) { if (x - t > 1e-6) out.push([a + t * (b - a), a + x * (b - a)]); t = y; } return out; });
    lines.push({ v, ints });
  }
  const corners = s.entry === 'auto' ? [0, 1, 2, 3] : [s.entry];
  const options = corners.map(c => { const o = [false, true].map(cells => order(lines, (c & 1) > 0, (c & 2) > 0, cells, s.oneWay)); return pathLength(o[1]!) < pathLength(o[0]!) - 1 ? o[1]! : o[0]!; });
  return { region, h, altM: h + regionGround(p, region).offsetM, spec, geo, lines, lineSpacing: sp, options, toXY };
}
/** Picks region order and one entry corner per pass with the shortest total transit. */
function sequence(passes: PreparedPass[][], home: XY | null): { pass: PreparedPass; legs: Leg[] }[] {
  const perms = (n: number): number[][] => n <= 1 ? [[...Array(n).keys()]] : perms(n - 1).flatMap(q => Array.from({ length: n }, (_, i) => [...q.slice(0, i), n - 1, ...q.slice(i)]));
  let orders: number[][];
  if (passes.length <= 5) orders = perms(passes.length);
  else {                                      // nearest neighbour for many regions
    const c = passes.map(ps => { const l = ps[0]?.options[0]?.[0]; return l ? ps[0]!.toXY([l.a, l.v]) : [0, 0] as XY; }), left = c.map((_, i) => i), o: number[] = []; let at = home ?? c[0]!;
    while (left.length) { left.sort((a, b) => dist(at, c[a]!) - dist(at, c[b]!)); const i = left.shift()!; o.push(i); at = c[i]!; }
    orders = [o];
  }
  let best: { pass: PreparedPass; legs: Leg[] }[] = [], cost = Infinity;
  for (const o of orders) {
    const seq = o.flatMap(i => passes[i]!).filter(x => x.options.some(q => q.length)); let states: { c: number; at: XY | null; path: number[] }[] = [{ c: 0, at: home, path: [] }];
    for (const ps of seq) states = ps.options.map((legs, k) => {
      const a = ps.toXY(legEnds(legs[0]!)[0]), b = ps.toXY(legEnds(legs[legs.length - 1]!)[1]);
      const from = states.reduce((m, st) => st.c + (st.at ? dist(st.at, a) : 0) < m.c + (m.at ? dist(m.at, a) : 0) ? st : m);
      return { c: from.c + (from.at ? dist(from.at, a) : 0) + pathLength(legs), at: b, path: [...from.path, k] };
    });
    const end = states.reduce((m, st) => st.c + (home && st.at ? dist(st.at, home) : 0) < m.c + (home && m.at ? dist(m.at, home) : 0) ? st : m), c = end.c + (home && end.at ? dist(end.at, home) : 0);
    if (c < cost) { cost = c; best = seq.map((ps, i) => ({ pass: ps, legs: ps.options[end.path[i]!]! })); }
  }
  return best;
}

/** Turns one target line into photo runs: shifts oblique lines back so image centres fall on the target, then removes blocked parts. */
function makeRuns(s: Settings, pp: PreparedPass, l: Leg, bs: Barrier[]): { runs: Run[]; lostM: number } {
  const { spec, geo } = pp, course = norm360(spec.bearing + (l.dir < 0 ? 180 : 0)), hdg = s.heading === 'fixed' ? s.headingDeg : course;
  const c = centreOffset(pp.h, spec.pitch), shift: XY = [-c * Math.sin(rad(hdg)), -c * Math.cos(rad(hdg))];
  const [p, q] = legEnds(l).map(x => { const y = pp.toXY(x); return [y[0] + shift[0], y[1] + shift[1]] as XY; }) as [XY, XY];
  const dir: XY = [Math.sin(rad(course)), Math.cos(rad(course))], at = (o: XY, t: number): XY => [o[0] + dir[0] * t, o[1] + dir[1] * t], d = geo.photoSpacingM, L = dist(p, q);
  const n = Math.ceil(L / d - 1e-6), ext = (n * d - L) / 2, S = at(p, -ext), E = at(S, n * d);
  if (!blocked(at(S, -0.5), at(E, 1.5), bs)) return { runs: [{ start: S, end: E, n, d, dir, hdg, course }], lostM: 0 };
  let free: Interval[] = [[0, L]];
  for (const b of bs) free = free.flatMap(([a, z]) => { const A = at(p, a), Z = at(p, z), cut = z - a < 1e-6 ? [] : insideParts(A, Z, b.zone); let t = 0; const out: Interval[] = []; for (const [x, y] of [...cut, [1, 1] as Interval]) { if (x - t > 1e-9) out.push([a + t * (z - a), a + x * (z - a)]); t = y; } return out; });
  const runs: Run[] = [];
  for (const [a, z] of free) {
    const len = z - a - 2; if (len < 0) continue;           // keep 1 m from the barrier at both ends, for the overrun
    const k = Math.floor(len / d + 1e-9), s0 = at(p, a + 1 + (len - k * d) / 2);
    runs.push({ start: s0, end: at(s0, k * d), n: k, d, dir, hdg, course });
  }
  return { runs, lostM: L - free.reduce((t, [a, z]) => t + z - a, 0) };
}

export type GenerateResult = { mission: Mission | null; issues: Issue[] };
export type GenerateOptions = { bearing?: number; specs?: (bearing: number) => PassSpec[] };

function build(p: Project, f: Frame, b: number, opt: GenerateOptions): GenerateResult {
  const s = p.settings, h = planHeight(s), issues: Issue[] = [], regions = p.areas.filter(a => a.kind === 'region'), specs = (opt.specs ?? (x => passSpecs(s, x)))(b);
  const prepared = regions.map(r => specs.map(sp => preparePass(p, f, r, sp, h)).filter(x => x !== null));
  if (prepared.some(x => x.length < specs.length)) return { mission: null, issues: [{ code: 'pitch-horizon', severity: 'error' }] };
  const home = p.takeoff ? f.xy(p.takeoff.at) : null, seq = sequence(prepared, home), stop = s.execution === 'stop';
  const wps: Waypoint[] = [], caps: CaptureEvent[] = [], passes: PassInfo[] = [], pos: XY[] = []; let lost = 0, blockedLegs = 0, id = 0;
  const bsFor = new Map<number, Barrier[]>(), getBs = (alt: number) => { let v = bsFor.get(alt); if (!v) bsFor.set(alt, v = barriers(p, f, alt)); return v; };
  const push = (at: XY, o: Partial<Waypoint> & { heightM: number }) => {
    pos.push(at); wps.push({ id: `w${++id}`, at: f.ll(at), heightRef: 'takeoff', speed: s.transitSpeed, heading: { mode: 'course' }, pitch: { mode: 'fixed', deg: -90 }, poiId: null, cornerM: 0, trigger: { kind: 'none' }, actions: [], role: 'transit', passId: null, ...o });
  };
  const link = (to: XY, alt: number, pitch: number, role: Waypoint['role'] = 'transit', from = pos[pos.length - 1] ?? home) => {
    if (!from) return;
    const bs = getBs(alt), way = detour(from, to, bs);
    if (way === null) { blockedLegs++; return; }
    for (const q of way) push(q, { heightM: alt, role, pitch: { mode: 'fixed', deg: pitch } });
  };
  seq.forEach(({ pass, legs }, k) => {
    const pid = `p${k + 1}`, { spec, geo, altM } = pass, bs = getBs(altM); let lines = 0, photos = 0;
    for (const l of legs) {
      const { runs, lostM } = makeRuns(s, pass, l, bs); lost += lostM; if (runs.length) lines++;
      for (const r of runs) {
        const at = (o: XY, t: number): XY => [o[0] + r.dir[0] * t, o[1] + r.dir[1] * t], pitchOf = (i: number) => spec.schedule ? pitchAt(spec.schedule, i) : spec.pitch;
        const heading = { mode: 'fixed' as const, deg: r.hdg }, common = { heightM: altM, heading, passId: pid, speed: geo.speed };
        for (let i = 0; i <= r.n; i++) { const q = at(r.start, i * r.d), pt = pitchOf(i); caps.push({ id: `c${caps.length + 1}`, at: f.ll(q), heightM: altM, headingDeg: r.hdg, pitchDeg: pt, purpose: pt <= -85 ? 'nadir' : 'oblique', passId: pid }); photos++; }
        if (stop) {
          link(r.start, altM, spec.pitch);
          for (let i = 0; i <= r.n; i++) push(at(r.start, i * r.d), { ...common, role: 'stop', pitch: { mode: 'fixed', deg: pitchOf(i) }, speed: s.speed ?? Math.min(5, s.transitSpeed), actions: [{ type: 'stay', value: s.settleS }, { type: 'photo', value: 0 }, ...(s.cameraDelayS > 0 ? [{ type: 'stay' as const, value: s.cameraDelayS }] : [])] });
          continue;
        }
        const over = Math.min(1, 0.3 * r.d), pitch = { mode: 'fixed' as const, deg: spec.pitch }, a = at(r.start, -s.turnM), z = at(r.end, over + s.turnM);
        const inOk = s.turnM > 0 && !blocked(a, r.start, bs), outOk = s.turnM > 0 && !blocked(r.end, z, bs), S = inOk ? a : r.start;
        link(S, altM, spec.pitch);
        if (inOk) push(a, { ...common, role: 'runin', pitch, cornerM: s.turnM });
        const single = r.n === 0, legLen = r.n * r.d + over;
        push(r.start, { ...common, role: 'capture', pitch, cornerM: 0.2, trigger: s.trigger === 'time' ? { kind: 'time', valueS: single ? Math.ceil(legLen / geo.speed) + s.intervalS : s.intervalS } : { kind: 'distance', valueM: single ? legLen + 1 : r.d } });
        push(at(r.end, over), { ...common, role: 'runout', pitch, cornerM: outOk ? 0.2 : 1, speed: outOk ? geo.speed : s.transitSpeed });
        if (outOk) push(z, { ...common, role: 'runout', pitch, cornerM: s.turnM, speed: s.transitSpeed });
      }
    }
    passes.push({ id: pid, regionId: pass.region.id, purpose: spec.purpose, bearingDeg: spec.bearing, pitchDeg: spec.pitch, photoSpacingM: geo.photoSpacingM, lineSpacingM: pass.lineSpacing, speed: geo.speed, lines, photos });
  });
  if (!wps.length) return { mission: null, issues: [{ code: 'nothing-to-capture', severity: 'error' }] };
  if (home) link(home, wps[wps.length - 1]!.heightM, wps[wps.length - 1]!.pitch.mode === 'fixed' ? (wps[wps.length - 1]!.pitch as { deg: number }).deg : -90, 'return');
  const turns = stop ? null : fitCorners(wps, pos, (e, i) => !!envelopeBlocked(e, getBs(Math.min(...[i - 1, i, i + 1].map(k => wps[k]!.heightM)))));
  if (turns?.reduced.length) issues.push({ code: 'corner-reduced', severity: 'info', params: { count: turns.reduced.length }, waypoints: turns.reduced });
  if (turns?.shortLeg.length) issues.push({ code: 'corner-short-leg', severity: 'info', params: { count: turns.shortLeg.length, asked: s.turnM, used: Math.min(...turns.shortLeg.map(i => wps[i]!.cornerM)) }, waypoints: turns.shortLeg });
  if (blockedLegs) issues.push({ code: 'no-route', severity: 'error', params: { count: blockedLegs } });
  return { mission: { type: s.type, origin: 'auto', path: stop ? 'straight' : 'curved', waypoints: wps, captures: caps, passes, lostCaptureM: lost, settingsKey: settingsKey(p), gridBearingDeg: b }, issues };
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
  const s = p.settings, regions = p.areas.filter(a => a.kind === 'region');
  if (s.type === 'manual' && !opt.specs) return { mission: null, issues: [] };
  if (!regions.length) return { mission: null, issues: [{ code: 'no-region', severity: 'info' }] };
  const f = projectFrame(p), fixed = opt.bearing ?? s.bearing;
  if (!(planHeight(s) > 0)) return { mission: null, issues: [{ code: 'height-invalid', severity: 'error' }] };
  if (estimatePhotos(p, f) > 20000) return { mission: null, issues: [{ code: 'too-large', severity: 'error' }] };
  if (fixed !== null) return build(p, f, norm360(fixed), opt);
  const cands = new Set<number>(); for (let a = 0; a < 180; a += 15) cands.add(a);
  for (const r of regions) { const ring = r.ring.map(q => f.xy(q)); if (ring.length <= 12) ring.forEach((q, i) => cands.add(Math.round(bearing(q, ring[(i + 1) % ring.length]!) * 10 % 1800) / 10)); }
  let best: GenerateResult | null = null, cost = Infinity;
  const tryAngle = (a: number) => {
    const r = build(p, f, a, opt); if (!r.mission) { best ??= r; return; }
    const m = simulate(p, r.mission), c = (s.optimizeFor === 'energy' ? m.wh : s.optimizeFor === 'time' ? m.seconds : m.distanceM) + (r.issues.length ? 1e6 : 0) + r.mission.lostCaptureM * 1e-3;
    if (c < cost - 1e-6) { cost = c; best = r; }
  };
  for (const a of cands) tryAngle(a);
  const b0 = (best as GenerateResult | null)?.mission?.gridBearingDeg;
  if (b0 !== null && b0 !== undefined) for (const d of [-7, -3, 3, 7]) tryAngle(norm360(b0 + d));
  return best!;
}
function estimatePhotos(p: Project, f: Frame) {
  const s = p.settings, sp = passSpecs(s, 0).map(x => passGeometry(s, x, planHeight(s))).filter(x => x !== null);
  const area = p.areas.filter(a => a.kind === 'region').reduce((t, a) => { const r = a.ring.map(q => f.xy(q)), xs = r.map(q => q[0]), ys = r.map(q => q[1]); return t + (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); }, 0);
  return sp.reduce((t, g) => t + area / (g.photoSpacingM * g.maxLineSpacingM), 0);
}
