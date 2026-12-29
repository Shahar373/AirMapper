# Feature matrix of v1.0.0-RC1

"Tested" means automatic tests of the software. **No feature has been verified in flight.** Execution evidence is in the [Smart 3D capability matrix](SMART3D_CAPABILITY_MATRIX.md).

| Feature | v0.5 | v0.9 | RC1 | Tested by |
|---|---|---|---|---|
| Runs from `file://`, offline, Hebrew and English | yes | yes | same | Browser, 3 configurations |
| Nadir, double, fixed oblique, sparse cross oblique, manual | yes | yes | same | Unit, browser |
| Corridor with own centreline, fixed or variable width | polygon only | yes | same | Unit, browser |
| Alternating lines, selective oblique, adaptive hybrid | – | yes | same | Unit, browser |
| Alternating, triple and custom pitch in one pass | – | yes, experimental | same | Unit, browser |
| Stop with several angles | – | yes | same | Unit, browser |
| Circular, multi-level and polygon orbit | – | yes, continuous is experimental | same | Unit, browser |
| Facade, roof, whole structure | – | yes | same | Unit, browser |
| Settings per region and building, optimised order | – | yes | same | Unit, browser |
| Overlap and GSD per camera angle | – | yes | same, limits solved together and explained | Unit, browser |
| Terrain from GeoTIFF or online, six altitude modes | – | yes | same | Unit, browser; online by hand |
| Terrain checked between waypoints and in transits | – | yes | same, gaps of the surface model reported | Unit |
| Elevation profile, chart and table | – | yes | same | Browser |
| Static 3D view with camera frustum | – | yes | same | Browser |
| Coverage, count, overlap, GSD, angles, oblique, occlusion, facade, clearance, shadow layers | coverage numbers | yes | same | Unit, browser |
| Local orthophoto, XYZ, WMS, WMTS, connection test | XYZ | yes | same | Unit, browser; online by hand |
| Sun position, shadow, comparison of times | – | yes | same | Unit against published values, browser |
| Eco, Balanced, Quality, Max | yes | yes, more strategies | same | Unit, browser |
| What limits the mission, split into flights | – | yes | same | Unit, browser |
| Battery verdict: feasible, infeasible, unknown | two | three | same | Unit, browser |
| Calibration | one flight | list of flights | list, weighted by how similar each flight is | Unit, browser |
| Emergency return analysis | – | yes | same | Unit |
| Litchi CSV export, import, manual settings | yes | yes, complete list | same, rounded values checked, unconfirmed behaviour listed, import losses reported | Unit, golden files, browser. **Not imported into Litchi** |
| Wall suitability, separate from visibility | – | – | yes | Unit, browser |
| Execution complexity | – | – | yes, heuristic | Unit |
| Background calculation with progress and stop | – | comparison only | everything | Browser |
| Independent check of the finished route for time, blur and gimbal | – | – | yes | Unit, 1,500 random missions |
| Demo projects with a synthetic site | – | – | three | Browser |
| Hebrew field guide with forms, import checklist | – | – | yes | Read through; not used in the field |
| Field-test log T01-T10 | – | yes | same | Browser |
| Opens files of earlier versions | – | v0.5 | v0.5 and v0.9 | Unit, browser |

## Not included, by decision

Flight animation, simulator, standalone calculator, image processing, WebODM processing, direct aircraft control, other aircraft, vertical datum conversion.
