// Окна поверх редактора.
import { DEFAULT_ADDRESS } from '../cloud.js';
import { hasText, t } from '../i18n.js';
import { choice, el } from './dom.js';

const SIZES = [16, 32, 48, 64, 96, 128, 256], COLOR_MODES = ['rgba', 'indexed', 'grayscale'];
/** Узоры, которые знает ядро. */
export const DITHERS = ['none', 'bayer2', 'bayer4', 'bayer8', 'lines'];

/**
 * Показывает окно и ждёт ответа.
 * @param {string} title заголовок
 * @param {Node[]} fields содержимое
 * @param {string} ok надпись на главной кнопке
 * @returns {Promise<FormData | null>} заполненная форма; null, если окно закрыли
 */
export function ask(title, fields, ok) {
  const form = el('form', { method: 'dialog' }, el('h2', { textContent: title }), ...fields.filter(Boolean), el('div.dialog-keys', {},
    el('button.wide-key.quiet', { type: 'button', textContent: t('create.cancel'), onclick: () => dialog.close() }),
    el('button.wide-key', { type: 'submit', value: 'ok', textContent: ok })));
  const dialog = el('dialog.panel', { 'aria-label': title }, form);
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.onclose = () => {
      resolve(dialog.returnValue === 'ok' ? new FormData(form) : null);
      dialog.remove();
    };
  });
}

/** Поле с подписью. */
export const field = (label, input) => el('label.field', {}, el('span', { textContent: label }), input);

/** Список цветовых режимов. */
const modes = (value) => choice('mode', COLOR_MODES.map((mode) => [mode, t(`create.${mode}`)]), value);

/** Спрашивает, каким сделать новый рисунок. null, если передумали. */
export async function askNew() {
  const side = (name) => el('input', { name, type: 'number', min: 1, max: 1024, value: 64, required: true });
  const width = side('width'), height = side('height');
  const sizes = el('div.sizes', {}, ...SIZES.map((size) => el('button.wide-key.quiet', { type: 'button', textContent: size, onclick: () => { width.value = height.value = size; } })));
  const mode = modes('rgba');
  const form = await ask(t('create.title'), [
    field(t('create.name'), el('input', { name: 'name', value: t('app.untitled'), maxLength: 100, required: true })), sizes,
    el('div.pair', {}, field(t('create.width'), width), field(t('create.height'), height)), field(t('create.mode'), mode),
  ], t('create.ok'));
  return form && { name: form.get('name'), width: Number(form.get('width')), height: Number(form.get('height')), mode: form.get('mode') };
}

const size = (name, value) => el('input', { name, type: 'number', min: 1, max: 1024, value, required: true });

/** Спрашивает новый размер холста и к какому краю прижать картинку. Возвращает команду ядра или null. */
export async function askCanvasSize({ width, height }) {
  const spots = [0, 0.5, 1].flatMap((y) => [0, 0.5, 1].map((x) => el('input.anchor', { type: 'radio', name: 'anchor', value: `${x} ${y}`, checked: x === 0.5 && y === 0.5, 'aria-label': t('resize.anchor') })));
  const form = await ask(t('resize.canvas'), [
    el('div.pair', {}, field(t('create.width'), size('width', width)), field(t('create.height'), size('height', height))),
    el('div.field', {}, el('span', { textContent: t('resize.anchor') }), el('div.anchors', {}, ...spots)),
  ], t('resize.ok'));
  if (!form) return null;
  const [x, y] = form.get('anchor').split(' ').map(Number), next = { width: Number(form.get('width')), height: Number(form.get('height')) };
  return { type: 'resize_canvas', ...next, x: Math.floor((next.width - width) * x), y: Math.floor((next.height - height) * y) };
}

/** Спрашивает, до какого размера растянуть картинку. Возвращает команду ядра или null. */
export async function askSpriteSize({ width, height }) {
  const wide = size('width', width), high = size('height', height);
  const times = [0.5, 2, 3, 4].map((n) => el('button.wide-key.quiet', { type: 'button', textContent: `×${n}`, onclick: () => { wide.value = Math.max(1, Math.round(width * n)); high.value = Math.max(1, Math.round(height * n)); } }));
  const form = await ask(t('resize.sprite'), [el('div.sizes', {}, ...times), el('div.pair', {}, field(t('create.width'), wide), field(t('create.height'), high))], t('resize.ok'));
  return form && { type: 'scale_sprite', width: Number(form.get('width')), height: Number(form.get('height')) };
}

