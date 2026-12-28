import { h, icon } from './dom.ts';
import { t } from '../i18n.ts';
export function toast(text: string, kind: 'info' | 'warning' | 'error' | 'ok' = 'info', action?: { label: string; run: () => void }, sticky = false) {
  const host = document.getElementById('toasts')!; if ([...host.children].some(c => c.getAttribute('data-text') === text)) return;
  const el = h('div.toast', { class: kind, role: kind === 'error' ? 'alert' : 'status', 'data-text': text }, icon(kind, 18), h('span', {}, text), action && h('button', { onClick: () => { el.remove(); action.run(); } }, action.label), h('button.icon', { 'aria-label': t('close'), onClick: () => el.remove() }, icon('close', 14)));
  host.append(el); if (!sticky) setTimeout(() => el.remove(), kind === 'error' ? 9000 : 5000);
}
