# Test results of v1.0.0-RC1

All results are software tests. **No aircraft test and no import into Litchi has been done.**

| Suite | Result | Where |
|---|---|---|
| Reference models and CSV fixtures of Phase 1 | 36 of 36 | Node 22 |
| Engine, file format, Litchi translation, raster, sun, languages, stress | 246 of 246 | Node 22 |
| Extracted ZIP opened through `file://`, from a folder with a Hebrew name and a space | 45 of 45 | Linux, Chromium 159 |
| The same on Windows Server, Chrome and Edge | See `PROJECT_STATE.md` in the repository | GitHub Actions |

| Area | Tests |
|---|---|
| Findings F-01 to F-05 | `review.test.ts` (17), two browser tests |
| Spacing, speed, interval, blur, gimbal together (F-07, F-12) | `coupling.test.ts` (13), stress suites |
| Wall suitability (F-09), complexity (F-08), calibration (F-11) | `suitability.test.ts` (8), `complexity.test.ts` (2), `calibration.test.ts` (5) |
| Calculation in the background (F-10) | Browser: stop, stale results, save while calculating |
| Terrain, surface gaps, height limits, relief | `ground.test.ts` (15), `advanced.test.ts` (48), `raster.test.ts` (9) |
| Barriers and fast lines | `overrun.test.ts` (6) |
| Litchi file | `golden.test.ts` (6, four exact files), `io.test.ts` (15), `planner.test.ts` (36) |
| Import losses, field-test evidence | `import-honesty.test.ts` (7) |
| Missions of v0.5 and v0.9 keep every waypoint | `migration.test.ts`, `advanced.test.ts`, browser |
| 240 random missions, 1,500 stress missions | `random.test.ts`, `stress-a/b/c.test.ts` |
| Missions that once failed | `regressions.test.ts` (14), ten stored seeds |

Details, including what was changed in existing tests: `PHASE4_REGRESSION_RESULTS.md`. Performance: `PERFORMANCE.md`.

## Checked by hand against the real internet, from `file://` (v0.9.0)

| Service | Result |
|---|---|
| Mapterhorn elevation | Works |
| EOX Sentinel-2 as XYZ and WMTS | Works |
| terrestris OSM-WMS | Works |
| Wrong layer name; server without CORS | Clear error message |
