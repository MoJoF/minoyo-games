// Полоса настроек текущего инструмента.
import { t } from '../i18n.js';
import { TOOLS } from '../tools.js';
import { actionKey, el, icon, key } from './dom.js';

const MAX_SIZE = 64, MODES = ['replace', 'add', 'subtract', 'intersect'];

export function createOptions({ bus, session, actions, current }) {
  const bar = el('div.options', { role: 'toolbar', 'aria-label': t('options.title') });
  let updates = [];

  /** Переключатель со значком. */
  const toggle = (name, iconName) => () => {
    const node = key(iconName, t(`options.${name}`), () => session.set({ [name]: !session.get(name) }));
    updates.push(() => node.setAttribute('aria-pressed', String(session.get(name))));
    return node;
  };

  /** Ползунок с числом. */
  const slider = (name, min, max) => () => {
    const input = el('input', { type: 'range', min, max, oninput: () => session.set({ [name]: Number(input.value) }) }), value = el('output');
    updates.push(() => { input.value = session.get(name); value.textContent = session.get(name); });
    return el('label.option', {}, el('span', { textContent: t(`options.${name}`) }), input, value);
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
    selectMode: () => el('div.choice', { role: 'group', 'aria-label': t('options.selectMode') }, ...MODES.map((mode) => {
      const node = key(`mode-${mode}`, t(`options.${mode}`), () => session.set({ selectMode: mode }));
      updates.push(() => node.setAttribute('aria-pressed', String(session.get('selectMode') === mode)));
      return node;
    })),
    transform: () => el('div.choice', {}, ...['flipX', 'flipY', 'turnLeft', 'turnRight'].map((id) => {
      const made = actionKey(actions, id);
      updates.push(made.update);
      return made.node;
    }), number('width', side('width'), (place, width) => ({ ...place, width })), number('height', side('height'), (place, height) => ({ ...place, height })),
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
  bus.on('project:opened', update);
  build();
  return bar;
}
