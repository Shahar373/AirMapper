# From v0.5 to v0.9

1. Extract `AirMapper-v0.9.0.zip` to a **new** folder. v0.5 can stay next to it.
2. Open old `.airmapper.json` files with Open. They are converted on opening. The file on disk does not change until Save.
3. Save under a new name if v0.5 is still needed: **v0.5 cannot open files saved by v0.9.** It says that the file is newer.

| Kept unchanged | New, with neutral start values |
|---|---|
| Regions, exclusions, take-off, POI | Buildings, corridors with a centreline, region settings |
| Every waypoint, action and planned photo | Terrain, map layers, field-test log |
| All settings | RTH altitude, limits above take-off and sea level: empty |
| Battery settings, including an old calibration factor | A list of calibration flights |

Behaviour that changed on purpose:

- Without a take-off point the verdict is **unknown**, not feasible.
- Height limits are checked against the ground below each point and between waypoints.
- One calibration flight no longer lowers the conservative margin.
- The return after the last line and an emergency return are shown separately.

Regenerating an old mission can give a slightly different route, because corners and barriers are now checked more strictly. Without Regenerate, the stored route stays as it was.

Both versions keep a draft in the browser's storage for `file://` pages, and the browser may share it between them. Save open work as a file in v0.5 before switching.
