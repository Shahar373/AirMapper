# Test results of v0.9.0

All results are software tests. **No aircraft test and no import into Litchi has been done.**

| Suite | Result | Where |
|---|---|---|
| Reference models and CSV fixtures of Phase 1 | 36 of 36 | Node 22 |
| Engine, file format, Litchi translation, raster, sun, languages | 166 of 166 | Node 22 |
| Extracted ZIP opened through `file://`, from a folder with a Hebrew name and a space | 41 of 41 | Linux, Chromium 159 |
| The same on Windows Server, Chrome and Edge | See `PROJECT_STATE.md` in the repository | GitHub Actions |

The tests of v0.5 are kept, with these changes, all caused by behaviour that was changed on purpose:

- The test of the single calibration factor, in the engine and in the browser, was replaced by tests of the flight list (F-05).
- The test for newer project files uses format 3, because format 2 is now the current one.
- The hole test accepts notices of level *info*, because corner adjustments are now reported (F-03). Warnings and errors still fail it.
- Browser tests that need a verdict now set a take-off point (F-01).

## What the required areas are covered by

| Area | Tests |
|---|---|
| Findings F-01 to F-05 | `review.test.ts` (17), two browser tests |
| Terrain with missing cells, datums, height limits, ground between waypoints | `advanced.test.ts`, `review.test.ts`, `raster.test.ts` |
| Curved turns, emergency return | `review.test.ts` |
| Per-angle overlap and asymmetric patterns, 8 combinations | `advanced.test.ts` |
| Mixed regions, facades, occlusion, corridors, splitting | `advanced.test.ts`, browser |
| Sun position | `sun.test.ts` |
| GeoTIFF, including large and damaged files | `raster.test.ts`, browser |
| Migration from v0.5 | `advanced.test.ts`, browser |
| Litchi limits | `planner.test.ts`, `advanced.test.ts` |
| 240 random missions with a fixed seed | `random.test.ts`: no crash, a reason for every missing mission, a CSV without short legs or missing photos, no leg through a No Fly area |

About 5,000 further random missions were run during development. They found two defects, which were corrected: legs shorter than Litchi accepts, and an extra photo at the end of an interrupted orbit. In the last 1,570 cases one still had a leg that was too short, with a photo spacing far below any practical setting. The export stops with an error in that case.

## Checked by hand against the real internet, from `file://`

| Service | Result |
|---|---|
| Mapterhorn elevation | Works |
| EOX Sentinel-2 as XYZ and WMTS | Works |
| terrestris OSM-WMS | Works |
| Wrong layer name; server without CORS | Clear error message |

Performance: `PERFORMANCE.md`.
