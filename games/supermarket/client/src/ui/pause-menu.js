// Меню паузы (docs/09 §7; этап 12а, решения пользователя 2026-12-07 — S12, S12а).
//
//   Открытие: Esc, кнопка паузы геймпада (Menu / Options), экранная кнопка «||».
//   Мир не останавливается; персонаж стоит (game.menuOpen). Нельзя открыть во время уборки (game.menuBlockReason).
//   «Продолжить», «Магазин» — достижения и мультиплеер, «Игра» — настройки и выход (сохранить и в главное меню,
//   этап 13).
//   Выход — после подтверждения «Выйти в главное меню? Да / Нет» (docs/09 «Выход», S17г-5а): фокус на «Нет»,
//   Esc / B — назад к паузе; под вопросом — что будет при выходе (exitNote).
//   «Мультиплеер» (этап 14а): комната, код, игроки, запросы на вход — заменяет меню, как настройки.
//   Достижения (docs/12), как и настройки, полностью заменяют меню.
//   Настройки полностью заменяют меню; Esc / X / «назад» — к паузе (docs/09 §7).
//   Смена вкладки браузера в одиночной игре (docs/10 §5, S12а-8): при возврате открывается это меню,
//   и мир стоит (frozen), пока игрок не нажмёт «Продолжить».
//   Уведомления рисуются поверх меню на отдельном холсте (main.js).

import { closeMenuPicker, ensureFocus, handleMenuInput } from './menu-navigation.js';
import { isNetworked, sendCommand } from '../net/command-bus.js';
import { formatClock } from '../game/economy/day-cycle.js';
import { TUTORIAL_DONE, TUTORIAL_REWARD_CENTS } from '../game/economy/tutorial.js';
import { TEXT } from '../texts.js';
import { button } from './kit.js';
import { icon } from './icons.js';
import { fitToCanvas } from './window.js';

/** Длительность пиксельной анимации открытия и закрытия, мс. ВРЕМЕННО (docs: «короткая»). */
export const MENU_ANIMATION_MS = 150;

/** Пункт меню: иконка, название и справа — коротко, что там сейчас. */
const item = (action, name, iconName, note = '') => `<button type="button" class="menu-item" data-menu="${action}">${icon(iconName)}<span>${name}</span>${note ? `<small data-note="${note}"></small>` : ''}</button>`;

const HTML = `
  <div class="menu-panel pause-panel">
    <div class="pause-main">
      <header class="menu-head"><p class="menu-title">Пауза</p><p class="menu-note" data-about></p></header>
      ${button('Продолжить', { menu: 'continue' }, { kind: 'primary big', iconName: 'play' })}
      <div class="menu-group"><p class="nav-title">Магазин</p>
        ${item('achievements', 'Достижения', 'trophy', 'achievements')}
        ${item('room', 'Мультиплеер', 'people', 'room')}
        ${item('character', TEXT.character.title, 'smile')}
        ${item('skip-tutorial', 'Пропустить обучение', 'play', 'skip-tutorial')}
      </div>
      <div class="menu-group"><p class="nav-title">Игра</p>
        ${item('settings', 'Настройки', 'gear')}
        ${item('exit', 'Выйти из супермаркета', 'exit')}
      </div>
    </div>
    <div class="pause-confirm" hidden>
      <header class="menu-head"><p class="menu-title">Выйти в главное меню?</p><p class="menu-note" data-exit-note></p></header>
      <div class="ui-actions even">
        ${button('Нет', { menu: 'exit-no' })}
        ${button('Выйти', { menu: 'exit-yes' }, { kind: 'primary', iconName: 'exit' })}
      </div>
    </div>
  </div>`;

