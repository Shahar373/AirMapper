// Prior energy model for the Mavic Air 2. UNCALIBRATED: built only from DJI published figures.
export const BATTERY_WH = 40.42;            // DJI spec
const HOVER_MIN = 33, CRUISE_MIN = 34, CRUISE_V = 5, RANGE_M = 18500; // DJI spec, no wind
const G = 9.80665, MASS = 0.57, RHO = 1.225;
const PROP_R = 0.0914;                      // 7.2 inch propeller, assumption from the part name 7238
const TIP_V = 120;                          // assumption

export const P_HOVER = BATTERY_WH * 60 / HOVER_MIN;  // W, assumes the test used all rated energy
const P_CRUISE = BATTERY_WH * 60 / CRUISE_MIN;
export const V0 = Math.sqrt(MASS * G / (2 * RHO * 4 * Math.PI * PROP_R ** 2)); // hover induced velocity

const induced = v => Math.sqrt(Math.sqrt(1 + v ** 4 / (4 * V0 ** 4)) - v * v / (2 * V0 * V0));
const profile = v => 1 + 3 * v * v / TIP_V ** 2;
const shape = (pi, c) => v => (P_HOVER - pi) * profile(v) + pi * induced(v) + c * v ** 3;
const maxRange = p => { let m = 0; for (let v = 1; v <= 19; v += 0.05) m = Math.max(m, v / p(v)); return m * BATTERY_WH * 3600; };

/** Rotary-wing power curve (form of Zeng et al. 2019) fitted to hover time, 34 min at 18 km/h and 18.5 km. */
export function fitPrior() {
  const piFor = c => (P_HOVER * profile(CRUISE_V) - P_CRUISE + c * CRUISE_V ** 3) / (profile(CRUISE_V) - induced(CRUISE_V));
  let lo = 0, hi = 0.2;                     // range falls monotonically with c
  for (let i = 0; i < 60; i++) { const c = (lo + hi) / 2; maxRange(shape(piFor(c), c)) > RANGE_M ? lo = c : hi = c; }
  const c = (lo + hi) / 2, pi = piFor(c);
  return { inducedW: pi, profileW: P_HOVER - pi, parasite: c, power: shape(pi, c), rangeM: maxRange(shape(pi, c)) };
}
export const PRIOR = fitPrior();

export const DEFAULTS = {
  health: 1, startSoc: 1, reserveSoc: 0.30, // reserve is subtracted once, here only
  k: 1, kLow: 0.95, kHigh: 1.45,            // multiplier on model energy: central / optimistic / pessimistic
  climb: 3, descend: 2, accel: 2, climbEff: 0.6, descentFactor: 0.95,
};
export const budgetWh = (o = DEFAULTS) => BATTERY_WH * o.health * Math.max(0, o.startSoc - o.reserveSoc);

const wh = (w, s) => w * s / 3600;
/** Airspeed needed to hold ground velocity (speed, trackDeg) in wind blowing FROM windFromDeg. */
export function airspeed(speed, trackDeg, wind = 0, windFromDeg = 0) {
  const a = (trackDeg - windFromDeg) * Math.PI / 180;
  return Math.hypot(speed + wind * Math.cos(a), wind * Math.sin(a));
}
/** One straight leg flown stop-to-stop or fly-through. */
export function leg(dist, speed, { stop = false, trackDeg = 0, wind = 0, windFromDeg = 0 } = {}, o = DEFAULTS) {
  const ramp = stop ? speed / o.accel : 0;  // extra seconds of one accel + one brake versus constant speed
  const t = dist / speed + ramp;
  return { t, e: wh(PRIOR.power(airspeed(speed, trackDeg, wind, windFromDeg)), t) };
}
export const hover = (s, wind = 0) => ({ t: s, e: wh(PRIOR.power(wind), s) });
export function climb(dh, o = DEFAULTS) { const t = dh / o.climb; return { t, e: wh(P_HOVER, t) + MASS * G * dh / o.climbEff / 3600 }; }
export function descend(dh, o = DEFAULTS) { const t = dh / o.descend; return { t, e: wh(P_HOVER * o.descentFactor, t) }; }
export const sum = (...a) => a.flat().reduce((s, x) => ({ t: s.t + x.t, e: s.e + x.e }), { t: 0, e: 0 });
