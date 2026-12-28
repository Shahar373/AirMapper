// Spacing, speed, interval, blur and gimbal limits must all hold at once in the finished route (review finding F-07).
import test from 'node:test'; import assert from 'node:assert/strict';
import { CAMERAS } from '../src/core/defaults.ts'; import { solveCapture } from '../src/core/capture.ts'; import { nadirGsd } from '../src/core/camera.ts';
import { projectFrame } from '../src/core/planner.ts'; import { generate } from '../src/core/planner.ts'; import { analyse } from '../src/core/analysis.ts'; import { timing } from '../src/core/timing.ts'; import { evaluatePass } from '../src/core/smart3d.ts';
import type { MissionType, Settings } from '../src/core/types.ts'; import { area, codes, near, plan, project, rect, terrain } from './helpers.ts';
const times = (o: Partial<Settings>) => { const { p, m, a, issues } = plan(project(o)); return { p, m, a, issues, t: timing(p, m, projectFrame(p)) }; };

test('F-07 counterexample 1: a time trigger no longer shrinks the spacing of a turning gimbal', () => {
  // v0.9.0: 4.62 m and 1.54 m/s, which gives 0.57 px of blur against a limit of 0.5 px.
  const { m, t } = times({ type: 'altpitch', trigger: 'time' }); assert.deepEqual(t.violations, []); assert.ok(m.passes[0]!.photoSpacingM > 5.3); assert.ok(t.worst.gimbalBlurPx > 0);
  assert.deepEqual(times({ type: 'triple', trigger: 'time' }).t.violations, []); assert.deepEqual(times({ type: 'asym', trigger: 'time' }).t.violations, []);
});
test('F-07 counterexample 2: a time trigger with a manual speed that loses overlap is an error with its reason', () => {
  const { a } = times({ type: 'nadir', trigger: 'time', speed: 10, maxBlurPx: 1 }); const i = a.issues.find(x => x.code === 'speed-interval'); assert.equal(i?.severity, 'error'); near(i!.params!.max as number, 3.6, 0.01); assert.equal(a.feasibility.status, 'infeasible');
});
test('F-07 counterexample 3: a time trigger on a facade keeps the planned spacing', () => {
  const b = area('building', rect(40, 40, 80, 60)); b.obstacleHeight = { valueM: 20, reference: 'takeoff', datum: null, source: 'manual', uncertaintyM: null };
  const { a, m } = plan(project({ type: 'facade', trigger: 'time', speed: 0.5 }, [b])); near(m.passes[0]!.photoSpacingM, 1.5, 1e-9); assert.ok(!codes(a).includes('plan-mismatch')); assert.equal(a.comparison!.missing, 0);
});
test('move then hold really holds: the gimbal is still before the photo and until the readout ends', () => {
  const { t, m } = times({ type: 'altpitch', patternMode: 'hold', gimbalSettleS: 0.6 }); assert.ok(t.photos.slice(1).every(x => x.settledS >= 0.58 && x.heldS >= 0.32 && x.rate === 0)); assert.ok(t.transitions > 50); assert.equal(t.worst.gimbalBlurPx, 0);
  assert.ok(m.waypoints.length < 3 * m.captures.length);
  // Without settling time two waypoints per change are enough.
  assert.ok(times({ type: 'altpitch', patternMode: 'hold', gimbalSettleS: 0 }).m.waypoints.length < m.waypoints.length);
});
test('lines of one pass are judged with their own speed', () => {
  // v0.9.0 used the speed of the first line for all of them and reported a gimbal blur that does not happen.
  const { p, m, a, t } = times({ type: 'asym', customPattern: '-90 / -90 -90 -60' }); assert.deepEqual(t.violations, []); assert.ok(!codes(a).includes('gimbal-blur')); assert.ok(evaluatePass(p, m.passes[0]!).gimbalRate > 5); assert.equal(m.passes[0]!.speeds!.length, 2);
});
test('an impossible combination is named, not relaxed', () => {
  const p = project({ type: 'triple', patternMode: 'hold', heightM: 15, frontOverlap: 0.9, sparseFrontOverlap: 0.9 }), g = generate(p), a = analyse({ ...p, mission: g.mission }, g.issues, 200); assert.ok(codes(a).includes('capture-infeasible'), codes(a).join()); assert.equal(a.feasibility.status, 'infeasible');
});
test('the solution explains itself with the final numbers', () => {
  const s = { ...project().settings, type: 'altpitch' as const }, x = solveCapture({ s, cam: CAMERAS['12MP'], needM: 5.405, gsd: nadirGsd(CAMERAS['12MP'], 50), cycle: [-90, -60] }); assert.equal(x.spacingM, 5.4); assert.ok(x.feasible); assert.equal(x.limit.limit, 'gimbal');
  assert.deepEqual(x.checks.map(c => c.id), ['spacing', 'interval', 'blur', 'gimbal-rate', 'gimbal-blur', 'aircraft']); const next = solveCapture({ s, cam: CAMERAS['12MP'], needM: 5.405, gsd: nadirGsd(CAMERAS['12MP'], 50), cycle: [-90, -60], manual: x.speed + 0.02 }); assert.ok(!next.feasible, 'the chosen speed is the fastest one');
});
/** Same recurrence as tests/random.test.ts. */
const rng = (seed: number) => { let s = seed >>> 0; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; for (let i = 0; i < 3; i++) r(); return r; };
for (const manual of [false, true]) for (const part of [0, 1]) test(`property: every limit holds together, ${manual ? 'manual' : 'automatic'} speed, part ${part + 1}`, () => {
  let checked = 0, refused = 0;
  for (let i = 0; i < 110; i++) {
    const seed = 104729 * (part * 110 + i + 1) + (manual ? 7 : 0), r = rng(seed), R = (a: number, b: number) => a + (b - a) * r(), P = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!;
    const o: Partial<Settings> = { type: P<MissionType>(['nadir', 'oblique', 'double', 'sparse', 'altline', 'altpitch', 'altpitch', 'triple', 'asym']), patternMode: P(['legstart', 'hold']), trigger: P(['distance', 'time']), heightM: R(15, 60), maxHeightM: 60, frontOverlap: R(0.5, 0.92), sideOverlap: R(0.5, 0.8), sparseFrontOverlap: R(0.4, 0.9), intervalS: P([2, 2.5, 3, 5]), shutterInv: P([200, 500, 1000, 2000]), maxBlurPx: R(0.2, 2), gimbalRate: R(10, 100), gimbalSettleS: P([0, 0.3, 1]), triggerLatencyS: P([0, 0.3, 1]), ratio: P([1, 2, 3, 4]), secondPitch: -R(40, 80), customPattern: P(['-90 -90 -60 / -90', '-90 / -60 -45', '-70 -90 / -50 / -90 -90 -90 -45']), bearing: R(0, 180), speed: manual ? R(0.3, 9) : null };
    const p = project(o, [area('region', rect(20, 20, R(60, 110), R(60, 110)))]), g = generate(p), at = `seed ${seed} ${o.type} ${o.patternMode} ${o.trigger}`; if (!g.mission) { assert.ok(g.issues.some(x => x.severity === 'error'), at); continue; }
    const q = { ...p, mission: g.mission }, a = analyse(q, g.issues, 100), errors = a.issues.filter(x => x.severity === 'error' && !/^battery|above-limit|^leg-above/.test(x.code)).map(x => x.code), v = a.timing!.violations;
    if (!errors.length) { checked++; assert.deepEqual(v, [], at); assert.equal(a.comparison!.missing + a.comparison!.extra, 0, at); for (const e of a.evaluations) for (const x of e.angles) { const want = e.pass.purpose === 'oblique' && o.type === 'sparse' || x.pitch !== e.pass.pitchDeg ? o.sparseFrontOverlap! : o.frontOverlap!; assert.ok(x.front >= want - 0.002, `${at}: ${x.pitch} has ${x.front}, wanted ${want}`); } }
    else { refused++; if (!manual) assert.ok(errors.includes('capture-infeasible') , `${at}: ${errors.join()}`); }
  }
  assert.ok(checked > (manual ? 15 : 90), `${checked} checked, ${refused} refused`);
});
for (const trigger of ['distance', 'time'] as const) test(`terrain following keeps the interval where a line is split (${trigger})`, () => {
  // The capture restarts 0.2 m before the next photo place. v0.9.0 flew that gap in 2.94 s with a limit of 3 s.
const p = { ...project({ type: 'nadir', altitudeMode: 'agl', heightM: 45, trigger }, [area('region', rect(20, 20, 150, 110))]), terrain: [terrain((x, y) => 20 + x * 0.17 + 14 * Math.exp(-(((x - 90) / 40) ** 2 + ((y - 80) / 45) ** 2)))] }, m = generate(p), a = analyse({ ...p, mission: m.mission }, m.issues, 200);
  assert.ok(m.mission!.waypoints.filter(w => w.role === 'capture').length > a.overlaps[0]!.pass.lines, 'lines are split'); assert.deepEqual(a.timing!.violations, []); assert.equal(a.comparison!.missing + a.comparison!.extra, 0);
});
