// Domain model. SI units, degrees for angles. Pitch: 0 = horizon, -90 = nadir. Heading: clockwise from north.
// Nothing in this file is specific to Litchi; see src/litchi for the execution layer.

export type LL = { lat: number; lon: number };
export type XY = [number, number];

/** What a height number means. Values with different references are never combined directly. */
export type HeightReference =
  | 'agl'            // above the ground directly below
  | 'takeoff'        // relative to the take-off point; what the aircraft flies
  | 'orthometric'    // above a geoid ("above sea level")
  | 'ellipsoidal';   // above the WGS 84 ellipsoid (raw GNSS)

/** A height with its meaning. `valueM: null` means unknown. Unknown is never replaced by 0. */
export type HeightValue = {
  valueM: number | null; reference: HeightReference; datum: string | null;
  source: string; uncertaintyM: number | null;
};

/**
 * Elevation grid on a regular latitude/longitude lattice, resampled at import. Row 0 is the southernmost row.
 * `data` is base64 of little-endian Int16; height = value * scaleM + offsetM; -32768 means no data.
 */
export type TerrainLayer = {
  id: string; name: string;
  /** ground: bare earth (DTM). surface: includes trees and buildings (DSM). A DEM of unknown kind is stored as surface. */
  role: 'ground' | 'surface'; kind: 'DTM' | 'DSM' | 'DEM';
  reference: 'orthometric' | 'ellipsoidal' | 'unknown'; datum: string | null; uncertaintyM: number | null;
  source: string; date: string; crs: string; nativeResM: number;
  /** Largest height that resampling moved, metres. */
  resampleErrorM: number;
  lat0: number; lon0: number; dLat: number; dLon: number; width: number; height: number; scaleM: number; offsetM: number; data: string;
};
export type AreaKind = 'region' | 'nocapture' | 'nofly' | 'obstacle' | 'building';
/** Centreline that a corridor region was made from. `widths` gives one full width per vertex when the width varies. */
export type CorridorShape = { line: LL[]; widthM: number; widths: number[] | null };
/** How a building height is known. Shown everywhere the height is used. */
export type HeightBasis = 'measured' | 'imported' | 'manual' | 'estimated';
export type CircleShape = { type: 'circle'; center: LL; radiusM: number };
export type Area = {
  id: string; kind: AreaKind; name: string; ring: LL[]; holes: LL[][]; shape?: CircleShape; corridor?: CorridorShape;
  /** Region: ground height, for conversion from planning height to take-off relative height. */
  ground: HeightValue;
  /** Obstacle or building: height of its top above its local ground. */
  obstacleHeight?: HeightValue; heightBasis?: HeightBasis;
  /** Region or building: settings that differ from the project, and its place in the order (lower first). */
  overrides?: Partial<Settings>; priority?: number;
};
export type Poi = { id: string; name: string; at: LL; heightM: number; heightRef: 'takeoff' | 'agl' };

export type AircraftProfile = {
  id: string; name: string; maxSpeed: number; maxClimb: number; maxDescent: number;
  batteryWh: number; massKg: number; wind: number; sources: string;
};
export type CameraMode = '12MP' | '48MP';
export type CameraProfile = {
  id: CameraMode; widthPx: number; heightPx: number; sensorWmm: number; sensorHmm: number; focalMm: number;
  minIntervalS: number; intervalSupported: boolean; readoutS: number;
};

export type ActionType = 'stay' | 'photo' | 'recordStart' | 'recordStop' | 'rotate' | 'tilt';
/** Execution action at a waypoint. value: seconds for stay, degrees for rotate and tilt, otherwise 0. */
export type ExecutionAction = { type: ActionType; value: number };

export type CaptureTrigger = { kind: 'none' } | { kind: 'distance'; valueM: number } | { kind: 'time'; valueS: number };
export type PitchControl = { mode: 'fixed'; deg: number } | { mode: 'poi' } | { mode: 'free' };
export type HeadingControl = { mode: 'course' } | { mode: 'fixed'; deg: number } | { mode: 'poi' };
/** `return`: a planned waypoint of the way home, added to go around a barrier. */
export type WaypointRole = 'runin' | 'capture' | 'runout' | 'transit' | 'stop' | 'manual' | 'return';

