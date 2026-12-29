# Moving to v1.0.0-RC1

1. Extract `AirMapper-v1.0.0-RC1.zip` to a **new** folder. Older versions can stay next to it.
2. Open old `.airmapper.json` files with Open. They are converted on opening. The file on disk does not change until Save.
3. Save under a new name if an older version is still needed.

| File saved by | Opens in v0.5 | Opens in v0.9 | Opens in RC1 |
|---|---|---|---|
| v0.5 | yes | yes | yes |
| v0.9 | no, says that the file is newer | yes | yes |
| RC1 | no, says that the file is newer | yes, without the profiles of calibration flights | yes |

## From v0.9

The route, all waypoints and the planned photos stay exactly as saved. They are judged by the present rules, so an old mission can now show an error that v0.9 did not find:

- photos too close in time, a gimbal without time to settle, or too much blur in an alternating-pitch mission with a time trigger,
- overlap lost through a manual speed, before only a warning.

*Regenerate* solves these. The new route can differ: other spacing, more helper waypoints in hold missions, and more oblique lines in adaptive hybrid.

Calibration flights recorded in v0.9 have no profile. They still move the correction a little, but do not support a conservative factor below 1.45.

## From v0.5

| Kept unchanged | New, with neutral start values |
|---|---|
| Regions, exclusions, take-off, POI | Buildings, corridors with a centreline, region settings |
| Every waypoint, action and planned photo | Terrain, map layers, field-test log |
| All settings | RTH altitude, limits above take-off and sea level: empty |
| Battery settings, including an old calibration factor | A list of calibration flights |

- Without a take-off point the verdict is **unknown**, not feasible.
- Height limits are checked against the ground below each point and between waypoints.
- The return after the last line and an emergency return are shown separately.

All versions keep a draft in the browser's storage for `file://` pages, and the browser may share it between them. Save open work as a file before switching.
