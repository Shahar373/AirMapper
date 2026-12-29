import type { Issue, Mission, Project, Waypoint } from '../core/types.ts';
import { CAMERAS } from '../core/defaults.ts';
import { dist, type Frame } from '../core/geo.ts';
import { comparePlan, predictCaptures, resolveAttitude } from '../core/execution.ts';
import { latestTest } from '../core/smart3d.ts';
import { ACTION_CODE, HEADER, LIMITS, MAX_ACTIONS } from './schema.ts';

export type ChecklistItem = { code: string; value: string | number; critical: boolean };
export type PreviewRow = { index: number; stops: boolean; heading: number; pitch: number | null; speed: number; photos: number; trigger: string; ignored: number; legM: number | null };
export type Compiled = { csv: string; issues: Issue[]; checklist: ChecklistItem[]; unknowns: { code: string; tests: string[] }[]; preview: PreviewRow[]; photos: number; blocking: boolean };

const num = (x: number, d: number) => { const s = x.toFixed(d); return s.includes('.') ? s.replace(/\.?0+$/, '') || '0' : s; };

/** The waypoint with exactly the numbers that stand in the file. All checks use these, not the unrounded plan. */
export const written = (x: Waypoint): Waypoint => ({ ...x, at: { lat: +x.at.lat.toFixed(8), lon: +x.at.lon.toFixed(8) }, heightM: +x.heightM.toFixed(2), speed: +x.speed.toFixed(2), heading: x.heading.mode === 'fixed' ? { mode: 'fixed', deg: +x.heading.deg.toFixed(1) } : x.heading, pitch: x.pitch.mode === 'fixed' ? { mode: 'fixed', deg: +x.pitch.deg.toFixed(1) } : x.pitch, trigger: x.trigger.kind === 'distance' ? { kind: 'distance', valueM: +x.trigger.valueM.toFixed(2) } : x.trigger.kind === 'time' ? { kind: 'time', valueS: +x.trigger.valueS.toFixed(2) } : x.trigger });

