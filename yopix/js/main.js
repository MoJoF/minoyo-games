// Запуск редактора: собирает части вместе.
import { Actions, comboOf } from './actions.js';
import { Autosave } from './autosave.js';
import { EventBus } from './bus.js';
import { Cloud } from './cloud.js';
import { loadCore } from './core.js';
import { Drafts } from './drafts.js';
import { fileActions } from './file-actions.js';
import { acceptDrops } from './files.js';
import { currentLanguage, hasText, setLanguage, startLanguage, t } from './i18n.js';
import { FramePictures } from './frame-pictures.js';
import { installIcons } from './icons.js';
import { layerActions } from './layer-actions.js';
import { createHandles } from './handles.js';
import { createOnion } from './onion.js';
import { paletteActions } from './palette-actions.js';
import { Player } from './player.js';
import { Clipboard } from './clipboard.js';
import { editActions } from './edit-actions.js';
import { connectPointer } from './pointer.js';
import { Renderer } from './renderer.js';
import { Session } from './session.js';
import { createSliceView } from './slices.js';
import { stampSize } from './stamps.js';
import { tileActions } from './tile-actions.js';
import { createTileGrid } from './tile-view.js';
import { cellUnder, placeOf } from './tiles.js';
import { TOOL_ORDER, TOOLS } from './tools.js';
import { ask } from './ui/dialogs.js';
import { actionKey, el, icon, key, showKey } from './ui/dom.js';
import { createLayers } from './ui/layers.js';
import { createMenu } from './ui/menu.js';
import { createOptions } from './ui/options.js';
import { createPalette } from './ui/palette.js';
import { createDock } from './ui/panel.js';
import { createTabs } from './ui/tabs.js';
import { createTiles } from './ui/tiles.js';
import { createTimeline } from './ui/timeline.js';
import { fitView, keepVisible, nextZoom, zoomAt } from './view.js';
import { Workspace } from './workspace.js';

/** Меню: группы действий. */
const MENU = [
  ['new', 'open', 'library', 'save', 'export', 'openSheet', 'placePicture', 'rename', 'closeTab'],
  ['server', 'toServer'],
  ['cut', 'copy', 'paste', 'erase', 'outline', 'makeStamp'],
  ['selectAll', 'deselect', 'invert', 'selectCel', 'grow', 'shrink'],
  ['flipX', 'flipY', 'turnLeft', 'turnRight'],
  ['canvasSize', 'spriteSize', 'crop', 'convertMode'],
  ['newGroup', 'ungroup', 'flatten', 'layerVisible', 'layerLocked', 'layerReference'],
  ['newTileset', 'importTiles', 'newMap', 'layerToTiles', 'layerToPixels'],
  ['tileX', 'tileY'],
  ['layoutAll', 'layoutDraw', 'layoutAnimate', 'focus', 'sideLeft'],
  ['language'],
];

const $ = (id) => document.getElementById(id);
// Внутри консоли на главной слева вверху лежит её кнопка «извлечь»: стили оставляют ей место.
if (window.self !== window.top) document.documentElement.classList.add('in-console');

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;   // хранилище запрещено настройками браузера: редактор работает, но настройки не помнит
  }
}

/** Переключатели вида: повтор холста и раскладка панелей. */
function switches(session, renderer) {
  const toggle = (name) => ({ run: () => { session.set({ [name]: !session.get(name) }); renderer.request(); }, on: () => session.get(name) });
  const layout = (name) => ({ run: () => session.set({ layout: name }), on: () => session.get('layout') === name });
  return {
    tileX: toggle('tileX'), tileY: toggle('tileY'), sideLeft: toggle('sideLeft'),
    layoutAll: layout('all'), layoutDraw: layout('draw'), layoutAnimate: layout('animate'),
    focus: { key: 'Backquote', run: () => session.set({ layout: session.get('layout') === 'focus' ? 'all' : 'focus' }), on: () => session.get('layout') === 'focus' },
  };
}

