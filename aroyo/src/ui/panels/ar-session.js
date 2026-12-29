// AR на весь экран: связывает камеру, раскладку, рисование и кнопки. Загружается только при входе в AR.

import { h, refill, segmented } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { startCamera } from '../../adapters/ar/camera.js';
import { startWebXR } from '../../adapters/ar/webxr.js';
import { Arrangement, CARD } from '../../features/ar/arrangement.js';
import { drawFace } from '../../features/ar/card-face.js';
import { selectNotes } from '../../features/notes/query.js';
import { watchGestures } from '../../spatial/gestures.js';
import { column, length, matrix, multiply, screenRay, sub, turn, UP, vec } from '../../spatial/math.js';
import { lineMatrix, Renderer } from '../../spatial/renderer.js';
import { hideToast, openDialog, toast } from '../components/dialogs.js';

const T = TEXTS.ar, ACCENT = '#ff7a45', STEP = 1.15, QUARTER = Math.PI / 12, RING = 0.035, DOT = 0.012;
const scaled = (m, size) => multiply(m, matrix({ position: vec(0, 0.002, 0), rotation: turn(UP, 0) }, size));   // чуть выше поверхности, чтобы не мерцало

/** Выбор заметки. @returns {Promise<string|null>} идентификатор или 'new' */
function pickNote(library) {
  return openDialog((close) => {
    const list = h('ul', { class: 'pick-list' });
    const show = (text = '') => {
      const notes = selectNotes(library.notes.values(), { text }, library).slice(0, 60);
      refill(list, notes.length ? notes.map((note) => h('li', {}, h('button', { type: 'button', onclick: () => close(note.id) }, h('span', { class: 'dot', vars: { '--c': note.color } }), h('span', { class: 'grow' }, note.title || note.content.trim().split('\n')[0] || note.url || TEXTS.card.untitled)))) : h('li', { class: 'muted' }, T.pickEmpty));
    };
    const search = h('input', { type: 'search', placeholder: TEXTS.notes.search, 'aria-label': TEXTS.notes.search, oninput: () => show(search.value) });
    show();
    return [h('h2', { id: 'dialog-title' }, T.pick), h('button', { type: 'button', class: 'button', autofocus: true, onclick: () => close('new') }, icon('plus'), T.pickNew), search, list,
      h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'button', onclick: () => close(null) }, TEXTS.common.cancel))];
  }, { 'aria-labelledby': 'dialog-title' });
}

