// What a photo pattern really delivers per camera angle, and how far Litchi execution is supported by evidence.
import type { FieldTest, MissionType, PassInfo, Project, Settings } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { footprint, gsdRange, motionBlurPx, nadirGsd, shiftOverlap } from './camera.ts';
import { gimbalBlurPx, isConstant, maxGap, maxStep } from './pattern.ts';
import { facadeGeometry } from './structures.ts';
import { planHeight, settingsOf } from './planner.ts';

/** documented: every element is described by Litchi or DJI. experimental: possible in the file format, behaviour in flight not confirmed. */
export type Evidence = 'documented' | 'experimental' | 'unsupported' | 'verified';
export type EvidenceResult = { planned: true; representable: boolean; state: Evidence; tests: string[]; reason: string };
/** Tests that a mode depends on. A result counts only when the owner entered it as passed. */
export function evidenceFor(mode: NonNullable<PassInfo['mode']>, camera: Settings['camera'], multi: boolean, results: FieldTest[] = []): EvidenceResult {
  let state: Evidence = 'documented', tests = ['T01'], reason = 'line', representable = true;
  if (mode === 'legstart' || mode === 'hold') { state = 'experimental'; tests = ['T04', 'T05', 'T06']; reason = mode; }
  else if (mode === 'chain') { state = 'experimental'; tests = ['T01', 'T08']; reason = 'chain'; }
  else if (mode === 'stop') { tests = multi ? ['T02', 'T03'] : ['T02']; reason = multi ? 'stop-multi' : 'stop'; }
  if (camera === '48MP') { if (mode === 'stop') { state = 'experimental'; tests = [...tests, 'T07']; reason = '48-stop'; } else { state = 'unsupported'; representable = false; reason = '48-interval'; tests = ['T07']; } }
  const last = (t: string) => results.filter(r => r.test === t).sort((a, b) => a.date < b.date ? 1 : -1)[0]?.result;
  if (representable && tests.every(t => last(t) === 'pass')) { state = 'verified'; } else if (representable && tests.some(t => last(t) === 'fail')) { state = 'unsupported'; reason = 'failed-test'; }
  return { planned: true, representable, state, tests, reason };
}
export type AngleResult = {
  pitch: number; photos: number;
  /** Distance between two photos with this pitch on one line, and between two lines with it. */
  spacingM: number; lineGapM: number; front: number; side: number; sideSameDirection: number;
  gsdCm: number; gsdNearCm: number; gsdFarCm: number;
};
export type PassEvaluation = {
  pass: PassInfo; angles: AngleResult[]; intervalS: number; blurPx: number; gimbalBlurPx: number; shutterSkewPx: number; gimbalRate: number;
  /** Aircraft movement during the assumed trigger delay. */
  latencyM: number; risks: string[]; evidence: EvidenceResult;
};
export function evaluatePass(p: Project, q: PassInfo): PassEvaluation {
  const area = p.areas.find(a => a.id === q.regionId), s = area ? settingsOf(p, area) : p.settings, cam = CAMERAS[s.camera], h = q.heightM ?? planHeight(s), low = q.minHeightM ?? h, exposure = 1 / s.shutterInv, mode = q.mode ?? (s.execution === 'stop' ? 'stop' : 'line'), hdg = q.headingDeg ?? q.bearingDeg, moving = mode !== 'stop';
  const evidence = evidenceFor(mode, s.camera, !!q.cycles && mode === 'stop' && s.type === 'multiangle', p.fieldTests), risks: string[] = [], v = moving ? q.speed : 0, interval = q.photoSpacingM / Math.max(0.01, q.speed);
  if (q.distanceM !== undefined) {
    const g = facadeGeometry(s, q.distanceM), gsd = g.gsd, extent = g.up - g.down;
    const angle: AngleResult = { pitch: q.pitchDeg, photos: q.photos, spacingM: q.photoSpacingM, lineGapM: q.lineSpacingM, front: Math.max(0, 1 - q.photoSpacingM / g.widthM), side: q.lineSpacingM ? Math.max(0, 1 - q.lineSpacingM / extent) : 1, sideSameDirection: q.lineSpacingM ? Math.max(0, 1 - q.lineSpacingM / extent) : 1, gsdCm: gsd * 100, gsdNearCm: gsd * 100, gsdFarCm: gsd * 100 };
    if (moving && interval < 3) risks.push('interval'); return { pass: q, angles: [angle], intervalS: interval, blurPx: motionBlurPx(v, exposure, gsd), gimbalBlurPx: 0, shutterSkewPx: v * cam.readoutS / gsd, gimbalRate: 0, latencyM: v * s.triggerLatencyS, risks, evidence };
  }
  const multi = mode === 'stop' && s.type === 'multiangle', cycles = q.cycles ?? [[q.pitchDeg]], all = [...new Set(cycles.flat())], total = multi ? cycles[0]!.length : cycles.reduce((t, c) => t + c.length, 0), alternating = q.headingDeg == null && !s.oneWay;
  const angles = all.map((pitch): AngleResult => {
    const rows = cycles.filter(c => c.includes(pitch)), gap = multi ? q.photoSpacingM : Math.max(...rows.map(c => maxGap(c, pitch) * (q.spacings?.[cycles.indexOf(c)] ?? q.photoSpacingM))), G = multi ? 1 : maxGap(cycles.map(c => c.includes(pitch) ? 1 : 0), 1), fp = footprint(cam, low, hdg, pitch), g = gsdRange(cam, h, pitch), d = gap, w = G * q.lineSpacingM, ov = (m: number, a: number) => fp ? shiftOverlap(fp, m, a) : 0;
    const count = multi ? cycles[0]!.filter(x => x === pitch).length / total : cycles.reduce((t, c) => t + c.filter(x => x === pitch).length / c.length, 0) / cycles.length, facing = alternating && pitch > -85 && G % 2 ? 2 : 1;
    return { pitch, photos: Math.round(q.photos * count), spacingM: d, lineGapM: w, front: ov(d, q.bearingDeg), side: ov(w, q.bearingDeg + 90), sideSameDirection: ov(w * facing, q.bearingDeg + 90), gsdCm: g.centre.across * 100, gsdNearCm: g.near.across * 100, gsdFarCm: g.far.along * 100 };
  });
  const turning = !multi && cycles.some(c => !isConstant(c)), step = turning ? Math.max(...cycles.map(maxStep)) : 0, rate = moving && step ? (mode === 'hold' ? step / Math.max(0.05, interval - s.gimbalSettleS - s.triggerLatencyS) : step / interval) : 0, gsd = nadirGsd(cam, low), gb = mode === 'legstart' ? gimbalBlurPx(cam, rate, exposure) : 0, blur = motionBlurPx(v, exposure, gsd);
  if (moving && interval < 3) risks.push('interval'); if (rate > s.gimbalRate * 0.9) risks.push('gimbal-rate'); if (blur + gb > s.maxBlurPx + 0.01) risks.push('blur'); if (turning && moving) risks.push('settling'); if (turning && moving && v * s.triggerLatencyS > 0.25 * q.photoSpacingM) risks.push('latency');
  if (angles.some(a => a.front < 0.6)) risks.push('thin-angle');
  return { pass: q, angles, intervalS: interval, blurPx: blur, gimbalBlurPx: gb, shutterSkewPx: v * cam.readoutS / gsd, gimbalRate: rate, latencyM: v * s.triggerLatencyS, risks, evidence };
}
export type StrategyInfo = { type: MissionType; group: 'map' | 'smart' | 'structure'; needs: 'region' | 'building' | 'corridor' | 'both'; continuous: NonNullable<PassInfo['mode']> | null; stop: boolean };
/** One row per strategy; the capability matrix in the interface and in the documents comes from here. */
export const STRATEGIES: StrategyInfo[] = [
  { type: 'nadir', group: 'map', needs: 'region', continuous: 'line', stop: true }, { type: 'double', group: 'map', needs: 'region', continuous: 'line', stop: true }, { type: 'oblique', group: 'map', needs: 'region', continuous: 'line', stop: true }, { type: 'corridor', group: 'map', needs: 'corridor', continuous: 'line', stop: true },
  { type: 'sparse', group: 'smart', needs: 'region', continuous: 'line', stop: true }, { type: 'altline', group: 'smart', needs: 'region', continuous: 'line', stop: true }, { type: 'multiangle', group: 'smart', needs: 'region', continuous: null, stop: true },
  { type: 'altpitch', group: 'smart', needs: 'region', continuous: 'legstart', stop: true }, { type: 'triple', group: 'smart', needs: 'region', continuous: 'legstart', stop: true }, { type: 'asym', group: 'smart', needs: 'region', continuous: 'legstart', stop: true },
  { type: 'selective', group: 'smart', needs: 'both', continuous: 'line', stop: true }, { type: 'adaptive', group: 'smart', needs: 'both', continuous: 'line', stop: true },
  { type: 'orbit', group: 'structure', needs: 'building', continuous: 'chain', stop: true }, { type: 'levels', group: 'structure', needs: 'building', continuous: 'chain', stop: true }, { type: 'perimeter', group: 'structure', needs: 'building', continuous: 'chain', stop: true },
  { type: 'facade', group: 'structure', needs: 'building', continuous: 'line', stop: true }, { type: 'roof', group: 'structure', needs: 'building', continuous: 'line', stop: true }, { type: 'structure', group: 'structure', needs: 'building', continuous: 'chain', stop: true },
];
