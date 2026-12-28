// Interleaved gimbal schedules (N nadir : 1 oblique). Phase 2 provides the model and the calculations.
// Export of interleaved schedules is Phase 3 and depends on field tests T04-T06.
import type { CameraProfile, GimbalSchedule } from './types.ts';
import { captureSpeedLimit, footprint, nadirGsd, shiftOverlap, spacingFor } from './camera.ts';

export const SCHEDULES: GimbalSchedule[] = [1, 2, 3, 4].map(n => ({ nadirPerOblique: n, nadirPitch: -90, obliquePitch: -60 }));

/** Pitch of photo number i along a line. */
export const pitchAt = (s: GimbalSchedule, i: number) => s.nadirPerOblique > 0 && i % (s.nadirPerOblique + 1) === s.nadirPerOblique ? s.obliquePitch : s.nadirPitch;

/** Distance between same-angle photos for a given distance between consecutive photos. */
export function sameAngleSpacing(s: GimbalSchedule, photoSpacingM: number) {
  const n = s.nadirPerOblique;
  if (n <= 0) return { nadirMean: photoSpacingM, nadirMax: photoSpacingM, oblique: null };
  return { nadirMean: photoSpacingM * (n + 1) / n, nadirMax: 2 * photoSpacingM, oblique: (n + 1) * photoSpacingM };
}
/**
 * Photo spacing at which the nadir photos still meet `frontOverlap` across the gap left by each oblique photo,
 * with the overlap that the oblique photos then really have. The oblique result can be far below the request.
 */
export function evaluateSchedule(cam: CameraProfile, h: number, s: GimbalSchedule, o: { frontOverlap: number; intervalS: number; exposureS: number; maxBlurPx: number; maxSpeed: number }) {
  const nad = footprint(cam, h, 0, s.nadirPitch)!, obl = footprint(cam, h, 0, s.obliquePitch)!, need = spacingFor(nad, o.frontOverlap, 0);
  const photoSpacingM = s.nadirPerOblique > 0 ? need / 2 : need, same = sameAngleSpacing(s, photoSpacingM);
  const speed = captureSpeedLimit({ spacingM: photoSpacingM, intervalS: o.intervalS, exposureS: o.exposureS, gsd: nadirGsd(cam, h), maxBlurPx: o.maxBlurPx, maxSpeed: o.maxSpeed });
  const obliqueOverlap = same.oblique === null ? null : shiftOverlap(obl, same.oblique, 0);
  return { photoSpacingM, ...same, nadirWorstOverlap: shiftOverlap(nad, same.nadirMax, 0), obliqueOverlap, obliqueMeetsRequest: obliqueOverlap !== null && obliqueOverlap >= o.frontOverlap - 1e-6, speed: speed.speed, limit: speed.limit };
}
