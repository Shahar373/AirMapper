# Litchi and the DJI Mobile SDK

Scope: Mavic Air 2, RC-N1, Android, **Litchi for DJI Drones**. Statements about Air 2S, Mavic 2 Pro, Litchi Pilot, Enterprise aircraft or DJI Fly are labelled and never carried over silently.

## Execution architecture

- DJI's onboard waypoint mission in MSDK V4 does not support the Mavic Air 2 (DJI-4; see the access limits in `SOURCES.md`).
- Litchi added waypoints for this aircraft in Android 4.19.0, October 2021 (LIT-2). It flies through **Virtual Stick**: the phone computes the path and streams velocity commands over the radio link. DJI documents 5-25 Hz for this interface (DJI-4).
- The phone, not the aircraft, runs navigation, gimbal moves and photo triggers.

| Consequence | Evidence |
|---|---|
| The flight cannot continue out of signal range, and "Exit on Signal Loss" cannot be changed | LIT-1, official |
| After link loss the aircraft stops and then follows its configured signal-lost behaviour: hover, land or return home | LIT-1, LIT-7 |
| Phone load, app switching and link quality can affect motion and timing | Inference from the design; reports in LIT-7 |
| Shutter and gimbal have no hardware synchronisation | Inference; no source documents one |

User experience is mixed. One user reports about 20 Mavic Air 2 missions without trouble (10472). Others report erratic motion with an intermittent link (22462).

## Path modes decide everything

| | Straight Lines | Curved Turns |
|---|---|---|
| Stops at waypoints | Yes | No |
| Waypoint actions (photo, tilt, stay, rotate) | **Run** | **Ignored** |
| Photo capture interval | Works | Works |
| Interpolated gimbal pitch | Works | Works |
| Path at a waypoint | Exact | Cuts the corner by the curve size |

Both statements on actions come from the official guide (LIT-1). So an action always costs a stop, and a mission that never stops can take photos only through the **interval**.

## Photo capture interval

- Time (s) or distance (m), 0-100, for the whole flight or for each waypoint's outgoing leg.
- The first photo is taken as the aircraft leaves the waypoint. **The interval restarts at every waypoint.**
- If the interval is too short, photos are taken as fast as the camera can manage. Photos are then missed without an error in the plan.
- Android 4.26.0 fixed irregular intervals and a stop after the 99th waypoint for this aircraft family (LIT-2). Use a current version.
- "Auto Record" must be off, and the camera should be in single-shot JPEG mode.

A waypoint without its own interval may use the flight-wide setting. Whether CSV value `-1` means "no photos" or "use the flight setting" on this app version is **UNKNOWN**. The operator must set the flight-wide interval to 0.

## Gimbal pitch

| Mode | Behaviour |
|---|---|
| Disabled | Pilot controls the gimbal |
| Focus POI | Litchi keeps the point of interest centred |
| Interpolate | Pitch moves smoothly from this waypoint's value to the next one's |

Interpolation needs two neighbouring waypoints in Interpolate mode. An Air 2S user reported jerky interpolation (3725); others report smooth motion. Smoothness on the Mavic Air 2 is **UNKNOWN**.

## Heading, finish and limits

- Heading modes: Toward Next Waypoint, Initial Direction, User Controlled, Waypoint Defined (Custom on iOS). CSV headings apply only in Waypoint Defined.
- Finish actions: None, Go Home, Land, Back to First Waypoint, Reverse.
- Waypoint spacing 0.6-1999 m. Up to 10,000 waypoints since Android 4.24 (LIT-2). Up to 15 actions per waypoint. Stay up to 32 s.
- Altitude is relative to the take-off point.
- A flight can start from a chosen waypoint. Version 5.0.0 (December 2025) can recover a flight after a battery change. The product goal is still one battery.

## Can the gimbal alternate pitch between photos without stopping?

**It can be planned and written to CSV. It is not proven on this aircraft.**

In December 2026 Litchi's developer gave a recipe for one photo per waypoint without stopping (LIT-4): Curved Turns, a curve size above 0 at every waypoint, `gimbalmode=2` with a pitch per waypoint, Waypoint Defined heading, no actions, and a distance interval equal to the leg. The developer added that photos fall "close to it but not exactly on it" and to leave at least 2-3 s between photos.

That answer was about a **Mavic 2**, which has an onboard waypoint engine. The Mavic Air 2 uses Virtual Stick. Same settings, different execution: therefore EXPERIMENTAL.

Two patterns can express it:

| Pattern | Waypoints per photo | Gimbal at the shutter | Main risk |
|---|---|---|---|
| **Leg start** (developer recipe) | 1 | Has just reached one angle and starts moving to the next | Any delay gives a wrong angle and rotation during readout |
| **Hold and slew** (proposed here) | 2 | Constant during a short hold leg | Short legs may be flown unevenly |

