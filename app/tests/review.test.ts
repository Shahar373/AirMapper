// Regression tests for the independent review of v0.5.0 (F-01 to F-05). See docs/REVIEW_PHASE2_FINDINGS.md.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { analyse } from '../src/core/analysis.ts'; import { alternatives } from '../src/core/alternatives.ts';
import { barriers, cornerEnvelope, triangleHits } from '../src/core/avoid.ts';
import { calibration, recordRatio } from '../src/core/calibration.ts'; import { defaultBattery } from '../src/core/defaults.ts';
import { checkHeights } from '../src/core/elevation.ts'; import { batteryResult } from '../src/core/energy.ts';
import { changeWaypoints, emptyMission, newWaypoint } from '../src/core/edit.ts'; import { projectFrame, fitCorners } from '../src/core/planner.ts';
import { inPoly } from '../src/core/geo.ts'; import { parseProject, serialize } from '../src/io/project.ts';
import type { CalibrationRecord, HeightValue, Project, Waypoint, XY } from '../src/core/types.ts';
import { area, codes, F, near, O, plan, project, rect } from './helpers.ts';
const ground = (valueM: number, uncertaintyM = 0): HeightValue => ({ valueM, reference: 'takeoff', datum: null, source: 'test', uncertaintyM });
const wp = (x: number, y: number, heightM: number, o: Partial<Waypoint> = {}): Waypoint => ({ ...newWaypoint(F.ll([x, y]), heightM, 5), ...o });
const manual = (p: Project, waypoints: Waypoint[], path: 'curved' | 'straight' = 'straight'): Project => ({ ...p, settings: { ...p.settings, type: 'manual' }, mission: { ...emptyMission(), path, waypoints } });

test('F-01 missing take-off: feasibility is unknown, survey values are partial', () => {
  const with_ = plan(project({ bearing: 0 })), without = plan({ ...project({ bearing: 0 }), takeoff: null }), v = without.a.feasibility;
  assert.deepEqual([v.status, v.scope, v.battery], ['unknown', 'survey', 'unknown']); assert.equal(with_.a.feasibility.status, 'feasible'); assert.equal(with_.a.feasibility.scope, 'complete');
  assert.equal(without.a.sim!.complete, false); for (const k of ['outbound', 'return', 'climb', 'descent', 'takeoffLanding']) assert.equal(without.a.sim!.by[k], undefined, k); assert.ok(without.a.sim!.wh < with_.a.sim!.wh); assert.equal(without.a.returns, null);
});
test('F-01 missing take-off: a survey that alone exceeds the battery is infeasible', () => { const v = plan({ ...project({ bearing: 0 }, [area('region', rect(0, 0, 700, 700))]), takeoff: null }).a; assert.equal(v.feasibility.status, 'infeasible'); assert.ok(codes(v).includes('battery-no-survey')); });
test('F-01 missing take-off: alternatives are never marked as fitting', () => { const r = alternatives({ ...project({ bearing: 0 }), takeoff: null }); assert.ok(r.alternatives.length > 0); assert.ok(r.alternatives.every(a => !a.fits)); });
test('F-01 distant take-off and a moved take-off change the verdict', () => {
  const p = project({ bearing: 0 }), at = (x: number) => plan({ ...p, takeoff: { ...p.takeoff!, at: F.ll([x, 0]) } }).a, a = at(-10), b = at(-1500), c = at(-6000);
  assert.equal(a.feasibility.status, 'feasible'); assert.ok(b.sim!.wh > a.sim!.wh + 2); near(b.sim!.by.outbound!.m - a.sim!.by.outbound!.m, 1490, 60); assert.equal(c.feasibility.status, 'infeasible'); assert.ok(codes(b).includes('vlos'));
});

