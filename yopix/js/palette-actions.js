// Действия с палитрой: собрать, применить, отсортировать, открыть, сохранить, перекрасить, сменить цветовой режим.
import { download, pickFiles } from './files.js';
import { readPalette, sortColors, writeGpl } from './palette-files.js';
import { PRESETS } from './palettes.js';
import { askApply, askCollect, askMode, askPreset } from './ui/dialogs.js';

/** Номер прозрачного цвета; undefined вне палитрового режима. */
const emptyAt = ({ mode }) => mode.indexed?.transparent;

/** Цвета палитры без прозрачного. */
export const paletteColors = (info) => info.palette.filter((_, index) => index !== emptyAt(info));

/** @returns {Record<string, import('./actions.js').Action>} */
export function paletteActions({ bus, session, current }) {
  const hasProject = () => !!current(), hasColors = () => hasProject() && paletteColors(current().info).length > 0;
  /** Меняет палитру целиком. Прозрачный цвет палитрового рисунка остаётся на своём месте, рисунок сохраняет цвета. */
  const replace = (colors) => {
    const project = current(), at = emptyAt(project.info), empty = project.info.palette[at];
    project.run([{ type: 'set_palette', colors: empty ? colors.filter((color) => color !== empty).toSpliced(at, 0, empty) : colors, remap: true }]);
  };
  const dithered = (form) => ({ dither: form.dither, strength: form.strength });

  return {
    palettePreset: { run: async () => { const name = await askPreset(PRESETS); if (name) replace(PRESETS[name]); }, ready: hasProject },
    paletteOpen: {
      run: async () => {
        const [file] = await pickFiles('.gpl,.hex,.pal,.txt');
        if (!file) return;
        const colors = readPalette(await file.text());
        if (colors) replace(colors); else bus.emit('toast:show', { key: 'notPalette', bad: true });
      },
      ready: hasProject,
    },
    paletteSave: {
      run: () => { const { info } = current(); download(`${info.name}.gpl`, new TextEncoder().encode(writeGpl(info.name, paletteColors(info))), 'text/plain'); },
      ready: hasColors,
    },
    paletteCollect: { run: async () => { const max = await askCollect(); if (max) current().run([{ type: 'collect_palette', max }]); }, ready: hasProject },
    paletteSort: { run: () => replace(sortColors(paletteColors(current().info))), ready: hasColors },
    paletteApply: {
      run: async () => {
        const form = await askApply(), { layer } = current();
        if (form) current().run([{ type: 'apply_palette', ...(form.only ? { layer } : {}), ...dithered(form) }]);
      },
      ready: () => hasColors() && !current().info.mode.indexed,
    },
    /** Все пиксели запасного цвета становятся основного, и в палитре тоже. */
    recolor: {
      run: () => {
        const project = current(), { palette, mode } = project.info, from = session.get('back'), to = session.get('front');
        const changed = [...new Set(palette.map((color) => (color === from ? to : color)))];
        // В палитрового рисунка нового цвета ещё нет: сначала добавляем его, потом убираем прежний.
        const known = palette.includes(to) ? palette : [...palette, to];
        project.run([{ type: 'set_palette', colors: known }, { type: 'replace_color', from, to }, { type: 'set_palette', colors: mode.indexed ? changed : palette.includes(from) ? changed : palette, remap: true }]);
      },
      ready: () => hasProject() && session.get('front') !== session.get('back') && (!current().info.mode.indexed || current().info.palette.includes(session.get('back'))),
    },
    convertMode: {
      run: async () => {
        const form = await askMode(current().info.mode);
        if (form) current().run([{ type: 'convert_mode', mode: form.mode, ...dithered(form) }]);
      },
      ready: hasProject,
    },
  };
}
