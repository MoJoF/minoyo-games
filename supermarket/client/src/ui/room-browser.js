// Экран «Найти комнату» (этап 14в; docs/03 §4, решение пользователя S14в-4): открывается из главного меню.
//   Слева — ник и поиск, справа — список публичных комнат, которые принимают новых игроков: название, Host, игроки N/8, день, замок.
//   Поиск по названию и Host, «Есть свободные места», сортировка по игрокам или дню; обновление раз в 5 с
//   (ВРЕМЕННО) и кнопкой «Обновить». Комната с замком — сначала пароль; дальше — как «Присоединиться»
//   (ждать, пока Host подтвердит вход).
// Список приходит по отдельному соединению без входа (NetClient.listRooms), пока экран открыт.
// Управление как в меню: стрелки / крестовина — пункт, E / A — нажать, Esc / B — назад.

import { ensureFocus, handleMenuInput } from './menu-navigation.js';
import { MAX_NICKNAME } from './main-menu.js';
import { escapeHtml as escape } from './html.js';
import { icon } from './icons.js';
import { button, section } from './kit.js';
import { fitToCanvas, windowHead } from './window.js';
import { PASSWORD_MAX, ROOM_LIST_INTERVAL_SECONDS, ROOM_LIST_REFRESH_SECONDS } from '../net/protocol.js';

/** Пауза перед поиском после ввода в поле. ВРЕМЕННО. */
const SEARCH_DELAY_MS = 300;

export class RoomBrowser {
  /**
   * @param {HTMLElement} root  #room-browser
   * @param {{ net: import('../net/net-client.js').NetClient, onJoin: (nickname: string, code: string, password: string) => void,
   *   onBack: () => void }} options
   */
  constructor(root, { net, onJoin, onBack }) {
    this.root = root;
    this.net = net;
    this.onJoin = onJoin;
    this.onBack = onBack;
    this.rooms = [];
    this.message = '';
    /** Ввод пароля для комнаты с замком: строка списка или null. */
    this.asking = null;
    this.timer = null;
    this.searchTimer = null;
    this.loading = false;
    root.addEventListener('click', (event) => {
      if (event.target.closest('[data-key="close"]')) this.back();
      else this.#onClick(event.target.closest('[data-browse]'));
    });
    root.addEventListener('input', (event) => {
      if (event.target.dataset.field !== 'query') return;
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.refresh(), SEARCH_DELAY_MS);
    });
    root.addEventListener('change', (event) => {
      if (event.target.dataset.field === 'free' || event.target.dataset.field === 'sort') this.refresh();
    });
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open() {
    this.root.hidden = false;
    this.asking = null;
    this.message = '';
    this.rooms = [];
    this.#renderAll();
    this.refresh();
    this.timer = setInterval(() => {
      if (!this.asking) this.refresh();
    }, ROOM_LIST_REFRESH_SECONDS * 1000);
  }

  close() {
    this.root.hidden = true;
    clearInterval(this.timer);
    clearTimeout(this.searchTimer);
    this.timer = null;
    this.net.closeList();
    document.activeElement?.blur?.();
  }

