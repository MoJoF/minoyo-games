// Главное меню (этап 13; решения пользователя 2026-12-07, S13): открывается при запуске игры и по
// «Выйти из супермаркета». Три карточки:
//   «Мой магазин» — «Продолжить» (есть сохранение), «Новый магазин» и «Удалить» (с подтверждением: вместе с
//     достижениями и статистикой, docs/12 §8);
//   «Играть вместе» — «За одним экраном» (couch-screen.js), «Найти комнату» (room-browser.js, S14в-4) и «Войти по коду» (этап 14а): ник, код, пароль,
//     потом ждать, пока Host подтвердит вход;
//   «Ещё» — настройки и карта памяти (магазин картинкой на другое устройство, card-window.js).
// Сверху — срочное: «Вернуться в комнату» (этап 14б, S14б-5), пока сервер ждёт игрока, и новая версия игры.
// Исключённый из комнаты видит окно «Вас исключили из комнаты» с причиной (docs/09 §11).
// Управление как в меню паузы: стрелки / крестовина — пункт, E / A — нажать, Esc / B — «Нет» в подтверждении.

import { formatMoney } from '../rendering/hud.js';
import { ensureFocus, handleMenuInput } from './menu-navigation.js';
import { PASSWORD_MAX } from '../net/protocol.js';
import { escapeHtml as escape } from './html.js';
import { button, message, section, stat, stats } from './kit.js';
import { fitToCanvas } from './window.js';
import { TEXT } from '../texts.js';

/** Длина никнейма, как на сервере (server/supermarket/src/wire.rs). ВРЕМЕННО. */
export const MAX_NICKNAME = 16;

export class MainMenu {
  /**
   * @param {HTMLElement} root  #main-menu
   * @param {{ summary: () => ({ day: number|null, balanceCents: number|null, defeat: boolean } | null),
   *   onContinue: () => { ok: boolean, reason?: string }, onNew: () => void, onDelete: () => void }} actions
   */
  constructor(root, { summary, onContinue, onNew, onDelete, onJoin = null, onCancelJoin = () => {}, nickname = () => '', resumable = () => null, onResume = null, onFind = null, onCouch = null, onSettings = () => {}, card = null, updateReady = () => false, onUpdate = () => {}, version = '' }) {
    this.root = root;
    /** Окно «Карта памяти» (режим 'card'): { root, open } или null. */
    this.card = card;
    /** Новая версия игры скачана (этап 17а, S17а-1а): сверху — «Есть новая версия» и «Обновить». */
    this.updateReady = updateReady;
    this.onUpdate = onUpdate;
    /** Версия игры в правом нижнем углу (этап 17б, S17б-3а): 8 знаков версии сборки, при разработке — «dev». */
    this.version = version;
    this.onFind = onFind;
    /** «За одним экраном»: выбор игроков (couch-screen.js). */
    this.onCouch = onCouch;
    this.onSettings = onSettings;
    /** Причина исключения для окна «Вас исключили» (режим 'kicked'). */
    this.kickReason = '';
    this.resumable = resumable;
    this.onResume = onResume;
    /** Код комнаты, кнопка которой сейчас нарисована (перерисовка, когда ожидание сервера кончилось). */
    this.resumeShown = null;
    this.onJoin = onJoin;
    this.onCancelJoin = onCancelJoin;
    this.nickname = nickname;
    /** 'menu' | 'join' (ввод никнейма и кода) | 'waiting' (ждём решения Host) | 'resuming' (возвращаемся в комнату)
     *  | 'kicked' (окно «Вас исключили») | 'card' (карта памяти). */
    this.mode = 'menu';
    this.summary = summary;
    this.onContinue = onContinue;
    this.onNew = onNew;
    this.onDelete = onDelete;
    /** null | 'new' | 'delete' — ждём подтверждения. */
    this.confirm = null;
    this.message = '';
    this.good = false;
    root.addEventListener('click', (event) => this.#onClick(event.target.closest('[data-main]')?.dataset.main));
  }

  get isOpen() {
    return !this.root.hidden;
  }

  /** @param {string} [text]  сообщение сверху @param {boolean} [good]  хорошая новость или нет */
  show(text = '', good = false) {
    this.confirm = null;
    this.mode = 'menu';
    this.message = text;
    this.good = good;
    this.root.hidden = false;
    this.render();
  }

  hide() {
    this.root.hidden = true;
    document.activeElement?.blur?.();
  }

  /** Большое окно «Вас исключили из комнаты» с причиной (docs/09 §11, ERROR_HANDLING §10.3). */
  showKicked(reason) {
    this.confirm = null;
    this.mode = 'kicked';
    this.kickReason = reason;
    this.message = '';
    this.root.hidden = false;
    this.render('kicked-ok');
  }

  async #join() {
    const nickname = this.root.querySelector('[data-field="nickname"]')?.value.trim() ?? '';
    const code = this.root.querySelector('[data-field="code"]')?.value.trim() ?? '';
    const password = this.root.querySelector('[data-field="password"]')?.value ?? '';
    if (!nickname || !code) {
      this.message = 'Введите никнейм и код комнаты';
      this.render();
      return;
    }
    await this.startJoin(nickname, code, password);
  }

