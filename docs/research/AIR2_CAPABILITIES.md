# Mavic Air 2: hardware and camera

Hardware ability is listed separately from what Litchi can use; see `LITCHI_CAPABILITIES.md`. A feature in DJI Fly is not assumed to exist in Litchi.

## Aircraft

| Property | Value | Source |
|---|---|---|
| Take-off mass | 570 g | DJI-1 |
| Maximum speed | 19 m/s Sport, 12 m/s Normal, 5 m/s Tripod | DJI-1 |
| Maximum ascent | 4 m/s (Sport and Normal) in the manual; the support FAQ says 3 m/s in Normal | **Conflict**, DJI-1 and DJI-3 |
| Maximum descent | 3 m/s (5 m/s in sharp descent) | DJI-1 |
| Maximum yaw rate | 250 deg/s | DJI-1 |
| Wind resistance | 10 m/s in the manual; 8.5-10.5 m/s on the support page | **Conflict**, DJI-1 and DJI-3 |
| GNSS hover accuracy | Horizontal +/-1.5 m, vertical +/-0.5 m | DJI-1 |
| Obstacle sensing | Forward, backward, downward. No side sensing. Effective up to 12 m/s | DJI-1 |
| Satellite systems | GPS and GLONASS; no RTK | DJI-1 |

GNSS error is about the same size as a 1.5 m photo-spacing change, so plans need overlap margin. Survey-grade accuracy needs ground control.

## Battery

| Property | Value | Status |
|---|---|---|
| Energy | 40.42 Wh, 3500 mAh, 11.55 V | Published, DJI-1 |
| Hover, no wind | 33 min | Published |
| Flight at 18 km/h, no wind | 34 min | Published |
| Maximum distance | 18.5 km | Published |
| Implied average power | 73.5 W hover, 71.3 W at 5 m/s | Estimate: rated energy / published time |
| Owner's practical endurance | About 20-30 min | Owner report, uncalibrated |

DJI's figures come from controlled conditions and full discharge. They are upper bounds.

## Camera

| Property | Value | Status |
|---|---|---|
| Sensor | 1/2-inch CMOS | Published |
| Active area | 6.4 x 4.8 mm | **Derived** from the Sony IMX586 (8000 x 6000 px at 0.8 um); CAM-4. One community source lists 6.35 x 4.94 mm |
| 35 mm equivalent focal length | 24 mm | Published |
| Physical focal length | 4.44 mm derived; EXIF reportedly about 4.5 mm | Estimate; read from the owner's EXIF |
| Field of view | 84 deg diagonal | Published |
| | 71.6 deg horizontal, 56.8 deg vertical | Derived; reproduces 84.06 deg diagonal |
| Aperture | f/2.8, fixed | Published |
| Focus | 1 m to infinity, autofocus | Published |
| Shutter | Electronic, 8 to 1/8000 s | Published |
| ISO | 12 MP: 100-6400. 48 MP: 100-3200 | Published |

### Photo modes

| Mode | Image | Notes |
|---|---|---|
| Single | 4000 x 3000 or 8000 x 6000 | JPEG and/or DNG |
| Burst | 12 MP, 3/5/7 frames | One camera centre |
| AEB | 12 MP, 3/5 frames at 0.7 EV | One camera centre |
| Timed | **12 MP only**, 2/3/5/7/10/15/20/30/60 s | DJI-1 |
| SmartPhoto | 12 MP | Merged; not suited to mapping |

4:3 dimensions are used throughout this project. A 16:9 crop would reduce vertical FOV and invalidate overlap calculations.

### 12 MP and 48 MP

The sensor has a Quad Bayer colour filter. The 12 MP mode combines four same-colour pixels. The 48 MP mode reads them separately and reconstructs colour.

- 48 MP halves the *pixel* GSD but shares the lens and sensor area. True detail improves by much less than two times. The exact gain on this aircraft is **UNKNOWN**; T07 measures it.
- ODM developers and users report little or no photogrammetric gain (CAM-2). One counterclaim sees slightly more detail after downsampling.
- 48 MP is not available with timed capture (DJI-1, CAM-3). A user measured about 5 s per photo with single-shot triggering (CAM-3, grade D).
- At equal coverage, 12 MP from a lower height usually gives comparable detail. At a legal height cap, 48 MP may still help small static subjects.

**Decision:** 12 MP JPEG is the default. 48 MP is allowed only for stop-and-capture missions and is marked EXPERIMENTAL.

### Capture timing

| Quantity | Value | Status |
|---|---|---|
| Shortest timed interval, 12 MP JPEG | 2 s | DOCUMENTED (DJI-1, DJI-4) |
| Practical minimum for planning | 3 s | EXPERIMENTAL: users and Dronelink advise 3 s |
| RAW or JPEG+RAW interval | 10 s minimum in the SDK table for most cameras; users report failures at 3 s on Air 2S | DOCUMENTED / D |
| 48 MP single shot | Plan 5 s or more | User report |
| Trigger latency, command to exposure | No published value | **UNKNOWN**, T05 |
| Card write latency | No published value | **UNKNOWN**, T07 |

Use a UHS-I U3 card up to 256 GB, as DJI recommends.

### Rolling shutter

The electronic shutter reads the sensor line by line. ODM lists **27 ms** for this camera, `FC3170` (CAM-1, grade B).

| Motion | Error during 27 ms at 50 m height |
|---|---|
| 3.6 m/s | 9.7 cm, 5.4 px |
| 5 m/s | 13.5 cm, 7.5 px |
| Gimbal at 15 deg/s | about 20 px |

A short exposure removes blur but not this distortion. ODM's rolling-shutter correction models aircraft translation. This research found no sign that it models commanded gimbal rotation, so photos taken while the gimbal slews are a real quality risk.

## Gimbal

| Property | Value | Source |
|---|---|---|
| Controllable tilt | -90 to 0 deg; -90 to +24 deg extended | DJI-1 |
| Maximum tilt speed | 100 deg/s | DJI-1 |
| Stabilisation | +/-0.01 deg | DJI-1 |
| Settling time after a move | No published value | **UNKNOWN**, T02 |
| Yaw | Mapping uses aircraft heading, not gimbal pan | Design choice |

A photo looking sideways therefore needs the aircraft to yaw. Yaw is fast (250 deg/s), but it adds rotation during capture unless it finishes before the shutter opens.

## Motion constraints for mapping

Maximum capture speed is the lowest of three limits: camera interval, motion blur and aircraft speed. At 50 m, 80% front overlap and 1/1000 s the interval always decides:

| Interval | Maximum ground speed |
|---|---|
| 2 s | 5.4 m/s |
| 3 s | 3.6 m/s |
| 5 s | 2.2 m/s |

## Open items for the owner

EXIF focal length, sensor size after self-calibration, XMP gimbal angle fields, trigger latency, settling time and battery health. The field-test plan covers all of them.
