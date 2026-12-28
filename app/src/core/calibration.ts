// Turns flown missions into a correction factor. Few flights must not look like certainty, so every record is weighed against a prior.
import type { BatterySettings, CalibrationRecord, FlightKind, FlightProfile, Mission } from './types.ts';
import type { Simulation } from './simulate.ts';
import { isStructure } from './structures.ts';

/** Assumed spread (natural log) of the uncorrected model error, and of one flight around the true factor. Project choices, not measurements. */
export const PRIOR_SD = 0.25, FLIGHT_SD = 0.12;
export const MIN_RECORDS_FOR_MARGIN = 3, LOWEST_MARGIN = 1.15;

/** Battery used in a flight divided by the uncorrected prediction. null when the record cannot be used. */
export function recordRatio(r: Pick<CalibrationRecord, 'startPct' | 'endPct' | 'modelWh' | 'capacityWh'>): number | null {
  if (!(r.startPct > r.endPct) || !(r.modelWh > 0)) return null; const k = (r.startPct - r.endPct) / 100 * r.capacityWh / r.modelWh;
  return k >= 0.2 && k <= 5 ? k : null;
}
/** Extra spread when a flight is carried over to a different kind of mission or to different conditions. Project choices, not measurements. */
export const TRANSFER = { kind: 0.15, wind: 0.1, battery: 0.08, unknown: 0.15 } as const;
/** Without flights that resemble the mission, the conservative factor of a project is not taken below this. */
export const DEFAULT_MARGIN = 1.45;
export type Mismatch = keyof typeof TRANSFER;
/** What the records say about this mission. supported: three or more similar flights. partial: one or two. different: none is similar. */
export type Applicability = 'supported' | 'partial' | 'different' | 'unknown';

export function missionProfile(m: Pick<Mission, 'path' | 'type' | 'passes' | 'waypoints'>, sim: Pick<Simulation, 'by' | 'seconds' | 'distanceM'>): FlightProfile {
  const T = sim.seconds || 1, part = (...k: string[]) => k.reduce((s, x) => s + (sim.by[x]?.s ?? 0), 0) / T, hoverShare = part('hover', 'gimbal', 'yaw', 'takeoffLanding'), climbShare = part('climb', 'descent'), dense = m.waypoints.length / (T / 60);
  const kind: FlightKind = m.path === 'straight' ? 'stop' : isStructure(m.type) ? 'structure' : climbShare > 0.2 ? 'climb' : dense > 15 ? 'dense' : 'continuous';
  return { kind, hoverShare, climbShare, meanSpeed: sim.distanceM / T, waypoints: m.waypoints.length };
}
/** Reasons why a flight may not carry over to this mission. */
export function mismatches(r: CalibrationRecord, b: BatterySettings, now: FlightProfile | null): Mismatch[] {
  const out: Mismatch[] = []; if (!now) return out; if (!r.profile) out.push('unknown'); else if (r.profile.kind !== now.kind) out.push('kind');
  if (r.windSpeed !== null && Math.abs(r.windSpeed - b.windSpeed) > 3) out.push('wind'); if (Math.abs(r.capacityWh / (b.capacityWh * b.healthPct / 100) - 1) > 0.05) out.push('battery'); return out;
}
export type Calibration = {
  /** Multiplies the model in every calculation. */
  factor: number; source: 'none' | 'manual' | 'records'; n: number;
  /** Plain geometric mean of the flights, before it is pulled towards 1. */
  measured: number | null;
  /** Remaining one-sided 95% uncertainty of the next flight, as a multiplier. null without records. */
  remaining: number | null;
  /** Conservative factor that similar flights support. Only offered from three similar flights on, never below 1.15 and never below the worst flight. */
  suggestedMargin: number | null;
  /** Largest use relative to the corrected prediction among the flights. */
  worst: number | null; days: number;
  applicability: Applicability; similar: number; mismatch: { id: string; why: Mismatch[] }[];
  /** Conservative factor really used. Higher than the project's own one when the flights do not support that for this mission. */
  margin: number; marginRaised: boolean;
};
/**
 * `now` describes the mission. Flights of another kind still count, but with a larger spread, so they move the factor less.
 * A conservative factor below the default is only used when at least three similar flights support it.
 */
export function calibration(b: BatterySettings, now: FlightProfile | null = null): Calibration {
  const use = b.records.filter(r => r.use).map(r => ({ r, k: recordRatio(r) })).filter((x): x is { r: CalibrationRecord; k: number } => x.k !== null), n = use.length, own = b.conservativeFactor;
  if (!n) { const manual = b.calibrated || b.factor !== 1; return { factor: b.factor, source: manual ? 'manual' : 'none', n: 0, measured: null, remaining: null, suggestedMargin: null, worst: null, days: 0, applicability: 'unknown', similar: 0, mismatch: [], margin: own, marginRaised: false }; }
  const why = use.map(u => mismatches(u.r, b, now)), like = use.filter((_, i) => !why[i]!.length), x = use.map(u => Math.log(u.k)), mean = x.reduce((s, v) => s + v, 0) / n, spread = n > 1 ? Math.sqrt(x.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0, sd = Math.max(FLIGHT_SD, spread);
  // Each flight weighs by its own spread. With only similar flights this is the usual mean, pulled towards the uncorrected model.
  const w = why.map(l => 1 / (sd ** 2 + l.reduce((s, k) => s + TRANSFER[k] ** 2, 0))), W = w.reduce((s, v) => s + v, 0), prior = 1 / PRIOR_SD ** 2, factor = Math.exp(x.reduce((s, v, i) => s + v * w[i]!, 0) / (prior + W)), post = Math.sqrt(1 / (prior + W)), remaining = Math.exp(1.645 * Math.hypot(sd, post)), worst = Math.max(...use.map(u => u.k)) / factor;
  const applicability: Applicability = !now ? 'unknown' : like.length >= MIN_RECORDS_FOR_MARGIN ? 'supported' : like.length ? 'partial' : why.every(l => l.includes('unknown')) ? 'unknown' : 'different', margin = applicability === 'supported' ? own : Math.max(own, DEFAULT_MARGIN);
  return { factor, source: 'records', n, measured: Math.exp(mean), remaining, worst, days: new Set(use.map(u => u.r.date)).size, suggestedMargin: like.length >= MIN_RECORDS_FOR_MARGIN ? Math.ceil(Math.max(LOWEST_MARGIN, remaining, worst) * 100) / 100 : null, applicability, similar: like.length, mismatch: use.map((u, i) => ({ id: u.r.id, why: why[i]! })), margin, marginRaised: margin > own + 1e-9 };
}
