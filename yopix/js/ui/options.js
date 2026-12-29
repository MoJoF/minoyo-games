// Полоса настроек текущего инструмента.
import { t } from '../i18n.js';
import { TILE_MODES } from '../tiles.js';
import { TOOLS } from '../tools.js';
import { actionKey, choice, el, icon, key } from './dom.js';
import { DITHERS } from './dialogs.js';

/** Значки способов ставить тайлы. */
const TILE_ICONS = { brush: 'pencil', rectangle: 'rectangle', flood: 'bucket', pick: 'pipette' };
const MAX_SIZE = 64, MODES = ['replace', 'add', 'subtract', 'intersect'], TURNS = [1, 2, 4], TURNING = ['flipX', 'flipY', 'turnLeft', 'turnRight'];

export function createOptions({ bus, session, actions, current }) {
  const bar = el('div.options', { role: 'toolbar', 'aria-label': t('options.title') });
  let updates = [];

  /** Переключатель со значком. */
  const toggle = (name, iconName, needed = () => true) => () => {
    const node = key(iconName, t(`options.${name}`), () => session.set({ [name]: !session.get(name) }));
    updates.push(() => { node.setAttribute('aria-pressed', String(session.get(name))); node.hidden = !needed(); });
    return node;
  };
  const patterned = () => session.get('dither') !== 'none';

  /** Ползунок с числом. */
  const slider = (name, min, max, needed = () => true) => () => {
    const input = el('input', { type: 'range', min, max, oninput: () => session.set({ [name]: Number(input.value) }) }), value = el('output');
    const node = el('label.option', {}, el('span', { textContent: t(`options.${name}`) }), input, value);
    updates.push(() => { input.value = session.get(name); value.textContent = session.get(name); node.hidden = !needed(); });
    return node;
  };

  /** Поле, которое меняет поднятые пиксели. */
  const number = (name, read, write) => {
    const input = el('input', {
      type: 'number', min: name === 'angle' ? -360 : 1, max: name === 'angle' ? 360 : 2048,
      onchange: () => {
        const { selection } = current();
        if (Number.isInteger(input.valueAsNumber) && (name === 'angle' || input.valueAsNumber > 0) && selection.lift()) selection.adjust((place) => write(place, input.valueAsNumber));
        bus.emit('selection:changed');   // не поднялось или число не подошло: поле вернётся к настоящему значению
      },
    });
    updates.push(() => { if (document.activeElement !== input) input.value = read(); });
    return el('label.option', {}, el('span', { textContent: t(`options.${name}`) }), input);
  };

  /** Размер рамки до поворота. */
  const side = (name) => () => {
    const selection = current()?.selection, place = selection?.floating?.place;
    return place?.[name] ?? selection?.bounds?.[name] ?? '';
  };

  /** Кнопки действий, которые гаснут сами. */
  const buttons = (ids) => ids.map((id) => {
    const made = actionKey(actions, id);
    updates.push(made.update);
    return made.node;
  });

  /** Один из нескольких способов: [значение, значок, ключ названия]. */
  const several = (name, list) => () => el('div.choice', { role: 'group', 'aria-label': t(`options.${name}`) }, ...list.map(([value, iconName, label]) => {
    const node = key(iconName, t(label), () => session.set({ [name]: value }));
    updates.push(() => node.setAttribute('aria-pressed', String(session.get(name) === value)));
    return node;
  }));

  const BUILD = {
    size: slider('size', 1, MAX_SIZE),
    brush: () => {
      const node = key('ellipse', t('options.round'), () => session.set({ brush: session.get('brush') === 'round' ? 'square' : 'round' }));
      updates.push(() => node.setAttribute('aria-pressed', String(session.get('brush') === 'round')));
      return node;
    },
    pixelPerfect: toggle('pixelPerfect', 'perfect'),
    filled: toggle('filled', 'bucket'),
    tolerance: slider('tolerance', 0, 255),
    contiguous: toggle('contiguous', 'linked'),
    allLayers: toggle('allLayers', 'layers'),
    mirrorX: toggle('mirrorX', 'mirrorX'),
    mirrorY: toggle('mirrorY', 'mirrorY'),
    /** Нажатия перебирают: без поворота, вдвое, вчетверо. */
    turns: () => {
      const node = key('turns', t('options.turns'), () => session.set({ turns: TURNS[(TURNS.indexOf(session.get('turns')) + 1) % TURNS.length] })), badge = el('b.badge');
      node.append(badge);
      updates.push(() => { node.setAttribute('aria-pressed', String(session.get('turns') > 1)); badge.textContent = session.get('turns') > 1 ? session.get('turns') : ''; });
      return node;
    },
    dither: () => {
      const input = choice('dither', DITHERS.map((name) => [name, t(`dither.${name}`)]), session.get('dither'));
      input.setAttribute('aria-label', t('dither.title'));
      input.title = t('dither.title');
      input.onchange = () => { session.set({ dither: input.value }); input.blur(); };
      return input;
    },
    ditherLevel: slider('ditherLevel', 0, 100, patterned),
    ditherBack: toggle('ditherBack', 'swap', patterned),
    radial: toggle('radial', 'radial'),
    smooth: toggle('smooth', 'smooth'),
    text: () => {
      const input = el('textarea', { rows: 1, maxLength: 1000, 'aria-label': t('tools.text'), oninput: () => session.set({ text: input.value }) });
      updates.push(() => { if (document.activeElement !== input) input.value = session.get('text'); });
      return input;
    },
    textScale: slider('textScale', 1, 16),
    selectRound: toggle('selectRound', 'ellipse'),
    byPoints: toggle('byPoints', 'polygon'),
    spacing: slider('spacing', 0, 64),
    stampColor: toggle('stampColor', 'palette'),
    selectMode: several('selectMode', MODES.map((mode) => [mode, `mode-${mode}`, `options.${mode}`])),
    tileMode: several('tileMode', TILE_MODES.map((mode) => [mode, TILE_ICONS[mode], `tiles.${mode}`])),
    turnTiles: () => el('div.choice', {}, ...buttons(TURNING)),
    slices: () => {
      const list = el('select', { 'aria-label': t('slices.title'), onchange: () => { current().slice = Number(list.value) || null; list.blur(); bus.emit('slice:chosen'); } }), hint = el('span.option', { textContent: t('slices.hint') });
      updates.push(() => {
        const slices = current()?.info.slices ?? [];
        list.replaceChildren(el('option', { value: '', textContent: t('slices.none') }), ...slices.map(({ id, name }) => el('option', { value: id, textContent: name })));
        list.value = current()?.slice ?? '';
        list.hidden = !slices.length;
        hint.hidden = !!slices.length;
      });
      return el('div.choice', {}, list, hint, ...buttons(['sliceSettings', 'deleteSlice']));
    },
    transform: () => el('div.choice', {}, ...buttons(TURNING), number('width', side('width'), (place, width) => ({ ...place, width })), number('height', side('height'), (place, height) => ({ ...place, height })),
    number('angle', () => current()?.selection.floating?.place.angle ?? 0, (place, angle) => ({ ...place, angle }))),
  };

  /** Кнопки, которые нужны, пока пиксели подняты. */
  const landing = el('div.choice', {}, key('check', t('options.drop'), () => current().selection.commit()), key('close', t('options.cancel'), () => current().selection.cancel()));

  const update = () => {
    updates.forEach((run) => run());
    landing.hidden = !current()?.selection.floating;
  };
  function build() {
    updates = [];
    const name = session.get('tool'), names = TOOLS[name].options ?? [];
    bar.replaceChildren(el('span.option-tool.light', {}, icon(name), t(`tools.${name}`)), ...names.map((option) => BUILD[option]()), landing);
    update();
  }

  bus.on('session:changed', ({ keys }) => (keys.includes('tool') ? build() : update()));
  bus.on('selection:changed', update);
  bus.on('project:changed', update);
  for (const event of ['project:opened', 'project:cursor', 'slice:chosen', 'tiles:changed']) bus.on(event, update);
  build();
  return bar;
}
