# Field-test plan

**Status: planned. No test has been flown.** Simulation, CSV checks and code review do not count as results here.

## Before any test

The owner is the remote pilot and decides whether to fly. AirMapper contains the generator (`field-tests/generator.html`) and a log for the results: *Settings* or "What each method needs", then *Field tests*. The Hebrew guide for the owner, with forms, is `OWNER_VALIDATION_HE.md`. Start with the import check that needs no flight, `LITCHI_IMPORT_CHECKLIST_HE.md`. A strategy becomes *verified* only when every test that it depends on is recorded as passed.

1. Check that the site, height and date are legal and that airspace is open. See the regulation section in `../research/GIS_SOURCES.md`.
2. Choose an open, empty field with clear line of sight. No people, roads, buildings or wires under or near the route.
3. Walk the route and check obstacles. The CSV knows nothing about them.
4. Record wind. Do not start above 5 m/s mean wind for T01-T08, or in rain or gusts. This limit is a project choice.
5. Start with at least 80% battery. Land by 30%, or earlier if the aircraft asks to return.
6. Update the aircraft, Litchi and Hub, then leave versions unchanged for all tests.
7. Set the return height above every obstacle and set the signal-lost behaviour on purpose.
8. Practise taking control: joystick input, pause, and the switch to Sport mode, before the first automated flight.

**Order.** T01, T02 and T03 first, then T09. Then T04 and T05: every continuous mission, also a plain nadir grid, depends on T05. T06 decides only about the experimental methods; in the final study those gave no clear advantage, so it is optional for normal use. T07 and T08 any time after T02. T09 needs a full battery. T10 last. A failed test blocks the tests that depend on it.

## Common equipment

Mavic Air 2, RC-N1, Android phone, Litchi for DJI Drones, one battery with its age and cycle count noted, U3 card with free space, wind meter or a stated forecast source, printed template, two or more visible ground marks measured with a tape.

## Common settings

| Setting | Value |
|---|---|
| Photo | Single, 4:3, 12 MP, JPEG |
| Exposure | Manual; 1/1000 s or faster, ISO 100-400. If too dark, postpone |
| Focus | Focus once on the ground at test height, then keep it |
| Heading Mode | Waypoint Defined |
| Finish Action | None, so the pilot stays in control |
| Flight-wide photo interval | **0** |
| Auto Record | Off |
| Rotations Direction | Managed |
| Cruising speed | Same as the test speed |

**Path Mode is not in the CSV.** Set it as each test says.

## Making the CSV

Open `fixtures/litchi/generator.html` with a double click. Enter a start point and bearing *chosen at the site*, check the height, and download the file. Import it in Litchi Hub, compare every waypoint with the generator's values, then load it on the phone. The files in `templates/` contain placeholders and cannot be imported.

## Common abort conditions

Take control and land if any of these happens: a person, animal or aircraft enters the area; the path, height or speed differs clearly from the plan; the link is weak or video freezes; the aircraft oscillates; an obstacle is closer than 10 m; wind rises above the limit; battery reaches 35% in the air; the pilot is unsure.

## Common measurements

- **Photo angle.** Read `GimbalPitchDegree` from the DJI XMP data of each JPEG, for example with ExifTool. T01 first confirms that this aircraft writes the field.
- **Photo time and place.** EXIF time, GPS and relative altitude. EXIF time may have only one-second resolution.
- **Path.** Litchi flight log from the phone. Its exact columns must be checked in T01.
- **Sharpness.** Compare the same ground target at 100% zoom, centre and corners.
- **Raw data.** Keep original images and logs unchanged in one folder per test.

## Common record

| Field | Value |
|---|---|
| Test ID, run number, date, local time | |
| Litchi, Hub, Android, phone, firmware versions | |
| Site type, height, bearing | |
| Wind: mean, gust, direction, source | |
| Temperature, light | |
| Battery: start %, end %, voltage, cycles | |
| CSV file name and generator parameters | |
| Settings that differ from this plan | |
| Photos planned / taken | |
| Observations, aborts | |
| Result: pass, fail, inconclusive | |

Per photo: number, planned position, EXIF time, planned pitch, measured pitch, distance along the line, sharp or not.

Pass limits below are project choices, not vendor values.

## T01: Basic waypoint photo

