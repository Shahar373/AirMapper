// How much a mission asks of the phone. Litchi flies this aircraft by Virtual Stick: the phone computes every movement and streams it,
// so many short legs and gimbal moves are more ways to fail. Documented limits and own heuristics are kept apart.
import type { Mission, XY } from './types.ts';
import { dist, type Frame } from './geo.ts';
import { LIMITS } from '../litchi/schema.ts';

/** documented: stated by Litchi. heuristic: a planning choice of this project, not measured on the aircraft. */
type ReasonCode = 'limit' | 'over-99' | 'brief-legs' | 'gimbal-moves' | 'restarts' | 'heading-moves';
export type ComplexityReason = { code: ReasonCode; count: number; basis: 'documented' | 'heuristic' };
export type Complexity = {
  waypoints: number; photos: number; perPhoto: number | null; shortestLegM: number | null; shortestLegS: number | null;
  /** Legs that last less than BRIEF_S. */
  briefLegs: number; restarts: number; gimbalMoves: number; stops: number; actions: number;
  /** Waypoints the planner left out because they change nothing: not a photo place, a turn, a height or a clearance. */
  saved: number; level: 'low' | 'medium' | 'high'; reasons: ComplexityReason[];
};
/** DJI documents 5-25 commands a second for Virtual Stick. A leg below one second gets as few as five. */
export const BRIEF_S = 1;
export function complexity(m: Mission, f: Frame, photos: number): Complexity {
  const w = m.waypoints, q: XY[] = w.map(x => f.xy(x.at)), curved = m.path === 'curved'; let shortM = Infinity, shortS = Infinity, brief = 0, restarts = 0, moves = 0, turns = 0;
  for (let i = 0; i < w.length - 1; i++) {
    const a = w[i]!, b = w[i + 1]!, L = Math.hypot(dist(q[i]!, q[i + 1]!), b.heightM - a.heightM), T = L / Math.max(0.1, a.speed); shortM = Math.min(shortM, L); shortS = Math.min(shortS, T); if (T < BRIEF_S) brief++;
    if (a.trigger.kind !== 'none') restarts++; if (a.pitch.mode === 'fixed' && b.pitch.mode === 'fixed' && Math.abs(a.pitch.deg - b.pitch.deg) > 0.5) moves++;
    if (a.role === 'capture' && b.role === 'capture' && a.heading.mode === 'fixed' && b.heading.mode === 'fixed' && Math.abs(((a.heading.deg - b.heading.deg + 540) % 360) - 180) > 1) turns++;
  }
  const actions = w.reduce((s, x) => s + x.actions.length, 0), stops = curved ? 0 : w.length, reasons: ComplexityReason[] = [], because = (code: ComplexityReason['code'], count: number, basis: ComplexityReason['basis']) => { reasons.push({ code, count, basis }); };
  if (w.length > LIMITS.waypoints) because('limit', w.length, 'documented'); if (w.length > 99 && restarts) because('over-99', w.length, 'documented'); if (brief) because('brief-legs', brief, 'heuristic'); if (moves > 20) because('gimbal-moves', moves, 'heuristic'); if (turns > 20) because('heading-moves', turns, 'heuristic'); if (restarts > 60) because('restarts', restarts, 'heuristic');
  const level = w.length > LIMITS.waypoints || brief > 20 || moves > 60 && restarts > 60 ? 'high' : reasons.length ? 'medium' : 'low';
  return { waypoints: w.length, photos, perPhoto: photos ? w.length / photos : null, shortestLegM: w.length > 1 ? shortM : null, shortestLegS: w.length > 1 ? shortS : null, briefLegs: brief, restarts, gimbalMoves: moves, stops, actions, saved: m.savedWaypoints ?? 0, level, reasons };
}
