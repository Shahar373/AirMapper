import type { ExecutionAction, Issue, Mission, Poi, Waypoint } from '../core/types.ts';
import { newId } from '../core/defaults.ts';
import { parseCsv } from '../io/csv.ts';
import { ACTION_CODE } from './schema.ts';

export class ImportError extends Error { code: string; params: Record<string, string | number>; constructor(code: string, params: Record<string, string | number> = {}) { super(code); this.code = code; this.params = params; } }
const TO_METRES: Record<string, number> = { m: 1, ft: 0.3048, feet: 0.3048 }, TO_MS: Record<string, number> = { 'm/s': 1, mph: 0.44704, 'mi/h': 0.44704, 'km/h': 1 / 3.6, kmh: 1 / 3.6, 'ft/s': 0.3048, kn: 0.514444, kt: 0.514444 };
const ACTIONS = Object.fromEntries(Object.entries(ACTION_CODE).map(([k, v]) => [v, k])) as Record<number, ExecutionAction['type']>;
const KNOWN = new Set(['latitude', 'longitude', 'altitude', 'heading', 'curvesize', 'rotationdir', 'gimbalmode', 'gimbalpitchangle', 'altitudemode', 'speed', 'poi_latitude', 'poi_longitude', 'poi_altitude', 'poi_altitudemode', 'photo_timeinterval', 'photo_distinterval']);

