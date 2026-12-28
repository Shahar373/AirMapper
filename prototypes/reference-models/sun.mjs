// NOAA low-precision solar position. Date in UTC; azimuth clockwise from north; geometric elevation (no refraction).
import { rad, deg } from './camera.mjs';
export function sunPosition(date, latDeg, lonDeg) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = rad((357.529 + 0.98560028 * d) % 360), q = (280.459 + 0.98564736 * d) % 360;
  const L = rad(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)), e = rad(23.439 - 0.00000036 * d);
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const H = rad(gmst * 15 + lonDeg) - ra, lat = rad(latDeg);
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H));
  return { azimuth: (deg(az) + 360) % 360, elevation: deg(el) };
}
export const shadow = (h, sun) => sun.elevation > 0
  ? { length: h / Math.tan(rad(sun.elevation)), direction: (sun.azimuth + 180) % 360 } : null;
