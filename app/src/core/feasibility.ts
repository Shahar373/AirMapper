import type { Issue } from './types.ts';
import type { batteryResult } from './energy.ts';

export type FeasibilityStatus = 'feasible' | 'infeasible' | 'unknown';
export type Feasibility = {
  status: FeasibilityStatus;
  /** survey: only the flight between the first and the last waypoint is known. */
  scope: 'complete' | 'survey' | 'none';
  /** Issue codes behind the status. */
  reasons: string[];
  /** Energy verdict on its own. `maybe`: fits only without the conservative factor. */
  battery: 'fits' | 'maybe' | 'no' | 'unknown';
};
/**
 * One verdict for the whole mission. Feasible needs a complete route, no error and the conservative energy inside the budget.
 * A partial calculation can prove that a mission is infeasible, never that it is feasible.
 */
export function feasibility(sim: { complete: boolean } | null, battery: ReturnType<typeof batteryResult> | null, issues: Issue[]): Feasibility {
  if (!sim || !battery) return { status: 'unknown', scope: 'none', reasons: [], battery: 'unknown' };
  const scope = sim.complete ? 'complete' as const : 'survey' as const, errors = [...new Set(issues.filter(i => i.severity === 'error').map(i => i.code))];
  const energy = sim.complete ? battery.fits ? 'fits' : battery.fitsNominal ? 'maybe' : 'no' : battery.fitsNominal ? 'unknown' : 'no';
  if (errors.length) return { status: 'infeasible', scope, reasons: errors, battery: energy };
  if (!sim.complete) return { status: 'unknown', scope, reasons: ['no-takeoff'], battery: energy };
  return { status: battery.fits ? 'feasible' : 'infeasible', scope, reasons: [], battery: energy };
}
