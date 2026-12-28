import type { AircraftProfile, Area, AreaKind, BatterySettings, CameraMode, CameraProfile, HeightValue, LL, Project, Settings } from './types.ts';

export const APP_VERSION = '1.0.0-RC1';

export const MAVIC_AIR_2: AircraftProfile = {
  id: 'mavic-air-2', name: 'DJI Mavic Air 2', maxSpeed: 12, maxClimb: 4, maxDescent: 3, batteryWh: 40.42, massKg: 0.57, wind: 10,
  sources: 'DJI Mavic Air 2 User Manual v1.6',
};
/** Sensor size is derived from the Sony IMX586 (0.8 um pixels). DJI publishes 1/2 inch, 24 mm equivalent, 84 deg. */
const LENS = { sensorWmm: 6.4, sensorHmm: 4.8, focalMm: 24 * 8 / Math.hypot(36, 24), readoutS: 0.027 };
export const CAMERAS: Record<CameraMode, CameraProfile> = {
  '12MP': { id: '12MP', widthPx: 4000, heightPx: 3000, minIntervalS: 2, intervalSupported: true, ...LENS },
  '48MP': { id: '48MP', widthPx: 8000, heightPx: 6000, minIntervalS: 5, intervalSupported: false, ...LENS },
};

export const PRESETS = {
  fast: { frontOverlap: 0.75, sideOverlap: 0.60, heightM: 50 },
  standard: { frontOverlap: 0.80, sideOverlap: 0.70, heightM: 50 },
  detail: { frontOverlap: 0.85, sideOverlap: 0.75, heightM: 35 },
} as const;

export const defaultSettings = (): Settings => ({
  type: 'nadir', camera: '12MP', preset: 'standard', planBy: 'height', heightM: 50, gsdCm: 1.8, maxHeightM: 50, maxGsdCm: null,
  frontOverlap: 0.80, sideOverlap: 0.70, obliquePitch: -60, doublePitch: -75,
  sparsePitch: -60, sparseLineSpacingM: 45, sparseFrontOverlap: 0.70,
  execution: 'continuous', trigger: 'distance', intervalS: 3, speed: null, shutterInv: 1000, maxBlurPx: 0.5,
  bearing: null, entry: 'auto', oneWay: false, marginM: 0, turnM: 5, heading: 'course', headingDeg: 0,
  transitSpeed: 8, settleS: 2, cameraDelayS: 1, noFlyMarginM: 5, obstacleMarginM: 10, horizontalUncertaintyM: 1.5, maxRelativeM: null, maxAmslM: null, optimizeFor: 'energy',
  altitudeMode: 'region', terrainToleranceM: 2, profile: [],
  secondPitch: -60, ratio: 2, triplePitches: [-90, -65, -45], stopPitches: [-90, -60], stopYaws: [0], customPattern: '-90 -90 -60 / -90', patternMode: 'legstart',
  gimbalRate: 60, gimbalSettleS: 0.3, triggerLatencyS: 0.3, selectiveBufferM: 15, facadeTarget: 0.9,
  targetId: null, standoffM: null, facadeGsdCm: 0.8, facadeFront: 0.75, facadeSide: 0.6, levels: null, lowestM: 8, facadePitch: -15, facades: null, roofHeightM: null, corridorMinLines: 2,
});
export const defaultBattery = (): BatterySettings => ({
  capacityWh: MAVIC_AIR_2.batteryWh, healthPct: 100, startPct: 100, reservePct: 30, factor: 1, conservativeFactor: 1.45,
  records: [], calibrated: null, windSpeed: 0, windFromDeg: 0, takeoffLandingS: 20,
});
export const unknownHeight = (reference: HeightValue['reference'] = 'takeoff'): HeightValue =>
  ({ valueM: null, reference, datum: null, source: 'unknown', uncertaintyM: null });

let counter = 0;
export const newId = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;
export const newArea = (kind: AreaKind, name: string, ring: LL[], holes: LL[][] = []): Area => ({
  id: newId('a'), kind, name, ring, holes, ground: unknownHeight(), ...(kind === 'obstacle' || kind === 'building' ? { obstacleHeight: unknownHeight('agl') } : {}), ...(kind === 'building' ? { heightBasis: 'manual' as const } : {}),
});
export function newProject(name = 'Untitled'): Project {
  const now = new Date().toISOString();
  return {
    format: 'airmapper-project', schemaVersion: 2, appVersion: APP_VERSION, name, notes: '', createdAt: now, modifiedAt: now,
    aircraft: 'mavic-air-2', takeoff: null, terrain: [], layers: [], fieldTests: [], areas: [], pois: [], settings: defaultSettings(), battery: defaultBattery(), returnHome: { rthAltitudeM: null, rthSpeed: 8 }, mission: null,
  };
}