/** Translates a mission to Litchi primitives. Anything Litchi cannot represent becomes an issue; nothing is dropped in silence. */
export function compileLitchi(p: Project, m: Mission, f: Frame, opt: { includeExtra?: boolean } = {}): Compiled {
  const w = m.waypoints.map(written), pos = w.map(x => f.xy(x.at)), att = resolveAttitude(w, pos, p.pois, f), cam = CAMERAS[p.settings.camera], issues: Issue[] = [];
  const mark = (code: string, severity: Issue['severity'], test: (x: Waypoint, i: number) => boolean, params?: Issue['params']) => { const at = w.flatMap((x, i) => test(x, i) ? [i] : []); if (at.length) issues.push({ code, severity, params: { count: at.length, ...params }, waypoints: at }); };
  const curved = m.path === 'curved', active = (x: Waypoint) => x.trigger.kind !== 'none', leg = (i: number) => i < w.length - 1 ? Math.hypot(dist(pos[i]!, pos[i + 1]!), w[i + 1]!.heightM - w[i]!.heightM) : null;
  if (w.length < 2) issues.push({ code: 'lt-few', severity: 'error' });
  if (w.length > LIMITS.waypoints) issues.push({ code: 'lt-many', severity: 'error', params: { max: LIMITS.waypoints } });
  mark('lt-actions-curved', 'error', x => curved && x.actions.length > 0);
  mark('lt-too-many-actions', 'error', x => x.actions.length > MAX_ACTIONS, { max: MAX_ACTIONS });
  mark('lt-stay', 'error', x => x.actions.some(a => a.type === 'stay' && (a.value > LIMITS.stayS || a.value < 0)), { max: LIMITS.stayS });
  mark('lt-leg-short', 'error', (_, i) => { const l = leg(i); return l !== null && l < LIMITS.legMin; }, { min: LIMITS.legMin });
  mark('lt-leg-long', 'error', (_, i) => { const l = leg(i); return l !== null && l > LIMITS.legMax; }, { max: LIMITS.legMax });
  mark('lt-altitude', 'error', x => x.heightM < LIMITS.altMin || x.heightM > LIMITS.altMax);
  if (w.length > 1 && w.every(x => Math.abs(x.heightM) < 1)) issues.push({ code: 'lt-ground', severity: 'error' });
  mark('lt-speed', 'error', x => x.speed <= 0 || x.speed > LIMITS.speed, { max: LIMITS.speed });
  mark('lt-pitch', 'error', (_, i) => att[i]!.pitch !== null && (att[i]!.pitch! < -90 || att[i]!.pitch! > 0));
  mark('lt-tilt', 'error', x => x.actions.some(a => a.type === 'tilt' && (a.value < -90 || a.value > 0)));
  mark('lt-interval-range', 'error', x => x.trigger.kind === 'distance' ? !(x.trigger.valueM > 0) || x.trigger.valueM > LIMITS.interval : x.trigger.kind === 'time' ? !(x.trigger.valueS > 0) || x.trigger.valueS > LIMITS.interval : false, { max: LIMITS.interval });
  if (w.some(active) && w.some(x => x.actions.some(a => a.type === 'photo'))) issues.push({ code: 'lt-two-triggers', severity: 'error' });
  if (w.some(active) && w.some(x => x.actions.some(a => a.type === 'recordStart'))) issues.push({ code: 'lt-record-interval', severity: 'error' });
  if (w.some(active) && !cam.intervalSupported) issues.push({ code: 'lt-48-interval', severity: 'error' });
  if (w.some(x => x.actions.some(a => a.type === 'photo')) && !cam.intervalSupported) issues.push({ code: 'lt-48-photo', severity: 'warning' });
  mark('lt-tilt-interpolate', 'error', x => x.pitch.mode !== 'free' && x.actions.some(a => a.type === 'tilt'));
  mark('lt-poi-missing', 'error', x => (x.pitch.mode === 'poi' || x.heading.mode === 'poi') && !p.pois.some(q => q.id === x.poiId));
  mark('lt-interpolate-single', 'warning', (x, i) => x.pitch.mode === 'fixed' && w[i - 1]?.pitch.mode !== 'fixed' && w[i + 1]?.pitch.mode !== 'fixed');
  mark('lt-gimbal-moving', 'warning', (x, i) => active(x) && i < w.length - 1 && att[i]!.pitch !== null && att[i + 1]!.pitch !== null && Math.abs(att[i]!.pitch! - att[i + 1]!.pitch!) > 1);
  mark('lt-agl', 'warning', x => x.heightRef === 'agl');
  mark('lt-extra', opt.includeExtra ? 'info' : 'warning', x => !!x.extra && Object.keys(x.extra).length > 0);
  const lastTrigger = w[w.length - 1]; if (lastTrigger && active(lastTrigger)) issues.push({ code: 'lt-last-interval', severity: 'warning' });
  if (!w.some(active) && !w.some(x => x.actions.some(a => a.type === 'photo'))) issues.push({ code: 'lt-no-photos', severity: 'warning' });
  const pred = predictCaptures({ path: m.path, waypoints: w }, p.pois, cam, f);
  if (pred.tooFast.length) issues.push({ code: 'lt-too-fast', severity: 'error', params: { count: pred.missed }, waypoints: pred.tooFast });
  if (m.origin === 'auto') { const c = comparePlan(m.captures, pred.captures, f); issues.push(c.missing || c.extra ? { code: 'lt-plan-differs', severity: 'error', params: { missing: c.missing, extra: c.extra } } : { code: 'lt-plan-matches', severity: 'info', params: { count: c.planned } }); }
  if (m.passes.some(q => q.mode === 'legstart' || q.mode === 'hold')) issues.push({ code: 'lt-gimbal-schedule', severity: 'warning', params: { waypoints: w.length } });
  if (m.passes.some(q => q.mode === 'chain')) issues.push({ code: 'lt-heading-chain', severity: 'warning' });
  if (new Set(w.map(x => Math.round(x.heightM * 10))).size > 1 && p.terrain.length) issues.push({ code: 'lt-terrain-heights', severity: 'info' });
  const first = w.findIndex(active), last = w.findLastIndex(active), dark = first < 0 ? [] : w.flatMap((x, i) => i > first && i < last && !active(x) ? [i] : []); if (dark.length) issues.push({ code: 'lt-no-capture-legs', severity: 'info', params: { count: dark.length } });
  issues.push({ code: 'lt-experimental', severity: 'info' });

  const extraCols = opt.includeExtra ? [...new Set(w.flatMap(x => Object.keys(x.extra ?? {})))] : [], rows = w.map((x, i) => {
    const poi = p.pois.find(q => q.id === x.poiId), acts = Array.from({ length: MAX_ACTIONS }, (_, k) => { const a = x.actions[k]; return a ? [ACTION_CODE[a.type], a.type === 'stay' ? Math.round(a.value * 1000) : a.type === 'tilt' || a.type === 'rotate' ? num(a.value, 1) : 0] : [-1, 0]; }).flat();
    const mode = x.pitch.mode === 'fixed' ? 2 : x.pitch.mode === 'poi' ? 1 : 0;
    return [x.at.lat.toFixed(8), x.at.lon.toFixed(8), num(x.heightM, 2), num(att[i]!.heading, 1), num(curved ? x.cornerM : 0, 2), 0, mode, num(x.pitch.mode === 'free' ? 0 : att[i]!.pitch ?? 0, 1), ...acts,
      x.heightRef === 'agl' ? 1 : 0, num(x.speed, 2), poi ? poi.at.lat.toFixed(8) : 0, poi ? poi.at.lon.toFixed(8) : 0, poi ? num(poi.heightM, 2) : 0, poi?.heightRef === 'agl' ? 1 : 0,
      x.trigger.kind === 'time' ? num(x.trigger.valueS, 2) : -1, x.trigger.kind === 'distance' ? num(x.trigger.valueM, 2) : -1, ...extraCols.map(c => quote(x.extra?.[c] ?? ''))].join(',');
  });
  const preview = w.map((x, i): PreviewRow => {
    const L = leg(i), n = L === null || !active(x) ? 0 : predictCaptures({ path: m.path, waypoints: [{ ...x, actions: [] }, w[i + 1]!] }, p.pois, cam, f).captures.length;
    return { index: i, stops: !curved, heading: att[i]!.heading, pitch: att[i]!.pitch, speed: x.speed, photos: n + (curved ? 0 : x.actions.filter(a => a.type === 'photo').length), trigger: x.trigger.kind === 'distance' ? `${num(x.trigger.valueM, 2)} m` : x.trigger.kind === 'time' ? `${num(x.trigger.valueS, 2)} s` : '', ignored: curved ? x.actions.length : 0, legM: L };
  });
  return { csv: [[...HEADER, ...extraCols].join(','), ...rows].join('\r\n') + '\r\n', issues, checklist: checklist(p, m), unknowns: unknowns(p, m), preview, photos: pred.captures.length, blocking: issues.some(i => i.severity === 'error') };
}
const quote = (s: string) => /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;

