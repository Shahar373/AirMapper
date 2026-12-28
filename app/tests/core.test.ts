import test from 'node:test'; import assert from 'node:assert/strict'; import proj4 from 'proj4';
import { angleDiff, bearing, buffer, clipConvex, difference, dist, inPoly, insideParts, localFrame, polyArea, ringArea, selfIntersects } from '../src/core/geo.ts';
import { captureSpeedLimit, footprint, fov, gsdRange, heightForGsd, makeViewTest, motionBlurPx, nadirGsd, shiftOverlap, shutterFor, spacingFor } from '../src/core/camera.ts';
import { CAMERAS, defaultBattery, unknownHeight } from '../src/core/defaults.ts';
import { airspeed, batteryResult, calibrationFactor, legEnergy, legProfile, power, usableWh } from '../src/core/energy.ts';
import { groundDifference, obstacleTop, regionGround } from '../src/core/heights.ts';
import { evaluateSchedule, pitchAt, sameAngleSpacing, SCHEDULES } from '../src/core/schedule.ts';
import { area, near, project, rect } from './helpers.ts';
// @ts-expect-error Phase 1 module without type declarations
import { fitPrior } from '../../prototypes/reference-models/energy.mjs';
const c12 = CAMERAS['12MP'], c48 = CAMERAS['48MP'];

test('local frame agrees with a transverse Mercator centred on the origin and round-trips', () => {
  const o = { lat: 32.0, lon: 34.8 }, f = localFrame(o), tm = proj4(`+proj=tmerc +lat_0=${o.lat} +lon_0=${o.lon} +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m`);
  for (const p of [{ lat: 32.01, lon: 34.81 }, { lat: 31.985, lon: 34.78 }, { lat: 32.0, lon: 34.83 }]) { const a = f.xy(p), b = tm.forward([p.lon, p.lat]); near(a[0], b[0]!, 0.02); near(a[1], b[1]!, 0.02); const q = f.ll(a); near(q.lat, p.lat, 1e-9); near(q.lon, p.lon, 1e-9); }
});
test('metric distance is not degree distance', () => { const f = localFrame({ lat: 32, lon: 34 }), a = f.xy({ lat: 32.001, lon: 34 }), b = f.xy({ lat: 32, lon: 34.001 }); near(a[1], 110.9, 0.2); near(b[0], 94.5, 0.2); });
test('areas, holes and difference', () => { const p = { ring: rect(0, 0, 10, 10), holes: [rect(2, 2, 4, 4)] }; near(polyArea(p), 96, 1e-9); assert.ok(!inPoly([3, 3], p)); assert.ok(inPoly([5, 5], p)); near(difference({ ring: rect(0, 0, 10, 10), holes: [] }, [{ ring: rect(5, -1, 11, 11), holes: [] }]).reduce((s, q) => s + polyArea(q), 0), 50, 1e-9); });
test('segment crossing a polygon with both ends outside is detected', () => { assert.deepEqual(insideParts([-5, 5], [15, 5], { ring: rect(0, 0, 10, 10), holes: [] }), [[0.25, 0.75]]); });
test('buffer never comes closer than its distance', () => { const b = buffer({ ring: rect(0, 0, 10, 10), holes: [] }, 5); for (const p of [[-4.99, 5], [5, 14.99], [-3.53, -3.53], [13.5, 13.5]] as [number, number][]) assert.ok(inPoly(p, b), String(p)); assert.ok(!inPoly([-5.2, 5], b)); assert.ok(!inPoly([-4, -4], b)); });
test('buffer of a concave polygon keeps the pocket', () => { const u: [number, number][] = [[0, 0], [100, 0], [100, 100], [70, 100], [70, 30], [30, 30], [30, 100], [0, 100]], b = buffer({ ring: u, holes: [] }, 5); assert.ok(!inPoly([50, 60], b)); assert.ok(inPoly([33, 60], b)); });
test('convex clipping', () => { near(Math.abs(ringArea(clipConvex(rect(0, 0, 10, 10), rect(5, 5, 20, 20)))), 25, 1e-9); near(Math.abs(ringArea(clipConvex(rect(0, 0, 10, 10), rect(5, 5, 20, 20).reverse()))), 25, 1e-9); assert.equal(clipConvex(rect(0, 0, 1, 1), rect(5, 5, 6, 6)).length, 0); });
test('self-intersection', () => { assert.ok(selfIntersects([[0, 0], [10, 10], [10, 0], [0, 10]])); assert.ok(!selfIntersects(rect(0, 0, 5, 5))); });

