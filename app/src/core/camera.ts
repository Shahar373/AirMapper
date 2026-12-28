import type { CameraProfile, XY } from './types.ts';
import { clipConvex, deg, rad, ringArea } from './geo.ts';

export const fPx = (c: CameraProfile) => c.focalMm / (c.sensorWmm / c.widthPx);
export const fov = (c: CameraProfile) => {
  const a = (d: number) => deg(2 * Math.atan(d / 2 / c.focalMm));
  return { h: a(c.sensorWmm), v: a(c.sensorHmm), d: a(Math.hypot(c.sensorWmm, c.sensorHmm)) };
};
/** Ground sampling distance straight down, metres per pixel. */
export const nadirGsd = (c: CameraProfile, h: number) => h / fPx(c);
export const heightForGsd = (c: CameraProfile, gsd: number) => gsd * fPx(c);

type V3 = [number, number, number];
export type Axes = { f: V3; r: V3; d: V3 };
/** World axes (east, north, up): forward, image right, image down. */
export function cameraAxes(headingDeg: number, pitchDeg: number): Axes {
  const h = rad(headingDeg), p = rad(pitchDeg), sh = Math.sin(h), ch = Math.cos(h), sp = Math.sin(p), cp = Math.cos(p);
  return { f: [sh * cp, ch * cp, sp], r: [ch, -sh, 0], d: [sh * sp, ch * sp, -cp] };
}
/** Beyond this ratio of ray length to centre-ray length, ground detail is too coarse to count as covered. */
export const USABLE_RANGE_RATIO = 2;
/** Horizontal distance from the aircraft to the image centre on flat ground. */
export const centreOffset = (h: number, pitchDeg: number) => h * Math.tan(rad(90 + pitchDeg));

/**
 * Usable ground footprint on flat ground `h` metres below the camera, relative to the point below the camera.
 * Order: far left, far right, near right, near left. null when the image centre is at or above the horizon.
 */
export function footprint(c: CameraProfile, h: number, headingDeg: number, pitchDeg: number): XY[] | null {
  const f = fPx(c), cs = Math.sin(rad(-pitchDeg));
  if (h <= 0 || cs < 0.05) return null;
  const { f: F, r: R, d: D } = cameraAxes(headingDeg, pitchDeg), W = c.widthPx / 2 / f, H = c.heightPx / 2 / f;
  // Depth along the optical axis at which a ray meets the ground is limited, so the far edge never runs to infinity.
  const maxDepth = USABLE_RANGE_RATIO * h / cs, cp = Math.cos(rad(-pitchDeg));
  const top = Math.max(-H, cp < 1e-9 ? -Infinity : (h / maxDepth - cs) / cp);
  return ([[-W, top], [W, top], [W, H], [-W, H]] as XY[]).map(([x, y]) => {
    const z = F[2] + y * D[2], t = h / -z;
    return [t * (F[0] + x * R[0] + y * D[0]), t * (F[1] + x * R[1] + y * D[1])];
  });
}
/** Pixel size on the ground, metres: across the view and along it, at near edge, centre and usable far edge. */
export function gsdRange(c: CameraProfile, h: number, pitchDeg: number) {
  const f = fPx(c), s = Math.sin(rad(-pitchDeg)), k = Math.cos(rad(-pitchDeg)), H = c.heightPx / 2 / f;
  const at = (y: number) => { const z = s + y * k, depth = h / z; return { across: depth / f, along: depth / f / z }; };
  const far = Math.max(-H, k < 1e-9 ? -Infinity : (s / USABLE_RANGE_RATIO - s) / k);
  return { near: at(H), centre: at(0), far: at(far) };
}
/** Overlap of a footprint with itself moved by `shift` metres in direction `dirDeg`: shared area / area. */
export function shiftOverlap(fp: XY[], shift: number, dirDeg: number): number {
  const dx = shift * Math.sin(rad(dirDeg)), dy = shift * Math.cos(rad(dirDeg));
  const c = clipConvex(fp, fp.map(p => [p[0] + dx, p[1] + dy] as XY));
  return c.length < 3 ? 0 : Math.abs(ringArea(c)) / Math.abs(ringArea(fp));
}
/** Overlap between two footprints: shared area / area of the first. */
export function pairOverlap(a: XY[], b: XY[]): number {
  const c = clipConvex(a, b);
  return c.length < 3 ? 0 : Math.abs(ringArea(c)) / Math.abs(ringArea(a));
}
/** Largest spacing in direction `dirDeg` that keeps at least `overlap`. */
export function spacingFor(fp: XY[], overlap: number, dirDeg: number): number {
  let lo = 0, hi = 1;
  while (shiftOverlap(fp, hi, dirDeg) > overlap) hi *= 2;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (shiftOverlap(fp, m, dirDeg) >= overlap) lo = m; else hi = m; }
  return lo;
}

export const motionBlurPx = (speed: number, exposureS: number, gsd: number) => speed * exposureS / gsd;
/** Slowest shutter (as 1/x) that keeps blur inside the limit. */
export const shutterFor = (speed: number, gsd: number, maxBlurPx: number) => Math.ceil(speed / (maxBlurPx * gsd));

export type SpeedLimit = { speed: number; limit: 'interval' | 'blur' | 'aircraft' | 'gimbal' };
/** Fastest ground speed that keeps photo spacing and blur inside their limits. */
export function captureSpeedLimit(o: { spacingM: number; intervalS: number; exposureS: number; gsd: number; maxBlurPx: number; maxSpeed: number }): SpeedLimit {
  const all: SpeedLimit[] = [{ speed: o.spacingM / o.intervalS, limit: 'interval' }, { speed: o.maxBlurPx * o.gsd / o.exposureS, limit: 'blur' }, { speed: o.maxSpeed, limit: 'aircraft' }];
  return all.reduce((a, b) => b.speed < a.speed ? b : a);
}

/** Tests ground points against one camera. Coordinates are relative to the point below the camera. */
export function makeViewTest(c: CameraProfile, h: number, headingDeg: number, pitchDeg: number) {
  const { f: F, r: R, d: D } = cameraAxes(headingDeg, pitchDeg), f = fPx(c), W = c.widthPx / 2 / f, H = c.heightPx / 2 / f;
  const maxDepth = USABLE_RANGE_RATIO * h / Math.max(1e-6, Math.sin(rad(-pitchDeg)));
  return (dx: number, dy: number): boolean => {
    const z = dx * F[0] + dy * F[1] - h * F[2];
    if (z <= 0 || z > maxDepth) return false;
    return Math.abs(dx * R[0] + dy * R[1]) <= W * z && Math.abs(dx * D[0] + dy * D[1] - h * D[2]) <= H * z;
  };
}
