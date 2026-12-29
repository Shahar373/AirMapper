# Phase 4 findings

Reviewed commit: `3f9d9c8` (application `3cf72a0`, v0.9.0). F-06 to F-11 come from the independent review. F-12 to F-31 were found during the internal review, the stress tests and the final study. All are corrected in v1.0.0-RC1.

Paths are below `app/src/` unless they start with `docs/`, `app/` or `static/`. "v0.9.0" line numbers are those of the reviewed commit; the others are those of RC1.

**None of this is a flight result.** Evidence means automatic tests or code review.

## Status of F-01 to F-05

The regression tests of v0.5 (`app/tests/review.test.ts`, 17 tests) still pass without a change. The five findings were followed again through core, validation, optimisation, interface, project files, export and examples.

| Finding | Holds in RC1 | What this review added |
|---|---|---|
| F-01 Missing take-off | Yes. Verdict *unknown* in the battery card, alternatives, limiting factors, splitting and exported notes | No change needed. Splitting and the possible share of the area also stay closed without a take-off point |
| F-02 Local altitude | Yes | Two gaps closed: relief from all layers (F-16), gaps of the surface model (F-28) |
| F-03 Curved turns | Yes | Lines cut by a barrier now end outside its clearance (F-19). The real curve of Litchi is still undocumented |
| F-04 Return meaning | Yes | No change. An emergency return still flies straight and ignores the planned detour |
| F-05 Battery uncertainty | Yes | Extended by F-11: similar and other flights are treated differently |

## Overview