export class PauseMenu {
  /**
   * @param {object} parts
   * @param {HTMLElement} parts.root  #pause-menu
   * @param {import('./settings-screen.js').SettingsScreen} parts.settings
   * @param {import('./touch-layout-editor.js').TouchLayoutEditor} parts.touchEditor
   * @param {import('./achievements-screen.js').AchievementsScreen} parts.achievements
   * @param {import('../game/game.js').Game} parts.game
   * @param {(text: string) => void} parts.notify  сообщение, почему меню не открылось
   * @param {() => void} [parts.onClose]  меню закрыто
   * @param {() => void} [parts.onExit]  выход подтверждён
   * @param {() => string} [parts.exitNote]  что будет при выходе (под вопросом подтверждения)
   * @param {import('./character-screen.js').CharacterScreen} parts.character
   * @param {(skin: object) => void} [parts.onCharacter]  выбран другой персонаж
   * @param {() => boolean} [parts.canSkipTutorial]  гость комнаты обучение хозяина не пропускает
   * @param {() => boolean} [parts.isCouch]  играют за одним экраном: комнату по сети не открыть
   */
  constructor({ root, settings, touchEditor, achievements, character, onCharacter = () => {}, room = null, game, notify, onClose = () => {}, onExit = () => {}, exitNote = () => '', canSkipTutorial = () => true, isCouch = () => false }) {
    this.isCouch = isCouch;
    this.canSkipTutorial = canSkipTutorial;
    this.character = character;
    this.onCharacter = onCharacter;
    this.onExit = onExit;
    this.exitNote = exitNote;
    root.innerHTML = HTML;
    this.main = root.querySelector('.pause-main');
    this.confirm = root.querySelector('.pause-confirm');
    this.room = room;
    this.achievements = achievements;
    this.onClose = onClose;
    this.root = root;
    this.panel = root.querySelector('.menu-panel');
    this.settings = settings;
    this.touchEditor = touchEditor;
    this.game = game;
    this.notify = notify;
    /** 'closed' | 'pause' | 'confirm-exit' | 'settings' | 'touch' | 'achievements' | 'room' | 'character' */
    this.state = 'closed';
    /** Мир стоит (возврат на вкладку), пока не нажали «Продолжить». */
    this.frozen = false;
    this.closeTimer = null;

    root.addEventListener('click', (event) => {
      const action = event.target.closest('[data-menu]')?.dataset.menu;
      if (action === 'continue') this.close();
      if (action === 'settings') this.showSettings();
      if (action === 'achievements') this.showAchievements();
      if (action === 'room') this.showRoom();
      if (action === 'character') this.showCharacter();
      if (action === 'skip-tutorial') this.#skipTutorial();
      if (action === 'exit') this.showExitConfirm();
      if (action === 'exit-yes') this.onExit();
      if (action === 'exit-no') this.showPause({ focus: 'exit' });
    });
    achievements.onBack = () => this.showPause();
    if (room) room.onBack = () => this.showPause();
    settings.onBack = () => this.showPause();
    settings.onEditTouch = () => this.#showTouchEditor();
    touchEditor.onDone = () => this.showSettings();
  }

  get isOpen() {
    return this.state !== 'closed';
  }

  /**
   * @param {{ frozen?: boolean }} [options]  frozen — после возврата на вкладку: мир стоит до «Продолжить»
   */
  open({ frozen = false } = {}) {
    const result = this.game.openMenu({ force: frozen });
    if (!result.ok) {
      this.notify(result.reason);
      return false;
    }
    this.frozen = this.frozen || frozen;
    // Мультиплеер: персонаж стоит и на сервере (docs/09 §7).
    if (isNetworked()) sendCommand(this.game, 'menu.open');
    if (this.state === 'closed') this.showPause({ animate: true });
    return true;
  }

