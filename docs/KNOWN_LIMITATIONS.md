# Known limitations of v0.9

## Not verified

- No mission from AirMapper has been flown, and no CSV has been imported into the owner's Litchi account.
- The battery model is not calibrated. The range is a planning choice, not a statistic.
- Sensor size and focal length are derived from published figures. The 0.027 s readout, 0.3 s trigger delay, 0.3 s settling and 60°/s gimbal rate are planning values.
- Continuous alternating pitch and heading that turns along an orbit are experimental.
- Tests ran on GitHub's Windows machines with Chrome and Edge, not on the owner's computer.

## Model limits

- Ground coverage and occlusion use only terrain and objects that were entered. Trees, wires, balconies and missing buildings are unknown.
- Buildings are straight prisms with flat roofs.
- Terrain layers are stored with at most 512 cells per side. The loss is shown.
- Shadows fall on level ground at the foot of each object.
- Wind is constant. The curve that Litchi flies between waypoints is not documented; the whole corner triangle plus 1.5 m is checked instead.
- An emergency return is assumed to climb, fly straight and land. AirMapper does not control it.
- The search for line direction, region order and oblique lines is heuristic. It does not prove the best plan.
- The geometry index compares plans of one site and does not predict WebODM quality.

- Extreme settings, such as 90% overlap at 20 m, can give thousands of waypoints and pause the page for several seconds.

## Product limits

- One aircraft, one battery, Litchi on Android.
- GeoTIFF: 4326, 3857, 2039 and WGS 84 UTM only. No vertical datum conversion.
- Online maps depend on the service allowing pages from `file://`.
- Very large images or terrain are left out of the automatic draft. Save the project file.
- The 3D view uses parallel projection and sorts surfaces by depth, so very long, thin objects can overlap incorrectly on steep terrain.
- The 50 m height limit comes from a secondary source. The pilot must check the current rules.
