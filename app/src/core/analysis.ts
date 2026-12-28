import type { Issue, Mission, Project } from './types.ts';
import { isStructure } from './structures.ts';
import { CAMERAS } from './defaults.ts';
import { projectFrame, planHeight } from './planner.ts';
import { comparePlan, predictCaptures } from './execution.ts';
import { simulate } from './simulate.ts';
import { batteryResult } from './energy.ts';
import { coverage, passOverlap } from './coverage.ts';
import { areaIssues, missionIssues, settingIssues } from './validate.ts';
import { polyArea } from './geo.ts';
import { toPoly } from './avoid.ts';
import { nadirGsd } from './camera.ts';
import { flown, legHeights } from './elevation.ts';
import { analyseReturns } from './returns.ts';
import { evaluatePass } from './smart3d.ts';
import { timing } from './timing.ts';
import { missionProfile } from './calibration.ts';
import { feasibility } from './feasibility.ts';
import { complexity } from './complexity.ts';

/**
 * Everything the interface shows about the current project. Pure: same project, same result.
 * `quick` leaves out the two slow parts, coverage and the way home from every point. It is used while the full result is being calculated.
 */
export function analyse(p: Project, extra: Issue[] = [], cells = 1500, quick = false) {
  const f = projectFrame(p), m = p.mission && flown(p, p.mission, f), areaM2 = p.areas.filter(a => a.kind === 'region').reduce((s, a) => s + polyArea(toPoly(f, a)), 0);
  const base = { frame: f, areaM2, gsd: p.settings.type === 'manual' ? null : nadirGsd(CAMERAS[p.settings.camera], planHeight(p.settings)) }, pre = [...extra, ...settingIssues(p), ...areaIssues(p, f)];
  if (!m || !m.waypoints.length) return { ...base, mission: null, sim: null, battery: null, predicted: null, comparison: null, coverage: null, overlaps: [], evaluations: [], returns: null, legs: [], timing: null, complexity: null, feasibility: feasibility(null, null, pre), issues: pre };
  const predicted = predictCaptures(m, p.pois, CAMERAS[p.settings.camera], f), comparison = m.origin === 'auto' ? comparePlan(m.captures, predicted.captures, f) : null;
  const sim = simulate(p, m), battery = batteryResult(sim.wh, p.battery, missionProfile(m, sim)), hasRegion = p.areas.some(a => a.kind === 'region' || a.kind === 'building' && a.obstacleHeight?.valueM != null);
  const cov = !quick && hasRegion && predicted.captures.length ? coverage(p, predicted.captures, f, cells) : null;
  const overlaps = m.origin === 'auto' ? m.passes.map(q => ({ pass: q, overlap: q.distanceM === undefined ? passOverlap(p, q, q.minHeightM ?? planHeight(p.settings)) : null })) : [], evaluations = m.origin !== 'manual' ? m.passes.map(q => evaluatePass(p, q)) : [];
  const time = m.origin === 'manual' ? null : timing(p, m, f), legs = legHeights(p, m, f), returns = quick ? null : analyseReturns(p, m, f, sim), issues = [...pre, ...missionIssues(p, m, f, { predicted, comparison, battery, coverage: cov, sim, returns, legs, evaluations, timing: time })];
  // A structure mission is judged by its walls, so its GSD is the coarsest planned facade GSD.
  const wallGsd = isStructure(p.settings.type) ? evaluations.filter(e => e.pass.distanceM !== undefined).flatMap(e => e.angles.map(a => a.gsdCm / 100)) : [];
  return { ...base, ...(wallGsd.length ? { gsd: Math.max(...wallGsd) } : {}), mission: m as Mission | null, sim, battery, predicted, comparison, coverage: cov, overlaps, evaluations, returns, legs, timing: time, complexity: complexity(m, f, predicted.captures.length), feasibility: feasibility(sim, battery, issues), issues };
}
export type Analysis = ReturnType<typeof analyse>;
