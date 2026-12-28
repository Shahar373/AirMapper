# Recommended architecture

**Status: implemented in `app/` up to Phase 3 (v0.9).** The sections after "Changes in v0.9" are the Phase 1 proposal, kept for the reasons behind the decisions. Evidence for the browser rules: `../research/BROWSER_FEASIBILITY.md`.

## As built in v0.5

| Path | Content |
|---|---|
| `app/src/core/` | Pure planning engine: geometry, camera, heights, planner, avoidance, execution prediction, energy, coverage, validation, alternatives, editing |
| `app/src/litchi/` | The only code that knows Litchi fields: schema, export with loss report, import |
| `app/src/io/` | CSV text, project file, KML/KMZ/GeoJSON, coordinates |
| `app/src/ui/`, `app/src/i18n.ts` | Panels, map, drawing, dialogs, both languages |
| `app/scripts/` | Build, examples, ZIP, browser tests, screenshots, strategy study |

Differences from the proposal: planning runs on the main thread, because a mission of 6,080 photos takes about 0.6-0.7 s to plan and analyse in Node; only the MapLibre worker uses a Blob. A basic coverage analysis (positions per cell and wall directions, flat ground, no occlusion) was added in Phase 2. Overlays are drawn on one canvas above the map, so they also work without a basemap.

## Changes in v0.9

| Part | Content |
|---|---|
| `core/terrain.ts`, `elevation.ts`, `follow.ts` | Grids that keep missing cells, ground and surface below any point, straight pieces inside a height band |
| `core/pattern.ts`, `smart3d.ts` | Pitch cycles, gimbal speed and blur, evaluation per angle, evidence states, the strategy table |
| `core/structures.ts`, `strokes.ts`, `visibility.ts` | Rings, facades and roofs; the shared vocabulary of the route generator; occlusion |
| `core/returns.ts`, `calibration.ts`, `feasibility.ts` | Emergency return, flight records, three-state verdict |
| `core/optimize.ts`, `sun.ts` | Limiting factors, splitting, sun position and shadows |
| `io/raster.ts`, `io/online.ts` | GeoTIFF, online heights, tile services and their error messages |
| `ui/worker.ts`, `background.ts` | Comparison, limits and splitting run in a worker that starts from a Blob, so the page stays usable |
| `ui/view3d.ts` | Static 3D on a 2D canvas. Three.js and MapLibre terrain were not needed: this view also works without a graphics card and without a network |

Decisions:

- **One generator.** Every strategy becomes passes of lines or chains of camera poses. Barriers, corners, terrain and export are handled in one place for all of them.
- **The export is predicted, not trusted.** The photos that Litchi would take are derived from the file and compared with the plan.
- **Evidence is data.** `STRATEGIES` and the owner's field-test log decide what is shown as experimental. The document matrix is generated from the same table.
- **Terrain grids are stored in the project** (at most 512 cells per side), so a mission stays checkable offline.

## Shape

One static folder: `index.html`, one classic script, one stylesheet, licence text. TypeScript source, bundled by esbuild to a single IIFE. No UI framework, backend or service worker.

```
UI (he/en, map, panels)
   |  commands
Project store (undo/redo, autosave) ---- project file (.airmapper.json)
   |
Planning core: pure TypeScript, no DOM, SI units
   geometry | camera | patterns | energy | route | validation
   |
Mission model: poses, capture events, segments, requirements
   |
Execution profile "MA2 + Litchi Android" ---- capability table
   |
Litchi adapter: CSV export, CSV import, checklist, loss report
```

## Modules

| Module | Responsibility | Phase |
|---|---|---|
| `core/geo` | CRS, local ENU, polygons, clipping adapter | 2 |
| `core/camera` | Intrinsics, GSD, footprint, overlap, speed limits | 2 |
| `core/patterns` | 2D Grid, Double Grid, manual; later Smart 3D, orbit, facade, corridor | 2, 3 |
| `core/energy` | Power curve, budget, uncertainty, calibration | 2, 4 |
| `core/route` | Exhaustive basic search; later regions and view selection | 2, 3 |
| `core/validate` | Hard constraints and explanations | 2 |
| `core/terrain` | DEM sampling, clearance, heights | 3 |
| `core/coverage` | Visibility, heatmaps, angular diversity | 3 |
| `litchi` | Import, export, capability checks, checklist | 2 |
| `project` | File format, migrations, autosave | 2 |
| `map` | MapLibre layers and editing tools | 2 |
| `ui` | Panels, i18n, RTL | 2 |

The core has no browser dependency, so Node tests cover it. Heavy work runs in a Blob worker using the same code.

## Main decisions

| Decision | Reason | Rejected |
|---|---|---|
| Classic IIFE bundle | Modules are blocked from `file://` | ES modules, split chunks |
| MapLibre for 2D and basic 3D | One renderer for vector tiles, terrain and extrusions | Leaflet with a separate 3D engine |
| Three.js only if needed in Phase 3 | Fewer dependencies | Three.js from the start |
| No UI framework | Small set of panels; simple build | React and similar. Reconsider if panel state becomes hard to manage |
| Project file is the master copy | Browser storage can be cleared; Hub export loses data | Database or cloud |
| Local ENU metres in the core | Correct distances and simple geometry | Web Mercator maths |
| Capability table as data | Field tests change data, not planner code | Conditions scattered through the exporter |

## Non-functional targets (proposed, not measured)

- Editing response below 100 ms for a mission of 500 photos.
- Phase 2 bundle below 3 MB.
- Full operation without network, apart from the base map and online terrain.

## Risks to settle early in Phase 2

1. Chrome and Edge on Windows from `file://`.
2. Drawing and dragging many waypoints smoothly in MapLibre.
3. MapLibre terrain from a locally imported DEM (Phase 3, but worth an early spike).
4. A real CSV import into the owner's Litchi Hub account.

## Test strategy

Unit tests for the core with the reference values in `PHOTOGRAMMETRY_MODEL.md`; CSV round-trip tests; Playwright runs that open the built `index.html` through `file://`; screenshots in both languages. Physical results are kept apart from software tests.
