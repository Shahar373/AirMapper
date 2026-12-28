# Golden CSV files

These files were written by hand from [LITCHI_CSV_SPEC.md](../../../docs/research/LITCHI_CSV_SPEC.md), not by AirMapper. `app/tests/golden.test.ts` describes the same flights as missions and requires the exporter to produce the same bytes. A mistake that exporter and importer share would therefore be found here.

| File | Covers |
|---|---|
| `curved-distance.csv` | Curved Turns, distance interval, turn without photos, two pitches, corner size |
| `curved-time.csv` | Time interval, negative and fractional altitude, fractional pitch |
| `straight-actions.csv` | Tilt, stay in milliseconds, photo, rotate, video start and stop, gimbal mode 0 |
| `poi.csv` | Heading and gimbal towards a point of interest |

All positions are in open sea. **None of these files has been imported into Litchi or flown.** The specification itself comes from third-party documentation.
