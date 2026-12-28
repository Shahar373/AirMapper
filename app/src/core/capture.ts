// Photo spacing and speed are one problem: the gimbal, the interval and the blur limits all depend on both. They are solved together here,
// and the result is checked again with the final rounded numbers. Nothing is relaxed: when a limit cannot be met it is reported.
import type { CameraProfile, Settings } from './types.ts';
import type { SpeedLimit } from './camera.ts';
import { CAMERAS, MAVIC_AIR_2 } from './defaults.ts';
import { gimbalBlurPx, maxStep, isConstant } from './pattern.ts';

/** Shortest distance between two waypoints that hold or move the gimbal. Litchi refuses legs below 0.6 m. */
export const GIMBAL_LEG_M = 0.7;
export const MIN_SPEED = 0.1;
export type CaptureCheckId = 'spacing' | 'interval' | 'blur' | 'gimbal-blur' | 'gimbal-rate' | 'gimbal-time' | 'aircraft' | 'min-speed';
/** One limit with the value that the final numbers give. `max`: value must not exceed limit; `min`: must not fall below it. */
export type CaptureCheck = { id: CaptureCheckId; value: number; limit: number; sense: 'max' | 'min'; ok: boolean };
export type HoldTimes = { holdS: number; moveS: number; settleS: number };
export type CaptureSolution = { spacingM: number; speed: number; limit: SpeedLimit; checks: CaptureCheck[]; feasible: boolean; hold: HoldTimes | null };

/** The camera may expose at any moment from the trigger to `latency` later, then reads the sensor out. The gimbal is followed over that whole time. */
export const exposureWindow = (s: Settings) => s.triggerLatencyS + 1 / s.shutterInv + CAMERAS[s.camera].readoutS;
/** What the gimbal needs between two photos with different pitch. The photo may be exposed at any moment within the trigger latency. */
export const holdTimes = (s: Settings, cam: CameraProfile, stepDeg: number): HoldTimes => ({ holdS: s.triggerLatencyS + 1 / s.shutterInv + cam.readoutS, moveS: stepDeg / s.gimbalRate, settleS: s.gimbalSettleS });
/** Lengths of the three parts of a leg at speed v: gimbal still after the photo, moving, still before the next photo. */
export const holdLengths = (h: HoldTimes, v: number) => ({ hold: Math.max(GIMBAL_LEG_M, v * h.holdS), move: Math.max(GIMBAL_LEG_M, v * h.moveS), settle: h.settleS > 0 ? Math.max(GIMBAL_LEG_M, v * h.settleS) : 0 });
const holdLength = (h: HoldTimes, v: number) => { const x = holdLengths(h, v); return x.hold + x.move + x.settle; };

/**
 * Largest spacing first, then the fastest speed that keeps every limit at that spacing. All speed limits grow with the spacing, so the
 * largest spacing that the overlap allows is also the best one. With a time trigger on a line of constant pitch the spacing follows from
 * the speed; the interval and the translational blur are the only limits there, and neither gets worse when the spacing shrinks.
 */
export function solveCapture(o: { s: Settings; cam: CameraProfile; needM: number; gsd: number; cycle?: number[] | null; manual?: number | null }): CaptureSolution {
  const { s, cam, needM, gsd } = o, exp = 1 / s.shutterInv, turning = !!o.cycle && !isConstant(o.cycle) && s.execution === 'continuous', step = turning ? maxStep(o.cycle!) : 0, timed = s.trigger === 'time' && s.execution === 'continuous' && !turning, hold = turning && s.patternMode === 'hold' ? holdTimes(s, cam, step) : null;
  let d = Math.floor(needM * 100) / 100;
  const limits: SpeedLimit[] = [{ speed: d / s.intervalS, limit: 'interval' }, { speed: s.maxBlurPx * gsd / exp, limit: 'blur' }, { speed: MAVIC_AIR_2.maxSpeed, limit: 'aircraft' }];
  if (turning && !hold) limits.push({ speed: d * s.gimbalRate / step, limit: 'gimbal' }, { speed: s.maxBlurPx / (exp / gsd + gimbalBlurPx(cam, step / d, exp)), limit: 'gimbal' });
  if (hold) { let lo = 0, hi: number = MAVIC_AIR_2.maxSpeed; if (holdLength(hold, hi) > d) { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (holdLength(hold, m) <= d) lo = m; else hi = m; } hi = lo; } limits.push({ speed: hi, limit: 'gimbal' }); }
  const limit = limits.reduce((a, b) => b.speed < a.speed ? b : a), manual = o.manual === undefined ? s.speed : o.manual, speed = manual ?? Math.max(MIN_SPEED, Math.floor(limit.speed * 100 + 1e-9) / 100);
  if (timed) d = Math.min(d, speed * s.intervalS);
  // Every limit again, with the numbers that will be flown.
  const checks: CaptureCheck[] = [], check = (id: CaptureCheckId, value: number, lim: number, sense: 'max' | 'min') => { const e = 1e-6 + Math.abs(lim) * 1e-6; checks.push({ id, value, limit: lim, sense, ok: sense === 'max' ? value <= lim + e : value >= lim - e }); };
  const T = d / speed, blur = speed * exp / gsd;
  check('spacing', timed ? speed * s.intervalS : d, needM, 'max'); if (s.execution === 'continuous') { if (!timed) check('interval', T, s.intervalS, 'min'); check('blur', blur, s.maxBlurPx, 'max'); }
  if (turning && !hold) { check('gimbal-rate', step / T, s.gimbalRate, 'max'); check('gimbal-blur', blur + gimbalBlurPx(cam, step / T, exp), s.maxBlurPx, 'max'); }
  if (hold) { check('gimbal-time', d / speed, holdLength(hold, speed) / speed, 'min'); }
  check('aircraft', speed, MAVIC_AIR_2.maxSpeed, 'max'); if (limit.speed < MIN_SPEED) check('min-speed', limit.speed, MIN_SPEED, 'min');
  return { spacingM: d, speed, limit, checks, feasible: checks.every(c => c.ok), hold };
}
