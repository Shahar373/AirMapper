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

export type AreaKind = 'region' | 'nocapture' | 'nofly' | 'obstacle';
export type CircleShape = { type: 'circle'; center: LL; radiusM: number };
export type Area = {
  id: string; kind: AreaKind; name: string; ring: LL[]; holes: LL[][]; shape?: CircleShape;
  /** Region: ground height, for conversion from planning height to take-off relative height. */
  ground: HeightValue;
  /** Obstacle: height of its top above its local ground. */
  obstacleHeight?: HeightValue;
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
export type WaypointRole = 'runin' | 'capture' | 'runout' | 'transit' | 'stop' | 'manual';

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

export type MissionType = 'nadir' | 'double' | 'oblique' | 'sparse' | 'manual';
export type PassInfo = {
  id: string; regionId: string; purpose: CapturePurpose; bearingDeg: number; pitchDeg: number;
  photoSpacingM: number; lineSpacingM: number; speed: number; lines: number; photos: number;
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
  optimizeFor: 'energy' | 'time' | 'distance';
};
export type BatterySettings = {
  capacityWh: number; healthPct: number; startPct: number; reservePct: number;
  factor: number; conservativeFactor: number; calibrated: { date: string; note: string } | null;
  windSpeed: number; windFromDeg: number; takeoffLandingS: number;
};
export type Project = {
  format: 'airmapper-project'; schemaVersion: 1; appVersion: string;
  name: string; notes: string; createdAt: string; modifiedAt: string;
  aircraft: 'mavic-air-2';
  takeoff: { at: LL; ground: HeightValue } | null;
  areas: Area[]; pois: Poi[]; settings: Settings; battery: BatterySettings; mission: Mission | null;
};

export type Severity = 'error' | 'warning' | 'info';
/** Message code plus values. Text lives in the UI dictionary. */
export type Issue = { code: string; severity: Severity; params?: Record<string, string | number>; waypoints?: number[] };
