// Pinhole camera, ENU world (x east, y north, z up), metres and radians unless named *Deg.
// Pitch follows the DJI/Litchi convention: 0 = horizon, -90 = nadir.
export const rad = d => d * Math.PI / 180;
export const deg = r => r * 180 / Math.PI;

const FULL_FRAME_DIAG_MM = Math.hypot(36, 24);

export function makeCamera({ widthPx, heightPx, sensorWmm, sensorHmm, eqFocalMm }) {
  const focalMm = eqFocalMm * Math.hypot(sensorWmm, sensorHmm) / FULL_FRAME_DIAG_MM;
  return {
    widthPx, heightPx, focalMm,
    fPx: focalMm / (sensorWmm / widthPx),
    hfov: 2 * Math.atan(sensorWmm / 2 / focalMm),
    vfov: 2 * Math.atan(sensorHmm / 2 / focalMm),
    dfov: 2 * Math.atan(Math.hypot(sensorWmm, sensorHmm) / 2 / focalMm),
  };
}
// Sensor size is derived from the Sony IMX586 (8000 x 6000 px at 0.8 um); DJI publishes only 1/2" and 24 mm eq.
const SENSOR = { sensorWmm: 6.4, sensorHmm: 4.8, eqFocalMm: 24 };
export const MA2_12MP = makeCamera({ widthPx: 4000, heightPx: 3000, ...SENSOR });
export const MA2_48MP = makeCamera({ widthPx: 8000, heightPx: 6000, ...SENSOR });

export const nadirGsd = (cam, h) => h / cam.fPx;

/** GSD (m/px) at the principal point of an oblique view of flat ground. */
export function obliqueGsd(cam, h, pitchDeg) {
  const offNadir = rad(90 + pitchDeg);
  const cross = h / (cam.fPx * Math.cos(offNadir));
  return { cross, along: cross / Math.cos(offNadir) };
}

/** World direction of the ray through pixel (u,v); v grows downwards. */
export function pixelRay(cam, headingDeg, pitchDeg, u, v) {
  const x = (u - cam.widthPx / 2) / cam.fPx, y = (v - cam.heightPx / 2) / cam.fPx;
  const h = rad(headingDeg), p = rad(pitchDeg);
  const f = [Math.sin(h) * Math.cos(p), Math.cos(h) * Math.cos(p), Math.sin(p)];
  const r = [Math.cos(h), -Math.sin(h), 0];
  const d = [Math.sin(h) * Math.sin(p), Math.cos(h) * Math.sin(p), -Math.cos(p)]; // image down
  const w = [0, 1, 2].map(i => f[i] + x * r[i] + y * d[i]);
  const n = Math.hypot(...w);
  return w.map(c => c / n);
}

/** Corner intersections with the plane z = groundZ (TL,TR,BR,BL). null = ray at/above the horizon. */
export function footprint(cam, pos, headingDeg, pitchDeg, groundZ = 0) {
  const { widthPx: W, heightPx: H } = cam;
  return [[0, 0], [W, 0], [W, H], [0, H]].map(([u, v]) => {
    const d = pixelRay(cam, headingDeg, pitchDeg, u, v);
    if (d[2] >= -1e-6) return null;
    const t = (groundZ - pos[2]) / d[2];
    return [pos[0] + t * d[0], pos[1] + t * d[1]];
  });
}

/** Nadir spacing; camera long side is across track (heading = track). */
export function nadirSpacing(cam, h, frontOverlap, sideOverlap) {
  const g = nadirGsd(cam, h);
  return { alongTrack: cam.heightPx * g * (1 - frontOverlap), betweenLines: cam.widthPx * g * (1 - sideOverlap) };
}

export const translationBlurPx = (speed, exposureS, gsd) => speed * exposureS / gsd;
/** Image displacement caused by gimbal rotation during a time span (exposure or readout). */
export const rotationShiftPx = (cam, rateDegS, seconds) => cam.fPx * rad(rateDegS) * seconds;
