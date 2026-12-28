# `file://` prototype

Research only. **Not production code.** It tests what a browser allows when a page is opened by double click.

- To try it: open `dist/index.html`. The Windows procedure and results are in `docs/research/BROWSER_FEASIBILITY.md`.
- To rebuild: `npm install`, then `npm run build`.
- To rerun the automated test (needs Playwright with Chromium): `node run-browser-test.mjs [some.tif]`.

`results/` holds the last run: Chromium on Linux, 2026-12-28. Three rows fail by design (module script, sibling `fetch()`, sibling worker), because the browser blocks them. The Copernicus and Overpass rows also failed.

The page contacts OpenFreeMap, AWS, the Petah Tikva open-data server, Overpass and OpenStreetMap unless `?offline` is added to the address.
