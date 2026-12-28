import proj4 from 'proj4';
import type { LL } from '../core/types.ts';
proj4.defs('EPSG:2039', '+proj=tmerc +lat_0=31.7343936111111 +lon_0=35.2045169444444 +k=1.0000067 +x_0=219529.584 +y_0=626907.39 +ellps=GRS80 +towgs84=23.772,17.49,17.859,-0.3132,-1.85274,1.67299,-5.4262 +units=m +no_defs');
proj4.defs('EPSG:32636', '+proj=utm +zone=36 +datum=WGS84 +units=m +no_defs');
export type Parsed = { at: LL; system: 'WGS 84' | 'EPSG:2039' | 'EPSG:32636' };
export const convert = (e: number, n: number, crs: 'EPSG:2039' | 'EPSG:32636'): LL => { const [lon, lat] = proj4(crs, 'EPSG:4326', [e, n]); return { lat: lat!, lon: lon! }; };
/** Reads "lat, lon", degrees-minutes-seconds, Israeli TM (E N) or UTM 36N (E N). Returns null when unclear. */
export function parseCoordinate(text: string): Parsed | null {
  const t = text.trim().replace(/[\u2066-\u2069\u200e\u200f]/g, '');
  const dms = [...t.matchAll(/(\d+(?:\.\d+)?)\s*[°d]\s*(?:(\d+(?:\.\d+)?)\s*['′m]\s*)?(?:(\d+(?:\.\d+)?)\s*(?:"|″|''|s)\s*)?([NSEW])/gi)];
  if (dms.length === 2) {
    let lat = NaN, lon = NaN; for (const m of dms) { const v = Number(m[1]) + Number(m[2] ?? 0) / 60 + Number(m[3] ?? 0) / 3600, h = m[4]!.toUpperCase(), s = h === 'S' || h === 'W' ? -v : v; if (h === 'N' || h === 'S') lat = s; else lon = s; }
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { at: { lat, lon }, system: 'WGS 84' } : null;
  }
  const n = t.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/); if (!n) return null;
  const a = Number(n[1]), b = Number(n[2]);
  if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { at: { lat: a, lon: b }, system: 'WGS 84' };
  if (a >= 100000 && a <= 300000 && b >= 350000 && b <= 850000) return { at: convert(a, b, 'EPSG:2039'), system: 'EPSG:2039' };
  if (a >= 500000 && a <= 900000 && b >= 3200000 && b <= 3750000) return { at: convert(a, b, 'EPSG:32636'), system: 'EPSG:32636' };
  return null;
}
