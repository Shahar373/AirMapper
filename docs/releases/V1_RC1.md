# AirMapper v1.0.0-RC1

Release candidate for review. **Not the final v1.0.0.** No mission has been flown and no file has been imported into Litchi. The final release follows the owner's validation.

Package: `release/AirMapper-v1.0.0-RC1.zip`, checksum next to it. Extract, then double-click `index.html`. v0.5.0 and v0.9.0 stay available.

## Why this version

v0.9 could plan everything that was asked for. This version makes the answers trustworthy: limits are solved together, every finished route is checked again by separate code, and the application says more clearly what it does not know.

## Corrected

26 findings are handled, 6 from the independent review and 20 from the internal one, together with a new check of F-01 to F-05. Details: `reviews/PHASE4_FINDINGS.md`.

The most important:

- Photo spacing, speed, interval, blur and gimbal limits hold together, also with a time trigger or a manual speed.
- "Move, then hold" really leaves time to settle before each photo.
- Overlap lost through a manual speed is an error, no longer a warning.
- The exporter checks the rounded numbers that stand in the file.
- "Seen" and "suitable for reconstruction" are two numbers for walls.
- Relief comes from all terrain layers; gaps in the surface model are reported.
- A CSV import names everything that it cannot keep.
- A passed test with stops no longer counts as proof for photos while flying.

## Better to use

- Heavy missions are calculated in the background, with progress and a stop button. 13,129 waypoints take 1.5 s, and the page never waits longer than 0.3 s.
- The method list starts short. Experimental methods and methods for buildings are one click away.
- The pass table explains the speed: every limit, its value and which one decides.
- A new section shows the execution complexity, with the source of each reason.
- The export window lists what is not yet confirmed in flight, and with which test it would be.
- Three demo projects with an invented site.

## Smart 3D: result of the final study

3,709 plans on 11 synthetic sites, compared at equal quality. All of it is a model.

- For a map, a nadir grid is enough.
- For walls, a double grid with a second angle of 45 to 60 degrees and 60% to 70% side overlap reached the strict target with the least energy on 4 of 5 sites. It uses only documented functions.
- Adaptive hybrid was never the cheapest, but stayed a valid choice on 4 of 5 sites with buildings.
- Alternating the pitch between photos gave no energy advantage that this model can prove, and it depends on behaviour that nobody has confirmed on this aircraft.

## In the package

| File | Content |
|---|---|
| `index.html` | The application |
| `README_HE.html` | Quick start (Hebrew) |
| `GUIDE_HE.html` | Advanced guide (Hebrew) |
| `LITCHI_CHECKLIST_HE.html` | First import, without a flight (Hebrew) |
| `FIELD_VALIDATION_HE.html` | Field tests with forms to print (Hebrew) |
| `field-tests/generator.html` | Makes the test files from a start point chosen on site |
| `examples/` | 3 demo projects, 11 example projects, KML, GeoJSON, GeoTIFF, CSV. All in open sea |
| `screenshots/` | Six pictures |
| `docs/` | Feature matrix, capability matrix, final study, energy assumptions, known limitations, test results, review documents, guides |

## Known limitations

`KNOWN_LIMITATIONS.md`. The three that matter most: nothing is verified in flight; the battery range is not calibrated; clearance is only known for objects that were entered.

## Before the final v1.0.0

1. Independent review of this package.
2. Owner: check in Chrome and Edge on the real computer; import into Litchi without a flight.
3. Owner: T01 to T03 and T09. This covers stop-and-capture and the battery.
4. Owner: T04 and T05, which continuous capture, the default, depends on. Then at least three logged mapping flights.
5. T08 and T10 for the choice of strategy. T06 only if the experimental methods should stay.
6. Correct defaults, capability states and documents from the results.
