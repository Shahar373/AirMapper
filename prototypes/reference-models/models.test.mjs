import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from './camera.mjs'; import * as E from './energy.mjs'; import * as K from './capture.mjs'; import { sunPosition, shadow } from './sun.mjs'; import { compare, BASE } from './strategies.mjs';
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b} +/- ${tol}`), cam = C.MA2_12MP;
test('camera reproduces the published 84 deg diagonal FOV', () => { near(C.deg(cam.dfov), 84, 0.3); near(C.deg(cam.hfov), 71.6, 0.1); near(C.deg(cam.vfov), 56.8, 0.1); });
test('nadir GSD: closed form and ray cast agree', () => { near(C.nadirGsd(cam, 50) * 100, 1.803, 0.002); const f = C.footprint(cam, [0, 0, 50], 0, -90); near(f[1][0] - f[0][0], cam.widthPx * C.nadirGsd(cam, 50), 1e-6); });
test('48 MP halves pixel GSD but keeps FOV', () => { near(C.nadirGsd(cam, 50) / C.nadirGsd(C.MA2_48MP, 50), 2, 1e-9); near(C.MA2_48MP.hfov, cam.hfov, 1e-12); });
test('oblique GSD matches finite differences of the ray cast', () => {
  const o = C.obliqueGsd(cam, 50, -60), hit = (u, v) => { const d = C.pixelRay(cam, 0, -60, u, v), t = -50 / d[2]; return [t * d[0], t * d[1]]; };
  const c = hit(2000, 1500), a = hit(2001, 1500), b = hit(2000, 1501); near(Math.hypot(a[0] - c[0], a[1] - c[1]), o.cross, 1e-5); near(Math.hypot(b[0] - c[0], b[1] - c[1]), o.along, 1e-4); });
test('rays above the horizon return null, not a far point', () => assert.equal(C.footprint(cam, [0, 0, 50], 0, -20)[0], null));
test('heading 90 looks east', () => { const d = C.pixelRay(cam, 90, -45, 2000, 1500); near(d[0], Math.SQRT1_2, 1e-9); near(d[1], 0, 1e-9); });
test('nadir spacing at 80/70', () => { const s = C.nadirSpacing(cam, 50, .8, .7); near(s.alongTrack, 10.82, .01); near(s.betweenLines, 21.63, .01); });
test('energy prior reproduces the three published anchors', () => { near(E.PRIOR.power(0), 40.42 * 60 / 33, 1e-9); near(E.PRIOR.power(5), 40.42 * 60 / 34, 1e-9); near(E.PRIOR.rangeM, 18500, 5); });
test('reserve is subtracted once', () => near(E.budgetWh(), 40.42 * 0.7, 1e-9));
test('airspeed: headwind adds, tailwind subtracts, crosswind is Pythagorean', () => { near(E.airspeed(5, 0, 3, 0), 8, 1e-9); near(E.airspeed(5, 180, 3, 0), 2, 1e-9); near(E.airspeed(4, 90, 3, 0), 5, 1e-9); });
test('capture speed limits', () => { const r = K.maxCaptureSpeed({ spacing: 10.82, interval: 3, exposureS: 1 / 1000, gsd: .018 }); assert.equal(r.limit, 'camera interval'); near(r.speed, 3.607, .01); assert.equal(K.maxCaptureSpeed({ spacing: 26, interval: 2, exposureS: 1 / 200, gsd: .018 }).limit, 'motion blur'); });
test('hold-slew schedule', () => { const s = K.holdSlewSchedule({ deltaDeg: 45, period: 3, triggerLatencyMax: 1, exposureS: .001, readoutS: .027 }); near(s.rate, 26.9, .1); assert.ok(s.feasible); assert.ok(!K.holdSlewSchedule({ deltaDeg: 45, period: 2, triggerLatencyMax: 1, exposureS: .001, readoutS: .027 }).feasible); });
test('interleaving two pitches does not reduce photos or time while the interval limits speed', () => { const r = compare(), a = r.find(x => x.name.startsWith('1 ')), b = r.find(x => x.name.startsWith('1b')); assert.equal(a.photos, b.photos); assert.ok(a.dist < .6 * b.dist); assert.ok(Math.abs(a.min - b.min) / b.min < .06); assert.ok(Math.abs(a.wh - b.wh) / b.wh < .06); assert.ok(a.min * 60 > K.captureTimeFloor(a.photos - 1, BASE.interval)); });
test('sun: solstice noon elevation and shadow', () => {
  // Noon elevation = 90 - lat + declination. 21 Jun 2027 at 32N 35E; scan the day for the maximum.
  let best = { elevation: -90 }; for (let m = 0; m < 1440; m++) { const s = sunPosition(new Date(Date.UTC(2027, 5, 21, 0, m)), 32, 35); if (s.elevation > best.elevation) best = { ...s, m }; }
  near(best.elevation, 90 - 32 + 23.44, .05); near(best.azimuth, 180, 1.5); near(best.m, 720 - 35 * 4 + 2, 1.5);
  const w = sunPosition(new Date(Date.UTC(2026, 11, 21, 9, 38)), 32, 35), s = shadow(10, w); near(w.elevation, 34.56, .1); near(s.length, 14.5, .1); near((s.direction + 180) % 360, 180, 1.5); });
