# AirMapper

A free, local, browser-based photogrammetry mission planner for the DJI Mavic Air 2, flown with Litchi for DJI Drones on Android.

**Status: Phase 3 of 4, version 0.9.0, waiting for review.** No aircraft test has been done. Compatibility with Litchi is based on documentation, and battery estimates are not calibrated.

## Use it

1. Download [`release/AirMapper-v0.9.0.zip`](release/AirMapper-v0.9.0.zip) and extract it.
2. Double-click `index.html` in current Chrome or Edge.
3. Read `README_HE.html` in the same folder (Hebrew quick start), then `GUIDE_HE.html` (advanced guide).

![A building mission in the 3D view](docs/screenshots/16-3d-building.png)

The previous version stays available: [`AirMapper-v0.5.0.zip`](release/AirMapper-v0.5.0.zip).

More pictures: [`docs/screenshots`](docs/screenshots).

| Start here | |
|---|---|
| [Hebrew summary](docs/RESEARCH_SUMMARY_HE.md) | סיכום המחקר בעברית |
| [Project state](PROJECT_STATE.md) | What is done, unverified and next |
| [Capability matrix](docs/research/CAPABILITY_MATRIX.md) | What the aircraft and Litchi can do together |
| [Architecture](docs/architecture/ARCHITECTURE.md) | Modules and decisions |
| [Field-test plan](docs/field-tests/FIELD_TEST_PLAN.md) | T01-T10 |
| [Roadmap](ROADMAP.md), [Changelog](CHANGELOG.md), [Development rules](CLAUDE.md) | |

## Guides

[Advanced mapping](docs/guides/ADVANCED_MAPPING.md) · [Terrain and GIS](docs/guides/TERRAIN_AND_GIS.md) · [Battery calibration](docs/guides/BATTERY_CALIBRATION.md) · [Litchi export](docs/guides/LITCHI_EXPORT.md) · [Migration from v0.5](docs/guides/MIGRATION.md) · [Feature matrix](docs/FEATURE_MATRIX.md) · [Smart 3D capability matrix](docs/SMART3D_CAPABILITY_MATRIX.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) · [Test results](docs/TEST_RESULTS.md) · [Performance](docs/PERFORMANCE.md) · [Review findings](docs/REVIEW_PHASE2_FINDINGS.md)

## Research documents

[Aircraft](docs/research/AIR2_CAPABILITIES.md) · [Litchi](docs/research/LITCHI_CAPABILITIES.md) · [Litchi CSV](docs/research/LITCHI_CSV_SPEC.md) · [Smart 3D](docs/research/SMART3D_RESEARCH.md) · [Engineering models](docs/research/PHOTOGRAMMETRY_MODEL.md) · [Energy](docs/research/ENERGY_MODEL.md) · [Route optimisation](docs/research/ROUTE_OPTIMIZATION.md) · [Maps and terrain](docs/research/GIS_SOURCES.md) · [Browser](docs/research/BROWSER_FEASIBILITY.md) · [Strategy study](docs/research/STRATEGY_STUDY.md) · [Sources](docs/research/SOURCES.md)

## Development

Commands are in [CLAUDE.md](CLAUDE.md#commands). The user needs none of them.

DJI, Mavic and Litchi are trademarks of their owners. This project is not affiliated with them.
