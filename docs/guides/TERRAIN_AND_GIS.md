# Terrain and GIS guide

## Heights: what is relative to what

| Name | Measured from |
|---|---|
| Relative altitude | The take-off point. This is what the Litchi CSV contains |
| Above ground (AGL) | The ground below that point |
| Orthometric | Mean sea level, through a geoid model such as EGM2008 or the Israeli geoid |
| Ellipsoidal | The WGS 84 ellipsoid |
| Surface clearance | The highest entered or measured surface below that point |

AirMapper **never converts** between orthometric and ellipsoidal heights. It subtracts the height of the take-off point *in the same layer*, so an unknown datum cancels out. If the take-off is outside the layer, a typed height is used only when it states the same reference and datum. Otherwise the layer is shown but not used.

## Importing a GeoTIFF

Layers tab → Elevation data → Import GeoTIFF. The file stays on the computer.

| Topic | Support |
|---|---|
| Coordinate systems | EPSG:4326, 3857, 2039 (Israel TM), 32636, and other WGS 84 UTM zones. Others are refused with their name |
| No coordinate system in the file | The user chooses; the resulting location is shown before import |
| DTM | Bare ground: used for height above ground |
| DSM, or DEM of unknown kind | Upper surface: used for clearance, not as proof of bare ground |
| NoData | Stays unknown. It never becomes 0 and is never filled from neighbours |
| Large files | Read in windows and from overviews, reduced to at most 512 cells per side. A ground model keeps the mean, a surface model the highest value. The error of this step is shown |
| Units other than metres, rotated grids | Refused with a clear message |

Ask the data supplier for the vertical system. A wrong choice only matters when a typed height is mixed with the layer; it can then cause an error of about 20 m in Israel.

## Free online elevation

[Mapterhorn](https://mapterhorn.com/) tiles of the Copernicus GLO-30 model: 30 m cells, surface model, 2011-2015, stated accuracy better than 4 m (90%). It works from `file://` and was tested there. It helps to see slopes. It **cannot** guarantee clearance: buildings, trees and wires are missing or smoothed.

## Altitude modes

| Mode | Meaning |
|---|---|
| Above the highest ground of the region | One height per region (as in v0.5) |
| Fixed above take-off | One height for the whole mission |
| Follow the ground | Height above ground stays in a tolerance band |
| Hold the target GSD | Same, with the height from the GSD |
| Follow the surface | Height above the DSM |
| Manual profile | Heights typed along the main direction |

With following, waypoints are added where a straight leg would leave the band, down to the shortest leg that Litchi accepts. The ground is sampled along **every** leg, including transits, the flight out and home, at a third of a terrain cell or 5 m, whichever is smaller. Speed is reduced where the slope would need more than 3 m/s up or 2 m/s down. What still leaves the band is reported.

In Litchi, keep *Above Ground* off. The heights are already corrected.

## What stays unresolved about clearance

AirMapper compares the route with what was entered. It can prove a conflict. **It can never prove that the way is free.**

| Open question | What the app does | What the pilot must do |
|---|---|---|
| Wires, masts, cranes, trees and buildings that nobody entered | Nothing: they are unknown | Walk the route |
| No DSM, only a DTM | Checks height above ground only | Treat clearance as unknown |
| Holes in the DSM | Warns with the length without a check. The lowest clearance covers only the rest | As above |
| Objects smaller than a cell (30 m online, or 1/512 of an imported file) | Takes the highest of the four cells around a point, but the model may have smoothed the object | Enter it as an obstacle |
| Age of the model | Shows the date when the file has one | Compare with the site |
| Stated uncertainty of the DSM | Added to the surface height. Unknown uncertainty is **not** replaced by a guess | Raise the margin |
| Barometric drift, GNSS error, wind drift | One constant horizontal uncertainty (1.5 m); no vertical one for the aircraft | Keep a margin of at least 10 m |
| The curve that Litchi really flies | Checks the whole corner triangle plus the horizontal uncertainty | Watch the first corner; T08 |
| Emergency return | Checks a straight way home at the entered height against known objects | Set the return height above everything |

Planning at exactly the height limit over terrain can give a waypoint slightly above it, for example 50.1 m, because the run-in lies outside the region. This is an explicit error. Lower the planned height by a metre.

## Elevation profile

The profile button opens a chart of altitude, ground, surface, buildings, the height limit and waypoints along the route. Unknown ground is hatched. The table view has the same numbers.

## Map layers

| Kind | Notes |
|---|---|
| Local orthophoto | GeoTIFF with 8-bit bands, for example the WebODM orthophoto. A reduced copy is stored in the project |
| XYZ | `{z}/{x}/{y}` address. Reversed rows (TMS) are refused |
| WMS | Must support EPSG:3857 |
| WMTS | Web Mercator matrix, as an address pattern or as a KVP service |

Order, opacity, visibility, attribution, source date and resolution are kept per layer. **Test connection** says why a layer is empty: no internet, blocked by the browser (CORS), HTTP error, no image, or no answer in time. A page opened from `file://` cannot work around a service that does not allow other origins.

## High-resolution imagery of Israel

No additional free source with a clearly stated open licence was found in December 2026. Access to national orthophotos was the subject of a [petition by the Public Knowledge Workshop](https://www.hasadna.org.il/?p=6068). Technical access to a municipal server is not a licence. Use a service you are allowed to use, or an orthophoto that you made yourself. An access key inside an address is stored in the project file: remove it before sharing the file.

If all services are down, drawing, planning, imported layers, checks and export still work.
