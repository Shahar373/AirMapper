import type { Area, BatterySettings, CalibrationRecord, FlightProfile, FieldTest, HeightBasis, MapLayer, MissionType, TerrainLayer, HeightValue, LL, Mission, Project, Settings, Waypoint } from '../core/types.ts';
import { settingsKey } from '../core/planner.ts';
import { parsePattern } from '../core/pattern.ts';
import { APP_VERSION, defaultBattery, defaultSettings, newProject, unknownHeight } from '../core/defaults.ts';

export class ProjectError extends Error { code: string; params: Record<string, string | number>; constructor(code: string, params: Record<string, string | number> = {}) { super(code); this.code = code; this.params = params; } }
export const SCHEMA_VERSION = 2;

export function serialize(p: Project, assumptions: string[] = []): string {
  return JSON.stringify({ ...p, appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, assumptions }, null, 1) + '\n';
}
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const fail = (path: string): never => { throw new ProjectError('project-invalid', { path }); };
const num = (x: unknown, path: string, lo = -Infinity, hi = Infinity): number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : fail(path);
const nul = <T>(x: unknown, g: (x: unknown) => T): T | null => x === null || x === undefined ? null : g(x);
const str = (x: unknown, path: string, max = 2000): string => typeof x === 'string' ? x.slice(0, max) : fail(path);
const one = <T extends string>(x: unknown, set: readonly T[], path: string): T => set.includes(x as T) ? x as T : fail(path);
const list = (x: unknown, path: string, max: number): unknown[] => Array.isArray(x) && x.length <= max ? x : fail(path);
const obj = (x: unknown, path: string): Obj => isObj(x) ? x : fail(path);
const ll = (x: unknown, path: string): LL => { const o = obj(x, path); return { lat: num(o.lat, path + '.lat', -90, 90), lon: num(o.lon, path + '.lon', -180, 180) }; };
const ring = (x: unknown, path: string): LL[] => { const r = list(x, path, 20000); return r.length >= 3 ? r.map((q, i) => ll(q, `${path}[${i}]`)) : fail(path); };
const REFS = ['agl', 'takeoff', 'orthometric', 'ellipsoidal'] as const;
const height = (x: unknown, path: string): HeightValue => { if (x === undefined) return unknownHeight(); const o = obj(x, path); return { valueM: nul(o.valueM, v => num(v, path, -1000, 10000)), reference: one(o.reference, REFS, path + '.reference'), datum: nul(o.datum, v => str(v, path)), source: str(o.source ?? 'unknown', path), uncertaintyM: nul(o.uncertaintyM, v => num(v, path, 0, 1000)) }; };

