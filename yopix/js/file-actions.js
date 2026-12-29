// Действия меню «Файл»: открыть, сохранить, экспортировать, список рисунков, вкладки.
import { download, pickFiles, saveToDisk } from './files.js';
import { t } from './i18n.js';
import { askCut, askExport, askName, askNew, askServer } from './ui/dialogs.js';
import { showLibrary } from './ui/library.js';

const PICTURES = '.png,.gif,image/png,image/gif', ALL = `.yopix,.aseprite,.ase,${PICTURES}`;

/** @returns {Record<string, import('./actions.js').Action>} */
export function fileActions({ bus, session, workspace, clipboard, drafts, cloud }) {
  const current = () => workspace.current, hasProject = () => !!current();
  const failed = (error) => {
    if (!['CoreError', 'ServerError'].includes(error.name)) console.error(error);
    bus.emit('toast:show', { code: error.code ?? 'file', text: error.message, bad: true });
  };
  const layerName = () => t('app.layer', { n: 1 });

  /** Открывает файлы новыми вкладками. */
  async function open(files, cut = null) {
    for (const file of files) {
      try {
        const lost = workspace.open(new Uint8Array(await file.arrayBuffer()), { name: file.name, layer: layerName(), cut });
        if (lost.length) bus.emit('toast:show', { text: t('lost.title', { list: lost.map((one) => t(`lost.${one}`)).join(', ') }) });
      } catch (error) {
        failed(error);
      }
    }
  }

  /** Кладёт картинку из файла на текущий слой поднятой: её можно сразу подвинуть. */
  async function place(file) {
    try {
      clipboard.take(workspace.read(new Uint8Array(await file.arrayBuffer()), { name: file.name, layer: layerName(), cut: null }));
      clipboard.paste(current());
      session.set({ tool: 'move' });
    } catch (error) {
      failed(error);
    }
  }

  const actions = {
    new: { icon: 'plus', key: 'Alt+N', run: async () => { const options = await askNew(); if (options) workspace.create({ ...options, layerName: layerName() }); } },
    open: { icon: 'folder', key: 'Ctrl+O', run: async () => open(await pickFiles(ALL, true)) },
    openSheet: {
      run: async () => {
        const files = await pickFiles('.png,image/png'), cut = files.length ? await askCut() : null;
        if (cut) open(files, cut);
      },
    },
    placePicture: { run: async () => { const [file] = await pickFiles(PICTURES); if (file) place(file); }, ready: () => (current()?.layer ?? null) !== null },
    library: { icon: 'folder', key: 'Ctrl+Shift+O', run: () => showLibrary({ workspace, drafts, cloud, bus, failed }), ready: () => !!drafts || cloud.ready },
    server: { icon: 'cloud', run: () => askServer(cloud) },
    toServer: { icon: 'cloud', ready: () => cloud.ready && hasProject() && !current().sync, run: async () => {
      const project = current();
      project.selection.commit();
      try {
        await cloud.upload(project);
      } catch (error) {
        failed(error);
      }
    } },
    save: {
      icon: 'save', key: 'Ctrl+S', ready: hasProject,
      run: async () => {
        const project = current();
        project.selection.commit();
        try {
          const { name, bytes } = project.export({ format: 'yopix' }), written = await saveToDisk(name, bytes, project.handle);
          if (!written) return;
          project.handle = written.handle;
          bus.emit('toast:show', { key: 'fileSaved' });
        } catch (error) {
          failed(error);
        }
      },
    },
    export: {
      icon: 'export', key: 'Ctrl+Shift+E', ready: hasProject,
      run: async () => {
        const project = current();
        project.selection.commit();
        const what = await askExport(project);
        if (!what) return;
        try {
          const { name, mime, bytes } = project.export(what);
          download(name, bytes, mime);
        } catch (error) {
          failed(error);
        }
      },
    },
    rename: { run: async () => { const name = await askName(current().info.name); if (name) current().run([{ type: 'rename_sprite', name }]); }, ready: hasProject },
    closeTab: { key: 'Alt+W', run: () => workspace.close(current()), ready: hasProject },
    nextTab: { key: 'Alt+PageDown', run: () => workspace.step(1), ready: () => workspace.projects.length > 1 },
    previousTab: { key: 'Alt+PageUp', run: () => workspace.step(-1), ready: () => workspace.projects.length > 1 },
  };
  return { actions, open, place, failed };
}