test('F-02 each waypoint is compared with its own ground, not with the highest region', () => {
  const A = area('region', rect(0, 0, 100, 100), [], 'A' as never), B = area('region', rect(200, 0, 300, 100), [], 'B' as never); A.ground = ground(0); B.ground = ground(30);
  const p = manual(project({ maxHeightM: 50 }, [A, B]), [wp(50, 50, 70), wp(250, 50, 70)]), a = analyse(p), i = a.issues.find(x => x.code === 'waypoint-above-limit')!;
  assert.deepEqual(i.waypoints, [0]); assert.equal(i.params!.agl, 70); assert.equal(a.feasibility.status, 'infeasible'); const h = checkHeights(p, p.mission!, projectFrame(p)); near(h.maxAglM!, 70, 1e-6); near(h.minAglM!, 40, 1e-6);
  assert.ok(codes(a).includes('ground-unknown'), 'the gap between the regions has no height data');
});
test('F-02 negative offsets and legs between valid waypoints', () => {
  const low = area('region', rect(0, 0, 100, 100)), pit = area('region', rect(100, 0, 200, 100)), end = area('region', rect(200, 0, 300, 100)); low.ground = ground(0); pit.ground = ground(-20); end.ground = ground(0);
  const p = manual(project({ maxHeightM: 50 }, [low, pit, end]), [wp(50, 50, 45), wp(250, 50, 45)]), a = analyse(p); assert.ok(!codes(a).includes('waypoint-above-limit')); const i = a.issues.find(x => x.code === 'leg-above-limit')!; assert.equal(i.params!.agl, 65); assert.deepEqual(i.waypoints, [0, 1], 'the leg and the straight return both cross the pit');
  const q = analyse(manual(project({ maxHeightM: 50 }, [pit]), [wp(120, 50, 31), wp(180, 50, 29)])); assert.deepEqual(q.issues.find(x => x.code === 'waypoint-above-limit')!.waypoints, [0]);
});
test('F-02 uncertainty is kept, unknown ground is flagged, and other limits have their own reference', () => {
  const r = area('region', rect(0, 0, 100, 100)); r.ground = ground(0, 3); const p = manual(project({ maxHeightM: 50 }, [r]), [wp(20, 50, 48), wp(80, 50, 40)]); assert.deepEqual(analyse(p).issues.find(x => x.code === 'agl-marginal')!.waypoints, [0]);
  const far = analyse(manual(project({ maxHeightM: 50 }, [r]), [wp(20, 50, 40), wp(400, 50, 60)])); assert.ok(codes(far).includes('waypoint-maybe-above')); assert.ok(!codes(far).includes('waypoint-above-limit'));
  const rel = { ...p, settings: { ...p.settings, maxRelativeM: 45, maxAmslM: 100 } }; let c = analyse(rel); assert.deepEqual(c.issues.find(x => x.code === 'relative-above-limit')!.waypoints, [0]); assert.ok(codes(c).includes('amsl-unknown'));
  c = analyse({ ...rel, takeoff: { at: O, ground: { valueM: 55, reference: 'orthometric', datum: 'EGM2008', source: 'test', uncertaintyM: 1 } } }); assert.deepEqual(c.issues.find(x => x.code === 'amsl-above-limit')!.waypoints, [0]);
  c = analyse({ ...rel, takeoff: { at: O, ground: { valueM: 55, reference: 'ellipsoidal', datum: 'WGS 84', source: 'test', uncertaintyM: 1 } } }); assert.ok(codes(c).includes('amsl-unknown'), 'an ellipsoidal height is not used as sea level');
});

