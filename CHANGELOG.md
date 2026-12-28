# Changelog

## 0.5.0: Phase 2, Core Application

- Application that runs from `index.html` through `file://`, in Hebrew and English, dark and light.
- Drawing: polygon, rectangle, circle, corridor, holes, No Capture, No Fly, obstacles, takeoff, POI, waypoints, measuring. KML, KMZ and GeoJSON import. WGS 84, UTM and Israeli TM coordinate entry.
- Missions: Nadir Grid, Double Grid, Fixed Oblique Grid, Nadir Grid with Sparse Cross Oblique Lines, Manual.
- Waypoint editing for single waypoints and groups, actions, undo and redo.
- Energy range with one reserve, calibration from a flight, and Eco, Balanced, Quality and Max alternatives.
- Litchi CSV export with checks, execution preview, manual settings and capability table. CSV import with diagnostics.
- Versioned project file, draft recovery, offline planning.
- Hebrew guide, examples in open sea, ZIP package, browser tests of the ZIP, GitHub Actions.

### Fixed during browser testing
- Planning around a circular obstacle took up to 9 seconds; it now takes about 20 ms.
- A drag longer than 1.2 seconds was split into several undo steps.
- Large missions panned slowly on computers without a graphics card.
- The drawing panel covered part of the map, and part of the route could open behind the side panels.

### Corrections to Phase 1
- Distinct strategies now use real routes instead of one shared formula. The old model stays as a baseline.
- Stop-and-capture energy counts each leg, stop, delay and transit once.
- "Alternating pitch saves little battery" became a scenario-dependent hypothesis, studied in `docs/research/STRATEGY_STUDY.md`.
- Alternating schedules from 1:1 to 4:1 use the real same-angle spacing. Export of these schedules stays in Phase 3.
- Heights carry their reference; an unknown height is never treated as 0.

## Phase 1: Research and Feasibility
- Research documents for the aircraft, Litchi, CSV format, Smart 3D, engineering models, energy, routes, GIS and browser.
- Capability matrix, architecture and mission model proposals, field-test plan T01-T10, Hebrew summary.
- Research prototypes: reference models and a `file://` browser test.
- Litchi field-test CSV generator and templates without locations.

### Foundation
- Requirements, rules and four-phase roadmap.
