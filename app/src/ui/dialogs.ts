import type { Area, Issue, LL, Project } from '../core/types.ts';
import { APP_VERSION } from '../core/defaults.ts';
import { corridor, localFrame } from '../core/geo.ts';
import { alternatives, limitsOf, type Alternative, type Difference } from '../core/alternatives.ts';
import { calibrationFactor } from '../core/energy.ts';
import { emptyMission, insertWaypoint, newWaypoint } from '../core/edit.ts';
import { planHeight } from '../core/planner.ts';
import { compileLitchi } from '../litchi/export.ts';
import type { GeoItem } from '../io/geofiles.ts';
import { fmt, ltr, t, timeText, val } from '../i18n.ts';
import { h, icon, render } from './dom.ts';
import { button, fact, parseNumber, segmented, selectField, textField, toggle } from './fields.ts';
import { setPrefs, state, update, type Basemap } from './store.ts';
import { addArea, addPoi } from './draw.ts';
import { fit, setBasemap } from './map.ts';
import { issueRow } from './panels.ts';
import { download, fileName } from './files.ts';
import { toast } from './toast.ts';

type Body = (close: () => void, refresh: () => void) => Parameters<typeof h>[2][];
/** Modal dialog on the native element: focus stays inside and Esc closes it. */
export function dialog(title: string, body: Body, wide = false) {
  const el = document.createElement('dialog'); if (wide) el.className = 'wide'; el.setAttribute('aria-label', title);
  const close = () => { el.close(); el.remove(); }, refresh = () => render(el, h('header.panel-head', {}, h('h2', {}, title), h('button.icon', { type: 'button', key: 'x', 'aria-label': t('close'), onClick: close }, icon('close', 18))), h('div.dialog-body', {}, ...body(close, refresh)));
  el.addEventListener('close', () => el.remove()); document.getElementById('dialogs')!.append(el); refresh(); el.showModal(); return { close, refresh };
}
export const confirmDialog = (title: string, text: string, yes: string, run: () => void, no = t('cancel'), other?: () => void) => dialog(title, close => [h('p', {}, text), h('div.foot', {}, button(no, () => { close(); other?.(); }, { key: 'no' }), button(yes, () => { close(); run(); }, { kind: 'primary', key: 'yes' }))]);