const corridorArea = () => [area('nofly', rect(20, 20, 200, 200))];
test('F-03 the whole swept corner is checked, not only the chord', () => {
  // A thin barrier inside the corner: both legs and the chord between the cut points miss it, a wide turn does not.
  const thin = area('nofly', rect(-9, 7, -7, 9)), p = project({ noFlyMarginM: 0, horizontalUncertaintyM: 0 }, [thin]), pos: XY[] = [[-40, 0], [0, 0], [0, 40]], z = barriers(p, projectFrame(p), 30)[0]!.zone;
  assert.equal(triangleHits(...cornerEnvelope(...pos as [XY, XY, XY], 17), z), true); assert.equal(triangleHits(...cornerEnvelope(...pos as [XY, XY, XY], 5), z), false);
  const w = [wp(-40, 0, 30), wp(0, 0, 30, { cornerM: 17 }), wp(0, 40, 30)], a = analyse(manual(p, w, 'curved')); assert.deepEqual(a.issues.find(x => x.code === 'corner-conflict')!.waypoints, [1]); assert.equal(a.feasibility.status, 'infeasible');
  assert.ok(!codes(analyse(manual(p, w, 'straight'))).includes('corner-conflict'), 'Straight Lines is a valid way out');
});
test('F-03 a corner is shrunk until it is clear, checked again and reported', () => {
  const z = barriers(project({ noFlyMarginM: 0, horizontalUncertaintyM: 0 }, [area('nofly', rect(-9, 7, -7, 9))]), F, 30)[0]!.zone, pos: XY[] = [[-40, 0], [0, 0], [0, 40]], w = [wp(-40, 0, 30), wp(0, 0, 30, { cornerM: 17, role: 'runout' }), wp(0, 40, 30)];
  const r = fitCorners(w, pos, e => triangleHits(...e, z)); assert.deepEqual(r.reduced, [1]); assert.ok(w[1]!.cornerM < 17 && w[1]!.cornerM >= 0.2); assert.equal(triangleHits(...cornerEnvelope(...pos as [XY, XY, XY], w[1]!.cornerM), z), false);
});
test('F-03 generated routes: every swept corner stays outside the margin plus uncertainty', () => {
  const cases = { narrow: [area('region', rect(0, 0, 60, 60)), area('region', rect(120, 0, 180, 60)), area('nofly', rect(80, -200, 95, 25)), area('nofly', rect(80, 45, 95, 300))], concave: [area('region', rect(-40, 40, 0, 80)), area('region', rect(100, 40, 140, 80)), area('nofly', [[20, 0], [80, 0], [80, 120], [65, 120], [65, 20], [35, 20], [35, 120], [20, 120]])], sharp: [area('region', [[0, 0], [150, 12], [10, 40]]), area('nofly', [[60, 45], [160, 25], [165, 60]])] };
  for (const [name, areas] of Object.entries(cases)) for (const type of ['nadir', 'oblique'] as const) {
    const { p, m, a } = plan(project({ type, bearing: 0, noFlyMarginM: 5, horizontalUncertaintyM: 1.5 }, areas, F.ll([-20, -20]))), f = projectFrame(p), pos = m.waypoints.map(w => f.xy(w.at)), raw = areas.filter(x => x.kind === 'nofly').map(x => x.ring.map(q => f.xy(q)));
    assert.ok(!codes(a).some(c => c === 'corner-conflict' || c.startsWith('nofly')), `${name} ${codes(a)}`);
    for (let i = 1; i < pos.length - 1; i++) { const e = cornerEnvelope(pos[i - 1]!, pos[i]!, pos[i + 1]!, m.waypoints[i]!.cornerM); for (let u = 0; u <= 6; u++) for (let v = 0; v <= 6 - u; v++) { const s = (6 - u - v) / 6, q: XY = [e[0][0] * u / 6 + e[1][0] * v / 6 + e[2][0] * s, e[0][1] * u / 6 + e[1][1] * v / 6 + e[2][1] * s]; for (const r of raw) assert.ok(clear(q, r) >= 6.49, `${name} ${type} corner ${i}: ${clear(q, r)}`); } }
  }
});
const clear = (q: XY, r: XY[]) => inPoly(q, { ring: r, holes: [] }) ? 0 : Math.min(...r.map((a, i) => { const b = r[(i + 1) % r.length]!, dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + t * dx - q[0], a[1] + t * dy - q[1]); }));
test('F-03 a manual edit of the curve size is validated', () => {
  const { p, m } = plan(project({ bearing: 0 }, [area('region', rect(0, 0, 60, 60)), area('region', rect(200, 0, 260, 60)), ...[area('nofly', rect(100, -40, 130, 70))]])), i = m.waypoints.findIndex(w => w.role === 'transit'); assert.ok(i > 0);
  const q = { ...p, mission: changeWaypoints(m, new Set([m.waypoints[i]!.id]), () => ({ cornerM: 45 })) }; assert.ok(codes(analyse(q)).includes('corner-conflict')); void corridorArea;
});

