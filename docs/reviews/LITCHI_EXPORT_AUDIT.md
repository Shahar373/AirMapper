# Litchi export audit

What AirMapper asks for, what stands in the CSV, what must be set by hand, and how sure we are. Code: `app/src/litchi/`. Format: `research/LITCHI_CSV_SPEC.md`. Sources (LIT-n): `research/SOURCES.md`.

**No file has been imported into Litchi and nothing has been flown.** "Documented" means that Litchi or a third party describes it, not that it was seen to work here.

## Behaviour matrix

| Requested behaviour | In the CSV | To set by hand | Expected behaviour | Evidence | Uncertainty |
|---|---|---|---|---|---|
| Fly through a point without stopping | Row with `speed(m/s)`, `curvesize(m)` | Path Mode: Curved Turns | Smooth corner; the point is cut by the curve | Documented (LIT-1) | Real curve shape: T08 |
| Stop at a point | Row with `curvesize(m)` 0 | Path Mode: Straight Lines | Stops at **every** waypoint | Documented (LIT-1) | None large |
| Height | `altitude(m)`, `altitudemode` 0 | Above Ground: off | Metres above take-off | Documented; column by third party (LIT-5, LIT-6) | Barometric drift |
| Terrain following | A height in every row | Above Ground: off | Straight climb or descent between rows | Documented | A wrong *on* corrects twice |
| Speed of a leg | `speed(m/s)` of the row where the leg starts | Cruising speed as listed, only a fallback | Speed until the next row | Third party (LIT-5) | Acceleration on short legs: T06 |
| Direction of the camera | `heading(deg)` 0-360 from north | Heading Mode: Waypoint Defined | Heading at the point, turning towards the next | Documented (LIT-1) | Turning between close points |
| Turning direction | `rotationdir` 0 | Rotations Direction: Managed | Shorter way | Documented | None large |
| Fixed gimbal angle | `gimbalmode` 2, same `gimbalpitchangle` at both ends | None | Constant angle | Documented (LIT-1) | None large |
| Gimbal changes between lines | `gimbalmode` 2, other value after the turn | None | Moves during the turn | Documented | Settling at the first photo: T02 |
| Gimbal changes between photos | `gimbalmode` 2, one or three rows for each photo | None | Interpolated while flying | **Experimental.** Recipe by the developer for a Mavic 2 (LIT-4) | T04, T05, T06 |
| Camera follows a POI | `gimbalmode` 1 and `poi_*` | None | Pitch follows the POI. AirMapper writes the heading as numbers | Documented | Height reference of the POI |
| Photo every x metres | `photo_distinterval` x, other column -1 | Interval of the whole flight: **0** | First photo when leaving the point, then every x m | Documented (LIT-1), column by third party | First photo and restart: T05 |
| Photo every x seconds | `photo_timeinterval` x, other column -1 | As above | As above | As above | As above. Below 3 s photos may be missed |
| No photos on this leg | Both interval columns -1 | As above | No photo | Third party (LIT-5) | **-1 may mean "use the flight setting".** With 0 there, both readings give no photo: T05 |
| Exactly one photo at a point, without stopping | `photo_distinterval` longer than the leg | As above | One photo when leaving the point | **Experimental**, follows from the restart rule | T05, T06 |
| Photo at a stop | Actions: 0 (wait), 1 (photo), 0 (wait) | Straight Lines | In order | Documented; codes by third party | T01 |
| Several angles at a stop | Actions: 5 (tilt), 0, 1, repeated; `gimbalmode` 0 | Straight Lines | In order, up to 15 actions | Documented | T02, T03 |
| Shutter, ISO, focus, picture size | **Not in the CSV** | List in the export window | | Documented as app settings | A wrong setting changes GSD or blur |
| End of the mission | **Not in the CSV** | Finish Action | Go Home or hover | Documented (LIT-1) | |
| Loss of signal | **Not in the CSV** | DJI Fly and Litchi | The mission stops, then the aircraft follows its own setting | Documented (LIT-1) | T-plan does not test it on purpose |

## Column audit

| Item | Result | Test |
|---|---|---|
| 46 columns, order as in LIT-5 and LIT-6, same number in every row | Correct | `golden.test.ts`, 4 files in `fixtures/litchi/golden` |
| Decimal point, CRLF, no thousands separator, no text | Correct | Golden files |
| Coordinates with 8 decimals (about 1 mm) | Correct | Golden files |
| Metric headers when writing; metric and feet when reading | Correct | `io.test.ts` |
| Rounding: height and lengths 0.01 m, angles 0.1°, speed 0.01 m/s | The rounded values are the ones that are checked (F-15) | `golden.test.ts` |
| Stay in milliseconds, at most 32,000 | Correct; more is an error | `io.test.ts` |
| Never both intervals | Correct | Golden files |
| Interval together with photo actions | Error | `io.test.ts` |
| Actions with Curved Turns | Error, never dropped | `io.test.ts` |
| Interpolated pitch together with a tilt action | Error: not documented | `io.test.ts` |
| Leg 0.6-1999 m, at most 10,000 waypoints, 15 actions | Error | `io.test.ts`, stress suites, browser |
| 48 MP with an interval | Error | `io.test.ts` |
| Unknown columns of an imported file | Kept, listed; written only on request | `io.test.ts` |
| Imported gimbal mode without POI, rotation direction, missing height | Reported (F-24) | `import-honesty.test.ts` |

After writing, the file is read as Litchi would execute it according to the documentation. Predicted photos are compared with the plan one by one. A missing or an extra photo is an error.

## When does the mission end?

Litchi reports the mission as finished at the last waypoint. AirMapper assumes for the energy that the aircraft then returns to take-off and lands. If a No Fly area or an obstacle is in the way home, waypoints with the role *return* lead around it and are part of the file. The last piece to the take-off point depends on the Finish Action or on the pilot. A mission interrupted by the pilot, a phone call or a lost link is **not** part of any estimate.

## What the user sees

- The export window has four tabs: checks, execution view of every waypoint, settings to make by hand, and capabilities. The last one starts with *Not yet confirmed in flight*: every behaviour that this file depends on, with the field test that would confirm it. An entry disappears only when that test is recorded as passed.
- The notice "Based on documentation. Not verified in flight" is always at the top of that window.
- Experimental methods carry an orange mark in the method list and a badge above the table of angles.
- Export waits for the calculation, so a file never belongs to an older plan. With errors, the download stays closed until the user acknowledges them.

The step-by-step list for the import without a flight is in [LITCHI_IMPORT_CHECKLIST_HE.md](../field-tests/LITCHI_IMPORT_CHECKLIST_HE.md).
