# Findings of the independent review of v0.5.0

Reviewed commit: `4540855`. Status after the first milestone of Phase 3. Regression tests: `app/tests/review.test.ts`, plus browser tests in `app/scripts/e2e.mjs`.

| Finding | v0.5.0 behaviour | Correction | Evidence |
|---|---|---|---|
| **F-01 HIGH** Missing take-off | Energy without the flight out and back was compared with the whole battery | Three verdicts: feasible, infeasible, unknown. Without a take-off point only the survey is calculated and labelled, the battery at landing is not shown, and no verdict is green. A survey that alone exceeds the budget is infeasible | Four `F-01` tests: missing, distant and moved take-off, alternatives; one browser test |
| **F-02 HIGH** Local altitude | Every waypoint was compared with the *highest* region offset | `core/elevation.ts` compares every waypoint and every leg with the ground below that point. Unknown ground is reported with its length. Separate optional limits above take-off and above sea level; an ellipsoidal height is never used as sea level | Three `F-02` tests, with positive and negative offsets, a pit between two valid waypoints, uncertainty, unknown ground |
| **F-03 HIGH** Curved turns | Only the chord of a corner was tested, once, before the final radius | The whole triangle between the cut points and the waypoint is tested exactly against barriers that are enlarged by the clearance *and* a horizontal uncertainty. The radius shrinks step by step and is tested after each step. Changes are reported. The mission check repeats the test for edited and imported routes and offers Straight Lines | Four `F-03` tests: narrow passage, concave barrier, sharp corner, manual edit; 49 points per corner re-measured independently |
| **F-04 HIGH** Return meaning | One "return" leg stood for everything | Detour waypoints after the last line have the role `return`. **Return path analysis** separately tests a straight return from the end, the farthest point, selected waypoints and ten positions along the route | Three `F-04` tests |
| **F-05 MEDIUM** Battery uncertainty | One flight replaced the factor | A list of flights. The factor is a weighted mean pulled towards the baseline. The conservative factor never changes by itself; a value is suggested from three flights on, never below 1.15 or the worst flight | Two `F-05` tests, one browser test |

## Generated return geometry

1. After the last capture line the planner looks for the shortest way to the take-off point around No Fly areas and obstacles, at the altitude of the last waypoint.
2. Each corner of that way becomes a waypoint with the role `return`. They are in the CSV and are flown by Litchi.
3. The last waypoint is **not** above the take-off point. The remaining straight leg depends on the Finish Action or on the pilot.

An emergency return can start anywhere. AirMapper assumes: climb to the entered RTH altitude if lower, fly straight home, land. This is an assumption about the aircraft. AirMapper neither controls nor predicts what the aircraft will do, and the planned detour does not protect an emergency return.

## Limits that remain

- Litchi does not document its curve. A swing *outside* the corner triangle is covered only by the horizontal uncertainty (default 1.5 m).
- The spread assumed for the calibration (25% for the model, 12% for one flight) is a project choice, not a measurement.
- Horizontal uncertainty is constant. Wind drift and GNSS multipath can exceed it.