export type CsvImport = { mission: Mission; pois: Poi[]; issues: Issue[] };
/** Reads a Litchi CSV by column name. Unknown columns are kept on each waypoint, unknown values are reported. */
export function importLitchiCsv(text: string): CsvImport {
  const rows = parseCsv(text), head = rows.shift(); if (!head) throw new ImportError('csv-empty');
  const cols = new Map<string, { i: number; unit: string }>(), extra: { i: number; name: string }[] = [];
  head.forEach((h, i) => { const m = /^\s*([^()]+?)\s*(?:\(([^)]*)\))?\s*$/.exec(h), name = (m?.[1] ?? h).trim().toLowerCase(), unit = (m?.[2] ?? '').trim().toLowerCase(); if (KNOWN.has(name) || /^action(type|param)\d+$/.test(name)) cols.set(name, { i, unit }); else if (h.trim()) extra.push({ i, name: h.trim() }); });
  if (!cols.has('latitude') || !cols.has('longitude')) throw new ImportError('csv-no-position');
  if (!rows.length) throw new ImportError('csv-empty');
  const issues: Issue[] = [], scale = (name: string, table: Record<string, number>, unit: string) => { const u = cols.get(name)?.unit || unit, k = table[u]; if (k === undefined) throw new ImportError('csv-unit', { column: name, unit: u }); return k; };
  const kAlt = scale('altitude', TO_METRES, 'm'), kCurve = scale('curvesize', TO_METRES, 'm'), kSpeed = scale('speed', TO_MS, 'm/s'), kPoi = scale('poi_altitude', TO_METRES, 'm');
  const pois: Poi[] = [], unknown = new Set<number>(), wps: Waypoint[] = []; let curved = false, acts = false, noPoi = 0, turns = 0;
  rows.forEach((r, n) => {
    const get = (name: string, dflt: number): number => { const c = cols.get(name); if (!c) return dflt; const t = (r[c.i] ?? '').trim(); if (t === '') return dflt; const v = Number(t); if (!Number.isFinite(v)) throw new ImportError('csv-number', { row: n + 2, column: name, value: t.slice(0, 40) }); return v; };
    const lat = get('latitude', NaN), lon = get('longitude', NaN); if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new ImportError('csv-position', { row: n + 2 });
    const actions: ExecutionAction[] = [];
    for (let k = 1; cols.has(`actiontype${k}`); k++) { const t = get(`actiontype${k}`, -1), v = get(`actionparam${k}`, 0); if (t === -1) continue; const type = ACTIONS[t]; if (!type) { unknown.add(t); continue; } actions.push({ type, value: type === 'stay' ? v / 1000 : type === 'tilt' || type === 'rotate' ? v : 0 }); }
    const pa = get('poi_latitude', 0), po = get('poi_longitude', 0), gm = get('gimbalmode', 0); let poiId: string | null = null;
    if (pa !== 0 || po !== 0) { const hm = get('poi_altitude', 0) * kPoi, ref = get('poi_altitudemode', 0) === 1 ? 'agl' as const : 'takeoff' as const; let q = pois.find(x => Math.abs(x.at.lat - pa) < 1e-7 && Math.abs(x.at.lon - po) < 1e-7 && Math.abs(x.heightM - hm) < 0.01 && x.heightRef === ref); if (!q) pois.push(q = { id: newId('poi'), name: `POI ${pois.length + 1}`, at: { lat: pa, lon: po }, heightM: hm, heightRef: ref }); poiId = q.id; }
    const ti = get('photo_timeinterval', -1), di = get('photo_distinterval', -1), curve = get('curvesize', 0) * kCurve, speed = get('speed', 0) * kSpeed;
    if (curve > 0.25 && n > 0 && n < rows.length - 1) curved = true; if (actions.length) acts = true;
    if (ti > 0 && di > 0) issues.push({ code: 'im-both-intervals', severity: 'warning', params: { row: n + 1 } });
    if (gm !== 0 && gm !== 1 && gm !== 2) issues.push({ code: 'im-gimbal-mode', severity: 'warning', params: { row: n + 1, value: gm } });
    if (gm === 1 && !poiId) noPoi++; if (get('rotationdir', 0) !== 0) turns++;
    const ex = Object.fromEntries(extra.map(e => [e.name, r[e.i] ?? '']));
    wps.push({ id: `w${n + 1}`, at: { lat, lon }, heightM: get('altitude', 0) * kAlt, heightRef: get('altitudemode', 0) === 1 ? 'agl' : 'takeoff', speed: speed > 0 ? speed : 5, heading: cols.has('heading') ? { mode: 'fixed', deg: get('heading', 0) } : { mode: 'course' },
      pitch: gm === 2 ? { mode: 'fixed', deg: get('gimbalpitchangle', 0) } : gm === 1 && poiId ? { mode: 'poi' } : { mode: 'free' }, poiId, cornerM: curve,
      trigger: di > 0 ? { kind: 'distance', valueM: di } : ti > 0 ? { kind: 'time', valueS: ti } : { kind: 'none' }, actions, role: 'manual', passId: null, ...(extra.length ? { extra: ex } : {}) });
    if (speed <= 0) issues.push({ code: 'im-speed-zero', severity: 'info', params: { row: n + 1 } });
  });
  if (!cols.has('altitude')) issues.push({ code: 'im-no-altitude', severity: 'error' });
  if (noPoi) issues.push({ code: 'im-no-poi', severity: 'warning', params: { count: noPoi } });
  if (turns) issues.push({ code: 'im-rotation', severity: 'warning', params: { count: turns } });
  if (unknown.size) issues.push({ code: 'im-unknown-action', severity: 'warning', params: { codes: [...unknown].join(', ') } });
  if (extra.length) issues.push({ code: 'im-extra-columns', severity: 'warning', params: { names: extra.map(e => e.name).join(', ') } });
  if (kAlt !== 1) issues.push({ code: 'im-imperial', severity: 'info' });
  if (kAlt !== 1 && wps.some(w => w.trigger.kind === 'distance')) issues.push({ code: 'im-imperial-interval', severity: 'warning' });
  if (!cols.has('heading') && !cols.has('gimbalmode') && !cols.has('speed')) issues.push({ code: 'im-positions-only', severity: 'warning' });
  const path = curved && !acts ? 'curved' as const : 'straight' as const; issues.push({ code: 'im-path-guessed', severity: 'warning', params: { path: path === 'curved' ? 'Curved Turns' : 'Straight Lines' } });
  const zero = issues.filter(i => i.code === 'im-speed-zero'), rest = issues.filter(i => i.code !== 'im-speed-zero'); if (zero.length) rest.push({ code: 'im-speed-zero', severity: 'warning', params: { count: zero.length } });
  return { mission: { type: 'manual', origin: 'manual', path, waypoints: wps, captures: [], passes: [], lostCaptureM: 0, settingsKey: '', gridBearingDeg: null }, pois, issues: rest };
}
