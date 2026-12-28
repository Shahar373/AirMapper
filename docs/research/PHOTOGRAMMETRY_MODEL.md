# Engineering models

Lengths in metres, angles in degrees unless noted. World axes: x east, y north, z up. Pitch 0 is the horizon and -90 is nadir, as in Litchi. Heading is clockwise from north.

| Section | Status |
|---|---|
| 1-3, 6, 7, 11, 12 and the pose convention in 9 | Implemented and tested in `prototypes/reference-models/` |
| 4 (terrain part), 5 (counting), 8, facade and diversity parts of 9 | **Specified only.** Tests belong to Phases 2 and 3 |

## 1. Camera intrinsics

```
f_mm  = 24 * diag(6.4, 4.8) / diag(36, 24)      = 4.438 mm
f_px  = f_mm / pixel pitch                      = 2773.5 px at 12 MP
FOV   = 2 atan(dimension / (2 f))               = 71.59 H, 56.81 V, 84.06 D
```

**Assumptions:** pinhole, centred principal point, derived 6.4 x 4.8 mm sensor. **Limitations:** lens distortion is ignored. Replace `f_px` with the ODM self-calibration result when available.

## 2. Nadir GSD and footprint

`GSD = h / f_px`; footprint = image size x GSD. `h` is height above the *surface being mapped*: a 15 m roof seen from 50 m has h = 35 m, and less overlap than the ground.

| h (m) | GSD (cm) | Footprint (m) | Photo spacing, 80% | Line spacing, 70% |
|---|---|---|---|---|
| 30 | 1.08 | 43.3 x 32.4 | 6.49 | 12.98 |
| 40 | 1.44 | 57.7 x 43.3 | 8.65 | 17.31 |
| 50 | 1.80 | 72.1 x 54.1 | 10.82 | 21.63 |
| 80 | 2.88 | 115.4 x 86.5 | 17.31 | 34.61 |
| 120 | 4.33 | 173.1 x 129.8 | 25.96 | 51.92 |

48 MP halves the pixel GSD. It does not halve the smallest visible detail (`AIR2_CAPABILITIES.md`).

## 3. Oblique GSD and footprint

With off-nadir angle `a = 90 + pitch`, at the image centre on flat ground:

```
GSD across view = h / (f_px cos a)
GSD along view  = h / (f_px cos^2 a)
```

At 50 m, heading north, aircraft at the origin:

| Pitch | Centre GSD across / along (cm) | Near edge (m) | Far edge (m) | Far-edge width (m) |
|---|---|---|---|---|
| -90 | 1.80 / 1.80 | -27 | 27 | 72 |
| -75 | 1.87 / 1.93 | -12 | 47 | 87 |
| -60 | 2.08 / 2.40 | 1 | 81 | 121 |
| -50 | 2.35 / 3.07 | 10 | 126 | 172 |
| -45 | 2.55 / 3.61 | 15 | 168 | 222 |

GSD varies strongly inside one oblique image, so AirMapper should report near, centre and far values. Rays at or above the horizon have no ground intersection; the model returns "none", never a distant point. That happens when pitch is above about -28.4 (half the vertical FOV).

## 4. Ray-terrain intersection

Flat ground uses the plane intersection above. For terrain: march along the ray in steps no longer than half a DEM cell, find the first sign change of `z_ray - z_dem`, then bisect to 0.1 m. Missing DEM cells produce an *unknown* result, not zero height. Buildings are extruded polygons, tested first by bounding box. A result can be no better than the DEM.

## 5. Overlap

```
photo spacing = footprint_along  x (1 - front overlap)
line spacing  = footprint_across x (1 - side overlap)
```

- **Overlap per angle.** Two pitches alternating every photo double the distance between photos of the same pitch. AirMapper sets overlap for each angle separately, then interleaves.
- **Overlap per direction.** On a back-and-forth route a forward-tilted camera looks one way on one line and the opposite way on the next. Same-direction side overlap uses *twice* the line spacing: nominal 70% becomes 40%.
- **Pitch pattern by line.** Changing pitch on every line would tie each pitch to one direction. Change it every **two** lines: A A B B.
- Oblique footprints are trapezoids. True overlap is computed by polygon intersection or by counting images per ground cell, not by one percentage.

## 6. Capture interval, blur and speed

