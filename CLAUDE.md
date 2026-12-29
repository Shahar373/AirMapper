# AirMapper: rules for the development session

Read `PROJECT_STATE.md` first. It says what is done, what is verified and what comes next.

## Product

AirMapper is a free, personal, local browser application that plans photogrammetry missions.

| Item | Approved value |
|---|---|
| Aircraft | DJI Mavic Air 2 (the only aircraft) |
| Controller | DJI RC-N1 |
| Mission execution | Litchi for DJI Drones on Android |
| Planning device | Windows desktop, current Chrome and Edge |
| Processing (outside the app) | WebODM / OpenDroneMap |
| Battery | One. Owner reports about 20-30 minutes of practical flight; not calibrated |

- **Primary research objective:** find out whether this aircraft can do efficient Smart 3D or Smart Oblique style capture through Litchi, including automated gimbal pitch changes between photos, with minimal battery use.
- **Primary product objective:** the most useful photogrammetric coverage from one battery.

## Approved product requirements

- Double-click `index.html`; it must run from `file://`.
- No installation, local server, backend, Python, Node, Docker, paid API, paid cloud or application account for the user. Build tools are allowed during development only.
- JavaScript and CSS are bundled locally.
- Hebrew (RTL) and English (LTR), with professional English terminology.
- A clean interface inspired by Litchi Mission Hub with selected DJI Pilot 2 concepts. Components are original and assets are properly licensed.
- Export Litchi CSV, import supported Litchi CSV, save and load local project files.
- Static 2D and 3D planning, footprint visualisation, visibility analysis and terrain geometry.
- Online imagery and terrain may need internet. Project editing, geometry, calculations and imported data must work offline.

### Exclusions

Flight animation, simulator, simulation timeline, standalone photogrammetry calculator, image processing, integrated WebODM processing, direct aircraft control, Android app, additional aircraft, unnecessary cloud infrastructure.

## Architecture constraints

- The mission model keeps four things apart: planned camera poses, navigation waypoints, camera actions, and execution capabilities. Only the exporter translates to Litchi primitives.
- The exporter reports anything Litchi cannot represent. **Unsupported behaviour is never silently discarded.**
- **Required overlap, resolution, coverage and battery reserve are never silently reduced.** When a mission is infeasible, show transparent alternatives.
- Classic-script (IIFE) bundle only. No ES module scripts, no `fetch()` of local files, no workers loaded from a file URL. See `docs/research/BROWSER_FEASIBILITY.md`.

## Engineering honesty

- Never invent specifications, API behaviour, performance measurements or hardware results.
- Never report a simulation or a code review as a physical aircraft test. Only a flight on the exact configuration earns **VERIFIED**.
- Capability classes: VERIFIED, DOCUMENTED, EXPERIMENTAL, UNSUPPORTED, UNKNOWN. Keep hardware, SDK, Litchi, CSV and end-to-end reliability in separate columns.
- A `localhost` demonstration is not evidence of `file://` compatibility.
- A coarse or old terrain model never guarantees obstacle clearance.
- More images do not mean better 3D. Photos from one camera centre add no stereo baseline. Pixel GSD is not effective resolution.
- Battery estimates are shown as ranges until calibrated. The reserve is subtracted once. Reported 20-30 minutes is not assumed to be full discharge.
- Never invent the owner's launch location or present arbitrary coordinates as ready to fly.

## Working rules

- Single development session. Do not delegate to other agents or parallel sessions.
- Talk to Shahar in Hebrew. Code and technical documents are in English. Hebrew executive summaries and user documentation are provided.
- Four phases only (`ROADMAP.md`). Stop at each phase boundary for independent review. Phase 4 is open: v1.0.0-RC1 waits for review and for the owner's field tests. **Do not publish the final v1.0.0, and do not mark anything as verified in flight, before Shahar has sent the results.** There is no fifth phase.
- Work on `development`. Do not merge into `main` without review. Avoid extra branches.
- Keep `PROJECT_STATE.md`, `CHANGELOG.md` and the documents in step with the real state.

## Commands

```bash
node --test prototypes/reference-models/*.test.mjs fixtures/litchi/*.test.mjs   # Phase 1
cd app && npm ci
npm run typecheck && npm test
npm run package          # builds ../dist and ../release/AirMapper-v<version>.zip (version in app/package.json)
npm run e2e              # tests the ZIP through file://; needs playwright (see .github/workflows/ci.yml)
node scripts/study.ts    # regenerates docs/research/STRATEGY_STUDY.md
node scripts/final-study.ts   # regenerates docs/research/SMART3D_FINAL_STUDY.md and .csv (a few minutes)
node scripts/matrix.ts   # regenerates docs/SMART3D_CAPABILITY_MATRIX.md
node scripts/perf.mjs    # measures the built app, writes docs/PERFORMANCE.md (--check: no file); needs playwright
node scripts/screenshots.mjs [pattern]   # docs/screenshots and the pictures of the Hebrew guide; needs playwright (then reduce the PNG files to 256 colours: they are in the ZIP)
```

`npm test` includes three stress suites of 500 random missions (`tests/stress-*.test.ts`). A random mission that ever failed goes into `fixtures/regression-seeds.json` and stays there. `node scripts/e2e.mjs --only "part of a name"` runs single browser tests.

The Hebrew field guides in `docs/field-tests/*_HE.md` are the source of two pages in the ZIP (`scripts/markdown.mjs`).

`dist/` is generated and ignored by git. The ZIPs in `release/` are committed so the owner can download them. Never overwrite the ZIP of an earlier version.

`prototypes/file-protocol/README.md` explains how to build and run the browser prototype.
