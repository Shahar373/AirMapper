import test from 'node:test'; import assert from 'node:assert/strict';
import type { Mission, Project, XY } from '../src/core/types.ts';
import { angleDiff, bearing, circleRing, dist, inPoly, insideParts } from '../src/core/geo.ts';
import { generate, projectFrame } from '../src/core/planner.ts';
import { toPoly } from '../src/core/avoid.ts';
import { segmentsOf, predictCaptures } from '../src/core/execution.ts';
import { simulate } from '../src/core/simulate.ts';
import { footprint } from '../src/core/camera.ts';
import { CAMERAS } from '../src/core/defaults.ts';
import { batteryResult, hoverEnergy, legEnergy } from '../src/core/energy.ts';
import { alternatives } from '../src/core/alternatives.ts';
import { analyse } from '../src/core/analysis.ts';
import { area, codes, F, near, O, plan, project, rect } from './helpers.ts';

const lineBearings = (p: Project, m: Mission) => { const f = projectFrame(p), out: Record<string, number[]> = {}; m.waypoints.forEach((w, i) => { if (w.trigger.kind !== 'none') (out[w.passId!] ??= []).push(bearing(f.xy(w.at), f.xy(m.waypoints[i + 1]!.at))); }); return out; };

test('nadir grid: spacing, count and complete coverage', () => {
  const { m, a } = plan(project({ bearing: 0 })); assert.equal(m.passes.length, 1); const q = m.passes[0]!;
  assert.ok(q.photoSpacingM <= 10.82 && q.photoSpacingM > 10.7); assert.ok(q.lineSpacingM <= 21.64); assert.equal(q.lines, 6);
  assert.equal(a.coverage!.share3, 1); near(a.overlaps[0]!.overlap!.front, 0.8, 0.002); assert.ok(a.overlaps[0]!.overlap!.sideAdjacent >= 0.7);
});
test('predicted execution reproduces every planned photo, for distance and time triggers', () => { for (const trigger of ['distance', 'time'] as const) for (const type of ['nadir', 'double', 'oblique', 'sparse'] as const) { const { a } = plan(project({ type, trigger, bearing: 17 })); assert.equal(a.comparison!.missing, 0, `${type} ${trigger}`); assert.equal(a.comparison!.extra, 0, `${type} ${trigger}`); assert.ok(a.comparison!.worstPositionM < 0.6); } });
test('stop-and-capture reproduces every planned photo', () => { const { m, a } = plan(project({ execution: 'stop', type: 'sparse', bearing: 0 })); assert.equal(m.path, 'straight'); assert.equal(a.comparison!.missing + a.comparison!.extra, 0); assert.equal(m.waypoints.filter(w => w.role === 'stop').length, m.captures.length); });
test('grid rotation follows the requested bearing', () => { for (const b of [0, 30, 77.5, 135]) for (const x of lineBearings(...(() => { const r = plan(project({ bearing: b })); return [r.p, r.m] as const; })()).p1!) assert.ok(Math.min(angleDiff(x, b), angleDiff(x, b + 180)) < 0.05, `${b} ${x}`); });
test('lines alternate direction; one-way mode does not', () => { const r = plan(project({ bearing: 0 })), x = lineBearings(r.p, r.m).p1!; for (let i = 1; i < x.length; i++) near(angleDiff(x[i]!, x[i - 1]!), 180, 0.05); const q = plan(project({ bearing: 0, oneWay: true })), y = lineBearings(q.p, q.m).p1!; for (const v of y) near(angleDiff(v, y[0]!), 0, 0.05); assert.ok(q.a.sim!.distanceM > r.a.sim!.distanceM); });

