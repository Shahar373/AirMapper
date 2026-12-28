# Maps, terrain and buildings for Israel

**v0.9:** Mapterhorn heights, EOX XYZ and WMTS and a public WMS were tested in the finished application from `file://`. See `../guides/TERRAIN_AND_GIS.md` for use and for the state of high-resolution imagery of Israel.

Tests were made on 2026-12-28. "Browser" means loaded from the `file://` prototype in Chromium. "Probe" means a command-line request with origin `null` that returned data and an accepting CORS header. **Technical access is not a licence.** Update frequency is listed only where a source stated it; otherwise it is unknown.

## Base maps and imagery

| Source | Coverage and resolution | Licence and attribution | Key, cost | `file://` | Decision |
|---|---|---|---|---|---|
| **OpenFreeMap** vector | World, OSM data | OSM ODbL, attribution required. User-started offline download allowed up to 3000 tiles or 50 MB. Integrators must be 18 or over | None, free | **Browser: works** | **Default map** |
| OSM standard tiles | World | Policy requires a valid Referer and forbids bulk or offline use (GIS-1) | None, free | **Browser: blocked.** HTTP 200 with an "Access blocked" picture | Do not use |
| OpenTopoMap, CARTO light, Israel Hiking Map | World / Israel | Separate terms, not reviewed | None used | Probe: works | Not planned |
| Esri World Imagery | Real image returned at zoom 19 at the tested tile | Terms summary expects an ArcGIS subscription and forbids harvesting | None used | Probe: works | Not bundled |
| EOX Sentinel-2 cloudless 2020 | World, 10 m | Licence page not retrieved; believed non-commercial for recent years | None used | Probe: works | Too coarse |
| Petah Tikva orthophoto 2022 | City; also returned imagery at two Givat Shmuel test points. To zoom 19 | **No licence stated.** Tile export disabled | None used | Probe: works | Optional, only after permission |
| Petah Tikva orthophoto 2021 | City, to zoom 20 | **No licence stated** | None used | Probe: works | Same |
| Petah Tikva orthophoto 2026 | City extent, tiles in EPSG:2039 | **No licence stated** | None used | Does not fit Web Mercator maps directly | Not planned |
| GovMap, Survey of Israel | National | Terms not retrieved | Unknown | Not tested | Unresolved |
| **User's own orthophoto** (GeoTIFF from ODM) | Any | Owner's data | Free | GeoTIFF reading tested; display not built | **Best option**; Phase 3 |

Zoom 19 is about 0.25 m per pixel at 32 N and zoom 20 about 0.13 m. That is the tile grid, not proof of real image detail.

**Action for Shahar:** ask the Petah Tikva GIS department for written permission for personal use of the orthophoto and building layers.

OpenFreeMap says it identifies web apps by Referer, which `file://` pages do not send. It worked in the test, but the provider could change that. AirMapper should keep the map source configurable and stay usable with no base map.

## Elevation

| Source | Type | Grid | Vertical datum | Licence | `file://` | Decision |
|---|---|---|---|---|---|---|
| **GEM-15 v1.1** (Google) | DSM **and DTM** | 15 m | EGM2008 in the v1.1 band table; other catalogue text says EGM96. **Conflict**: check file metadata | CC BY 4.0, "This dataset is produced by Google" | Not tested; coverage of the area not checked | Preferred local file |
| Copernicus GLO-30 | DSM | 30 m | EGM2008 | Free with attribution | Browser: remote file blocked, **local import works** | Fallback local file |
| AWS Terrain Tiles | Mixed sources | Depends on source; not determined for Israel | Mixed | Per-source attribution | **Browser: works** | Online preview only |
| Petah Tikva contours | Contours, 0.5 m steps in the sample | Vector | Not stated | **None stated** | Query works from the command line | After permission |
| Survey of Israel DTM | DTM | 5 m and 25 m products reported by secondary sources | Not checked | No open download found | - | Not available |
| Open-Meteo elevation | Elevation API | Not checked | Not checked | Usage limits | Daily limit hit in the test | Do not use |

One secondary source gives RMSE against lidar of 2.2 m for the GEM-15 DTM and 4.6 m for GLO-30 as terrain (GIS-7). GEM-15's catalogue also describes regional offsets of several metres. Do not expect any of these to show wires, cranes or new buildings.

## Buildings

| Source | Content | Licence | Access | Decision |
|---|---|---|---|---|
| OSM buildings in OpenFreeMap | Footprints; height completeness in Israel not checked | ODbL | Tiles work; building layer not checked | Default display |
| Overpass API | OSM objects | ODbL | **Unverified**; failed from the test network | Optional |
| Petah Tikva buildings | 15,476 polygons; 15,415 with height above 0; floors and ground elevation | **None stated** | Browser: GeoJSON query works | Promising, after permission |
| GlobalBuildingAtlas | Global footprints and modelled heights | Heights CC BY-NC 4.0, polygons ODbL | Not downloaded | Optional local import |
| Manual drawing | Polygon and height | Owner's data | Local | **Required fallback** |

The municipal heights range from -3 to 120 m, so invalid values exist. Zero, negative or missing height must become *unknown*, and the user must supply a value. Height accuracy was not checked.

data.gov.il had no suitable elevation, orthophoto or building-height dataset in the searches made.

## File formats

GeoJSON, KML/KMZ and GeoTIFF can be read locally. Only GeoTIFF was tested. GeoJSON is assumed WGS 84 unless stated. GeoTIFFs need a known CRS; without one AirMapper asks instead of guessing. KMZ needs a small unzip step.

## Height handling

| Term | Meaning |
|---|---|
| Ellipsoidal | Height above WGS 84, raw GNSS |
| Orthometric | Height above a geoid, "above sea level" |
| AGL | Height above local ground |
| Relative | Height above take-off; the value Litchi uses |

`Litchi altitude = AGL + ground(waypoint) - ground(take-off)`, both from one dataset.

- **Missing data** blocks terrain-following export for affected waypoints. It never becomes 0.
- **Interpolation** is bilinear for display. Clearance uses the *highest* cell within the horizontal error radius.
- **DSM or DTM:** a DTM gives ground height, a DSM gives obstacle hints. Following a DSM climbs over trees and roofs.
- **Clearance** is shown with an error allowance, proposed at 10 m or more and configurable. It always needs visual confirmation on site.
- Legs between waypoints are sampled too, not only the waypoints.

## Regulation

A secondary English summary (REG-1) lists, for recreational flying in Israel: 50 m maximum height above ground, line of sight up to 500 m, registration and licence above 250 g, distance limits from people and built-up areas, 2 km from airports, and no night flight. Another guide gave a different building distance.

**This is not legal advice and was not checked against the official text.** The owner must check the Civil Aviation Authority rules, the current airspace map and the need for permission. Petah Tikva and Givat Shmuel are dense urban areas, so the distance rules alone may exclude many sites there.

Product effect: the default height limit is 50 m, editable, with a warning. At 50 m, 12 MP nadir GSD is 1.8 cm.