/** Имя слоя и образец ли это. Возвращает поля для set_layer или null. */
export async function askLayer({ name, kind }) {
  const reference = el('input', { type: 'checkbox', name: 'reference', checked: kind === 'reference' }), group = kind === 'group';
  const form = await ask(t(group ? 'layers.groupTitle' : 'layers.title'), [
    field(t('create.name'), el('input', { name: 'name', value: name, maxLength: 100, required: true })), group ? null : el('label.check', {}, reference, t('layers.reference')),
  ], t('resize.ok'));
  return form && { name: form.get('name'), ...(group ? {} : { reference: !!form.get('reference') }) };
}

/** Галочка с подписью. */
export const checkbox = (name, label, checked = false) => el('label.check', {}, el('input', { type: 'checkbox', name, checked }), label);

/** Как обвести. Возвращает поля для команды outline или null. */
export async function askOutline(selected) {
  const form = await ask(t('actions.outline'), [el('p.hint', { textContent: t('outline.hint') }), checkbox('inside', t('outline.inside')), checkbox('corners', t('outline.corners')),
    selected ? checkbox('selection', t('outline.selection')) : null], t('outline.ok'));
  return form && { inside: !!form.get('inside'), corners: !!form.get('corners'), selection: !!form.get('selection') };
}

/** Узор и его сила: ими смешивают цвета, которых нет в палитре. */
function ditherFields() {
  const strength = field(t('dither.strength'), el('input', { name: 'strength', type: 'range', min: 0, max: 100, value: 50 })), pattern = choice('dither', DITHERS.map((name) => [name, t(`dither.${name}`)]), 'none');
  pattern.onchange = () => { strength.hidden = pattern.value === 'none'; };
  pattern.onchange();
  return { nodes: [field(t('dither.title'), pattern), strength], read: (form) => ({ dither: form.get('dither'), strength: Number(form.get('strength')) }) };
}

/** Новый цветовой режим: { mode, dither, strength } или null. now: нынешний, как его пишет ядро. */
export async function askMode(now) {
  const mode = modes(now.indexed ? 'indexed' : now), { nodes, read } = ditherFields(), hint = el('p.hint'), more = el('div', {}, ...nodes);
  mode.onchange = () => { more.hidden = mode.value !== 'indexed'; hint.textContent = t(`modes.${mode.value}`); };
  mode.onchange();
  const form = await ask(t('actions.convertMode'), [field(t('create.mode'), mode), hint, more], t('resize.ok'));
  return form && { mode: form.get('mode'), ...read(form) };
}

/** Как перевести рисунок в цвета палитры: { dither, strength, only } или null. */
export async function askApply() {
  const { nodes, read } = ditherFields(), form = await ask(t('actions.paletteApply'), [...nodes, checkbox('only', t('export.only'))], t('resize.ok'));
  return form && { ...read(form), only: !!form.get('only') };
}

/** Сколько цветов собрать в палитру. null, если передумали. */
export async function askCollect() {
  const max = el('input', { name: 'max', type: 'number', min: 1, max: 256, value: 32, required: true });
  const counts = el('div.sizes', {}, ...[4, 8, 16, 32, 64, 256].map((n) => el('button.wide-key.quiet', { type: 'button', textContent: n, onclick: () => { max.value = n; } })));
  const form = await ask(t('actions.paletteCollect'), [field(t('palette.max'), max), counts], t('resize.ok'));
  return form && Number(form.get('max'));
}

/** Выбор готовой палитры: её имя или null. */
export async function askPreset(presets) {
  const rows = Object.entries(presets).map(([name, colors], index) => el('label.preset', {}, el('input', { type: 'radio', name: 'preset', value: name, checked: !index }), t(`palette.presets.${name}`),
    el('span.preset-colors', {}, ...colors.map((color) => el('i', { style: `background:${color}` })))));
  const form = await ask(t('actions.palettePreset'), rows, t('resize.ok'));
  return form && form.get('preset');
}

/** Длительность кадра в миллисекундах; кадры в секунду считаются рядом. null, если передумали. */
export async function askDuration(duration, count) {
  const ms = el('input', { name: 'ms', type: 'number', min: 1, max: 65535, value: duration, required: true });
  const rates = [6, 8, 12, 15, 24].map((rate) => el('button.wide-key.quiet', { type: 'button', textContent: t('timeline.rate', { rate }), onclick: () => { ms.value = Math.round(1000 / rate); } }));
  const form = await ask(t('timeline.durationTitle', { count }), [field(t('timeline.milliseconds'), ms), el('div.sizes', {}, ...rates)], t('resize.ok'));
  return form && Number(form.get('ms'));
}

