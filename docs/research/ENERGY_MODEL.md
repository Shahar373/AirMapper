# Energy model

## What is known

| Quantity | Value | Class |
|---|---|---|
| Rated energy | 40.42 Wh | Published |
| Hover time, best speed time, range | 33 min, 34 min at 5 m/s, 18.5 km | Published |
| Mean power in hover and at 5 m/s | 73.5 W, 71.3 W | Estimate from published values |
| Power at other speeds | Curve below | Estimate |
| Practical endurance | 20-30 min | Owner report |
| Battery health, cold effect, gimbal and camera load, gusts | None | **Unknown** |
| Anything measured by this project | None | T09 is planned to provide it |

## Power curve

Rotary-wing form (P-16), fitted to the three published anchors:

```
P(v) = P_profile (1 + 3 v^2 / U^2) + P_induced sqrt( sqrt(1 + v^4/(4 v0^4)) - v^2/(2 v0^2) ) + c v^3
```

Fit: profile 53.8 W, induced 19.7 W, c = 0.0182, v0 = 4.66 m/s. Tip speed 120 m/s and propeller radius 0.0914 m are assumptions.

| Airspeed (m/s) | 0 | 2 | 3 | 5 | 8 | 10 | 12 | 15 |
|---|---|---|---|---|---|---|---|---|
| Power (W) | 73.5 | 72.8 | 72.2 | 71.3 | 74.8 | 82.1 | 94.4 | 123.8 |

Three anchors fix three parameters, so agreement with them proves nothing. The split between induced and profile power should not be read as physical truth. Values above 10 m/s are the least certain.

## Mission energy

| Part | Model |
|---|---|
| Straight leg | `P(airspeed) x distance / ground speed` |
| Accelerate and brake | Extra time `v / a` per stop, a = 2 m/s2 assumed |
| Turn | Path at turn speed plus 3 s allowance |
| Hover, settle, capture delay | `P(wind speed) x time` |
| Climb | `P(0) x t + m g dh / 0.6` |
| Descent | `0.95 P(0) x t`; no energy recovery assumed |
| Transit and return | Same leg model with wind |
| Take-off, landing | 20 s hover allowance |

The 2 m/s2, 3 s, 0.6, 0.95 and 20 s values are assumptions to calibrate. Example overhead for 50 m height and 50 m transit each way: 78 s and 1.7 Wh.

**Wind.** Airspeed is the vector difference of ground velocity and wind:

```
airspeed = sqrt( (v + w cos b)^2 + (w sin b)^2 )       b = angle between track and wind origin
```

In the model, an 8 m/s wind raises the cost of a 1 km out-and-back at 5 m/s from 3.96 to 4.86 Wh along the wind and to 4.42 Wh across it. Lines *across* the wind are therefore cheaper at equal ground speed. Return to home should always be checked against a headwind.

## Budget and reserve

```
usable = 40.42 x health x (start charge - reserve)          reserve = 30% by default, configurable
feasible if   mission energy (pessimistic) <= usable
```

- Full healthy battery, 30% reserve: 28.3 Wh, about 23 min of modelled hover.
- The reserve is subtracted **once**. The owner's 20-30 min is a separate observation. No reserve is subtracted from it, because the charge at which those flights ended is unknown.
- The reserve is a landing reserve. Return energy is part of the mission, not taken from the reserve.

## Uncertainty

Until calibration AirMapper shows a range, never one number.

| Case | Multiplier |
|---|---|
| Optimistic | 0.95 |
| Central | 1.00 |
| Pessimistic, used for feasibility | 1.45 |

These are engineering choices, not statistics. The pessimistic factor turns DJI's 33 min into about 23 min at full discharge, inside the owner's range.

## Calibration in the application (since v1.0.0-RC1)

One multiplier, a weighted mean of flights in the logarithm, pulled towards 1:

```
weight of a flight = 1 / (sd^2 + extra^2)       sd = max(12%, spread of the flights)
prior weight       = 1 / 25%^2
extra              = 15% other kind, 10% other wind, 8% other battery, 15% no profile
```

A conservative factor below 1.45 needs three similar flights. All percentages are choices of this project. See `guides/BATTERY_CALIBRATION.md`.

## Calibration plan

1. T09 records battery percentage, voltage, time and wind for hover and for 3, 5 and 8 m/s in both directions.
2. Fit one multiplier first. Fit more parameters only when residuals justify them.
3. Keep at least one later flight out of the fit as a check.
4. The reported percentage is coarse and may not be linear in energy. Use long segments and avoid the ends of the charge range.
5. Store the calibration locally with its date, battery and conditions.

Research datasets exist for the DJI Matrice 100 (P-17) and other aircraft (P-18, P-19). They inform the model form. Their watts must not be scaled to this aircraft.
