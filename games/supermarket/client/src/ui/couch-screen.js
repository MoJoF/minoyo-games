// «За одним экраном»: кто играет. Каждый нажимает A (×) или E на своём устройстве, выбирает персонажа
// влево / вправо и ещё раз нажимает ту же кнопку. X (□) или R — своё имя: геймпадом по буквам (name-pad.js),
// с клавиатуры печатается; щелчок по имени — напечатать его за любого игрока. Все готовы — магазин открывается сам.

import { MAX_PLAYERS, MIN_PLAYERS } from '../couch/couch.js';
import { CUSTOMER_SKINS } from '../game/customers/customers.js';
import { sameSkin } from '../game/player/player-session.js';
import { KEYBOARD, takeNav } from '../input/couch-devices.js';
import { TEXT } from '../texts.js';
import { figureIcon, icon } from './icons.js';
import { escapeHtml } from './html.js';
import { button, message, render } from './kit.js';
import { NamePad, cleanName } from './name-pad.js';
import { fitToCanvas, windowHead } from './window.js';

const WORDS = TEXT.couch;
/** Все готовы: пауза перед началом, чтобы успеть передумать, шагов симуляции. */
const START_STEPS = 16;
/** X (□): ввести имя. */
const NAME_BUTTON = 2;

export class CouchScreen {
  /**
   * @param {HTMLElement} root  #couch-screen
   * @param {{ devices: import('../input/couch-devices.js').CouchDevices, skins: () => (object | null)[],
   *   names: () => string[], onStart: (players: { device: string, skin: object, name: string }[]) => { ok: boolean, reason?: string }, onBack: () => void }} options
   */
  constructor(root, { devices, skins, names, onStart, onBack }) {
    Object.assign(this, { root, devices, skins, names, onStart, onBack });
    this.players = [];
    this.wait = 0;
    this.error = '';
    root.addEventListener('click', (event) => {
      if (event.target.closest('[data-couch="back"]')) {
        this.back();
        return;
      }
      const player = this.players[event.target.closest('[data-seat]')?.dataset.seat];
      if (!player) return;
      const key = event.target.closest('[data-key-at]');
      if (key && player.pad) {
        if (player.pad.press(Number(key.dataset.keyAt))) this.#named(player);
      } else if (event.target.closest('[data-name]')) this.#rename(player, true);
    });
    window.addEventListener('keydown', (event) => this.#onKey(event));
    /** Последняя клавиша набора имени не должна сработать ещё и в меню. */
    this.swallowKeys = false;
  }

  get visible() {
    return !this.root.hidden;
  }

  /** @param {string | null} [first]  устройство, с которого открыли экран: оно уже играет */
  show(first = null) {
    this.players = [];
    this.wait = 0;
    this.error = '';
    this.shown = '';
    this.devices.reset();
    if (first && this.devices.get(first)) this.#join(first);
    this.root.hidden = false;
    this.#draw();
  }

  hide() {
    this.root.hidden = true;
  }

  back() {
    this.hide();
    this.onBack();
  }

  #join(device) {
    if (this.players.length >= MAX_PLAYERS) return;
    const saved = this.skins();
    const taken = (skin) => this.players.some((p) => sameSkin(p.skin, skin));
    const wanted = saved[this.players.length];
    const skin = wanted && !taken(wanted) ? wanted : CUSTOMER_SKINS.find((s) => !taken(s));
    this.players.push({ device, skin, name: cleanName(this.names()[this.players.length]), ready: false, pad: null, keys: false });
  }

