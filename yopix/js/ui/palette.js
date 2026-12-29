// Панель «Цвета»: основной и запасной цвет, ползунки, палитра документа.
import { fromHsv, parseHex, toHex, toHsv } from '../color.js';
import { t } from '../i18n.js';
import { el, key } from './dom.js';
import { createMenu } from './menu.js';
import { createPanel } from './panel.js';

const MENU = [['palettePreset', 'paletteOpen', 'paletteSave'], ['paletteCollect', 'paletteSort'], ['paletteApply', 'recolor', 'convertMode']];

export function createPalette({ bus, session, actions, current }) {
  let which = 'front';                                       // какой из двух цветов правят ползунки
  let hsv = [0, 0, 0];                                       // помним отдельно: у чёрного и серого тон из цвета не восстановить
  const well = (name) => el('button.well', { type: 'button', title: t(`palette.${name}`), 'aria-label': t(`palette.${name}`), onclick: () => { which = name; mark(); } });
  const front = well('front'), back = well('back'), list = el('div.swatches');
  const hex = el('input.hex', { type: 'text', maxLength: 9, spellcheck: false, 'aria-label': t('palette.hex'), onchange: () => {
    const color = parseHex(hex.value);
    if (color) session.set({ [which]: toHex(color) });
    mark();
  } });
  const slider = (name, max) => el('input', { type: 'range', min: 0, max, title: t(`palette.${name}`), 'aria-label': t(`palette.${name}`), oninput: () => {
    hsv = [hue, saturation, value].map((input) => Number(input.value));
    session.set({ [which]: toHex([...fromHsv(hsv), Number(alpha.value)]) });
  } });
  const hue = slider('hue', 360), saturation = slider('saturation', 100), value = slider('value', 100), alpha = slider('alpha', 255);
  hue.className = 'hue';

  const setPalette = (change) => {
    const project = current();
    project?.run([{ type: 'set_palette', colors: change(project.info.palette) }]);
  };
  const add = key('plus', t('palette.add'), () => setPalette((colors) => [...colors, session.get(which)]));
  const remove = key('minus', t('palette.remove'), () => {
    const at = current()?.info.palette.lastIndexOf(session.get(which));
    if (at >= 0) setPalette((colors) => colors.filter((_, index) => index !== at));
  });
  const swap = key('swap', t('actions.swap'), () => actions.run('swap'), actions.get('swap').key);
  /** Ряд цветов для теней и градиента: первый и последний цвет показывают по очереди. С Shift то же без кнопки. */
  let from = null;                                           // null: ряд не выбирают; -1: ждём первый цвет; иначе его номер
  const ramp = key('ramp', t('palette.ramp'), () => {
    from = session.get('ramp').length || from !== null ? null : -1;
    if (from === null) session.set({ ramp: [] });
    mark();
  });
  function chooseRamp(index) {
    const colors = current().info.palette;
    if (from < 0) { from = index; session.set({ ramp: [colors[index]] }); return; }
    const row = colors.slice(Math.min(from, index), Math.max(from, index) + 1);
    from = null;
    session.set({ ramp: index < colors.indexOf(row.at(-1)) ? row.toReversed() : row });
  }
  const panel = createPanel(session, 'palette', el('div.wells', {}, el('div.well-pair', {}, back, front), hex, swap),
    el('div.sliders', {}, hue, saturation, value, alpha), list, el('div.palette-keys', {}, createMenu(actions, MENU, t('palette.menu')), ramp, add, remove));

  function mark() {
    const color = parseHex(session.get(which)), same = toHex(fromHsv(hsv)) === toHex(color.slice(0, 3));
    if (!same) hsv = toHsv(color);
    for (const [node, name] of [[front, 'front'], [back, 'back']]) {
      node.style.setProperty('--color', session.get(name));
      node.classList.toggle('chosen', which === name);
      node.setAttribute('aria-pressed', String(which === name));
    }
    if (document.activeElement !== hex) hex.value = session.get(which);
    [hue.value, saturation.value, value.value, alpha.value] = [...hsv, color[3]];
    const paint = (input, from, to) => input.style.setProperty('--track', `linear-gradient(90deg, ${toHex(from)}, ${toHex(to)})`);
    paint(saturation, fromHsv([hsv[0], 0, hsv[2]]), fromHsv([hsv[0], 100, hsv[2]]));
    paint(value, [0, 0, 0], fromHsv([hsv[0], hsv[1], 100]));
    paint(alpha, [...color.slice(0, 3), 0], color.slice(0, 3));
    const row = session.get('ramp');
    ramp.setAttribute('aria-pressed', String(from !== null || row.length > 1));
    for (const swatch of list.children) {
      swatch.classList.toggle('ramp', row.includes(swatch.dataset.color));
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
      onclick: (event) => {
        if (event.shiftKey && from === null) from = colors.indexOf(session.get(which));
        if (from === null) session.set({ [which]: color }); else chooseRamp(index);
      },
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
