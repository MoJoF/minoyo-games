// Действия редактора. Кнопки, меню и сочетания клавиш вызывают их по имени, поэтому каждое описано один раз.

/**
 * @typedef {object} Action
 * @property {string} [icon] значок из icons.js
 * @property {string} [key] сочетание: 'Ctrl+Z', 'G'. Буква означает место клавиши, раскладка не важна
 * @property {() => void} run что сделать
 * @property {() => boolean} [ready] можно ли сейчас
 * @property {() => boolean} [on] включено ли, для переключателей
 */

/**
 * Записывает нажатие в том же виде, что и поле key у действий.
 * @param {{code: string, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean, altKey: boolean}} event нажатие
 * @returns {string} например 'Ctrl+Shift+Z'. На Mac Cmd считается за Ctrl
 */
export function comboOf({ code, ctrlKey, metaKey, shiftKey, altKey }) {
  const name = code.replace(/^(Key|Digit|Numpad)(?=.)/, '').replace(/^Arrow/, '');
  return [(ctrlKey || metaKey) && 'Ctrl', shiftKey && 'Shift', altKey && 'Alt', name].filter(Boolean).join('+');
}

/** Список действий с поиском по имени и по клавише. */
export class Actions {
  #all = new Map();

  /** @param {Record<string, Action>} actions */
  add(actions) {
    for (const [id, action] of Object.entries(actions)) this.#all.set(id, action);
  }

  get(id) {
    return this.#all.get(id);
  }

  get ids() {
    return [...this.#all.keys()];
  }

  /** Выполняет, если сейчас можно. */
  run(id) {
    const action = this.#all.get(id);
    if (!action || action.ready?.() === false) return false;
    action.run();
    return true;
  }

  /** Имя действия для сочетания клавиш. */
  find(combo) {
    return this.ids.find((id) => this.#all.get(id).key?.split(' ').includes(combo));
  }
}
