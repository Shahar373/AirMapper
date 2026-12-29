// Phase 4 review of terrain and geometry: steep, broken, missing and overlapping ground, tight obstacles, edits and saved files.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Area, Mission, Project, Settings, TerrainLayer, XY } from '../src/core/types.ts';
import { generate, projectFrame, settingsKey } from '../src/core/planner.ts'; import { analyse } from '../src/core/analysis.ts'; import { regionGround } from '../src/core/heights.ts'; import { elevation } from '../src/core/elevation.ts';
import { dist, inPoly } from '../src/core/geo.ts'; import { toPoly } from '../src/core/avoid.ts'; import { parseProject, serialize } from '../src/io/project.ts';
import { area, codes, F, near, project, rect, terrain } from './helpers.ts';
const R = [area('region', rect(20, 20, 140, 120))];
const make = (z: (x: number, y: number) => number, s: Partial<Settings> = {}, areas: Area[] = R, more: TerrainLayer[] = []): Project => ({ ...project({ type: 'nadir', altitudeMode: 'agl', heightM: 40, ...s }, areas), terrain: [terrain(z), ...more] });
const fly = (p: Project) => { const g = generate(p), q = { ...p, mission: g.mission }; return { p: q, m: g.mission!, a: analyse(q, g.issues, 200) }; };
const errors = (a: { issues: { code: string; severity: string }[] }) => a.issues.filter(i => i.severity === 'error' && !i.code.startsWith('battery')).map(i => i.code);
/** Real height above the formula ground, every half metre of every leg. */
const clearance = (p: Project, m: Mission, z: (x: number, y: number) => number) => { const f = projectFrame(p), z0 = z(0, 0); let lo = Infinity, hi = -Infinity; for (let i = 1; i < m.waypoints.length; i++) { const a = m.waypoints[i - 1]!, b = m.waypoints[i]!, qa = f.xy(a.at), qb = f.xy(b.at), n = Math.ceil(dist(qa, qb) * 2) || 1; for (let k = 0; k <= n; k++) { const t = k / n, ll = f.ll([qa[0] + (qb[0] - qa[0]) * t, qa[1] + (qb[1] - qa[1]) * t]), [x, y] = F.xy(ll), c = a.heightM + (b.heightM - a.heightM) * t - (z(x, y) - z0); lo = Math.min(lo, c); hi = Math.max(hi, c); } } return { lo, hi }; };

