// Правка пунктов списка: добавить, отметить, удалить, переставить мышью, пальцем или стрелками.

import { h } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { moveItem } from '../../features/notes/query.js';

const T = TEXTS.editor;

/**
 * @param {{id: string, text: string, done: boolean}[]} initial
 * @param {(items: object[]) => void} onchange
 */
export function checklistEditor(initial, onchange) {
  let items = initial;
  const list = h('ul', { class: 'items' });
  const set = (next) => { items = next; onchange(items); };
  const patch = (id, change) => set(items.map((item) => (item.id === id ? { ...item, ...change } : item)));
  const index = (id) => items.findIndex((item) => item.id === id);
  const focus = (id, part = '.item-text') => list.querySelector(`[data-id="${CSS.escape(id)}"] ${part}`)?.focus();

  function add(after = items.length - 1, text = '') {
    const item = { id: crypto.randomUUID(), text, done: false };
    set([...items.slice(0, after + 1), item, ...items.slice(after + 1)]);
    render(); focus(item.id);
    return item.id;
  }
  function remove(id) {
    const i = index(id), near = items[i - 1] ?? items[i + 1];
    set(items.filter((item) => item.id !== id)); render();
    if (near) focus(near.id); else addButton.focus();
  }
  function move(id, to) {
    const from = index(id); if (to === from || to < 0 || to >= items.length) return;
    set(moveItem(items, from, to));
    const row = list.children[from];
    list.insertBefore(row, to > from ? list.children[to].nextSibling : list.children[to]);
  }

  function startDrag(event, id) {
    if (event.button !== 0) return;
    const grip = event.currentTarget, row = grip.closest('li');
    grip.setPointerCapture(event.pointerId); row.classList.add('dragging');
    const onmove = (e) => {
      const to = [...list.children].findIndex((other) => { const box = other.getBoundingClientRect(); return e.clientY >= box.top && e.clientY < box.bottom; });
      if (to >= 0) { move(id, to); if (!grip.hasPointerCapture(e.pointerId)) grip.setPointerCapture(e.pointerId); }   // перестановка в DOM снимает захват
    };
    // Конец слушаем на окне: после перестановки событие может прийти мимо ручки
    const stop = () => { row.classList.remove('dragging'); removeEventListener('pointermove', onmove); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); };
    addEventListener('pointermove', onmove); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
  }

  function row(item) {
    const input = h('input', { type: 'text', class: 'item-text', value: item.text, 'aria-label': T.item, autocomplete: 'off', enterkeyhint: 'next', oninput: () => patch(item.id, { text: input.value }),
      onkeydown: (event) => {
        if (event.isComposing) return;
        if (event.key === 'Enter') { event.preventDefault(); const at = input.selectionStart, tail = input.value.slice(at); if (tail) { input.value = input.value.slice(0, at); patch(item.id, { text: input.value }); } add(index(item.id), tail); list.querySelector(':focus')?.setSelectionRange(0, 0); }
        if (event.key === 'Backspace' && !input.value) { event.preventDefault(); remove(item.id); }
      } });
    const li = h('li', { dataset: { id: item.id }, class: item.done && 'done' },
      h('button', { type: 'button', class: 'item-grip', 'aria-label': T.moveItem, onpointerdown: (event) => startDrag(event, item.id),
        onkeydown: (event) => { const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]; if (!step) return; event.preventDefault(); move(item.id, index(item.id) + step); focus(item.id, '.item-grip'); } }, icon('grip')),
      h('input', { type: 'checkbox', checked: item.done, 'aria-label': T.itemDone, onchange: (event) => { patch(item.id, { done: event.target.checked }); li.classList.toggle('done', event.target.checked); } }),
      input,
      h('button', { type: 'button', class: 'icon-button', 'aria-label': T.removeItem, onclick: () => remove(item.id) }, icon('close')));
    return li;
  }
  const render = () => list.replaceChildren(...items.map(row));
  const addButton = h('button', { type: 'button', class: 'button add-item', onclick: () => add() }, icon('plus'), T.addItem);
  render();
  return h('div', { class: 'checklist' }, list, addButton);
}