| Item | Detail |
|---|---|
| Objective | Confirm CSV import, waypoint order, stop, photo action and metadata. |
| CSV fixture | `T01` |
| Path Mode | Straight Lines |
| Preconditions | None, plus the common checks |
| Parameters | 3 waypoints, 10 m apart, 30 m high; stay 2 s, photo, stay 1 s |
| Expected result | Three photos, one at each stop |
| Measurement | Compare imported values with the CSV. Compare photo positions with waypoints. List available XMP and log fields |
| Pass / fail | 3 of 3 runs give exactly 3 photos in order; import shows position, height, heading and actions unchanged; each photo within 3 m of its waypoint after removing the average offset |
| Extra abort condition | A row is imported with a wrong height or position: do not take off |
| Known uncertainties | GNSS error; whether `-1` disables the interval; whether Hub reads every column |

## T02: Gimbal change, then photo

| Item | Detail |
|---|---|
| Objective | Measure pitch accuracy and the wait needed before a sharp photo. |
| CSV fixture | `T02` |
| Path Mode | Straight Lines |
| Preconditions | T01 passed, plus the common checks |
| Parameters | Pitch -90, -60, -45; wait 2 s. Repeat with settle time 500 ms and 1000 ms |
| Expected result | Pitch reaches the target before each photo |
| Measurement | Measured pitch against the target; sharpness against a longer wait |
| Pass / fail | Every photo within 2 deg of the target. The accepted wait is the shortest one with 9 of 9 sharp photos |
| Extra abort condition | Gimbal warning or limit message |
| Known uncertainties | Settling time is unpublished; XMP pitch may lag the true angle |

## T03: Multiple angles at one waypoint

| Item | Detail |
|---|---|
| Objective | Check long action lists and their order. |
| CSV fixture | `T03` |
| Path Mode | Straight Lines |
| Preconditions | T02 passed, plus the common checks |
| Parameters | 2 waypoints, each with -90, -65, -45; 12 actions per waypoint |
| Expected result | 6 photos in the planned order |
| Measurement | Count and order of pitches; time at each waypoint from the log |
| Pass / fail | 3 of 3 runs give 6 photos with the right order and pitch within 2 deg |
| Extra abort condition | Aircraft drifts more than 3 m while stopped |
| Known uncertainties | Shared camera centre: no added baseline |

## T04: Gimbal interpolation between waypoints

| Item | Detail |
|---|---|
| Objective | See whether pitch moves smoothly without stopping. |
| CSV fixture | `T04` |
| Path Mode | Curved Turns |
| Preconditions | T02 passed, plus the common checks |
| Parameters | 60 m line at 3 m/s; -90 to -45 to -90. Start video by hand before the mission |
| Expected result | Steady pitch change of 4.5 deg/s and no stop |
| Measurement | Pitch against time from the log; speed at the middle waypoint; watch the video for steps |
| Pass / fail | Pitch within 5 deg of the linear plan for 90% of the time; no stop; no visible jumps |
| Extra abort condition | Gimbal jerks strongly or hits a limit |
| Known uncertainties | Log rate may be too low; video is only for motion, not for mapping |

## T05: Interval photos while the gimbal moves

| Item | Detail |
|---|---|
| Objective | Measure real intervals, missed photos and angle error during motion. |
| CSV fixture | `T05_time` and `T05_distance` |
| Path Mode | Curved Turns |
| Preconditions | T01 and T04 done, plus the common checks |
| Parameters | Same line; 3 s and 9 m. Then repeat both at 2 s |
| Expected result | About 4 photos per 30 m leg at 3 s, with a restart at the middle waypoint |
| Measurement | Intervals between photos, count against prediction, pitch error, shear or blur |
| Pass / fail | At 3 s: 5 of 5 runs without missed photos and intervals within 0.5 s. Report 2 s separately |
| Extra abort condition | Camera stops responding or shows a card error |
| Known uncertainties | EXIF time resolution; trigger latency is seen only indirectly |

## T06: Alternating pitch along a short line

| Item | Detail |
|---|---|
| Objective | Decide whether continuous alternating pitch is usable. |
| CSV fixture | `T06_leg_start` and `T06_hold_slew` |
| Path Mode | Curved Turns |
| Preconditions | T04 and T05 passed at 3 s, plus the common checks |
| Parameters | 8 photos at -90 / -60, 3 m/s, 9 m apart. Then hold time 1.5 s. Then pitch B -45 |
| Expected result | Alternating pitches at even spacing without stops |
| Measurement | Pitch sequence and error, spacing, speed variation, sharpness, shear on straight edges |
| Pass / fail | For one pattern, in 5 runs: 40 of 40 photos present, at least 38 within 3 deg, no photo with the wrong angle group, spacing within 2 m, no stop |
| Extra abort condition | Speed surges, or the aircraft leaves the line by more than 3 m |
| Known uncertainties | Short legs may confuse the path controller; results may depend on phone and link |

