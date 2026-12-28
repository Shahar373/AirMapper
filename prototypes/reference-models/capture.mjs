// Capture-rate and pitch-schedule feasibility.
/** Speed ceiling and which constraint sets it. */
export function maxCaptureSpeed({ spacing, interval, exposureS, gsd, maxBlurPx = 0.5, vMax = 12 }) {
  const c = { 'camera interval': spacing / interval, 'motion blur': maxBlurPx * gsd / exposureS, aircraft: vMax };
  const limit = Object.keys(c).reduce((a, b) => c[a] <= c[b] ? a : b);
  return { speed: c[limit], limit };
}
/** Plateau schedule: per photo one constant-pitch HOLD leg (trigger at its start) and one SLEW leg. */
export function holdSlewSchedule({ deltaDeg, period, triggerLatencyMax, exposureS, readoutS, settleS = 0.3, slewCapDegS = 60 }) {
  const holdS = triggerLatencyMax + exposureS + readoutS;
  const slewS = period - holdS - settleS;
  const rate = slewS > 0 ? deltaDeg / slewS : Infinity;
  return { holdS, slewS, rate, feasible: rate <= slewCapDegS };
}
/** Photos cannot be taken faster than the interval, so total capture time has a floor whatever the pitch pattern. */
export const captureTimeFloor = (photos, interval) => photos * interval;
