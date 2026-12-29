// Окна для тайлов и именованных областей.
import { t } from '../i18n.js';
import { centerFrom, marginsFrom } from '../slices.js';
import { drawTiles } from '../tile-view.js';
import { ask, checkbox, field, number } from './dialogs.js';
import { choice, el } from './dom.js';

const SIDES = [8, 16, 24, 32, 48, 64];

/** Размер тайла с кнопками обычных размеров. */
function sizeFields(value = 16) {
  const wide = number(t('create.width'), 'width', value, 2, 256), high = number(t('create.height'), 'height', value, 2, 256), inputs = [wide, high].map((node) => node.querySelector('input'));
  const keys = SIDES.map((side) => el('button.wide-key.quiet', { type: 'button', textContent: side, onclick: () => inputs.forEach((input) => { input.value = side; }) }));
  return el('div', {}, el('div.sizes', {}, ...keys), el('div.pair', {}, wide, high));
}

const nameField = (value) => field(t('create.name'), el('input', { name: 'name', value, maxLength: 100, required: true }));
const freshName = ({ tilesets }) => t('tiles.setName', { n: tilesets.length + 1 });

/** Новый набор: { name, width, height, map } или null. map: сразу сделать и карту. */
export async function askTileset(info) {
  const form = await ask(t('actions.newTileset'), [nameField(freshName(info)), sizeFields(), checkbox('map', t('tiles.withMap'), true)], t('create.ok'));
  return form && { name: form.get('name'), width: Number(form.get('width')), height: Number(form.get('height')), map: !!form.get('map') };
}

/**
 * Поля «в какой набор»: готовый или новый.
 * @param {...Node} more что ещё спросить о новом наборе
 * @returns {{nodes: Node[], read: (form: FormData) => {commands: object[], tileset: number | string}}}
 */
function targetFields({ tilesets }, chosen, name, ...more) {
  const target = choice('tileset', [...tilesets.map((set) => [String(set.id), `${set.name}, ${set.width}×${set.height}`]), ['', t('tiles.newSet')]], chosen ? String(chosen.id) : '');
  const fresh = el('div', {}, sizeFields(), ...more);
  const show = () => { fresh.hidden = target.value !== ''; };
  target.onchange = show;
  show();
  return {
    nodes: [tilesets.length ? field(t('tiles.target'), target) : null, fresh],
    read: (form) => (target.value ? { commands: [], tileset: Number(target.value) }
      : { commands: [{ type: 'create_tileset', name, width: Number(form.get('width')), height: Number(form.get('height')), as: '$set' }], tileset: '$set' }),
  };
}

/** Как нарезать картинку: { commands, tileset, map, cut } или null. map: сразу сделать карту для нового набора. */
export async function askCutTiles(info, chosen, { width, height, name }) {
  const { nodes, read } = targetFields(info, chosen, name || freshName(info), checkbox('map', t('tiles.withMap'), true));
  const form = await ask(t('actions.importTiles'), [el('p.hint', { textContent: t('tiles.picture', { width, height }) }), ...nodes,
    el('div.pair', {}, number(t('sheet.padding'), 'margin', 0, 0, 256), number(t('tiles.gap'), 'gap', 0, 0, 256)), checkbox('unique', t('tiles.unique'), true),
    info.mode.indexed ? checkbox('nearest', t('tiles.nearest'), true) : null], t('cut.ok'));
  const target = form && read(form);
  return form && { ...target, map: target.commands.length > 0 && !!form.get('map'), cut: { margin: Number(form.get('margin')), gap: Number(form.get('gap')), unique: !!form.get('unique'), nearest: !!form.get('nearest') } };
}

/** Как превратить слой в карту: { commands, tileset, mirrored } или null. */
export async function askToTiles(info, chosen) {
  const { nodes, read } = targetFields(info, chosen, freshName(info));
  const form = await ask(t('actions.layerToTiles'), [el('p.hint', { textContent: t('tiles.toTilesHint') }), ...nodes, checkbox('mirrored', t('tiles.mirrored'), true)], t('resize.ok'));
  return form && { ...read(form), mirrored: !!form.get('mirrored') };
}

/** Показывает повторы и швы. Возвращает { mirrored }, если повторы решили убрать, иначе null. */
export async function checkTiles(project, set) {
  const { repeats, seams } = project.checkTiles(set.id), visible = seams.filter((seam) => seam.visible), sheet = drawTiles(project, set);
  /** Тайл, повторённый три на три: так шов заметен. */
  const repeated = (id) => {
    const canvas = el('canvas', { width: set.width * 3, height: set.height * 3 }), c = canvas.getContext('2d'), top = set.tiles.indexOf(id) * set.height;
    for (let i = 0; i < 9; i++) c.drawImage(sheet, 0, top, set.width, set.height, (i % 3) * set.width, Math.floor(i / 3) * set.height, set.width, set.height);
    return el('li', {}, canvas, el('span', { textContent: t('tiles.number', { n: id }) }));
  };
  const form = await ask(t('actions.checkTiles'), [
    el('p', { textContent: repeats.length ? t('tiles.repeats', { list: repeats.map(([id]) => id).join(', ') }) : t('tiles.noRepeats') }), repeats.length ? checkbox('mirrored', t('tiles.mirrored'), true) : null,
    el('p', { textContent: visible.length ? t('tiles.seams') : t('tiles.noSeams') }), visible.length ? el('ul.tile-checks', {}, ...visible.map(({ tile }) => repeated(tile))) : null,
  ], repeats.length ? t('tiles.merge') : t('library.close'));
  return form && repeats.length ? { mirrored: !!form.get('mirrored') } : null;
}

/** Имя, рамка, точка опоры и середина области. Возвращает поля set_slice или null. */
export async function askSlice({ name, x, y, width, height, center, pivot }) {
  const at = (key, value, min = -4096) => number(t(`slices.${key}`), key, value, min, 4096), margins = marginsFrom({ width, height }, center ?? [Math.floor(width / 3), Math.floor(height / 3), Math.ceil(width / 3), Math.ceil(height / 3)]);
  const [px, py] = pivot ?? [Math.floor(width / 2), height - 1];
  const optional = (key, on, ...rows) => {
    const box = checkbox(key, t(`slices.${key}`), on), more = el('div', {}, ...rows), input = box.querySelector('input');
    input.onchange = () => { more.hidden = !input.checked; };
    input.onchange();
    return [box, more];
  };
  const form = await ask(t('slices.one'), [nameField(name), el('div.pair', {}, at('x', x), at('y', y)), el('div.pair', {}, at('width', width, 1), at('height', height, 1)),
    ...optional('pivot', !!pivot, el('div.pair', {}, at('pivotX', px), at('pivotY', py))),
    ...optional('center', !!center, el('div.pair', {}, at('left', margins[0], 0), at('right', margins[2], 0)), el('div.pair', {}, at('top', margins[1], 0), at('bottom', margins[3], 0)))], t('resize.ok'));
  if (!form) return null;
  const read = (key) => Number(form.get(key)), size = { width: read('width'), height: read('height') };
  const middle = form.get('center') && centerFrom(size, ['left', 'top', 'right', 'bottom'].map(read)).map((n) => Math.max(0, n));
  return { name: form.get('name'), x: read('x'), y: read('y'), ...size, pivot: form.get('pivot') ? [read('pivotX'), read('pivotY')] : null, center: middle || null };
}
