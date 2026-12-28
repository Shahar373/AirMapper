# Route optimisation

**Status: design proposal.** No optimiser has been written or tested in Phase 1. The only numeric evidence is the strategy comparison in `prototypes/reference-models/strategies.mjs`.

## Decision variables and constraints

| Can be optimised | Hard constraints, never relaxed silently |
|---|---|
| Line direction, start corner, line and region order | Minimum front and side overlap |
| Speed per section, below the capture limit | Maximum GSD |
| Where obliques are flown, pitch groups | Required area and surfaces |
| Transit paths | Battery reserve, height limits, no-fly zones |
| Which *optional* views are included | Minimum photo interval, speed limit, one battery |

If no solution satisfies the constraints, AirMapper says which constraint binds and offers separate, labelled alternatives: smaller area, larger GSD, fewer optional obliques, or two missions. The user chooses.

## Phase 2: basic optimiser

1. **Line direction.** Try every polygon edge direction plus each 5 degrees. For each, generate the full route and cost it. Lines parallel to the long side usually minimise turns; wind and take-off position can change the winner.
2. **Line spacing.** Compute from side overlap, then reduce slightly so whole lines fit. Never widen it.
3. **Start corner.** Try all four with the take-off point and return leg.
4. **Speed.** Use the highest speed allowed by interval and blur. For a fixed photo count, flying slower only adds energy near the flat part of the estimated power curve.
5. **Turns.** No capture in turns. Extend lines by a run-in so speed, heading and pitch are stable before the first required photo.

This is a few hundred complete candidates, which should be cheap to evaluate exhaustively. Run time has not been measured.

## Phase 3: advanced optimiser

- **Regions.** Each region has up to 4 entry choices and some line directions. Small numbers of regions can use exact dynamic programming over subsets. Larger numbers need nearest insertion with 2-opt and entry flips. The switch point must be measured.
- **Selective obliques.** Greedy choice of line segments by new surface coverage per joule, then remove redundant segments and swap to improve.
- **Wind.** Costs depend on direction, so routes are evaluated both ways. Wind is entered by the user as a value and an uncertainty.
- **Gimbal schedule.** Constant pitch per section. Pitch changes go into turns or non-capture legs.
- **Determinism.** Fixed random seed, run in a worker, so the same project gives the same result.

## Alternatives

Objectives: energy, coverage quality and risk. A candidate that another one beats on all three is removed. Named points on the remaining front:

| Name | Selection rule |
|---|---|
| Eco | Lowest energy that meets every hard constraint |
| Balanced | Knee of the quality-energy curve |
| Quality | Highest quality with at least 15% budget margin |
| Maximum feasible quality | Highest quality inside the pessimistic budget |

If two names select the same mission, AirMapper shows it once. Experimental execution, such as continuous alternating pitch, is never chosen automatically.

**Quality score.** Report components, not just one number: share of ground, roof and facade cells with at least 3, 5 and 8 distinct camera centres; direction sectors; GSD; incidence. These thresholds are proposals to calibrate in Phase 4. The score describes *planned geometry*, not predicted reconstruction accuracy.

## Literature basis

Coverage planning surveys and polygon methods (P-12, P-13), disjoint areas (P-14), energy-aware coverage (P-4, P-20), view selection (P-5 to P-8). Those models were tuned to other aircraft.

## Reference value

In the example case, interleaving two pitches cuts path length by 48% but time by about 3% (`SMART3D_RESEARCH.md`). A unit test checks this relation inside the analytic model. This is one scenario, not a general rule; see [STRATEGY_STUDY.md](STRATEGY_STUDY.md).

The production planner tests real routes, line direction and No Fly transit in `app/tests/planner.test.ts`.