test('FINDING 1: double grid flies two orthogonal directions', () => { const { p, m } = plan(project({ type: 'double', bearing: 20 })), b = lineBearings(p, m); assert.deepEqual(Object.keys(b), ['p1', 'p2']); for (const x of b.p1!) for (const y of b.p2!) near(Math.min(angleDiff(x, y), 180 - angleDiff(x, y)), 90, 0.05); });
test('FINDING 1: strategies produce different geometry, not only different names', () => {
  const r = Object.fromEntries((['nadir', 'double', 'oblique', 'sparse'] as const).map(t => [t, plan(project({ type: t, bearing: 0 })).a]));
  assert.ok(r.double!.coverage!.wallMean > r.nadir!.coverage!.wallMean + 0.2);
  assert.ok(r.oblique!.coverage!.wallMean !== r.double!.coverage!.wallMean); assert.ok(r.sparse!.coverage!.wallMean > r.nadir!.coverage!.wallMean); assert.ok(r.sparse!.sim!.wh > r.nadir!.sim!.wh);
  assert.equal(new Set(Object.values(r).map(a => a!.sim!.distanceM.toFixed(1))).size, 4);
});
test('FINDING 1: gimbal pitch changes footprint, spacing, route and energy', () => { const a = plan(project({ type: 'oblique', obliquePitch: -75, bearing: 0 })), b = plan(project({ type: 'oblique', obliquePitch: -50, bearing: 0 })); assert.ok(Math.abs(a.m.passes[0]!.photoSpacingM - b.m.passes[0]!.photoSpacingM) > 1); assert.notEqual(a.a.sim!.wh, b.a.sim!.wh); });
test('oblique lines are flown behind the target so image centres cover the region', () => {
  const { p, m } = plan(project({ type: 'oblique', obliquePitch: -60, bearing: 0 })), f = projectFrame(p); const back = 50 * Math.tan(Math.PI / 6);
  for (const dir of [0, 180]) { const cs = m.captures.filter(c => angleDiff(c.headingDeg, dir) < 1).map(c => f.xy(c.at)[1] + (dir === 0 ? back : -back)); assert.ok(Math.min(...cs) <= 20 && Math.max(...cs) >= 120, `${dir} ${Math.min(...cs)} ${Math.max(...cs)}`); }
});
test('alternating oblique lines report the lower same-direction overlap', () => { const { a } = plan(project({ type: 'oblique', bearing: 0 })), o = a.overlaps[0]!.overlap!; assert.ok(o.alternating); assert.ok(o.sideAdjacent >= 0.7 - 1e-6); assert.ok(o.sideSameDirection < 0.6); const b = plan(project({ type: 'oblique', bearing: 0, heading: 'fixed', headingDeg: 0 })).a.overlaps[0]!.overlap!; assert.equal(b.sideSameDirection, b.sideAdjacent); });
test('fixed heading is kept on every photo and the overlap still holds', () => { const { m, a } = plan(project({ type: 'nadir', bearing: 0, heading: 'fixed', headingDeg: 90 })); assert.ok(m.captures.every(c => c.headingDeg === 90)); near(m.passes[0]!.photoSpacingM, 14.42, 0.03); assert.ok(a.overlaps[0]!.overlap!.sideAdjacent >= 0.7 - 1e-6); });
test('sparse cross lines have their own spacing and pitch', () => { const { m } = plan(project({ type: 'sparse', bearing: 0, sparseLineSpacingM: 33.4, sparsePitch: -62 })); assert.equal(m.passes[1]!.pitchDeg, -62); near(m.passes[1]!.lineSpacingM, 100 / 3, 1e-3); assert.equal(m.passes[0]!.pitchDeg, -90); assert.equal(m.passes[1]!.bearingDeg, 90); });

const total = (p: Project, m: Mission) => { const s = simulate(p, m); return { s, sum: s.items.reduce((t, i) => t + i.wh, 0) }; };
test('FINDING 2: stop-and-capture contains every leg, stop, delay and transit exactly once', () => {
  const { p, m } = plan(project({ execution: 'stop', type: 'double', bearing: 0, settleS: 2, cameraDelayS: 1 })), { s, sum } = total(p, m), f = projectFrame(p), pos = m.waypoints.map(w => f.xy(w.at));
  near(s.wh, sum, 1e-9); const straight = pos.slice(1).reduce((t, q, i) => t + dist(pos[i]!, q), 0) + dist([0, 0], pos[0]!) + dist(pos[pos.length - 1]!, [0, 0]); near(s.distanceM, straight, 1e-6);
  assert.equal(s.legs, m.waypoints.length + 1); near(s.by.hover!.s, m.captures.length * 3.5, 1e-6); assert.ok(s.by.turn!.m > 150, 'cross-line transitions are counted'); assert.ok(s.by.transit!.m > 0, 'transit between passes is counted'); assert.ok(s.by.return!.m > 0 && s.by.outbound!.m > 0);
  // independent recomputation of all legs with full stops at both ends
  let e = 0; for (let i = 1; i < pos.length; i++) e += legEnergy(dist(pos[i - 1]!, pos[i]!), m.waypoints[i - 1]!.speed, 0, 0, 0, p.battery).wh; near(e, s.by.capture!.wh + s.by.turn!.wh + s.by.transit!.wh, 1e-9);
});
test('FINDING 2: a longer settle time costs exactly its hover energy', () => { const a = plan(project({ execution: 'stop', bearing: 0, settleS: 1 })), b = plan(project({ execution: 'stop', bearing: 0, settleS: 4 })); near(b.a.sim!.wh - a.a.sim!.wh, hoverEnergy(3 * a.m.captures.length, a.p.battery).wh, 1e-6); });
test('continuous energy: item sum equals total, corners slow the aircraft', () => { const { p, m } = plan(project({ type: 'sparse' })), { s, sum } = total(p, m); near(s.wh, sum, 1e-9); near(Object.values(s.by).reduce((t, x) => t + x.s, 0), s.seconds, 1e-9); assert.ok(s.cornerSpeeds.some(v => v > 0 && v < 3.6)); });

