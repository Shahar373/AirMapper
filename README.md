# AirMapper

A free, local, browser-based photogrammetry mission planner for the DJI Mavic Air 2, flown with Litchi for DJI Drones on Android.

**Status: Phase 4 of 4, version 1.0.0-RC1, a release candidate waiting for review.** No aircraft test has been done. Compatibility with Litchi is based on documentation, and battery estimates are not calibrated.

## Use it

1. Download [`release/AirMapper-v1.0.0-RC1.zip`](release/AirMapper-v1.0.0-RC1.zip) and extract it.
2. Double-click `index.html` in current Chrome or Edge.
3. Read `README_HE.html` in the same folder (Hebrew quick start), then `GUIDE_HE.html` (advanced guide). Before the first real mission: `LITCHI_CHECKLIST_HE.html` and `FIELD_VALIDATION_HE.html`.

![A building mission in the 3D view](docs/screenshots/16-3d-building.png)

Earlier versions stay available: [`AirMapper-v0.9.0.zip`](release/AirMapper-v0.9.0.zip), [`AirMapper-v0.5.0.zip`](release/AirMapper-v0.5.0.zip).

More pictures: [`docs/screenshots`](docs/screenshots).

| Start here | |
|---|---|
| [Hebrew summary](docs/RESEARCH_SUMMARY_HE.md) | סיכום המחקר בעברית |
| [Project state](PROJECT_STATE.md) | What is done, unverified and next |
| [Capability matrix](docs/research/CAPABILITY_MATRIX.md) | What the aircraft and Litchi can do together |
| [Architecture](docs/architecture/ARCHITECTURE.md) | Modules and decisions |
| [Release notes](docs/releases/V1_RC1.md) | What changed in RC1 |
| [Phase 4 findings](docs/reviews/PHASE4_FINDINGS.md) | Every defect with cause, fix and evidence |
| [מדריך אימות בשטח](docs/field-tests/OWNER_VALIDATION_HE.md) | Field tests for the owner, with forms (Hebrew) |
| [Field-test plan](docs/field-tests/FIELD_TEST_PLAN.md) | T01-T10 |
| [Roadmap](ROADMAP.md), [Changelog](CHANGELOG.md), [Development rules](CLAUDE.md) | |

## Guides

[Advanced mapping](docs/guides/ADVANCED_MAPPING.md) · [Terrain and GIS](docs/guides/TERRAIN_AND_GIS.md) · [Battery calibration](docs/guides/BATTERY_CALIBRATION.md) · [Litchi export](docs/guides/LITCHI_EXPORT.md) · [Migration](docs/guides/MIGRATION.md) · [Feature matrix](docs/FEATURE_MATRIX.md) · [Smart 3D capability matrix](docs/SMART3D_CAPABILITY_MATRIX.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) · [Test results](docs/TEST_RESULTS.md) · [Performance](docs/PERFORMANCE.md) · [Review findings of v0.5](docs/REVIEW_PHASE2_FINDINGS.md)

## Phase 4 review

[Code review](docs/reviews/PHASE4_CODE_REVIEW.md) · [Findings](docs/reviews/PHASE4_FINDINGS.md) · [Regression results](docs/reviews/PHASE4_REGRESSION_RESULTS.md) · [Litchi export audit](docs/reviews/LITCHI_EXPORT_AUDIT.md) · [Import checklist (Hebrew)](docs/field-tests/LITCHI_IMPORT_CHECKLIST_HE.md)

## Research documents

[Aircraft](docs/research/AIR2_CAPABILITIES.md) · [Litchi](docs/research/LITCHI_CAPABILITIES.md) · [Litchi CSV](docs/research/LITCHI_CSV_SPEC.md) · [Smart 3D](docs/research/SMART3D_RESEARCH.md) · [Engineering models](docs/research/PHOTOGRAMMETRY_MODEL.md) · [Energy](docs/research/ENERGY_MODEL.md) · [Route optimisation](docs/research/ROUTE_OPTIMIZATION.md) · [Maps and terrain](docs/research/GIS_SOURCES.md) · [Browser](docs/research/BROWSER_FEASIBILITY.md) · [Strategy study](docs/research/STRATEGY_STUDY.md) · **[Final Smart 3D study](docs/research/SMART3D_FINAL_STUDY.md)** · [Sources](docs/research/SOURCES.md)

## Development

Commands are in [CLAUDE.md](CLAUDE.md#commands). The user needs none of them.

DJI, Mavic and Litchi are trademarks of their owners. This project is not affiliated with them.
