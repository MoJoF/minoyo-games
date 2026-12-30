// Экран настроек (docs/10; этап 12а). Открываются из меню паузы и полностью его заменяют;
// Esc / X / кнопка «назад» геймпада — возврат к паузе (docs/09 §7).
//
// Разделы (решения пользователя 2026-12-07, S12а):
//   Графика    — качество (пресет: Низкие / Средние / Высокие / Своя), тени, декор, снег и дождь; ограничение FPS
//                и счётчик; вспышки; сброс графики (этап 15в). «Тряска экрана» не показывается: её в игре нет.
//   Звук       — музыка / эффекты / интерфейс: громкость и выключатель (audio/).
//   Клавиатура — просмотр (раскладка фиксирована, docs/10 §7); Геймпад — назначение кнопок;
//   Касание    — «Настроить расположение» кнопок, только на сенсорном экране.
// Открывается и из главного меню (show с onBack): расстановки кнопок там нет — нужен магазин под ними.
// Изменения применяются и сохраняются сразу (onChange).

import { FPS_LIMITS } from '../core/config.js';
import { FLASH_MODES, GAMEPAD_ACTIONS, SOUND_CHANNELS, DEFAULT_GAMEPAD_BINDINGS, PAD_LABELS, rebind, resetGraphics } from '../settings/settings-store.js';
import { GRAPHICS_PRESETS, PRESET_TEXT, applyPreset, matchPreset } from '../settings/graphics-presets.js';
import { MENU_BUTTONS, padButtonName } from '../input/gamepad.js';
import { TEXT } from '../texts.js';
import { escapeHtml as escape } from './html.js';
import { icon } from './icons.js';
import { button, message, render, section } from './kit.js';
import { closeMenuPicker, ensureFocus, handleMenuInput } from './menu-navigation.js';
import { navIds, nextId, windowHead, windowNav } from './window.js';

/** Разделы; «Касание» — только на сенсорном экране в магазине. */
function groups(touch) {
  return [
    { title: 'Игра', items: [['graphics', 'Графика', 'screen'], ['sound', 'Звук', 'sound']] },
    { title: 'Управление', items: [['keyboard', 'Клавиатура', 'keyboard'], ['gamepad', 'Геймпад', 'gamepad'], ...(touch ? [['touch', 'Касание', 'hand']] : [])] },
  ];
}

const FPS_TEXT = (limit) => (limit === null ? 'Без ограничения' : String(limit));
const FLASH_TEXT = { normal: 'Обычно', reduced: 'Уменьшить', off: 'Выкл' };
const SOUND_TEXT = {
  music: ['Музыка', 'music', 'Играет в магазине'],
  sfx: ['Звуки магазина', 'cart', 'Касса, товары, тревога'],
  ui: ['Звуки меню', 'chat', 'Кнопки, уведомления, чат'],
};
const ACTION_TEXT = {
  interact: 'Взять, поставить',
  drop: 'Бросить',
  take: 'Забрать с полки',
  undo: 'Отменить',
  redo: 'Повторить',
  pause: 'Пауза',
};
/** Знаки кнопок PlayStation → значки. */
const PAD_SIGNS = { '×': 'cross', '○': 'circle', '□': 'square', '△': 'triangle' };
/** Действия геймпада по назначению. */
const PAD_SECTIONS = [
  ['В магазине', 'shelf', ['interact', 'drop', 'take', 'pause']],
  ['Строительство', 'hammer', ['undo', 'redo']],
];

/** Клавиатура фиксирована (docs/10 §7): только просмотр. */
const KEYBOARD_SECTIONS = [
  ['В магазине', 'shelf', [
    ['Ходить', 'W A S D или стрелки'],
    ['Взять, поставить', 'E'],
    ['Бросить', 'Q'],
    ['Забрать с полки', 'держать R'],
    ['Выбрать другой предмет', 'колесо мыши'],
  ]],
  ['Меню', 'screen', [
    ['Выбрать пункт', 'стрелки'],
    ['Нажать', 'E'],
    ['Соседний раздел', 'Z и X'],
    ['Назад, пауза', 'Esc'],
  ]],
  ['Строительство', 'hammer', [
    ['Отменить', 'Z'],
    ['Повторить', 'X'],
  ]],
  ['В комнате', 'people', [
    ['Чат', 'Enter'],
    ['Быстрые фразы', '1–5'],
  ]],
];

const onOff = (value) => (value ? 'Вкл' : 'Выкл');

/** Кнопки на экране: спрайт (main.css, .touch-pic) и что он делает. */
const TOUCH_LIST = [
  ['interact', 'Взять, поставить'],
  ['take', 'Забрать с полки'],
  ['drop', 'Бросить'],
  ['next', 'Выбрать другой предмет'],
];

