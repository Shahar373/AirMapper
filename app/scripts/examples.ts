// Example projects. Coordinates are in open sea on purpose: nothing here is a place to fly.
import { writeFileSync } from 'node:fs';
import { newArea, newProject } from '../src/core/defaults.ts';
import { writeArrayBuffer } from 'geotiff';
import { corridor, localFrame } from '../src/core/geo.ts';
import { importTerrain, openRaster } from '../src/io/raster.ts';
import { generate, projectFrame } from '../src/core/planner.ts';
import { serialize } from '../src/io/project.ts';
import { compileLitchi } from '../src/litchi/export.ts';
import type { Area, AreaKind, Project, Settings, XY } from '../src/core/types.ts';
const f = localFrame({ lat: 32.2, lon: 34.4 });
const NOTE = 'EXAMPLE ONLY - open sea coordinates, do not fly. דוגמה בלבד: הקואורדינטות בלב ים, אין לטוס.';
export function example(name: string, settings: Partial<Settings>, areas: [AreaKind, string, XY[], XY[][]?, Partial<Area>?][], more: Partial<Project> = {}): Project {
  const p = newProject(name); p.notes = NOTE; p.createdAt = p.modifiedAt = '2026-01-01T00:00:00.000Z'; p.settings = { ...p.settings, ...settings }; p.takeoff = { at: f.ll([-15, -15]), ground: { valueM: null, reference: 'orthometric', datum: null, source: 'unknown', uncertaintyM: null } };
  Object.assign(p, more);
  p.areas = areas.map(([k, n, r, h, x], i) => ({ ...newArea(k, n, r.map(f.ll), (h ?? []).map(x => x.map(f.ll))), ...x, id: `area${i + 1}` }));
  const g = generate(p); if (!g.mission) throw new Error(name); return { ...p, mission: g.mission };
}
const box = (a: number, b: number, c: number, d: number): XY[] => [[a, b], [c, b], [c, d], [a, d]];
// A smooth invented slope with a small hill, written as a real GeoTIFF. It is test data, not a survey of any place.
(globalThis as unknown as { FileReader: unknown }).FileReader ??= class { result: unknown; onload: (() => void) | null = null; readAsArrayBuffer(b: Blob) { void b.arrayBuffer().then(r => { this.result = r; this.onload?.(); }); } };
const W = 120, STEP = 0.00003, NW = f.ll([-90, 260]), tif = async (v: ArrayLike<number>, w: number, d: number, o: object) => new Uint8Array(await writeArrayBuffer(v as never, { width: w, height: w, GeographicTypeGeoKey: 4326, GTModelTypeGeoKey: 2, GTRasterTypeGeoKey: 1, ModelPixelScale: [d, d, 0], ModelTiepoint: [0, 0, 0, NW.lon, NW.lat, 0], ...o } as never) as ArrayBuffer);
const heights = Float32Array.from({ length: W * W }, (_, k) => { const x = k % W, y = Math.floor(k / W); return Math.round((20 + x * 0.17 + 14 * Math.exp(-(((x - 62) / 15) ** 2 + ((y - 62) / 18) ** 2))) * 100) / 100; });
const DTM = await tif(heights, W, STEP, { VerticalCSTypeGeoKey: 3855 }), P = 600, ORTHO = await tif(Uint8Array.from({ length: P * P * 3 }, (_, k) => { const i = Math.floor(k / 3), x = i % P, y = Math.floor(i / P), road = Math.abs(x - 300 - 60 * Math.sin(y / 90)) < 14, tile = ((x >> 5) + (y >> 5)) % 2; return road ? 120 : [96 + tile * 14, 118 + tile * 12, 74 + tile * 8][k % 3]!; }), P, STEP / 5, { SamplesPerPixel: 3, BitsPerSample: [8, 8, 8], SampleFormat: [1, 1, 1], PhotometricInterpretation: 2 });
const info = await openRaster(new Blob([DTM]), 'example-dtm.tif'), TERRAIN = { ...await importTerrain(info, { crs: 'EPSG:4326', kind: 'DTM', reference: 'orthometric', datum: 'EGM2008', uncertaintyM: 0.5, box: null }), id: 'terrain1' };
const high = (m: number): Partial<Area> => ({ obstacleHeight: { valueM: m, reference: 'takeoff', datum: null, source: 'manual', uncertaintyM: null } }), L: XY[] = [[40, 35], [75, 35], [75, 50], [55, 50], [55, 70], [40, 70]], AXIS: XY[] = [[0, 0], [70, 20], [130, 85], [210, 95]], cor = (l: XY[], w: number): [XY[], undefined, Partial<Area>] => [corridor(l, w).ring, undefined, { corridor: { line: l.map(f.ll), widthM: w, widths: null } }];
export const EXAMPLES: [string, () => Project][] = [
  ['example-terrain-following', () => example('Example – Terrain following', { type: 'nadir', altitudeMode: 'agl', heightM: 45 }, [['region', 'Slope and hill', box(20, 30, 170, 140)]], { terrain: [TERRAIN] })],
  ['example-alternating-pitch', () => example('Example – Alternating pitch (experimental)', { type: 'altpitch', ratio: 1 }, [['region', 'Site', box(0, 0, 90, 70)]])],
  ['example-adaptive-hybrid', () => example('Example – Adaptive hybrid', { type: 'adaptive' }, [['region', 'Site', box(0, 0, 110, 100)], ['building', 'House', box(40, 35, 60, 55), [], high(9)]])],
  ['example-building', () => example('Example – Building: roof, walls and context', { type: 'structure' }, [['building', 'L-shaped building', L, [], high(12)]])],
  ['example-corridor', () => example('Example – Corridor', { type: 'corridor' }, [['region', 'Road', ...cor(AXIS, 30)]])],
  ['example-mixed-regions', () => example('Example – Mixed regions', { type: 'nadir' }, [['region', 'Whole site', box(0, 0, 110, 90)], ['region', 'Detailed part', box(125, 0, 165, 40), [], { overrides: { type: 'double', heightM: 40, planBy: 'height' }, priority: 1 }], ['building', 'Building', box(45, 35, 63, 51), [], { ...high(10), overrides: { type: 'perimeter' } }]])],
  ['example-nadir-grid', () => example('Example – Nadir Grid', { type: 'nadir' }, [['region', 'Field', box(0, 0, 130, 90)]])],
  ['example-double-grid', () => example('Example – Double Grid', { type: 'double' }, [['region', 'Site', box(0, 0, 90, 80)]])],
  ['example-fixed-oblique', () => example('Example – Fixed Oblique Grid', { type: 'oblique', obliquePitch: -60 }, [['region', 'Site', box(0, 0, 110, 90)]])],
  ['example-sparse-oblique', () => example('Example – Nadir Grid with Sparse Cross Oblique Lines', { type: 'sparse' }, [['region', 'Site', box(0, 0, 110, 90)]])],
  ['example-constraints', () => example('Example – Concave region, hole, No Fly', { type: 'nadir', heightM: 40 }, [['region', 'L-shaped site', [[0, 0], [190, 0], [190, 70], [85, 70], [85, 170], [0, 170]], [box(25, 95, 55, 130)]], ['nofly', 'No Fly', box(120, 90, 160, 125)], ['nocapture', 'No Capture', box(130, 10, 180, 35)]])],
];
export async function writeExamples(dir: string) {
  for (const [file, make] of EXAMPLES) { const p = make(); writeFileSync(`${dir}${file}.airmapper.json`, serialize(p, [NOTE])); if (/nadir|sparse/.test(file)) writeFileSync(`${dir}EXAMPLE-DO-NOT-FLY-${file.slice(8)}.csv`, compileLitchi(p, p.mission!, projectFrame(p)).csv); }
  writeFileSync(dir + 'example-dtm.tif', DTM); writeFileSync(dir + 'example-orthophoto.tif', ORTHO);
  const ring = [[0, 0], [120, 10], [100, 95], [10, 80]].map(q => f.ll(q as XY)), c = [...ring, ring[0]!];
  writeFileSync(dir + 'example-area.geojson', JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Example area (open sea)' }, geometry: { type: 'Polygon', coordinates: [c.map(q => [+q.lon.toFixed(7), +q.lat.toFixed(7)])] } }] }, null, 1) + '\n');
  writeFileSync(dir + 'example-area.kml', `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Example area (open sea, do not fly)</name><Placemark><name>Example area</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${c.map(q => `${q.lon.toFixed(7)},${q.lat.toFixed(7)},0`).join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>\n`);
}
