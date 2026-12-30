// Раздел «Мультиплеер» в меню паузы (этап 14а; решение пользователя 2026-12-08: комната — из меню паузы).
//
// Слева — люди, справа — комната.
//   Вне комнаты: ник, название магазина, видимость, пароль и «Открыть комнату» — магазин уходит на сервер,
//   игрок становится Host.
//   Host: код и название комнаты, настройки доступа (меняются без закрытия, docs/03 §3), игроки с «Исключить»,
//   запросы на вход «Принять / Отклонить», «Закрыть комнату» (магазин остаётся у Host).
//   Гость: код и название комнаты, игроки, «Выйти из комнаты».
// Этап 14б: у каждого игрока — ping (деления и мс; Host видит ping игроков, docs/03 §16) или «нет связи».
// Этап 14в (S14в): название (по умолчанию «Магазин <никнейм>»), приватная по умолчанию, пароль для любой
//   комнаты, «Принимать новых игроков», исключение с причиной из списка или своей — с подтверждением.
// Этап 14г (S14г-3): комната восстанавливается сама — форма открытия показывает прежнюю видимость, а при прежнем
//   пароле — «Оставить прежний пароль» (пароль не отправляется — сервер оставит свой хеш).
// Управление как в меню паузы: стрелки / крестовина — пункт, E / A — нажать, Esc / B — назад.

import { ensureFocus, handleMenuInput } from './menu-navigation.js';
import { MAX_NICKNAME } from './main-menu.js';
import { escapeHtml as escape } from './html.js';
import { icon } from './icons.js';
import { button, message, section } from './kit.js';
import { fitToCanvas, windowHead } from './window.js';
import { KICK_REASONS, MAX_KICK_REASON, MAX_SHOP_NAME, PASSWORD_MAX, defaultShopName, pingBars } from '../net/protocol.js';

/** Мест в комнате, как на сервере. */
const MAX_PLAYERS = 8;

/** Своя причина исключения — последний вариант списка. */
const OWN_REASON = 'own';

/** Ping игрока для списка: мс, цвет — по делениям индикатора; «нет связи» — сервер его ждёт. */
function pingText(session) {
  if (session.offline) return '<span class="room-ping" data-bars="0">нет связи</span>';
  if (session.ping === null || session.ping === undefined) return '';
  return `<span class="room-ping" data-bars="${pingBars(session.ping)}">${session.ping} мс</span>`;
}

export class RoomScreen {
  /**
   * @param {HTMLElement} root  #room-screen
   * @param {{ net: import('../net/net-client.js').NetClient, game: import('../game/game.js').Game,
   *   onOpen: (nickname: string, settings: object) => Promise<{ ok: boolean, reason?: string }>,
   *   onLeave: () => void, onBack?: () => void }} options
   */
  constructor(root, { net, game, onOpen, onLeave, onBack = () => {} }) {
    this.root = root;
    this.net = net;
    this.game = game;
    this.onOpen = onOpen;
    this.onLeave = onLeave;
    this.onBack = onBack;
    this.message = '';
    /** Сообщение об удаче: показывается зелёным. */
    this.goodMessage = '';
    this.busy = false;
    this.renderedKey = '';
    /** Окно исключения: { playerId, nickname } или null. */
    this.kicking = null;
    root.addEventListener('click', (event) => {
      if (event.target.closest('[data-key="close"]')) this.back();
      else this.#onClick(event.target.closest('[data-room]'));
    });
    root.addEventListener('change', (event) => this.#onChange(event.target));
  }

  get visible() {
    return !this.root.hidden;
  }

  show() {
    this.message = '';
    this.kicking = null;
    this.root.hidden = false;
    this.renderedKey = '';
    this.update();
  }

  hide() {
    this.root.hidden = true;
  }

  back() {
    // Открыто окно исключения — «назад» его закрывает.
    if (this.kicking) {
      this.kicking = null;
      this.renderedKey = '';
      this.update();
      return;
    }
    this.onBack();
  }

  #field(name) {
    return this.root.querySelector(`[data-field="${name}"]`);
  }

