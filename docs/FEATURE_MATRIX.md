# Feature matrix of v0.9.0

"Tested" means automatic tests of the software. **No feature has been verified in flight.** Execution evidence is in the [Smart 3D capability matrix](SMART3D_CAPABILITY_MATRIX.md).

| Feature | v0.5 | v0.9 | Tested by |
|---|---|---|---|
| Runs from `file://`, offline, Hebrew and English | yes | yes | Browser, 3 configurations |
| Nadir, double, fixed oblique, sparse cross oblique, manual | yes | yes | Unit, browser |
| Corridor with own centreline, fixed or variable width | polygon only | yes | Unit, browser |
| Alternating lines, selective oblique, adaptive hybrid | – | yes | Unit, browser |
| Alternating, triple and custom pitch in one pass | – | yes, experimental | Unit, browser |
| Stop with several angles | – | yes | Unit, browser |
| Circular, multi-level and polygon orbit | – | yes, continuous is experimental | Unit, browser |
| Facade, roof, whole structure | – | yes | Unit, browser |
| Settings per region and building, optimised order | – | yes | Unit, browser |
| Overlap and GSD per camera angle | – | yes | Unit |
| Terrain from GeoTIFF or online, six altitude modes | – | yes | Unit, browser; online by hand |
| Terrain checked between waypoints and in transits | – | yes | Unit |
| Elevation profile, chart and table | – | yes | Browser |
| Static 3D view with camera frustum | – | yes | Browser |
| Coverage, count, overlap, GSD, angles, oblique, occlusion, facade, clearance, shadow layers | coverage numbers | yes | Unit, browser |
| Local orthophoto, XYZ, WMS, WMTS, connection test | XYZ | yes | Unit, browser; online by hand |
| Sun position, shadow, comparison of times | – | yes | Unit against published values, browser |
| Eco, Balanced, Quality, Max | yes | yes, more strategies | Unit, browser |
| What limits the mission, split into flights | – | yes | Unit, browser |
| Battery verdict: feasible, infeasible, unknown | two | three | Unit, browser |
| Calibration | one flight | list of flights | Unit, browser |
| Emergency return analysis | – | yes | Unit |
| Litchi CSV export, import, manual settings | yes | yes, complete list | Unit, browser. **Not imported into Litchi** |
| Field-test log T01-T10 | – | yes | Browser |
| Opens files of the previous version | – | v0.5 files | Unit, browser |

## Not included, by decision

Flight animation, simulator, standalone calculator, image processing, WebODM processing, direct aircraft control, other aircraft, vertical datum conversion.
