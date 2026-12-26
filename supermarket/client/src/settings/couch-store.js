// Персонажи второго, третьего и четвёртого игроков за одним экраном: в следующий раз предлагаются те же.
// Персонаж первого — character-store.js.

import { isSkin } from '../game/player/player-session.js';

const KEY = 'supermarket-paradise-couch';
/** Имена всех игроков, начиная с первого. */
const NAMES_KEY = 'supermarket-paradise-couch-names';

/** @returns {({ sheet: string, index: number } | null)[]}  по номеру игрока */
export function loadCouchSkins(storage) {
  try {
    const skins = JSON.parse(storage?.getItem(KEY) ?? '[]');
    return Array.isArray(skins) ? skins.map((s) => (isSkin(s) ? { sheet: s.sheet, index: s.index } : null)) : [];
  } catch {
    return [];
  }
}

export function saveCouchSkins(storage, skins) {
  try {
    storage?.setItem(KEY, JSON.stringify(skins));
  } catch {
    // Хранилище закрыто или переполнено: выбор действует до закрытия игры.
  }
}

/** @returns {string[]}  по номеру игрока; пусто — имя не задано */
export function loadCouchNames(storage) {
  try {
    const names = JSON.parse(storage?.getItem(NAMES_KEY) ?? '[]');
    return Array.isArray(names) ? names.map((name) => (typeof name === 'string' ? name : '')) : [];
  } catch {
    return [];
  }
}

/** Играют вдвоём — имена третьего и четвёртого остаются прежними. */
export function saveCouchNames(storage, names) {
  try {
    storage?.setItem(NAMES_KEY, JSON.stringify([...names, ...loadCouchNames(storage).slice(names.length)]));
  } catch {
    // Хранилище закрыто или переполнено: имена действуют до закрытия игры.
  }
}
