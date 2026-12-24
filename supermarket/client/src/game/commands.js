// Команды игрока (этап 14а, docs/03 §7–10, API_CONTRACTS §3–5): всё, что интерфейс компьютера и меню меняют
// в магазине, проходит через executeCommand. Одиночная игра выполняет команду сразу, мультиплеер — на сервере,
// тем же кодом.
//
// Команда: { commandId, action, payload }. Результат: { ok, code, reason?, ...данные действия }.
// Повтор команды с тем же commandId этого же игрока не выполняется: возвращается сохранённый результат.
// Проверяется всё, чему нельзя доверять клиенту: игрок в комнате, компьютер открыт именно им,
// типы и диапазоны параметров. Деньги и количества считает только симуляция.

import { isSkin } from './player/player-session.js';
import { getProduct } from './data/products.js';
import { ROLES } from './staff/roles.js';
import { BUILD_SCENES } from './building/build-mode.js';
import { skipTutorial } from './economy/tutorial.js';
import { buyExpansion } from './building/expansion.js';
import { buyEmptyBox, placeCartOrder } from './economy/orders.js';
import { buyUpgrade, getUpgrade, takeCourse } from './economy/upgrades.js';
import { ROOMS, openRoom } from './rooms/rooms.js';

/** Сколько последних результатов команд хранится для повторов. ВРЕМЕННО (в docs не задано). */
export const COMMAND_HISTORY_LIMIT = 500;

/** Максимальная длина commandId. ВРЕМЕННО. */
export const MAX_COMMAND_ID_LENGTH = 64;

/** Строк в заказе и товаров в массовой цене — не больше (товаров всего 70). */
export const MAX_LINES = 128;

const refused = (code, reason) => ({ ok: false, code, reason });
const BAD = (reason = 'Неверная команда') => refused('BAD_COMMAND', reason);

const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64;
const isProduct = (v) => isId(v) && Boolean(getProduct(v));

/** Кто может выполнить команду: 'computer' — только игрок, у которого открыт компьютер; 'any' — любой. */
const COMMANDS = {
  'day.toggle': {
    access: 'computer',
    run: (game) => (game.day.phase === 'closed' ? game.startWorkDay() : game.endWorkDay()),
  },
  'computer.close': { access: 'computer', run: (game) => (game.closeComputer(), { ok: true }) },
  'build.enter': {
    access: 'computer',
    check: (p) => BUILD_SCENES.includes(p.sceneId) && (p.typeId === null || isId(p.typeId)),
    run: (game, p) => game.enterBuild(p.sceneId, p.typeId),
  },
  'expansion.buy': {
    access: 'computer',
    check: (p) => BUILD_SCENES.includes(p.sceneId),
    run: (game, p) => buyExpansion(game, p.sceneId),
  },
  'order.place': {
    access: 'computer',
    check: (p) => Array.isArray(p.lines) && p.lines.length <= MAX_LINES && p.lines.every((l) => l && isProduct(l.productId) && Number.isInteger(l.boxes)),
    run: (game, p) => placeCartOrder(game, p.lines.map((l) => ({ productId: l.productId, boxes: l.boxes }))),
  },
  'box.buy': { access: 'computer', run: (game) => buyEmptyBox(game) },
  'price.set': {
    access: 'computer',
    check: (p) => isProduct(p.productId) && Number.isInteger(p.cents),
    run: (game, p) => game.market.setRetailPrice(p.productId, p.cents),
  },
  'price.percent': {
    access: 'computer',
    check: (p) => Array.isArray(p.productIds) && p.productIds.length <= MAX_LINES && p.productIds.every(isProduct) && Number.isFinite(p.percent),
    run: (game, p) => game.market.setRetailPercent(p.productIds, p.percent),
  },
  'discount.apply': {
    access: 'computer',
    check: (p) => isProduct(p.productId) && Number.isFinite(p.percent),
    run: (game, p) => game.applyDiscount(p.productId, p.percent),
  },
  'discount.cancel': {
    access: 'computer',
    check: (p) => isProduct(p.productId),
    run: (game, p) => game.cancelDiscount(p.productId),
  },
  'staff.hire': {
    access: 'computer',
    check: (p) => isId(p.role) && Object.hasOwn(ROLES, p.role),
    run: (game, p) => {
      const result = game.staff.hire(game, p.role);
      // Объект сотрудника не уходит в ответ: состояние придёт с синхронизацией.
      return result.ok ? { ok: true, memberId: result.member.id } : result;
    },
  },
  'staff.fire': { access: 'computer', check: (p) => isId(p.id), run: (game, p) => game.staff.fire(game, p.id) },
  'staff.raise': { access: 'computer', check: (p) => isId(p.id), run: (game, p) => game.staff.raiseSalary(p.id) },
  'staff.rename': {
    access: 'computer',
    check: (p) => isId(p.id) && typeof p.name === 'string' && p.name.length <= 200,
    run: (game, p) => game.staff.rename(p.id, p.name),
  },
  'staff.role': {
    access: 'computer',
    check: (p) => isId(p.id) && isId(p.role) && Object.hasOwn(ROLES, p.role),
    run: (game, p) => game.staff.changeRole(game, p.id, p.role),
  },
  'upgrade.buy': {
    access: 'computer',
    check: (p) => isId(p.id) && Boolean(getUpgrade(p.id)),
    run: (game, p) => buyUpgrade(game, p.id),
  },
  'upgrade.course': {
    access: 'computer',
    run: (game) => takeCourse(game),
  },
  'room.open': {
    access: 'computer',
    check: (p) => isId(p.id) && Object.hasOwn(ROOMS, p.id),
    run: (game, p) => openRoom(game, p.id),
  },
  'event.deliver': { access: 'computer', run: (game) => game.events.deliver(game) },
  'tutorial.skip': { access: 'any', run: (game) => skipTutorial(game) },
  'player.skin': {
    access: 'any',
    check: isSkin,
    run: (game, p) => {
      game.player.skin = { sheet: p.sheet, index: p.index };
      return { ok: true };
    },
  },
  // Настройки графики игрока: чего он на улице не видит, то ему и не мешает.
  'player.street': {
    access: 'any',
    check: (p) => typeof p.decor === 'boolean' && typeof p.holiday === 'boolean',
    run: (game, p) => {
      game.player.street = { decor: p.decor, holiday: p.holiday };
      return { ok: true };
    },
  },
  'menu.open': { access: 'any', check: (p) => p.force === undefined || typeof p.force === 'boolean', run: (game, p) => game.openMenu({ force: p.force === true }) },
  'menu.close': { access: 'any', run: (game) => (game.closeMenu(), { ok: true }) },
};