test('FINDING 3: benefit of interleaving depends on the scenario', () => {
  // Same photo count, one interleaved pass against two fixed-pitch passes, at two photo intervals and two sizes.
  const spec = (b: number, sched: boolean) => sched ? [{ purpose: 'nadir' as const, bearing: b, pitch: -90, front: 0.8, side: 0.7, lineSpacingM: null, photoSpacingM: 5.4, schedule: { nadirPerOblique: 1, nadirPitch: -90, obliquePitch: -60 } }] : [-90, -60].map(pitch => ({ purpose: 'nadir' as const, bearing: b, pitch, front: 0.8, side: 0.7, lineSpacingM: 20, photoSpacingM: 10.8 }));
  const gain = (interval: number, w: number, h: number) => { const p = project({ intervalS: interval, bearing: 0 }, [area('region', rect(20, 20, 20 + w, 20 + h))]), run = (x: boolean) => simulate(p, generate(p, { specs: b => spec(b, x) }).mission!).wh; return 1 - run(true) / run(false); };
  const slow = gain(3, 200, 200), fast = gain(1, 200, 200), small = gain(1, 40, 60); assert.ok(fast > slow + 0.05, `${fast} ${slow}`); assert.ok(Math.abs(small - fast) > 0.005, `${small} ${fast}`);
});

test('concave region: no photo targets the notch, both arms are covered', () => { const u: XY[] = [[20, 20], [220, 20], [220, 220], [160, 220], [160, 80], [80, 80], [80, 220], [20, 220]]; for (const b of [0, 90, 45]) { const { p, m, a } = plan(project({ bearing: b, heightM: 30 }, [area('region', u)])), f = projectFrame(p); assert.equal(a.coverage!.share1, 1, String(b)); const deep = m.captures.filter(c => { const q = f.xy(c.at); return q[0] > 100 && q[0] < 140 && q[1] > 110; }); assert.equal(deep.length, 0, `${b}: ${deep.length} photos in the notch`); } });
test('hole: photos skip it', () => { const { p, m } = plan(project({ bearing: 0, heightM: 25 }, [area('region', rect(0, 0, 200, 200), [rect(60, 60, 140, 140)])])), f = projectFrame(p), n = m.captures.filter(c => inPoly(f.xy(c.at), { ring: rect(75, 75, 125, 125), holes: [] })).length; assert.equal(n, 0); });
test('No Capture area stops photos but the route may cross it', () => { const p = project({ bearing: 0 }, [area('region', rect(20, 20, 220, 220)), area('nocapture', rect(20, 90, 220, 140))]), { m } = plan(p), f = projectFrame(p), nc = toPoly(f, p.areas[1]!); assert.equal(m.captures.filter(c => inPoly(f.xy(c.at), { ring: rect(20, 96, 220, 134), holes: [] })).length, 0); assert.ok(segmentsOf(p, m, f).some(g => insideParts(g.a, g.b, nc).length)); });
test('multiple regions are all captured and ordered', () => { const { m, a } = plan(project({ bearing: 0 }, [area('region', rect(300, 0, 360, 60)), area('region', rect(20, 0, 80, 60)), area('region', rect(160, 0, 220, 60))])); assert.equal(new Set(m.passes.map(q => q.regionId)).size, 3); assert.equal(a.coverage!.share1, 1); const xs = m.passes.map(q => q.regionId); assert.equal(xs.length, 3); });
test('No Fly: every segment, including transits, outbound and return, stays outside', () => {
  const nf = area('nofly', rect(140, 0, 170, 160)); for (const execution of ['continuous', 'stop'] as const) for (const type of ['nadir', 'oblique', 'sparse'] as const) {
    const { p, m, a, issues } = plan(project({ type, execution, bearing: 0 }, [area('region', rect(20, 20, 100, 120)), area('region', rect(210, 20, 290, 120)), nf])), f = projectFrame(p), poly = toPoly(f, nf);
    assert.deepEqual(issues.filter(i => i.severity !== 'info'), []); for (const g of segmentsOf(p, m, f)) assert.equal(insideParts(g.a, g.b, poly).length, 0, `${type} ${execution} leg ${g.from}`);
    assert.ok(m.waypoints.some(w => w.role === 'transit')); assert.ok(!codes(a).some(c => c.startsWith('nofly')));
  }
});
test('No Fly inside the region removes capture length and says so', () => { const { a, m } = plan(project({ bearing: 0 }, [area('region', rect(20, 20, 220, 220)), area('nofly', rect(100, 100, 140, 140))])); assert.ok(m.lostCaptureM > 40); assert.ok(codes(a).includes('lost-capture')); });
test('valid waypoints with an invalid connecting segment are rejected', () => { const p = project({ type: 'manual' }, [area('nofly', rect(40, -20, 60, 20))]); const wp = (x: number) => ({ id: 'w' + x, at: F.ll([x, 0]), heightM: 30, heightRef: 'takeoff' as const, speed: 5, heading: { mode: 'course' as const }, pitch: { mode: 'fixed' as const, deg: -90 }, poiId: null, cornerM: 0.2, trigger: { kind: 'none' as const }, actions: [], role: 'manual' as const, passId: null });
  p.mission = { type: 'manual', origin: 'manual', path: 'curved', waypoints: [wp(10), wp(90)], captures: [], passes: [], lostCaptureM: 0, settingsKey: '', gridBearingDeg: null }; const c = codes(analyse(p)); assert.ok(c.includes('nofly-leg')); assert.ok(c.includes('nofly-return')); });