/** Navigation waypoint. `trigger` and `speed` apply to the leg that leaves this waypoint. */
export type Waypoint = {
  id: string; at: LL; heightM: number; heightRef: 'takeoff' | 'agl';
  speed: number; heading: HeadingControl; pitch: PitchControl; poiId: string | null;
  cornerM: number; trigger: CaptureTrigger; actions: ExecutionAction[]; role: WaypointRole; passId: string | null;
  /** Columns from an imported file that AirMapper does not understand. */
  extra?: Record<string, string>;
};

export type CapturePurpose = 'nadir' | 'oblique' | 'manual';
/** Position and orientation of one planned photo. heightM is relative to take-off. */
export type CapturePose = { at: LL; heightM: number; headingDeg: number; pitchDeg: number };
export type CaptureEvent = CapturePose & { id: string; purpose: CapturePurpose; passId: string | null };

export type FlightSegmentKind = 'capture' | 'transit' | 'turn' | 'outbound' | 'return';
export type FlightSegment = { from: number; to: number; kind: FlightSegmentKind; lengthM: number };

/** N nadir photos for every oblique photo along one line. nadirPerOblique = 0 means a single constant pitch. */
export type GimbalSchedule = { nadirPerOblique: number; nadirPitch: number; obliquePitch: number; adaptive?: boolean };

export type GridType = 'nadir' | 'double' | 'oblique' | 'sparse' | 'altline' | 'multiangle' | 'altpitch' | 'triple' | 'asym' | 'selective' | 'adaptive' | 'corridor';
export type StructureType = 'orbit' | 'levels' | 'perimeter' | 'facade' | 'roof' | 'structure';
export type MissionType = GridType | StructureType | 'manual';
export type AltitudeMode = 'region' | 'takeoff' | 'agl' | 'gsd' | 'surface' | 'profile';
/** legstart: one waypoint per photo, the photo starts the leg while the gimbal already moves. hold: a second waypoint keeps the pitch during the photo. */
export type PatternMode = 'legstart' | 'hold';
export type PassInfo = {
  id: string; regionId: string; purpose: CapturePurpose; bearingDeg: number; pitchDeg: number;
  photoSpacingM: number; lineSpacingM: number; speed: number; lines: number; photos: number;
  /** Phase 3 details. Missing in missions saved by v0.5. */
  type?: MissionType; cycles?: number[][]; /** Photo spacing of each cycle, when lines differ. */ spacings?: number[]; /** Speed on each cycle, when lines differ. */ speeds?: number[]; heightM?: number; minHeightM?: number; headingDeg?: number | null; targetId?: string | null; distanceM?: number; mode?: 'line' | PatternMode | 'stop' | 'chain'; share?: number;
};
export type Mission = {
  type: MissionType;
  /** auto: generated and unchanged. edited: generated, then changed by hand. manual: built or imported by hand. */
  origin: 'auto' | 'edited' | 'manual';
  path: 'curved' | 'straight';
  waypoints: Waypoint[]; captures: CaptureEvent[]; passes: PassInfo[];
  /** Capture-line length that no-fly geometry removed. */
  lostCaptureM: number;
  /** Settings the mission was generated from, to detect stale missions. */
  settingsKey: string;
  gridBearingDeg: number | null;
  /** Waypoints that the generator left out because they changed no photo, height or clearance. */
  savedWaypoints?: number;
};

