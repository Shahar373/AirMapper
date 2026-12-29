# Project state

Last updated: 2026-12-29

| Item | State |
|---|---|
| Phase | 4 of 4, Engineering Validation, Hardening and Release. **v1.0.0-RC1 is complete and waits for review.** The phase stays open until the field tests |
| Branch | `development`. `main` holds only the foundation |
| Package | `release/AirMapper-v1.0.0-RC1.zip`. v0.9.0 and v0.5.0 stay in `release/` |
| Aircraft tests | None |
| Litchi import by the owner | Not done. Compatibility is based on documentation |
| Next step | Shahar reviews RC1 with GPT, then the owner's validation: `docs/field-tests/OWNER_VALIDATION_HE.md`. **No final v1.0.0 before that** |

## Conclusions that drive the design

1. Actions at waypoints need Straight Lines and stop the aircraft. In Curved Turns they are ignored. This decides how every strategy is executed.
2. Alternating pitch between photos can be written to the CSV and is EXPERIMENTAL. It has two executions. Rotating during exposure needs slightly more energy than a double grid; move then hold slightly less, within the uncertainty of the model. At equal quality it was never within 10% of the cheapest plan (`docs/research/SMART3D_FINAL_STUDY.md`). There is no proven energy reason to depend on it.
3. For walls, a double grid with a second angle of 45 to 60 degrees and 60% to 70% side overlap reached the strict target with the least energy on 4 of 5 sites, using documented functions. Adaptive hybrid stays useful where the map matters most. No strategy wins everywhere.
4. Overlap is evaluated per camera angle and at the smallest height above ground.
5. Default capture: 12 MP JPEG, 3 s planning interval.
6. Path Mode, Heading Mode, camera and return settings are not in the CSV. The export window lists them.
7. The AirMapper project file is the master copy.
8. Terrain is used without converting vertical datums. A coarse model never proves clearance.
9. No additional free high-resolution imagery source for Israel with a clear licence was confirmed.
10. Default height limit is 50 m, from a secondary source on Israeli rules.
11. Spacing, speed, interval, blur and gimbal are one problem (`core/capture.ts`). The finished route is judged by code that shares no formula with the planner (`core/timing.ts`).
12. Seen from three positions is not the same as suitable for reconstruction. Both are shown.
13. No source gives a reliable mission size for this aircraft with Litchi. It is unknown, and no limit was invented.

## Evidence collected

| Check | Result |
|---|---|
| Phase 1 reference models and CSV fixtures | 36 of 36 pass |
| Engine, file format, translation, raster, stress and regression tests | 246 of 246 pass |
| Browser tests of the extracted ZIP through `file://` | 45 of 45 pass on Linux, Chromium 159 |
| Chrome and Edge on Windows (GitHub Actions) | The run of the release commit is linked in GitHub Actions; the application commit before it passed 45 of 45 in both browsers. **Not tested on the owner's computer** |
| Performance | All limits met on a machine without a graphics card: `docs/PERFORMANCE.md` |
| Online services from `file://` | Mapterhorn heights, EOX XYZ and WMTS, one public WMS work |
| CSV import into Litchi | **Not tested** |

## Findings

F-01 to F-05: `docs/REVIEW_PHASE2_FINDINGS.md`. F-06 to F-31, and the new check of F-01 to F-05: `docs/reviews/PHASE4_FINDINGS.md`. All are corrected.

## Unverified assumptions

- Sensor 6.4 x 4.8 mm, focal length 4.44 mm, readout 0.027 s (derived or from comparable data).
- Practical 3 s interval, 0.3 s trigger delay, 0.3 s gimbal settling, 60 degrees per second gimbal rate.
- Power curve, assumed efficiencies, the 0.95-1.45 range and the spread used for calibration.
- CSV columns come from third-party documentation. The meaning of `-1` for intervals on the owner's version is not confirmed.
- The interval restarts at every waypoint. All experimental strategies depend on it.
- The curve that Litchi flies is not documented. The corner triangle plus 1.5 m is checked.
- Israeli flight rules come from a secondary summary.

Limitations: `docs/KNOWN_LIMITATIONS.md`.

## Waiting for the owner

1. Independent review of RC1.
2. The Windows checklist in `README_HE.html` on the real computer, in Chrome and Edge.
3. Import into Litchi without a flight: `docs/field-tests/LITCHI_IMPORT_CHECKLIST_HE.md`.
4. A legal test site, then T01-T03 and T09, then T04 and T05 (continuous capture depends on T05), then at least three logged mapping flights.
5. T08 and T10. T06 only if the experimental methods should stay.
6. One original JPEG from the aircraft. Do not commit it: it contains GPS data.

## After the results arrive (still Phase 4)

1. Correct the capability states, only for the tested versions, speeds and heights.
2. Replace the assumed trigger delay, settling time, gimbal rate and power by measured values.
3. Decide on the default second angle of the double grid (-75 now, -60 suggested by the study) after T10.
4. Keep, change or remove the experimental methods.
5. Release v1.0.0.

## Where things are

| Path | Content |
|---|---|
| `docs/guides/` | Advanced mapping, terrain and GIS, battery, Litchi export, migration |
| `docs/FEATURE_MATRIX.md`, `docs/SMART3D_CAPABILITY_MATRIX.md` | What exists and how well it is supported |
| `docs/TEST_RESULTS.md`, `docs/PERFORMANCE.md`, `docs/KNOWN_LIMITATIONS.md` | Evidence and limits |
| `docs/research/`, `docs/RESEARCH_SUMMARY_HE.md` | Research documents, Hebrew summary |
| `docs/architecture/` | Architecture and mission model |
| `docs/reviews/` | Phase 4 code review, findings, regression results, Litchi export audit |
| `docs/releases/V1_RC1.md` | Release notes |
| `docs/field-tests/` | T01-T10, Hebrew guide with forms, import checklist |
| `app/` | Application source, tests and scripts |
| `app/static/README_HE.html`, `GUIDE_HE.html` | Hebrew user guides, included in the ZIP |
| `fixtures/` | Golden CSV files, saved projects of older versions, seeds of missions that once failed |
| `release/` | ZIPs for the owner |
| `prototypes/`, `fixtures/litchi/` | Research prototypes, field-test CSV generator |