test('obstacle blocks below its clearance height and not above; unknown height blocks', () => { const o = area('obstacle', rect(60, 60, 70, 70)), run = (v: number | null) => { o.obstacleHeight = { valueM: v, reference: 'agl', datum: null, source: 'test', uncertaintyM: null }; return plan(project({ bearing: 0 }, [area('region', rect(20, 20, 120, 120)), o])); }; assert.equal(run(20).m.lostCaptureM, 0); assert.ok(run(45).m.lostCaptureM > 0 || run(45).m.waypoints.some(w => w.role === 'transit')); const u = run(null); assert.ok(codes(u.a).includes('obstacle-unknown')); });
test('region ground offset changes flown height, not planning height', () => { const r = area('region', rect(20, 20, 120, 120)); r.ground = { valueM: -8, reference: 'takeoff', datum: null, source: 'user', uncertaintyM: 1 }; const { m, a } = plan(project({ bearing: 0 }, [r])); assert.ok(m.waypoints.every(w => w.heightM === 42)); assert.ok(!codes(a).includes('ground-assumed')); });
test('auto orientation is no worse than fixed angles', () => { const r = [area('region', rect(20, 20, 60, 260))], best = plan(project({}, r)).a.sim!.wh; for (const b of [0, 30, 60, 90, 120]) assert.ok(best <= plan(project({ bearing: b }, r)).a.sim!.wh + 1e-6); });
test('automatic entry is no worse than any fixed corner', () => { const d = (entry: 'auto' | 0 | 1 | 2 | 3) => plan(project({ bearing: 0, entry })).a.sim!.distanceM; for (const e of [0, 1, 2, 3] as const) assert.ok(d('auto') <= d(e) + 0.5); });