test('camera matches the published 84 deg diagonal and Phase 1 values', () => { const v = fov(c12); near(v.d, 84, 0.3); near(v.h, 71.59, 0.02); near(v.v, 56.81, 0.02); near(nadirGsd(c12, 50) * 100, 1.803, 0.001); near(heightForGsd(c12, nadirGsd(c12, 37)), 37, 1e-9); near(nadirGsd(c12, 50) / nadirGsd(c48, 50), 2, 1e-9); });
test('oblique footprint is a trapezoid with the Phase 1 corner values', () => { const f = footprint(c12, 50, 0, -60)!; near(f[0]![1], 81.3, 0.1); near(f[1]![0], 60.5, 0.1); near(f[2]![1], 1.4, 0.1); near(f[2]![0], 31.7, 0.1); });
test('footprint turns with heading; horizon views have none; far edge is limited', () => { const f = footprint(c12, 50, 90, -60)!; near(f[0]![0], 81.3, 0.1); assert.equal(footprint(c12, 50, 0, 0), null); const g = footprint(c12, 50, 0, -35)!; assert.ok(g.every(p => Number.isFinite(p[1]) && p[1] < 200)); });
test('oblique GSD varies inside the image', () => { const g = gsdRange(c12, 50, -60); near(g.centre.across * 100, 2.08, 0.01); near(g.centre.along * 100, 2.40, 0.01); assert.ok(g.near.across < g.centre.across && g.centre.across < g.far.across); });
test('overlap: nadir closed form, monotone oblique, spacing inverse', () => { const n = footprint(c12, 50, 0, -90)!; near(shiftOverlap(n, 10.816, 0), 0.8, 0.001); near(spacingFor(n, 0.7, 90), 21.63, 0.02); const o = footprint(c12, 50, 0, -60)!; for (const v of [0.6, 0.7, 0.8]) for (const d of [0, 90, 37]) near(shiftOverlap(o, spacingFor(o, v, d), d), v, 1e-6); assert.ok(Math.abs(spacingFor(o, 0.7, 90) - spacingFor(n, 0.7, 90)) > 1); });
test('view test agrees with the projected footprint', () => { for (const [h, p] of [[0, -90], [33, -60], [200, -45], [120, -75]] as [number, number][]) { const f = footprint(c12, 50, h, p)!, t = makeViewTest(c12, 50, h, p), poly = { ring: f, holes: [] }; for (let x = -150; x <= 150; x += 7.3) for (let y = -150; y <= 150; y += 7.7) assert.equal(t(x, y), inPoly([x, y], poly), `${h} ${p} ${x} ${y}`); } });
test('blur, shutter and speed limit', () => { near(motionBlurPx(5, 1 / 1000, 0.018), 0.278, 0.001); assert.equal(shutterFor(5, 0.018, 0.5), 556); const a = captureSpeedLimit({ spacingM: 10.82, intervalS: 3, exposureS: 0.001, gsd: 0.018, maxBlurPx: 0.5, maxSpeed: 12 }); assert.equal(a.limit, 'interval'); near(a.speed, 3.607, 0.01); assert.equal(captureSpeedLimit({ spacingM: 30, intervalS: 2, exposureS: 1 / 200, gsd: 0.018, maxBlurPx: 0.5, maxSpeed: 12 }).limit, 'blur'); assert.equal(captureSpeedLimit({ spacingM: 90, intervalS: 2, exposureS: 1e-4, gsd: 0.018, maxBlurPx: 0.5, maxSpeed: 12 }).limit, 'aircraft'); });

test('power curve equals the Phase 1 prior and its published anchors', () => { const q = fitPrior(); for (const v of [0, 3, 5, 8, 12]) near(power(v), q.power(v), 0.01); near(power(0), 40.42 * 60 / 33, 1e-6); near(power(5), 40.42 * 60 / 34, 1e-6); });
test('leg profile: long, short and degenerate legs', () => { const a = legProfile(100, 5, 0, 0); near(a.seconds, 22.5, 1e-9); const b = legProfile(4, 10, 0, 0); assert.ok(b.peak < 10); near(b.peak, Math.sqrt(8), 1e-9); near(b.seconds, 2 * Math.sqrt(8) / 2, 1e-9); near(legProfile(100, 5, 5, 5).seconds, 20, 1e-9); assert.equal(legProfile(0, 5, 0, 0).seconds, 0); });
test('wind changes energy per track direction', () => { near(airspeed(5, 0, 3, 0), 8, 1e-9); near(airspeed(5, 180, 3, 0), 2, 1e-9); const b = { ...defaultBattery(), windSpeed: 8, windFromDeg: 0 }; assert.ok(legEnergy(500, 5, 0, 0, 0, b).wh > legEnergy(500, 5, 0, 0, 90, b).wh); });
test('reserve is subtracted once; feasibility uses the conservative value', () => { const b = defaultBattery(); near(usableWh(b), 28.294, 1e-6); const r = batteryResult(20, b); near(r.remainingNominalPct, 100 - 20 / 40.42 * 100, 1e-9); near(r.conservativeWh, 29, 1e-9); assert.equal(r.fits, false); assert.equal(r.fitsNominal, true); near(usableWh({ ...b, startPct: 80, healthPct: 90 }), 40.42 * 0.9 * 0.5, 1e-9); assert.equal(usableWh({ ...b, startPct: 20 }), 0); });
test('calibration factor reproduces the measured use', () => { const b = defaultBattery(), k = calibrationFactor(95, 60, 12, b); near(batteryResult(12, { ...b, factor: k }).nominalWh / 40.42 * 100, 35, 1e-9); });

