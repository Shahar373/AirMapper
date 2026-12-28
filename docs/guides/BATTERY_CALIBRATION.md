# Battery calibration guide

Until calibration, the battery estimate is a wide range from a general model fitted to DJI's published figures.

## What to record

One flight with a mission from AirMapper, light wind, and at least 8 minutes in the air:

1. Battery percentage at take-off and right after landing.
2. Flight time, wind, temperature.
3. The mission file that was really flown.

Mission panel → Energy and optimisation → Calibrate battery. Open the flown project first, because its prediction is compared with the measured use.

## How the numbers are used

| Rule | Reason |
|---|---|
| The correction is a weighted mean of all flights, pulled towards the uncorrected model | One flight has wind, temperature and rounding errors |
| The conservative factor (1.45) never changes by itself | One good flight does not prove a small margin |
| From three flights on, a lower factor is suggested, never below 1.15 or below the worst flight | It stays the user's decision |
| The reserve (30% by default) is subtracted once | |
| Reported 20-30 minutes of flight is not treated as a full discharge | The charge at landing is unknown |

## Good practice

- Fly the same mission twice in opposite directions when there is wind.
- Do T09 (hover and cruise) to separate time-based and speed-based use.
- Record again after a change of battery, propellers, season or firmware.
- Keep one later flight out of the calibration and check the prediction against it.