  async #settings(settings, done) {
    this.busy = true;
    this.#render();
    const result = await this.net.setSettings(settings);
    this.busy = false;
    this.message = result.ok ? done : result.reason;
    this.goodMessage = result.ok ? done : '';
    this.renderedKey = '';
    this.update();
  }

  async #onClick(button) {
    if (!button || this.busy) return;
    const action = button.dataset.room;
    if (action === 'open') {
      const nickname = this.#field('nickname')?.value.trim() ?? '';
      if (!nickname) {
        this.message = 'Введите ник';
      } else {
        // Поля — до перерисовки «Подключение…».
        const typed = this.#field('password')?.value ?? '';
        const settings = {
          name: this.#field('name')?.value.trim() ?? '',
          visibility: this.#field('visibility')?.value === 'public' ? 'public' : 'private',
          // Новый пароль — задать; пусто и «Оставить прежний» — не отправлять (останется прежний); иначе — без пароля.
          password: typed || (this.#field('keep-password')?.checked ? undefined : null),
        };
        this.busy = true;
        this.message = 'Подключение…';
        this.#render();
        const result = await this.onOpen(nickname, settings);
        this.busy = false;
        this.message = result.ok ? '' : result.reason;
        // Пароль не остаётся в поле (иначе перерисовка перенесёт его в «Задать пароль» и в форму после закрытия).
        const passwordInput = this.#field('password');
        if (result.ok && passwordInput) passwordInput.value = '';
      }
    }
    if (action === 'accept' || action === 'reject') this.net.answer(button.dataset.id, action === 'accept');
    if (action === 'leave') this.onLeave();
    if (action === 'name') {
      await this.#settings({ name: this.#field('name')?.value.trim() ?? '' }, 'Название изменено');
      return;
    }
    if (action === 'password') {
      const password = this.#field('password')?.value ?? '';
      if (!password) this.message = 'Введите пароль';
      else {
        await this.#settings({ password }, 'Пароль задан');
        const input = this.#field('password');
        if (input) input.value = '';
        return;
      }
    }
    if (action === 'no-password') {
      await this.#settings({ password: null }, 'Пароль убран');
      return;
    }
    if (action === 'kick') {
      this.kicking = { playerId: button.dataset.id, nickname: button.dataset.nickname };
      this.message = '';
    }
    if (action === 'kick-cancel') this.kicking = null;
    if (action === 'kick-go' && this.kicking) {
      const choice = this.#field('kick-reason')?.value;
      const reason = choice === OWN_REASON ? this.#field('kick-text')?.value.trim() ?? '' : choice;
      this.net.kick(this.kicking.playerId, reason || KICK_REASONS[0]);
      this.kicking = null;
    }
    this.renderedKey = '';
    this.update();
  }

  /** Видимость и «Принимать новых» применяются сразу. */
  async #onChange(el) {
    if (!this.net.active || this.net.role !== 'host' || this.busy) return;
    if (el.dataset.field === 'visibility') {
      await this.#settings({ visibility: el.value === 'public' ? 'public' : 'private' }, el.value === 'public' ? 'Комната видна в списке' : 'Комната скрыта из списка');
    } else if (el.dataset.field === 'accepting') {
      await this.#settings({ accepting: el.checked }, el.checked ? 'Новые игроки могут проситься' : 'Новые игроки не принимаются');
    }
  }

  handleInput({ nav, select }) {
    handleMenuInput(this.root, { nav, select });
  }

  /** Перерисовка только при изменении. Введённый текст и фокус сохраняются (ping меняется каждую секунду). */
  update() {
    if (!this.visible) return;
    const net = this.net;
    const key = JSON.stringify([
      net.status, net.link, net.code, net.role, net.requests, net.settings,
      this.game.sessionList.map((s) => [s.id, s.nickname, s.offline, s.ping]),
      this.message, this.busy, this.kicking,
    ]);
    if (key === this.renderedKey) return;
    this.renderedKey = key;
    this.#render();
  }

  /** Поле «Кто может войти». */
  #visibilityField(visibility) {
    const option = (value, text) => `<option value="${value}" ${visibility === value ? 'selected' : ''}>${text}</option>`;
    return `<label class="ui-field"><span>Кто найдёт комнату</span>
      <select data-field="visibility">${option('private', 'Только по коду')}${option('public', 'Все в списке')}</select>
    </label>`;
  }

  #textField(label, field, max, value = '', placeholder = '') {
    return `<label class="ui-field"><span>${label}</span>
      <input type="text" data-field="${field}" maxlength="${max}" value="${escape(value)}" placeholder="${escape(placeholder)}" autocomplete="off">
    </label>`;
  }

  #openForm() {
    const net = this.net;
    const nickname = net.nickname;
    const last = net.lastRoomSettings();
    return `<div class="ui-cols">
      <div class="ui-col">
        ${section('О вас', 'person', `
          ${this.#textField('Ваш ник', 'nickname', MAX_NICKNAME, nickname)}
          ${this.#textField('Название магазина', 'name', MAX_SHOP_NAME, this.game.shopName ?? '', defaultShopName(nickname || '…'))}`)}
        <p class="ui-note">${icon('people')}<span>Позовите до ${MAX_PLAYERS - 1} друзей в свой магазин. Каждого впускаете вы</span></p>
      </div>
      <div class="ui-col">
        ${section('Вход', 'lock', `
          ${this.#visibilityField(last?.visibility ?? 'private')}
          ${this.#textField(last?.hasPassword ? 'Новый пароль, если нужен' : 'Пароль, если нужен', 'password', PASSWORD_MAX)}
          ${last?.hasPassword ? '<label class="ui-check"><input type="checkbox" data-field="keep-password" checked><span>Оставить прежний пароль</span></label>' : ''}`)}
        ${button('Открыть комнату', { room: 'open' }, { kind: 'primary big', iconName: 'people', disabled: this.busy })}
      </div>
    </div>`;
  }

  #kickForm() {
    const { nickname } = this.kicking;
    return `<div class="room-dialog">${section(`Исключить: ${nickname}?`, 'exit', `
      <p>Пока комната открыта, вернуться не получится</p>
      <label class="ui-field"><span>Причина</span>
        <select data-field="kick-reason">
          ${KICK_REASONS.map((r) => `<option value="${escape(r)}">${escape(r)}</option>`).join('')}
          <option value="${OWN_REASON}">Своя причина…</option>
        </select>
      </label>
      ${this.#textField('Своя причина', 'kick-text', MAX_KICK_REASON)}
      <div class="ui-actions even">
        ${button('Отмена', { room: 'kick-cancel' })}
        ${button('Исключить', { room: 'kick-go' }, { kind: 'danger', iconName: 'exit' })}
      </div>`)}</div>`;
  }

  #playersHtml(host) {
    const net = this.net;
    const list = this.game.sessionList.map((p, i) => `<div class="ui-row">
        ${icon(i === 0 ? 'star' : 'person')}
        <div class="ui-row-text"><span class="ui-row-title">${escape(p.nickname)}</span><span class="ui-dim">${[i === 0 ? 'хозяин' : 'гость', p.id === net.playerId ? 'это вы' : ''].filter(Boolean).join(', ')}</span></div>
        <div class="ui-row-aside">${pingText(p)}${host && p.id !== net.playerId ? button('', { room: 'kick', id: p.id, nickname: p.nickname }, { iconName: 'exit', kind: 'small', label: `Исключить: ${p.nickname}` }) : ''}</div>
      </div>`).join('');
    return section('Игроки', 'people', list, { aside: `${this.game.sessionList.length} из ${MAX_PLAYERS}` });
  }

  #requestsHtml() {
    if (this.net.requests.length === 0) return '';
    return section('Просятся войти', 'bell', this.net.requests.map((r) => `<div class="ui-row">
        <div class="ui-row-text"><span class="ui-row-title">${escape(r.nickname)}</span></div>
        <div class="ui-row-aside">
          ${button('Нет', { room: 'reject', id: r.requestId }, { kind: 'small', label: `Не впускать: ${r.nickname}` })}
          ${button('Впустить', { room: 'accept', id: r.requestId }, { kind: 'small primary', label: `Впустить: ${r.nickname}` })}
        </div>
      </div>`).join(''), { className: 'asking' });
  }

  #roomView() {
    const net = this.net;
    const host = net.role === 'host';
    const s = net.settings;
    const code = section(s?.name ?? 'Комната', s?.hasPassword ? 'lock' : 'shelf', `<p class="room-code"><span class="ui-dim">Код для друзей</span><b>${escape(net.code)}</b></p>`);
    const access = host && s
      ? section('Вход', 'key', `
        ${this.#visibilityField(s.visibility)}
        <label class="ui-check"><input type="checkbox" data-field="accepting" ${s.accepting ? 'checked' : ''}><span>Пускать новых игроков</span></label>
        <div class="ui-inline">${this.#textField(s.hasPassword ? 'Новый пароль' : 'Пароль', 'password', PASSWORD_MAX)}${button('Задать', { room: 'password' })}</div>
        ${s.hasPassword ? button('Убрать пароль', { room: 'no-password' }) : ''}`)
      + section('Название', 'tag', `<div class="ui-inline">${this.#textField('Как называется магазин', 'name', MAX_SHOP_NAME, s.customName ?? '', s.name)}${button('Сохранить', { room: 'name' })}</div>`)
      : '';
    return `<div class="ui-cols">
      <div class="ui-col">${host ? this.#requestsHtml() : ''}${code}${this.#playersHtml(host)}</div>
      <div class="ui-col">${access}
        ${button(host ? 'Закрыть комнату' : 'Выйти из комнаты', { room: 'leave' }, { iconName: 'exit', kind: 'danger' })}</div>
    </div>`;
  }

  #render() {
    const net = this.net;
    let body;
    if (!net.active) body = this.#openForm();
    else if (this.kicking && net.role === 'host') body = this.#kickForm();
    else body = this.#roomView();
    // Перерисовка не должна стирать то, что игрок печатает или выбрал (причина исключения), и сбивать фокус.
    const typed = new Map([...this.root.querySelectorAll('input[type="text"][data-field], select[data-field]')].map((el) => [el.dataset.field, el.value]));
    // «Оставить прежний пароль» — выбор игрока, тоже не сбрасывается («Принимать новых» — от сервера).
    const keep = this.#field('keep-password')?.checked;
    const active = document.activeElement;
    const focusedRoom = active?.dataset?.room;
    const focusedId = active?.dataset?.id;
    const focusedField = active?.dataset?.field;
    const scroll = this.root.querySelector('.win-body')?.scrollTop ?? 0;
    this.root.innerHTML = `
      <div class="win floating fit">
        ${windowHead('Мультиплеер', 'people')}
        <div class="win-body" data-pane="room">${message(this.message, this.message === this.goodMessage)}${body}</div>
      </div>`;
    this.root.querySelector('.win-body').scrollTop = scroll;
    for (const [field, value] of typed) {
      const el = this.#field(field);
      if (el && (el.type === 'text' || el.tagName === 'SELECT')) el.value = value;
    }
    const keepBox = this.#field('keep-password');
    if (keepBox && keep !== undefined) keepBox.checked = keep;
    const again = (focusedField && this.#field(focusedField))
      || (focusedRoom && this.root.querySelector(`[data-room="${focusedRoom}"]${focusedId ? `[data-id="${CSS.escape(focusedId)}"]` : ''}:not(:disabled)`));
    if (again) again.focus({ preventScroll: true });
    else ensureFocus(this.root);
  }

  layout(canvasRect) {
    this.update();
    fitToCanvas(this.root, canvasRect);
  }
}