const shown = (d: Difference, v: Difference['to']) => v === null ? t('auto') : d.key === 'type' ? t('type-' + v) : d.key === 'planBy' ? t('by-' + v) : typeof v !== 'number' ? String(v) : /Overlap/.test(d.key) ? val(v * 100, '%', 0) : /Pitch|bearing/.test(d.key) ? val(v, '°', 0) : d.key === 'speed' ? val(v, 'm/s', 1) : val(v, 'm', 1);
export function alternativesDialog() {
  let result: ReturnType<typeof alternatives> | null = null; const l = limitsOf(state.project), base = state.project;
  const card = (a: Alternative, close: () => void) => { const b = a.analysis.battery!, m = a.analysis, c = m.coverage!; return h('article.alt', { class: a.fits ? 'ok' : 'error', key: 'alt-' + a.id }, h('h3', {}, t('alt-' + a.id)), h('p.kind', {}, t('type-' + a.settings.type)), h('p.fit', {}, icon(a.fits ? 'ok' : b.fitsNominal ? 'warning' : 'error', 16), t(a.fits ? 'fits-yes' : b.fitsNominal ? 'fits-maybe' : 'fits-no')),
    fact(t('energy'), ltr(`${fmt(b.nominalWh, 1)}–${fmt(b.conservativeWh, 1)} Wh`)), fact(t('duration'), `${timeText(m.sim!.seconds)} – ${timeText(m.sim!.seconds * base.battery.conservativeFactor)}`), fact(t('remaining'), ltr(`${fmt(b.remainingConservativePct, 0)}–${fmt(b.remainingNominalPct, 0)}%`)), fact(t('photos'), m.predicted!.captures.length), fact(t('gsd'), val(m.gsd! * 100, 'cm/px', 2)), fact(t('cov-5'), val(c.share5 * 100, '%')), fact(t('cat-walls'), val(c.wallMean * 100, '%')), fact(t('alt-index'), ltr(fmt(a.index, 0))),
    h('h4', {}, t('alt-diff')), a.differs.length ? h('ul.diff', {}, a.differs.map(d => h('li', {}, t('key-' + d.key), ': ', shown(d, d.from), ' ← '.replace('←', document.dir === 'rtl' ? '←' : '→'), shown(d, d.to)))) : h('p.help', {}, t('alt-same')), button(t('alt-apply'), () => { close(); update(p => ({ ...p, settings: a.settings, mission: null })); }, { kind: 'primary', key: 'apply-' + a.id })); };
  const d = dialog(t('alt-title'), close => [h('p', {}, t('alt-intro', { front: val(l.front * 100, '%'), side: val(l.side * 100, '%'), height: val(l.maxHeightM, 'm', 1), gsd: val(l.maxGsdCm, 'cm/px', 2), reserve: val(l.reservePct, '%') })), !result ? h('p.empty', {}, t('alt-working')) : result.alternatives.length ? [!result.alternatives.some(a => a.fits) && h('p.banner.warning', {}, icon('warning', 16), t('alt-none')), h('div.alts', {}, result.alternatives.map(a => card(a, close)))] : h('p.banner.warning', {}, icon('warning', 16), t('alt-limit-conflict')), h('p.help', {}, t('alt-index-note')), result && h('p.help', {}, t('alt-tried', { n: result.tried }), ' · ', t(base.battery.calibrated ? 'predicted-note' : 'uncalibrated-long'))], true);
  setTimeout(() => { result = alternatives(base); d.refresh(); }, 30);
}
export function calibrationDialog() {
  const p = state.project, wh = state.analysis.sim?.wh ?? 0; let a = '', b = '', note = p.battery.calibrated?.note ?? '';
  dialog(t('calibrate'), (close, refresh) => {
    const x = parseNumber(a), y = parseNumber(b), k = wh > 0 && x > y && x <= 100 && y >= 0 ? calibrationFactor(x, y, wh, p.battery) : NaN, ok = k >= 0.2 && k <= 5, inp = (key: string, label: string, v: string, set: (v: string) => void) => h('div.field', { key }, h('label', { for: 'i-' + key }, label), h('div.input', { dir: 'ltr' }, h('input', { id: 'i-' + key, key: 'k-' + key, type: 'text', inputmode: 'decimal', dir: 'ltr', value: v, onInput: (e: Event) => { set((e.target as HTMLInputElement).value); refresh(); } }), h('span.unit', {}, '%')));
    return [h('p', {}, t('cal-intro')), wh > 0 ? [fact(t('cal-model'), val(wh, 'Wh', 1)), inp('cal-a', t('cal-start'), a, v => { a = v; }), inp('cal-b', t('cal-end'), b, v => { b = v; }), textField({ key: 'cal-n', label: t('cal-note'), value: note, set: v => { note = v; } }), Number.isFinite(k) ? fact(t('cal-result'), ltr('× ' + fmt(k, 2)), ok ? '' : 'error') : a && b ? h('p.help.warn', {}, t('cal-bad')) : null, h('p.help', {}, t('cal-keep'))] : h('p.banner', {}, t('cal-need')),
      h('div.foot', {}, p.battery.calibrated && button(t('cal-reset'), () => { close(); update(q => ({ ...q, battery: { ...q.battery, factor: 1, calibrated: null } })); }, { key: 'reset' }), button(t('cal-apply'), () => { close(); update(q => ({ ...q, battery: { ...q.battery, factor: k, calibrated: { date: new Date().toISOString().slice(0, 10), note } } })); }, { kind: 'primary', key: 'apply', disabled: !ok }))];
  });
}
export function lineDialog(lines: LL[][]) {
  let as = 'corridor', width = 40;
  dialog(t('line-title'), (close, refresh) => [selectField({ key: 'line-as', label: t('kind'), value: as, options: [['corridor', t('line-corridor')], ['route', t('line-route')]], set: v => { as = v; refresh(); } }), as === 'corridor' && widthField(width, v => { width = v; }), h('div.foot', {}, button(t('cancel'), close, { key: 'no' }), button(t('add'), () => { if (as === 'route' && state.project.mission?.waypoints.length) { close(); confirmDialog(t('line-route'), t('confirm-import'), t('replace'), () => useLines(lines, as, width)); } else { close(); useLines(lines, as, width); } }, { kind: 'primary', key: 'yes' }))]);
}
const widthField = (v: number, set: (v: number) => void) => h('div.field', { key: 'w' }, h('label', { for: 'i-width' }, t('corridor-width')), h('div.input', { dir: 'ltr' }, h('input', { id: 'i-width', key: 'width', type: 'text', inputmode: 'decimal', value: v, onInput: (e: Event) => { const x = parseNumber((e.target as HTMLInputElement).value); if (x >= 1 && x <= 5000) set(x); } }), h('span.unit', {}, 'm')));
function useLines(lines: LL[][], as: string, width: number) {
  if (as === 'corridor') { for (const l of lines) { const f = localFrame(l[0]!); addArea(corridor(l.map(f.xy), width).ring.map(f.ll), 'region'); } return; }
  const s = state.project.settings, m = lines.flat().reduce((m, at, i) => i ? insertWaypoint(m, i, at) : { ...m, waypoints: [newWaypoint(at, Math.round(planHeight(s) * 10) / 10, s.speed ?? 5)] }, emptyMission());
  update(p => ({ ...p, settings: { ...p.settings, type: 'manual' }, mission: m }));
}
export function geoDialog(items: GeoItem[]) {
  const poly = items.filter(i => i.type === 'polygon'), lines = items.filter(i => i.type === 'line'), pts = items.filter(i => i.type === 'point'); if (!items.length) { toast(t('geo-empty'), 'warning'); return; } let kind = 'region', as = 'corridor', width = 40;
  dialog(t('geo-title'), (close, refresh) => [h('p', {}, t('geo-count', { polygons: poly.length, lines: lines.length, points: pts.length })), poly.length > 0 && selectField({ key: 'geo-kind', label: t('geo-as'), value: kind, options: (['region', 'nocapture', 'nofly', 'obstacle'] as const).map(k => [k, t('kind-' + k)]), set: v => { kind = v; } }), lines.length > 0 && [selectField({ key: 'geo-line', label: t('geo-lines-as'), value: as, options: [['corridor', t('line-corridor')], ['route', t('line-route')]], set: v => { as = v; refresh(); } }), as === 'corridor' && widthField(width, v => { width = v; })], pts.length > 0 && h('p.help', {}, t('geo-points-as')),
    h('div.foot', {}, button(t('cancel'), close, { key: 'no' }), button(t('import'), () => { close(); for (const i of poly) { addArea(i.ring, kind as Area['kind']); const n = state.project.areas.at(-1); if (n && n.ring === i.ring) update(p => ({ ...p, areas: p.areas.map(a => a.id === n.id ? { ...a, name: i.name || a.name, holes: i.holes } : a) })); } if (lines.length) useLines(lines.map(l => l.points), as, width); for (const i of pts) addPoi(i.at, i.name); fit(items.flatMap(i => i.type === 'polygon' ? i.ring : i.type === 'line' ? i.points : [i.at])); }, { kind: 'primary', key: 'yes' }))]);
}
const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
export function settingsDialog() {
  dialog(t('settings'), (_, refresh) => { const p = state.prefs, q = state.project, base = (o: Partial<typeof p>) => { setPrefs(o); void setBasemap(state.prefs); refresh(); };
    return [h('section', {}, h('h3', {}, t('project')), textField({ key: 'p-name', label: t('name'), value: q.name, placeholder: t('untitled'), set: v => update(x => ({ ...x, name: v })) }), h('div.field', { key: 'notes' }, h('label', { for: 'i-notes' }, t('notes')), h('textarea', { id: 'i-notes', key: 'notes-t', rows: 3, dir: 'auto', value: q.notes, onChange: (e: Event) => update(x => ({ ...x, notes: (e.target as HTMLTextAreaElement).value })) })), fact(t('aircraft'), t('aircraft-line'))),
      h('section', {}, h('h3', {}, t('display')), segmented({ key: 's-lang', label: t('lang-label'), value: p.lang, options: [['he', 'עברית'], ['en', 'English']], set: v => { setPrefs({ lang: v as 'he' }); setTimeout(refresh); } }), segmented({ key: 's-theme', label: t('theme'), value: p.theme, options: [['dark', t('theme-dark')], ['light', t('theme-light')]], set: v => { setPrefs({ theme: v as 'dark' }); refresh(); } }), selectField({ key: 's-base', label: t('basemap'), value: p.basemap, options: (['streets', 'light', 'dark', 'satellite', 'custom', 'none'] as Basemap[]).map(k => [k, t('bm-' + k)]), set: v => { if (v === 'custom' && !validUrl(p.customUrl)) { setPrefs({ basemap: 'custom' }); refresh(); } else base({ basemap: v as Basemap }); } }), p.basemap === 'custom' && [textField({ key: 's-url', label: t('custom-url'), ltr: true, value: p.customUrl, placeholder: 'https://example.org/{z}/{x}/{y}.png', set: v => { if (validUrl(v.trim())) base({ customUrl: v.trim() }); else toast(t('custom-bad'), 'warning'); } }), textField({ key: 's-attr', label: t('custom-attr'), value: p.customAttr, set: v => { if (validUrl(p.customUrl)) base({ customAttr: v }); else setPrefs({ customAttr: v }); } }), h('p.help', {}, t('custom-url-note'))]),
      h('section', {}, h('h3', {}, t('about')), h('p.help', {}, t('about-text', { version: APP_VERSION })), h('p.links', {}, link('README_HE.html', t('guide-link')), link('vendor/THIRD_PARTY_LICENSES.txt', t('licences'))))]; });
}
export const validUrl = (u: string) => /^https:\/\/.+/.test(u) && ['{z}', '{x}', '{y}'].every(k => u.includes(k));

