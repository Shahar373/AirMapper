# Phase 4 code review

Reviewed: every source file of the application at `3cf72a0` (v0.9.0), and again after the changes of Phase 4. About 5,100 dense lines in 66 files.

This is the developer's own structured review. It does not replace the independent review of RC1.

## Method

1. Read each module with one question: *can this give a wrong mission, or a wrong statement about a mission, without an error?*
2. Follow every number from the setting to the CSV: unit, rounding, what it is compared with, and what happens at the limit.
3. Check that the same rule is not written twice with different results.
4. Try to break it: random missions, combinations of settings that nobody would choose, damaged files, fast edits.
5. Every defect gets an ID in [PHASE4_FINDINGS.md](PHASE4_FINDINGS.md) and, where possible, a test that fails on the old code.

## Result for each module

| Module | Checked for | Findings |
|---|---|---|
| `core/geo` | Frames, clipping, distances, corridors | None in the module |
| `core/camera`, `pattern`, `capture`, `timing` | GSD, overlap, blur, gimbal, interval | F-07, F-12, F-13 |
| `core/planner`, `strokes`, `schedule` | Route generation, joining, splitting | F-14, F-18, F-19 |
| `core/heights`, `elevation`, `terrain`, `follow` | References, missing data, relief, gaps | F-16, F-28 |
| `core/avoid`, `visibility` | Detours, curved corners, occlusion | F-22 |
| `core/structures` | Stand-off, levels, uncovered parts of walls | F-07 (facade), F-17 (roof) |
| `core/coverage`, `suitability` | What "good" means | F-09, F-20 |
| `core/energy`, `simulate`, `calibration`, `feasibility`, `returns` | One reserve, no hidden parts, applicability | F-11 |
| `core/execution`, `validate`, `analysis`, `complexity` | Predicted photos against the plan, severity of messages | F-08, F-17 |
| `core/alternatives`, `optimize` | No requirement lowered in silence | None |
| `core/smart3d`, `edit`, `sun`, `days` | Evidence states, manual edits, sun position | F-22, F-25 |
| `litchi/export`, `import`, `schema` | Every column, see [LITCHI_EXPORT_AUDIT.md](LITCHI_EXPORT_AUDIT.md) | F-15, F-24 |
| `io/project`, `csv`, `coords`, `geofiles` | Damaged and newer files, migrations | F-27 |
| `io/raster`, `online` | NoData, half pixels, large files, cancel | F-21 |
| `ui/store`, `live`, `compute`, `worker`, `background` | Order of results, stop, failure of a worker | F-10, F-21, F-26 |
| `ui/map`, `draw`, `view3d`, `profile`, `overlays` | Meaning of colours, unknown data, heavy drawing | F-22, F-23 |
| `ui/panels`, `strategy`, `dialogs`, `plans`, `gis`, `files`, `i18n` | Wording, both languages, wrong input | F-21, F-25, F-29 |

## Observations that are not defects

- The source is written in long lines. This keeps the bundle and the files small, but makes a line number a coarse address. A reviewer should search for the function name.
- The planner is one file of about 530 lines. Splitting it now would be a risk without a benefit for the user.
- The worker and the page run the same code, so there is no second implementation that could differ.
- `core/timing.ts` repeats some checks of the planner **on purpose**. It shares no formula with it, so that an error in one is found by the other.

## Security and privacy

- The only network requests are the chosen basemap, layers that the user added, and online heights on request. A browser test checks this.
- All text from files is inserted as text, never as HTML. Tile addresses are limited to `http` and `https`.
- Project files are read field by field; unknown and damaged values are refused with a reason.
- No key, account or personal data is in the repository or the package. All examples lie in open sea.

## What a review cannot show

How Litchi reads the file, how the aircraft flies it, how fast the gimbal settles, and how much energy it needs. See [OWNER_VALIDATION_HE.md](../field-tests/OWNER_VALIDATION_HE.md).
