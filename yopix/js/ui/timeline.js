// Таймлайн: строки это слои, столбцы это кадры. Клетка занята, если на слое в этом кадре что-то есть.
import { editTag } from '../layer-actions.js';
import { t } from '../i18n.js';
import { ancestorsOf, dropLayer, isSeen, shownLayers } from '../layer-tree.js';
import { actionKey, el } from './dom.js';
import { createMenu } from './menu.js';
import { createPanel } from './panel.js';

const HEAD_ROWS = 2;                              // строка тегов и строка номеров
const KEYS = ['previousFrame', 'play', 'nextFrame', 'newFrame', 'duplicateFrame', 'deleteFrame', 'onion'];
const MENU = [
  ['newFrame', 'duplicateFrame', 'linkedFrame', 'deleteFrame', 'duration', 'reverseFrames', 'frameLeft', 'frameRight'],
  ['linkCels', 'unlinkCels', 'deleteCels'],
  ['newTag'],
];

export function createTimeline({ bus, session, actions, current, player, renderer }) {
  const grid = el('div.timeline-grid'), keys = KEYS.map((id) => actionKey(actions, id));
  const range = el('select', { 'aria-label': t('timeline.range'), onchange: () => {
    const [kind, value] = range.value.split(':');
    current().playTag = kind === 'tag' ? Number(value) : null;
    if (kind === 'loop') session.set({ loop: value });
    if (player.playing) player.play();
    range.blur();                                  // иначе горячие клавиши доставались бы списку
  } });
  const onionField = (name, max) => {
    const input = el('input', { type: 'number', min: 0, max, value: session.get(name), onchange: () => {
      const value = input.valueAsNumber;
      if (Number.isInteger(value) && value >= 0 && value <= max) session.set({ [name]: value }); else input.value = session.get(name);
      renderer.request();
    } });
    return el('label.option', {}, el('span', { textContent: t(`timeline.${name}`) }), input);
  };
  const onion = el('div.choice.onion', {}, onionField('onionBefore', 8), onionField('onionAfter', 8), onionField('onionOpacity', 100));
  const panel = createPanel(session, 'timeline',
    el('div.panel-keys', {}, ...keys.map((made) => made.node), createMenu(actions, MENU, t('timeline.menu')), range, onion), el('div.timeline-scroll', {}, grid));

  let layers = [], frames = [], drag = null;

  /** Клетка под указателем: номер слоя и кадра; null там, где это имя слоя или номер кадра. */
  function cellUnder(event) {
    const box = grid.getBoundingClientRect(), style = getComputedStyle(grid);
    const [name, frame] = style.gridTemplateColumns.split(' ').map(parseFloat), rows = style.gridTemplateRows.split(' ').map(parseFloat), scroll = grid.parentElement;
    const x = event.clientX - box.left, y = event.clientY - box.top;
    // Имена и номера прилипают к краю, поэтому смотрим на то, что видно, а не на прокрученное место.
    const overName = event.clientX - scroll.getBoundingClientRect().left < name, overHead = event.clientY - scroll.getBoundingClientRect().top < rows[0] + rows[1];
    const row = Math.floor((y - rows[0] - rows[1]) / rows[HEAD_ROWS]), column = Math.floor((x - name) / frame);
    const limit = (value, list) => Math.max(0, Math.min(list.length - 1, value));
    return { layer: overHead ? null : layers[limit(row, layers)] ?? null, frame: overName ? null : frames[limit(column, frames)] ?? null };
  }

  grid.onpointerdown = (event) => {
    const project = current();
    if (event.button !== 0 || event.target.closest('.tag')) return;
    const { layer, frame } = cellUnder(event);
    project.select({ layer: layer?.id, frame: frame?.id, extend: event.shiftKey });
    // Пальцем таймлайн прокручивают, поэтому перетаскивание только мышью и пером; для пальцев те же действия есть в меню.
    if (event.pointerType !== 'touch' && !event.shiftKey) {
      drag = { layer, frame, over: null };
      grid.setPointerCapture(event.pointerId);
    }
  };
  grid.onpointermove = (event) => {
    if (!drag) return;
    const over = cellUnder(event), same = over.layer === drag.layer && over.frame === drag.frame;
    drag.over = same ? null : over;
    marker.hidden = same;
    if (!same) place(marker, drag.layer && (over.layer ?? drag.layer), drag.frame && (over.frame ?? drag.frame));
  };
  grid.onpointerup = (event) => {
    const { layer, frame, over } = drag ?? {}, project = current();
    drag = null;
    marker.hidden = true;
    if (!over) return;
    if (layer && frame) {
      const to = { layer: (over.layer ?? layer).id, frame: (over.frame ?? frame).id };
      if (!project.info.cels.some((cel) => cel.layer === layer.id && cel.frame === frame.id)) return;
      if (project.run([{ type: 'copy_cel', layer: layer.id, frame: frame.id, to_layer: to.layer, to_frame: to.frame, move: !(event.ctrlKey || event.metaKey || event.altKey) }])) project.select(to);
    } else if (layer && over.layer) {
      const place = dropLayer(project.info.layers, layer.id, over.layer.id);
      if (place) project.run([{ type: 'move_layer', layer: layer.id, ...place }]);
    }
    else if (frame && over.frame) project.run([{ type: 'move_frame', frame: frame.id, index: frames.indexOf(over.frame) }]);
  };
  grid.onpointercancel = () => { drag = null; marker.hidden = true; };
  grid.ondblclick = (event) => {
    const { layer, frame } = cellUnder(event);
    if (!layer && frame) actions.run('duration'); else if (layer && !frame) actions.run('layerSettings');
  };

  /** Ставит элемент в клетку; без слоя или кадра тянет через все. */
  function place(node, layer, frame) {
    const row = layer ? layers.indexOf(layer) + HEAD_ROWS + 1 : null, column = frame ? frames.indexOf(frame) + 2 : null;
    node.style.gridRow = row ?? `2 / ${layers.length + HEAD_ROWS + 1}`;
    node.style.gridColumn = column ?? `1 / ${frames.length + 2}`;
    return node;
  }
  const marker = el('div.drop-place', { hidden: true }), playhead = el('div.playhead', { hidden: true });

  function build() {
    const project = current();
    if (!project) return;
    const { info } = project;
    layers = shownLayers(info.layers, project.folded).toReversed();
    frames = info.frames;
    grid.style.gridTemplateColumns = `var(--name) repeat(${frames.length}, var(--cell))`;
    grid.style.gridTemplateRows = `18px 22px repeat(${Math.max(1, layers.length)}, var(--cell))`;
    const cels = new Map(info.cels.map((cel) => [`${cel.layer} ${cel.frame}`, cel])), uses = new Map();
    info.cels.forEach((cel) => uses.set(cel.data, (uses.get(cel.data) ?? 0) + 1));
    const nodes = [];
    for (const tag of info.tags) {
      const [from, to] = [tag.from, tag.to].map((id) => frames.findIndex((frame) => frame.id === id));
      const node = el('button.tag', { type: 'button', textContent: tag.name, title: tag.name, onclick: () => editTag(project, tag) });
      node.style.gridArea = `1 / ${from + 2} / 2 / ${to + 3}`;
      nodes.push(node);
    }
    frames.forEach((frame, index) => {
      const node = el('span.frame-number', { textContent: index + 1, title: t('timeline.duration', { ms: frame.duration_ms }) });
      node.style.gridArea = `2 / ${index + 2}`;
      nodes.push(node);
    });
    for (const layer of layers) {
      nodes.push(place(el(`span.layer-name${isSeen(info.layers, layer) ? '' : '.unseen'}${layer.kind === 'group' ? '.group' : ''}`, { textContent: layer.name, style: `--depth:${ancestorsOf(info.layers, layer).length}` }), layer, frames[0]));
      nodes.at(-1).style.gridColumn = 1;
      frames.forEach((frame, index) => {
        const cel = cels.get(`${layer.id} ${frame.id}`);
        if (!cel) return;
        const joined = frames[index + 1] && cels.get(`${layer.id} ${frames[index + 1].id}`)?.data === cel.data;
        nodes.push(place(el(`span.cel${uses.get(cel.data) > 1 ? '.linked' : ''}${joined ? '.joined' : ''}`), layer, frame));
      });
    }
    const corner = el('span.corner');
    corner.style.gridArea = '1 / 1 / 3 / 2';
    grid.replaceChildren(corner, ...nodes, marker, playhead, ...chosen());
    fillRange(info);
    update();
  }

  /** Подсветка выбранного отрезка. */
  function chosen() {
    const project = current(), { frames: columns } = project.cells, rows = project.cells.layers.filter((id) => layers.some((layer) => layer.id === id));
    const node = el('div.chosen-cells'), at = (id) => frames.findIndex((frame) => frame.id === id) + 2, row = (id) => layers.findIndex((layer) => layer.id === id) + HEAD_ROWS + 1;
    if (!rows.length) return [];
    node.style.gridArea = `${row(rows.at(-1))} / ${at(columns[0])} / ${row(rows[0]) + 1} / ${at(columns.at(-1)) + 1}`;
    const number = el('div.chosen-frame');
    number.style.gridArea = `2 / ${at(project.frame)}`;
    if (!rows.includes(project.layer)) return [node, number];   // выбранный слой внутри свёрнутой группы
    const name = el('div.chosen-layer');
    name.style.gridArea = `${row(project.layer)} / 1`;
    return [node, number, name];
  }

  function fillRange(info) {
    const loops = ['forward', 'reverse', 'ping_pong'].map((loop) => el('option', { value: `loop:${loop}`, textContent: t(`timeline.${loop}`) }));
    range.replaceChildren(...loops, ...info.tags.map((tag) => el('option', { value: `tag:${tag.id}`, textContent: tag.name })));
    range.value = player.tag ? `tag:${player.tag.id}` : `loop:${session.get('loop')}`;
  }

  function update() {
    keys.forEach((made) => made.update());
    keys[1].node.firstChild.className = `icon icon-${player.playing ? 'pause' : 'play'}`;
    onion.hidden = !session.get('onion');
    playhead.hidden = !player.playing;
    if (player.playing) {
      place(playhead, null, frames.find((frame) => frame.id === player.frame));
    }
  }

  bus.on('project:opened', build);
  bus.on('project:folded', build);
  bus.on('project:changed', ({ outcome }) => { if (outcome.structure) build(); else update(); });
  bus.on('project:cursor', () => {
    grid.querySelectorAll('.chosen-cells, .chosen-frame, .chosen-layer').forEach((node) => node.remove());
    grid.append(...chosen());
    grid.querySelector('.chosen-frame')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    update();
  });
  bus.on('player:changed', update);
  bus.on('session:changed', update);
  return panel;
}
