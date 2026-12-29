// Диалоги и всплывающие сообщения. Каждый диалог возвращает обещание с ответом.

import { h, refill } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { COLORS } from '../../data/schema.js';

const T = TEXTS.common;

/** Выбор цвета. */
export function colorPicker(value, onchange) {
  const name = `color-${crypto.randomUUID()}`;
  return h('div', { class: 'colors', role: 'radiogroup', 'aria-label': T.color },
    COLORS.map((color, i) => h('label', { vars: { '--c': color } }, h('input', { type: 'radio', name, value: color, checked: color === value, 'aria-label': TEXTS.colors[i], onchange: () => onchange(color) }), h('span', {}))));
}

/** Окно с содержимым content(close). @returns {Promise<any>} то, что передали в close, или null */
export function openDialog(content, props = {}) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'dialog', ...props });
    dialog.append(...content((answer) => { dialog.returnValue = ''; resolve(answer); dialog.close(); }).flat().filter(Boolean));
    dialog.addEventListener('close', () => { resolve(null); dialog.remove(); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });   // щелчок мимо окна
    document.body.append(dialog); dialog.showModal();
  });
}

/** @returns {Promise<boolean>} */
export async function confirmDialog({ title, text, action, cancel = T.cancel }) {
  return Boolean(await openDialog((close) => [
    h('h2', { id: 'dialog-title' }, title), h('p', {}, text),
    h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'button', autofocus: true, onclick: () => close(false) }, cancel), h('button', { type: 'button', class: 'button danger', onclick: () => close(true) }, action)),
  ], { role: 'alertdialog', 'aria-labelledby': 'dialog-title' }));
}

/**
 * Выбор из нескольких действий с пояснением у каждого.
 * @param {{title: string, lines: string[], options: {value: string, label: string, hint: string, danger?: boolean}[]}} content
 * @returns {Promise<string|null>} null — передумали
 */
export function choiceDialog({ title, lines, options }) {
  return openDialog((close) => [
    h('h2', { id: 'dialog-title' }, title), lines.map((text) => h('p', {}, text)),
    h('div', { class: 'choices' }, options.map(({ value, label, hint, danger }) => h('button', { type: 'button', class: `choice${danger ? ' danger' : ''}`, onclick: () => close(value) }, h('strong', {}, label), h('span', {}, hint)))),
    h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'button', autofocus: true, onclick: () => close(null) }, T.cancel)),
  ], { 'aria-labelledby': 'dialog-title' });
}

/**
 * Создание и правка пространства или категории.
 * @returns {Promise<{name: string, color: string, description?: string}|null>}
 */
export function groupDialog({ title, placeholder, record = null, description = false, color: withColor = true, about: aboutText = {} }) {
  return openDialog((close) => {
    let color = record?.color ?? COLORS[0];
    const name = h('input', { type: 'text', required: true, maxlength: 80, placeholder, value: record?.name ?? '', autofocus: true, autocomplete: 'off' });
    const about = description && h('textarea', { rows: 2, maxlength: 1000, placeholder: aboutText.placeholder, value: record?.description ?? '' });
    return [h('form', { onsubmit: (event) => {
      event.preventDefault();
      name.setCustomValidity(''); name.value = name.value.trim(); if (!name.reportValidity()) return;
      close({ name: name.value, ...(withColor && { color }), ...(about && { description: about.value.trim() }) });
    } },
    h('h2', { id: 'dialog-title' }, title),
    h('label', { class: 'field' }, h('span', {}, T.name), name),
    about && h('label', { class: 'field' }, h('span', {}, aboutText.label ?? T.description), about, aboutText.hint && h('span', {}, aboutText.hint)),
    withColor && h('div', { class: 'field' }, h('span', {}, T.color), colorPicker(color, (value) => { color = value; })),
    h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'button', onclick: () => close(null) }, T.cancel), h('button', { type: 'submit', class: 'button primary' }, T.save)))];
  }, { 'aria-labelledby': 'dialog-title' });
}

/** Список категорий: добавить, переименовать, удалить. */
export function categoriesDialog(library, attempt) {
  const C = TEXTS.categories, list = h('ul', { class: 'manage-list' });
  const edit = async (record) => {
    const data = await groupDialog({ title: record ? C.edit : C.create, placeholder: C.namePlaceholder, record });
    if (data) await attempt(() => library.saveGroup('categories', { ...data, id: record?.id }));
  };
  const remove = async (record) => {
    if (await confirmDialog({ title: C.removeTitle(record.name), text: C.removeText, action: T.delete })) await attempt(() => library.removeGroup('categories', record.id));
  };
  const render = () => {
    const rows = [...library.categories.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    refill(list, rows.length ? rows.map((row) => h('li', {}, h('span', { class: 'dot', vars: { '--c': row.color } }), h('span', { class: 'grow' }, row.name),
      h('button', { type: 'button', class: 'icon-button', 'aria-label': `${T.edit}: ${row.name}`, onclick: () => edit(row) }, icon('edit')),
      h('button', { type: 'button', class: 'icon-button', 'aria-label': `${T.delete}: ${row.name}`, onclick: () => remove(row) }, icon('trash')))) : h('li', { class: 'muted' }, C.empty));
  };
  render();
  const off = library.subscribe(render);
  return openDialog((close) => [
    h('h2', { id: 'dialog-title' }, C.title), list,
    h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'button', onclick: () => edit(null) }, icon('plus'), C.create), h('button', { type: 'button', class: 'button primary', onclick: () => close(null) }, TEXTS.editor.done)),
  ], { 'aria-labelledby': 'dialog-title' }).finally(off);
}

let toastTimer;
export function hideToast() { document.getElementById('toast').classList.remove('on'); }

/** Короткое сообщение внизу экрана. */
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message; box.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 5000);
}