test('an area over two terrain layers uses the relief of both', () => {
  // v0.9.0 took the first layer that had any height, so the hill in the second layer was not part of the relief.
  const half = (from: number, to: number, z: number) => terrain((x, y) => x >= from && x < to ? z + 0 * y : NaN), p = { ...project({}, R), terrain: [half(-500, 80, 10), half(75, 500, 35)] };
  p.takeoff = { ...p.takeoff!, ground: { valueM: 10, reference: 'orthometric', datum: 'test', source: 'manual', uncertaintyM: 0 } }; const g = regionGround(p, R[0]!); near(g.minM, 0, 0.1); near(g.maxM, 25, 0.1); assert.ok(g.missing < 0.05);
});
test('a narrow peak between the lattice points is part of the relief', () => {
  // One 5 m cell in a 600 m wide area. The lattice of v0.9.0 had a point every 25 m.
  const big = [area('region', rect(-300, -300, 300, 300))], p = make((x, y) => Math.abs(x - 40) < 1 && Math.abs(y - 65) < 1 ? 30 : 0, {}, big); near(regionGround(p, big[0]!).maxM, 30, 0.1);
});
test('ground far below take-off: heights are negative and stay correct', () => { const z = (x: number, y: number) => -45 * Math.min(1, Math.max(0, Math.hypot(x, y) - 5) / 15), r = fly(make(z)), c = clearance(r.p, r.m, z); assert.deepEqual(errors(r.a), []); assert.ok(r.m.waypoints.some(w => w.heightM < 0)); assert.ok(c.lo > 25 && c.hi < 50.5, `${c.lo}..${c.hi}`); });
test('steep slope: the band is kept or the conflict is an error', () => { for (const k of [0.3, 0.6, 1]) { const z = (x: number) => Math.max(0, x) * k, r = fly(make(z)), c = clearance(r.p, r.m, z), e = errors(r.a); if (!e.length) assert.ok(c.lo > 10 && c.hi <= 50.6, `slope ${k}: ${c.lo}..${c.hi}`); assert.ok(e.length === 0 || e.every(x => /limit|terrain|leg|clearance/.test(x)), e.join()); } });
test('a cliff inside the area is never flown through', () => { const z = (x: number) => x > 82 ? 28 : 0, r = fly(make(z)), c = clearance(r.p, r.m, (x, y) => { const e = elevation(r.p, projectFrame(r.p)).ground(projectFrame(r.p).xy(F.ll([x, y]))); return e.known ? e.zM + z(0) : 0; }); assert.ok(c.lo > 5 || errors(r.a).length, `${c.lo} ${errors(r.a)}`); });
test('missing cells are unknown ground, not height zero', () => {
  const r = fly(make((x, y) => x > 60 && x < 100 && y > 50 && y < 90 ? NaN : 12)), e = elevation(r.p, projectFrame(r.p)), g = e.ground(projectFrame(r.p).xy(F.ll([80, 70]))); assert.equal(g.known, false); assert.ok(codes(r.a).includes('ground-unknown')); assert.ok(regionGround(r.p, R[0]!).missing > 0.05);
});
test('ground model wins over a surface model; changing the source makes the mission stale', () => {
  const dsm = { ...terrain(() => 22), role: 'surface' as const, kind: 'DSM' as const }, p = make(() => 10, {}, R, [dsm]); for (const l of [p.terrain, [...p.terrain].reverse()]) { const q = { ...p, terrain: l }, g = elevation(q, projectFrame(q)).ground([80, 70]); near(g.zM, 0, 0.05); }
  const r = fly(p), q: Project = { ...r.p, terrain: [terrain(x => x * 0.2)] }; assert.notEqual(settingsKey(q), settingsKey(r.p)); assert.ok(codes(analyse(q, [], 100)).includes('stale'));
});
test('a thin object in the surface model between two waypoints is found', () => { const pole = { ...terrain((x, y) => Math.abs(x - 80) < 3 && Math.abs(y - 60) < 200 ? 41 : 0), role: 'surface' as const, kind: 'DSM' as const }, r = fly(make(() => 0, {}, R, [pole])); assert.ok(codes(r.a).includes('surface-clearance') || r.m.waypoints.every(w => w.heightM > 45), codes(r.a).join()); });
test('two buildings a few metres apart are passed around, not between', () => {
  const tall = (a: XY[], n: string): Area => ({ ...area('building', a, [], n as 'building'), obstacleHeight: { valueM: 60, reference: 'takeoff', datum: null, source: 'manual', uncertaintyM: null } }), b1 = tall(rect(60, 40, 78, 100), 'A'), b2 = tall(rect(81, 40, 99, 100), 'B'), p = project({ type: 'nadir', heightM: 40 }, [area('region', rect(20, 20, 140, 120)), b1, b2]), r = fly(p), f = projectFrame(r.p), gap = rect(76, 38, 83, 102);
  assert.deepEqual(errors(r.a), []); for (let i = 1; i < r.m.waypoints.length; i++) { const a = f.xy(r.m.waypoints[i - 1]!.at), b = f.xy(r.m.waypoints[i]!.at), n = Math.ceil(dist(a, b)) || 1; for (let k = 0; k <= n; k++) assert.ok(!inPoly([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], toPoly(f, { ring: gap.map(F.ll), holes: [] }))); }
});
test('U-shaped No Fly: no leg and no rounded corner enters it', () => {
  const U: XY[] = [[50, 40], [110, 40], [110, 100], [95, 100], [95, 55], [65, 55], [65, 100], [50, 100]]; for (const type of ['nadir', 'double', 'altpitch'] as const) { const r = fly(project({ type, heightM: 40 }, [area('region', rect(20, 20, 140, 120)), area('nofly', U)])), f = projectFrame(r.p), z = toPoly(f, r.p.areas[1]!); assert.deepEqual(errors(r.a), [], type); for (let i = 1; i < r.m.waypoints.length; i++) { const a = f.xy(r.m.waypoints[i - 1]!.at), b = f.xy(r.m.waypoints[i]!.at), n = Math.ceil(dist(a, b) * 2) || 1; for (let k = 0; k <= n; k++) assert.ok(!inPoly([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], z), type); } }
});
test('a waypoint moved by hand is checked against zones, ground and timing again', () => {
  const r = fly({ ...make((x) => x > 100 ? 25 : 0), areas: [...R, area('nofly', rect(200, 50, 240, 90))] }), k = Math.floor(r.m.waypoints.length / 2), edit = (o: object): Project => ({ ...r.p, mission: { ...r.m, origin: 'edited', waypoints: r.m.waypoints.map((w, i) => i === k ? { ...w, ...o } : w) } });
  assert.ok(codes(analyse(edit({ at: F.ll([220, 70]) }), [], 100)).some(c => c.startsWith('nofly-'))); assert.ok(codes(analyse(edit({ heightM: 3 }), [], 100)).some(c => c === 'terrain-collision' || c === 'waypoint-low')); assert.ok(codes(analyse(edit({ heightM: 95 }), [], 100)).includes('waypoint-above-limit'));
});
test('a project with terrain, holes and edits gives the same analysis after saving and loading', () => {
  const r = fly({ ...make((x, y) => 8 * Math.sin(x / 40) + y * 0.05), areas: [area('region', rect(20, 20, 140, 120), [rect(60, 50, 80, 70)]), area('nofly', rect(100, 60, 115, 80))] }), q = (parseProject(serialize(r.p)) as Project), b = analyse(q, [], 200), pick = (a: typeof b) => [a.predicted!.captures.length, a.sim!.wh, a.coverage!.share3, a.legs.length, a.timing!.violations.length]; assert.deepEqual(pick(b), pick(analyse(r.p, [], 200))); assert.equal(settingsKey(q), settingsKey(r.p));
});
test('narrow corridor with sharp corners: photos on the axis, no silent loss', () => {
  const line: XY[] = [[0, 0], [90, 0], [20, 25], [120, 40]], p = project({ type: 'corridor', heightM: 40 }, []); const ring: XY[] = [[0, -6], [95, -6], [40, 20], [122, 34], [118, 46], [10, 30], [60, 6], [0, 6]]; p.areas = [{ ...area('region', ring), corridor: { line: line.map(F.ll), widthM: 12, widths: null } } as Area]; const r = fly(p); assert.ok(r.a.coverage!.share1 > 0.99, String(r.a.coverage!.share1)); assert.deepEqual(errors(r.a), []);
});
test('crossing between two regions respects a zone between them', () => { const r = fly(project({ type: 'nadir', heightM: 40 }, [area('region', rect(0, 0, 60, 60), [], 'a' as 'region'), area('region', rect(140, 0, 200, 60), [], 'b' as 'region'), area('nofly', rect(85, -60, 115, 120))])); assert.deepEqual(errors(r.a), []); assert.equal(new Set(r.a.overlaps.map(o => o.pass.regionId)).size, 2); });
test('a surface model with a gap: the length without a clearance check is reported', () => {
  const dsm = (gap: boolean) => ({ ...terrain((x) => gap && x > 60 && x < 90 ? NaN : 5), role: 'surface' as const, kind: 'DSM' as const }), codes = (gap: boolean) => fly(make(() => 0, {}, R, [dsm(gap)])).a.issues.filter(i => i.code === 'surface-unknown');
  assert.equal(codes(false).length, 0); const i = codes(true)[0]!; assert.equal(i.severity, 'warning'); assert.ok(Number(i.params!.length) > 50, String(i.params!.length));
});
