# Known limitations of v1.0.0-RC1

## Not verified

- No mission from AirMapper has been flown, and no CSV has been imported into the owner's Litchi account.
- The battery model is not calibrated. The range is a planning choice, not a statistic.
- How many waypoints Litchi flies reliably on this aircraft. No source gives a measured number. The complexity level is a heuristic.
- Whether `-1` in an interval column really means "no photos" on the owner's Litchi version. The mission-wide interval must be 0.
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
- The geometry index and "suitable for reconstruction" are geometry. They do not predict WebODM quality and know nothing about texture, glass or light.
- Clearance is only checked against entered and loaded data. Gaps are reported, but a complete model can still miss wires and new buildings. See *What stays unresolved about clearance* in the terrain guide.
- Planning at exactly the height limit over terrain can give an explicit error of a few centimetres, for example 50.1 m. Lower the planned height by a metre.
- The default second angle of the double grid is -75 degrees. For walls, -45 to -60 is better in the final study. The default was not changed, so that existing habits and comparisons stay valid until T10.
- Extreme settings, such as 90% overlap at 20 m, can give tens of thousands of waypoints. The calculation can be stopped, but drawing 39,900 waypoints pauses the page for up to about a second. Above 20,000 waypoints no mission is created.

## Product limits

- One aircraft, one battery, Litchi on Android.
- GeoTIFF: 4326, 3857, 2039 and WGS 84 UTM only. No vertical datum conversion.
- Online maps depend on the service allowing pages from `file://`.
- Very large images or terrain are left out of the automatic draft. Save the project file.
- `rotationdir` and the height reference of unusual CSV files are reported on import; a rotation direction is not kept.
- At 150% browser zoom on a small screen a long project name is cut. It is shown as a tooltip.
- The 3D view uses parallel projection and sorts surfaces by depth, so very long, thin objects can overlap incorrectly on steep terrain.
- The 50 m height limit comes from a secondary source. The pilot must check the current rules.