export const TYPES: readonly MissionType[] = ['nadir', 'double', 'oblique', 'sparse', 'altline', 'multiangle', 'altpitch', 'triple', 'asym', 'selective', 'adaptive', 'corridor', 'orbit', 'levels', 'perimeter', 'facade', 'roof', 'structure', 'manual'];
const numbers = (x: unknown, p: string, n: number, lo: number, hi: number) => { const l = list(x, p, n); return l.length ? l.map(v => num(v, p, lo, hi)) : fail(p); };
const SET_RULES: { [K in keyof Settings]: (x: unknown, p: string) => Settings[K] } = {
  type: (x, p) => one(x, TYPES, p), camera: (x, p) => one(x, ['12MP', '48MP'], p), preset: (x, p) => one(x, ['fast', 'standard', 'detail', 'custom'], p), planBy: (x, p) => one(x, ['height', 'gsd'], p),
  heightM: (x, p) => num(x, p, 1, 500), gsdCm: (x, p) => num(x, p, 0.05, 50), maxHeightM: (x, p) => num(x, p, 5, 500), maxGsdCm: (x, p) => nul(x, v => num(v, p, 0.05, 50)), frontOverlap: (x, p) => num(x, p, 0, 0.95), sideOverlap: (x, p) => num(x, p, 0, 0.95),
  obliquePitch: (x, p) => num(x, p, -90, -30), doublePitch: (x, p) => num(x, p, -90, -30), sparsePitch: (x, p) => num(x, p, -90, -30), sparseLineSpacingM: (x, p) => num(x, p, 2, 1000), sparseFrontOverlap: (x, p) => num(x, p, 0, 0.95),
  execution: (x, p) => one(x, ['continuous', 'stop'], p), trigger: (x, p) => one(x, ['distance', 'time'], p), intervalS: (x, p) => num(x, p, 0.5, 60), speed: (x, p) => nul(x, v => num(v, p, 0.1, 15)), shutterInv: (x, p) => num(x, p, 10, 8000), maxBlurPx: (x, p) => num(x, p, 0.1, 5),
  bearing: (x, p) => nul(x, v => num(v, p, -360, 360)), entry: (x, p) => x === 'auto' ? 'auto' : Number.isInteger(num(x, p, 0, 3)) ? x as 0 | 1 | 2 | 3 : fail(p), oneWay: (x, p) => typeof x === 'boolean' ? x : fail(p), marginM: (x, p) => num(x, p, 0, 500), turnM: (x, p) => num(x, p, 0, 100), heading: (x, p) => one(x, ['course', 'fixed'], p), headingDeg: (x, p) => num(x, p, -360, 360),
  transitSpeed: (x, p) => num(x, p, 0.5, 15), settleS: (x, p) => num(x, p, 0, 30), cameraDelayS: (x, p) => num(x, p, 0, 30), noFlyMarginM: (x, p) => num(x, p, 0, 500), obstacleMarginM: (x, p) => num(x, p, 0, 200), horizontalUncertaintyM: (x, p) => num(x, p, 0, 50), maxRelativeM: (x, p) => nul(x, v => num(v, p, 1, 1000)), maxAmslM: (x, p) => nul(x, v => num(v, p, -500, 9000)), optimizeFor: (x, p) => one(x, ['energy', 'time', 'distance'], p),
  altitudeMode: (x, p) => one(x, ['region', 'takeoff', 'agl', 'gsd', 'surface', 'profile'], p), terrainToleranceM: (x, p) => num(x, p, 0.5, 20), profile: (x, p) => list(x, p, 200).map(v => { const o = obj(v, p); return { at: num(o.at, p, 0, 1), heightM: num(o.heightM, p, -500, 1000) }; }),
  secondPitch: (x, p) => num(x, p, -85, -20), ratio: (x, p) => Number.isInteger(num(x, p, 1, 8)) ? x as number : fail(p), triplePitches: (x, p) => numbers(x, p, 6, -90, -20), stopPitches: (x, p) => numbers(x, p, 6, -90, 0), stopYaws: (x, p) => numbers(x, p, 8, 0, 359), customPattern: (x, p) => parsePattern(str(x, p, 400)) ? x as string : fail(p), patternMode: (x, p) => one(x, ['legstart', 'hold'], p),
  gimbalRate: (x, p) => num(x, p, 5, 100), gimbalSettleS: (x, p) => num(x, p, 0, 5), triggerLatencyS: (x, p) => num(x, p, 0, 5), selectiveBufferM: (x, p) => num(x, p, 1, 200), facadeTarget: (x, p) => num(x, p, 0.1, 1),
  targetId: (x, p) => nul(x, v => str(v, p, 60)), standoffM: (x, p) => nul(x, v => num(v, p, 3, 200)), facadeGsdCm: (x, p) => num(x, p, 0.05, 10), facadeFront: (x, p) => num(x, p, 0, 0.95), facadeSide: (x, p) => num(x, p, 0, 0.95), levels: (x, p) => nul(x, v => num(v, p, 1, 20)), lowestM: (x, p) => num(x, p, 1, 200), facadePitch: (x, p) => num(x, p, -60, 0), facades: (x, p) => nul(x, v => list(v, p, 500).map(i => num(i, p, 0, 500))), roofHeightM: (x, p) => nul(x, v => num(v, p, 3, 300)), corridorMinLines: (x, p) => num(x, p, 1, 20),
};
const flightProfile = (x: unknown, p: string): FlightProfile => { const o = obj(x, p); return { kind: one(o.kind, ['continuous', 'stop', 'dense', 'structure', 'climb'] as const, p), hoverShare: num(o.hoverShare, p, 0, 1), climbShare: num(o.climbShare, p, 0, 1), meanSpeed: num(o.meanSpeed, p, 0, 50), waypoints: num(o.waypoints, p, 0, 1e6) }; };
const record = (x: unknown, p: string): CalibrationRecord => { const o = obj(x, p), pc = (v: unknown, k: string) => num(v, `${p}.${k}`, 0, 100), sec = (v: unknown, k: string) => nul(v, y => num(y, `${p}.${k}`, 0, 1e5)); return { id: str(o.id, p, 60), date: str(o.date, p, 40), use: o.use !== false, startPct: pc(o.startPct, 'startPct'), endPct: pc(o.endPct, 'endPct'), modelWh: num(o.modelWh, p + '.modelWh', 0, 1000), capacityWh: num(o.capacityWh, p + '.capacityWh', 1, 200), plannedS: sec(o.plannedS, 'plannedS'), actualS: sec(o.actualS, 'actualS'), route: str(o.route ?? '', p, 200), distanceM: nul(o.distanceM, v => num(v, p, 0, 1e6)), windSpeed: nul(o.windSpeed, v => num(v, p, 0, 40)), temperatureC: nul(o.temperatureC, v => num(v, p, -50, 70)), condition: str(o.condition ?? '', p, 300), note: str(o.note ?? '', p), ...(o.profile ? { profile: flightProfile(o.profile, p + '.profile') } : {}) }; };
const BAT_RULES: { [K in keyof BatterySettings]: (x: unknown, p: string) => BatterySettings[K] } = {
  records: (x, p) => list(x, p, 500).map((r, i) => record(r, `${p}[${i}]`)), capacityWh: (x, p) => num(x, p, 1, 200), healthPct: (x, p) => num(x, p, 10, 110), startPct: (x, p) => num(x, p, 1, 100), reservePct: (x, p) => num(x, p, 0, 90), factor: (x, p) => num(x, p, 0.2, 5), conservativeFactor: (x, p) => num(x, p, 1, 5),
  calibrated: (x, p) => nul(x, v => { const o = obj(v, p); return { date: str(o.date, p), note: str(o.note ?? '', p) }; }), windSpeed: (x, p) => num(x, p, 0, 40), windFromDeg: (x, p) => num(x, p, -360, 360), takeoffLandingS: (x, p) => num(x, p, 0, 600),
};
/** Checks one settings value typed by the user. Returns undefined when it is out of range. */
export function checkSetting<K extends keyof Settings>(k: K, v: unknown): Settings[K] | undefined { try { return SET_RULES[k](v, k); } catch { return undefined; } }
export function checkBattery<K extends keyof BatterySettings>(k: K, v: unknown): BatterySettings[K] | undefined { try { return BAT_RULES[k](v, k); } catch { return undefined; } }
function group<T extends object>(x: unknown, rules: { [K in keyof T]: (x: unknown, p: string) => T[K] }, dflt: T, path: string): T {
  const o = obj(x ?? {}, path), out = { ...dflt };
  for (const k of Object.keys(rules) as (keyof T & string)[]) if (o[k] !== undefined) out[k] = rules[k](o[k], `${path}.${k}`);
  return out;
}
function area(x: unknown, i: number): Area {
  const p = `areas[${i}]`, o = obj(x, p), kind = one(o.kind, ['region', 'nocapture', 'nofly', 'obstacle', 'building'], p + '.kind'), a: Area = { id: str(o.id, p, 60), kind, name: str(o.name, p, 200), ring: ring(o.ring, p + '.ring'), holes: list(o.holes ?? [], p + '.holes', 500).map((h, k) => ring(h, `${p}.holes[${k}]`)), ground: height(o.ground, p + '.ground') };
  if (o.shape !== undefined) { const s = obj(o.shape, p + '.shape'); a.shape = { type: 'circle', center: ll(s.center, p + '.shape.center'), radiusM: num(s.radiusM, p + '.shape.radiusM', 0.1, 20000) }; }
  if (kind === 'obstacle' || kind === 'building') a.obstacleHeight = o.obstacleHeight === undefined ? unknownHeight('agl') : height(o.obstacleHeight, p + '.obstacleHeight');
  if (o.heightBasis !== undefined) a.heightBasis = one<HeightBasis>(o.heightBasis, ['measured', 'imported', 'manual', 'estimated'], p + '.heightBasis');
  if (o.corridor !== undefined) { const c = obj(o.corridor, p + '.corridor'), line = list(c.line, p + '.corridor.line', 2000).map((q, k) => ll(q, `${p}.corridor.line[${k}]`)), widths = nul(c.widths, v => numbers(v, p + '.corridor.widths', 2000, 0.5, 2000)); if (line.length < 2 || widths && widths.length !== line.length) fail(p + '.corridor'); a.corridor = { line, widthM: num(c.widthM, p + '.corridor.widthM', 0.5, 2000), widths }; }
  if (o.priority !== undefined) a.priority = num(o.priority, p + '.priority', 1, 9);
  if (o.overrides !== undefined) { const v = obj(o.overrides, p + '.overrides'), out: Record<string, unknown> = {}; for (const k of Object.keys(SET_RULES) as (keyof Settings)[]) if (v[k] !== undefined) out[k] = SET_RULES[k](v[k], `${p}.overrides.${k}`); a.overrides = out as Partial<Settings>; }
  return a;
}
function waypoint(x: unknown, i: number): Waypoint {
  const p = `mission.waypoints[${i}]`, o = obj(x, p), h = obj(o.heading, p + '.heading'), g = obj(o.pitch, p + '.pitch'), t = obj(o.trigger, p + '.trigger'), tk = one(t.kind, ['none', 'distance', 'time'], p + '.trigger.kind'), hm = one(h.mode, ['course', 'fixed', 'poi'], p + '.heading.mode'), pm = one(g.mode, ['fixed', 'poi', 'free'], p + '.pitch.mode');
  return { id: str(o.id, p, 60), at: ll(o.at, p + '.at'), heightM: num(o.heightM, p + '.heightM', -500, 1000), heightRef: one(o.heightRef, ['takeoff', 'agl'], p + '.heightRef'), speed: num(o.speed, p + '.speed', 0, 50),
    heading: hm === 'fixed' ? { mode: hm, deg: num(h.deg, p + '.heading', -360, 720) } : { mode: hm }, pitch: pm === 'fixed' ? { mode: pm, deg: num(g.deg, p + '.pitch', -180, 90) } : { mode: pm }, poiId: nul(o.poiId, v => str(v, p, 60)), cornerM: num(o.cornerM, p + '.cornerM', 0, 2000),
    trigger: tk === 'distance' ? { kind: tk, valueM: num(t.valueM, p + '.trigger', 0, 10000) } : tk === 'time' ? { kind: tk, valueS: num(t.valueS, p + '.trigger', 0, 10000) } : { kind: 'none' },
    actions: list(o.actions ?? [], p + '.actions', 100).map((a, k) => { const q = obj(a, `${p}.actions[${k}]`); return { type: one(q.type, ['stay', 'photo', 'recordStart', 'recordStop', 'rotate', 'tilt'], `${p}.actions[${k}].type`), value: num(q.value ?? 0, `${p}.actions[${k}].value`, -1000, 1000) }; }),
    role: one(o.role ?? 'manual', ['runin', 'capture', 'runout', 'transit', 'stop', 'manual', 'return'], p + '.role'), passId: nul(o.passId, v => str(v, p, 60)), ...(isObj(o.extra) ? { extra: Object.fromEntries(Object.entries(o.extra).map(([k, v]) => [k.slice(0, 100), String(v).slice(0, 500)])) } : {}) };
}
function mission(x: unknown): Mission {
  const o = obj(x, 'mission'), opt = <T>(v: unknown, k: string, g: (v: unknown) => T) => v === undefined ? {} : { [k]: g(v) };
  return { type: one(o.type, TYPES, 'mission.type'), origin: one(o.origin, ['auto', 'edited', 'manual'], 'mission.origin'), path: one(o.path, ['curved', 'straight'], 'mission.path'), waypoints: list(o.waypoints, 'mission.waypoints', 100000).map(waypoint),
    captures: list(o.captures ?? [], 'mission.captures', 200000).map((c, i) => { const p = `mission.captures[${i}]`, q = obj(c, p); return { id: str(q.id, p, 60), at: ll(q.at, p), heightM: num(q.heightM, p), headingDeg: num(q.headingDeg, p), pitchDeg: num(q.pitchDeg, p, -180, 90), purpose: one(q.purpose, ['nadir', 'oblique', 'manual'], p), passId: nul(q.passId, v => str(v, p, 60)) }; }),
    passes: list(o.passes ?? [], 'mission.passes', 10000).map((c, i) => { const p = `mission.passes[${i}]`, q = obj(c, p); return { id: str(q.id, p, 60), regionId: str(q.regionId, p, 60), purpose: one(q.purpose, ['nadir', 'oblique', 'manual'], p), bearingDeg: num(q.bearingDeg, p), pitchDeg: num(q.pitchDeg, p), photoSpacingM: num(q.photoSpacingM, p, 0.01), lineSpacingM: num(q.lineSpacingM, p, 0), speed: num(q.speed, p, 0), lines: num(q.lines, p, 0), photos: num(q.photos, p, 0),
      ...opt(q.type, 'type', v => one(v, TYPES, p)), ...opt(q.cycles, 'cycles', v => list(v, p, 50).map(l => numbers(l, p, 50, -90, 30))), ...opt(q.spacings, 'spacings', v => numbers(v, p, 50, 0.01, 1e4)), ...opt(q.speeds, 'speeds', v => numbers(v, p, 50, 0, 50)), ...opt(q.heightM, 'heightM', v => num(v, p)), ...opt(q.minHeightM, 'minHeightM', v => num(v, p)), ...opt(q.headingDeg, 'headingDeg', v => nul(v, y => num(y, p))), ...opt(q.targetId, 'targetId', v => nul(v, y => str(y, p, 60))), ...opt(q.distanceM, 'distanceM', v => num(v, p, 0)), ...opt(q.mode, 'mode', v => one(v, ['line', 'legstart', 'hold', 'stop', 'chain'], p)), ...opt(q.share, 'share', v => num(v, p, 0, 1)) }; }),
    lostCaptureM: num(o.lostCaptureM ?? 0, 'mission.lostCaptureM', 0), settingsKey: str(o.settingsKey ?? '', 'mission.settingsKey', 5e6), gridBearingDeg: nul(o.gridBearingDeg, v => num(v, 'mission.gridBearingDeg')), ...opt(o.savedWaypoints, 'savedWaypoints', v => num(v, 'mission.savedWaypoints', 0)) };
}
function terrain(x: unknown, i: number): TerrainLayer {
  const p = `terrain[${i}]`, o = obj(x, p), width = num(o.width, p + '.width', 2, 4096), height = num(o.height, p + '.height', 2, 4096), data = str(o.data, p + '.data', 5e7);
  if (!Number.isInteger(width) || !Number.isInteger(height) || !/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length !== Math.ceil(width * height * 2 / 3) * 4) fail(p + '.data');
  return { id: str(o.id, p, 60), name: str(o.name, p, 200), role: one(o.role, ['ground', 'surface'], p + '.role'), kind: one(o.kind, ['DTM', 'DSM', 'DEM'], p + '.kind'), reference: one(o.reference, ['orthometric', 'ellipsoidal', 'unknown'], p + '.reference'), datum: nul(o.datum, v => str(v, p, 100)), uncertaintyM: nul(o.uncertaintyM, v => num(v, p, 0, 1000)), source: str(o.source ?? '', p), date: str(o.date ?? '', p, 40), crs: str(o.crs ?? '', p, 100), nativeResM: num(o.nativeResM, p, 0, 1e6), resampleErrorM: num(o.resampleErrorM ?? 0, p, 0), lat0: num(o.lat0, p, -90, 90), lon0: num(o.lon0, p, -180, 180), dLat: num(o.dLat, p, 1e-9, 10), dLon: num(o.dLon, p, 1e-9, 10), width, height, scaleM: num(o.scaleM, p, 1e-6, 100), offsetM: num(o.offsetM, p, -20000, 20000), data };
}
function mapLayer(x: unknown, i: number): MapLayer {
  const p = `layers[${i}]`, o = obj(x, p), kind = one(o.kind, ['xyz', 'wms', 'wmts', 'image'], p + '.kind'), url = str(o.url, p + '.url', 3e7); if (!(kind === 'image' ? /^data:image\/(png|jpeg|webp);base64,/ : /^https?:\/\//i).test(url)) fail(p + '.url');
  return { id: str(o.id, p, 60), name: str(o.name, p, 200), kind, url, attribution: str(o.attribution ?? '', p), opacity: num(o.opacity ?? 1, p, 0, 1), visible: o.visible !== false, maxZoom: num(o.maxZoom ?? 22, p, 0, 26), resolutionM: nul(o.resolutionM, v => num(v, p, 0)), date: str(o.date ?? '', p, 100), source: str(o.source ?? '', p), ...(kind === 'image' ? { corners: (c => c.length === 4 ? c.map((q, k) => ll(q, `${p}.corners[${k}]`)) : fail(p + '.corners'))(list(o.corners, p + '.corners', 4)), crs: str(o.crs ?? '', p, 100) } : {}) };
}
const fieldTest = (x: unknown, i: number): FieldTest => { const p = `fieldTests[${i}]`, o = obj(x, p); return { id: str(o.id, p, 60), test: str(o.test, p, 10), date: str(o.date ?? '', p, 40), result: one(o.result, ['pass', 'fail', 'partial'], p + '.result'), appVersion: str(o.appVersion ?? '', p, 100), firmware: str(o.firmware ?? '', p, 100), note: str(o.note ?? '', p) }; };
/** Key that v0.5 stored with a generated mission. */
const oldKey = (r: Obj) => { try { const b = r.battery as Obj; return JSON.stringify([r.settings, r.takeoff, (r.areas as Obj[]).map(({ name: _n, ...a }) => a), b.windSpeed, b.windFromDeg]); } catch { return null; } };
/** Reads and checks a project file. Version 1 files (AirMapper 0.5) are upgraded: nothing is dropped, and new fields get neutral defaults. Throws ProjectError with a code and the failing path. */
export function parseProject(text: string): Project {
  let raw: unknown; try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new ProjectError('project-json'); }
  if (!isObj(raw) || raw.format !== 'airmapper-project') throw new ProjectError('project-format');
  if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1) throw new ProjectError('project-version-missing');
  if (raw.schemaVersion > SCHEMA_VERSION) throw new ProjectError('project-newer', { version: raw.schemaVersion, supported: SCHEMA_VERSION });
  const d = newProject();
  const out: Project = { ...d, name: str(raw.name ?? d.name, 'name', 200), notes: str(raw.notes ?? '', 'notes', 20000), createdAt: str(raw.createdAt ?? d.createdAt, 'createdAt', 40), modifiedAt: str(raw.modifiedAt ?? d.modifiedAt, 'modifiedAt', 40), aircraft: one(raw.aircraft ?? 'mavic-air-2', ['mavic-air-2'], 'aircraft'),
    takeoff: nul(raw.takeoff, t => { const o = obj(t, 'takeoff'); return { at: ll(o.at, 'takeoff.at'), ground: height(o.ground, 'takeoff.ground') }; }), terrain: list(raw.terrain ?? [], 'terrain', 20).map(terrain), layers: list(raw.layers ?? [], 'layers', 50).map(mapLayer), fieldTests: list(raw.fieldTests ?? [], 'fieldTests', 500).map(fieldTest), returnHome: (o => ({ rthAltitudeM: nul(o.rthAltitudeM, v => num(v, 'returnHome.rthAltitudeM', 1, 500)), rthSpeed: num(o.rthSpeed ?? d.returnHome.rthSpeed, 'returnHome.rthSpeed', 0.5, 19) }))(obj(raw.returnHome ?? {}, 'returnHome')), areas: list(raw.areas ?? [], 'areas', 2000).map(area),
    pois: list(raw.pois ?? [], 'pois', 2000).map((x, i) => { const p = `pois[${i}]`, o = obj(x, p); return { id: str(o.id, p, 60), name: str(o.name, p, 200), at: ll(o.at, p), heightM: num(o.heightM, p, -1000, 10000), heightRef: one(o.heightRef, ['takeoff', 'agl'], p) }; }),
    settings: group(raw.settings, SET_RULES, defaultSettings(), 'settings'), battery: group(raw.battery, BAT_RULES, defaultBattery(), 'battery'), mission: nul(raw.mission, mission) };
  // An unchanged v0.5 mission still belongs to its settings after the upgrade.
  if (raw.schemaVersion === 1 && out.mission && isObj(raw.mission) && raw.mission.settingsKey === oldKey(raw)) out.mission.settingsKey = settingsKey(out);
  return out;
}
