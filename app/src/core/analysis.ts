import type { Issue, Mission, Project } from './types.ts';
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

/** Everything the interface shows about the current project. Pure: same project, same result. */
export function analyse(p: Project, extra: Issue[] = [], cells = 1500) {
  const f = projectFrame(p), m = p.mission, areaM2 = p.areas.filter(a => a.kind === 'region').reduce((s, a) => s + polyArea(toPoly(f, a)), 0);
  const base = { frame: f, areaM2, gsd: p.settings.type === 'manual' ? null : nadirGsd(CAMERAS[p.settings.camera], planHeight(p.settings)) }, pre = [...extra, ...settingIssues(p), ...areaIssues(p, f)];
  if (!m || !m.waypoints.length) return { ...base, mission: null, sim: null, battery: null, predicted: null, comparison: null, coverage: null, overlaps: [], issues: pre };
  const predicted = predictCaptures(m, p.pois, CAMERAS[p.settings.camera], f), comparison = m.origin === 'auto' ? comparePlan(m.captures, predicted.captures, f) : null;
  const sim = simulate(p, m), battery = batteryResult(sim.wh, p.battery), hasRegion = p.areas.some(a => a.kind === 'region');
  const cov = hasRegion && predicted.captures.length ? coverage(p, predicted.captures, f, cells) : null;
  const overlaps = m.origin === 'auto' ? m.passes.map(q => ({ pass: q, overlap: passOverlap(p, q, planHeight(p.settings)) })) : [];
  return { ...base, mission: m as Mission | null, sim, battery, predicted, comparison, coverage: cov, overlaps, issues: [...pre, ...missionIssues(p, m, f, { predicted, comparison, battery, coverage: cov })] };
}
export type Analysis = ReturnType<typeof analyse>;
