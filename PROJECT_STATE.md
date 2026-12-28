# Project state

Last updated: 2026-12-28

| Item | State |
|---|---|
| Phase | 3 of 4, Advanced Mapping and Optimization v0.9.0: **complete, waiting for review** |
| Branch | `development`. `main` holds only the foundation |
| Package | `release/AirMapper-v0.9.0.zip`. v0.5 stays in `release/AirMapper-v0.5.0.zip` |
| Aircraft tests | None |
| Litchi import by the owner | Not done. Compatibility is based on documentation |
| Next step | Shahar reviews with GPT. **Do not start Phase 4 before approval** |

## Conclusions that drive the design

1. Actions at waypoints need Straight Lines and stop the aircraft. In Curved Turns they are ignored. This decides how every strategy is executed.
2. Alternating pitch in one pass can be written to the CSV and is EXPERIMENTAL. In the model it does **not** save energy, because the turning gimbal blurs the photo and limits speed to about 1.5 m/s (`docs/research/STRATEGY_STUDY.md`, section 5).
3. Alternating the angle between lines, and adding only the oblique lines that a wall needs (adaptive hybrid), reach the same planning coverage with less energy and with documented Litchi functions.
4. Overlap is evaluated per camera angle and at the smallest height above ground.
5. Default capture: 12 MP JPEG, 3 s planning interval.
6. Path Mode, Heading Mode, camera and return settings are not in the CSV. The export window lists them.
7. The AirMapper project file is the master copy.
8. Terrain is used without converting vertical datums. A coarse model never proves clearance.
9. No additional free high-resolution imagery source for Israel with a clear licence was confirmed.
10. Default height limit is 50 m, from a secondary source on Israeli rules.

## Evidence collected

| Check | Result |
|---|---|
| Phase 1 reference models and CSV fixtures | 36 of 36 pass |
| Engine, file format, translation, raster and random-mission tests | 166 of 166 pass |
| Browser tests of the extracted ZIP through `file://` | 41 of 41 pass on Linux, Chromium 159 |
| Chrome and Edge on Windows (GitHub Actions) | 41 of 41 pass in each at commit 3cf72a0, the released code (GitHub Actions run 52399943394). **Not tested on the owner's computer** |
| Performance | All limits met on a machine without a graphics card: `docs/PERFORMANCE.md` |
| Online services from `file://` | Mapterhorn heights, EOX XYZ and WMTS, one public WMS work |
| CSV import into Litchi | **Not tested** |

## Findings of the v0.5 review

F-01 to F-05 are corrected, with regression tests: `docs/REVIEW_PHASE2_FINDINGS.md`.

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

1. Review decision for Phase 3.
2. The Windows checklist in `README_HE.html` on the real computer.
3. Import of one exported CSV into Litchi, without flying.
4. A legal test site, then T01-T03, then T09, then T04-T06, T10 last.
5. One original JPEG from the aircraft. Do not commit it: it contains GPS data.

## Recommended Phase 4 order

1. Owner's Windows check and CSV import. No aircraft needed.
2. T01-T03 and T08: documented functions, trigger positions, curved turns.
3. T09 and at least three logged flights: battery calibration.
4. T04-T06: decide with data whether alternating pitch stays, changes or is removed.
5. T10 with WebODM: adaptive hybrid against a double grid on the same site.
6. Correct the capability table and defaults, then release v1.0.

## Where things are

| Path | Content |
|---|---|
| `docs/guides/` | Advanced mapping, terrain and GIS, battery, Litchi export, migration |
| `docs/FEATURE_MATRIX.md`, `docs/SMART3D_CAPABILITY_MATRIX.md` | What exists and how well it is supported |
| `docs/TEST_RESULTS.md`, `docs/PERFORMANCE.md`, `docs/KNOWN_LIMITATIONS.md` | Evidence and limits |
| `docs/research/`, `docs/RESEARCH_SUMMARY_HE.md` | Research documents, Hebrew summary |
| `docs/architecture/` | Architecture and mission model |
| `docs/field-tests/FIELD_TEST_PLAN.md` | T01-T10 |
| `app/` | Application source, tests and scripts |
| `app/static/README_HE.html`, `GUIDE_HE.html` | Hebrew user guides, included in the ZIP |
| `release/` | ZIPs for the owner |
| `prototypes/`, `fixtures/litchi/` | Research prototypes, field-test CSV generator |