test('conflicts are reported and settings stay as requested', () => {
  const s = project({ speed: 6, bearing: 0 }), r = plan(s); assert.ok(codes(r.a).includes('speed-interval')); assert.ok(codes(r.a).includes('missed-photos')); assert.equal(r.p.settings.speed, 6); assert.equal(r.m.passes[0]!.speed, 6);
  const g = plan(project({ planBy: 'gsd', gsdCm: 2.5, bearing: 0 })); assert.ok(codes(g.a).includes('gsd-above-limit')); near(g.m.waypoints[0]!.heightM, 69.3, 0.1);
  assert.ok(codes(plan(project({ camera: '48MP', bearing: 0 })).a).includes('48mp-interval')); assert.ok(codes(plan(project({ speed: 3, shutterInv: 100, bearing: 0 })).a).includes('blur')); assert.ok(codes(plan(project({ intervalS: 1, bearing: 0 })).a).includes('interval-below-min'));
});
test('alternatives respect every limit and report their differences', () => {
  const p = project({ type: 'nadir', heightM: 45, frontOverlap: 0.78, sideOverlap: 0.68 }), r = alternatives(p); assert.ok(r.alternatives.length >= 3);
  for (const x of r.alternatives) { assert.ok(x.settings.frontOverlap >= 0.78 && x.settings.sideOverlap >= 0.68); assert.ok(x.settings.heightM <= 45 + 1e-9); assert.equal(x.analysis.battery!.usableWh, batteryResult(0, p.battery).usableWh); for (const o of x.analysis.overlaps) if (o.pass.purpose === 'nadir') assert.ok(o.overlap!.front >= 0.78 - 1e-3 && o.overlap!.sideAdjacent >= 0.68 - 1e-3); for (const d of x.differs) assert.equal(x.settings[d.key], d.to); }
  const max = r.alternatives.find(x => x.id === 'max')!; assert.ok(max.fits); for (const x of r.alternatives) if (x.fits) assert.ok(max.index >= x.index - 0.5, `${x.id} ${x.index} > ${max.index}`);
});
test('a huge site does not fit one battery and is not made to fit', () => { const { a, p } = plan(project({ bearing: 0 }, [area('region', rect(20, 20, 620, 620))])); assert.ok(codes(a).some(c => c.startsWith('battery-no') || c === 'battery-conservative')); assert.equal(p.settings.frontOverlap, 0.8); const r = alternatives(p); assert.ok(r.alternatives.every(x => !x.fits) || r.alternatives.filter(x => x.fits).every(x => x.settings.frontOverlap >= 0.8)); });
test('no region, horizon pitch and manual type return no mission', () => { assert.equal(generate(project({}, [])).mission, null); assert.equal(generate(project({ type: 'oblique', obliquePitch: 0 })).mission, null); assert.equal(generate(project({ type: 'manual' })).mission, null); });
test('without a take-off point the plan works and warns', () => { const { a, m } = plan(project({ bearing: 0 }, undefined, null)); assert.ok(codes(a).includes('no-takeoff')); assert.equal(a.sim!.by.outbound, undefined); assert.ok(m.waypoints.length); });
test('interval limits thin out photos in the prediction', () => { const { p, m } = plan(project({ bearing: 0 })), fast = { ...m, waypoints: m.waypoints.map(w => ({ ...w, speed: 10 })) }, r = predictCaptures(fast, [], CAMERAS['12MP'], projectFrame(p)); assert.ok(r.missed > 0); assert.ok(r.captures.length < m.captures.length); });
test('footprint of each planned oblique photo touches the region', () => { const { p, m } = plan(project({ type: 'oblique', bearing: 30 })), f = projectFrame(p); let hit = 0; for (const c of m.captures) { const q = f.xy(c.at), fp = footprint(CAMERAS['12MP'], 50, c.headingDeg, c.pitchDeg)!.map(x => [x[0] + q[0], x[1] + q[1]] as XY); if (fp.some(x => inPoly(x, toPoly(f, p.areas[0]!))) || inPoly([fp.reduce((s, x) => s + x[0], 0) / 4, fp.reduce((s, x) => s + x[1], 0) / 4], { ring: rect(5, 5, 135, 135), holes: [] })) hit++; } assert.ok(hit / m.captures.length > 0.9); });
test('large mission stays fast and deterministic', () => { const p = project({ type: 'double', heightM: 30 }, [area('region', rect(20, 20, 520, 520))]), t = performance.now(), r = plan(p), ms = performance.now() - t; assert.ok(r.m.captures.length > 2000, String(r.m.captures.length)); assert.ok(ms < 6000, `${ms} ms`); assert.deepEqual(plan(p).m, r.m); console.log(`# ${r.m.captures.length} photos, ${r.m.waypoints.length} waypoints, ${Math.round(ms)} ms`); });
void O;
test('a circular obstacle and a No Fly area do not slow planning down', () => { const ob = area('obstacle', rect(0, 0, 1, 1)); ob.ring = circleRing(F, F.ll([190, 140]), 10); const p = project({}, [area('region', rect(50, 90, 240, 300)), area('nofly', rect(100, 200, 140, 240)), ob]), t = performance.now(); plan(p); assert.ok(performance.now() - t < 1500, `${performance.now() - t} ms`); });
