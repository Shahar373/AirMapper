# Mission model

**Status: Phase 1 design.** The implemented types are in `app/src/core/types.ts`, and they are authoritative where the two differ. The separation of layers below holds: only `app/src/litchi/` translates to Litchi primitives. Heights carry a reference, source and uncertainty, and an unknown height is `null`, never 0.

The model separates what the user wants, what the camera should do, how the aircraft moves, and what Litchi can execute. Litchi concepts appear only in the last layer.

| Layer | Content | Litchi terms |
|---|---|---|
| 1. Intent | Regions, surfaces, overlap, GSD, reserve, chosen strategy | None |
| 2. Capture plan | Planned camera poses and capture events | None |
| 3. Navigation plan | Path segments, speeds, headings, pitch schedule | None |
| 4. Execution plan | Waypoints, actions, intervals, checklist, losses | All |

## Types

```ts
type Pose = { e: number; n: number; relAlt: number; headingDeg: number; pitchDeg: number };   // ENU metres

type CaptureEvent = {
  id: string; pose: Pose;
  purpose: 'nadir' | 'oblique' | 'facade' | 'manual';
  required: boolean;
  mode: '12MP_JPEG' | '48MP_JPEG' | '12MP_JPEG_RAW';
  toleranceM: number; tolerancePitchDeg: number;
};

type Segment = {
  id: string; path: [number, number, number][];          // ENU metres
  speed: number; pitchStartDeg: number; pitchEndDeg: number;
  headingStartDeg: number; headingEndDeg: number;
  kind: 'capture' | 'transit' | 'turn' | 'slew' | 'stop'; captureIds: string[];
};

type Requirement = { key: string; value: number; source: 'user' | 'default'; hard: boolean };

type Mission = {
  schemaVersion: number; aircraft: 'mavic-air-2';
  origin: { lat: number; lon: number } | null;           // null until the user sets it
  requirements: Requirement[]; regions: Region[];
  captures: CaptureEvent[]; segments: Segment[];
  terrain: { source: string; date?: string; verticalDatum: string } | null;
};

type ExportResult = {
  csv: string | null; checklist: ChecklistItem[];
  losses: { captureId?: string; what: string; effect: string; severity: 'info' | 'warning' | 'blocking' }[];
};
```

`Region` holds a polygon, holes, its own parameters, buildings and no-fly areas. Manual missions start at layer 3.

## Rules

1. Only layer 1 is edited by planners' settings. Layers 2-4 are derived, except in manual missions.
2. Two photos from one camera centre are two events and **one** viewpoint in quality scores.
3. A changed default is recorded as a new requirement value, never applied silently.
4. A missing origin, terrain value or required parameter blocks export.
5. Experimental execution needs explicit user consent, stored in the project.

## Translation to Litchi

| Execution pattern | Path mode | Encoding | Class today |
|---|---|---|---|
| Fixed-pitch line | Curved Turns | Two waypoints; distance interval on the line leg, none on the turn leg | EXPERIMENTAL, documented parts |
| Pitch change in a turn | Curved Turns | Different interpolated pitch at both ends of the turn leg | EXPERIMENTAL, documented parts |
| Stop and capture | Straight Lines | Tilt, stay, photo, stay | EXPERIMENTAL, documented parts |
| Hold and slew | Curved Turns | Two waypoints per photo | EXPERIMENTAL |
| Leg start | Curved Turns | One waypoint per photo | EXPERIMENTAL |

One CSV has one path mode, because Litchi sets it for the whole flight. A mission that needs both must be split into two files or converted, and AirMapper says so.

After export, AirMapper parses its own CSV, predicts the photo positions from the documented interval rules, and compares them with the capture plan. Any missing, extra or displaced photo is reported. This checks the *encoding*, not the flight.

## Project file

Versioned UTF-8 JSON with schema version, mission, UI language and calibration reference. Older versions are migrated; newer versions are refused with a clear message. Large rasters are referenced by name, size and hash, and the user selects them again.