| ID | Severity | Finding | Source |
|---|---|---|---|
| [F-06](#f-06) | LOW | Research wording said that alternating pitch does not save energy | GPT review |
| [F-07](#f-07) | HIGH | Photo spacing, speed, interval, blur and gimbal limits were not solved together | GPT review |
| [F-08](#f-08) | MEDIUM | Execution complexity on the phone was not visible | GPT review |
| [F-09](#f-09) | MEDIUM | A wall counted as good when it was only visible | GPT review |
| [F-10](#f-10) | MEDIUM | Heavy missions blocked the page | GPT review |
| [F-11](#f-11) | MEDIUM | Calibration flights were applied to every kind of mission | GPT review |
| [F-12](#f-12) | HIGH | Hold pattern left no time to settle | internal |
| [F-13](#f-13) | MEDIUM | All lines of a pass were judged with the speed of the first line | internal |
| [F-14](#f-14) | MEDIUM | Terrain following split a line inside one photo interval | internal |
| [F-15](#f-15) | MEDIUM | The exporter checked unrounded numbers | internal |
| [F-16](#f-16) | MEDIUM | Relief of an area was underestimated | internal |
| [F-17](#f-17) | MEDIUM | Lost overlap from a manual speed was only a warning | internal |
| [F-18](#f-18) | MEDIUM | Joining legs broke timing or produced legs that Litchi refuses | internal |
| [F-19](#f-19) | MEDIUM | A fast line cut by a barrier ended inside its clearance zone | internal |
| [F-20](#f-20) | MEDIUM | Adaptive hybrid stopped too early | internal |
| [F-21](#f-21) | MEDIUM | A stale calculation or a cancelled download could change the project | internal |
| [F-22](#f-22) | LOW | Detours and the sun panel were calculated again and again | internal |
| [F-23](#f-23) | LOW | Dragging the points of a corridor onto each other stopped the editor | internal |
| [F-24](#f-24) | MEDIUM | CSV import lost four things without a word | internal |
| [F-25](#f-25) | LOW | Field-test log: the newest record was not always used | internal |
| [F-26](#f-26) | LOW | Calibration could store the prediction of an unfinished calculation | internal |
| [F-27](#f-27) | LOW | A damaged project file could name half a corner | internal |
| [F-28](#f-28) | MEDIUM | Gaps in the surface model were not reported | internal |
| [F-29](#f-29) | LOW | Too many methods at first sight, and notices over buttons | internal |
| [F-30](#f-30) | TEST | A browser test for layers failed on slow machines | internal |
| [F-31](#f-31) | MEDIUM | A test with stops would have marked continuous capture as verified | internal |

Severity: HIGH can give a mission with wrong photos or an unsafe route without an error. MEDIUM gives a wrong value, a missing warning or a blocked plan. LOW is wording, comfort or a rare case. TEST concerns only a test.

## F-06

**Research wording said that alternating pitch does not save energy.** LOW.

| | |
|---|---|
| Files and lines | `docs/research/STRATEGY_STUDY.md` section 5; the same claim in `PROJECT_STATE.md`, `CHANGELOG.md`, `ADVANCED_MAPPING.md`, `GUIDE_HE.html` |
| Steps to reproduce | Read the conclusion, then compare the rows of the table for the two executions |
| Expected | Execution forms are kept apart and differences inside the model error are called a tie |
| Actual in v0.9.0 | One sentence covered rotating during exposure, move then hold, and alternating lines |
| Root cause | A result of one execution was written as a result of the whole idea |
| Fix | Study and all documents rewritten. The final study compares four execution forms, at equal quality |
| Regression evidence | `docs/research/SMART3D_FINAL_STUDY.md`, sections 1 to 3 and 7 |
| Remaining limitations | All of it is a model until T04-T06, T09 and T10 are flown |

## F-07

**Photo spacing, speed, interval, blur and gimbal limits were not solved together.** HIGH.

| | |
|---|---|
| Files and lines | v0.9.0 `core/planner.ts:57-64`, `354-361`; `core/validate.ts:36,106`. Now `core/capture.ts:30`, `core/timing.ts:21`, `core/validate.ts:108-120` |
| Steps to reproduce | Region 120 x 100 m, 50 m high, default overlap. (1) Alternating pitch with a time trigger. (2) Nadir, time trigger, manual speed 10 m/s. (3) Facade with a time trigger |
| Expected | Every limit holds with the final numbers, or the plan has an error |
| Actual in v0.9.0 | (1) Spacing fell from 5.40 to 4.62 m at 1.54 m/s: 0.57 px blur against a limit of 0.5; triple pitch 0.77 px. (2) 24 photos instead of 66 and only a warning. (3) Spacing changed without a new check |
| Root cause | Speed was computed for one spacing, then a time trigger changed the spacing and nothing was checked again |
| Fix | `solveCapture` finds spacing and speed together and checks every limit with the rounded values. `core/timing.ts` checks the finished route again without using planner formulas |
| Regression evidence | `coupling.test.ts` (13 tests: three counterexamples and property tests), three stress suites of 500 missions |
| Remaining limitations | Settling, latency and gimbal rate are assumed values |

## F-08

**Execution complexity on the phone was not visible.** MEDIUM.

| | |
|---|---|
| Files and lines | new `core/complexity.ts:19`, `ui/panels.ts` |
| Steps to reproduce | Plan 64 ha with alternating pitch |
| Expected | The user sees waypoints, short legs, restarts and gimbal moves before choosing |
| Actual in v0.9.0 | Only the waypoint count was shown |
| Root cause | Litchi flies this aircraft from the phone; the risk was described in research and not in the product |
| Fix | Complexity section with counts, three levels, and a label *documented* or *heuristic* on every reason. Redundant waypoints are left out |
| Regression evidence | `complexity.test.ts`; sources in `docs/research/LITCHI_CAPABILITIES.md` |
| Remaining limitations | **No source gives a reliable mission size for this aircraft.** The levels are planning heuristics, and no maximum was invented |

## F-09

**A wall counted as good when it was only visible.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/coverage.ts:63-91`. Now `core/suitability.ts:14-32` |
| Steps to reproduce | Nadir grid over one building 12 m high |
| Expected | Visibility and suitability for reconstruction are separate numbers |
| Actual in v0.9.0 | 87% of the walls "from 3+ positions" for a plain nadir grid |
| Root cause | The measure used only a 70 degree view limit |
| Fix | New estimate: separate camera centres, usable ray angles, 60 degree incidence, wall pixel size and blur. Both numbers are shown. The nadir grid now gets 0% |
| Regression evidence | `suitability.test.ts` (8 tests) |
| Remaining limitations | Geometry only: texture, glass and light are unknown. The limits are project choices |

## F-10

**Heavy missions blocked the page.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `ui/store.ts:39-53`. Now `ui/live.ts`, `ui/worker.ts`, `ui/compute.ts`, `ui/store.ts:53-79` |
| Steps to reproduce | 90% overlap at 20 m over several hectares, then keep editing |
| Expected | The page reacts, progress is visible, old results never replace new ones |
| Actual in v0.9.0 | The page stopped for several seconds |
| Root cause | Planning and analysis ran on the main thread |
| Fix | One worker with progress and **Stop**. Results carry a revision number and are discarded when stale. Fallback without workers. A route that is being replaced is drawn faintly |
| Regression evidence | Three browser tests; `docs/PERFORMANCE.md`: 13,129 waypoints in 1.5 s with a longest pause of 0.26 s |
| Remaining limitations | The result still has to be copied and drawn: up to about 0.9 s pause for 39,900 waypoints |

## F-11

**Calibration flights were applied to every kind of mission.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/calibration.ts:25`. Now `core/calibration.ts:29-60`, `core/validate.ts:126` |
| Steps to reproduce | Record three grid flights, then plan a stop-and-capture mission |
| Expected | A flight of another kind counts less and does not support a small margin |
| Actual in v0.9.0 | The factor and the margin were used unchanged |
| Root cause | Records held no description of the flight |
| Fix | Each record keeps a profile of its mission. Other kinds, wind or battery widen its spread. Without three similar flights the margin is at least 1.45 and the reason is shown |
| Regression evidence | `calibration.test.ts` (5 tests) |
| Remaining limitations | The transfer spreads are choices, not measurements |

## F-12

**Hold pattern left no time to settle.** HIGH.

| | |
|---|---|
| Files and lines | v0.9.0 `core/planner.ts:316-323`. Now `core/capture.ts:20-24` |
| Steps to reproduce | Alternating pitch, "move then hold", default 0.3 s settling |
| Expected | Gimbal still for 0.3 s before each photo |
| Actual in v0.9.0 | 0 s on 72 of 120 photos |
| Root cause | The steady part was placed after the photo only |
| Fix | Hold, move and settle parts are planned for each leg, from trigger to the end of readout |
| Regression evidence | `move then hold really holds` in `coupling.test.ts` |
| Remaining limitations | Real settling time unknown (T02, T04) |

## F-13

**All lines of a pass were judged with the speed of the first line.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/smart3d.ts`; now `core/timing.ts` |
| Steps to reproduce | Terrain or manual edit that gives lines of one pass different speeds |
| Expected | Each line is judged with its own speed |
| Actual in v0.9.0 | Wrong values, and a false gimbal-blur error for the pattern `-90 / -90 -90 -60` |
| Root cause | One speed stored for a pass |
| Fix | Checks run for each leg |
| Regression evidence | `lines of one pass are judged with their own speed` |
| Remaining limitations | None known |

## F-14

**Terrain following split a line inside one photo interval.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/planner.ts:258`; now `core/planner.ts:370` |
| Steps to reproduce | Open the terrain-following example of v0.9.0 |
| Expected | At least 3 s between photos |
| Actual in v0.9.0 | 2.94 s at a split |
| Root cause | Rounding and the slope were not part of the split length |
| Fix | Split points are placed so that the interval still fits, otherwise the line is not split there |
| Regression evidence | `terrain following keeps the interval where a line is split`, both triggers |
| Remaining limitations | None known |

## F-15

**The exporter checked unrounded numbers.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `litchi/export.ts:14`; now `litchi/export.ts:15` |
| Steps to reproduce | Plan with a spacing exactly at a limit |
| Expected | The values in the file are the ones that are checked |
| Actual in v0.9.0 | A rounded value could break a limit that the check accepted |
| Root cause | Rounding happened after the checks |
| Fix | `written()` rounds first; prediction, comparison and limits use the result |
| Regression evidence | Four golden CSV files, `golden.test.ts` |
| Remaining limitations | None known |

## F-16

**Relief of an area was underestimated.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/heights.ts:31`; now `core/heights.ts:31` |
| Steps to reproduce | Area over two terrain layers; or one high cell in a 600 m area |
| Expected | Highest ground of all layers |
| Actual in v0.9.0 | Only the first layer and a coarse lattice were used |
| Root cause | Sampling at 25 m steps, first match wins |
| Fix | All layers and all grid nodes in the area count |
| Regression evidence | Two tests in `ground.test.ts` |
| Remaining limitations | Features smaller than a terrain cell stay unknown |

## F-17

**Lost overlap from a manual speed was only a warning.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/validate.ts:106`; now `core/validate.ts:108-112` |
| Steps to reproduce | Roof with a manual speed and a time trigger |
| Expected | Error: required overlap is not reached |
| Actual in v0.9.0 | Warning `plan-mismatch` |
| Root cause | Severity chosen when only edited missions could differ |
| Fix | Error with the reason (`pass-infeasible`) |
| Regression evidence | Seeds 446773914 and 643559705 in `regression-seeds.json` |
| Remaining limitations | None known |

## F-18

**Joining legs broke timing or produced legs that Litchi refuses.** MEDIUM.

| | |
|---|---|
| Files and lines | `core/planner.ts:448-471` |
| Steps to reproduce | Random missions with the ten seeds in `fixtures/regression-seeds.json` |
| Expected | No leg below 0.6 m, no interval below the setting, gimbal settled |
| Actual in v0.9.0 | 0.04-0.52 m legs, photos too close in time, gimbal turning on the spot, no settling next to a run-out |
| Root cause | Clean-up of helper waypoints looked at distance only |
| Fix | Clean-up keeps a waypoint when removing it would break time, settling or leg length; approach legs were added |
| Regression evidence | `regressions.test.ts` (seeds), 1,500 stress missions |
| Remaining limitations | Extreme spacings far below any practical setting can still end in an explicit error |

## F-19

**A fast line cut by a barrier ended inside its clearance zone.** MEDIUM.

| | |
|---|---|
| Files and lines | `core/planner.ts:231-250` |
| Steps to reproduce | Demo site: No Fly area across the lines, 2 s interval, fast line |
| Expected | A route around the barrier |
| Actual in v0.9.0 | Error "leg crosses obstacle": the way out started inside the zone |
| Root cause | Fixed 1.5 m behind the last photo; the aircraft needs up to one spacing |
| Fix | `overrun()` leaves the length that the line really needs |
| Regression evidence | `overrun.test.ts` (6 tests that fail on the old code) |
| Remaining limitations | None known |

## F-20

**Adaptive hybrid stopped too early.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/smart3d.ts:59`; now `core/planner.ts:188`, `core/suitability.ts:14` |
| Steps to reproduce | One building in a 120 x 100 m region |
| Expected | Lines are added until the walls are seen well |
| Actual in v0.9.0 | It stopped at plain visibility: hardly any oblique lines |
| Root cause | It used the lenient measure of F-09 |
| Fix | It now aims at suitable walls. The wall pixel limit became 3 x the ground pixel, because foreshortening alone gives 2 x |
| Regression evidence | `adaptive hybrid adds lines until the walls are seen well` |
| Remaining limitations | Heuristic; does not prove the best plan |

## F-21

**A stale calculation or a cancelled download could change the project.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `ui/gis.ts:54-66`, `ui/files.ts:17`; now the same functions and `ui/store.ts` |
| Steps to reproduce | Start a GeoTIFF import, close the dialog; or save while calculating |
| Expected | Cancel means cancel; a file never mixes old notes with new settings |
| Actual in v0.9.0 | The layer was added after cancel; notes of the previous result were saved |
| Root cause | No check that the dialog or the revision was still current |
| Fix | Both are checked; the saved note says that the calculation had not finished |
| Regression evidence | Browser tests for stale results; code review |
| Remaining limitations | None known |

## F-22

**Detours and the sun panel were calculated again and again.** LOW.

| | |
|---|---|
| Files and lines | v0.9.0 `core/avoid.ts:63`, `ui/sunpanel.ts:13`; now `core/avoid.ts:68` |
| Steps to reproduce | Many barriers; or open the sun panel and move a slider |
| Expected | Interactive speed |
| Actual in v0.9.0 | 9.8 s for one plan; 297 ms per redraw |
| Root cause | No reuse between equal questions |
| Fix | Sight lines and sun values are kept: 1.5 s and 12 ms |
| Regression evidence | `a detour reuses sight lines and gives the same route`, performance table |
| Remaining limitations | None known |

## F-23

**Dragging the points of a corridor onto each other stopped the editor.** LOW.

| | |
|---|---|
| Files and lines | `ui/draw.ts:14-17`, `ui/map.ts` (`setArea`) |
| Steps to reproduce | Corridor with own widths; drag its two points to the same place |
| Expected | The last valid shape stays |
| Actual in v0.9.0 | Exception, because no piece of the corridor had a length |
| Root cause | The first polygon of an empty list was used |
| Fix | An edit that leaves fewer than three corners is not applied |
| Regression evidence | Code review |
| Remaining limitations | No separate automatic test |

## F-24

**CSV import lost four things without a word.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `litchi/import.ts:27-43`; now `litchi/import.ts:28-42`, `litchi/export.ts:30` |
| Steps to reproduce | Import a CSV with (a) gimbal mode 1 and no POI, (b) `rotationdir` 1, (c) no altitude column, (d) two POI that differ only in height reference |
| Expected | Every loss is named |
| Actual in v0.9.0 | (a) pitch became free, (b) dropped, (c) 0 m, (d) merged into one POI |
| Root cause | The importer assumed files like its own |
| Fix | Two warnings, one error, and a comparison that includes the reference. A mission completely at take-off height is also an export error |
| Regression evidence | `import-honesty.test.ts` |
| Remaining limitations | `rotationdir` is still not kept, but it is reported |

## F-25

**Field-test log: the newest record was not always used.** LOW.

| | |
|---|---|
| Files and lines | v0.9.0 `ui/strategy.ts:80` and two copies; now `core/smart3d.ts:15`, `core/days.ts` |
| Steps to reproduce | Record *pass* and later *fail* for T01 on the same day |
| Expected | The later record counts |
| Actual in v0.9.0 | Undefined order; a date such as 5/1/2027 sorted wrongly |
| Root cause | Free text dates and a comparison without a rule for equal dates |
| Fix | One shared function; only YYYY-MM-DD of a real day is accepted |
| Regression evidence | `field tests: the newest record counts` |
| Remaining limitations | None known |

## F-26

**Calibration could store the prediction of an unfinished calculation.** LOW.

| | |
|---|---|
| Files and lines | v0.9.0 `ui/panels.ts:53`; now `ui/panels.ts:54` |
| Steps to reproduce | Change the mission and press *Calibrate battery* at once |
| Expected | The prediction belongs to the mission on screen |
| Actual in v0.9.0 | The previous prediction was stored |
| Root cause | The button did not wait for the result |
| Fix | It waits, like export and comparison |
| Regression evidence | Code review |
| Remaining limitations | No separate browser test |

## F-27

**A damaged project file could name half a corner.** LOW.

| | |
|---|---|
| Files and lines | `io/project.ts:33` |
| Steps to reproduce | Project file with `"entry": 1.5` |
| Expected | File is refused with a reason |
| Actual in v0.9.0 | Planner looked for a corner that does not exist |
| Root cause | Range was checked, not the type of number |
| Fix | Integer required |
| Regression evidence | `an entry corner between two corners is refused` |
| Remaining limitations | None known |

## F-28

**Gaps in the surface model were not reported.** MEDIUM.

| | |
|---|---|
| Files and lines | `core/elevation.ts:71-80`, `core/validate.ts` |
| Steps to reproduce | DTM over the whole site, DSM with a hole |
| Expected | The length without a clearance check is stated |
| Actual in v0.9.0 | A lowest clearance was shown as if it covered the whole route |
| Root cause | Only missing *ground* was counted |
| Fix | Warning with metres and percent |
| Regression evidence | `a surface model with a gap` in `ground.test.ts` |
| Remaining limitations | A model that has data can still miss wires and new buildings |

## F-29

**Too many methods at first sight, and notices over buttons.** LOW.

| | |
|---|---|
| Files and lines | `ui/strategy.ts:33`, `static/airmapper.css`, `ui/store.ts` |
| Steps to reproduce | Open v0.9.0 at 1366 x 768 |
| Expected | Common methods first; notices do not cover controls |
| Actual in v0.9.0 | 18 methods at once; notices over the panel; panel covering a small map |
| Root cause | Phase 3 added methods to one flat list |
| Fix | Experimental and building methods are one click away or appear when a building exists. Notices moved, panel starts closed on narrow windows |
| Regression evidence | One browser test; screens at five sizes and 150% zoom in both languages |
| Remaining limitations | At 150% zoom a long project name is cut; it is shown as a tooltip |

## F-30

**A browser test for layers failed on slow machines.** TEST.

| | |
|---|---|
| Files and lines | `app/scripts/e2e.mjs` |
| Steps to reproduce | CI on commits 8a6331f and c5199f3 |
| Expected | Result does not depend on machine speed |
| Actual in v0.9.0 | Failure after a fixed wait of 80 ms |
| Root cause | The test waited for a time and not for the drawing |
| Fix | It waits for the change, up to 3 s, and now also requires that a layer disappears again |
| Regression evidence | CI on later commits |
| Remaining limitations | The application was not at fault |

## F-31

**A test with stops would have marked continuous capture as verified.** MEDIUM.

| | |
|---|---|
| Files and lines | v0.9.0 `core/smart3d.ts:14`; now `core/smart3d.ts:17` |
| Steps to reproduce | Enter T01 as passed, open the capability table |
| Expected | Continuous capture stays *documented* until photos while flying were tested |
| Actual in v0.9.0 | Nadir Grid in continuous flight became *verified in flight* |
| Root cause | T01 is the basic photo test, but it takes its photos at stops. The export window already named T05 for the same behaviour |
| Fix | Continuous lines need T01 and T05; continuous orbits also T08. The matrix, the plan and the Hebrew guide say the same |
| Regression evidence | `a test with stops never verifies photos while flying` in `import-honesty.test.ts` |
| Remaining limitations | T05 also moves the gimbal, so a failure there needs a look at the cause before it is entered |
