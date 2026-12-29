import { areaText, lengthText, ltr, setLang, t, timeText, val } from '../i18n.ts';
import { parseCoordinate } from '../io/coords.ts';
import { parseProject } from '../io/project.ts';
import { h, icon, render } from './dom.ts';
import { finishDraft, mapClick } from './draw.ts';
import { clearDraft, draftPartial, notify, onChange, readDraft, redo, saveDraft, select, setPrefs, setTool, settle, state, undo, type DrawKind, type Tool, SLOW_MS, stopCalculation, whenFresh } from './store.ts';
import { profileDock } from './profile.ts';
import { view3dDialog } from './view3d.ts';
import { fit, getMap, goTo, initMap, redraw, setBasemap, syncLayers } from './map.ts';
import { inspector, missionPanel, removeArea, removePoi, removeWaypoints, verdict } from './panels.ts';
import { confirmDialog, exportDialog, settingsDialog, validUrl } from './dialogs.ts';
import { newFile, openFile, openProject, pick, save } from './files.ts';
import { toast } from './toast.ts';
import { update } from './store.ts';

const $ = (id: string) => document.getElementById(id)!;
const TOOLS: Tool[] = ['select', 'polygon', 'rectangle', 'circle', 'line', 'waypoint', 'poi', 'takeoff', 'building', 'exclusion', 'distance', 'area'];
const bar = (key: string, run: () => void, o: { text?: boolean; kind?: string; disabled?: boolean; title?: string } = {}) => h('button.tb', { type: 'button', key: 'tb-' + key, class: o.kind ?? '', title: o.title ?? t(key), 'aria-label': t(key), disabled: o.disabled, onClick: run }, icon(key, 19), o.text && h('span', {}, t(key)));
function toolbar() {
  const p = state.project;
  render($('toolbar'), h('div.brand', {}, h('img', { src: 'assets/icon.svg', alt: '', width: 26, height: 26 }), h('b', {}, 'AirMapper')), h('div.group', {}, bar('new', newFile, { text: true }), bar('open', () => pick('.json,.airmapper.json'), { text: true }), bar('save', save, { text: true }), bar('import', () => pick('.csv,.kml,.kmz,.geojson,.json,.tif,.tiff'), { text: true }), bar('export', () => whenFresh(exportDialog), { text: true, kind: 'primary', disabled: !p.mission?.waypoints.length || !state.fresh && !state.busy, title: t(state.fresh || state.busy ? 'export' : 'ex-wait') })), h('div.group', {}, bar('undo', undo, { disabled: !state.undo.length, title: `${t('undo')} (Ctrl+Z)` }), bar('redo', redo, { disabled: !state.redo.length, title: `${t('redo')} (Ctrl+Y)` })),
    h('div.title', {}, h('input', { key: 'name', type: 'text', dir: 'auto', 'aria-label': t('name'), title: p.name, value: p.name, placeholder: t('untitled'), onChange: (e: Event) => update(q => ({ ...q, name: (e.target as HTMLInputElement).value.trim() })) }), state.dirty && h('span.dot', { title: t('unsaved'), role: 'img', 'aria-label': t('unsaved') })), h('div.group', {}, bar('profile', () => { setPrefs({ profile: !state.prefs.profile }); if (state.prefs.profile) fit(); }, { disabled: !p.mission?.waypoints.length }), bar('view3d', () => state.stopped ? view3dDialog() : whenFresh(view3dDialog), { text: true })), h('div.group.end', {}, bar('settings', settingsDialog), h('button.tb', { type: 'button', key: 'tb-lang', onClick: () => setPrefs({ lang: state.prefs.lang === 'he' ? 'en' : 'he' }) }, icon('language', 19), h('span', {}, t('language'))), bar('theme', () => setPrefs({ theme: state.prefs.theme === 'dark' ? 'light' : 'dark' }))));
}
function tools() {
  render($('tools'), TOOLS.map(k => h('button.tool', { type: 'button', key: 'tool-' + k, 'aria-pressed': String(state.tool === k), title: t('tool-' + k), 'aria-label': t('tool-' + k), onClick: () => setTool(k) }, icon(k, 21))), h('hr', {}), h('button.tool', { type: 'button', key: 'fit', title: t('fit'), 'aria-label': t('fit'), onClick: () => fit() }, icon('fit', 21)));
  const k = state.tool, el = $('hint'); el.hidden = k === 'select'; if (k === 'select') { render(el); return; }
  const shape = ['polygon', 'rectangle', 'circle', 'exclusion'].includes(k), kinds: DrawKind[] = k === 'exclusion' ? ['nocapture', 'nofly', 'obstacle'] : ['region', 'building', 'nocapture', 'nofly', 'obstacle', 'hole'];
  const add = () => { const i = $('hint-coord') as HTMLInputElement, c = parseCoordinate(i.value); if (!c) { toast(t('coord-bad'), 'warning'); return; } i.value = ''; if (!state.draft.length) goTo(c.at); mapClick(c.at); };
  render(el, h('b', {}, t('tool-' + k)), shape && h('div.seg', { role: 'group', 'aria-label': t('draw-as') }, kinds.map(d => h('button', { type: 'button', key: 'dk-' + d, 'aria-pressed': String(state.drawKind === d), onClick: () => { state.drawKind = d; notify(); redraw(); } }, t('kind-' + d)))), h('span', {}, t('hint-' + (k === 'exclusion' ? 'polygon' : k))), h('div.coord', {}, h('input', { id: 'hint-coord', key: 'hint-coord', dir: 'ltr', type: 'text', placeholder: t('coord-placeholder'), 'aria-label': t('coord-add'), onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') { e.stopPropagation(); add(); } } }), h('button.btn', { type: 'button', key: 'hint-add', onClick: add }, t('add')), !['poi', 'takeoff'].includes(k) && h('button.btn', { type: 'button', key: 'hint-finish', onClick: finishDraft }, t('finish')), h('button.btn', { type: 'button', key: 'hint-cancel', onClick: () => setTool('select') }, t('cancel'))));
}
function status() {
  const a = state.analysis, m = a.mission, d = verdict(), b = a.battery, e = a.issues.filter(i => i.severity === 'error').length, w = a.issues.filter(i => i.severity === 'warning').length, item = (k: string, v: string, tone = '') => h('div.stat', { class: tone, 'data-stat': k }, h('span', {}, t(!whole && (k === 'distance' || k === 'duration') ? `st-${k}-survey` : 'st-' + k)), h('b', {}, v)), whole = a.feasibility.scope !== 'survey', dash = '–', cf = b?.calibration.margin ?? state.project.battery.conservativeFactor;
  render($('status'), item('area', a.areaM2 ? areaText(a.areaM2) : dash), item('distance', a.sim ? lengthText(a.sim.distanceM) : dash), item('duration', a.sim ? `${timeText(a.sim.seconds)} – ${timeText(a.sim.seconds * cf)}` : dash), item('photos', a.predicted ? ltr(a.predicted.captures.length) : dash), item('waypoints', m ? ltr(m.waypoints.length) : dash), item('gsd', a.gsd ? val(a.gsd * 100, 'cm/px', 2) : dash), item('battery', !whole ? t('feas-unknown') : b ? ltr(`${Math.round(b.remainingConservativePct)}–${Math.round(b.remainingNominalPct)}%`.replace(/-/g, '−')) : dash, d?.tone),
    calc() ?? h('button.stat.valid', { type: 'button', key: 'valid', class: e ? 'error' : w ? 'warning' : m ? 'ok' : '', 'data-stat': 'validation', onClick: () => { state.tab = 'issues'; setPrefs({ inspectorOpen: true }); } }, h('span', {}, t('st-validation')), h('b', {}, !m && !e && !w ? t('st-idle') : e || w ? [e ? e === 1 ? t('st-error-1') : t('st-errors', { n: e }) : '', w ? w === 1 ? t('st-warning-1') : t('st-warnings', { n: w }) : ''].filter(Boolean).join(' · ') : t('st-ok'))));
  $('status').classList.toggle('stale', !state.fresh && (state.stopped || state.busy && performance.now() - state.since > 250));
}
/** Progress of the calculation in place of the validation result, which does not exist yet. */
function calc() {
  if (state.stopped || state.failure) return h('div.stat.valid.warning', { key: 'calc', 'data-stat': 'validation', role: 'status' }, h('span', {}, state.failure ? t('calc-failed', { error: state.failure }) : t('calc-stopped')), h('button.btn', { type: 'button', key: 'calc-go', onClick: () => settle() }, t('calc-again')));
  if (!state.busy) return null; const slow = performance.now() - state.since >= SLOW_MS;
  return h('div.stat.valid.calc', { key: 'calc', 'data-stat': 'validation', role: 'status' }, h('span', {}, t('st-calculating')), h('b', {}, t('calc-' + (state.stage ?? 'route'))), slow && h('button.btn', { type: 'button', key: 'calc-stop', onClick: stopCalculation }, t('calc-stop')), slow && h('i.bar', { 'aria-hidden': 'true' }));
}
let lastLook = '';
function all() {
  const p = state.prefs; setLang(p.lang); const look = p.lang + p.theme, d = document.documentElement; d.lang = p.lang; d.dir = p.lang === 'he' ? 'rtl' : 'ltr'; d.dataset.theme = p.theme; document.title = `${state.dirty ? '• ' : ''}${state.project.name || t('untitled')} · AirMapper`;
  toolbar(); tools(); $('mission').hidden = !p.missionOpen; $('inspector').hidden = !p.inspectorOpen; if (p.missionOpen) missionPanel($('mission')); if (p.inspectorOpen) inspector($('inspector'));
  render($('reopen-mission'), !p.missionOpen && h('button.btn', { type: 'button', key: 'rm', onClick: () => setPrefs({ missionOpen: true }) }, icon('panel', 16), t('mission'))); render($('reopen-inspector'), !p.inspectorOpen && h('button.btn', { type: 'button', key: 'ri', onClick: () => setPrefs({ inspectorOpen: true }) }, icon('layers', 16), t('tab-objects'))); status(); profileDock($('dock')); syncLayers(); redraw();
  if (lastLook && look !== lastLook && p.basemap === 'none') void setBasemap(p); lastLook = look;
}
function keys(e: KeyboardEvent) {
  if (document.querySelector('dialog[open]')) return; const el = e.target as HTMLElement, typing = /INPUT|TEXTAREA|SELECT/.test(el.nodeName) && (el as HTMLInputElement).type !== 'checkbox', mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && (k === 's' || e.code === 'KeyS')) { e.preventDefault(); (document.activeElement as HTMLElement)?.blur(); save(); return; } if (mod && e.code === 'KeyO') { e.preventDefault(); pick('.json'); return; } if (typing) return;
  if (mod && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); } else if (mod && e.code === 'KeyA' && state.project.mission) { e.preventDefault(); state.wps = new Set(state.project.mission.waypoints.map(w => w.id)); select({ kind: 'waypoints' }); }
  else if (e.key === 'Escape') { if (state.tool !== 'select') setTool('select'); else select({ kind: 'none' }); } else if (e.key === 'Enter' && state.tool !== 'select' && el.nodeName !== 'BUTTON') { e.preventDefault(); finishDraft(); } else if (e.key === 'Backspace' && state.draft.length) { state.draft = state.draft.slice(0, -1); notify(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { const s = state.selection; if (s.kind === 'waypoints') removeWaypoints(); else if (s.kind === 'area') removeArea(s.id); else if (s.kind === 'poi') removePoi(s.id); else if (s.kind === 'takeoff') update(p => ({ ...p, takeoff: null })); }
}
let mapToast = false;
function start() {
  setLang(state.prefs.lang); document.documentElement.dataset.theme = state.prefs.theme; onChange(all); settle();
  const ok = initMap($('map'), s => { if (s === 'ok') { mapToast = false; return; } if (mapToast) return; mapToast = true; toast(t(s === 'failed' ? 'map-failed' : 'map-tiles-failed'), 'warning', { label: t('retry'), run: () => { mapToast = false; void setBasemap(state.prefs); } }, true); });
  if (!ok) toast(t('no-webgl'), 'error', undefined, true); else if (state.prefs.basemap !== 'custom' || validUrl(state.prefs.customUrl)) void setBasemap(state.prefs);
  document.addEventListener('keydown', keys); addEventListener('beforeunload', e => { if (state.dirty) e.preventDefault(); });
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) void openFile(f); });
  const d = readDraft(), partial = draftPartial(); if (d) { try { const p = parseProject(d); setTimeout(() => confirmDialog(t('restore'), t('recovery', { name: p.name || t('untitled') }), t('restore'), () => { openProject(p); state.dirty = true; if (partial) toast(t('draft-partial'), 'warning', undefined, true); saveDraft(); notify(); }, t('discard-draft'), clearDraft)); } catch { clearDraft(); } }
}
/** Entry points for automated tests of the packaged application. */
(window as unknown as { AirMapper: unknown }).AirMapper = { state, map: getMap, openText: (name: string, text: string) => openFile(new File([text], name)), openFile };
start();
