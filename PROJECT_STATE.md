# Project state

Last updated: 2026-12-28

| Item | State |
|---|---|
| Phase | 2 of 4, Core Application v0.5.0: **complete, waiting for review** |
| Branch | `development`. `main` holds only the foundation |
| Package | `release/AirMapper-v0.5.0.zip` |
| Aircraft tests | None |
| Litchi import by the owner | Not done. Compatibility is based on documentation |
| Next step | Shahar reviews with GPT. **Do not start Phase 3 before approval** |

## Conclusions that drive the design

1. Continuous alternating pitch can be encoded for Litchi but is EXPERIMENTAL on the Mavic Air 2. v0.5 models it and does not export it.
2. Its battery benefit is a scenario-dependent hypothesis. The model gives a small effect when the photo interval limits speed and a larger one when it does not (`docs/research/STRATEGY_STUDY.md`).
3. Waypoint actions need Straight Lines and stop the aircraft. In Curved Turns they are ignored.
4. Oblique capture in v0.5 keeps one pitch per pass.
5. Default capture: 12 MP JPEG, 3 s planning interval.
6. Path Mode, Heading Mode and camera settings are not in the CSV. The export dialog lists them.
7. The AirMapper project file is the master copy; Litchi Hub exports lose data.
8. `file://` works with classic scripts and a Blob worker.
9. Basemap: OpenFreeMap. Planning works without it.
10. Default height limit is 50 m, from a secondary source on Israeli rules.

## Evidence collected

| Check | Result |
|---|---|
| Phase 1 reference models and CSV fixtures | 36 of 36 pass |
| Engine, file format and translation tests | 84 of 84 pass |
| Browser tests of the extracted ZIP through `file://` | 26 of 26 pass on Linux: Chromium 159 (development) and 153 (GitHub Actions) |
| Chrome and Edge on Windows | 26 of 26 pass in each: Chrome 159 and Edge 159 on the GitHub Actions `windows-latest` machine, commit ed4b0f7. **Not tested on the owner's computer** |
| Large mission | 6,080 photos planned and analysed in about 0.5-0.7 s (Node). With 5,505 photos, a frame while panning takes 76 ms in development and 136-315 ms on GitHub machines without a graphics card, 16-40 ms more than an empty map |
| CSV import into Litchi | **Not tested** |

## Unverified assumptions

- Sensor 6.4 x 4.8 mm and focal length 4.44 mm (derived).
- Practical 3 s interval; trigger latency; 0.3 s gimbal settling.
- Power curve, assumed efficiencies and the 0.95-1.45 uncertainty range.
- CSV columns come from third-party documentation. The meaning of `-1` for intervals on the owner's version is not confirmed.
- MSDK exclusion of this aircraft from onboard missions was read in search excerpts, not saved verbatim.
- Israeli flight rules come from a secondary summary.
- Licence of the Petah Tikva layers is not stated by the source.

## Known limitations of v0.5

- No terrain following. An unknown ground height is treated as flat ground at takeoff level, with a warning.
- Coverage assumes flat ground and no occlusion; wall coverage is an upper bound.
- The energy model is not calibrated. The range is nominal to nominal x 1.45.
- A return to home flies straight and ignores No Fly areas and obstacles.
- Planning runs on the main thread, so a very large mission can pause the page for about a second.
- The free satellite layer is from 2016 at 10 m resolution.

## Waiting for the owner

1. Review decision for Phase 2.
2. The Windows checklist in `README_HE.html` on the real computer.
3. Import of one exported CSV into Litchi, without flying.
4. A legal test site, then T01-T03, then T09 for battery calibration.
5. One original JPEG from the aircraft. Do not commit it: it contains GPS data.
6. Permission from the Petah Tikva municipality, only if its layers are wanted.

## Recommended Phase 3 order

1. Terrain: local GeoTIFF or online heights, clearance and terrain following.
2. Buildings with height, facade and orbit missions, occlusion in coverage.
3. Smart Oblique with pitch changes in turns; alternating pitch only if T04-T06 pass.
4. Splitting a large site into several one-battery missions.

## Where things are

| Path | Content |
|---|---|
| `docs/RESEARCH_SUMMARY_HE.md` | Hebrew summary |
| `docs/research/` | Research documents; start with `CAPABILITY_MATRIX.md` |
| `docs/architecture/` | Architecture and mission model |
| `app/` | Application source, tests and scripts |
| `release/` | ZIP for the owner |
| `docs/screenshots/` | Pictures of the running application |
| `docs/field-tests/FIELD_TEST_PLAN.md` | T01-T10 |
| `prototypes/` | Research prototypes, not production code |
| `fixtures/litchi/` | Field-test CSV generator and templates |