/** Новый или готовый тег. Возвращает { name, direction, repeat, fit? } либо { remove: true }, либо null. */
export async function askTag(tag) {
  const exists = tag.id !== undefined;
  const direction = el('select', { name: 'direction' }, ...['forward', 'reverse', 'ping_pong'].map((value) => el('option', { value, textContent: t(`timeline.${value}`), selected: value === tag.direction })));
  const remove = el('input', { type: 'checkbox', name: 'remove' }), fit = el('input', { type: 'checkbox', name: 'fit' });
  const form = await ask(t(exists ? 'timeline.tagEdit' : 'actions.newTag'), [
    field(t('create.name'), el('input', { name: 'name', value: tag.name, maxLength: 100, required: true })), field(t('timeline.direction'), direction),
    field(t('timeline.repeat'), el('input', { name: 'repeat', type: 'number', min: 0, max: 65535, value: tag.repeat, required: true })),
    ...(exists ? [el('label.check', {}, fit, t('timeline.tagFit')), el('label.check', {}, remove, t('timeline.tagRemove'))] : []),
  ], t('resize.ok'));
  if (!form) return null;
  if (form.get('remove')) return { remove: true };
  return { name: form.get('name'), direction: form.get('direction'), repeat: Number(form.get('repeat')), ...(form.get('fit') ? { fit: true } : {}) };
}

/** Новое имя: рисунка или того, что названо в title. null, если передумали. */
export async function askName(name, title = t('actions.rename')) {
  const form = await ask(title, [field(t('create.name'), el('input', { name: 'name', value: name, maxLength: 100, required: true }))], t('resize.ok'));
  return form && form.get('name');
}

/** Подключение к серверу. Окно закрывается, только когда сервер ответил. */
export function askServer(cloud) {
  const address = el('input', { type: 'url', value: cloud.settings?.address ?? DEFAULT_ADDRESS, required: true }), token = el('input', { type: 'password', value: cloud.settings?.token ?? '', required: true, autocomplete: 'off' });
  const note = el('p.hint', { role: 'status', textContent: t('server.hint') }), ok = el('button.wide-key', { type: 'submit', textContent: t('server.connect') });
  const form = el('form', {}, el('h2', { textContent: t('actions.server') }), field(t('server.address'), address), field(t('server.token'), token), note, el('div.dialog-keys', {},
    cloud.ready ? el('button.wide-key.quiet', { type: 'button', textContent: t('server.disconnect'), onclick: () => { cloud.disconnect(); dialog.close(); } }) : null,
    el('button.wide-key.quiet', { type: 'button', textContent: t('create.cancel'), onclick: () => dialog.close() }), ok));
  const dialog = el('dialog.panel', { 'aria-label': t('actions.server'), onclose: () => dialog.remove() }, form);
  form.onsubmit = async (event) => {
    event.preventDefault();
    ok.disabled = true;
    note.classList.remove('bad');
    note.textContent = t('server.connecting');
    try {
      await cloud.connect(address.value, token.value.trim());
      dialog.close();
    } catch (error) {
      if (error.name !== 'ServerError') console.error(error);
      note.classList.add('bad');
      note.textContent = hasText(`errors.${error.code}`) ? t(`errors.${error.code}`) : error.message;
    }
    ok.disabled = false;
  };
  document.body.append(dialog);
  dialog.showModal();
}

/** Числовое поле с подписью. */
export const number = (label, name, value, min, max) => field(label, el('input', { name, type: 'number', min, max, value, required: true }));

/** Как разрезать картинку на кадры. */
export async function askCut() {
  const form = await ask(t('actions.openSheet'), [
    el('div.pair', {}, number(t('cut.width'), 'width', 32, 1, 1024), number(t('cut.height'), 'height', 32, 1, 1024)),
    el('div.pair', {}, number(t('sheet.padding'), 'padding', 0, 0, 1024), number(t('sheet.spacing'), 'spacing', 0, 0, 1024)),
  ], t('cut.ok'));
  return form && Object.fromEntries(['width', 'height', 'padding', 'spacing'].map((name) => [name, Number(form.get(name))]));
}

