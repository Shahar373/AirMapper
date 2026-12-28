# Smart 3D research

## What commercial systems do

| System | Method | Relevance |
|---|---|---|
| DJI Smart Oblique, Zenmuse P1 | Gimbal cycles through up to 5 angles in flight. Edge sections shoot only the angles that see the target. Speed changes by section and no photos are taken in turns (DJI-5) | Good planning ideas. Uses an enterprise aircraft and payload |
| Matrice 4 oblique | Five directions in one route (DJI-5) | Not available on the Mavic Air 2 |
| DJI Smart 3D Capture | A rough model first, then a close route around it. Known here from reseller sources (grade E) | Two stages; conflicts with one battery |
| Litchi Hub 3D mapping | 1, 2 or 4 separate oblique passes on paid plans (LIT-2) | Litchi itself uses separate passes |
| Pix4D | At least 75% front and 60% side; double grid with camera 10-35 deg off nadir for city facades; photo every 5-10 deg around a building (PIX-1) | Default values |
| QGroundControl | Turnaround distance, refly at 90 deg, optional capture in turns, polygon splitting (QGC-1) | Survey option model |
| ODM | 75-80% front and 65-70% side; cross-grid with a slight forward tilt gives similar 3D results at lower overlap (ODM-1) | Direct match for the processing tool |

DroneDeploy and UgCS pages could not be read. Dronelink evidence covers capture intervals only.

## What the literature supports

1. **Oblique photos improve geometry.** Adding them to nadir blocks reduced systematic "dome" error (P-1, P-3) and improved precision, best with 20-35 deg off nadir (P-2).
2. **A minority can be enough for calibration.** P-3 suggests at least about 10% oblique images at 20-45 deg. That concerns doming, not facade completeness.
3. **More overlap is not always better** (P-2).
4. **Selecting views can beat flying more.** Submodular and reconstructability methods choose useful, diverse views under a length budget (P-5, P-6, P-7, P-8).
5. **Facades need oblique views** (P-10, P-11).
6. **Rolling shutter matters** unless it is modelled (P-15).

The papers use other aircraft and sites, and most were read only as abstracts or excerpts. They support ranking, not predicted accuracy.

## Main finding: the photo interval is the budget

**Corrected in Phase 2.** Phase 1 used one analytic model with equal photo counts for strategies that fly different routes. It stays in `prototypes/reference-models/strategies.mjs` as a documented baseline. The production planner computes real routes, and [STRATEGY_STUDY.md](STRATEGY_STUDY.md) replaces the general conclusion: the battery benefit of alternating pitch is a **scenario-dependent hypothesis**, small when the photo interval limits speed and larger when it does not.

While the camera interval limits speed:

```
capture time >= number of photos x interval
```

At 3 s, 1/1000 s and 50 m, in this one example, interleaving angles changes the *distance* but hardly the *time*. Between 2 and 5 m/s this aircraft's estimated power is almost flat, about 71-73 W, so energy follows time.

Under the pessimistic energy case and a 30% reserve, one battery supports **about 290 photos at 3 s before any turns**. That estimate is uncalibrated. The useful question is therefore which photos to take, not how fast the gimbal can alternate.

## Strategy comparison

Phase 1 analytic baseline, superseded by [STRATEGY_STUDY.md](STRATEGY_STUDY.md): flat 100 x 100 m area, 50 m height, 80/70 overlap per angle, 3 s interval, 50 m transit each way, 25 m oblique margin. Line spacing uses the nadir footprint. Reproduce it with `node prototypes/reference-models/tables.mjs`. "High" is the pessimistic energy; the budget after reserve is 28.3 Wh.

| Strategy | Photos | Path (m) | Time (min) | Energy (Wh) | High (Wh) | Fits |
|---|---|---|---|---|---|---|
| 8 Nadir grid | 60 | 800 | 4.8 | 5.9 | 8.5 | Yes |
| 9 Double grid, nadir | 120 | 1500 | 8.3 | 10.1 | 14.6 | Yes |
| 6 Nadir grid + sparse cross obliques | 130 | 1700 | 9.1 | 11.1 | 16.1 | Yes |
| 4 Stop-and-capture, 3 angles, no edge margin | 180 at **60 centres** | 700 | 13.5 | 16.4 | 23.8 | Yes |
| 1 Continuous alternating pitch | 224 | 1450 | 14.1 | 17.3 | 25.1 | Yes |
| 3 Alternating line pitch, double grid | 224 | 2800 | 14.5 | 17.5 | 25.4 | Yes |
| 2 Continuous triple pitch | 336 | 1450 | 20.4 | 25.0 | 36.2 | **No** |

