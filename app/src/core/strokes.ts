// Shared vocabulary of the route generator.
import type { Area, CapturePurpose, GimbalSchedule, MissionType, Settings, XY } from './types.ts';
import type { SpeedLimit } from './camera.ts';
import type { CaptureSolution } from './capture.ts';
import { dist } from './geo.ts';
import type { Band } from './follow.ts';

export type View = { pitch: number; yaw: number };
export type PassSpec = {
  purpose: CapturePurpose; bearing: number; pitch: number; front: number; side: number | null; lineSpacingM: number | null;
  schedule?: GimbalSchedule; photoSpacingM?: number;
  /** Interleaved pitches: one cycle per line, repeated. `obliqueFront` is the overlap that the secondary pitches must reach. */
  cycles?: number[][]; obliqueFront?: number;
  /** Several photos from every position. */
  views?: View[];
  /** Only lines that look at the surroundings of buildings. */
  near?: boolean;
};
export type PassGeometry = { photoSpacingM: number; maxLineSpacingM: number; speed: number; limit: SpeedLimit; footprint: XY[]; solution: CaptureSolution };
/** A straight photo line on the ground (`shift`) or in the air. `altM` fixes the height; otherwise the pass decides. */
export type Line = { kind: 'line'; a: XY; b: XY; course: number; hdg: number; pitch: number; cycle: number[] | null; geo: PassGeometry; altM: number | null; shift: boolean; /** Length at both ends that may be cut without losing required coverage. */ slackM: number };
export type Pose = { q: XY; hdg: number; pitch: number; altM: number };
export type Chain = { kind: 'chain'; poses: Pose[]; geo: PassGeometry };
export type Item = Line | Chain;
export type Option = { items: Item[]; start: XY; end: XY; length: number };
export type PreparedPass = {
  target: Area; type: MissionType; s: Settings; spec: PassSpec; geo: PassGeometry; lineSpacing: number; options: Option[];
  /** Planned height above the reference surface (upper end), and the smallest height above it that spacing allows for. */
  h: number; hMin: number;
  /** Constant height above take-off, or a band to follow. */
  altM: number; band: ((q: XY) => Band | null) | null; hardLo: boolean;
  minAltM: number; distanceM?: number; share?: number; ownBarrier?: string;
};
export const itemEnds = (i: Item): [XY, XY] => i.kind === 'line' ? [i.a, i.b] : [i.poses[0]!.q, i.poses[i.poses.length - 1]!.q];
export function option(items: Item[]): Option {
  let length = 0, last: XY | null = null;
  for (const i of items) { const [a, b] = itemEnds(i); if (last) length += dist(last, a); length += i.kind === 'line' ? dist(a, b) : i.poses.reduce((s, q, k) => k ? s + dist(q.q, i.poses[k - 1]!.q) : 0, 0); last = b; }
  return { items, length, start: items.length ? itemEnds(items[0]!)[0] : [0, 0], end: last ?? [0, 0] };
}
