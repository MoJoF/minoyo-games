// Состояние одного игрока в общей симуляции (этап 14а): персонаж, взаимодействие, руки, касса, компьютер,
// строительство, меню. В одиночной игре сессия одна; в мультиплеере — по одной на игрока комнаты (до 8).
// Мир, деньги, NPC — общие и лежат в Game.

import { GAME_CONFIG, PLAYER_CONFIG } from '../../core/config.js';
import { Player } from './player.js';
import { InteractionController } from '../interaction/interaction-controller.js';

/** Сколько персонажей атласа по кругу получают игроки по порядку входа (решение пользователя 2026-12-08). */
export const PLAYER_SKIN_COUNT = 20;

/** Внешность, пока игрок не выбрал сам, — по номеру входа: 0 — Host (прежний персонаж), дальше по кругу. */
export const playerSkin = (order) => ({ sheet: 'male', index: order % PLAYER_SKIN_COUNT });

/** Есть ли такой персонаж: данные из сохранения и команд. */
export const isSkin = (skin) => ['male', 'female'].includes(skin?.sheet) && Number.isInteger(skin.index) && skin.index >= 0 && skin.index < PLAYER_SKIN_COUNT;

export const sameSkin = (a, b) => a.sheet === b.sheet && a.index === b.index;

/** Дела игрока за день: обслужил, выложил, убрал, поймал воров, починил. */
export const newWork = () => ({ served: 0, stocked: 0, cleaned: 0, caught: 0, repaired: 0 });

export class PlayerSession {
  /**
   * @param {{ id: string, nickname?: string, order?: number }} options
   *   id — постоянный ID игрока в комнате; order — номер входа (определяет внешность)
   */
  constructor({ id, nickname = '', order = 0 }) {
    this.id = id;
    this.nickname = nickname;
    this.order = order;
    this.player = new Player({
      sceneId: 'office',
      x: 0,
      y: 0,
      config: PLAYER_CONFIG,
      tileSize: GAME_CONFIG.tileSize,
      skin: playerSkin(order),
    });
    this.interaction = new InteractionController();
    /** Предмет в руках (docs/08: только один). */
    this.carrying = null;
    /** Сбор товара с полки в коробку, пока зажата кнопка «забрать». */
    this.transfer = null;
    /** Игрок стоит за кассой. @type {{ checkoutId: string } | null} */
    this.cashier = null;
    /** Компьютер открыт этим игроком (компьютер — один пользователь, docs/09 §8). */
    this.computerOpen = false;
    /** Режим строительства этого игрока. */
    this.build = null;
    /** Меню паузы открыто: персонаж стоит, мир идёт (docs/09 §7). */
    this.menuOpen = false;
    /** Последнее событие взаимодействия (для отладки). */
    this.lastInteractionEvent = null;
    /** Что игрок сделал за рабочий день (итоги дня в совместной игре). */
    this.work = newWork();
    /** Связь потеряна, сервер ждёт возвращения (этап 14б). */
    this.offline = false;
  }
}