test('F-04 planned return, end of mission and emergency return are different things', () => {
  const nf = area('nofly', rect(-60, 60, 140, 80)), { p, m, a } = plan(project({ bearing: 90 }, [area('region', rect(0, 100, 120, 200)), nf], F.ll([40, 0]))), r = a.returns!;
  assert.ok(m.waypoints.some(w => w.role === 'return'), 'the planned return goes around the barrier'); assert.equal(r.plannedDetour, m.waypoints.filter(w => w.role === 'return').length); assert.ok(!codes(a).includes('nofly-return'));
  assert.ok(r.paths.some(x => x.status === 'conflict' && x.noFly.length), 'a straight emergency return crosses it'); assert.ok(codes(a).includes('rth-conflict')); assert.ok(codes(a).includes('rth-altitude-unset')); assert.equal(r.rthAltM, null);
  assert.ok(r.paths.some(x => x.reason === 'end') && r.paths.some(x => x.reason === 'farthest' || x.waypoint === m.waypoints.length - 1));
  const q = analyse({ ...p, returnHome: { rthAltitudeM: 80, rthSpeed: 8 } }).returns!; assert.ok(q.paths.every(x => x.altM === 80 && x.climbM === 30)); assert.ok(q.paths.every(x => x.wh > r.paths.find(y => y.waypoint === x.waypoint)!.wh));
});
test('F-04 obstacles depend on the assumed altitude; missing data stays unknown', () => {
  const o = area('obstacle', rect(40, 20, 60, 40)); o.obstacleHeight = { ...ground(45), reference: 'agl' }; const p = project({ bearing: 0 }, [area('region', rect(20, 100, 80, 160)), o], F.ll([50, 0])); const run = (alt: number) => { const g = plan({ ...p, returnHome: { rthAltitudeM: alt, rthSpeed: 8 } }); return g.a.returns!.paths; };
  assert.ok(run(50).some(x => x.obstacles.length)); assert.ok(run(70).every(x => !x.obstacles.length)); assert.ok(run(70).every(x => x.unknownShare > 0 && x.status === 'unknown')); o.obstacleHeight = { ...ground(0), valueM: null, reference: 'agl' }; assert.ok(run(100).some(x => x.unknownObstacles.length && x.status !== 'clear'));
});
test('F-04 energy at a position is the plan so far plus the way home', () => { const { a } = plan(project({ bearing: 0 })), e = a.returns!.paths.at(-1)!; near(e.remainingNominalPct, a.battery!.remainingNominalPct, 1.5); assert.ok(a.returns!.paths[0]!.remainingNominalPct > e.remainingNominalPct); });

const rec = (use: number, o: Partial<CalibrationRecord> = {}): CalibrationRecord => ({ id: 'r' + use, date: '2026-01-01', use: true, startPct: 100, endPct: 100 - use, modelWh: 20, capacityWh: 40, plannedS: 600, actualS: 640, route: '', distanceM: 1000, windSpeed: 2, temperatureC: 20, condition: '', note: '', ...o });
test('F-05 without records the baseline stays; one flight neither fixes the factor nor removes the margin', () => {
  const b = defaultBattery(); assert.deepEqual([calibration(b).factor, calibration(b).source], [1, 'none']); near(recordRatio(rec(60))!, 1.2, 1e-9);
  const one = calibration({ ...b, records: [rec(60)] }); assert.ok(one.factor > 1.1 && one.factor < 1.2, String(one.factor)); assert.equal(one.suggestedMargin, null); near(one.measured!, 1.2, 1e-9); const r = batteryResult(10, { ...b, records: [rec(60)] }); near(r.conservativeWh / r.nominalWh, 1.45, 1e-9); assert.equal(r.calibrated, true);
});
test('F-05 several flights converge, disagreement widens the range, disabled and invalid records are ignored', () => {
  const b = defaultBattery(), c = (...r: CalibrationRecord[]) => calibration({ ...b, records: r }), same = c(...[60, 60, 60, 60, 60].map(x => rec(x))), mixed = c(rec(45), rec(60), rec(80)); near(same.factor, 1.2, 0.02); assert.ok(same.suggestedMargin! >= 1.15 && same.suggestedMargin! < 1.45); assert.ok(mixed.remaining! > same.remaining!); assert.ok(mixed.suggestedMargin! >= mixed.worst!);
  assert.equal(c(rec(60), rec(90, { use: false }), rec(-5), rec(1)).n, 1); assert.equal(calibration({ ...b, factor: 1.3, calibrated: { date: 'x', note: '' } }).factor, 1.3);
});

test('a v0.5 project opens: geometry and mission are kept, new fields get neutral values', () => {
  const text = readFileSync(new URL('../../fixtures/project-v0.5.airmapper.json', import.meta.url), 'utf8'), old = JSON.parse(text), p = parseProject(text); assert.equal(old.schemaVersion, 1); assert.equal(p.schemaVersion, 2);
  assert.deepEqual(p.areas, old.areas); assert.deepEqual(p.takeoff, old.takeoff); assert.deepEqual(p.mission!.waypoints, old.mission.waypoints); assert.deepEqual(p.mission!.captures, old.mission.captures); for (const [k, v] of Object.entries(old.settings)) assert.deepEqual((p.settings as never as Record<string, unknown>)[k], v, k);
  assert.deepEqual(p.battery.records, []); assert.deepEqual(p.terrain, []); assert.equal(p.returnHome.rthAltitudeM, null); assert.deepEqual(parseProject(serialize(p)), p);
});
