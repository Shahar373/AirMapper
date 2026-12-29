# Advanced mapping

How AirMapper 1.0 plans, what each strategy is for, and what its numbers mean. All results are calculations. Nothing here was flown.

## Rules that every strategy follows

1. Overlap, resolution, coverage and the battery reserve are never lowered silently. A conflict is reported with ways out of it.
2. Overlap is planned for the **smallest** height above ground in the area, not the average.
3. Overlap is evaluated for **each camera angle separately**. An oblique photo between two vertical ones does not count as vertical overlap.
4. Several photos from one position are one viewpoint. They add no stereo baseline between them.
5. No strategy hides that it is experimental. See the [capability matrix](../SMART3D_CAPABILITY_MATRIX.md).

## Choosing a strategy

| Goal | Start with | Why |
|---|---|---|
| Orthophoto, open land | Nadir Grid | Least energy for full ground coverage |
| 3D model with walls | Double Grid, second angle -45 to -60, 60% to 70% side overlap | Reached the strict wall target with the least energy on 4 of 5 sites of the [final study](../research/SMART3D_FINAL_STUDY.md). Needs no building data. The default of -75 shows less of the walls |
| Map first, few buildings | Adaptive hybrid | Vertical grid stays complete; oblique lines are added only while they give walls that are not yet *suitable* |
| Walls matter somewhat, least energy | Fixed Oblique with 80% side overlap | Cheapest for "walls partly suitable". With the default side overlap its equal views overlap too little to hold together safely |
| One building | Polygon orbit or Structure hybrid | Constant distance from every wall |
| Selected walls | Facade | Only the walls that matter |
| Road, stream, fence | Corridor | Lines parallel to the axis |
| Research on Smart Oblique style capture | Alternating lines first, then Alternating pitch | Alternating lines need no gimbal motion during photos |

## What the per-angle table means

| Column | Meaning |
|---|---|
| Photo spacing | Real distance between two photos **with this pitch** on one line |
| Front overlap | Overlap between those two photos |
| Side overlap | Overlap between lines that look in the **same** direction. On an alternating oblique route this is every second line |
| GSD | Pixel size at the image centre. A range means near to far edge |

Below the table: time between photos, motion blur (movement of the aircraft plus rotation of the gimbal), rolling shutter skew, required gimbal rate, and the distance flown during the assumed trigger delay of 0.3 s.

## Seen is not the same as suitable

"Seen from 3 positions" counts views up to 70 degrees from the wall normal. A plain nadir grid reaches 87% of the walls that way and still gives a poor wall. **Suitable** needs three separate camera centres, ray angles that can be matched, at most 60 degrees, a pixel of at most three times the ground pixel, and blur within the limit. Both numbers are geometry. Neither promises a WebODM result.

## Alternating pitch: the main finding

- The CSV can hold it. The export is compared with the plan photo by photo.
- *Alternating pitch* is not one thing. **Rotating during exposure** adds blur, so the flight slows down. **Move, then hold** has no such blur and costs three waypoints for each photo. **Alternating lines** change the angle only in turns and use documented functions. **Stop and capture** needs the most energy.
- On the reference site they need 12.8, 11.3, 10.3 and 22.1 Wh, against 12.3 Wh for the double grid. Differences below 10% are a tie in this model, and the plans do not give the same wall quality. At equal quality, move then hold was never within 10% of the cheapest plan. There is no energy reason to depend on it before T04 to T06.
- Each angle has its own spacing. A 2:1 pattern gives the oblique photos three times the distance between vertical-only photos. AirMapper tightens the spacing until every angle reaches its required overlap.
- It stays experimental until T04, T05 and T06 pass on this aircraft.

## Patterns

Ratios 1:1 to 4:1, three pitches, or an own pattern such as `-90 -90 -50 / -90`. A space separates photos, a slash separates flight lines. The pattern of lines repeats across the area. An area can have its own strategy, ratio and second pitch.

## Structures

Distances are measured from the drawn footprint, also for concave buildings. The stand-off comes from the target facade GSD or is entered. Heights are chosen so that the wall is covered from base to top with the requested vertical overlap; parts that cannot be seen from the lowest allowed height are reported. If the offset ring crosses another building, a No Fly area or itself, AirMapper reports it instead of cutting the corner.

A building without a height cannot be planned. An **estimated** height is marked as such in the list, in the 3D view and in the checks.

## Several regions

Each region or building can have its own strategy, altitude, overlap, pitch, speed, interval, blur limit and order. An empty field follows the mission. AirMapper then searches the order of areas and the entry side of each pass for the shortest transit. A low order number is flown first.

No Capture, No Fly and Obstacle stay different things: no photos, no flight at any height, and no flight below the height plus margin.

## Coverage layers

| Layer | Colour shows | Not included |
|---|---|---|
| Ground, count, overlap | Different camera positions that see a cell | Texture, water, moving objects |
| GSD | Best pixel size across the view | Focus and compression |
| Angular diversity | Largest angle between two views | |
| Oblique | Number of oblique views | |
| Occlusion | Share of views blocked by terrain or entered objects | Trees and objects that were not entered |
| Facade | Share of each wall seen from 3 positions within the incidence limit. The suitable share is listed below the legend | Windows, balconies |
| Clearance | Lowest height above the surface model, or above ground, per leg | Wires, new buildings |
| Shadow | Shadow on level ground at the chosen time | Clouds, terrain shape |

A blocked cell is never counted as seen. An empty area on the map is **not** proof that nothing is there.

## When the mission does not fit

**What limits it** lists the largest energy users and single changes, each planned and calculated in full. Changes that lower the requested quality are marked *Quality trade-off*. **Split into flights** finds the smallest number of parts that each fit with the reserve. Each part is its own project and starts with a charged battery, because there is only one battery and it is recharged between flights.

The Eco, Balanced, Quality and Max alternatives keep the requested overlap, height limit, coarsest GSD and reserve. The geometry index compares plans of one site; it does not predict WebODM quality.