If 2 s proves reliable, strategies 1 and 3 fall to about 10 min. At 40 m height and 3 s, both exceed the pessimistic budget. For 200 x 150 m at 75/70, only strategies 6, 8 and 9 fit.

**Read with care.** Strategy 1 covers two pitches in one grid direction, while strategy 3 covers two grid directions. Strategy 4 has no edge margin, so it covers less. Strategies 5 and 7 depend on the site and were not modelled. Equal photo count does not mean equal coverage.

## Evaluation of the nine strategies

Scale: low, medium, high. Quality ratings are expectations from geometry and literature, not measurements.

| | 1 Alternating pitch | 2 Triple pitch | 3 Line pitch | 4 Stop, multi-angle | 5 Directional oblique | 6 Selective oblique | 7 Adaptive hybrid | 8 Nadir grid | 9 Double grid |
|---|---|---|---|---|---|---|---|---|---|
| Main benefit | Two angles along one path | Three angles | Two angles, stable gimbal | Controlled angle | Targets known facades | Best use of few photos | Fits effort to structure | Efficient orthophoto | More crossing views |
| Ground coverage | High | High | High | High | Medium | High | High | High | High |
| Facade coverage | Medium, 2 directions | Medium-high | High, 4 directions | Medium | High on chosen sides | Medium | High where needed | Low | Low at nadir, medium when tilted |
| Viewpoint diversity | Medium | Medium | High | Low per photo; shared centres | Medium | Medium-high | High | Low | Medium |
| Overlap per angle | Halves unless spacing is halved | One third unless corrected | Lower per direction | Kept | Kept on target | Lower for obliques by design | Computed per surface | Kept | Kept |
| Photos (example) | 224 | 336 | 224 | 180 | Not modelled | 130 | Not modelled | 60 | 120 |
| Execution time | 14.1 min | 20.4 min | 14.5 min | 13.5 min | Not modelled | 9.1 min | Not modelled | 4.8 min | 8.3 min |
| Energy cost | Medium | High | Medium | Medium-high; stops uncertain | Medium | Low-medium | Medium | Low | Low-medium |
| Gimbal movement | Every photo | Every photo | Only in turns | At stops | Between passes | Between passes | Between sections | None | None |
| Aircraft yaw | Turns | Turns | Turns | Turns, more for side views | Many changes | Turns | Many changes | Turns | Turns |
| Timing sensitivity | **High** | **Very high** | Low | Low | Low | Low | Low if pitch is fixed per section | Low | Low |
| Litchi fit | Experimental | Experimental | Documented parts | Documented parts | Documented parts | Documented parts | Documented parts | Documented | Documented |
| Field validation | T04-T06 | T04-T06 | T10 | T02, T03, T08 | T10 | T10 | T10 | T01, T05 | T05 |

## Recommendation

| Preset | Pattern | Status |
|---|---|---|
| **Eco** | Nadir grid | Low risk |
| **Balanced** (default) | Nadir grid plus sparse perpendicular obliques at -60 to -65 | Best *expected* quality for energy; a hypothesis until T10 |
| **Quality** | Double grid, line pitches in pairs, about -75 and -60 | Strongest coverage without gimbal motion during capture |
| **Maximum feasible quality** | Best view set inside the battery budget, with selective facade passes | Phase 3 optimiser |
| Continuous alternating pitch | Hold-and-slew export | Off by default until T04-T06 pass |

-60 to -65 is 25-30 deg off nadir, inside the 20-35 deg range from P-2. These are starting values, not optima.

## Algorithms suitable for a local browser

1. **Coverage grid.** Scan-line grid with polygon clipping. Simple and deterministic; Phase 2.
2. **Coverage evaluation.** Sample ground, roofs and facades as cells with normals. Count visible distinct camera centres by direction and incidence. Phase 3.
3. **View selection.** Generate candidate poses on flyable *lines*, then greedily pick segments with the largest new coverage per joule. Diminishing returns suit greedy selection (P-5). Formal guarantees should not be assumed once path costs and gimbal limits are added.
4. **Route.** Order segments with a small local search (`ROUTE_OPTIMIZATION.md`).

Neural methods, full MVS prediction and rough-model-then-refine flights are not recommended for this product.
