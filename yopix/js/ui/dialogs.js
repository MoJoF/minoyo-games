// Окна поверх редактора.
import { t } from '../i18n.js';
import { el } from './dom.js';

const SIZES = [16, 32, 48, 64, 96, 128, 256];

/**
 * Показывает окно и ждёт ответа.
 * @param {string} title заголовок
 * @param {Node[]} fields содержимое
 * @param {string} ok надпись на главной кнопке
 * @returns {Promise<FormData | null>} заполненная форма; null, если окно закрыли
 */
export function ask(title, fields, ok) {
  const form = el('form', { method: 'dialog' }, el('h2', { textContent: title }), ...fields, el('div.dialog-keys', {},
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

/** Спрашивает, каким сделать новый рисунок. null, если передумали. */
export async function askNew() {
  const side = (name) => el('input', { name, type: 'number', min: 1, max: 1024, value: 64, required: true });
  const width = side('width'), height = side('height');
  const sizes = el('div.sizes', {}, ...SIZES.map((size) => el('button.wide-key.quiet', { type: 'button', textContent: size, onclick: () => { width.value = height.value = size; } })));
  const mode = el('select', { name: 'mode' }, el('option', { value: 'rgba', textContent: t('create.rgba') }), el('option', { value: 'indexed', textContent: t('create.indexed') }));
  const form = await ask(t('create.title'), [
    field(t('create.name'), el('input', { name: 'name', value: t('app.untitled'), maxLength: 100, required: true })), sizes,
    el('div.pair', {}, field(t('create.width'), width), field(t('create.height'), height)), field(t('create.mode'), mode),
  ], t('create.ok'));
  return form && { name: form.get('name'), width: Number(form.get('width')), height: Number(form.get('height')), indexed: form.get('mode') === 'indexed' };
}
