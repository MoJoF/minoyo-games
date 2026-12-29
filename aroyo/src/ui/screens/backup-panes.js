// Две части настроек: резервная копия файлом и автоматические снимки.

import { h, refill } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS, plural } from '../../texts.js';
import { backupName, BackupError } from '../../data/backup.js';
import { ZipError } from '../../data/zip.js';
import { choiceDialog, confirmDialog, toast } from '../components/dialogs.js';

const T = TEXTS.backup;
const date = (time) => new Date(time).toLocaleString('ru', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const notes = (n) => plural(n, TEXTS.count.notes);

/** Отдаёт файл браузеру на сохранение. */
function download(file, name) {
  const url = URL.createObjectURL(file), link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);   // большой файл браузер дочитывает не сразу
}

/** Ошибку файла называет своими словами, остальные отдаёт общему обработчику. */
async function explained(ctx, action) {
  await ctx.attempt(async () => {
    try { await action(); } catch (error) {
      if (!(error instanceof BackupError || error instanceof ZipError)) throw error;
      console.warn('Копия не подошла', error); toast(T.errors[error.code]);
    }
  });
}

const report = ({ notes: count, lostImages }) => toast([count ? T.loaded(notes(count)) : T.nothingNew, lostImages > 0 && T.lostImages(lostImages)].filter(Boolean).join(' '));

export function backupPane(ctx) {
  const last = h('p', { class: 'muted' }), saveText = h('span', {}, T.save), loadText = h('span', {}, T.load);
  const save = h('button', { type: 'button', class: 'button primary', onclick: async () => {
    save.disabled = true; saveText.textContent = T.saving;
    await explained(ctx, async () => {
      if (!await ctx.closeEditor()) return;
      const { file, exportedAt } = await ctx.backup.pack();
      download(file, backupName(exportedAt)); await ctx.setSetting('lastExportAt', exportedAt); update();
    });
    save.disabled = false; saveText.textContent = T.save;
  } }, icon('save'), saveText);

  const input = h('input', { type: 'file', accept: '.zip,application/zip', class: 'visually-hidden', onchange: async () => {
    const [file] = input.files; input.value = ''; if (!file) return;
    input.disabled = true; loadText.textContent = T.loading;
    await explained(ctx, async () => {
      const data = await ctx.backup.unpack(file);
      const mode = await choiceDialog({ title: T.loadTitle, lines: [T.loadText(date(data.exportedAt), notes(data.notes.length)), T.now(notes(ctx.library.notes.size))],
        options: [{ value: 'merge', label: T.merge, hint: T.mergeHint }, { value: 'replace', label: T.replace, hint: T.replaceHint, danger: true }] });
      if (!mode || !await ctx.closeEditor()) return;
      report(await ctx.backup.load(data, { replace: mode === 'replace' }));
      await ctx.refreshSettings();
    });
    input.disabled = false; loadText.textContent = T.load;
  } });

  const update = () => { const time = ctx.settings.lastExportAt; last.textContent = time ? T.last(date(time)) : T.never; };
  const el = h('section', { class: 'pane' }, h('h2', {}, T.title), h('p', {}, T.about), last, h('div', { class: 'editor-actions' }, save, h('label', { class: 'button file-button' }, input, icon('load'), loadText)));
  return { el, update };
}

export function snapshotsPane(ctx) {
  const list = h('ul', { class: 'manage-list' });
  const restore = async (row) => {
    if (!await confirmDialog({ title: T.restoreTitle(date(row.createdAt)), text: T.restoreText, action: T.restore }) || !await ctx.closeEditor()) return;
    await ctx.attempt(async () => {
      const { lostImages } = await ctx.backup.restore(row.id);
      toast([T.restored, lostImages > 0 && T.lostImages(lostImages)].filter(Boolean).join(' ')); await ctx.refreshSettings();
    });
  };
  const update = () => ctx.backup.list().then((rows) => refill(list, rows.length ? rows.map((row) => h('li', {}, h('span', { class: 'grow' }, date(row.createdAt), h('span', { class: 'muted note' }, `${notes(row.notes)}, ${T.reasons[row.reason] ?? row.reason}`)),
    h('button', { type: 'button', class: 'button', dataset: { key: `restore-${row.id}` }, 'aria-label': `${T.restore}: ${date(row.createdAt)}`, onclick: () => restore(row) }, T.restore))) : h('li', { class: 'muted' }, T.noSnapshots)),
  (error) => console.error('Список снимков не прочитался', error));
  return { el: h('section', { class: 'pane' }, h('h2', {}, T.snapshots), h('p', {}, T.snapshotsAbout), list), update };
}
