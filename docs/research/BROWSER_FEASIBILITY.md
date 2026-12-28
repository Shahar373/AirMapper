# Browser feasibility from `file://`

**Answer: yes, on current evidence.** Every building block the application needs worked from a page opened through `file://` in real Chromium 159 on Linux, headless. The application itself does not exist yet, and **Chrome and Edge on Windows have not been tested**. The procedure is at the end.

## Test results

| Capability | Result |
|---|---|
| Bundled classic script (IIFE) | Works |
| `<script type="module" src>` | **Blocked** by CORS |
| `fetch()` of a file beside the page | **Blocked** |
| Worker from a file beside the page | **Blocked** |
| Worker from a Blob URL with inlined code | Works |
| localStorage and IndexedDB | Work and survive a page reload; a browser restart was not tested |
| Secure context | `isSecureContext` is true |
| `showSaveFilePicker` | Present; the dialog itself was not tested |
| File input and Blob download | Work, including Hebrew text |
| WebGL 2 with Three.js | Works; 2000 instanced markers, first frame about 15 ms on the test machine |
| MapLibre GL 6 with an inline style | Works, also with the network off |
| MapLibre with OpenFreeMap | Works; about 1 s to idle |
| Leaflet | Works |
| GeoTIFF from a local file, 3600 x 3600 | A 1024 x 1024 window read in 0.26 s |
| Polygon clipping: 600 vertices minus 40 zones | About 15 ms in a worker |
| Proj4 to EPSG:2039 and EPSG:32636 | Works; round trip error below 1e-9 deg |
| Reading elevation tile pixels | Works (server sends CORS) |
| Municipal GeoJSON query | Works |
| OSM standard tile | HTTP 200, but the picture says "Access blocked" |
| Copernicus file from S3 | Blocked, no CORS header; import it locally |
| Overpass | Failed in this network; unverified |

With the network off, these were rerun and still worked: script, storage, Blob worker, clipping, Proj4, Three.js, MapLibre and Leaflet. GeoTIFF import and download were tested only with the network on; they use no network.

Raw results and screenshots: `prototypes/file-protocol/results/`.

## Rules that follow

1. One IIFE bundle. No runtime `import`, and no local JSON, SVG or font requests. Assets go into the bundle.
2. Workers are bundled to text and started from Blob URLs. MapLibre 6 ships only as ES modules with a separate worker, so the build must bundle that worker and call `setWorkerUrl(blobUrl)`. The prototype does this.
3. Remote data needs `Access-Control-Allow-Origin` of `*` or `null`. Otherwise the user downloads the file and imports it.
4. **Project files are the master copy.** Browser storage is only for autosave and recovery. It can be cleared, and may be shared with other local HTML files.
5. No service worker. The app is already local; map tiles are not guaranteed offline.
6. HTTP 200 does not prove that a tile is valid. Each source needs a visual check at release.
7. Hebrew text with numbers and units needs isolation. In the prototype "3.6 m/s" inside Hebrew displayed as "m/s 3.6" until it was isolated with Unicode isolates.
8. MapLibre text labels load glyphs from the style's server. Offline labels should be HTML markers.

## Libraries

"Tested" means it ran in the prototype.

| Library | Version | Licence | Tested | Decision |
|---|---|---|---|---|
| esbuild | 0.28.2 | MIT | Yes | **Use**, development only |
| TypeScript | Current at Phase 2 | Apache-2.0 | No | **Use**, development only |
| MapLibre GL JS | 6.23.1 | BSD-3-Clause | Yes | **Use** for the map; its terrain and extruded buildings still need a test |
| Proj4js | 2.23.1 | MIT | Yes | **Use** |
| polygon-clipping | 0.15.7 | MIT | Yes | **Use**, behind an adapter |
| geotiff.js | 3.0.5 | MIT | Yes | **Phase 3** |
| Three.js | 0.188.0 | MIT | Yes | **Phase 3**, only if MapLibre custom layers are not enough for frustums |
| Leaflet | 1.9.4 | BSD-2-Clause | Yes | Not needed; no built-in 3D or vector tiles |
| Turf | 7.5.1 | MIT | No | Not needed; local ENU geometry is simpler and metric |
| PapaParse | 5.7.2 | MIT | No | Not needed for numeric CSV; reconsider if quoted text appears |
| clipper-lib | 6.4.2 | BSL | No | Alternative if offsetting is needed |
| SunCalc | 2.1.4 | BSD-style | No | Not needed; a short solar model already exists |

The prototype bundle holds MapLibre, Leaflet, Three.js, geotiff.js, Proj4js and polygon-clipping: 2.7 MB of script and 87 kB of CSS.

## Security

- Imported files are data: parse, validate ranges, insert text with `textContent`.
- No secrets or API keys are stored in the app.
- The only network traffic is to map sources the user can see and switch off.
- Bundle versions are pinned and licences are shipped in a text file.

## Procedure for Windows, Chrome and Edge

1. On GitHub choose `development`, then Code, Download ZIP. Extract the ZIP; do not open files inside it.
2. Double-click `prototypes/file-protocol/dist/index.html`. The address bar must show a local file, not `http`.
3. Wait until the table stops growing. Four rows are *expected* to say `fail`: module script, `fetch()` of a sibling, sibling worker, and the Copernicus file.
4. Every other row should say `pass` or `info`. Overpass may do either; note it.
5. Press "Run again". Both storage rows must show a value of 1 or more. Close the browser, reopen the file and check again.
6. Press "Download test CSV" and open it. Check the Hebrew word.
7. Switch to Hebrew. Check the direction and the two "3.6 m/s" samples.
8. Import any GeoTIFF.
9. Turn off the network and reload with `?offline` at the end of the address.
10. Repeat in the other browser. Record browser version, Windows version and screenshots.
