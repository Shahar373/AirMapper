# Changelog

## 1.0.0-RC1: Phase 4, Engineering Validation and Hardening

Release candidate. Nothing has been flown. Every correction with cause and evidence: `docs/reviews/PHASE4_FINDINGS.md`.

### Corrected
- F-07: spacing, speed, interval, blur and gimbal limits are solved together and checked again in the finished route.
- F-09: visibility of a wall and suitability for reconstruction are separate.
- F-11: calibration flights count by how similar they are to the mission.
- Hold mode leaves time to settle. Lines are judged with their own speed. Terrain splits keep the interval.
- The exporter checks rounded values. Lost overlap from a manual speed is an error.
- Relief from all terrain layers. Gaps in the surface model are reported.
- Lines cut by a barrier end outside its clearance. No legs too short for Litchi and no photos too close in time where legs join.
- CSV import reports a missing POI, a rotation direction and a missing height column.
- Cancelled imports stay cancelled, and stale results never replace new ones.
- Adaptive hybrid aims at walls that are photographed well.

### Added
- F-08: execution complexity, with the basis of every reason.
- F-10: calculation in the background with progress and stop.
- Pass table explains the speed. Export lists what is not confirmed in flight.
- Three demo projects, a Hebrew field guide with forms, an import checklist.
- Final Smart 3D study, golden CSV files, 1,500 stress missions, recorded failures as regression seeds.

### Changed
- The method list starts with the common methods.
- F-06: the wording about alternating pitch, see the correction under 0.9.0.

## 0.9.0: Phase 3, Advanced Mapping and Optimization

### Corrected after the review of v0.5
- F-01: no take-off point means an unknown battery verdict, never a green one.
- F-02: height limits are checked against the ground below every waypoint and leg.
- F-03: the whole swept area of a curved turn is checked, with a horizontal uncertainty.
- F-04: the planned way back and an emergency return are separate.
- F-05: several calibration flights; one flight never lowers the safety margin.

### Added
- Terrain: GeoTIFF import, free online heights, six altitude modes, checks between waypoints, elevation profile.
- Smart 3D: alternating lines, alternating, triple and custom pitch, stop with several angles, selective oblique, adaptive hybrid. Overlap is evaluated per camera angle.
- Structures: circular, multi-level and polygon orbits, facades, roof, whole structure. Corridors with a centreline and variable width.
- Settings per region and building, flight order, transit optimisation.
- Static 3D view, ten analysis layers, sun and shadow.
- Local orthophotos, XYZ, WMS and WMTS layers with a connection test.
- What limits the mission, comparison table, splitting into flights.
- Evidence state per strategy and a log for field tests T01-T10.
- Project format 2. v0.5 projects open; v0.5 cannot open the new files.
- Advanced Hebrew guide, English guides, six new examples, performance measurements.

### Fixed during testing of v0.9
- Legs shorter than Litchi accepts, found with random missions.
- An extra photo at the end of an orbit that a barrier interrupts.

### Result of the strategy study
- In the model, alternating pitch in one pass does not save energy, because the blur from the turning gimbal limits speed. See section 5 of `docs/research/STRATEGY_STUDY.md`.
- **Correction in 1.0.0-RC1 (F-06):** this is true only when the gimbal turns *during* the exposure. Move then hold needs slightly less energy than a double grid, within the uncertainty of the model. Alternating lines need less, with a different result. See `docs/research/SMART3D_FINAL_STUDY.md`.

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
