import type { Issue, Mission, Project } from './types.ts';
import { CAMERAS, MAVIC_AIR_2 } from './defaults.ts';
import { heightForGsd, nadirGsd, shutterFor } from './camera.ts';
import { dist, selfIntersects, type Frame } from './geo.ts';
import { barriers, blocked, cornerEnvelope, envelopeBlocked } from './avoid.ts';
import { checkHeights, elevation, legHeights, type LegHeights } from './elevation.ts';
import { terrainReference } from './terrain.ts';
import type { PassEvaluation } from './smart3d.ts';
import type { ReturnAnalysis } from './returns.ts';
import type { Timing } from './timing.ts';
import type { Simulation } from './simulate.ts';
import { obstacleTop, regionGround } from './heights.ts';
import { passGeometry, passSpecs, planHeight, settingsKey, settingsOf } from './planner.ts';
import { isStructure } from './structures.ts';
import { segmentsOf, type PlanComparison, type Predicted } from './execution.ts';
import type { batteryResult } from './energy.ts';
import type { Coverage } from './coverage.ts';

const r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100;

/** Conflicts between settings. Each one says what clashes and what would resolve it; nothing is changed. */
export function settingIssues(p: Project): Issue[] {
  const s = p.settings, cam = CAMERAS[s.camera], out: Issue[] = [], h = planHeight(s), add = (code: string, severity: Issue['severity'], params?: Issue['params']) => out.push({ code, severity, ...(params ? { params } : {}) });
  if (s.type !== 'manual') {
    if (h > s.maxHeightM + 1e-6) s.planBy === 'gsd' ? add('gsd-above-limit', 'error', { gsd: s.gsdCm, height: r1(h), max: s.maxHeightM, best: r2(nadirGsd(cam, s.maxHeightM) * 100) }) : add('height-above-limit', 'error', { height: r1(h), max: s.maxHeightM });
    if (s.maxGsdCm !== null && nadirGsd(cam, h) * 100 > s.maxGsdCm + 1e-6) add('gsd-too-coarse', 'error', { gsd: r2(nadirGsd(cam, h) * 100), max: s.maxGsdCm, height: r1(heightForGsd(cam, s.maxGsdCm / 100)) });
    if (h < 15) add('height-low', 'warning', { height: r1(h) });
    if (s.execution === 'continuous') {
      if (!cam.intervalSupported) add('48mp-interval', 'error');
      if (s.intervalS < cam.minIntervalS) add('interval-below-min', 'error', { interval: s.intervalS, min: cam.minIntervalS });
      else if (s.intervalS < 3 && s.camera === '12MP') add('interval-2s', 'warning');
      const seen = new Set<string>();
      const once = (code: string, severity: Issue['severity'], params: Issue['params']) => { if (!seen.has(code)) { seen.add(code); add(code, severity, params); } };
      for (const spec of passSpecs(s, s.bearing ?? 0)) for (let line = 0; line < (spec.cycles?.length ?? 1); line++) {
        const g = passGeometry(s, spec, h, line); if (!g) { once('pitch-horizon', 'error', {}); continue; }
        const x = g.solution, bad = (id: string) => x.checks.find(c => c.id === id && !c.ok), best = r2(x.limit.speed);
        if (bad('interval') || bad('spacing')) { const need = bad('spacing')?.limit ?? g.photoSpacingM; once('speed-interval', 'error', { speed: x.speed, max: r2(need / s.intervalS), interval: s.intervalS, spacing: r2(need) }); }
        const blur = bad('blur'); if (blur) once('blur', 'error', { blur: r2(blur.value), max: s.maxBlurPx, shutter: shutterFor(x.speed, nadirGsd(cam, h), s.maxBlurPx) });
        const turn = bad('gimbal-rate') ?? bad('gimbal-time') ?? (blur ? undefined : bad('gimbal-blur')); if (turn && !bad('min-speed')) once('gimbal-speed', 'error', { speed: x.speed, max: best, value: r2(turn.value), limit: r2(turn.limit), kind: turn.id });
        if (bad('min-speed')) once('capture-infeasible', 'error', { limit: x.limit.limit, spacing: r2(g.photoSpacingM) });
        if (s.speed === null && x.limit.limit === 'blur') once('blur-limits-speed', 'info', { speed: x.speed });
      }
    } else if (s.camera === '48MP') add('48mp-stop', 'warning');
    if (s.type === 'double' && s.doublePitch <= -85) add('double-nadir', 'info');
  }
  if (s.maxHeightM > 50) add('max-height-50', 'warning', { max: s.maxHeightM });
  if (Math.max(s.speed ?? 0, s.transitSpeed) > MAVIC_AIR_2.maxSpeed) add('speed-aircraft', 'error', { max: MAVIC_AIR_2.maxSpeed });
  if (p.battery.windSpeed > MAVIC_AIR_2.wind) add('wind-limit', 'error', { wind: p.battery.windSpeed, max: MAVIC_AIR_2.wind }); else if (p.battery.windSpeed >= 7) add('wind-high', 'warning', { wind: p.battery.windSpeed });
  if (p.battery.reservePct < 20) add('reserve-low', 'warning', { reserve: p.battery.reservePct });
  return out;
}
export function areaIssues(p: Project, f: Frame): Issue[] {
  const out: Issue[] = [];
  for (const a of p.areas) {
    if (a.kind === 'region') {
      if (selfIntersects(a.ring.map(q => f.xy(q)))) out.push({ code: 'self-intersect', severity: 'error', params: { name: a.name } });
      const g = regionGround(p, a);
      if (g.problem && g.problem !== 'unknown') out.push({ code: 'height-' + g.problem, severity: 'error', params: { name: a.name } });
      if (a.ring.some(q => dist(f.xy(q), f.xy(a.ring[0]!)) > 5000)) out.push({ code: 'region-large', severity: 'warning', params: { name: a.name } });
    }
    if ((a.kind === 'obstacle' || a.kind === 'building') && obstacleTop(p, a).topM === null) out.push({ code: 'obstacle-unknown', severity: 'warning', params: { name: a.name } });
  }
  const assumed = p.areas.filter(a => a.kind === 'region' && regionGround(p, a).assumed);
  if (assumed.length) out.push({ code: 'ground-assumed', severity: 'warning', params: { names: assumed.map(a => a.name).join(', ') } });
  return out;
}
export function missionIssues(p: Project, m: Mission, f: Frame, o: { predicted: Predicted; comparison: PlanComparison | null; battery: ReturnType<typeof batteryResult>; coverage: Coverage | null; sim: Simulation; returns: ReturnAnalysis | null; legs: LegHeights[]; evaluations: PassEvaluation[]; timing: Timing | null }): Issue[] {
  const out: Issue[] = [], add = (code: string, severity: Issue['severity'], params?: Issue['params'], waypoints?: number[]) => out.push({ code, severity, ...(params ? { params } : {}), ...(waypoints ? { waypoints } : {}) });
  const w = m.waypoints, pos = w.map(x => f.xy(x.at));
  if (!p.takeoff) add('no-takeoff', 'warning');
  // Every leg is checked, including the flight out, connecting transits and the straight return.
  const hits = new Map<string, number[]>();
  for (const g of segmentsOf(p, m, f)) { const b = blocked(g.a, g.b, barriers(p, f, g.heightM)); if (b) { const k = `${b.kind}|${b.name}|${g.from < 0 ? 'outbound' : g.to < 0 ? 'return' : 'leg'}`; (hits.get(k) ?? hits.set(k, []).get(k)!).push(Math.max(0, g.from)); } }
  for (const [k, legs] of hits) { const [kind, name, part] = k.split('|') as [string, string, string]; add(`${kind}-${part}`, 'error', { name, legs: legs.map(i => i + 1).join(', ') }, legs); }
  // The whole area a rounded corner may sweep is checked again here, so manual edits and imported curves are covered too.
  if (m.path === 'curved') {
    const bad = new Map<string, number[]>(); let corners = 0;
    for (let i = 1; i < w.length - 1; i++) { if (w[i]!.cornerM <= 0) continue; corners++; const b = envelopeBlocked(cornerEnvelope(pos[i - 1]!, pos[i]!, pos[i + 1]!, w[i]!.cornerM), barriers(p, f, Math.min(w[i - 1]!.heightM, w[i]!.heightM, w[i + 1]!.heightM))); if (b) (bad.get(b.name) ?? bad.set(b.name, []).get(b.name)!).push(i); }
    for (const [name, at] of bad) add('corner-conflict', 'error', { name, count: at.length }, at);
    if (corners && p.areas.some(a => a.kind === 'nofly' || a.kind === 'obstacle' || a.kind === 'building')) add('corner-model', 'info');
  }
  const s = p.settings, h = checkHeights(p, m, f, o.legs), limit = s.maxHeightM, e = elevation(p, f);
  if (h.above.length) add('waypoint-above-limit', 'error', { max: limit, count: h.above.length, agl: r1(h.worstAglM) }, h.above);
  if (h.legsAbove.length) add('leg-above-limit', 'error', { max: limit, count: h.legsAbove.length, agl: r1(h.worstLegAglM) }, h.legsAbove);
  if (h.maybeAbove.length) add('waypoint-maybe-above', 'warning', { max: limit, count: h.maybeAbove.length }, h.maybeAbove);
  if (h.marginal.length) add('agl-marginal', 'info', { max: limit, count: h.marginal.length }, h.marginal);
  if (h.collision.length) add('terrain-collision', 'error', { count: h.collision.length }, h.collision);
  if (h.surfaceLow.length) add('surface-clearance', 'error', { count: h.surfaceLow.length, clearance: r1(h.minClearanceM!), margin: s.obstacleMarginM }, h.surfaceLow);
  if (h.low.length) add('waypoint-low', 'warning', { count: h.low.length }, h.low);
  if (e.any && h.unknownM > 1) add('ground-unknown', 'warning', { length: Math.round(h.unknownM), percent: Math.round(h.unknownM / Math.max(1, h.lengthM) * 100) });
  if (h.noSurfaceM > 1) add('surface-unknown', 'warning', { length: Math.round(h.noSurfaceM), percent: Math.max(1, Math.round(h.noSurfaceM / Math.max(1, h.lengthM) * 100)) });
  if (s.maxRelativeM !== null) { const at = w.flatMap((x, i) => x.heightM > s.maxRelativeM! + 1e-6 ? [i] : []); if (at.length) add('relative-above-limit', 'error', { max: s.maxRelativeM, count: at.length }, at); }
  if (s.maxAmslM !== null) {
    const g = p.takeoff?.ground, l = p.terrain.find(x => x.reference === 'orthometric' && terrainReference(p, x).from === 'layer'), z = g && g.valueM !== null && g.reference === 'orthometric' ? g.valueM : l ? terrainReference(p, l).zM : null;
    if (z === null) add('amsl-unknown', 'warning', { max: s.maxAmslM }); else { const at = w.flatMap((x, i) => z + x.heightM > s.maxAmslM! + 1e-6 ? [i] : []); if (at.length) add('amsl-above-limit', 'error', { max: s.maxAmslM, count: at.length }, at); }
  }
  if (o.returns) {
    const bad = o.returns.paths.filter(x => x.status === 'conflict'), over = o.returns.paths.filter(x => x.remainingConservativePct < 0);
    if (bad.length) add('rth-conflict', 'warning', { count: bad.length, total: o.returns.paths.length, names: [...new Set(bad.flatMap(x => [...x.noFly, ...x.obstacles]))].join(', ') || '-' }, bad.map(x => x.waypoint));
    if (over.length) add('rth-energy', 'warning', { count: over.length }, over.map(x => x.waypoint));
    if (o.returns.rthAltM === null) add('rth-altitude-unset', 'warning', { height: r1(o.returns.assumedAltM) });
  }
  const fast = w.flatMap((x, i) => x.speed > MAVIC_AIR_2.maxSpeed || x.speed <= 0 ? [i] : []); if (fast.length) add('waypoint-speed', 'error', { max: MAVIC_AIR_2.maxSpeed }, fast);
  if (w.some(x => x.heightRef === 'agl')) add(e.hasTerrain ? 'agl-converted' : 'agl-waypoints', 'warning');
  if (p.takeoff) { const far = Math.max(0, ...pos.map(q => dist(q, f.xy(p.takeoff!.at)))); if (far > 500) add('vlos', 'warning', { distance: Math.round(far) }); }
  if (m.lostCaptureM > 0.5) add('lost-capture', 'warning', { length: Math.round(m.lostCaptureM) });
  if (o.predicted.tooFast.length) add('missed-photos', 'error', { count: o.predicted.missed }, o.predicted.tooFast);
  if (o.predicted.unknownPitch) add('pitch-free', 'warning', { count: o.predicted.unknownPitch });
  if (o.comparison && (o.comparison.missing || o.comparison.extra)) add('plan-mismatch', 'error', { missing: o.comparison.missing, extra: o.comparison.extra });
  for (const x of o.evaluations) {
    // The settings of the project are checked before planning. Roofs and areas with their own settings are only known here.
    const area = p.areas.find(a => a.id === x.pass.regionId), own = x.pass.type !== s.type || !!area && settingsOf(p, area) !== s && JSON.stringify(settingsOf(p, area)) !== JSON.stringify(s), bad = own || isStructure(s.type) ? x.solutions.flatMap(q => q.solution.checks.filter(c => !c.ok))[0] : undefined;
    if (bad && !out.some(i => i.code === 'pass-infeasible' && i.params!.name === (area?.name ?? ''))) add('pass-infeasible', 'error', { name: area?.name ?? '', check: bad.id, value: r2(bad.value), limit: r2(bad.limit), speed: r2(x.pass.speed) });
    if (x.evidence.state === 'experimental') { if (!out.some(i => i.code === 'evidence-experimental' && i.params!.reason === x.evidence.reason)) add('evidence-experimental', 'warning', { reason: x.evidence.reason, tests: x.evidence.tests.join(', ') }); }
    if (x.evidence.state === 'unsupported' && x.evidence.reason === 'failed-test') add('evidence-failed', 'error', { tests: x.evidence.tests.join(', ') });
    if (x.risks.includes('blur') && x.gimbalBlurPx > 0) add('gimbal-blur', 'warning', { blur: r2(x.blurPx + x.gimbalBlurPx), gimbal: r2(x.gimbalBlurPx), max: s.maxBlurPx });
    if (x.risks.includes('gimbal-rate')) add('gimbal-rate', 'error', { rate: Math.round(x.gimbalRate), max: s.gimbalRate });
    for (const g of x.angles) if (g.front < 0.6 && x.angles.length > 1) add('angle-overlap', 'warning', { pitch: g.pitch, percent: Math.round(g.front * 100) });
  }
  // The finished route is checked photo by photo. A generated route has no findings here unless a speed was set by hand.
  if (o.timing) for (const code of new Set(o.timing.violations.map(x => x.code))) { const v = o.timing.violations.filter(x => x.code === code), low = code === 'interval' || code === 'settle' || code === 'hold', value = (low ? Math.min : Math.max)(...v.map(x => x.value)); add('timing-' + code, code === 'interval' && m.origin === 'edited' && value >= CAMERAS[s.camera].minIntervalS ? 'warning' : 'error', { count: v.length, value: r2(value), limit: r2(v[0]!.limit) }, [...new Set(v.map(x => x.waypoint))]); }
  if (o.coverage?.facades && m.origin !== 'manual' && o.coverage.facades.suitability.good < 0.5) add('facade-thin', 'info', { percent: Math.round(o.coverage.facades.suitability.good * 100), seen: Math.round(o.coverage.facades.share1 * 100) });
  if (o.coverage?.unknownSolids.length) add('solids-unknown', 'warning', { names: o.coverage.unknownSolids.join(', ') });
  if (o.coverage && o.coverage.cells.length) { if (o.coverage.share1 < 0.995) add('coverage-gap', 'warning', { percent: r1((1 - o.coverage.share1) * 100) }); else if (o.coverage.share3 < 0.99) add('coverage-thin', 'warning', { percent: r1((1 - o.coverage.share3) * 100) }); }
  if (!o.sim.complete) { if (!o.battery.fits) add('battery-no-survey', 'error', { need: r1(o.battery.conservativeWh), have: r1(o.battery.usableWh) }); }
  else if (!o.battery.fitsNominal) add('battery-no', 'error', { need: r1(o.battery.conservativeWh), have: r1(o.battery.usableWh) }); else if (!o.battery.fits) add('battery-conservative', 'error', { need: r1(o.battery.conservativeWh), have: r1(o.battery.usableWh) });
  const cal = o.battery.calibration; if (!o.battery.calibrated) add('battery-uncalibrated', 'info'); else if (cal.source === 'records' && cal.applicability !== 'supported') add('battery-transfer', cal.marginRaised ? 'warning' : 'info', { n: cal.n, similar: cal.similar, margin: r2(cal.margin) });
  if (m.origin !== 'manual' && m.settingsKey !== settingsKey(p)) add('stale', 'warning');
  if (m.waypoints.length === 1) add('one-waypoint', 'error');
  return out;
}
