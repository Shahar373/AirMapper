// Random missions for the property tests. The same seed always gives the same mission.
import { newArea, newProject } from '../src/core/defaults.ts'; import { localFrame } from '../src/core/geo.ts'; import { STRATEGIES } from '../src/core/smart3d.ts'; import type { HeightValue, LL, Project, XY } from '../src/core/types.ts'; import { terrain } from './helpers.ts';
export const f = localFrame({ lat: 32.2, lon: 34.4 }), HILL = terrain((x, y) => 20 + 6 * Math.sin(x / 30) + 0.05 * y), H = (m: number | null): HeightValue => ({ valueM: m, reference: 'takeoff', datum: null, source: 'manual', uncertaintyM: null });
export type Case = { p: Project; nofly: XY[] | null };
export function make(seed: number): Case {
  let s = seed >>> 0; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a: number, b: number) => a + (b - a) * r(), P = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!; for (let i = 0; i < 3; i++) r();
  const p = newProject('random'), w = R(30, 180), l = R(30, 180), k = 3 + Math.floor(r() * 6), ring: LL[] = Array.from({ length: k }, (_, i) => { const a = (i + R(0.1, 0.9)) / k * 2 * Math.PI, q = R(0.5, 1); return f.ll([w / 2 + Math.cos(a) * w / 2 * q, l / 2 + Math.sin(a) * l / 2 * q]); });
  const box = (x: number, y: number, a: number, b: number): XY[] => [[x, y], [x + a, y], [x + a, y + b], [x, y + b]]; let nofly: XY[] | null = null;
  const b = newArea('building', 'b', box(w * R(0.2, 0.6), l * R(0.2, 0.6), R(8, 30), R(8, 30)).map(f.ll)); b.obstacleHeight = H(R(3, 40)); p.areas = [newArea('region', 'r', ring), b];
  if (r() < 0.4) p.areas.push(newArea('nofly', 'n', (nofly = box(R(-20, w), R(-20, l), R(5, 40), R(5, 40))).map(f.ll)));
  if (r() < 0.3) { const o = newArea('obstacle', 'o', box(R(-20, w), R(-20, l), R(3, 15), R(3, 15)).map(f.ll)); o.obstacleHeight = H(R(5, 60)); p.areas.push(o); }
  if (r() < 0.8) p.takeoff = { at: f.ll([R(-40, w + 20), R(-40, 0)]), ground: H(null) }; if (r() < 0.35) p.terrain = [HILL];
  Object.assign(p.settings, { type: P(STRATEGIES.filter(x => x.type !== 'corridor')).type, heightM: R(25, 60), maxHeightM: P([50, 60, 80]), frontOverlap: R(0.6, 0.85), sideOverlap: R(0.5, 0.8), execution: r() < 0.35 ? 'stop' : 'continuous', ratio: P([1, 2, 3, 4]), secondPitch: -R(35, 80), patternMode: P(['legstart', 'hold']), altitudeMode: P(['region', 'takeoff', 'agl']), levels: P([null, 1, 3]), standoffM: P([null, 12, 25]) });
  return { p, nofly };
}
export const inside = (q: XY, r: XY[]) => q[0] > r[0]![0] && q[0] < r[1]![0] && q[1] > r[0]![1] && q[1] < r[2]![1];
/** Wider choice than `make`: concave, narrow and several regions, corridors, every trigger, camera timing, manual speed, wind and steep ground. */
export function makeWide(seed: number): Case {
  let s = (seed ^ 0x5bd1e995) >>> 0; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a: number, b: number) => a + (b - a) * r(), P = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!; for (let i = 0; i < 3; i++) r();
  const p = newProject('stress'), box = (x: number, y: number, a: number, b: number): XY[] => [[x, y], [x + a, y], [x + a, y + b], [x, y + b]], w = R(20, 260), l = R(20, 220), shape = P(['l', 'u', 'thin', 'two', 'box', 'comb', 'star']);
  const rings: XY[][] = shape === 'l' ? [[[0, 0], [w, 0], [w, l * 0.4], [w * 0.4, l * 0.4], [w * 0.4, l], [0, l]]] : shape === 'u' ? [[[0, 0], [w, 0], [w, l], [w * 0.7, l], [w * 0.7, l * 0.3], [w * 0.3, l * 0.3], [w * 0.3, l], [0, l]]] : shape === 'thin' ? [box(0, 0, w, R(3, 12))] : shape === 'two' ? [box(0, 0, w * 0.6, l * 0.6), box(w * 0.6 + R(5, 60), R(0, l), w * 0.5, l * 0.5)] : shape === 'comb' ? [[[0, 0], [w, 0], [w, l], [w * 0.8, l], [w * 0.75, l * 0.2], [w * 0.6, l], [w * 0.5, l * 0.2], [w * 0.4, l], [w * 0.2, l * 0.2], [0, l]]] : shape === 'star' ? [Array.from({ length: 14 }, (_, i): XY => { const a = i / 7 * Math.PI, q = i % 2 ? 0.45 : 1; return [w / 2 + Math.cos(a) * w / 2 * q, l / 2 + Math.sin(a) * l / 2 * q]; })] : [box(0, 0, w, l)];
  p.areas = rings.map((q, i) => newArea('region', 'r' + i, q.map(f.ll))); if (r() < 0.25) p.areas[0]!.holes = [box(w * 0.1, l * 0.05, w * 0.15, l * 0.15).map(f.ll)]; let nofly: XY[] | null = null;
  for (let i = Math.floor(r() * 4); i > 0; i--) { const b = newArea('building', 'b' + i, box(R(0, w), R(0, l), R(5, 40), R(5, 40)).map(f.ll)); b.obstacleHeight = H(r() < 0.1 ? null : R(3, 45)); p.areas.push(b); }
  if (r() < 0.35) p.areas.push(newArea('nofly', 'n', (nofly = box(R(-20, w), R(-20, l), R(5, 60), R(5, 60))).map(f.ll))); if (r() < 0.3) p.areas.push(newArea('nocapture', 'c', box(R(0, w), R(0, l), R(5, 40), R(5, 40)).map(f.ll)));
  if (r() < 0.85) p.takeoff = { at: f.ll([R(-60, w + 60), R(-60, l + 60)]), ground: H(null) }; if (r() < 0.4) { const a = R(0, 25), b = R(15, 120), g = R(-0.12, 0.12); p.terrain = [terrain((x, y) => 50 + a * Math.sin(x / b) + g * y)]; }
  p.battery.windSpeed = P([0, 0, 4, 9]); p.battery.windFromDeg = R(0, 360);
  Object.assign(p.settings, { type: P(STRATEGIES).type, heightM: R(15, 90), maxHeightM: P([50, 90, 120]), frontOverlap: R(0.55, 0.9), sideOverlap: R(0.4, 0.85), execution: r() < 0.3 ? 'stop' : 'continuous', trigger: P(['time', 'distance']), intervalS: P([2, 3, 5]), speed: r() < 0.15 ? R(1, 10) : null, shutterInv: P([200, 500, 1000, 2000]), maxBlurPx: P([0.3, 0.5, 1]), gimbalRate: P([15, 30, 60, 90]), gimbalSettleS: P([0, 0.3, 1]), triggerLatencyS: P([0, 0.3, 0.8]), bearing: r() < 0.4 ? R(0, 180) : null, ratio: P([1, 2, 3, 4]), secondPitch: -R(35, 80), obliquePitch: -R(40, 75), patternMode: P(['legstart', 'legstart', 'hold']), altitudeMode: P(['region', 'takeoff', 'agl']), levels: P([null, 1, 3]), standoffM: P([null, 8, 25, 60]) });
  return { p, nofly };
}
