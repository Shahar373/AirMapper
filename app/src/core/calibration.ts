// Turns flown missions into a correction factor. Few flights must not look like certainty, so every record is weighed against a prior.
import type { BatterySettings, CalibrationRecord } from './types.ts';

/** Assumed spread (natural log) of the uncorrected model error, and of one flight around the true factor. Project choices, not measurements. */
export const PRIOR_SD = 0.25, FLIGHT_SD = 0.12;
export const MIN_RECORDS_FOR_MARGIN = 3, LOWEST_MARGIN = 1.15;

/** Battery used in a flight divided by the uncorrected prediction. null when the record cannot be used. */
export function recordRatio(r: Pick<CalibrationRecord, 'startPct' | 'endPct' | 'modelWh' | 'capacityWh'>): number | null {
  if (!(r.startPct > r.endPct) || !(r.modelWh > 0)) return null; const k = (r.startPct - r.endPct) / 100 * r.capacityWh / r.modelWh;
  return k >= 0.2 && k <= 5 ? k : null;
}
export type Calibration = {
  /** Multiplies the model in every calculation. */
  factor: number; source: 'none' | 'manual' | 'records'; n: number;
  /** Plain geometric mean of the flights, before it is pulled towards 1. */
  measured: number | null;
  /** Remaining one-sided 95% uncertainty of the next flight, as a multiplier. null without records. */
  remaining: number | null;
  /** Conservative factor that the records support. Only offered from three flights on, never below 1.15 and never below the worst flight. */
  suggestedMargin: number | null;
  /** Largest use relative to the corrected prediction among the flights. */
  worst: number | null; days: number;
};
export function calibration(b: BatterySettings): Calibration {
  const use = b.records.filter(r => r.use).map(r => ({ r, k: recordRatio(r) })).filter((x): x is { r: CalibrationRecord; k: number } => x.k !== null), n = use.length;
  if (!n) return { factor: b.factor, source: b.calibrated || b.factor !== 1 ? 'manual' : 'none', n: 0, measured: null, remaining: null, suggestedMargin: null, worst: null, days: 0 };
  const x = use.map(u => Math.log(u.k)), mean = x.reduce((s, v) => s + v, 0) / n, spread = n > 1 ? Math.sqrt(x.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0, sd = Math.max(FLIGHT_SD, spread);
  const w = PRIOR_SD ** 2 / (PRIOR_SD ** 2 + sd ** 2 / n), factor = Math.exp(w * mean), post = Math.sqrt(1 / (1 / PRIOR_SD ** 2 + n / sd ** 2)), remaining = Math.exp(1.645 * Math.hypot(sd, post)), worst = Math.max(...use.map(u => u.k)) / factor;
  return { factor, source: 'records', n, measured: Math.exp(mean), remaining, worst, days: new Set(use.map(u => u.r.date)).size, suggestedMargin: n >= MIN_RECORDS_FOR_MARGIN ? Math.ceil(Math.max(LOWEST_MARGIN, remaining, worst) * 100) / 100 : null };
}
