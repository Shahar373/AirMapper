import type { BatterySettings } from './types.ts';
import { rad } from './geo.ts';

// Rotary-wing power curve fitted to three published figures (33 min hover, 34 min at 5 m/s, 18.5 km). Uncalibrated.
// Same prior as prototypes/reference-models/energy.mjs. See docs/research/ENERGY_MODEL.md.
const WH = 40.42, P_HOVER = WH * 60 / 33, P_CRUISE = WH * 60 / 34, V_CRUISE = 5, RANGE = 18500;
const MASS = 0.57, G = 9.80665, TIP = 120, V0 = Math.sqrt(MASS * G / (2 * 1.225 * 4 * Math.PI * 0.0914 ** 2));
const ind = (v: number) => Math.sqrt(Math.sqrt(1 + v ** 4 / (4 * V0 ** 4)) - v * v / (2 * V0 * V0));
const pro = (v: number) => 1 + 3 * v * v / TIP ** 2;
const curve = (pi: number, c: number) => (v: number) => (P_HOVER - pi) * pro(v) + pi * ind(v) + c * v ** 3;
function fit() {
  const pi = (c: number) => (P_HOVER * pro(V_CRUISE) - P_CRUISE + c * V_CRUISE ** 3) / (pro(V_CRUISE) - ind(V_CRUISE));
  const range = (p: (v: number) => number) => { let m = 0; for (let v = 1; v <= 19; v += 0.05) m = Math.max(m, v / p(v)); return m * WH * 3600; };
  let lo = 0, hi = 0.2;
  for (let i = 0; i < 50; i++) { const c = (lo + hi) / 2; if (range(curve(pi(c), c)) > RANGE) lo = c; else hi = c; }
  return curve(pi(lo), lo);
}
const fitted = fit();
/** Electrical power in watts at a given airspeed. */
export const power = (airspeed: number) => fitted(airspeed);

export const RATES = { climb: 3, descend: 2, accel: 2, lateral: 2, yaw: 60, gimbal: 60, climbEff: 0.6, descentFactor: 0.95 };

/** Airspeed needed for a ground velocity in wind that blows FROM windFromDeg. */
export function airspeed(ground: number, trackDeg: number, wind: number, windFromDeg: number) {
  const a = rad(trackDeg - windFromDeg);
  return Math.hypot(ground + wind * Math.cos(a), wind * Math.sin(a));
}
export const energyWh = (watts: number, seconds: number) => watts * seconds / 3600;

/** Time for one leg with start and end speeds, using constant acceleration. Short legs may never reach cruise. */
export function legProfile(lengthM: number, cruise: number, v0: number, v1: number) {
  const a = RATES.accel;
  let vp = Math.max(cruise, v0, v1);
  const need = (v: number) => (v * v - v0 * v0) / (2 * a) + (v * v - v1 * v1) / (2 * a);
  if (need(vp) > lengthM) vp = Math.max(v0, v1, Math.sqrt(Math.max(0, a * lengthM + (v0 * v0 + v1 * v1) / 2)));
  const t1 = (vp - v0) / a, t3 = (vp - v1) / a, d2 = Math.max(0, lengthM - need(vp));
  return { peak: vp, accelS: t1, cruiseS: vp > 0 ? d2 / vp : 0, brakeS: t3, seconds: t1 + t3 + (vp > 0 ? d2 / vp : 0) };
}
export function legEnergy(lengthM: number, cruise: number, v0: number, v1: number, trackDeg: number, b: BatterySettings) {
  const p = legProfile(lengthM, cruise, v0, v1), w = (v: number) => power(airspeed(v, trackDeg, b.windSpeed, b.windFromDeg));
  return { s: p.seconds, wh: energyWh(w((v0 + p.peak) / 2), p.accelS) + energyWh(w(p.peak), p.cruiseS) + energyWh(w((p.peak + v1) / 2), p.brakeS), peak: p.peak };
}
export const hoverEnergy = (s: number, b: BatterySettings) => ({ s, wh: energyWh(power(b.windSpeed), s) });
export function verticalEnergy(dh: number, b: BatterySettings) {
  const s = Math.abs(dh) / (dh > 0 ? RATES.climb : RATES.descend), base = energyWh(power(b.windSpeed), s);
  return { s, wh: dh > 0 ? base + MASS * G * dh / RATES.climbEff / 3600 : base * RATES.descentFactor };
}

/** Energy available between the starting charge and the reserve. The reserve is subtracted here and nowhere else. */
export const usableWh = (b: BatterySettings) => b.capacityWh * b.healthPct / 100 * Math.max(0, b.startPct - b.reservePct) / 100;
export function batteryResult(modelWh: number, b: BatterySettings) {
  const full = b.capacityWh * b.healthPct / 100, nominal = modelWh * b.factor, conservative = nominal * b.conservativeFactor;
  return {
    nominalWh: nominal, conservativeWh: conservative, usableWh: usableWh(b), reserveWh: full * b.reservePct / 100,
    remainingNominalPct: b.startPct - nominal / full * 100, remainingConservativePct: b.startPct - conservative / full * 100,
    fits: conservative <= usableWh(b) + 1e-9, fitsNominal: nominal <= usableWh(b) + 1e-9, calibrated: b.calibrated !== null,
  };
}
/** Calibration factor from one flown mission: battery used, divided by the uncorrected model value. */
export const calibrationFactor = (startPct: number, endPct: number, modelWh: number, b: BatterySettings) =>
  (startPct - endPct) / 100 * b.capacityWh * b.healthPct / 100 / modelWh;
