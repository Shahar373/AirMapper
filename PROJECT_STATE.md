# Project state

Last updated: 2026-12-28

| Item | State |
|---|---|
| Phase | 1 of 4, Research and Feasibility: **complete, waiting for review** |
| Branch | `development`. `main` holds only the foundation |
| Production code | None, by instruction |
| Aircraft tests | None |
| Next step | Shahar reviews with GPT. **Do not start Phase 2 before approval** |

## Conclusions that drive the design

1. Continuous alternating pitch can be encoded for Litchi but is EXPERIMENTAL on the Mavic Air 2. The phone flies this aircraft through Virtual Stick; shutter and gimbal timing are unknown.
2. Even if it works it saves little battery. The photo interval limits time, not path length.
3. Waypoint actions need Straight Lines and stop the aircraft. In Curved Turns they are ignored.
4. Recommended oblique method: fixed pitch per line, changed in turns, in line pairs (A A B B).
5. Default capture: 12 MP JPEG, 3 s planning interval.
6. Path Mode, Heading Mode and camera settings are not in the CSV. Every export needs a checklist.
7. Litchi Hub exports only position and altitude, so the AirMapper project file is the master copy.
8. `file://` works with one classic bundle and Blob workers. Modules, local `fetch()` and file workers are blocked.
9. OSM standard tiles are unusable from `file://`. OpenFreeMap works.
10. Default height limit is 50 m, from a secondary source on Israeli rules.

## Evidence collected

| Check | Result |
|---|---|
| Reference models | 14 of 14 tests pass |
| CSV fixtures | 22 of 22 structural tests pass; not imported into Litchi |
| `file://` prototype, Chromium 159 on Linux | Works, with the browser limits listed in `BROWSER_FEASIBILITY.md` |
| Chrome and Edge on Windows | **Not tested** |
| Overpass API | **Unverified**, failed from the test network |

## Unverified assumptions

- Sensor 6.4 x 4.8 mm and focal length 4.44 mm (derived).
- Practical 3 s interval; trigger latency; 0.3 s gimbal settling.
- Power curve, assumed efficiencies and the 0.95-1.45 uncertainty range.
- CSV columns come from third-party documentation. The meaning of `-1` for intervals on the owner's version is not confirmed.
- MSDK exclusion of this aircraft from onboard missions was read in search excerpts, not saved verbatim.
- Israeli flight rules come from a secondary summary.
- Licence of the Petah Tikva layers is not stated by the source.

## Waiting for the owner

1. Review decision for Phase 1.
2. Windows test of the prototype in Chrome and Edge.
3. One original JPEG from the aircraft (EXIF and XMP). Do not commit it: it contains GPS data.
4. Import of one T01 file into Litchi Hub, without flying.
5. A legal test site, then T01-T03.
6. Permission from the Petah Tikva municipality for its map layers.

## Proposed Phase 2 plan

| Step | Work | Done when |
|---|---|---|
| 1 | Build setup, `file://` smoke test, language switch, project file | Opens by double click; save and load round trip |
| 2 | Core geometry, camera and overlap | Reference values in `PHOTOGRAMMETRY_MODEL.md` pass |
| 3 | Map, polygon editing, exclusion zones | Works offline without a base map |
| 4 | 2D Grid and Double Grid | Overlap never below the request; concave areas and holes tested |
| 5 | Manual and group waypoint editing, undo | 500 waypoints stay responsive |
| 6 | Energy range and basic route search | Reserve counted once; binding constraint explained |
| 7 | Litchi import, export, checklist, loss report | Round trip tests; imported in the owner's Hub |
| 8 | Validation, both languages, package | v0.5 folder tested in Chrome and Edge on Windows |

The pitch pattern is data in the exporter, so results from T04-T06 can enable or remove it without a redesign.

## Where things are

| Path | Content |
|---|---|
| `docs/RESEARCH_SUMMARY_HE.md` | Hebrew summary |
| `docs/research/` | Research documents; start with `CAPABILITY_MATRIX.md` |
| `docs/architecture/` | Proposed architecture and mission model |
| `docs/field-tests/FIELD_TEST_PLAN.md` | T01-T10 |
| `prototypes/` | Research prototypes, not production code |
| `fixtures/litchi/` | Field-test CSV generator and templates |
