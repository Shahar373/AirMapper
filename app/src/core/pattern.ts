// Gimbal patterns: which pitch each photo of each line gets, and what that does to spacing, speed and sharpness.
import type { CameraProfile, Settings } from './types.ts';

/** "-90,-90,-60|-90" becomes [[-90,-90,-60],[-90]]. null when the text is not a valid pattern. */
export function parsePattern(text: string): number[][] | null {
  const lines = text.replace(/[\u2212\u2013]/g, '-').split(/[|/]/).map(l => l.split(/[\s,;]+/).filter(Boolean).map(Number));
  return lines.length >= 1 && lines.length <= 8 && lines.every(l => l.length >= 1 && l.length <= 24 && l.every(x => Number.isFinite(x) && x >= -90 && x <= -20)) ? lines : null;
}
export const formatPattern = (c: number[][]) => c.map(l => l.join(' ')).join(' / ');
/** Pitch cycles of the interleaved strategies. Line j uses cycle j modulo the number of cycles. */
export function patternCycles(s: Settings): number[][] | null {
  if (s.type === 'altline') return [...Array.from({ length: Math.max(1, Math.round(s.ratio)) }, () => [-90]), [s.secondPitch]];
  if (s.type === 'altpitch') return [[...Array.from({ length: Math.max(1, Math.round(s.ratio)) }, () => -90), s.secondPitch]];
  if (s.type === 'triple') return [s.triplePitches];
  if (s.type === 'asym') return parsePattern(s.customPattern);
  return null;
}
export const isConstant = (c: number[]) => c.every(x => x === c[0]);
/** Largest distance, in photos, between two photos with the same pitch in a repeating cycle. */
export function maxGap(c: number[], pitch: number): number {
  const at = c.flatMap((x, i) => x === pitch ? [i] : []); if (!at.length) return Infinity;
  return Math.max(...at.map((x, i) => (at[(i + 1) % at.length]! - x + c.length - 1) % c.length + 1));
}
/** Largest gimbal step between consecutive photos, degrees. */
export const maxStep = (c: number[]) => Math.max(...c.map((x, i) => Math.abs(x - c[(i + 1) % c.length]!)));
/** Fastest speed at which the gimbal can follow the pattern with the planning rate. */
export function gimbalSpeedLimit(s: Settings, c: number[], spacingM: number): number {
  const step = maxStep(c); if (!step) return Infinity;
  return spacingM / (step / s.gimbalRate + (s.patternMode === 'hold' ? s.gimbalSettleS + s.triggerLatencyS : 0));
}
/** Image shift during exposure caused by a turning gimbal, pixels at the image centre. */
export const gimbalBlurPx = (cam: CameraProfile, degPerS: number, exposureS: number) => degPerS * Math.PI / 180 * exposureS * cam.focalMm / (cam.sensorWmm / cam.widthPx);