  close() {
    if (this.state === 'closed') return;
    closeMenuPicker();
    this.touchEditor.stop();
    this.settings.hide();
    this.achievements.hide();
    this.room?.hide();
    this.character.hide();
    this.state = 'closed';
    this.frozen = false;
    this.game.closeMenu();
    if (isNetworked()) sendCommand(this.game, 'menu.close');
    this.onClose();
    // Короткая анимация закрытия; управление возвращается сразу (docs/09 §7).
    this.panel.classList.remove('menu-opening');
    this.panel.classList.add('menu-closing');
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      this.panel.classList.remove('menu-closing');
      if (this.state === 'closed') this.root.hidden = true;
    }, MENU_ANIMATION_MS);
    document.activeElement?.blur?.();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** @param {{ animate?: boolean, focus?: string }} [options]  focus — data-menu пункта, на который поставить фокус */
  showPause({ animate = false, focus = '' } = {}) {
    clearTimeout(this.closeTimer);
    this.touchEditor.stop();
    this.settings.hide();
    this.achievements.hide();
    this.room?.hide();
    this.character.hide();
    this.state = 'pause';
    this.#about();
    this.main.hidden = false;
    this.confirm.hidden = true;
    this.root.hidden = false;
    this.panel.classList.remove('menu-closing');
    if (animate) {
      // Перезапуск анимации: класс снимается и ставится после перерасчёта стилей.
      this.panel.classList.remove('menu-opening');
      void this.panel.offsetWidth;
      this.panel.classList.add('menu-opening');
    }
    if (focus) this.root.querySelector(`[data-menu="${focus}"]`)?.focus({ preventScroll: true });
    ensureFocus(this.root);
  }

  /** Обучение пропущено — сразу в игру; в комнате это решает сервер. */
  async #skipTutorial() {
    const result = await sendCommand(this.game, 'tutorial.skip');
    if (result.ok) this.close();
    else this.notify(result.reason);
  }

  /** Коротко о магазине под заголовком и у пунктов. */
  #about() {
    const { day, shopName, achievements, sessionList } = this.game;
    const set = (selector, text) => { this.main.querySelector(selector).textContent = text; };
    set('[data-about]', `${shopName || 'Мой магазин'} · день ${day.day} · ${formatClock(day.minutes)}`);
    set('[data-note="achievements"]', `${achievements.percent}%`);
    this.main.querySelector('[data-menu="skip-tutorial"]').hidden = this.game.tutorial >= TUTORIAL_DONE || !this.canSkipTutorial();
    set('[data-note="skip-tutorial"]', `без подарка $${TUTORIAL_REWARD_CENTS / 100}`);
    this.main.querySelector('[data-menu="room"]').hidden = this.isCouch();
    set('[data-note="room"]', isNetworked() ? `в комнате: ${sessionList.length}` : '');
  }

  /** «Выйти из супермаркета» — сначала вопрос (docs/09 «Выход»). Фокус на «Нет»: случайное нажатие не выводит. */
  showExitConfirm() {
    this.state = 'confirm-exit';
    this.confirm.querySelector('[data-exit-note]').textContent = this.exitNote();
    this.main.hidden = true;
    this.confirm.hidden = false;
    this.confirm.querySelector('[data-menu="exit-no"]').focus({ preventScroll: true });
  }

  showSettings() {
    this.touchEditor.stop();
    this.state = 'settings';
    this.root.hidden = true;
    this.settings.show();
  }

  showAchievements() {
    this.state = 'achievements';
    this.root.hidden = true;
    this.achievements.show();
  }

  showRoom() {
    this.state = 'room';
    this.root.hidden = true;
    this.room.show();
  }

  showCharacter() {
    this.state = 'character';
    this.root.hidden = true;
    this.character.show({
      skin: this.game.player.skin,
      onPick: this.onCharacter,
      onDone: () => this.showPause({ focus: 'character' }),
    });
  }

  #showTouchEditor() {
    this.state = 'touch';
    this.settings.hide();
    this.touchEditor.start();
  }

  /** Назад на один уровень: расстановка → настройки → пауза → игра. */
  back() {
    if (this.state === 'touch') this.showSettings();
    else if (this.state === 'settings') this.settings.back();
    else if (this.state === 'achievements') this.achievements.back();
    else if (this.state === 'room') this.room.back();
    else if (this.state === 'confirm-exit') this.showPause({ focus: 'exit' });
    else if (this.state === 'pause') this.close();
  }

  /**
   * Ввод на один шаг симуляции, пока меню открыто (main.js).
   * @param {{ nav:{x:number,y:number}, select:boolean, back:boolean, tab?:number, padPresses:number[] }} input
   *   tab — LB / RB (L1 / R1): соседний раздел настроек и достижений
   */
  handleInput({ nav, select, back, tab = 0, padPresses }) {
    if (this.state === 'settings') {
      this.settings.handleInput({ nav, select, back, tab, padPresses });
      return;
    }
    if (this.state === 'character') {
      this.character.handleInput({ nav, select, back });
      return;
    }
    // Открытый выпадающий список закрывается первым.
    if (back && closeMenuPicker()) return;
    if (back) {
      this.back();
      return;
    }
    if (this.state === 'touch') return;
    if (tab !== 0 && this.state === 'achievements') {
      this.achievements.switchTab(tab);
      return;
    }
    const root = { achievements: this.achievements.root, room: this.room?.root }[this.state] ?? this.root;
    handleMenuInput(root, { nav, select });
  }

  /** Каждый кадр: меню повторяет положение и масштаб холста. */
  layout(canvasRect) {
    // Раздел «Достижения» обновляется, пока открыт: новые карточки и прогресс видны сразу.
    this.achievements.update();
    this.room?.layout(canvasRect);
    if (this.state === 'pause') this.#about();
    for (const el of [this.root, this.settings.root, this.achievements.root]) fitToCanvas(el, canvasRect);
  }
}
