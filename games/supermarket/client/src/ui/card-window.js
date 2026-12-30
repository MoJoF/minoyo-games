// Карта памяти: магазин внутри картинки microSD, чтобы перенести его на другое устройство.
// Окно, картинка и код переноса — общие для игр сайта (папка /card), здесь — что именно лежит на карте.
// На карту идёт запись магазина целиком (как в save-store.js, с контрольной суммой) и полученные достижения.
// Настройки не переносятся: они — дело устройства (settings-store.js).

import { createCardWindow } from '../../../../../card/window.js';
import { SAVE_KEYS, checksum, parseRecord, readEarned } from '../game/save/save-store.js';
import { restoreGame } from '../game/save/save-format.js';
import { CARDS } from '../game/achievements/achievements.js';
import { reportError } from '../core/error-reporter.js';
import { formatMoney } from '../rendering/hud.js';

const CARD_IDS = new Set(CARDS.map((c) => c.id));

/** Первая целая запись магазина: основная, при повреждении — резервные по порядку. */
function goodRecord(storage) {
  for (const key of [SAVE_KEYS.main, ...SAVE_KEYS.backups]) {
    try {
      const text = storage?.getItem(key);
      if (text && restoreGame(parseRecord(text))) return text;
    } catch { /* запись повреждена — смотрим следующую */ }
  }
  return null;
}

const about = ({ game }) => `День ${game.day.day}, баланс ${formatMoney(game.balanceCents)}`;

/** Карта из текста: { record, earned, game } или null, если это не целый магазин. */
export function parseCard(text) {
  try {
    const { v, record, earned } = JSON.parse(text);
    if (v !== 1 || typeof record !== 'string' || !Array.isArray(earned)) return null;
    return { record, earned: earned.filter((id) => CARD_IDS.has(id)), game: restoreGame(parseRecord(record)) };
  } catch {
    return null;
  }
}

/** Записывает магазин с карты вместо прежнего: и основным, и первой резервной копией. @returns {boolean} */
export function storeCard(storage, { record, earned }) {
  if (!storage) return false;
  const list = [...earned].sort();
  const next = new Map([
    [SAVE_KEYS.main, record],
    [SAVE_KEYS.backups[0], record],
    ...SAVE_KEYS.backups.slice(1).map((key) => [key, null]), // копии прежнего магазина к новому не относятся
    [SAVE_KEYS.achievements, JSON.stringify({ checksum: checksum(JSON.stringify(list)), earned: list })],
  ]);
  const put = (key, value) => (value === null ? storage.removeItem(key) : storage.setItem(key, value));
  const before = [...next.keys()].map((key) => [key, storage.getItem(key)]);
  try {
    for (const [key, value] of next) put(key, value);
    return true;
  } catch (error) {
    reportError('save', error);
    // Место кончилось на полпути: сначала освобождаем, потом возвращаем прежний магазин.
    try {
      for (const [key] of before) storage.removeItem(key);
      for (const [key, value] of before) put(key, value);
    } catch (failure) {
      reportError('save', failure);
    }
    return false;
  }
}

/**
 * @param {{ storage: Storage | null, onStored: (game: import('../game/game.js').Game) => void }} options
 *   onStored — магазин с карты записан: заменить им тот, что в памяти
 */
export function createShopCard({ storage, onStored }) {
  return createCardWindow({
    game: 'MARKET',
    look: { cover: 'client/assets/icons/cover.webp', size: 'Ёмкость: один магазин', stripe: '#5b6b4f' },
    main: 'ui-btn primary',
    side: 'ui-btn',
    limits: { longest: 4e6, heaviest: 3e7 },
    read() {
      const record = goodRecord(storage);
      if (!record) return null;
      const game = restoreGame(parseRecord(record));
      return { text: JSON.stringify({ v: 1, record, earned: readEarned(storage) }), lines: [game.shopName || 'Мой магазин', about({ game })], tag: `day-${game.day.day}` };
    },
    parse: parseCard,
    about,
    write(card) {
      if (!storeCard(storage, card)) return false;
      onStored(card.game);
      return true;
    },
  });
}
