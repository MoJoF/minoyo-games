// Панель «Цвета»: основной и запасной цвет, палитра документа.
import { t } from '../i18n.js';
import { el, key } from './dom.js';
import { createPanel } from './panel.js';

/** Цвет без непрозрачности, для поля выбора цвета: оно понимает только #rrggbb. */
export const opaque = (color) => color.slice(0, 7);

export function createPalette({ bus, session, actions, current }) {
  const well = (name) => el('input.well', { type: 'color', title: t(`palette.${name}`), 'aria-label': t(`palette.${name}`), oninput: (e) => session.set({ [name]: e.target.value }) });
  const front = well('front'), back = well('back'), list = el('div.swatches');
  const add = key('plus', t('palette.add'), () => {
    const project = current();
    if (project) project.run([{ type: 'set_palette', colors: [...project.info.palette, session.get('front')] }]);
  });
  const swap = key(actions.get('swap').icon, t('actions.swap'), () => actions.run('swap'), actions.get('swap').key);
  const panel = createPanel(session, 'palette', el('div.wells', {}, el('div.well-pair', {}, back, front), swap, add), list);

  function mark() {
    front.value = opaque(session.get('front'));
    back.value = opaque(session.get('back'));
    for (const swatch of list.children) {
      swatch.classList.toggle('front', swatch.dataset.color === session.get('front'));
      swatch.classList.toggle('back', swatch.dataset.color === session.get('back'));
    }
  }

  let shown = '';
  function fill() {
    const project = current(), colors = project?.info.palette ?? [], skip = project?.info.mode.indexed?.transparent, now = JSON.stringify([colors, skip]);
    if (now === shown) return;
    shown = now;
    list.replaceChildren(...colors.map((color, index) => (index === skip ? null : el('button.swatch', {
      type: 'button', title: color, 'aria-label': t('palette.pick', { color }), 'data-color': color, style: `--color:${color}`,
      onclick: () => session.set({ front: color }),
      oncontextmenu: (event) => { event.preventDefault(); session.set({ back: color }); },
    }))).filter(Boolean));
    mark();
  }

  bus.on('session:changed', mark);
  bus.on('project:opened', fill);
  bus.on('project:changed', fill);
  mark();
  return panel;
}
