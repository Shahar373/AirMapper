# Reference models

Research only. **Not production code.** Small implementations of the equations in `docs/research/`, used to produce and check reference numbers.

```bash
node --test prototypes/reference-models/*.test.mjs
```

```bash
node prototypes/reference-models/tables.mjs
```

`results.txt` is the saved table output. These are calculations, not aircraft measurements. The energy curve is fitted to three published DJI figures and is uncalibrated.
