import { h, refill, segmented } from '../dom.js';
import { TEXTS, plural } from '../../texts.js';
import { backupPane, snapshotsPane } from './backup-panes.js';
import { arSupport } from '../../adapters/ar/support.js';
import { installPane } from './install-pane.js';

const T = TEXTS.settings;

const size = (bytes) => {
  const units = ['Б', 'КБ', 'МБ', 'ГБ']; let i = 0, n = bytes;
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i += 1; }
  return `${n.toLocaleString('ru', { maximumFractionDigits: n < 10 && i > 0 ? 1 : 0 })} ${units[i]}`;
};

export function settingsScreen(ctx) {
  const storage = h('div', {}), totals = h('p', { class: 'muted' }), ar = h('p', {}, TEXTS.ar.checking);
  arSupport().then((answer) => { ar.textContent = TEXTS.ar.support[answer]; });
  async function showStorage(note = null) {
    const [estimate, persisted] = await Promise.all([navigator.storage?.estimate?.() ?? {}, navigator.storage?.persisted?.() ?? false]);
    refill(storage, h('p', {}, estimate.quota ? T.used(size(estimate.usage), size(estimate.quota)) : T.usedUnknown), h('p', {}, persisted ? T.persisted : T.notPersisted),
      !persisted && navigator.storage?.persist && h('button', { type: 'button', class: 'button', dataset: { key: 'persist' }, onclick: async () => showStorage(await navigator.storage.persist() ? null : T.persistDenied) }, T.persist),
      note && h('p', { role: 'status' }, note));
  }
  const copies = backupPane(ctx), snapshots = snapshotsPane(ctx), install = installPane(ctx);
  const update = () => {
    copies.update(); snapshots.update(); install.update();
    totals.textContent = `${T.totals}: ${plural(ctx.library.notes.size, TEXTS.count.notes)}`;
    showStorage().catch((error) => console.error('Не удалось узнать состояние хранилища', error));
  };
  const el = h('div', { class: 'screen narrow' }, h('h1', {}, T.title),
    h('section', { class: 'pane' }, h('h2', {}, T.theme), segmented(T.theme, Object.entries(T.themes), ctx.settings.theme ?? 'system', (value) => ctx.setSetting('theme', value))),
    copies.el, snapshots.el, install.el,
    h('section', { class: 'pane' }, h('h2', {}, T.storage), storage),
    h('section', { class: 'pane' }, h('h2', {}, T.ar), ar),
    h('section', { class: 'pane' }, h('h2', {}, T.about), h('p', {}, T.local), totals));
  return { el, update };
}