/** Картинки заметок для карточек: читаются по одному разу. */
class Pictures {
  #library; #bitmaps = new Map();
  constructor(library) { this.#library = library; }
  get(id) {
    if (id && !this.#bitmaps.has(id)) {
      this.#bitmaps.set(id, null);
      this.#library.attachment(id).then((file) => file && createImageBitmap(file.thumb)).then((bitmap) => this.#bitmaps.set(id, bitmap ?? null)).catch((error) => console.error('Картинка для AR не прочиталась', error));
    }
    return this.#bitmaps.get(id) ?? null;
  }
  dispose() { for (const bitmap of this.#bitmaps.values()) bitmap?.close(); this.#bitmaps.clear(); }
}

/**
 * Открывает раскладку в AR. Вызывать из обработчика нажатия.
 * @param {object} ctx
 * @param {object} layout
 * @param {{mode: 'yes'|'camera', motion?: Promise<string>}} options mode из arSupport, motion из askMotion
 */
export async function openArSession(ctx, layout, { mode, motion }) {
  const start = mode === 'camera' ? startCamera : startWebXR, hints = mode === 'camera' ? { ...T.hints, ...T.cameraHints } : T.hints;
  const { library } = ctx, pictures = new Pictures(library), rowsByCard = new Map();
  const arrangement = new Arrangement(() => [...library.placements.values()].filter((row) => row.layoutId === layout.id && library.notes.has(row.noteId)));
  let frame = null, renderer = null, device = null, shown = null, noteToPlace = false;

  // ---------- кнопки и подсказки ----------

  const status = h('p', { class: 'ar-status', role: 'status' }), touch = h('div', { class: 'ar-touch' }), bar = h('footer', { class: 'ar-bar' });
  const el = h('div', { class: 'ar' }, touch, h('header', { class: 'ar-head' }, status, h('button', { type: 'button', class: 'button', onclick: exit }, T.exit)), bar);
  const tool = (name, label, onclick, text = null) => h('button', { type: 'button', class: text ? 'button' : 'icon-button', 'aria-label': text ? null : label, title: label, dataset: { key: name + label }, onclick }, icon(name), text);
  const edit = (change) => () => { change(); save(); };

  function hint() {
    if (!frame) return hints.starting;
    if (!frame.camera) return hints.lost;
    if (arrangement.step !== 'ready') {
      const text = frame.hit ? hints[arrangement.step] : hints.search;
      return layout.description ? `${text} ${hints.where(layout.description)}` : text;
    }
    if (frame.limited) return hints.limited;
    return arrangement.selected ? hints.selected : arrangement.objects().length ? hints.ready : hints.empty;
  }

  /** Обновляет кнопки, только когда что-то поменялось: кадров 30–60 в секунду. */
  function refresh() {
    const { selected, step } = arrangement, text = hint(), key = [text, step, Boolean(frame?.hit), selected?.id, selected?.size].join('|');
    if (key === shown) return; shown = key;
    if (status.textContent !== text) status.textContent = text;
    if (step !== 'ready') {
      const mark = h('button', { type: 'button', class: 'button primary', dataset: { key: 'mark' }, onclick: markPoint }, T.mark); mark.disabled = !frame?.hit;
      refill(bar, h('div', { class: 'ar-row' }, step === 'second' && h('button', { type: 'button', class: 'button', onclick: () => { arrangement.first = null; } }, T.undo), mark));
    } else if (selected) {
      refill(bar, h('div', { class: 'ar-row' }, tool('minus', T.smaller, edit(() => arrangement.scaleBy(1 / STEP))), tool('plus', T.bigger, edit(() => arrangement.scaleBy(STEP))), tool('left', T.left, edit(() => arrangement.turnBy(-QUARTER))), tool('right', T.right, edit(() => arrangement.turnBy(QUARTER))),
        h('button', { type: 'button', class: 'button primary', dataset: { key: 'done' }, onclick: () => { arrangement.selectedId = null; } }, TEXTS.editor.done)),
      h('div', { class: 'ar-row' }, segmented(T.size, Object.entries(T.sizes), selected.size, (size) => { arrangement.setSize(size); save(); })),
      h('div', { class: 'ar-row' }, tool('edit', T.openNote, () => ctx.openNote(selected.noteId), T.openNote), tool('target', T.hereHint, () => { if (frame?.camera) { arrangement.moveTo(frame); save(); } else toast(T.noPlace); }, T.here), tool('trash', T.removeHint, () => ctx.attempt(() => library.removePlacement(selected.id)), T.remove)));
    } else {
      refill(bar, h('div', { class: 'ar-row' }, tool('target', T.again, () => { device.letGo(); arrangement.forget(); }), h('button', { type: 'button', class: 'button primary', dataset: { key: 'add' }, onclick: add }, icon('plus'), T.add)));
    }
  }

  // ---------- действия ----------

  async function exit() { if (await ctx.closeEditor()) await device?.end(); }

  async function save() {
    const { draft } = arrangement; if (!draft) return;
    if (await ctx.attempt(() => library.savePlacement(draft))) arrangement.settle(draft);
  }

  async function markPoint() {
    if (!frame?.hit) return;
    if (!arrangement.first) device.letGo();   // человек отмечает сам — сохранённый якорь больше не нужен
    if (!arrangement.mark(column(frame.hit, 3))) { toast(T.tooClose); return; }
    hideToast();
    if (arrangement.step !== 'ready') return;
    const platformAnchor = await device.hold(arrangement.origin);
    if (platformAnchor && library.layouts.has(layout.id)) await ctx.attempt(() => library.saveLayout({ id: layout.id, platformAnchor }));
  }

  async function place(noteId) {
    if (!frame?.camera || arrangement.step !== 'ready') { toast(T.noPlace); return; }
    const spot = arrangement.spot(frame, 'standard');
    await ctx.attempt(async () => { arrangement.selectedId = (await library.savePlacement({ noteId, layoutId: layout.id, size: 'standard', scale: 1, ...spot })).id; });
  }

  async function add() {
    const choice = await pickNote(library); if (!choice) return;
    if (choice !== 'new') { await place(choice); return; }
    noteToPlace = true; await ctx.createNote('text');
  }

  const rayAt = ({ x, y }) => (frame?.camera ? screenRay(frame.views[0].projection, frame.camera, x, y) : null);
  const pick = (point) => { const ray = rayAt(point); return ray && arrangement.pick(ray); };

  function tap(point) {
    const found = pick(point), again = found && found.object.id === arrangement.selectedId;
    arrangement.selectedId = found?.object.id ?? null;
    const row = again && rowsByCard.get(found.object.id)?.find(({ top, bottom }) => found.v >= top && found.v < bottom);
    if (!row) return;
    const note = library.notes.get(found.object.noteId);
    ctx.attempt(() => library.saveNote({ ...note, items: note.items.map((item) => (item.id === row.id ? { ...item, done: !item.done } : item)), updatedAt: Date.now() }));
  }

  // ---------- кадр ----------

  function draw() {
    const eye = column(frame.camera, 3);
    const cards = arrangement.objects().map((object) => {
      const note = library.notes.get(object.noteId), image = pictures.get(note.attachmentId), base = CARD[object.size];
      const paint = () => { const face = drawFace(note, object.size, { image }); rowsByCard.set(object.id, object.size === 'expanded' ? face.rows : []); return face.canvas; };
      return { pose: object.pose, base, scale: object.scale, color: note.color, selected: object.selected, standing: object.standing, distance: length(sub(object.pose.position, eye)), face: { id: object.id, version: `${note.updatedAt}|${note.color}|${object.size}|${Boolean(image)}`, paint } };
    });
    const marks = [], point = frame.hit && column(frame.hit, 3);
    if (point && !arrangement.selected) marks.push({ kind: 'ring', matrix: scaled(frame.hit, RING) });
    if (arrangement.step === 'second') {
      marks.push({ kind: 'dot', matrix: matrix({ position: arrangement.first, rotation: turn(UP, 0) }, DOT) });
      if (point) marks.push({ kind: 'line', matrix: lineMatrix(arrangement.first, point) });
    }
    renderer.draw(frame, cards, marks);
  }

  function onFrame(next) {
    if (!renderer) return;
    frame = next;
    if (frame.anchor && (arrangement.origin || !arrangement.first)) {
      if (!arrangement.origin) toast(T.restored);
      arrangement.origin = frame.anchor;
    }
    if (frame.camera) draw();
    refresh();
  }

  // ---------- начало и конец ----------

  let unwatch = () => {};
  const offLibrary = library.subscribe(() => { shown = null; });
  function close() {
    unwatch(); offLibrary(); renderer?.dispose(); pictures.dispose(); el.remove(); document.documentElement.classList.remove('in-ar'); ctx.ar = null;
  }

  document.documentElement.classList.add('in-ar'); document.body.append(el);
  ctx.ar = { editorClosed: (noteId) => { if (noteToPlace && library.notes.has(noteId)) place(noteId); noteToPlace = false; } };
  refresh();
  try {
    // Поверх камеры виден только один элемент страницы. Это body: в нём и панель, и редактор, и окна
    device = await start({ motion, overlay: document.body, onFrame, onReset: () => { if (arrangement.origin) toast(T.reset); arrangement.forget(); }, onEnd: close });
    renderer = new Renderer(device.gl, ACCENT);
  } catch (error) {
    if (device) await device.end(); else close();
    throw error;
  }
  unwatch = watchGestures(touch, {
    tap, end: () => { arrangement.release(); save(); },
    doubleTap: (point) => { const found = pick(point); if (found) { arrangement.selectedId = found.object.id; ctx.openNote(found.object.noteId); } },
    hold: (point) => { const found = pick(point); if (found) { arrangement.selectedId = found.object.id; navigator.vibrate?.(15); } },
    dragStart: (point) => { const found = pick(point); if (!found) return; arrangement.selectedId = found.object.id; arrangement.grab(rayAt(point), frame.camera); },
    drag: (point) => { const ray = rayAt(point); if (ray) arrangement.drag(ray); },
    pinch: (scale, angle) => { arrangement.scaleBy(scale); arrangement.turnBy(angle); },
  });
  if (layout.platformAnchor) await device.restore(layout.platformAnchor);
}
