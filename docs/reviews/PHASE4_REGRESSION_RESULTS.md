# Phase 4 regression results

Software tests only. No flight, no Litchi import.

## Totals

| Suite | v0.9.0 | v1.0.0-RC1 | Result |
|---|---:|---:|---|
| Phase 1 reference models and CSV fixtures | 36 | 36 | pass |
| Unit tests | 166 | 246 | pass |
| Browser tests of the extracted ZIP | 41 | 45 | pass |
| Random missions, fixed seeds | 240 | 1,740 | pass |

Continuous integration runs all of them for every push: unit tests on Ubuntu, then the same ZIP in Chromium on Ubuntu and in Chrome and Edge on Windows. The state of the last run stands in `PROJECT_STATE.md`.

## What happened to the tests that existed before

| File | Change since v0.9.0 |
|---|---|
| `review`, `advanced`, `planner`, `core`, `io`, `raster`, `sun`, `edit` | **None** |
| `i18n.test.ts` | Also looks for codes in new source files. Stricter |
| `random.test.ts` | The generator of cases moved to `cases.ts`, so that the stress tests use it too. The 240 seeds are the same |
| `scripts/e2e.mjs` | Layer test waits for the drawing instead of 80 ms (F-30), and also requires that a layer disappears again. Four new tests |

No test was removed, skipped or made more tolerant.

## Regression evidence for each finding

| Finding | Test that failed before the fix |
|---|---|
| F-07, F-12, F-13, F-14 | `coupling.test.ts` |
| F-08, F-09, F-11 | `complexity`, `suitability`, `calibration` (new behaviour) |
| F-10 | Browser: progress and stop, stale results |
| F-15 | `golden.test.ts` |
| F-16, F-28 | `ground.test.ts` |
| F-17, F-18 | `regressions.test.ts`, 13 stored seeds |
| F-19 | `overrun.test.ts`, 6 cases |
| F-20 | `coupling.test.ts` / `suitability.test.ts` |
| F-24, F-25, F-27, F-31 | `import-honesty.test.ts` |
| F-06, F-21, F-22, F-23, F-26, F-29 | Documents, performance table, code review; partly browser tests. **F-23 and F-26 have no automatic test of their own** |

## Stress tests

Each of the three suites makes 500 random missions with settings far wider than a sensible user would choose: all strategies, concave and narrow regions, terrain, barriers, wind, both triggers, manual speeds, slow gimbals. For each one:

1. No crash, and a reason when there is no mission.
2. The finished route is checked for time, blur and gimbal by `core/timing.ts`, which shares no formula with the planner. **Whatever it finds must be shown to the user as an error.**
3. A file that Litchi would refuse, or that gives other photos than planned, is allowed only when the plan already shows an error.
4. No leg through a No Fly area in a mission without errors.
5. A mission without errors stays inside the usable battery, when a take-off point exists.
6. Saving and loading changes nothing.

So extreme settings may end in an error, but not in silence. The 13 stored seeds are held to a stricter rule: 11 must have no violation and no short leg at all, and the two infeasible ones must show exactly the named error. The 240 missions with practical settings must never give a short leg or a wrong photo.

The first runs found F-18. Those seeds are stored in `fixtures/regression-seeds.json`.

## Migration

| File | Opens in RC1 | Waypoints and photos |
|---|---|---|
| `fixtures/project-v0.5.airmapper.json` | yes | unchanged |
| `fixtures/project-v0.9.airmapper.json` | yes | unchanged |
| The 14 projects of the RC1 package in the code of v0.9.0 | yes, tried once by script | present |

## Development build and package

| Item | Result |
|---|---|
| Browser tests | Run on the **extracted ZIP**, never on the source folder or a server |
| Unit tests | Run on the TypeScript source. The bundle has the same source, minified |
| ZIP against the `dist` folder | Same files, same content, compared after extraction |
| Two builds of the same commit | Same checksum |
| Differences on purpose | Minified code; documents in one flat folder, where links to documents outside the package become plain text; two Hebrew guides as pages; worker code inside the page, because `file://` allows no worker files |

## Not covered

- The owner's real computer, screen and graphics card.
- Litchi reading a file. Any flight.
- Firefox and Safari: not supported.
- Online map services in continuous integration: they were tried by hand with v0.9.0, and their code has not changed in a way that matters, but this was not repeated on the owner's network.
