# Performance

Measured by `app/scripts/perf.mjs` on the built app, opened through `file://`, without a network. Machine: 4 × Intel(R) Xeon(R) Processor @ 2.30GHz, Chromium 159.0.8154.112, **no graphics card** (software rendering). A normal desktop computer with a graphics card draws the map much faster, but this was not measured on the owner's computer.

"Added" values are the difference from an empty map on the same machine. The limit is the value the project aims for, not a promise.

| Measurement | Result | Limit | Within |
|---|---:|---:|---|
| Open the app until the map is ready | 351 ms | 5000 ms | yes |
| Empty map, one frame while panning | 40 ms | reference |  |
| Plan 6 ha, nadir | 138 ms | 1000 ms | yes |
| Plan 6 ha, double | 232 ms | 1000 ms | yes |
| Plan 6 ha, altpitch | 300 ms | 1500 ms | yes |
| Plan 6 ha, multiangle | 193 ms | 1500 ms | yes |
| Plan adaptive hybrid example | 219 ms | 1500 ms | yes |
| Plan building example | 294 ms | 1500 ms | yes |
| Plan 64 ha, double grid | 356 ms | 3000 ms | yes |
| Panning with 5621 photos, added per frame | 28 ms | 200 ms | yes |
| Change the height, 64 ha: full result | 401 ms | 2000 ms | yes |
| Longest pause of the page during that change | 88 ms | 400 ms | yes |
| 81 ha, alternating pitch, 13129 waypoints: full result | 1465 ms | 5000 ms | yes |
| Longest pause of the page meanwhile, 81 ha | 259 ms | 700 ms | yes |
| Extreme: 81 ha, triple pitch, 19510 waypoints: full result | 2381 ms | 15000 ms | yes |
| Longest pause of the page meanwhile, extreme | 330 ms | 1200 ms | yes |
| Switch on layer count, 5621 photos | 51 ms | 1000 ms | yes |
| Switch on layer clearance, 5621 photos | 57 ms | 1000 ms | yes |
| Panning with two layers, added per frame | 35 ms | 250 ms | yes |
| Compare alternatives, 64 ha, in the background | 2381 ms | 30000 ms | yes |
| Longest pause of the page meanwhile | 49 ms | 1000 ms | yes |
| Import a 16-megapixel, 64 MB GeoTIFF | 792 ms | 15000 ms | yes |
| Plan terrain-following example | 246 ms | 1500 ms | yes |
| Open the 3D view with terrain | 37 ms | 1000 ms | yes |
| One 3D redraw while turning | 21 ms | 200 ms | yes |
| JavaScript memory at the end | 131 MB | 500 MB | yes |
