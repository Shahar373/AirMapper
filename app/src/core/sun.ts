// Position of the sun (NOAA solar calculator equations, about 0.01 degrees for 1950-2050) and shadows on level ground.
// Geometry only: clouds, haze and trees that were not entered are not known here.
import type { LL, XY } from './types.ts';
import { deg, norm360, rad, union, type Poly } from './geo.ts';
import type { Prism } from './visibility.ts';

export const TIME_ZONE = 'Asia/Jerusalem';
export type Sun = { azimuth: number; elevation: number; /** Without refraction. */ geometric: number };
function terms(t: Date) {
  const T = (t.getTime() / 86400000 + 2440587.5 - 2451545) / 36525, L0 = norm360(280.46646 + T * (36000.76983 + T * 0.0003032)), M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289, om = 125.04 - 1934.136 * T, lam = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(om)), eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(om));
  const dec = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam))), y = Math.tan(rad(eps / 2)) ** 2, eot = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { dec, eot };
}
/** Azimuth clockwise from true north. Elevation includes standard refraction. */
export function sunPosition(t: Date, at: LL): Sun {
  const { dec, eot } = terms(t), min = t.getUTCHours() * 60 + t.getUTCMinutes() + t.getUTCSeconds() / 60, ha = rad(((min + eot + 4 * at.lon) / 4 - 180)), la = rad(at.lat);
  const el = Math.asin(Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)))), az = norm360(deg(Math.atan2(-Math.sin(ha) * Math.cos(dec), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.cos(ha) * Math.sin(la)))), h = deg(el), tn = Math.tan(el);
  const ref = h > 85 ? 0 : h > 5 ? 58.1 / tn - 0.07 / tn ** 3 + 0.000086 / tn ** 5 : h > -0.575 ? 1735 + h * (-518.2 + h * (103.4 + h * (-12.79 + h * 0.711))) : -20.772 / tn; return { azimuth: az, elevation: h + ref / 3600, geometric: h };
}
/** UTC offset of a zone at an instant, minutes. Uses the time zone data of the browser, including daylight saving time. */
const offsets = new Map<string, number>();
export function zoneOffset(t: Date, zone = TIME_ZONE): number {
  // Offsets change on a quarter of an hour at most, and asking the browser is slow, so each quarter is asked once.
  const key = `${zone}${Math.floor(t.getTime() / 900000)}`, known = offsets.get(key); if (known !== undefined) return known; if (offsets.size > 5000) offsets.clear();
  const q = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t).map(x => [x.type, Number(x.value)]));
  const v = Math.round((Date.UTC(q.year!, q.month! - 1, q.day, q.hour, q.minute, q.second) - Math.floor(t.getTime() / 1000) * 1000) / 60000); offsets.set(key, v); return v;
}
/** Instant of a wall-clock time. `date` is YYYY-MM-DD and `minutes` counts from midnight. */
export function fromLocal(date: string, minutes: number, zone = TIME_ZONE): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number], wall = Date.UTC(y, m - 1, d) + Math.round(minutes * 60000); let t = new Date(wall - zoneOffset(new Date(wall), zone) * 60000); t = new Date(wall - zoneOffset(t, zone) * 60000); return t;
}
export const localMinutes = (t: Date, zone = TIME_ZONE) => { const x = new Date(t.getTime() + zoneOffset(t, zone) * 60000); return x.getUTCHours() * 60 + x.getUTCMinutes() + x.getUTCSeconds() / 60; };
export type SunDay = { rise: number | null; set: number | null; noon: number; noonElevation: number; windows: [number, number][] };
/** Sunrise, sunset, solar noon and the times with the sun at least `minElevation` high; minutes after local midnight. */
export function sunDay(date: string, at: LL, minElevation = 30, zone = TIME_ZONE): SunDay {
  const el = (m: number) => sunPosition(fromLocal(date, m, zone), at).elevation, geo = (m: number) => sunPosition(fromLocal(date, m, zone), at).geometric, cross = (a: number, b: number, h: number, el: (m: number) => number) => { const up = el(a) < h; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if ((el(m) < h) === up) a = m; else b = m; } return (a + b) / 2; };
  // Usual definition of sunrise: centre of the sun 0.833 degrees below the horizon (34' refraction and 16' radius).
  const H = -0.833, step = 10; let rise: number | null = null, set: number | null = null, noon = 0, best = -99; const windows: [number, number][] = [];
  for (let m = 0; m < 1440; m += step) { const a = el(m), b = el(m + step); const ga = geo(m), gb = geo(m + step); if (ga < H && gb >= H) rise = cross(m, m + step, H, geo); if (ga >= H && gb < H) set = cross(m, m + step, H, geo); if (a < minElevation && b >= minElevation) windows.push([cross(m, m + step, minElevation, el), 1440]); if (a >= minElevation && b < minElevation && windows.length) windows[windows.length - 1]![1] = cross(m, m + step, minElevation, el); }
  for (let m = 0; m < 1440; m++) { const a = el(m); if (a > best) { best = a; noon = m; } } return { rise, set, noon, noonElevation: best, windows };
}
/** Length of the shadow of an object on level ground, or null when the sun is too low for a useful value. */
export const shadowLength = (heightM: number, elevation: number) => elevation > 1 ? heightM / Math.tan(rad(elevation)) : null;
/** Area on level ground at the base of a solid that it keeps out of the sun, without its own footprint cut away. */
export function shadowOf(o: Prism, sun: Sun): Poly[] {
  const L = shadowLength(o.topM - o.baseM, sun.elevation); if (L === null) return []; const v: XY = [-Math.sin(rad(sun.azimuth)) * L, -Math.cos(rad(sun.azimuth)) * L], r = o.poly.ring, move = (q: XY): XY => [q[0] + v[0], q[1] + v[1]];
  return union([{ ring: r, holes: [] }, { ring: r.map(move), holes: [] }, ...r.map((a, i): Poly => { const b = r[(i + 1) % r.length]!; return { ring: [a, b, move(b), move(a)], holes: [] }; }).filter(q => Math.abs((q.ring[1]![0] - q.ring[0]![0]) * v[1] - (q.ring[1]![1] - q.ring[0]![1]) * v[0]) > 0.01)]);
}
