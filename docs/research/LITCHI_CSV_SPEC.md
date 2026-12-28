# Litchi CSV specification used by AirMapper

**Evidence.** Litchi confirms that Hub reads its "full CSV format" but publishes no column reference that this research could find. The schema comes from LitchiUtilities (LIT-5) and OpenDroneKit (LIT-6), which agree on the columns below. Import on the owner's Hub account must be confirmed in T01.

## Header, metric form, 46 columns

```
latitude,longitude,altitude(m),heading(deg),curvesize(m),rotationdir,gimbalmode,gimbalpitchangle,
actiontype1,actionparam1, ... ,actiontype15,actionparam15,
altitudemode,speed(m/s),poi_latitude,poi_longitude,poi_altitude(m),poi_altitudemode,photo_timeinterval,photo_distinterval
```

It is one line in the file. Imperial files use `(ft)` headers. AirMapper writes metric only and reads both.

## Columns

| Column | Unit / values | Rule |
|---|---|---|
| `latitude`, `longitude` | WGS 84 decimal degrees | Required. Write 8 decimals |
| `altitude(m)` | -200 to 500, relative to take-off | Required |
| `heading(deg)` | 0-360 clockwise from north | Used only when Heading Mode is Waypoint Defined |
| `curvesize(m)` | 0 or more; Litchi's own minimum export is 0.2 | Used only in Curved Turns; ignored at the first and last waypoint |
| `rotationdir` | 0 clockwise, 1 counter-clockwise | Used only when rotation is manual |
| `gimbalmode` | 0 disabled, 1 focus POI, 2 interpolate | |
| `gimbalpitchangle` | Degrees, -90 is nadir | Used when `gimbalmode` is 2 |
| `actiontypeN`, `actionparamN` | See below | 0 to 15 pairs. The count must be the same in every row |
| `altitudemode` | 0 above take-off, 1 above ground | AirMapper always writes 0 |
| `speed(m/s)` | 0-15; 0 = cruising speed of the flight | Speed of the leg leaving this waypoint |
| `poi_latitude`, `poi_longitude` | Degrees; 0,0 = none | |
| `poi_altitude(m)`, `poi_altitudemode` | As above | |
| `photo_timeinterval` | Seconds; -1 = not set | Leg leaving this waypoint |
| `photo_distinterval` | Metres; -1 = not set | Never set both intervals |

`altitudemode` 1 makes Litchi add ground elevation from its own online service. If altitudes are already terrain-corrected, terrain is counted twice (LIT-6).

## Actions

| Code | Action | Parameter |
|---|---|---|
| -1 | None | 0 |
| 0 | Stay | milliseconds, up to 32000 |
| 1 | Take photo | 0 |
| 2 | Start recording | 0 |
| 3 | Stop recording | 0 |
| 4 | Rotate aircraft | degrees |
| 5 | Tilt camera | degrees, -90 to 0 |

Actions run in column order. Android also has a Zoom action, whose CSV code is not documented: AirMapper does not write it. One third-party exporter shifted all codes by one, so the importer must not guess: it reports any unknown code.

## Combinations

| Combination | Result |
|---|---|
| Actions with Straight Lines | Run at each waypoint |
| Actions with Curved Turns | **Ignored.** AirMapper blocks this export |
| Interval with either path mode | Works; restarts at each waypoint |
| Interval together with Take Photo actions | Two trigger sources. AirMapper blocks this export |
| Interpolate together with Tilt Camera on the same leg | Not documented. AirMapper blocks this export |
| POI or heading without the matching heading mode | Value has no effect; AirMapper shows a checklist item |

## Exporter rules

1. `.` as decimal separator, no thousands separator, CRLF line ends, no text cells.
2. Validate every row against the ranges above, plus 0.6-1999 m 3D leg length and the user's height limit.
3. Keep `curvesize` below half of the shorter neighbouring leg.
4. Export the preflight checklist with the CSV.
5. List every mission feature that the CSV cannot express.
6. Never round pitch, spacing or height in a way that lowers overlap.

## Importer rules

1. Match columns by name, not position. Accept missing action and POI columns.
2. Accept metric and imperial headers.
3. Mark the result as a manual waypoint mission. A CSV has no polygon, overlap or strategy information, so AirMapper does not invent them.
4. Preserve unknown columns and warn about them.
5. If only latitude, longitude and altitude exist, say so: this is what Litchi Hub exports.

## Fixtures

`fixtures/litchi/` holds 15 files for T01-T10. Templates contain `{{...}}` in place of coordinates, so Litchi cannot import them by mistake. `generator.html` opens with a double click and creates real files after the operator enters a start point and bearing. The 22 automated checks cover structure only. **No fixture has been imported into Litchi or flown.**
