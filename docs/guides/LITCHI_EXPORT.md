# Litchi export guide

The AirMapper project file is the master copy. The CSV is an execution copy and holds less.

## Steps

1. Export Litchi CSV. Read the **Checks** tab. Errors block the download until they are acknowledged or fixed.
2. Import the file into [Litchi Hub](https://hub.flylitchi.com/). According to Litchi, the legacy Hub closes on 1 January 2027.
3. Compare waypoint count, heights, headings and pitches with the preview.
4. Set everything in the next table by hand.
5. Look at the route again in the Litchi app, at the site, before take-off.

## Settings that the CSV does not contain

| Setting | Value | If it is wrong |
|---|---|---|
| Path Mode | As in the export window | Curved Turns ignores waypoint actions. Straight Lines stops at every waypoint |
| Heading Mode | Waypoint Defined (Custom) | The camera looks in the wrong direction |
| Mission-wide photo interval | **0** | Extra photos during transits |
| Camera | Photo, Single, 12MP, 4:3, JPEG | GSD, overlap and interval differ from the plan |
| Shutter | As in the export window or faster | More blur |
| Auto Record | Off | Video prevents photos |
| Finish Action | Chosen on purpose | The battery estimate assumes a return to take-off |
| Signal lost, RTH altitude | Set in Litchi and DJI Fly | An emergency return flies straight and ignores the planned detours |
| Above Ground | Off | Terrain heights would be corrected twice |
| Rotations, focus, cruising speed | As in the export window | |

## What the exporter checks

- The file is read back and the photos are predicted from the file. Missing or extra photos are an error.
- Unsupported behaviour is reported, never dropped: actions in Curved Turns, more than 15 actions, stays over 32 s, legs outside 0.6-1999 m, 48 MP intervals.
- Notes for heights from terrain, gimbal schedules, and heading that turns along an orbit.

## Not known until a flight

Exact trigger position, whether the interval restarts precisely at each waypoint, the real shape of curved turns, and the timing of gimbal interpolation. T01-T06 answer these questions.