test('FINDING 5: heights with different meaning or datum are never combined', () => {
  const h = (valueM: number | null, reference: 'orthometric' | 'ellipsoidal' | 'takeoff' | 'agl', datum: string | null, uncertaintyM: number | null = null) => ({ valueM, reference, datum, source: 'test', uncertaintyM });
  assert.deepEqual(groundDifference(h(42, 'orthometric', 'EGM2008', 3), h(30, 'orthometric', 'egm2008', 4)), { ok: true, valueM: 12, uncertaintyM: 5 });
  assert.deepEqual(groundDifference(h(42, 'orthometric', 'EGM96'), h(30, 'orthometric', 'EGM2008')), { ok: false, reason: 'datum-mismatch' });
  assert.deepEqual(groundDifference(h(42, 'ellipsoidal', 'WGS 84'), h(30, 'orthometric', 'EGM2008')), { ok: false, reason: 'reference-mismatch' });
  assert.deepEqual(groundDifference(h(42, 'orthometric', null), h(30, 'orthometric', null)), { ok: false, reason: 'datum-missing' });
  assert.deepEqual(groundDifference(h(null, 'orthometric', 'EGM96'), h(30, 'orthometric', 'EGM96')), { ok: false, reason: 'unknown' });
  assert.deepEqual(groundDifference(h(42, 'agl', 'x'), h(30, 'agl', 'x')), { ok: false, reason: 'reference-mismatch' });
});
test('FINDING 5: unknown ground is an assumption, not a measured zero', () => { const p = project(); const g = regionGround(p, p.areas[0]!); assert.equal(p.areas[0]!.ground.valueM, null); assert.equal(g.assumed, true); assert.equal(g.problem, 'unknown'); const o = area('obstacle', rect(0, 0, 1, 1)); assert.equal(obstacleTop(p, o).topM, null); o.obstacleHeight = { ...unknownHeight('agl'), valueM: 12, uncertaintyM: 2 }; assert.deepEqual(obstacleTop(p, o), { topM: 14, groundAssumed: true }); });

test('FINDING 4: asymmetric schedules give real same-angle spacing', () => {
  const s = SCHEDULES[2]!; assert.deepEqual(Array.from({ length: 8 }, (_, i) => pitchAt(s, i)), [-90, -90, -90, -60, -90, -90, -90, -60]);
  assert.deepEqual(sameAngleSpacing(s, 6), { nadirMean: 8, nadirMax: 12, oblique: 24 });
  const o = { frontOverlap: 0.8, intervalS: 3, exposureS: 0.001, maxBlurPx: 0.5, maxSpeed: 12 }; let last = 1;
  for (const k of SCHEDULES) { const e = evaluateSchedule(c12, 50, k, o); near(e.nadirWorstOverlap, 0.8, 0.001); assert.ok(e.obliqueOverlap! < last); last = e.obliqueOverlap!; near(e.photoSpacingM, 5.41, 0.02); }
  assert.equal(evaluateSchedule(c12, 50, SCHEDULES[3]!, o).obliqueMeetsRequest, false);
});
test('angles', () => { assert.equal(angleDiff(350, 10), 20); near(bearing([0, 0], [1, 1]), 45, 1e-9); assert.equal(dist([0, 0], [3, 4]), 5); });
test('buffering stays correct for 400 random rotated shapes', () => { let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { const n = 3 + Math.floor(rnd() * 9), cx = rnd() * 500, cy = rnd() * 500, ring = Array.from({ length: n }, (_, k) => { const a = 2 * Math.PI * k / n, r = 4 + rnd() * 60; return [cx + r * Math.sin(a), cy + r * Math.cos(a)] as [number, number]; }), m = 1 + rnd() * 9, b = buffer({ ring, holes: [] }, m); for (let k = 0; k < n; k++) for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; assert.ok(inPoly([ring[k]![0] + (m - 0.01) * Math.sin(a), ring[k]![1] + (m - 0.01) * Math.cos(a)], b), `shape ${i}`); } } });
