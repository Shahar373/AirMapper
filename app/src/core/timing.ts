// Checks the finished route, not the settings: what happens around every photo of a continuous flight when the route is flown at the
// planned speeds. It shares no formula with the planner that chose the spacing and the speed, so it can find mistakes there.
import type { Mission, Project, XY } from './types.ts';
import { CAMERAS } from './defaults.ts';
import { exposureWindow } from './capture.ts';
import { fPx } from './camera.ts';
import { dist, rad, type Frame } from './geo.ts';
import { elevation } from './elevation.ts';
import { resolveAttitude } from './execution.ts';
import { settingsOf } from './planner.ts';

export type TimingCode = 'interval' | 'blur' | 'gimbal-blur' | 'gimbal-rate' | 'settle' | 'hold';
export type TimingViolation = { code: TimingCode; waypoint: number; value: number; limit: number };
export type PhotoTiming = {
  waypoint: number; speed: number; /** Seconds since the photo before it, along the route. null for the first photo. */ sinceS: number | null;
  blurPx: number; gimbalBlurPx: number; /** Image shift between the first and the last sensor row. Distortion, not blur. */ skewPx: number; gimbalSkewPx: number;
  /** Gimbal speed while the shutter may be open, degrees per second. */ rate: number; /** Seconds the gimbal has been still before the photo, and stays still after its command. */ settledS: number; heldS: number;
};
export type Timing = { photos: PhotoTiming[]; violations: TimingViolation[]; worst: { intervalS: number | null; blurPx: number; gimbalBlurPx: number; skewPx: number; rate: number }; transitions: number };

export function timing(p: Project, m: Mission, f: Frame): Timing {
  const out: Timing = { photos: [], violations: [], worst: { intervalS: null, blurPx: 0, gimbalBlurPx: 0, skewPx: 0, rate: 0 }, transitions: 0 }; if (m.path !== 'curved') return out;
  const w = m.waypoints, pos = w.map(x => f.xy(x.at)), att = resolveAttitude(w, pos, p.pois, f), e = elevation(p, f), byPass = new Map(m.passes.map(q => { const a = p.areas.find(x => x.id === q.regionId); return [q.id, { s: a ? settingsOf(p, a) : p.settings, q }] as const; }));
  const flag = (code: TimingCode, waypoint: number, value: number, limit: number) => { out.violations.push({ code, waypoint, value, limit }); };
  // Clock and gimbal along the route.
  const t = [0], rate: number[] = []; for (let i = 0; i < w.length - 1; i++) { const T = dist(pos[i]!, pos[i + 1]!) / Math.max(0.01, w[i]!.speed), a = att[i]!.pitch, b = att[i + 1]!.pitch, d = a === null || b === null ? 0 : Math.abs(b - a); t.push(t[i]! + T); rate.push(T > 0 ? d / T : 0); if (d > 0.5) out.transitions++; if (d > 0.5 && rate[i]! > p.settings.gimbalRate * 1.01) flag('gimbal-rate', i, rate[i]!, p.settings.gimbalRate); out.worst.rate = Math.max(out.worst.rate, rate[i]!); }
  const still = (i: number) => (rate[i] ?? 0) < 0.5 ; let last: number | null = null;
  for (let i = 0; i < w.length - 1; i++) {
    const g = w[i]!.trigger; if (g.kind === 'none') continue; const o = byPass.get(w[i]!.passId ?? '') ?? { s: p.settings, q: null }, s = o.s, cam = CAMERAS[s.camera], F = fPx(cam), v = w[i]!.speed, L = dist(pos[i]!, pos[i + 1]!), step = g.kind === 'distance' ? g.valueM : g.valueS * v, n = step > 0 ? Math.floor((L + 1e-3) / step) + 1 : 0, win = exposureWindow(s), exp = 1 / s.shutterInv;
    for (let k = 0; k < n; k++) {
      const at = t[i]! + k * step / v, u = L ? Math.min(1, k * step / L) : 0, q: XY = [pos[i]![0] + (pos[i + 1]![0] - pos[i]![0]) * u, pos[i]![1] + (pos[i + 1]![1] - pos[i]![1]) * u], z = w[i]!.heightM + (w[i + 1]!.heightM - w[i]!.heightM) * u, ground = e.ground(q), range = o.q?.distanceM ?? Math.max(1, z - ground.zM), gsd = range / F;
      let r = 0; for (let j = i; j < rate.length && t[j]! < at + win - 0.01; j++) if (t[j + 1]! > at) r = Math.max(r, still(j) ? 0 : rate[j]!);
      let settled = i === 0 ? Infinity : 0; if (k > 0 && still(i)) settled = at - t[i]!; for (let j = i - 1; (k === 0 || still(i)) && j >= 0 && still(j); j--) { settled += t[j + 1]! - t[j]!; if (settled > 5) break; if (j === 0) settled = Infinity; }
      let held = still(i) ? t[i + 1]! - at : 0; for (let j = i + 1; still(i) && j < rate.length && still(j) && held < 5; j++) held += t[j + 1]! - t[j]!;
      const since = last === null ? null : at - last; last = at; const px = rad(1) * F, x: PhotoTiming = { waypoint: i, speed: v, sinceS: since, blurPx: v * exp / gsd, gimbalBlurPx: r * exp * px, skewPx: v * cam.readoutS / gsd, gimbalSkewPx: r * cam.readoutS * px, rate: r, settledS: settled, heldS: held }; out.photos.push(x);
      if (since !== null && since < s.intervalS - 0.02) flag('interval', i, since, s.intervalS);
      if (x.blurPx > s.maxBlurPx * 1.01) flag('blur', i, x.blurPx, s.maxBlurPx); else if (x.blurPx + x.gimbalBlurPx > s.maxBlurPx * 1.01) flag('gimbal-blur', i, x.blurPx + x.gimbalBlurPx, s.maxBlurPx);
      if (o.q?.mode === 'hold') { if (settled < s.gimbalSettleS - 0.02) flag('settle', i, settled, s.gimbalSettleS); if (held < win - 0.02) flag('hold', i, held, win); }
      const b = out.worst; b.intervalS = since === null ? b.intervalS : Math.min(b.intervalS ?? Infinity, since); b.blurPx = Math.max(b.blurPx, x.blurPx); b.gimbalBlurPx = Math.max(b.gimbalBlurPx, x.gimbalBlurPx); b.skewPx = Math.max(b.skewPx, x.skewPx + x.gimbalSkewPx);
    }
  }
  return out;
}