  /**
   * Запрос на вход (из «Присоединиться» и «Найти комнату»): ждать решения Host; отказ — снова ввод кода.
   * @returns {Promise<void>}
   */
  async startJoin(nickname, code, password = '') {
    this.root.hidden = false;
    this.confirm = null;
    this.joinCode = code;
    this.mode = 'waiting';
    this.message = '';
    this.render('cancel-join');
    const result = await this.onJoin(nickname, code, password);
    if (this.mode !== 'waiting') return; // игрок отменил ожидание
    if (result.ok) this.hide();
    else {
      this.mode = 'join';
      this.message = result.reason;
      this.render();
    }
  }

  async #resume() {
    this.mode = 'resuming';
    this.message = '';
    this.render();
    const result = await this.onResume();
    if (this.mode !== 'resuming') return;
    this.mode = 'menu';
    if (result.ok) this.hide();
    else {
      this.message = result.reason;
      this.render();
    }
  }

  #onClick(action) {
    if (!action) return;
    this.good = false;
    if (action === 'update') {
      this.onUpdate();
    } else if (action === 'resume') {
      this.#resume();
    } else if (action === 'find') {
      this.onFind?.();
    } else if (action === 'couch') {
      this.onCouch?.();
    } else if (action === 'settings') {
      this.onSettings();
    } else if (action === 'kicked-ok') {
      this.mode = 'menu';
      this.render();
    } else if (action === 'join') {
      this.mode = 'join';
      this.message = '';
      this.render();
    } else if (action === 'card') {
      this.mode = 'card';
      this.message = '';
      this.render();
      this.card.open();
    } else if (action === 'card-back') {
      this.mode = 'menu';
      this.render('card');
    } else if (action === 'join-go') {
      this.#join();
    } else if (action === 'join-back') {
      this.mode = 'menu';
      this.message = '';
      this.render('join');
    } else if (action === 'cancel-join') {
      this.mode = 'join';
      this.onCancelJoin();
      this.message = 'Ожидание отменено';
      this.render();
    } else if (action === 'continue') {
      const result = this.onContinue();
      if (result.ok) this.hide();
      else {
        this.message = result.reason;
        this.render();
      }
    } else if (action === 'new') {
      if (this.summary()) {
        this.confirm = 'new';
        this.render('no');
      } else {
        this.onNew();
      }
    } else if (action === 'delete') {
      this.confirm = 'delete';
      this.render('no');
    } else if (action === 'yes') {
      const what = this.confirm;
      this.confirm = null;
      if (what === 'new') {
        this.render('new');
        this.onNew();
      } else if (what === 'delete') {
        this.onDelete();
        this.message = 'Магазин удалён';
        this.good = true;
        this.render();
      }
    } else if (action === 'no') {
      const what = this.confirm;
      this.confirm = null;
      this.render(what);
    }
  }

  /** Ввод на шаг симуляции, пока меню открыто: назад — отменяет подтверждение. */
  handleInput({ nav, select, back }) {
    if (back && this.confirm) {
      this.#onClick('no');
      return;
    }
    if (back && this.mode !== 'menu') {
      this.#onClick(this.mode === 'waiting' ? 'cancel-join' : this.mode === 'card' ? 'card-back' : 'join-back');
      return;
    }
    handleMenuInput(this.root, { nav, select });
  }

  render(focusAction = null) {
    const html = this.mode === 'menu' && !this.confirm ? this.#homeHtml() : this.#dialogHtml();
    this.root.innerHTML = `${html}${this.version ? `<p class="main-menu-version">Версия ${escape(this.version)}</p>` : ''}`;
    if (this.mode === 'card') this.root.querySelector('.menu-head').after(this.card.root);
    const target = focusAction && this.root.querySelector(`[data-main="${focusAction}"]`);
    if (target) target.focus({ preventScroll: true });
    else ensureFocus(this.root);
  }

  /** Срочное сверху: вернуться в комнату, обновить игру. */
  #bannersHtml() {
    const room = this.onResume ? this.resumable() : null;
    this.resumeShown = room?.code ?? null;
    const banner = (text, action, name, iconName) => `<div class="main-banner"><span>${text}</span>${button(name, { main: action }, { kind: 'primary', iconName })}</div>`;
    return `${room ? banner(`Комната ${escape(room.code)} ждёт вас`, 'resume', 'Вернуться', 'people') : ''}
      ${this.updateReady() ? banner('Есть новая версия игры', 'update', 'Обновить', 'refresh') : ''}`;
  }

  #homeHtml() {
    const save = this.summary();
    const shop = save
      ? `${stats(stat('День', save.day ?? '?'), stat('Деньги', save.balanceCents === null ? '?' : formatMoney(save.balanceCents), 'gold'))}
        ${save.defeat ? '<p class="bad">Магазин закрылся: деньги кончились</p>' : ''}
        ${button('Продолжить', { main: 'continue' }, { kind: 'primary big', iconName: 'play' })}
        <div class="ui-actions even">
          ${button('Новый магазин', { main: 'new' })}
          ${button('Удалить', { main: 'delete' })}
        </div>`
      : `<p class="ui-dim">Откройте свой первый супермаркет</p>
        ${button('Новый магазин', { main: 'new' }, { kind: 'primary big', iconName: 'play' })}`;
    const together = `
      ${this.onCouch ? button(TEXT.couch.title, { main: 'couch' }, { iconName: 'screen' }) : ''}
      ${this.onFind ? button('Найти комнату', { main: 'find' }, { iconName: 'search' }) : ''}
      ${this.onJoin ? button('Войти по коду', { main: 'join' }, { iconName: 'key' }) : ''}
      <p class="ui-dim">Чтобы позвать друзей к себе, откройте комнату в паузе своего магазина</p>`;
    const more = `<div class="ui-actions even">
      ${button('Настройки', { main: 'settings' }, { iconName: 'gear' })}
      ${this.card ? button('Карта памяти', { main: 'card' }, { iconName: 'card' }) : ''}
    </div>`;
    return `<div class="main-home">
      <h1 class="main-title">Supermarket <b>Paradise</b></h1>
      ${this.#bannersHtml()}
      ${message(this.message, this.good)}
      <div class="ui-cols">
        <div class="ui-col">${section('Мой магазин', 'shelf', shop)}</div>
        <div class="ui-col">
          ${this.onCouch || this.onFind || this.onJoin ? section('Играть вместе', 'people', together) : ''}
          ${section('Ещё', 'star', more)}
        </div>
      </div>
    </div>`;
  }

  /** Окно с одним вопросом или формой поверх пустого фона. */
  #dialogHtml() {
    const pair = (no, yes) => `<div class="ui-actions even">${no}${yes}</div>`;
    let title = 'Войти по коду';
    let body;
    if (this.confirm) {
      const fresh = this.confirm === 'new';
      title = fresh ? 'Начать новый магазин?' : 'Удалить магазин?';
      body = `<p class="menu-text">${fresh ? 'Прежний магазин исчезнет' : 'Магазин исчезнет'} навсегда вместе с достижениями</p>
        ${pair(button('Нет', { main: 'no' }), button(fresh ? 'Начать новый' : 'Удалить', { main: 'yes' }, { kind: 'danger' }))}`;
    } else if (this.mode === 'join') {
      body = `
        <label class="ui-field"><span>Ваш ник</span>
          <input type="text" data-field="nickname" maxlength="${MAX_NICKNAME}" value="${escape(this.nickname())}" autocomplete="off">
        </label>
        <label class="ui-field"><span>Код комнаты</span>
          <input type="text" class="code" data-field="code" maxlength="6" autocomplete="off" autocapitalize="characters" value="${escape(this.joinCode ?? '')}">
        </label>
        <label class="ui-field"><span>Пароль, если есть</span>
          <input type="text" data-field="password" maxlength="${PASSWORD_MAX}" autocomplete="off">
        </label>
        ${pair(button('Назад', { main: 'join-back' }, { iconName: 'back' }), button('Войти', { main: 'join-go' }, { kind: 'primary', iconName: 'key' }))}`;
    } else if (this.mode === 'card') {
      title = 'Карта памяти';
      body = button('Назад', { main: 'card-back' }, { iconName: 'back' });
    } else if (this.mode === 'kicked') {
      title = 'Вас исключили из комнаты';
      body = `<p class="menu-text">Причина: ${escape(this.kickReason)}</p>${button('Понятно', { main: 'kicked-ok' }, { kind: 'primary' })}`;
    } else if (this.mode === 'resuming') {
      title = 'Возвращаемся в комнату…';
      body = '';
    } else {
      title = 'Стучимся в комнату…';
      body = `<p class="menu-text">Хозяин магазина должен вас впустить</p>${button('Отмена', { main: 'cancel-join' })}`;
    }
    return `<div class="menu-panel dialog${this.mode === 'card' ? ' card-panel' : ''}">
      <header class="menu-head"><p class="menu-title${this.mode === 'kicked' ? ' bad' : ''}">${title}</p></header>
      ${body}
      ${message(this.message)}
    </div>`;
  }

  /** Каждый кадр: меню повторяет положение и масштаб холста. */
  layout(canvasRect) {
    // Сервер перестал ждать — кнопка «Вернуться в комнату» исчезает.
    if (this.isOpen && this.mode === 'menu' && !this.confirm && this.onResume && (this.resumable()?.code ?? null) !== this.resumeShown) this.render();
    fitToCanvas(this.root, canvasRect);
  }
}
