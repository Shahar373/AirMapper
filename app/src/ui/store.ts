import type { AreaKind, Issue, LL, Mission, Project, Settings } from '../core/types.ts';
import { newProject } from '../core/defaults.ts';
import { generate, settingsKey } from '../core/planner.ts';
import { analyse, type Analysis } from '../core/analysis.ts';
import type { Lang } from '../i18n.ts';

export type Tool = 'select' | 'polygon' | 'rectangle' | 'circle' | 'line' | 'waypoint' | 'poi' | 'takeoff' | 'building' | 'exclusion' | 'distance' | 'area';
export type DrawKind = AreaKind | 'hole';
export type Basemap = 'streets' | 'light' | 'dark' | 'satellite' | 'custom' | 'none';
export type Prefs = { lang: Lang; theme: 'dark' | 'light'; basemap: Basemap; customUrl: string; customAttr: string; footprints: boolean; /** Analysis layers that are switched on. */ cells: string[]; profile: boolean; photos: boolean; numbers: boolean; returns: boolean; missionOpen: boolean; inspectorOpen: boolean; view: { center: [number, number]; zoom: number } | null };
export type Selection = { kind: 'none' } | { kind: 'waypoints' } | { kind: 'area'; id: string } | { kind: 'poi'; id: string } | { kind: 'takeoff' };
export type Tab = 'objects' | 'waypoints' | 'analysis' | 'layers' | 'issues';