export class SettingsScreen {
  /**
   * @param {HTMLElement} root  #settings-screen
   * @param {object} options
   * @param {ReturnType<import('../settings/settings-store.js').defaultSettings>} options.settings
   * @param {(profile: 'general' | 'gamepad' | 'touch') => void} options.onChange  применить и сохранить
   * @param {() => void} options.onBack
   * @param {() => void} options.onEditTouch  «Настроить расположение»
   * @param {() => boolean} options.isTouch  есть ли сенсорное управление
   * @param {() => string} options.padKind  семейство геймпада для названий кнопок
   * @param {'low' | 'medium' | 'high'} [options.autoPreset]  автоподбор этого устройства: к нему ведёт «Сбросить графику»
   */
  constructor(root, { settings, onChange, onBack, onEditTouch, isTouch, padKind, autoPreset = 'high' }) {
    this.autoPreset = autoPreset;
    this.root = root;
    this.settings = settings;
    this.onChange = onChange;
    this.onBack = onBack;
    this.onEditTouch = onEditTouch;
    this.isTouch = isTouch;
    this.padKind = padKind;
    this.tab = 'graphics';
    /** Действие геймпада, для которого ждём кнопку. */
    this.capturing = null;
    this.confirmReset = false;
    this.message = '';
    root.addEventListener('click', (event) => this.#onClick(event));
    root.addEventListener('input', (event) => this.#onInput(event));
    root.addEventListener('menu-cycle', (event) => this.#cycle(event.target.closest('[data-key]')?.dataset.key, event.detail));
  }

  get visible() {
    return !this.root.hidden;
  }

  /** @param {{ onBack?: () => void }} [options]  onBack — открыты не из паузы: куда вернуться */
  show({ onBack = null } = {}) {
    this.leave = onBack;
    this.tab = 'graphics';
    this.capturing = null;
    this.confirmReset = false;
    this.message = '';
    this.root.hidden = false;
    this.render();
  }

  hide() {
    this.capturing = null;
    this.root.hidden = true;
  }

  /** Назад: сначала отменяет ожидание кнопки или подтверждение сброса, потом — к паузе. */
  back() {
    if (this.capturing) {
      this.capturing = null;
      this.message = 'Отменено';
      this.render(`pad:${GAMEPAD_ACTIONS[0]}`);
      return;
    }
    if (this.confirmReset) {
      this.confirmReset = false;
      this.render('reset');
      return;
    }
    if (this.leave) {
      this.hide();
      this.leave();
    } else {
      this.onBack();
    }
  }

  /** Ввод на шаг симуляции; padPresses — новые кнопки геймпада, tab — соседний раздел. */
  handleInput({ nav, select, back, tab, padPresses }) {
    // Взяли другой геймпад — названия кнопок сразу его.
    if (this.tab === 'gamepad' && this.shownKind !== this.padKind()) this.render(this.root.querySelector(':focus')?.dataset.key);
    // Ожидание кнопки геймпада: любая новая кнопка назначается, остальной ввод геймпада не действует.
    if (this.capturing) {
      if (!padPresses.some((index) => this.padPressed(index)) && back) this.back();
      return;
    }
    // Открытый выпадающий список закрывается первым.
    if (back && closeMenuPicker()) return;
    if (back) this.back();
    else if (tab !== 0) this.switchTab(tab);
    else handleMenuInput(this.root, { nav, select });
  }

  get #groups() {
    return groups(this.isTouch() && !this.leave);
  }

  /** Соседний раздел по кругу (LB / RB, L1 / R1); фокус — на первый пункт. */
  switchTab(dir) {
    this.#openTab(nextId(navIds(this.#groups), this.tab, dir));
  }

  #openTab(id) {
    this.tab = id;
    this.capturing = null;
    this.confirmReset = false;
    this.message = '';
    this.render();
  }

  /** Новая нажатая кнопка геймпада, пока ждём назначения. @returns {boolean} кнопка использована */
  padPressed(index) {
    if (!this.capturing) return false;
    const action = this.capturing;
    const result = rebind(this.settings.gamepad.bindings, action, index);
    if (!result.ok) {
      this.message = result.reason;
      this.render(`pad:${action}`);
      return true;
    }
    this.settings.gamepad.bindings = result.bindings;
    this.capturing = null;
    const name = padButtonName(this.padKind(), index);
    this.message = result.swappedWith
      ? `${name} — ${ACTION_TEXT[action]}; «${ACTION_TEXT[result.swappedWith]}» получило прежнюю кнопку`
      : `${name} — ${ACTION_TEXT[action]}`;
    this.onChange('gamepad');
    this.render(`pad:${action}`);
    return true;
  }

  #onClick(event) {
    const tab = event.target.closest('[data-tab]');
    if (tab) {
      this.#openTab(tab.dataset.tab);
      return;
    }
    const el = event.target.closest('[data-key]');
    if (!el || !this.root.contains(el)) return;
    const key = el.dataset.key;
    const [kind, name] = key.split(':');
    if (kind === 'close') {
      this.back();
    } else if (kind === 'toggle' || kind === 'cycle') {
      this.#cycle(key, 1);
    } else if (kind === 'mute') {
      this.settings.sound[name].on = !this.settings.sound[name].on;
      this.onChange('general');
      this.render(key);
    } else if (key === 'reset') {
      this.confirmReset = true;
      this.render('reset-no');
    } else if (key === 'reset-yes') {
      resetGraphics(this.settings, this.autoPreset);
      this.confirmReset = false;
      this.message = 'Графика сброшена';
      this.onChange('general');
      this.render('reset');
    } else if (key === 'reset-no') {
      this.confirmReset = false;
      this.render('reset');
    } else if (kind === 'pad') {
      this.capturing = name;
      this.message = '';
      this.render(key);
    } else if (key === 'pad-default') {
      this.settings.gamepad.bindings = { ...DEFAULT_GAMEPAD_BINDINGS };
      this.capturing = null;
      this.message = 'Кнопки геймпада по умолчанию';
      this.onChange('gamepad');
      this.render(key);
    } else if (key === 'touch-edit') {
      this.onEditTouch();
    }
  }

