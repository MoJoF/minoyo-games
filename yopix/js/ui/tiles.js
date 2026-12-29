// Панель «Тайлы»: набор, его тайлы и выбранный из них узор. Видна, когда в рисунке есть наборы.
import { t } from '../i18n.js';
import { drawTiles } from '../tile-view.js';
import { patternFrom, tileOf } from '../tiles.js';
import { actionKey, choice, el } from './dom.js';
import { createMenu } from './menu.js';
import { createPanel } from './panel.js';

const SIDE = 34;             // какого размера стараемся показать тайл, CSS-пиксели
const GAP = 2;
const COLORS = { back: '#cfd3b4', check: '#bcc19c', chosen: '#f9ae4f', edge: '#29361f' };
const MENU = [['newMap', 'layerToTiles', 'layerToPixels'], ['newTileset', 'importTiles', 'renameTileset', 'deleteTileset'], ['checkTiles']];
const KEYS = ['addTile', 'copyTile', 'tileEarlier', 'tileLater', 'deleteTile'];

export function createTiles({ bus, session, actions, current }) {
  const sets = el('select', { 'aria-label': t('tiles.set'), onchange: () => { current().tiles.choose(Number(sets.value)); sets.blur(); } });
  const canvas = el('canvas.tile-sheet', { tabIndex: 0, role: 'img' }), scroll = el('div.tile-scroll', {}, canvas), number = el('output'), keys = KEYS.map((id) => actionKey(actions, id));
  const panel = createPanel(session, 'tiles', el('div.option', {}, sets, createMenu(actions, MENU, t('panels.tiles'))), scroll, el('div.panel-keys', {}, ...keys.map((made) => made.node), number));
  let layout = null;                                   // как разложены тайлы: { ids, columns, wide, high, scale }
  let from = null;                                     // откуда тянут рамку

  const kit = () => current()?.tiles;

  function arrange(set) {
    const long = Math.max(set.width, set.height), scale = long <= SIDE ? Math.max(1, Math.round(SIDE / long)) : SIDE / long;
    const wide = Math.round(set.width * scale) + GAP, high = Math.round(set.height * scale) + GAP;
    return { ids: set.tiles, scale, wide, high, columns: Math.max(1, Math.floor(scroll.clientWidth / wide)) };
  }

  function draw() {
    const project = current(), set = kit()?.set;
    if (!set || !scroll.clientWidth) return;           // панель свёрнута или спрятана: нарисуем, когда появится
    layout = arrange(set);
    const { columns, wide, high } = layout, rows = Math.ceil((set.tiles.length + 1) / columns), dpr = devicePixelRatio || 1, c = canvas.getContext('2d');
    Object.assign(canvas, { width: Math.round(columns * wide * dpr), height: Math.round(rows * high * dpr) });
    canvas.style.width = `${columns * wide}px`;
    canvas.style.height = `${rows * high}px`;
    c.scale(dpr, dpr);
    c.imageSmoothingEnabled = layout.scale < 1;
    const sheet = drawTiles(project, set), chosen = new Set(kit().pattern.flat().map(tileOf)), place = (index) => [(index % columns) * wide + GAP / 2, Math.floor(index / columns) * high + GAP / 2, wide - GAP, high - GAP];
    [0, ...set.tiles].forEach((id, index) => {
      const box = place(index), [x, y, w, h] = box;
      c.fillStyle = COLORS.back;
      c.fillRect(...box);
      c.fillStyle = COLORS.check;
      c.fillRect(x, y, w / 2, h / 2);
      c.fillRect(x + w / 2, y + h / 2, w / 2, h / 2);
      if (id) c.drawImage(sheet, 0, (index - 1) * set.height, set.width, set.height, ...box);
      else {                                           // пустая клетка: крестик
        c.strokeStyle = COLORS.edge;
        c.lineWidth = 2;
        c.beginPath();
        for (const [ax, bx] of [[0.3, 0.7], [0.7, 0.3]]) { c.moveTo(x + w * ax, y + h * 0.3); c.lineTo(x + w * bx, y + h * 0.7); }
        c.stroke();
      }
    });
    [0, ...set.tiles].forEach((id, index) => {
      if (!chosen.has(id)) return;
      const [x, y, w, h] = place(index);
      for (const [color, line] of [[COLORS.edge, 4], [COLORS.chosen, 2]]) {
        c.strokeStyle = color;
        c.lineWidth = line;
        c.strokeRect(x, y, w, h);
      }
    });
  }

  function update() {
    const set = kit()?.set, { tilesets = [] } = current()?.info ?? {};
    panel.node.hidden = !set;
    if (!set) return;
    sets.replaceChildren(...choice('', tilesets.map(({ id, name }) => [String(id), name]), String(set.id)).children);
    sets.value = set.id;                               // выбор при переносе пунктов теряется
    sets.disabled = !!kit().layer;                     // у карты набор один, свой
    const [[first]] = kit().pattern, several = kit().pattern.flat().length;
    number.textContent = several > 1 ? `${kit().pattern[0].length}×${kit().pattern.length}` : tileOf(first) ? t('tiles.number', { n: tileOf(first) }) : t('tiles.empty');
    canvas.setAttribute('aria-label', number.textContent);
    keys.forEach((made) => made.update());
    draw();
  }

  /** Место тайла под указателем в списке: 0 это пустая клетка. */
  const indexAt = (event) => {
    const box = canvas.getBoundingClientRect(), { columns, wide, high, ids } = layout, within = (n, max) => Math.max(0, Math.min(max, n));
    const column = within(Math.floor((event.clientX - box.left) / wide), columns - 1), row = within(Math.floor((event.clientY - box.top) / high), Math.floor(ids.length / columns));
    return row * columns + column;
  };
  /** Выбирает узор и берёт инструмент, которым его ставят. */
  const choose = (a, b) => {
    kit().pattern = patternFrom(layout.ids, layout.columns, a, b);
    if (kit().layer) session.set({ tool: 'tiles', ...(session.get('tileMode') === 'pick' ? { tileMode: 'brush' } : {}) });
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    from = indexAt(event);
    if (from > layout.ids.length) { from = null; return; }
    if (event.pointerType !== 'touch') canvas.setPointerCapture(event.pointerId);   // пальцем список прокручивают
    choose(from, from);
  });
  canvas.addEventListener('pointermove', (event) => { if (from !== null && event.pointerType !== 'touch') choose(from, indexAt(event)); });
  for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, () => { from = null; });
  canvas.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -layout.columns, ArrowDown: layout.columns }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const next = layout.ids.indexOf(tileOf(kit().pattern[0][0])) + 1 + step;
    if (next >= 0 && next <= layout.ids.length) choose(next, next);
  });

  new ResizeObserver(draw).observe(scroll);
  for (const event of ['project:opened', 'project:changed', 'project:cursor', 'tiles:changed']) bus.on(event, update);
  return panel;
}