/** What nobody has confirmed for this aircraft. Shown with every export that depends on it, until the named field tests are passed. */
export function unknowns(p: Project, m: Mission): { code: string; tests: string[] }[] {
  const w = m.waypoints, timed = w.some(x => x.trigger.kind !== 'none'), passed = (t: string) => latestTest(p.fieldTests, t)?.result === 'pass';
  const all: [string, string[], boolean][] = [
    ['import', ['T01'], true], ['interval-off', ['T05'], timed && w.some(x => x.trigger.kind === 'none')], ['interval-restart', ['T05'], timed && w.filter(x => x.trigger.kind !== 'none').length > 1], ['first-photo', ['T05'], timed], ['latency', ['T05'], timed],
    ['interpolation', ['T04'], w.some((x, i) => i > 0 && x.pitch.mode === 'fixed' && w[i - 1]!.pitch.mode === 'fixed' && x.pitch.deg !== (w[i - 1]!.pitch as { deg: number }).deg)], ['short-legs', ['T06'], m.passes.some(q => q.mode === 'legstart' || q.mode === 'hold' || q.mode === 'chain')], ['corner-path', ['T08'], m.path === 'curved'], ['stop-action', ['T02'], w.some(x => x.actions.length > 0)], ['multi-action', ['T03'], w.some(x => x.actions.filter(a => a.type === 'photo').length > 1)], ['48', ['T07'], p.settings.camera === '48MP'],
  ];
  return all.filter(([, tests, on]) => on && !tests.every(passed)).map(([code, tests]) => ({ code, tests }));
}
/** Settings the CSV cannot carry. The operator has to set each one by hand. */
export function checklist(p: Project, m: Mission): ChecklistItem[] {
  const s = p.settings, pos = m.waypoints, max = Math.max(0, ...pos.map(x => x.heightM));
  return [
    { code: 'path', value: m.path === 'curved' ? 'Curved Turns' : 'Straight Lines', critical: true },
    { code: 'heading', value: 'Waypoint Defined (Custom)', critical: true },
    { code: 'mission-interval', value: 0, critical: true },
    { code: 'camera', value: s.camera === '48MP' ? 'Photo, Single, 48MP, 4:3, JPEG' : 'Photo, Single, 12MP, 4:3, JPEG', critical: true },
    { code: 'auto-record', value: 'Off', critical: true },
    { code: 'shutter', value: `1/${s.shutterInv}`, critical: true },
    { code: 'finish', value: m.waypoints.some(w => w.role === 'return') ? 'None (then return by hand) / Go Home' : 'Go Home / None', critical: true },
    { code: 'signal', value: 'Return to Home', critical: true },
    { code: 'rth-height', value: p.returnHome.rthAltitudeM !== null ? `${p.returnHome.rthAltitudeM} m` : `> ${Math.ceil(max)} m`, critical: true },
    { code: 'cruise', value: `${m.passes[0]?.speed ?? m.waypoints[0]?.speed ?? 0} m/s`, critical: false },
    { code: 'rotations', value: 'Managed', critical: false },
    { code: 'focus', value: 'AF, then lock', critical: false },
    { code: 'verify-import', value: `${m.waypoints.length}`, critical: true },
  ];
}