  #turn(player, dir) {
    const n = CUSTOMER_SKINS.length;
    const at = CUSTOMER_SKINS.findIndex((s) => sameSkin(s, player.skin));
    player.skin = CUSTOMER_SKINS[(at + dir + n) % n];
  }

  /** Начать ввод имени; keys — печатать с клавиатуры. */
  #rename(player, keys) {
    if (keys) for (const p of this.players) p.keys = false;
    player.keys ||= keys;
    player.ready = false;
    player.pad ??= new NamePad(player.name);
  }

  #named(player) {
    player.name = player.pad.text.trim();
    player.pad = null;
    player.keys = false;
  }

  /** Кто сейчас печатает имя с клавиатуры. */
  get #typist() {
    return this.visible ? this.players.find((p) => p.pad && p.keys) : undefined;
  }

  #onKey(event) {
    const player = this.#typist;
    if (!player || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Enter' || event.key === 'Escape') this.#named(player);
    else if (event.key === 'Backspace') player.pad.erase();
    else if ([...event.key].length === 1 && !event.repeat) player.pad.type(event.key);
    else return;
    this.swallowKeys = true;
    event.preventDefault();
  }

  /** Ввод имени геймпадом: A (×) — буква, B (○) — стереть, а в пустом имени — закрыть, X (□) — готово. */
  #editName(player, { nav, select, erase, done, tab }) {
    const { pad } = player;
    if (done) this.#named(player);
    else if (erase) {
      if (pad.text === '') this.#named(player);
      else pad.erase();
    } else if (select) {
      if (pad.press()) this.#named(player);
    } else if (tab !== 0) pad.turnPage(tab);
    else if (nav.x !== 0 || nav.y !== 0) pad.move(nav);
  }

  /** Один шаг: у каждого устройства свои нажатия. */
  update() {
    this.players = this.players.filter((p) => this.devices.get(p.device));
    const typing = Boolean(this.#typist) || this.swallowKeys;
    this.swallowKeys = false;
    for (const [id, input] of this.devices.inputs) {
      if (id === KEYBOARD && typing) {
        input.clearLatches();
        continue;
      }
      const player = this.players.find((p) => p.device === id);
      const nav = takeNav(input);
      const select = input.consumeMenuSelect();
      const wantsName = id === KEYBOARD ? input.consumeTake() : input.consumePadPresses().includes(NAME_BUTTON);
      const erase = input.consumeMenuBack();
      const pause = input.consumePause();
      const tab = input.consumeMenuTab();
      const back = erase || pause;
      input.clearLatches();
      if (!player) {
        if (back) {
          this.back();
          return;
        }
        if (select) this.#join(id);
      } else if (player.pad) this.#editName(player, { nav, select, erase, done: wantsName || pause, tab });
      else if (wantsName) this.#rename(player, id === KEYBOARD);
      else if (back) {
        if (player.ready) player.ready = false;
        else this.players = this.players.filter((p) => p !== player);
      } else if (select) player.ready = true;
      else if (nav.x !== 0 && !player.ready) this.#turn(player, nav.x);
    }
    const go = this.players.length >= MIN_PLAYERS && this.players.every((p) => p.ready);
    this.wait = go ? this.wait + 1 : 0;
    if (this.wait >= START_STEPS) {
      this.wait = 0;
      const result = this.onStart(this.players.map(({ device, skin, name }) => ({ device, skin, name })));
      if (result.ok) return;
      this.error = result.reason;
      for (const p of this.players) p.ready = false;
    }
    this.#draw();
  }

  #seat(i) {
    const player = this.players[i];
    if (!player) {
      return `<div class="couch-seat free">${i === this.players.length ? `<p>${WORDS.join}</p>` : ''}</div>`;
    }
    const pad = player.device !== KEYBOARD;
    if (player.pad) {
      return `<div class="couch-seat p${i + 1}" data-seat="${i}">
        <b class="couch-typing">${escapeHtml(player.pad.text)}<i>_</i></b>
        ${player.pad.html()}
        <span class="ui-dim">${player.keys ? WORDS.typeKeys : WORDS.typePad}</span>
      </div>`;
    }
    return `<div class="couch-seat p${i + 1}${player.ready ? ' ready' : ''}" data-seat="${i}">
      <b data-name>${escapeHtml(player.name || WORDS.player(i + 1))}</b>
      <div class="couch-figure">${player.ready ? '' : '<i>&lt;</i>'}${figureIcon(player.skin, { scale: 3 })}${player.ready ? '' : '<i>&gt;</i>'}</div>
      <span class="ui-dim">${WORDS.rename(pad)}</span>
      <p class="couch-state">${player.ready ? `${icon('check')} ${WORDS.ready}` : WORDS.confirm(pad)}</p>
    </div>`;
  }

  #hint() {
    if (this.players.length < MIN_PLAYERS) return WORDS.need;
    return this.players.every((p) => p.ready) ? WORDS.starting : WORDS.waiting;
  }

  #draw() {
    const html = `<div class="win floating fit couch-win">
      ${windowHead(WORDS.title, 'people', { close: 'data-couch="back"', closeLabel: WORDS.back })}
      <div class="couch-main">
        <div class="couch-seats">${Array.from({ length: MAX_PLAYERS }, (_, i) => this.#seat(i)).join('')}</div>
        <p class="couch-hint">${this.#hint()}</p>
        <p class="ui-dim">${WORDS.note}</p>
        ${message(this.error)}
        ${button(WORDS.back, { couch: 'back' }, { iconName: 'back' })}
      </div>
    </div>`;
    if (html === this.shown) return;
    this.shown = html;
    render(this.root, html);
  }

  layout(canvasRect) {
    if (this.visible) fitToCanvas(this.root, canvasRect);
  }
}
