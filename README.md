# AirMapper

A free, local, browser-based photogrammetry mission planner for the DJI Mavic Air 2, flown with Litchi for DJI Drones on Android.

**Status: Phase 1 of 4, research and feasibility, is complete and waiting for review. There is no application to use yet.** No aircraft test has been done, and nothing here is a ready-to-fly mission.

| Start here | |
|---|---|
| [Hebrew summary](docs/RESEARCH_SUMMARY_HE.md) | סיכום המחקר בעברית |
| [Project state](PROJECT_STATE.md) | What is done, unverified and next |
| [Capability matrix](docs/research/CAPABILITY_MATRIX.md) | What the aircraft and Litchi can do together |
| [Architecture](docs/architecture/ARCHITECTURE.md) | Proposal for Phase 2 |
| [Field-test plan](docs/field-tests/FIELD_TEST_PLAN.md) | T01-T10 |
| [Roadmap](ROADMAP.md), [Changelog](CHANGELOG.md), [Development rules](CLAUDE.md) | |

## Research documents

[Aircraft](docs/research/AIR2_CAPABILITIES.md) · [Litchi](docs/research/LITCHI_CAPABILITIES.md) · [Litchi CSV](docs/research/LITCHI_CSV_SPEC.md) · [Smart 3D](docs/research/SMART3D_RESEARCH.md) · [Engineering models](docs/research/PHOTOGRAMMETRY_MODEL.md) · [Energy](docs/research/ENERGY_MODEL.md) · [Route optimisation](docs/research/ROUTE_OPTIMIZATION.md) · [Maps and terrain](docs/research/GIS_SOURCES.md) · [Browser](docs/research/BROWSER_FEASIBILITY.md) · [Sources](docs/research/SOURCES.md)

## Run the research checks

```bash
node --test prototypes/reference-models/*.test.mjs fixtures/litchi/*.test.mjs
```

DJI, Mavic and Litchi are trademarks of their owners. This project is not affiliated with them.
