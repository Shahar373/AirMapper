import type { MissionType, Project, Settings } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { heightForGsd, nadirGsd } from './camera.ts';
import { isStructure } from './structures.ts';
import { generate, planHeight } from './planner.ts';
import { analyse, type Analysis } from './analysis.ts';
import { geometryIndex } from './coverage.ts';

export type AlternativeId = 'eco' | 'balanced' | 'quality' | 'max';
export type Difference = { key: keyof Settings; from: string | number | null; to: string | number | null };
export type Alternative = { id: AlternativeId; settings: Settings; analysis: Analysis; index: number; fits: boolean; experimental: boolean; differs: Difference[] };
export type AlternativesResult = {
  alternatives: Alternative[]; tried: number;
  /** Hard limits taken from the user's settings. No alternative may break them. */
  limits: { front: number; side: number; maxHeightM: number; maxGsdCm: number; reservePct: number };
};
const KEYS: (keyof Settings)[] = ['type', 'planBy', 'heightM', 'frontOverlap', 'sideOverlap', 'obliquePitch', 'doublePitch', 'sparsePitch', 'sparseLineSpacingM', 'sparseFrontOverlap', 'ratio', 'secondPitch', 'facadeGsdCm', 'facadeFront', 'execution', 'altitudeMode', 'bearing', 'speed'];
const NAMES: Partial<Record<keyof Settings, MissionType[]>> = { doublePitch: ['double'], obliquePitch: ['oblique'], sparsePitch: ['sparse', 'selective', 'adaptive'], sparseLineSpacingM: ['sparse', 'selective', 'adaptive'], sparseFrontOverlap: ['sparse', 'selective', 'adaptive', 'altpitch', 'altline'], ratio: ['altpitch', 'altline'], secondPitch: ['altpitch', 'altline'], facadeGsdCm: ['facade', 'perimeter', 'structure', 'levels', 'orbit'], facadeFront: ['facade', 'perimeter', 'structure', 'levels', 'orbit'] };

export function limitsOf(p: Project): AlternativesResult['limits'] {
  const s = p.settings, cam = CAMERAS[s.camera];
  return { front: s.frontOverlap, side: s.sideOverlap, maxHeightM: s.maxHeightM, reservePct: p.battery.reservePct, maxGsdCm: s.maxGsdCm ?? nadirGsd(cam, Math.min(planHeight(s), s.maxHeightM)) * 100 };
}
export function alternatives(p: Project): AlternativesResult {
  const s0 = p.settings, cam = CAMERAS[s0.camera], limits = limitsOf(p), top = Math.min(limits.maxHeightM, heightForGsd(cam, limits.maxGsdCm / 100)), ref = nadirGsd(cam, top); let tried = 0;
  const run = (id: AlternativeId, over: Partial<Settings>): Alternative | null => {
    tried++;
    const settings: Settings = { ...s0, planBy: 'height', heightM: Math.floor(top * 10) / 10, speed: null, preset: 'custom', ...over }, q: Project = { ...p, settings }, g = generate(q);
    if (!g.mission) return null;
    const a = analyse({ ...q, mission: g.mission }, g.issues, 400);
    const bad = a.issues.some(i => i.severity === 'error' && !i.code.startsWith('battery'));
    if (bad) return null;
    const differs = KEYS.filter(k => settings[k] !== s0[k] && (NAMES[k]?.includes(settings.type) ?? true)).map(k => ({ key: k, from: s0[k] as string | number | null, to: settings[k] as string | number | null }));
    return { id, settings, analysis: a, index: geometryIndex(a.coverage!, nadirGsd(cam, settings.heightM), ref), fits: a.feasibility.status === 'feasible', experimental: a.evaluations.some(e => e.evidence.state === 'experimental'), differs };
  };
  const minimal = { frontOverlap: limits.front, sideOverlap: limits.side }, out: Alternative[] = [], walls = p.areas.some(x => x.kind === 'building' && x.obstacleHeight?.valueM != null);
  if (isStructure(s0.type)) {
    for (const [id, type] of [['eco', 'orbit'], ['balanced', 'perimeter'], ['quality', 'structure']] as const) { const a = run(id, { type }); if (a) out.push(a); }
    let best: Alternative | null = null; for (const type of ['structure', 'perimeter', 'facade', 'levels'] as const) for (const k of [1, 0.8]) { const a = run('max', { type, facadeGsdCm: Math.round(s0.facadeGsdCm * k * 100) / 100, standoffM: k === 1 ? s0.standoffM : null }); if (a?.fits && (!best || a.index > best.index + 1e-9)) best = a; } if (best) out.push(best);
    return { alternatives: out, tried, limits };
  }
  const eco = run('eco', { type: 'nadir', ...minimal }); if (eco) out.push(eco);
  const bal = run('balanced', { type: 'sparse', ...minimal }); if (bal) out.push(bal);
  const qual = run('quality', { type: walls ? 'adaptive' : 'double', ...minimal }) ?? (walls ? run('quality', { type: 'double', ...minimal }) : null); if (qual) out.push(qual);
  // Highest index that still fits the conservative energy budget.
  const bearing = qual?.analysis.mission?.gridBearingDeg ?? eco?.analysis.mission?.gridBearingDeg ?? null; let best: Alternative | null = null;
  for (const type of (walls ? ['adaptive', 'double', 'sparse', 'nadir'] : ['double', 'sparse', 'nadir']) as MissionType[]) for (const k of [1, 0.85, 0.7]) for (const extra of [0, 0.05]) for (const pitch of type === 'double' ? [-75, -65] : [0]) {
    const heightM = Math.floor(top * k * 10) / 10, over = { frontOverlap: Math.round(Math.max(limits.front, Math.min(0.9, limits.front + extra)) * 1e4) / 1e4, sideOverlap: Math.round(Math.max(limits.side, Math.min(0.85, limits.side + extra)) * 1e4) / 1e4 };
    if (heightM < 15 || (extra && over.frontOverlap === limits.front && over.sideOverlap === limits.side)) continue;
    const a = run('max', { type, heightM, bearing, ...over, ...(type === 'double' ? { doublePitch: pitch } : {}) });
    if (a && a.fits && (!best || a.index > best.index + 1e-9)) best = a;
  }
  if (best) out.push(best);
  return { alternatives: out, tried, limits };
}