/** Что и как экспортировать. Возвращает аргумент для project.export или null. */
export async function askExport({ info, layer, frame }) {
  const format = choice('format', ['png', 'gif', 'sequence', 'sheet', 'aseprite', ...(info.tilesets.length ? ['tileset'] : []), ...(info.layers.some((one) => one.kind === 'tilemap') ? ['tilemap'] : [])].map((id) => [id, t(`export.${id}`)]), info.frames.length > 1 ? 'gif' : 'png');
  const range = field(t('export.range'), choice('tag', [['', t('export.all')], ...info.tags.map((tag) => [String(tag.id), tag.name])], ''));
  const scale = el('input', { name: 'scale', type: 'number', min: 1, max: 32, value: 1, required: true });
  const scales = el('div.sizes', {}, ...[1, 2, 4, 8, 10].map((n) => el('button.wide-key.quiet', { type: 'button', textContent: `×${n}`, onclick: () => { scale.value = n; show(); } })));
  const result = el('p.hint'), check = (name) => el('label.check', {}, el('input', { type: 'checkbox', name }), t(`export.${name}`));
  const scaling = [field(t('export.scale'), scale), scales];
  const only = check('only'), gif = el('p.hint', { textContent: t('export.gifNote') });
  const list = (name, options) => choice(name, options, ''), columns = number(t('sheet.columns'), 'columns', 0, 0, 256), padding = number(t('sheet.padding'), 'padding', 0, 0, 256), trim = check('trim');
  const packing = field(t('sheet.layout'), choice('layout', ['grid', 'packed'].map((id) => [id, t(`sheet.${id}`)]), 'grid')), layout = packing.querySelector('select');
  const pivots = info.slices.filter((slice) => slice.pivot), pivot = pivots.length ? field(t('sheet.pivot'), list('pivot', [['', t('slices.none')], ...pivots.map(({ id, name }) => [String(id), name])])) : null;
  const set = field(t('tiles.set'), list('tileset', info.tilesets.map(({ id, name }) => [String(id), name])));
  const sheet = el('div', {}, packing, el('div.pair', {}, columns, padding), el('div.pair', {}, number(t('sheet.spacing'), 'spacing', 0, 0, 256), number(t('sheet.extrude'), 'extrude', 0, 0, 16)), trim, ...(pivot ? [pivot] : []));
  const show = () => {
    const chosen = format.value, whole = chosen === 'aseprite', tiled = chosen === 'tileset' || chosen === 'tilemap', times = scale.valueAsNumber || 1;
    only.hidden = chosen !== 'png' || layer === null;
    range.hidden = chosen === 'png' || tiled || whole || !info.tags.length;
    sheet.hidden = chosen !== 'sheet' && !tiled;
    packing.hidden = padding.hidden = trim.hidden = tiled;
    if (pivot) pivot.hidden = tiled;
    columns.hidden = !tiled && layout.value === 'packed';
    set.hidden = chosen !== 'tileset';
    for (const node of scaling) node.hidden = whole;
    result.hidden = tiled || whole;
    gif.hidden = chosen !== 'gif';
    result.textContent = t('export.size', { width: info.width * times, height: info.height * times });
  };
  format.onchange = layout.onchange = scale.oninput = show;
  show();
  const form = await ask(t('export.title'), [field(t('export.format'), format), set, range, ...scaling, only, sheet, result, gif], t('export.ok'));
  if (!form) return null;
  const chosen = form.get('format'), times = Number(form.get('scale')), tag = form.get('tag') ? Number(form.get('tag')) : null;
  if (chosen === 'aseprite') return { format: chosen };
  if (chosen === 'png') return { format: chosen, scale: times, frame, layer: form.get('only') ? layer : null };
  const numbers = (...names) => Object.fromEntries(names.map((name) => [name, Number(form.get(name))]));
  if (chosen === 'tileset') return { format: chosen, scale: times, tileset: Number(form.get('tileset')), ...numbers('columns', 'spacing', 'extrude') };
  if (chosen === 'tilemap') return { format: chosen, scale: times, frame, ...numbers('columns', 'spacing', 'extrude') };
  if (chosen !== 'sheet') return { format: chosen, scale: times, tag };
  return { format: chosen, scale: times, tag, trim: !!form.get('trim'), layout: form.get('layout'), pivot: Number(form.get('pivot')) || null, ...numbers('columns', 'padding', 'spacing', 'extrude') };
}