const CAPS: [string, string][] = [['csv', 'documented'], ['curved', 'documented'], ['stop', 'documented'], ['pitch', 'documented'], ['48', 'experimental'], ['alt', 'phase3']];
export function exportDialog() {
  const p: Project = state.project, m = p.mission; if (!m?.waypoints.length) { toast(t('ex-none'), 'warning'); return; } let tab = 'check', ack = false, extra = false; const hasExtra = m.waypoints.some(w => w.extra);
  dialog(t('ex-title'), (close, refresh) => {
    const c = compileLitchi(p, m, state.analysis.frame, { includeExtra: extra }), plan = state.analysis.issues.filter(i => i.severity !== 'info'), all: Issue[] = [...c.issues, ...plan].sort((a, b) => 'ewi'.indexOf(a.severity[0]!) - 'ewi'.indexOf(b.severity[0]!)), errors = all.filter(i => i.severity === 'error').length, name = fileName(p.name, 'csv');
    const tabs = h('div.tabs', { role: 'tablist' }, [['check', 'ex-tab-check'], ['preview', 'ex-tab-preview'], ['manual', 'ex-tab-manual'], ['caps', 'ex-tab-caps']].map(([k, l]) => h('button', { type: 'button', role: 'tab', key: 'ex-' + k, 'aria-selected': String(tab === k), onClick: () => { tab = k!; refresh(); } }, t(l!), k === 'check' && errors ? h('span.badge', {}, String(errors)) : null)));
    const body = tab === 'check' ? h('ul.issues', {}, all.map(issueRow)) : tab === 'preview' ? [h('p.help', {}, t('ex-preview-intro'), ' ', t('ex-summary', { photos: c.photos, n: c.preview.length })), h('table.data', {}, h('thead', {}, h('tr', {}, ['col-n', 'col-stop', 'col-heading', 'col-pitch', 'col-speed', 'col-trigger', 'col-photos', 'col-leg', 'col-ignored'].map(k => h('th', {}, t(k))))), h('tbody', {}, c.preview.slice(0, 1500).map(r => h('tr', { class: r.ignored ? 'error' : '' }, h('td', {}, String(r.index + 1)), h('td', {}, t(r.stops ? 'yes' : 'no')), h('td', {}, val(r.heading, '°')), h('td', {}, r.pitch === null ? t('pitch-free') : val(r.pitch, '°')), h('td', {}, val(r.speed, 'm/s', 1)), h('td', {}, r.trigger ? ltr(r.trigger) : ''), h('td', {}, String(r.photos)), h('td', {}, r.legM === null ? '' : val(r.legM, 'm', 1)), h('td', {}, r.ignored ? String(r.ignored) : '')))))]
      : tab === 'manual' ? [h('p', {}, t('ex-manual-intro')), h('ul.checklist', {}, c.checklist.map(i => h('li', { key: 'ck-' + i.code }, h('label', {}, h('input', { type: 'checkbox', key: 'cb-' + i.code }), h('span', {}, t('ck-' + i.code)), h('b', {}, ltr(i.value)), i.critical && h('span.tag', {}, t('ex-critical')))))), button(t('ex-checklist-dl'), () => download(fileName(p.name, 'litchi-settings.txt'), '\uFEFF' + [p.name || t('untitled'), t('ex-status'), '', ...c.checklist.map(i => `[ ] ${t('ck-' + i.code)}: ${i.value}${i.critical ? ` (${t('ex-critical')})` : ''}`)].join('\r\n'), 'text/plain'), { icon: 'save', key: 'dl-list' })]
      : h('table.data', {}, h('thead', {}, h('tr', {}, h('th', {}, t('cap-feature')), h('th', {}, t('cap-litchi')), h('th', {}, t('cap-flight')))), h('tbody', {}, CAPS.map(([k, v]) => h('tr', {}, h('td', {}, t('cap-' + k)), h('td', {}, t('cls-' + v)), h('td', {}, t('no'))))));
    return [h('p.banner.warning', {}, icon('warning', 16), h('span', {}, h('b', {}, t('ex-status')), ' ', t('ex-status-long'))), tabs, h('div.tab-body', { key: 'body-' + tab }, body), hasExtra && toggle({ key: 'ex-extra', label: t('ex-extra'), value: extra, set: v => { extra = v; refresh(); } }), errors > 0 && toggle({ key: 'ex-ack', label: t('ex-ack', { n: errors }), value: ack, set: v => { ack = v; refresh(); } }), h('div.foot', {}, button(t('close'), close, { key: 'no' }), button(t('ex-download'), () => download(name, c.csv, 'text/csv'), { kind: 'primary', icon: 'export', key: 'dl', disabled: errors > 0 && !ack }))];
  }, true);
}
export function importReport(issues: Issue[], n: number) { dialog(t('import-report'), close => [h('p', {}, t('csv-imported', { n })), h('ul.issues', {}, issues.map(issueRow)), h('div.foot', {}, button(t('ok'), close, { kind: 'primary', key: 'ok' }))]); }
