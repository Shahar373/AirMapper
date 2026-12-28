# Performance

Measured by `app/scripts/perf.mjs` on the built app, opened through `file://`, without a network. Machine: 4 × Intel(R) Xeon(R) Processor @ 2.30GHz, Chromium 159.0.8154.112, **no graphics card** (software rendering). A normal desktop computer with a graphics card draws the map much faster, but this was not measured on the owner's computer.

"Added" values are the difference from an empty map on the same machine. The limit is the value the project aims for, not a promise.

| Measurement | Result | Limit | Within |
|---|---:|---:|---|
| Open the app until the map is ready | 410 ms | 5000 ms | yes |
| Empty map, one frame while panning | 47 ms | reference |  |
| Plan 6 ha, nadir | 196 ms | 1000 ms | yes |
| Plan 6 ha, double | 215 ms | 1000 ms | yes |
| Plan 6 ha, altpitch | 231 ms | 1500 ms | yes |
| Plan 6 ha, multiangle | 230 ms | 1500 ms | yes |
| Plan adaptive hybrid example | 223 ms | 1500 ms | yes |
| Plan building example | 284 ms | 1500 ms | yes |
| Plan 64 ha, double grid | 369 ms | 3000 ms | yes |
| Panning with 5621 photos, added per frame | 30 ms | 200 ms | yes |
| Switch on layer count, 5621 photos | 349 ms | 1000 ms | yes |
| Switch on layer clearance, 5621 photos | 364 ms | 1000 ms | yes |
| Panning with two layers, added per frame | 44 ms | 250 ms | yes |
| Compare alternatives, 64 ha, in the background | 2885 ms | 30000 ms | yes |
| Longest pause of the page meanwhile | 93 ms | 1000 ms | yes |
| Import a 16-megapixel, 64 MB GeoTIFF | 1030 ms | 15000 ms | yes |
| Plan terrain-following example | 935 ms | 1500 ms | yes |
| Open the 3D view with terrain | 61 ms | 1000 ms | yes |
| One 3D redraw while turning | 32 ms | 200 ms | yes |
| JavaScript memory at the end | 123 MB | 500 MB | yes |