## T07: 12 MP and 48 MP

| Item | Detail |
|---|---|
| Objective | Compare real detail and the shortest reliable photo time. |
| CSV fixture | `T07`, flown twice |
| Path Mode | Straight Lines |
| Preconditions | T02 passed, plus the common checks |
| Parameters | Nadir over a printed test target; 3 photos per stop, 8 s apart. Select 12 MP, then 48 MP by hand in the camera settings |
| Expected result | 48 MP files are 8000 x 6000 and not interpolated from 12 MP |
| Measurement | Smallest readable line pair; noise; file size; then repeat with a shorter T07 wait set in the generator (5000, 3000 ms) |
| Pass / fail | 48 MP is worth using only if it resolves a clearly finer line group in centre **and** corners in all photos |
| Extra abort condition | Card write warning |
| Known uncertainties | Light, focus and shake; the operator sets the mode by hand |

## T08: Continuous and stop-and-capture

| Item | Detail |
|---|---|
| Objective | Compare quality and time for the same photo positions. |
| CSV fixture | `T08_continuous` and `T08_stop` |
| Path Mode | Curved Turns for continuous, Straight Lines for stop |
| Preconditions | T02 and T05 passed, plus the common checks |
| Parameters | 8 positions 9 m apart, pitch -60, 3 m/s. The continuous run may add a ninth photo at the end |
| Expected result | Same coverage; continuous is faster |
| Measurement | Sharpness, position error, total time, battery used |
| Pass / fail | Continuous passes if at least 95% of photos are as sharp as the stopped ones and none is missing |
| Extra abort condition | Any common condition |
| Known uncertainties | Battery difference is too small to read on a short line; repeat or use T09 |

## T09: Comparative energy

| Item | Detail |
|---|---|
| Objective | Calibrate the energy model. |
| CSV fixture | `T09_hover` and `T09_cruise` |
| Path Mode | Straight Lines |
| Preconditions | T01 passed; full battery, plus the common checks |
| Parameters | Hover 10 x 30 s. Then 9 passes along a line at 3, 5 and 8 m/s. A 200 m line is needed for a readable result at 8 m/s; use it only if the site is safe and in line of sight. Split the segments over several charges |
| Expected result | Similar power at 0-5 m/s, higher at 8 m/s |
| Measurement | Battery %, voltage and time from the log for each segment; both wind directions; repeat in reverse order on another charge |
| Pass / fail | A usable result has at least 8% battery change per segment and two repeats within 15% |
| Extra abort condition | Battery reaches 35%, or cell warning |
| Known uncertainties | Percentage is coarse; stops at both ends add energy, so subtract them or lengthen the line; wind; battery age |

## T10: Small Smart 3D experiment

| Item | Detail |
|---|---|
| Objective | Compare strategies end to end in ODM. |
| CSV fixture | Preferred: two AirMapper missions, double grid with a second angle of -60 against adaptive hybrid. Simple version: `T10_nadir_grid` and `T10_oblique_double_grid` |
| Path Mode | Curved Turns |
| Preconditions | T05 and T08 passed; all versions unchanged, plus the common checks |
| Parameters | 40 x 40 m around an isolated structure that the owner may legally fly over. Line spacing 10 m, 3 m/s, 3 s, pitches -75 and -60 in line pairs |
| Expected result | The oblique double grid gives more complete vertical surfaces for more energy |
| Measurement | Same day, light and ODM settings. Measure checked distances, holes on facades, reprojection error, photo count, time and battery |
| Pass / fail | Both datasets align at least 95% of images. Oblique is "better" only if facade holes shrink and measured distances are not worse |
| Extra abort condition | Any common condition; structure closer than 15 m |
| Known uncertainties | One site does not prove a general ranking; GNSS scale without ground control. Add the hold-and-slew variant only if T06 passed |

## After the tests

Copy each completed record into `docs/field-tests/results/`. A capability becomes VERIFIED only for the tested versions, speed, height, interval and pitch range. Remove GPS data from photos before publishing them: this repository is public.