Hold and slew takes the photo at the start of a leg whose two ends share one pitch. The next leg changes pitch with capture off. It tolerates a trigger delay up to the hold time. For a 45 deg change at 3 s per photo and 1 s delay allowance, the gimbal needs 27 deg/s, well under DJI's 100 deg/s. At 2 s it needs 67 deg/s, above the 60 deg/s planning cap.

### Evidence against relying on it

1. No source shows a successful Mavic Air 2 mission of this kind.
2. Trigger latency and gimbal settling are unpublished.
3. The interval restarts at waypoints, so small timing errors create missing or extra photos (11597).
4. A Mavic 2 Pro user measured about 1.5 s real minimum whatever was requested (9974). Requested and actual timing differ.
5. Rolling-shutter readout adds distortion if the gimbal is still moving.

### The battery benefit depends on the scenario

**Corrected in Phase 2.** Phase 1 used one analytic model with equal photo counts for strategies that fly different routes. It stays in `prototypes/reference-models/strategies.mjs` as a documented baseline. The production planner computes real routes, and [STRATEGY_STUDY.md](STRATEGY_STUDY.md) replaces the general conclusion: the battery benefit of alternating pitch is a **scenario-dependent hypothesis**, small when the photo interval limits speed and larger when it does not.

The Phase 1 example, for one site at 3 s:

While the camera interval limits speed, *N* photos need at least *N* x interval seconds. Interleaving two angles on one line halves the distance, but the aircraft must fly at half the speed. The reference model gives 14.1 min interleaved and 14.5 min as two fixed-pitch passes, for the same 224 photos. See `SMART3D_RESEARCH.md`.

## How large can a mission be?

Checked in December 2026 for F-08. **No source gives a measured, reliable mission size for the Mavic Air 2 with Litchi. It stays UNKNOWN**, and AirMapper invents no limit of its own.

| Statement | Applies to | Source |
|---|---|---|
| Up to 10,000 waypoints, before 99 | This app | LIT-2 |
| Fixed: the photo interval ended after the 99th waypoint; a too short interval became irregular (4.26.0) | This app, aircraft flown by DJI Fly | LIT-2 |
| Fixed: more than 60 waypoints caused lag (older entry) | This app | LIT-2 |
| The waypoint count shows in brackets how many points are really sent | This app | LIT-2 |
| Crash with more than 70 waypoints | Another app and controller (RC 2) | LIT-9 |
| The onboard limit of a Mavic 2 Pro is 99 | Onboard missions, not this aircraft | LIT-9 |
| Single waypoints without their photo | Other aircraft or not stated | LIT-9 |
| Close waypoints leave no time to turn heading and gimbal | Mini 5 Pro with DJI Fly | LIT-9 |
| 1 s interval gave no photos; about 1.5 s real minimum | Inspire 1; Mavic 2 Pro | LIT-9 |
| Virtual Stick needs an active radio link | Mini 1, Air 2, Mini 2 | LIT-9 |

What AirMapper does with this: it shows waypoints, legs shorter than 1 s, interval restarts and gimbal moves, with *documented* or *heuristic* next to each reason. Only 10,000 waypoints blocks an export. T05 and T06 should be flown before any mission with hundreds of short legs.

## Mission Hub and import

- **The Legacy Mission Hub closes on January 1, 2027** (LIT-3). AirMapper targets the new Litchi Hub at `hub.flylitchi.com`.
- Litchi Hub imports CSV on every plan, including Free. It "reads the full Litchi CSV format, with actions and points of interest" (LIT-3).
- Its CSV **export** contains only latitude, longitude and altitude (LIT-2). A round trip through Hub loses actions, pitch, speed and intervals. AirMapper's project file must be the master copy.
- Since December 2026, a CSV without real curves imports with the last chosen path mode instead of Curved Turns (LIT-2). The operator must check Path Mode.
- Hub area-mapping flights do not load in the Android app (LIT-1). Waypoint flights do.

## Settings that the CSV cannot carry

Path Mode, Heading Mode, Finish Action, Cruising Speed, Maximum Speed, Rotations Direction, flight-wide photo interval, signal-lost behaviour, return altitude, camera mode, exposure, focus and image format. AirMapper must print these as a preflight checklist with every export.

## Recommended Litchi setup

| Setting | Continuous missions | Stop-and-capture |
|---|---|---|
| Path Mode | Curved Turns | Straight Lines |
| Heading Mode | Waypoint Defined | Waypoint Defined |
| Flight-wide photo interval | 0 | 0 |
| Camera | Photo, Single, 4:3, 12 MP JPEG | 12 or 48 MP JPEG |
| Auto Record | Off | Off |
| Exposure | Manual or locked, 1/1000 s or faster where light allows | Same |
| Finish Action | Go Home or None, chosen by the pilot | Same |