export const COMMAND_ACTIONS = Object.freeze(Object.keys(COMMANDS));

/** Ключ повтора: commandId уникален в пределах игрока. */
const historyKey = (sessionId, commandId) => `${sessionId}\u0000${commandId}`;

function remember(game, key, result) {
  const history = game.commandResults;
  history.set(key, result);
  if (history.size > COMMAND_HISTORY_LIMIT) history.delete(history.keys().next().value);
}

/**
 * Выполнить команду игрока. Ошибки проверки не запоминаются (повтор исправленной команды возможен);
 * выполненная — успешная или с отказом правил игры — запоминается вместе с результатом.
 * @param {import('./game.js').Game} game
 * @param {string} sessionId  кто прислал (сервер берёт из соединения, а не из сообщения)
 * @param {{ commandId: string, action: string, payload?: object }} command
 * @returns {{ ok: boolean, code: string, reason?: string }}
 */
export function executeCommand(game, sessionId, command) {
  if (!command || typeof command !== 'object') return BAD();
  const { commandId, action } = command;
  const payload = command.payload ?? {};
  if (typeof commandId !== 'string' || commandId.length === 0 || commandId.length > MAX_COMMAND_ID_LENGTH) return BAD('Нет ID команды');
  const key = historyKey(sessionId, commandId);
  const done = game.commandResults.get(key);
  if (done) return { ...done, repeated: true };

  const spec = Object.hasOwn(COMMANDS, action) ? COMMANDS[action] : null;
  if (!spec) return BAD('Неизвестная команда');
  if (typeof payload !== 'object' || Array.isArray(payload)) return BAD();
  if (spec.check && !spec.check(payload)) return BAD();
  const session = game.sessions.get(sessionId);
  if (!session) return refused('NO_PLAYER', 'Игрок не в комнате');
  if (spec.access === 'computer' && !session.computerOpen && !session.build) return refused('NOT_ALLOWED', 'Компьютер не открыт');

  const raw = game.asSession(sessionId, () => spec.run(game, payload)) ?? { ok: true };
  const result = { ...raw, code: raw.code ?? (raw.ok ? 'OK' : 'REFUSED') };
  remember(game, key, result);
  return result;
}