  #field(name) {
    return this.root.querySelector(`[data-field="${name}"]`);
  }

  /** Запросить список с текущими поиском и фильтрами. */
  async refresh() {
    if (!this.isOpen) return;
    if (this.loading) {
      this.again = true;
      return;
    }
    this.loading = true;
    const result = await this.net.listRooms({
      query: this.#field('query')?.value ?? '',
      freeOnly: Boolean(this.#field('free')?.checked),
      sort: this.#field('sort')?.value === 'day' ? 'day' : 'players',
    });
    this.loading = false;
    if (!this.isOpen) return;
    if (result.ok) {
      this.rooms = result.rooms;
      this.message = this.rooms.length === 0 ? 'Открытых комнат сейчас нет' : '';
    } else if (result.busy) {
      // Сервер отвечает не чаще раза в секунду: повторить чуть позже.
      setTimeout(() => this.refresh(), ROOM_LIST_INTERVAL_SECONDS * 1000);
      return;
    } else {
      this.rooms = [];
      this.message = result.reason;
    }
    this.#renderList();
    if (this.again) {
      this.again = false;
      this.refresh();
    }
  }

  #onClick(button) {
    if (!button) return;
    const action = button.dataset.browse;
    if (action === 'refresh') this.refresh();
    else if (action === 'room') {
      const room = this.rooms.find((r) => r.code === button.dataset.code);
      if (!room) return;
      const nickname = this.#nickname();
      if (!nickname) return;
      if (room.locked) {
        this.asking = room;
        this.#renderAll('password');
      } else {
        this.#join(nickname, room.code, '');
      }
    } else if (action === 'password-go' && this.asking) {
      const password = this.#field('password')?.value ?? '';
      if (!password) {
        this.message = 'Введите пароль';
        this.#renderMessage();
        return;
      }
      this.#join(this.nickname, this.asking.code, password);
    } else if (action === 'password-back') {
      this.asking = null;
      this.#renderAll();
    }
  }

  #nickname() {
    const nickname = this.#field('nickname')?.value.trim() ?? this.nickname ?? '';
    if (!nickname) {
      this.message = 'Введите ник';
      this.#renderMessage();
      this.#field('nickname')?.focus({ preventScroll: true });
      return '';
    }
    this.nickname = nickname;
    return nickname;
  }

  #join(nickname, code, password) {
    this.close();
    this.onJoin(nickname, code, password);
  }

  back() {
    if (this.asking) {
      this.asking = null;
      this.#renderAll();
      return;
    }
    this.close();
    this.onBack();
  }

  handleInput({ nav, select, back }) {
    if (back) {
      this.back();
      return;
    }
    handleMenuInput(this.root, { nav, select });
  }

  /** Весь экран: поля, список, сообщение. Поля перерисовываются только здесь — ввод не теряется. */
  #renderAll(focus = null) {
    this.#keepFilters();
    const body = this.asking
      ? `<div class="room-dialog">${section(this.asking.name, 'lock', `
          <label class="ui-field"><span>Пароль комнаты</span>
            <input type="text" data-field="password" maxlength="${PASSWORD_MAX}" autocomplete="off">
          </label>
          <div class="ui-actions even">
            ${button('К списку', { browse: 'password-back' }, { iconName: 'back' })}
            ${button('Войти', { browse: 'password-go' }, { kind: 'primary', iconName: 'key' })}
          </div>`)}<p class="ui-message" role="status"></p></div>`
      : `<div class="browser-layout">
          <div class="ui-col">
            ${section('О вас', 'person', `<label class="ui-field"><span>Ваш ник</span>
              <input type="text" data-field="nickname" maxlength="${MAX_NICKNAME}" value="${escape(this.nickname ?? this.net.nickname)}" autocomplete="off"></label>`)}
            ${section('Поиск', 'search', `
              <label class="ui-field"><span>Магазин или хозяин</span>
                <input type="text" data-field="query" maxlength="40" value="${escape(this.query ?? '')}" autocomplete="off"></label>
              <label class="ui-field"><span>Сначала</span>
                <select data-field="sort">
                  <option value="players" ${this.sort !== 'day' ? 'selected' : ''}>Где больше людей</option>
                  <option value="day" ${this.sort === 'day' ? 'selected' : ''}>Где больше дней</option>
                </select></label>
              <label class="ui-check"><input type="checkbox" data-field="free" ${this.free ? 'checked' : ''}><span>Есть места</span></label>`)}
          </div>
          ${section('Комнаты', 'shelf', '<p class="ui-message" role="status"></p><div class="browser-list" data-pane="rooms"></div>', {
            className: 'browser-rooms',
            aside: button('Обновить', { browse: 'refresh' }, { iconName: 'refresh', kind: 'small' }),
          })}
        </div>`;
    this.root.innerHTML = `
      <div class="win floating">
        ${windowHead('Найти комнату', 'search')}
        <div class="win-body">${body}</div>
      </div>`;
    this.#renderList();
    this.#renderMessage();
    const target = focus && this.#field(focus);
    if (target) target.focus({ preventScroll: true });
    else ensureFocus(this.root);
  }

  /** Запомнить поиск и фильтры: экран пароля их стирает, а после «Назад к списку» они нужны снова. */
  #keepFilters() {
    const query = this.#field('query');
    if (!query) return;
    this.query = query.value;
    this.free = Boolean(this.#field('free')?.checked);
    this.sort = this.#field('sort')?.value;
    this.nickname = this.#field('nickname')?.value.trim() || this.nickname;
  }

  #renderList() {
    const list = this.root.querySelector('.browser-list');
    if (!list) return;
    const focusedCode = document.activeElement?.dataset?.browse === 'room' ? document.activeElement.dataset.code : null;
    list.innerHTML = this.rooms.map((r) => {
      const full = r.players >= r.max;
      return `<button type="button" class="room-row" data-browse="room" data-code="${escape(r.code)}" ${full ? 'disabled' : ''}>
        ${icon(r.locked ? 'lock' : 'shelf')}
        <span class="ui-row-text"><span>${escape(r.name)}</span><span class="ui-dim">${escape(r.host)}, день ${r.day}</span></span>
        <b class="${full ? 'bad' : 'good'}">${icon('person')}${r.players}/${r.max}</b>
      </button>`;
    }).join('');
    if (focusedCode) list.querySelector(`[data-code="${CSS.escape(focusedCode)}"]`)?.focus({ preventScroll: true });
    this.#renderMessage();
  }

  #renderMessage() {
    const note = this.root.querySelector('.ui-message');
    if (!note) return;
    note.textContent = this.message;
    note.hidden = !this.message;
  }

  layout(canvasRect) {
    fitToCanvas(this.root, canvasRect);
  }
}