export type Settings = {
  type: MissionType;
  camera: CameraMode; preset: 'fast' | 'standard' | 'detail' | 'custom';
  planBy: 'height' | 'gsd'; heightM: number; gsdCm: number; maxHeightM: number; maxGsdCm: number | null;
  frontOverlap: number; sideOverlap: number;
  obliquePitch: number; doublePitch: number;
  sparsePitch: number; sparseLineSpacingM: number; sparseFrontOverlap: number;
  execution: 'continuous' | 'stop'; trigger: 'distance' | 'time';
  intervalS: number; speed: number | null; shutterInv: number; maxBlurPx: number;
  bearing: number | null; entry: 'auto' | 0 | 1 | 2 | 3; oneWay: boolean; marginM: number; turnM: number;
  heading: 'course' | 'fixed'; headingDeg: number;
  transitSpeed: number; settleS: number; cameraDelayS: number; noFlyMarginM: number; obstacleMarginM: number;
  /** Added to every horizontal margin: the aircraft may be this far from the planned path. */
  horizontalUncertaintyM: number;
  /** Optional limits with their own reference. `maxHeightM` is the limit above local ground. */
  maxRelativeM: number | null; maxAmslM: number | null;
  optimizeFor: 'energy' | 'time' | 'distance';
  /** Meaning of the flight height, and how closely it follows the terrain (half of the allowed band). */
  altitudeMode: AltitudeMode; terrainToleranceM: number; profile: { at: number; heightM: number }[];
  /** Gimbal patterns. `customPattern` lists photo pitches along a line; "|" separates consecutive lines. */
  secondPitch: number; ratio: number; triplePitches: number[]; stopPitches: number[]; stopYaws: number[]; customPattern: string; patternMode: PatternMode;
  gimbalRate: number; gimbalSettleS: number; triggerLatencyS: number;
  selectiveBufferM: number; facadeTarget: number;
  /** Structures. null means: derived from the other values. */
  targetId: string | null; standoffM: number | null; facadeGsdCm: number; facadeFront: number; facadeSide: number; levels: number | null; lowestM: number; facadePitch: number; facades: number[] | null; roofHeightM: number | null;
  corridorMinLines: number;
};
/** Picture or tile service shown under the plan. It never changes a calculation. */
export type MapLayer = {
  id: string; name: string; kind: 'xyz' | 'wms' | 'wmts' | 'image'; url: string; attribution: string; opacity: number; visible: boolean; maxZoom: number;
  resolutionM: number | null; date: string; source: string;
  /** image: corners in the order top left, top right, bottom right, bottom left; `url` is then a data URL. */
  corners?: LL[]; crs?: string;
};
/** Result of a field test, reported by the owner. AirMapper only stores it. */
export type FieldTest = { id: string; test: string; date: string; result: 'pass' | 'fail' | 'partial'; appVersion: string; firmware: string; note: string };
/** One real flight entered by the owner. Percentages are readings, not estimates. */
export type CalibrationRecord = {
  id: string; date: string; use: boolean; startPct: number; endPct: number; modelWh: number; capacityWh: number;
  plannedS: number | null; actualS: number | null; route: string; distanceM: number | null;
  windSpeed: number | null; temperatureC: number | null; condition: string; note: string;
  /** What was flown. Missing in records from before 1.0; such a flight counts as unknown. */
  profile?: FlightProfile;
};
/** Kinds of flight that use the battery differently. */
export type FlightKind = 'continuous' | 'stop' | 'dense' | 'structure' | 'climb';
export type FlightProfile = { kind: FlightKind; hoverShare: number; climbShare: number; meanSpeed: number; waypoints: number };
export type BatterySettings = {
  /** Flown missions. When at least one is in use, the factor comes from them and `factor` is ignored. */
  records: CalibrationRecord[];
  capacityWh: number; healthPct: number; startPct: number; reservePct: number;
  factor: number; conservativeFactor: number; calibrated: { date: string; note: string } | null;
  windSpeed: number; windFromDeg: number; takeoffLandingS: number;
};
/** What the user has set, or intends to set, in the flight app. AirMapper cannot read or control it. */
export type ReturnAssumptions = { rthAltitudeM: number | null; rthSpeed: number };
export type Project = {
  format: 'airmapper-project'; schemaVersion: 2; appVersion: string;
  name: string; notes: string; createdAt: string; modifiedAt: string;
  aircraft: 'mavic-air-2';
  takeoff: { at: LL; ground: HeightValue } | null;
  terrain: TerrainLayer[]; layers: MapLayer[]; fieldTests: FieldTest[]; areas: Area[]; pois: Poi[]; settings: Settings; battery: BatterySettings; returnHome: ReturnAssumptions; mission: Mission | null;
};

export type Severity = 'error' | 'warning' | 'info';
/** Message code plus values. Text lives in the UI dictionary. */
export type Issue = { code: string; severity: Severity; params?: Record<string, string | number>; waypoints?: number[] };
