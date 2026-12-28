// Long calculations, written once for the worker and for the main thread.
import type { Project } from '../core/types.ts';
import { alternatives, type AlternativesResult } from '../core/alternatives.ts';
import { analyse, type Analysis } from '../core/analysis.ts';
import { limiting, split, type Limits, type Split } from '../core/optimize.ts';
import { projectFrame } from '../core/planner.ts';

export type Jobs = { alternatives: AlternativesResult; limiting: Limits | null; split: Split };
export type JobName = keyof Jobs;
export function run<K extends JobName>(k: K, p: Project): Jobs[K] {
  if (k === 'alternatives') return alternatives(p) as Jobs[K];
  if (k === 'limiting') return limiting(p, analyse(p, [], 200)) as Jobs[K];
  return split(p, p.mission?.gridBearingDeg ?? p.settings.bearing ?? 0) as Jobs[K];
}
const each = (k: JobName, r: unknown, fn: (a: Analysis, p: Project | null) => void) => { if (k === 'alternatives') for (const a of (r as AlternativesResult).alternatives) fn(a.analysis, null); if (k === 'split' && r) for (const s of (r as NonNullable<Split>).sorties) fn(s.analysis, s.project); };
/** Functions cannot be sent between threads, so the coordinate frame is left out and made again on the other side. */
export const pack = <K extends JobName>(k: K, r: Jobs[K]): Jobs[K] => { each(k, r, a => { (a as { frame: unknown }).frame = null; }); return r; };
export const unpack = <K extends JobName>(k: K, r: Jobs[K], p: Project): Jobs[K] => { each(k, r, (a, q) => { a.frame = projectFrame(q ?? p); }); return r; };
