// Analytic comparison of acquisition strategies over a flat rectangle. Planning arithmetic, not flight evidence.
// PHASE 1 BASELINE, kept for reference. Strategies with equal photo counts share the same calculation here, so differences between
// them are not meaningful. The production planner in app/src/core computes real routes; see docs/research/STRATEGY_STUDY.md.
import { MA2_12MP as cam, nadirGsd } from './camera.mjs';
import { maxCaptureSpeed } from './capture.mjs';
import { leg, hover, climb, descend, sum, budgetWh, DEFAULTS } from './energy.mjs';

export const BASE = { a: 100, b: 100, h: 50, front: 0.8, side: 0.7, interval: 3, exposureS: 1 / 1000,
  transit: 50, cap: 8, stopSettle: 1.5, turnS: 3 };

/** One lawnmower pass. alt = angles interleaved on each line; frontMul/sideMul thin the pass. */
function pass(p, { alt = 1, frontMul = 1, sideMul = 1, margin = 0, stop = false } = {}) {
  const g = nadirGsd(cam, p.h);
  const same = cam.heightPx * g * (1 - p.front) * frontMul;       // spacing between SAME-angle photos
  const lines = Math.ceil((p.b + 2 * margin) / (cam.widthPx * g * (1 - p.side) * sideMul)) + 1;
  const L = p.a + 2 * margin, stations = Math.floor(L / same) + 1;
  const photos = lines * stations * alt, gap = (p.b + 2 * margin) / (lines - 1);
  if (stop) {                                                      // all angles from the same station
    const per = p.interval * (alt - 1) + p.stopSettle;
    return { photos, stations: lines * stations, e: sum(leg(same, 5, { stop: true }), hover(per)), n: lines * stations, turns: lines - 1, gap, dist: lines * L };
  }
  const { speed, limit } = maxCaptureSpeed({ spacing: same / alt, interval: p.interval, exposureS: p.exposureS, gsd: g, vMax: p.cap });
  const e = sum(Array(lines).fill(leg(L, speed)), Array(lines - 1).fill(sum(leg(gap, Math.min(speed, 5)), hover(p.turnS))));
  return { photos, stations: photos, whole: e, speed, limit, turns: lines - 1, dist: lines * L + (lines - 1) * gap };
}
const finish = (p, name, passes) => {
  const e = sum(climb(p.h), descend(p.h), leg(2 * p.transit, 8, { stop: true }), hover(20),
    passes.map(q => q.whole ?? { t: q.e.t * q.n, e: q.e.e * q.n }));
  return { name, photos: passes.reduce((s, q) => s + q.photos, 0), centres: passes.reduce((s, q) => s + q.stations, 0),
    dist: passes.reduce((s, q) => s + q.dist, 0) + 2 * p.transit, min: e.t / 60, wh: e.e, whHigh: e.e * DEFAULTS.kHigh,
    speed: passes.map(q => q.speed ? +q.speed.toFixed(1) : 'stop').join('/'), fits: e.e * DEFAULTS.kHigh <= budgetWh() };
};
export function compare(over = {}) {
  const p = { ...BASE, ...over }, m = p.h * 0.5;   // oblique margin so the edges are seen from outside
  return [
    finish(p, '8 Nadir grid (baseline)', [pass(p)]),
    finish(p, '9 Double grid, both nadir (baseline)', [pass(p), pass(p)]),
    finish(p, '9b Double grid, both oblique', [pass(p, { margin: m }), pass(p, { margin: m })]),
    finish(p, '1 Continuous alternating pitch, one grid', [pass(p, { alt: 2, margin: m })]),
    finish(p, '1b Same photos flown as two fixed-pitch passes', [pass(p, { margin: m }), pass(p, { margin: m })]),
    finish(p, '2 Continuous triple pitch, one grid', [pass(p, { alt: 3, margin: m })]),
    finish(p, '3 Alternating line pitch, double grid', [pass(p, { margin: m }), pass(p, { margin: m })]),
    finish(p, '4 Stop-and-capture, 3 angles', [pass(p, { alt: 3, stop: true })]),
    finish(p, '6 Nadir grid + sparse cross obliques', [pass(p), pass(p, { sideMul: 2, margin: m })]),
  ];
}
