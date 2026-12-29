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
| The conservative factor (1.45) never becomes smaller by itself | One good flight does not prove a small margin |
| From three **similar** flights on, a lower factor is suggested, never below 1.15 or below the worst flight | It stays the user's decision |
| A lower factor is used only for missions that three similar flights support. For all others it goes back to at least 1.45, and the battery card says why | A grid flight says little about stop-and-capture |
| The reserve (30% by default) is subtracted once | |
| Reported 20-30 minutes of flight is not treated as a full discharge | The charge at landing is unknown |

## Which flights are similar

Every record keeps a profile of its mission. A flight is similar when all of these hold:

| Property | Similar means | If not, extra spread |
|---|---|---|
| Kind | Same group: continuous lines, many short legs, stops, climbing, structure | 15% |
| Wind | Within 3 m/s of the planned wind | 10% |
| Battery | Usable capacity within 5% | 8% |
| No profile (records from v0.9) | Never similar | 15% |

Other flights still move the correction, but less. The spreads and limits are planning choices, not measurements. The card shows *supported*, *partial*, *different* or *unknown*.

A manual conservative factor above 1.45 is always kept. Nominal and conservative energy are always shown as two numbers.

## Assumptions in short

Power curve from DJI's published endurance; 3 m/s climb and 2 m/s descent in planning; 2 m/s² acceleration; 20 s for take-off and landing; no recovery in descent; constant wind; 40.42 Wh at 100% health. Details: [energy model](../research/ENERGY_MODEL.md).

## Good practice

- Fly the same mission twice in opposite directions when there is wind.
- Do T09 (hover and cruise) to separate time-based and speed-based use.
- Record again after a change of battery, propellers, season or firmware.
- Keep one later flight out of the calibration and check the prediction against it.