const read = <T>(k: string, d: T): T => { try { const v = localStorage.getItem('airmapper.' + k); return v ? { ...d, ...JSON.parse(v) } : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem('airmapper.' + k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch { return false; } };

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
export const state = {
  /** Date and time (minutes after local midnight) for sun and shadows, and the times being compared. */
  sun: { date: today(), minutes: 600, times: [540, 720, 900] },
  /** Distance along the route under the pointer in the profile, metres. */
  probe: null as number | null,
  project: newProject(''), dirty: false, undo: [] as Project[], redo: [] as Project[],
  analysis: null as unknown as Analysis, genIssues: [] as Issue[], importIssues: [] as Issue[], busy: false,
  selection: { kind: 'none' } as Selection, wps: new Set<string>(), anchor: -1,
  tool: 'select' as Tool, drawKind: 'region' as DrawKind, draft: [] as LL[], cursor: null as LL | null, tab: 'objects' as Tab,
  prefs: read<Prefs>('prefs', { lang: 'he', theme: 'dark', basemap: 'streets', customUrl: '', customAttr: '', footprints: false, cells: [], profile: false, photos: true, numbers: true, returns: false, missionOpen: true, inspectorOpen: true, view: null }),
};
type Listener = () => void;
const listeners: Listener[] = [];
export const onChange = (f: Listener) => { listeners.push(f); };
let queued = false;
export function notify() { if (queued) return; queued = true; queueMicrotask(() => { queued = false; for (const f of listeners) f(); }); }

export function setPrefs(p: Partial<Prefs>) { state.prefs = { ...state.prefs, ...p }; write('prefs', state.prefs); notify(); }

const reanalyse = () => { state.analysis = analyse(state.project, state.project.mission?.origin === 'auto' || !state.project.mission ? state.genIssues : []); };
let timer = 0, lastTag = '', lastTime = 0;
const needsGeneration = (p: Project) => p.settings.type !== 'manual' && (!p.mission || p.mission.origin === 'auto') && (!p.mission || p.mission.settingsKey !== settingsKey(p));
function runGeneration() {
  timer = 0; const r = generate(state.project); state.genIssues = r.issues; state.busy = false;
  state.project = { ...state.project, mission: r.mission }; state.wps = new Set(); if (state.selection.kind === 'waypoints') state.selection = { kind: 'none' };
  reanalyse(); notify();
}
/** The only way to change the project. `tag` merges quick repeated changes, into one undo step. A drag has its own tag and is always one step. */
export function update(fn: (p: Project) => Project, tag = '') {
  const before = state.project, after = fn(before); if (after === before) return;
  const now = performance.now(); if (!(tag && tag === lastTag && (tag.startsWith('drag') || now - lastTime < 1200))) { state.undo.push(before); if (state.undo.length > 100) state.undo.shift(); }
  lastTag = tag; lastTime = now; state.redo = []; state.project = { ...after, modifiedAt: new Date().toISOString() }; state.dirty = true; settle(); saveDraft();
}
export function settle() {
  clearTimeout(timer); timer = 0; state.busy = false;
  if (needsGeneration(state.project)) { state.busy = true; timer = window.setTimeout(runGeneration, 60); if (!state.analysis) reanalyse(); } else reanalyse();
  notify();
}
export const patchSettings = (o: Partial<Settings>, tag = '') => update(p => ({ ...p, settings: { ...p.settings, ...o } }), tag);
export const setMission = (fn: (m: Mission) => Mission, tag = '') => update(p => p.mission ? { ...p, mission: fn(p.mission) } : p, tag);
export function regenerate() { state.genIssues = []; update(p => ({ ...p, mission: null }), ''); }
export function undo() { const p = state.undo.pop(); if (!p) return; state.redo.push(state.project); state.project = p; after(); }
export function redo() { const p = state.redo.pop(); if (!p) return; state.undo.push(state.project); state.project = p; after(); }
function after() { lastTag = ''; state.dirty = true; prune(); settle(); saveDraft(); }
function prune() {
  const p = state.project, ids = new Set(p.mission?.waypoints.map(w => w.id)); state.wps = new Set([...state.wps].filter(x => ids.has(x))); const s = state.selection;
  if (s.kind === 'area' && !p.areas.some(a => a.id === s.id) || s.kind === 'poi' && !p.pois.some(a => a.id === s.id) || s.kind === 'takeoff' && !p.takeoff || s.kind === 'waypoints' && !state.wps.size) state.selection = { kind: 'none' };
}
export function load(p: Project) { state.project = p; state.undo = []; state.redo = []; state.dirty = false; state.genIssues = []; state.importIssues = []; state.selection = { kind: 'none' }; state.wps = new Set(); state.draft = []; state.tool = 'select'; lastTag = ''; clearDraft(); settle(); }
export function select(s: Selection) { state.selection = s; if (s.kind !== 'waypoints') state.wps = new Set(); if (s.kind === 'waypoints') state.tab = 'waypoints'; else if (s.kind !== 'none') state.tab = 'objects'; notify(); }
export function selectWaypoint(i: number, ctrl: boolean, shift: boolean) {
  const w = state.project.mission!.waypoints, id = w[i]!.id;
  if (shift && state.anchor >= 0) { const [a, b] = [Math.min(state.anchor, i), Math.max(state.anchor, i)]; state.wps = new Set([...(ctrl ? state.wps : []), ...w.slice(a, b + 1).map(x => x.id)]); }
  else { if (ctrl) { const s = new Set(state.wps); s.has(id) ? s.delete(id) : s.add(id); state.wps = s; } else state.wps = new Set([id]); state.anchor = i; }
  select(state.wps.size ? { kind: 'waypoints' } : { kind: 'none' });
}
export function setTool(t: Tool) { state.tool = t; state.draft = []; state.cursor = null; if (t === 'exclusion' && !['nocapture', 'nofly', 'obstacle'].includes(state.drawKind)) state.drawKind = 'nofly'; if (t === 'building') state.drawKind = 'building'; if ((t === 'polygon' || t === 'rectangle' || t === 'circle') && state.drawKind !== 'hole') state.drawKind = 'region'; notify(); }

// Draft recovery. It only covers an accidental close; the project file is the real save. Large pictures and grids do not fit in browser storage and are left out.
const LIMIT = 4e6; let draftTimer = 0;
export function saveDraft() { clearTimeout(draftTimer); draftTimer = window.setTimeout(() => { if (!state.dirty) return; const p = state.project, base = p.mission?.origin === 'auto' ? { ...p, mission: null } : p; for (const [i, q] of [base, { ...base, layers: base.layers.filter(l => l.kind !== 'image') }, { ...base, layers: base.layers.filter(l => l.kind !== 'image'), terrain: [] }].entries()) { const s = JSON.stringify(q); if (s.length < LIMIT && write('draft', s)) { write('draft-partial', i ? '1' : '0'); return; } } }, 800); }
export const draftPartial = () => { try { return localStorage.getItem('airmapper.draft-partial') === '1'; } catch { return false; } };
export function clearDraft() { clearTimeout(draftTimer); try { localStorage.removeItem('airmapper.draft'); } catch { /* storage is off */ } }
export const readDraft = () => { try { return localStorage.getItem('airmapper.draft'); } catch { return null; } };