```
v_max = min( spacing / interval,  allowed_blur_px x GSD / exposure,  aircraft limit )
translation blur (px)      = v x exposure / GSD
gimbal rotation shift (px) = f_px x rate(rad/s) x time
```

Reference: spacing 10.82 m, 3 s, 1/1000 s, GSD 1.80 cm gives 3.6 m/s, limited by the interval. A 15 deg/s slew gives 0.7 px blur at 1/1000 s but 19.6 px of shear over the 27 ms readout. Default blur limit: 0.5 px, an engineering choice.

## 7. Hold-and-slew schedule

```
hold = maximum trigger latency + exposure + readout
slew = period - hold - settling time
rate = pitch change / slew            feasible if rate <= 60 deg/s (planning cap)
```

| Pitch change | Period | Latency allowance | Rate | Feasible |
|---|---|---|---|---|
| 30 | 3 s | 0.5 s | 13.8 deg/s | Yes |
| 45 | 3 s | 1.0 s | 26.9 deg/s | Yes |
| 45 | 3 s | 1.5 s | 38.4 deg/s | Yes |
| 45 | 2 s | 1.0 s | 67.0 deg/s | No |

Settling is assumed to be 0.3 s. Settling and latency are unmeasured; "feasible" means arithmetic only.

## 8. Grid generation and polygons

1. Project the polygon to local ENU metres.
2. Subtract exclusion zones; keep holes.
3. Rotate to the line direction and cut with parallel lines. Concave areas give several segments per line.
4. Group segments into cells, order the cells, connect them back and forth.
5. Extend each line so oblique views cover the edges. For a forward view the lead-in is `h tan(a)`: 29 m at -60 and 50 m.
6. Check that every *connecting* leg avoids no-fly zones. Capture exclusion and no-fly exclusion are different properties.

Measured so far: only the clipping library. A 600-vertex concave polygon minus 40 zones took about 15 ms in a browser worker. Correct area, holes and splitting still need Phase 2 tests.

## 9. Camera pose, facades and angular diversity

A pose is position, heading, pitch and roll 0. The image axes follow `pixelRay()` in the reference code.

A facade point is usefully seen when it is inside the image, unobstructed, within a distance limit, and its incidence angle (between the ray and the wall normal) is at most 60 deg. For the image centre, incidence is at least `|p|` at pitch `p`: 60 deg at -60 and 45 deg at -45. A nadir photo sees no facade at its centre, though wide-angle edges help slightly.

Angular diversity per surface cell:

- number of distinct camera centres, never images;
- number of occupied azimuth sectors (8) and elevation bands (3);
- the largest triangulation angle, plus the share of pairs between 5 and 30 deg.

The 60 deg limit, the sectors and the 5-30 deg band are proposed starting values, not sourced thresholds.

## 10. Coordinates and height

| System | Use |
|---|---|
| EPSG:4326 | Storage, GeoJSON, Litchi CSV |
| EPSG:3857 | Map display only; distances are stretched by 1/cos(latitude), 18% at 32 N |
| EPSG:32636 | UTM 36N interchange |
| EPSG:2039 | Israeli TM input. Requires the 7-parameter `towgs84`; omitting it shifts data by about 78 m |
| Local ENU | All geometry |

35 E, 32 N converts to ITM 200137.81, 656336.67 and UTM 688927.64, 3542183.49. This is Proj4js output kept as a regression value. It was not checked against a surveyed control point.

```
Litchi altitude = desired AGL + ground(waypoint) - ground(take-off)
```

Both ground values must come from the **same** dataset, so a constant datum error cancels. Ellipsoidal and orthometric heights are never mixed.

## 11. Sun and shadow

Low-precision solar equations. `shadow length = object height / tan(elevation)`; direction = azimuth + 180. At 32 N, 35 E the model gives a noon elevation of 81.4 deg on 21 June 2027 and 34.6 deg on 21 December 2026, so a 10 m object casts a 14.5 m shadow at the December noon. The noon check uses `90 - latitude + declination`. Other hours were not compared with an almanac. Refraction and terrain horizon are ignored.

## 12. Energy

See `ENERGY_MODEL.md`.

## Reference tests

`node --test prototypes/reference-models/*.test.mjs`: 14 of 14 pass. They check the equations against closed forms, ray casting and published anchors. They do not check the aircraft.
