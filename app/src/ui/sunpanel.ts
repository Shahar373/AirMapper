import { projectFrame } from '../core/planner.ts';
import { fromLocal, shadowLength, sunDay, sunPosition } from '../core/sun.ts';
import { angleDiff, norm360 } from '../core/geo.ts';
import { fmt, ltr, t, val } from '../i18n.ts';
import { h, icon } from './dom.ts';
import { button, fact, section } from './fields.ts';
import { shadedShare } from './overlays.ts';
import { notify, setPrefs, state } from './store.ts';

/** The day's table takes a while to calculate and the panel is drawn often, so the last one is kept. */
let dayKey = '', dayOf: ReturnType<typeof sunDay> | null = null; const day = (date: string, at: { lat: number; lon: number }) => { const k = `${date}|${at.lat.toFixed(3)}|${at.lon.toFixed(3)}`; if (!dayOf || k !== dayKey) { dayKey = k; dayOf = sunDay(date, at); } return dayOf; };
export const clock = (m: number | null) => m === null ? '–' : ltr(`${String(Math.floor(Math.round(m) / 60) % 24).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`);
const DIRS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'], dir = (d: number) => t(DIRS[Math.round(d / 45) % 8]!);
/** Sun and shadow for a chosen date and time. Clock times are Israeli local time, daylight saving included. */
export function sunSection() {
  const s = state.sun, at = projectFrame(state.project).origin, known = !!(state.project.takeoff || state.project.areas.length || state.project.mission?.waypoints.length), d = day(s.date, at), now = sunPosition(fromLocal(s.date, s.minutes), at), set = (o: Partial<typeof s>) => { state.sun = { ...s, ...o }; notify(); }, L = shadowLength(10, now.elevation), hhmm = `${String(Math.floor(s.minutes / 60)).padStart(2, '0')}:${String(s.minutes % 60).padStart(2, '0')}`;
  if (!known) return section('sun', t('sun-title'), false, h('p.help', {}, t('sun-need')));
  const cols = [...s.times].sort((a, b) => a - b), v = Math.max(...(state.analysis.evaluations?.map(e => e.pass.speed) ?? [0]), 0), st = state.project.settings;
  return section('sun', t('sun-title'), false, h('div.grid-sun', {}, h('label', {}, t('sun-date'), h('input', { type: 'date', key: 'sun-date', value: s.date, onChange: (e: Event) => { const x = (e.target as HTMLInputElement).value; if (/^\d{4}-\d\d-\d\d$/.test(x)) set({ date: x }); } })), h('label', {}, t('sun-time'), h('input', { type: 'time', key: 'sun-time', value: hhmm, onChange: (e: Event) => { const [a, b] = (e.target as HTMLInputElement).value.split(':').map(Number); if (a !== undefined && b !== undefined && a === a && b === b) set({ minutes: a * 60 + b }); } }))),
    h('input', { type: 'range', key: 'sun-range', min: 240, max: 1260, step: 10, dir: 'ltr', 'aria-label': t('sun-time'), value: s.minutes, onInput: (e: Event) => set({ minutes: Number((e.target as HTMLInputElement).value) }) }),
    fact(t('sun-azimuth'), ltr(`${fmt(now.azimuth, 0)}°`)), fact(t('sun-elevation'), val(now.elevation, '°', 1)), now.elevation > 0 ? [fact(t('sun-shadow-dir'), `${dir(norm360(now.azimuth + 180))} (${val(norm360(now.azimuth + 180), '°')})`), fact(t('sun-shadow-len'), L === null ? t('sun-long') : val(L, 'm', 1))] : h('p.help.warn', {}, t('sun-below')),
    fact(t('sun-rise-set'), ltr(`${clock(d.rise)} – ${clock(d.set)}`)), fact(t('sun-noon'), ltr(`${clock(d.noon)} · ${fmt(d.noonElevation, 0)}°`)), fact(t('sun-window'), d.windows.length ? d.windows.map(w => ltr(`${clock(w[0])} – ${clock(w[1])}`)).join(', ') : t('sun-no-window')), h('p.help', {}, t('sun-window-help')),
    h('div.actions', {}, button(t(state.prefs.cells.includes('shadow') ? 'sun-hide' : 'sun-show'), () => setPrefs({ cells: state.prefs.cells.includes('shadow') ? state.prefs.cells.filter(x => x !== 'shadow') : [...state.prefs.cells, 'shadow'] }), { key: 'sun-show' }), button(t('sun-add'), () => set({ times: [...new Set([...s.times, s.minutes])].slice(-6) }), { icon: 'plus', key: 'sun-add', disabled: s.times.includes(s.minutes) })),
    cols.length > 0 && h('table.data.sun', {}, h('thead', {}, h('tr', {}, ['sun-time', 'sun-elevation', 'sun-shadow-dir', 'sun-len10', 'lg-shaded'].map(k => h('th', {}, t(k))), h('th', {}))), h('tbody', {}, cols.map(m => { const q = sunPosition(fromLocal(s.date, m), at), l = shadowLength(10, q.elevation), share = q.elevation > 1 ? shadedShare(m) : null; return h('tr', { key: 'sun-' + m, class: m === s.minutes ? 'on' : '' }, h('td', {}, h('button.link', { type: 'button', onClick: () => set({ minutes: m }) }, clock(m))), h('td', {}, val(q.elevation, '°')), h('td', {}, q.elevation > 0 ? dir(norm360(q.azimuth + 180)) : '–'), h('td', {}, l === null ? '–' : val(l, 'm', 0)), h('td', {}, share === null ? '–' : val(share * 100, '%', 1)), h('td', {}, h('button.icon', { type: 'button', 'aria-label': t('delete'), onClick: () => set({ times: s.times.filter(x => x !== m) }) }, icon('trash', 13)))); }))),
    v > 0 && st.execution === 'continuous' && h('p.help', {}, t('sun-shutter', { shutter: ltr(`1/${st.shutterInv}`), v: Math.round(v * 10) / 10, blur: Math.round(Math.max(0, ...state.analysis.evaluations.map(e => e.blurPx + e.gimbalBlurPx)) * 100) / 100 })), now.elevation > 15 && glare(now.azimuth) && h('p.help.warn', {}, t('sun-glare')), h('p.help', {}, t('sun-note')));
}
/** True when some oblique photos look towards the sun. */
const glare = (az: number) => (state.analysis.predicted?.captures ?? []).some(c => c.pitchDeg > -50 && angleDiff(c.headingDeg, az) < 30);
