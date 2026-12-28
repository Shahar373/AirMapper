import { encodeGrid } from '../src/core/terrain.ts'; import type { TerrainLayer } from '../src/core/types.ts';
import assert from 'node:assert/strict';
import type { Area, AreaKind, LL, Project, Settings, XY } from '../src/core/types.ts';
import { newArea, newProject } from '../src/core/defaults.ts';
import { localFrame } from '../src/core/geo.ts';
import { generate } from '../src/core/planner.ts';
import { analyse } from '../src/core/analysis.ts';
/** Mathematical test origin in open sea. Not a flight location. */
export const O: LL = { lat: 32, lon: 33 }, F = localFrame(O);
export const near = (a: number, b: number, tol: number, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} +/- ${tol}`);
export const rect = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const area = (kind: AreaKind, ring: XY[], holes: XY[][] = [], name = kind): Area => newArea(kind, name, ring.map(F.ll), holes.map(h => h.map(F.ll)));
export function project(settings: Partial<Settings> = {}, areas: Area[] = [area('region', rect(20, 20, 120, 120))], takeoff: LL | null = O): Project {
  const p = newProject('test'); p.areas = areas; p.settings = { ...p.settings, ...settings }; p.takeoff = takeoff && { at: takeoff, ground: { valueM: null, reference: 'orthometric', datum: null, source: 'unknown', uncertaintyM: null } }; return p;
}
export function plan(p: Project) { const g = generate(p); assert.ok(g.mission, JSON.stringify(g.issues)); const q = { ...p, mission: g.mission }; return { p: q, m: g.mission!, a: analyse(q, g.issues), issues: g.issues }; }
export const codes = (a: { issues: { code: string }[] }) => a.issues.map(i => i.code);
/** Terrain from a formula. 5 m cells, 1 km across. */
export function terrain(z: (x: number, y: number) => number, o: Partial<TerrainLayer> = {}): TerrainLayer {
  const n = 201, a = F.ll([-500, -500]), b = F.ll([500, 500]), dLat = (b.lat - a.lat) / (n - 1), dLon = (b.lon - a.lon) / (n - 1), v = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [x, y] = F.xy({ lat: a.lat + j * dLat, lon: a.lon + i * dLon }); v[j * n + i] = z(x, y); }
  return { id: 't' + Math.random(), name: 'test', role: 'ground', kind: 'DTM', reference: 'orthometric', datum: 'test', uncertaintyM: 0.5, source: 'test', date: '', crs: 'EPSG:4326', nativeResM: 5, resampleErrorM: 0, lat0: a.lat, lon0: a.lon, dLat, dLon, width: n, height: n, ...encodeGrid(v), ...o };
}
