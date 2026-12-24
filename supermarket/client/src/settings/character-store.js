// Последний выбранный на этом устройстве персонаж: предлагается новому магазину и приходит с игроком в чужую комнату.
// Персонаж самого магазина лежит в его сохранении (save-format.js).

import { isSkin } from '../game/player/player-session.js';

const KEY = 'supermarket-paradise-character';

/** @returns {{ sheet: string, index: number } | null}  null — ещё не выбирали */
export function loadSkin(storage) {
  try {
    const skin = JSON.parse(storage?.getItem(KEY) ?? 'null');
    return isSkin(skin) ? { sheet: skin.sheet, index: skin.index } : null;
  } catch {
    return null;
  }
}

export function saveSkin(storage, skin) {
  try {
    storage?.setItem(KEY, JSON.stringify(skin));
  } catch {
    // Хранилище закрыто или переполнено: выбор действует до закрытия игры.
  }
}