async function start() {
  startLanguage();
  document.title = t('app.name');
  $('loading').textContent = t('app.loading');
  installIcons();
  const bus = new EventBus(), session = new Session(bus, storage());
  const [core, drafts] = await Promise.all([loadCore(fetch(new URL('../core.wasm', import.meta.url))), Drafts.open().catch((error) => {
    console.error('Браузер не дал места для рисунков', error);   // частное окно или запрет в настройках: рисовать можно, сохранять в файл тоже
    return null;
  })]);
  const cloud = new Cloud({
    bus, storage: storage(), reopen: (bytes) => workspace.reopen(bytes),
    keep: (project, bytes) => {
      workspace.addCopy(bytes, t('sync.copy', { name: project.info.name }).slice(0, 100));
      bus.emit('toast:show', { key: 'keptCopy', bad: true });
    },
  });
  const autosave = new Autosave(drafts, bus), workspace = new Workspace({ core, bus, drafts, autosave, cloud, mayLose: async () => !!await ask(t('saved.closeTitle'), [el('p', { textContent: t('saved.closeText') })], t('saved.closeOk')) });
  const canvas = $('canvas'), renderer = new Renderer(canvas, session), current = () => workspace.current;

  const pictures = new FramePictures(bus, current), player = new Player({ bus, session, renderer, pictures, current });
  renderer.underlays.push(createOnion(session, pictures));
  renderer.overlays.push(createTileGrid(session), createSliceView(session), createHandles(session));

  const blank = () => workspace.create({ name: t('app.untitled'), width: 64, height: 64, mode: 'rgba', layerName: t('app.layer', { n: 1 }) });

  // ---------- вид ----------
  const setView = (view) => {
    const project = current(), dpr = devicePixelRatio || 1;
    project.view = keepVisible(view, renderer.size, project.canvas, 40 * dpr);
    renderer.request();
    bus.emit('view:changed');
  };
  const fit = () => setView(fitView(renderer.size, current().canvas, 16 * (devicePixelRatio || 1)));
  const zoomBy = (step) => {
    const { width, height } = renderer.size, { view } = current();
    setView(zoomAt(view, nextZoom(view.zoom, step), width / 2, height / 2));
  };
  const measure = () => {
    const box = canvas.parentElement.getBoundingClientRect(), dpr = devicePixelRatio || 1, before = renderer.size;
    renderer.resize(Math.round(box.width * dpr), Math.round(box.height * dpr));
    const project = current(), after = renderer.size;
    if (project?.view) setView({ ...project.view, x: project.view.x + Math.round((after.width - before.width) / 2), y: project.view.y + Math.round((after.height - before.height) / 2) });
  };
  new ResizeObserver(measure).observe(canvas.parentElement);

  /** Рамка вокруг пикселя под курсором: кисть, а у тайлов клетки, которые займёт узор. */
  renderer.cursorBox = ([x, y]) => {
    const { options = [], map } = TOOLS[session.get('tool')], tiles = current()?.tiles, size = options.includes('size') ? session.get('size') : 1;
    if (map && tiles?.grid) {
      const mode = session.get('tileMode'), [wide, high] = mode === 'brush' ? [tiles.pattern[0].length, tiles.pattern.length] : [1, 1];
      return placeOf(tiles.grid, cellUnder(tiles.grid, [x, y]), wide, high);
    }
    const [width, height] = options.includes('spacing') ? stampSize(session.get('stamp')) : [size, size];
    return { x: x - Math.floor(width / 2), y: y - Math.floor(height / 2), width, height };
  };

  // ---------- действия ----------
  const actions = new Actions(), hasProject = () => !!current(), clipboard = new Clipboard();
  const files = fileActions({ bus, session, workspace, clipboard, drafts, cloud });
  actions.add({
    ...files.actions,
    undo: { icon: 'undo', key: 'Ctrl+Z', run: () => current().undo(), ready: () => !!current()?.can.undo },
    redo: { icon: 'redo', key: 'Ctrl+Shift+Z Ctrl+Y', run: () => current().redo(), ready: () => !!current()?.can.redo },
    zoomIn: { icon: 'plus', key: 'Equal Ctrl+Equal NumpadAdd', run: () => zoomBy(1), ready: hasProject },
    zoomOut: { icon: 'minus', key: 'Minus Ctrl+Minus NumpadSubtract', run: () => zoomBy(-1), ready: hasProject },
    fit: { icon: 'fit', key: '0 Ctrl+0', run: fit, ready: hasProject },
    grid: { icon: 'grid', key: 'Shift+G', run: () => { session.set({ grid: !session.get('grid') }); renderer.request(); }, on: () => session.get('grid') },
    swap: { icon: 'swap', key: 'X', run: () => session.set({ front: session.get('back'), back: session.get('front') }) },
    language: { icon: 'toad', run: () => setLanguage(currentLanguage() === 'ru' ? 'en' : 'ru') },
    ...switches(session, renderer),
    ...editActions({ bus, session, current, clipboard }),
    ...paletteActions({ bus, session, current }),
    ...tileActions({ bus, session, workspace, failed: files.failed }),
    ...layerActions({ session, current, player, renderer }),
  });

  // ---------- части интерфейса ----------
  const live = [];                                            // кнопки, которые гаснут и загораются сами
  const button = (id) => { const made = actionKey(actions, id); live.push(made.update); return made.node; };
  $('top').append(createMenu(actions, MENU), button('undo'), button('redo'), createTabs({ bus, actions, workspace }), button('save'), button('export'), button('grid'), button('fit'));
  $('options').append(createOptions({ bus, session, actions, current }));

  const tools = TOOL_ORDER.map((id) => {
    const node = key(id, t(`tools.${id}`), () => session.set({ tool: id }), showKey(TOOLS[id].key));
    const update = () => node.setAttribute('aria-pressed', String(session.get('tool') === id));
    update();
    live.push(update);
    return node;
  });
  $('tools').append(...tools);
  const parts = { bus, session, actions, current, renderer, player };
  const panels = { tiles: createTiles(parts).node, palette: createPalette(parts).node, layers: createLayers(parts).node, timeline: createTimeline(parts).node };
  $('side').append(panels.tiles, panels.palette, panels.layers);
  $('timeline').append(panels.timeline);
  $('dock').append(...createDock(bus, session, panels, { tiles: 'tiles', palette: 'palette', layers: 'layers', timeline: 'timeline' }));

  const zoom = el('output'), cell = el('output'), size = el('output'), kept = el('output.kept');
  $('status').append(size, kept, cell, button('zoomOut'), zoom, button('zoomIn'));

  const refresh = () => {
    live.forEach((update) => update());
    const project = current();
    document.title = project ? `${project.info.name} — ${t('app.name')}` : t('app.name');
    const lost = project?.saved === 'failed', sync = project?.sync?.state;
    kept.textContent = sync && !lost ? t(`sync.${sync}`) : project?.saved ? t(`saved.${project.saved}`) : '';
    kept.classList.toggle('bad', lost || sync === 'denied');
    size.textContent = project ? t('status.size', project.info) : '';
    zoom.textContent = project?.view ? `${Math.round((project.view.zoom / (devicePixelRatio || 1)) * 100)}%` : '';
  };
  bus.on('project:opened', ({ project }) => {
    renderer.show(project);
    if (!project.view) fit();
    refresh();
  });
  bus.on('project:saved', refresh);
  bus.on('sync:changed', refresh);
  bus.on('project:empty', () => blank());
  bus.on('project:changed', ({ project, outcome }) => {
    if (project === current()) { if (outcome.structure) renderer.show(project); else renderer.update(outcome.areas); }
    refresh();
  });
  bus.on('project:cursor', ({ project }) => { renderer.show(project); refresh(); });
  bus.on('player:changed', refresh);
  bus.on('session:changed', () => {
    const { does } = TOOLS[session.get('tool')];
    renderer.request();
    canvas.dataset.does = does;
    Object.assign(document.body.dataset, { layout: session.get('layout'), side: session.get('sideLeft') ? 'left' : 'right' });
    refresh();
  });
  bus.on('selection:changed', () => { renderer.preview(current()?.selection.preview() ?? null); refresh(); });
  bus.on('view:changed', refresh);
  for (const event of ['tiles:changed', 'slice:chosen']) bus.on(event, () => { renderer.request(); refresh(); });
  bus.on('pointer:cell', (event) => { cell.textContent = event.cell ? t('status.cell', { x: event.cell[0], y: event.cell[1] }) : ''; });

  let hush = 0;
  bus.on('toast:show', ({ key: name, code, text, bad = false }) => {
    const known = name ? `toast.${name}` : `errors.${code}`;
    $('toast').replaceChildren(icon('toad'), hasText(known) ? t(known) : text);
    $('toast').classList.toggle('bad', bad);
    $('toast').hidden = false;
    clearTimeout(hush);
    hush = setTimeout(() => { $('toast').hidden = true; }, 3500 + Math.max(0, $('toast').textContent.length - 60) * 60);   // длинное дольше читать
  });

  // ---------- клавиатура ----------
  const pointer = connectPointer({ canvas, bus, session, renderer, current, setView });
  const typing = (target) => target.closest?.('input, select, textarea, dialog');
  // Кнопка, нажатая мышью или пальцем, фокус не держит: Enter и пробел остаются за холстом. С клавиатуры всё как обычно.
  addEventListener('click', (event) => { if (event.detail) event.target.closest?.('button')?.blur(); }, true);
  addEventListener('keydown', (event) => {
    if (typing(event.target)) return;
    if (event.target.closest?.('button') && ['Enter', 'Space'].includes(event.code)) return;   // с клавиатуры нажимают кнопку, на которой стоят
    if (event.code === 'Space') { pointer.space = true; event.preventDefault(); return; }
    if (event.code === 'Escape' && (pointer.cancel() || current()?.selection.cancel())) return;
    if (event.code === 'Enter') {
      if (pointer.confirm()) { event.preventDefault(); return; }
      if (current()?.selection.floating) { current().selection.commit(); event.preventDefault(); return; }
    }
    // Своего в буфере нет: пусть браузер пришлёт событие paste с картинкой из другой программы.
    if (comboOf(event) === 'Ctrl+V' && clipboard.empty) return;
    const combo = comboOf(event), tool = TOOL_ORDER.find((id) => TOOLS[id].key === combo), action = actions.find(combo);
    if (tool) session.set({ tool }); else if (action) actions.run(action); else return;
    event.preventDefault();
  });
  addEventListener('keyup', (event) => { if (event.code === 'Space') pointer.space = false; });
  addEventListener('blur', () => { pointer.space = false; });

  acceptDrops(window, files.open);
  // Картинка из другой программы. Своя копия хранится отдельно и помнит место, поэтому Ctrl+V для неё это обычное действие.
  addEventListener('paste', (event) => {
    const picture = [...(event.clipboardData?.files ?? [])].find((file) => /^image\/(png|gif)$/.test(file.type));
    if (picture && !typing(event.target)) files.place(picture);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) autosave.flush(); });
  // Дискету вынимают из консоли на главной: страницу уберут, когда рисунки запишутся.
  addEventListener('minoyo:eject', (event) => event.detail.wait(autosave.flush()));
  addEventListener('online', () => cloud.hurry());
  addEventListener('beforeunload', (event) => { if (workspace.projects.some((project) => project.saved === 'waiting' || project.saved === 'failed')) event.preventDefault(); });

  bus.emit('session:changed', { keys: [] });   // курсор и подсветка по сохранённым настройкам
  measure();
  await workspace.restore();
  if (!workspace.projects.length) blank();
  $('loading').remove();
  document.body.classList.add('ready');
  window.yopix = { workspace, session, actions, renderer, cloud };   // для проверок в браузере и для любопытных
}

start().catch((error) => {
  console.error(error);
  $('loading').textContent = t('app.failed');
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => console.warn('Без интернета редактор не откроется', error)));
}