  #onInput(event) {
    const key = event.target.dataset.key ?? '';
    const [kind, name] = key.split(':');
    if (kind !== 'volume') return;
    this.settings.sound[name].volume = Number(event.target.value);
    this.onChange('general');
    // Перерисовка не нужна: ползунок уже показывает значение; подпись с числом — обновить на месте.
    const label = this.root.querySelector(`[data-volume-label="${name}"]`);
    if (label) label.textContent = `${event.target.value}%`;
  }

  /** Переключатель или выбор из вариантов; dir — вперёд (1) или назад (-1). */
  #cycle(key, dir) {
    if (!key) return;
    const graphics = this.settings.graphics;
    const pick = (list, current) => list[(((list.indexOf(current) + dir) % list.length) + list.length) % list.length];
    // «Своя» в списке пресетов не выбирается: из неё шаг ведёт к ближайшему готовому пресету.
    if (key === 'cycle:preset') applyPreset(graphics, pick(GRAPHICS_PRESETS, matchPreset(graphics)));
    else if (key === 'cycle:fps') graphics.fpsLimit = pick(FPS_LIMITS, graphics.fpsLimit);
    else if (key === 'cycle:flashes') graphics.flashes = pick(FLASH_MODES, graphics.flashes);
    else if (key === 'cycle:pad-labels') {
      this.settings.gamepad.labels = pick(PAD_LABELS, this.settings.gamepad.labels);
      this.message = '';
      this.onChange('gamepad');
      this.render(key);
      return;
    } else if (key.startsWith('toggle:')) graphics[key.slice(7)] = !graphics[key.slice(7)];
    else return;
    this.message = '';
    this.onChange('general');
    this.render(key);
  }

  /** Перерисовывает экран и возвращает фокус на пункт с ключом focusKey. */
  render(focusKey = null) {
    const body = {
      graphics: () => this.#graphicsHtml(),
      sound: () => this.#soundHtml(),
      keyboard: () => this.#keyboardHtml(),
      gamepad: () => this.#gamepadHtml(),
      touch: () => this.#touchHtml(),
    }[this.tab]();
    render(this.root, `
      <div class="win floating">
        ${windowHead('Настройки', 'gear')}
        <div class="win-main">
          ${windowNav(this.#groups, this.tab)}
          <div class="win-body"><div class="ui-stack" data-pane="${this.tab}">${message(this.message, true)}${body}</div></div>
        </div>
      </div>`);
    const target = focusKey && this.root.querySelector(`[data-key="${focusKey}"]`);
    if (target && !target.disabled) target.focus();
    else ensureFocus(this.root);
  }

  #graphicsHtml() {
    const g = this.settings.graphics;
    // Предупреждение при настройке, которая может снизить производительность (docs/10 §12): не блокирует.
    const heavy = g.fpsLimit === null || g.fpsLimit === 120;
    const reset = this.confirmReset
      ? `<div class="ui-actions"><span class="warn">Вернуть графику как было?</span>${button('Нет', { key: 'reset-no' })}${button('Вернуть', { key: 'reset-yes' }, { kind: 'danger' })}</div>`
      : button('Сбросить графику', { key: 'reset' }, { iconName: 'refresh' });
    return `
      ${section('Картинка', 'screen', `
        ${this.#optionRow('cycle:preset', 'Качество', PRESET_TEXT[matchPreset(g)])}
        ${this.#optionRow('toggle:shadows', 'Тени', onOff(g.shadows))}
        ${this.#optionRow('toggle:decor', 'Украшения', onOff(g.decor))}
        ${this.#optionRow('toggle:holiday', 'Новый год на улице', onOff(g.holiday))}
        ${this.#optionRow('toggle:effects', 'Снег и дождь', onOff(g.effects))}`)}
      ${section('Плавность', 'play', `
        ${this.#optionRow('cycle:fps', 'Кадров в секунду', FPS_TEXT(g.fpsLimit))}
        ${heavy ? '<p class="warn">На слабом устройстве может тормозить</p>' : ''}
        ${this.#optionRow('toggle:showFps', 'Показывать счётчик', onOff(g.showFps))}`)}
      ${section('Удобство', 'heart', this.#optionRow('cycle:flashes', 'Вспышки и мигание', FLASH_TEXT[g.flashes]))}
      ${reset}`;
  }

  #optionRow(key, label, value) {
    return `<button type="button" class="ui-option" data-key="${key}" data-cycle><span>${label}</span><span class="ui-choice"><i>&lt;</i><b>${escape(value)}</b><i>&gt;</i></span></button>`;
  }

  #soundHtml() {
    return SOUND_CHANNELS.map((channel) => {
      const item = this.settings.sound[channel];
      const [name, iconName, note] = SOUND_TEXT[channel];
      return section(name, iconName, `
        <button type="button" class="ui-option" data-key="mute:${channel}"><span class="ui-dim">${note}</span><span class="ui-choice ${item.on ? 'good' : ''}"><b>${onOff(item.on)}</b></span></button>
        <label class="ui-range">${icon('sound')}
          <input type="range" min="0" max="100" step="1" value="${item.volume}" data-key="volume:${channel}" aria-label="${name}: громкость"${item.on ? '' : ' class="muted"'}>
          <b data-volume-label="${channel}">${item.volume}%</b>
        </label>`);
    }).join('');
  }

  #keyboardHtml() {
    return `<div class="ui-masonry">${KEYBOARD_SECTIONS.map(([title, iconName, rows]) => section(title, iconName,
      `<ul class="ui-lines">${rows.map(([action, keys]) => `<li><span>${action}</span><kbd>${keys}</kbd></li>`).join('')}</ul>`)).join('')}</div>`;
  }

  #gamepadHtml() {
    const kind = this.padKind();
    this.shownKind = kind;
    const { bindings, labels } = this.settings.gamepad;
    const kindName = TEXT.padLabels[kind === 'playstation' ? 'playstation' : 'xbox'];
    const name = (index) => {
      const text = padButtonName(kind, index);
      return PAD_SIGNS[text] ? `<span role="img" aria-label="${text}">${icon(PAD_SIGNS[text])}</span>` : escape(text);
    };
    const sections = PAD_SECTIONS.map(([title, iconName, actions]) => section(title, iconName, actions.map((action) => {
      const waiting = this.capturing === action;
      return `<button type="button" class="ui-option${waiting ? ' waiting' : ''}" data-key="pad:${action}"><span>${ACTION_TEXT[action]}</span><kbd>${waiting ? 'Нажмите кнопку…' : name(bindings[action])}</kbd></button>`;
    }).join(''))).join('');
    return `
      ${this.capturing ? '<p class="ui-note">Нажмите кнопку на геймпаде. Esc — отмена</p>' : ''}
      ${section(TEXT.padLabels.section, 'gamepad', `
        ${this.#optionRow('cycle:pad-labels', TEXT.padLabels.title, labels === 'auto' ? TEXT.padLabels.auto(kindName) : kindName)}
        <p class="ui-note">${TEXT.padLabels.note}</p>`)}
      ${sections}
      ${section('Меню', 'screen', `<ul class="ui-lines">
        <li><span>Нажать</span><kbd>${name(MENU_BUTTONS.CONFIRM)}</kbd></li>
        <li><span>Назад</span><kbd>${name(MENU_BUTTONS.BACK)}</kbd></li>
        <li><span>Соседний раздел</span><kbd>${name(MENU_BUTTONS.PREV_TAB)} и ${name(MENU_BUTTONS.NEXT_TAB)}</kbd></li>
      </ul>`)}
      ${button('Вернуть обычные кнопки', { key: 'pad-default' }, { iconName: 'refresh' })}`;
  }

  #touchHtml() {
    const line = ([kind, name]) => `<li><span class="touch-pic ${kind}"></span><span>${name}</span></li>`;
    return section('Кнопки на экране', 'hand', `<ul class="ui-lines touch-list">${TOUCH_LIST.map(line).join('')}</ul>`)
      + section('Расположение', 'move', `<p>Поставьте джойстик и кнопки так, как удобно вашим рукам</p>
      ${button('Настроить расположение', { key: 'touch-edit' }, { kind: 'primary' })}`);
  }
}
