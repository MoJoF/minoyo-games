// Кнопки и действия. Игра знает только действия; какая кнопка что делает, решают эти таблицы. Чистые функции.
// Действие появляется здесь вместе с системой, которой оно нужно: кнопок, которые ничего не делают, в списке нет.

/** Действия по порядку, как в настройках. */
export const ACTIONS = ['forward', 'back', 'left', 'right', 'up', 'down', 'fast'];
/** Клавиши: первая меняется в настройках, вторая запасная. */
export const KEYS = { forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['Space'], down: ['KeyC'], fast: ['ShiftLeft', 'ShiftRight'] };
/** Кнопки геймпада по стандартной раскладке. Ходьба и взгляд на стиках не переназначаются. */
export const PAD = { up: 0, down: 1, fast: 10 };
/** Занято меню и браузером: сюда действие не поставить. */
const FIXED_KEYS = /^(Escape|KeyP|Tab|F\d+|Meta.*|Alt.*|Control.*|ContextMenu|PrintScreen)$/, FIXED_PAD = [9, 12, 13, 14, 15, 16];

/** Раскладка по умолчанию. */
export const defaults = () => ({ keys: Object.fromEntries(ACTIONS.map((a) => [a, [...KEYS[a]]])), pad: { ...PAD } });

/**
 * Ставит действие на другую кнопку. Если кнопка занята, прежнее действие получает освободившуюся.
 *
 * @param {object} set - Раскладка, как в defaults.
 * @param {'keys'|'pad'} device - Клавиатура или геймпад.
 * @param {string} action - Действие из ACTIONS.
 * @param {string|number} code - Код клавиши (KeyboardEvent.code) или номер кнопки геймпада.
 * @returns {object|null} Новая раскладка или null, если эту кнопку занимать нельзя.
 */
export function rebind(set, device, action, code) {
  if (device === 'pad') {
    if (!(action in PAD) || !Number.isInteger(code) || code < 0 || code > 11 || FIXED_PAD.includes(code)) return null;
    const pad = { ...set.pad }, other = Object.keys(pad).find((a) => a !== action && pad[a] === code); if (other) pad[other] = pad[action]; pad[action] = code; return { ...set, pad };
  }
  if (!ACTIONS.includes(action) || typeof code !== 'string' || !/^[A-Za-z]+\d*$/.test(code) || FIXED_KEYS.test(code)) return null;
  const keys = Object.fromEntries(Object.entries(set.keys).map(([a, list]) => [a, [...list]])), was = keys[action][0];
  for (const a of ACTIONS) { const i = keys[a].indexOf(code); if (i < 0 || (a === action && i === 0)) continue; if (i === 0) keys[a][0] = was; else keys[a].splice(i, 1); }
  keys[action][0] = code; return { ...set, keys };
}

/** Раскладка из сохранения: что не читается, то по умолчанию. */
export function readBindings(raw) {
  let set = defaults(); const keys = raw?.keys, pad = raw?.pad;
  for (const a of ACTIONS) if (typeof keys?.[a]?.[0] === 'string' && keys[a][0] !== set.keys[a][0]) set = rebind(set, 'keys', a, keys[a][0]) ?? set;
  for (const a of Object.keys(PAD)) if (pad?.[a] !== undefined && pad[a] !== set.pad[a]) set = rebind(set, 'pad', a, pad[a]) ?? set;
  return set;
}

/** Какое действие на этой клавише, или undefined. */
export const actionOf = (set, code) => ACTIONS.find((a) => set.keys[a].includes(code));
