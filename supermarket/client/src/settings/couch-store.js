// Персонажи второго, третьего и четвёртого игроков за одним экраном: в следующий раз предлагаются те же.
// Персонаж первого — character-store.js.

import { isSkin } from '../game/player/player-session.js';

const KEY = 'supermarket-paradise-couch';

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
