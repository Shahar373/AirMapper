import type { Issue, Mission, Project } from './types.ts';
import { CAMERAS, MAVIC_AIR_2 } from './defaults.ts';
import { heightForGsd, nadirGsd, shutterFor } from './camera.ts';
import { dist, selfIntersects, type Frame } from './geo.ts';
import { barriers, blocked } from './avoid.ts';
import { obstacleTop, regionGround } from './heights.ts';
import { passGeometry, passSpecs, planHeight, settingsKey } from './planner.ts';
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
      for (const spec of passSpecs(s, s.bearing ?? 0)) {
        const g = passGeometry(s, spec, h);
        if (!g) { add('pitch-horizon', 'error'); continue; }
        if (s.speed !== null) {
          const need = g.photoSpacingM / s.speed;
          if (s.trigger === 'distance' && need < s.intervalS - 1e-6 && !seen.has('v')) { seen.add('v'); add('speed-interval', 'error', { speed: s.speed, max: r2(g.photoSpacingM / s.intervalS), interval: s.intervalS, spacing: r2(g.photoSpacingM) }); }
          const px = s.speed / s.shutterInv / nadirGsd(cam, h);
          if (px > s.maxBlurPx + 1e-6 && !seen.has('b')) { seen.add('b'); add('blur', 'error', { blur: r2(px), max: s.maxBlurPx, shutter: shutterFor(s.speed, nadirGsd(cam, h), s.maxBlurPx) }); }
        } else if (g.limit.limit === 'blur' && !seen.has('b')) { seen.add('b'); add('blur-limits-speed', 'info', { speed: g.speed }); }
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
    if (a.kind === 'obstacle' && obstacleTop(p, a).topM === null) out.push({ code: 'obstacle-unknown', severity: 'warning', params: { name: a.name } });
  }
  const assumed = p.areas.filter(a => a.kind === 'region' && regionGround(p, a).assumed);
  if (assumed.length) out.push({ code: 'ground-assumed', severity: 'warning', params: { names: assumed.map(a => a.name).join(', ') } });
  return out;
}
export function missionIssues(p: Project, m: Mission, f: Frame, o: { predicted: Predicted; comparison: PlanComparison | null; battery: ReturnType<typeof batteryResult>; coverage: Coverage | null }): Issue[] {
  const out: Issue[] = [], add = (code: string, severity: Issue['severity'], params?: Issue['params'], waypoints?: number[]) => out.push({ code, severity, ...(params ? { params } : {}), ...(waypoints ? { waypoints } : {}) });
  const w = m.waypoints, pos = w.map(x => f.xy(x.at));
  if (!p.takeoff) add('no-takeoff', 'warning');
  // Every leg is checked, including the flight out, connecting transits and the straight return.
  const hits = new Map<string, number[]>();
  for (const g of segmentsOf(p, m, f)) { const b = blocked(g.a, g.b, barriers(p, f, g.heightM)); if (b) { const k = `${b.kind}|${b.name}|${g.kind === 'outbound' ? 'outbound' : g.kind === 'return' ? 'return' : 'leg'}`; (hits.get(k) ?? hits.set(k, []).get(k)!).push(Math.max(0, g.from)); } }
  for (const [k, legs] of hits) { const [kind, name, part] = k.split('|') as [string, string, string]; add(`${kind}-${part}`, 'error', { name, legs: legs.map(i => i + 1).join(', ') }, legs); }
  const limit = p.settings.maxHeightM, high = w.flatMap((x, i) => x.heightM > limit + Math.max(0, ...p.areas.filter(a => a.kind === 'region').map(a => regionGround(p, a).offsetM)) + 1e-6 ? [i] : []);
  if (high.length) add('waypoint-above-limit', 'error', { max: limit, count: high.length }, high);
  const low = w.flatMap((x, i) => x.heightM < 10 ? [i] : []); if (low.length) add('waypoint-low', 'warning', { count: low.length }, low);
  const fast = w.flatMap((x, i) => x.speed > MAVIC_AIR_2.maxSpeed || x.speed <= 0 ? [i] : []); if (fast.length) add('waypoint-speed', 'error', { max: MAVIC_AIR_2.maxSpeed }, fast);
  if (w.some(x => x.heightRef === 'agl')) add('agl-waypoints', 'warning');
  if (p.takeoff) { const far = Math.max(0, ...pos.map(q => dist(q, f.xy(p.takeoff!.at)))); if (far > 500) add('vlos', 'warning', { distance: Math.round(far) }); }
  if (m.lostCaptureM > 0.5) add('lost-capture', 'warning', { length: Math.round(m.lostCaptureM) });
  if (o.predicted.tooFast.length) add('missed-photos', 'error', { count: o.predicted.missed }, o.predicted.tooFast);
  if (o.predicted.unknownPitch) add('pitch-free', 'warning', { count: o.predicted.unknownPitch });
  if (o.comparison && (o.comparison.missing || o.comparison.extra)) add('plan-mismatch', 'warning', { missing: o.comparison.missing, extra: o.comparison.extra });
  if (o.coverage && o.coverage.cells.length) { if (o.coverage.share1 < 0.995) add('coverage-gap', 'warning', { percent: r1((1 - o.coverage.share1) * 100) }); else if (o.coverage.share3 < 0.99) add('coverage-thin', 'warning', { percent: r1((1 - o.coverage.share3) * 100) }); }
  if (!o.battery.fitsNominal) add('battery-no', 'error', { need: r1(o.battery.conservativeWh), have: r1(o.battery.usableWh) }); else if (!o.battery.fits) add('battery-conservative', 'error', { need: r1(o.battery.conservativeWh), have: r1(o.battery.usableWh) });
  if (!o.battery.calibrated) add('battery-uncalibrated', 'info');
  if (m.origin !== 'manual' && m.settingsKey !== settingsKey(p)) add('stale', 'warning');
  if (m.waypoints.length === 1) add('one-waypoint', 'error');
  return out;
}
