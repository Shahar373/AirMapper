# Capability matrix

This is the matrix of the aircraft and Litchi. The matrix per AirMapper strategy is in [`../SMART3D_CAPABILITY_MATRIX.md`](../SMART3D_CAPABILITY_MATRIX.md).

Exact configuration: Mavic Air 2, RC-N1, Android, Litchi for DJI Drones.

| Class | Meaning |
|---|---|
| VERIFIED | Real-world test on this exact configuration by this project |
| DOCUMENTED | Stated by the vendor for this product |
| EXPERIMENTAL | Plausible, partly supported, not proven here |
| UNSUPPORTED | Documented as impossible or ignored |
| UNKNOWN | No usable evidence |

**Nothing is VERIFIED yet**, because no aircraft test has been done.

| Capability | Hardware | SDK | Litchi | CSV | End-to-end |
|---|---|---|---|---|---|
| Fly a waypoint path | DOCUMENTED | Onboard mission UNSUPPORTED; Virtual Stick DOCUMENTED | DOCUMENTED | Yes | EXPERIMENTAL, T01 |
| Continue after link loss | DOCUMENTED | UNSUPPORTED for app-run flights | UNSUPPORTED | No | UNSUPPORTED |
| Stop and take a photo | DOCUMENTED | DOCUMENTED | DOCUMENTED, Straight Lines | Action 1 | EXPERIMENTAL, T01; a user reports success |
| Tilt, wait, then photo at a waypoint | DOCUMENTED | DOCUMENTED | DOCUMENTED, Straight Lines | Actions 5, 0, 1 | EXPERIMENTAL, T02 |
| Several angles at one waypoint | DOCUMENTED | DOCUMENTED | DOCUMENTED, up to 15 actions | Yes | EXPERIMENTAL, T03 |
| Actions without stopping | n/a | n/a | UNSUPPORTED, ignored in Curved Turns | Accepted but ineffective | UNSUPPORTED |
| Move the gimbal while flying | DOCUMENTED | DOCUMENTED | DOCUMENTED, Interpolate | `gimbalmode` 2 | EXPERIMENTAL, T04 |
| Interval photos while flying, 12 MP JPEG | DOCUMENTED, 2 s | DOCUMENTED | DOCUMENTED | Time or distance | EXPERIMENTAL, T05; plan 3 s |
| Interval photos while the gimbal moves | No sync documented | UNKNOWN | EXPERIMENTAL | Yes | EXPERIMENTAL, T05 |
| **Alternating pitch per photo, continuous** | DOCUMENTED parts | UNKNOWN timing | EXPERIMENTAL; recipe given for Mavic 2 | Yes | **EXPERIMENTAL, T06** |
| Triple pitch per photo, continuous | DOCUMENTED parts | UNKNOWN timing | EXPERIMENTAL | Yes | EXPERIMENTAL; not recommended |
| **Fixed pitch per line, changed in turns** | DOCUMENTED | DOCUMENTED | DOCUMENTED | Yes | EXPERIMENTAL, T10; lowest-risk oblique option |
| 48 MP interval capture | UNSUPPORTED, timed mode is 12 MP | UNSUPPORTED per Dronelink staff | UNKNOWN | Nothing to select it | UNSUPPORTED |
| 48 MP single photo at a stop | DOCUMENTED | DOCUMENTED | EXPERIMENTAL; a user reports success | Photo action; mode set by hand | EXPERIMENTAL, T07 |
| JPEG+RAW at 3 s | UNKNOWN; reports of failure on Air 2S | 10 s minimum listed | UNKNOWN | No | Treat as UNSUPPORTED below 10 s |
| Exact shutter position | GNSS +/-1.5 m | No sync | "Close to" the waypoint | No | UNKNOWN, T01 and T05 |
| Aircraft heading independent of track | DOCUMENTED | DOCUMENTED | DOCUMENTED, Waypoint Defined | `heading(deg)`; mode set by hand | EXPERIMENTAL, T10 |
| Terrain following from planned heights | DOCUMENTED | DOCUMENTED | DOCUMENTED | `altitude(m)` per waypoint | EXPERIMENTAL; limited by terrain data |
| Resume after a battery change | DOCUMENTED | n/a | DOCUMENTED since 5.0.0 | No | UNKNOWN; outside the one-battery goal |
| Camera, exposure, path and heading mode | DOCUMENTED | DOCUMENTED | DOCUMENTED | **No** | Operator checklist |
| Import full CSV into Litchi Hub | n/a | n/a | DOCUMENTED, all plans | Yes | EXPERIMENTAL, T01 |
| Get a full CSV back from Hub | n/a | n/a | UNSUPPORTED; position and altitude only | No | UNSUPPORTED |

## Product requirements by feasibility

| Class | Requirements |
|---|---|
| Feasible | `file://` app; map and polygon editing; 2D Grid; Double Grid; manual missions; project files; Litchi CSV import and export; validation; both languages; local GeoTIFF; static 3D; orbit, facade and corridor geometry; sun and shadow; heatmaps |
| Feasible, accuracy needs field data | Battery estimation; overlap at real capture positions; terrain following; building heights |
| Experimental | Continuous alternating pitch; hybrid Smart 3D; 48 MP missions |
| Unsupported | Actions without stopping; flight beyond link; hardware-timed Smart Oblique; 48 MP interval capture; OSM standard tiles |
