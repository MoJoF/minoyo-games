// «За одним экраном»: кто играет. Каждый нажимает A (×) или E на своём устройстве, выбирает персонажа
// влево / вправо и ещё раз нажимает ту же кнопку. Все готовы — магазин открывается сам.

import { MAX_PLAYERS, MIN_PLAYERS } from '../couch/couch.js';
import { CUSTOMER_SKINS } from '../game/customers/customers.js';
import { sameSkin } from '../game/player/player-session.js';
import { KEYBOARD, takeNav } from '../input/couch-devices.js';
import { TEXT } from '../texts.js';
import { figureIcon, icon } from './icons.js';
import { button, message, render } from './kit.js';
import { fitToCanvas, windowHead } from './window.js';

const WORDS = TEXT.couch;
/** Все готовы: пауза перед началом, чтобы успеть передумать, шагов симуляции. */
const START_STEPS = 16;

export class CouchScreen {
  /**
   * @param {HTMLElement} root  #couch-screen
   * @param {{ devices: import('../input/couch-devices.js').CouchDevices, skins: () => (object | null)[],
   *   onStart: (players: { device: string, skin: object }[]) => { ok: boolean, reason?: string }, onBack: () => void }} options
   */
  constructor(root, { devices, skins, onStart, onBack }) {
    Object.assign(this, { root, devices, skins, onStart, onBack });
    this.players = [];
    this.wait = 0;
    this.error = '';
    root.addEventListener('click', (event) => {
      if (event.target.closest('[data-couch="back"]')) this.back();
    });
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
    this.players.push({ device, skin, ready: false });
  }

  #turn(player, dir) {
    const n = CUSTOMER_SKINS.length;
    const at = CUSTOMER_SKINS.findIndex((s) => sameSkin(s, player.skin));
    player.skin = CUSTOMER_SKINS[(at + dir + n) % n];
  }

  /** Один шаг: у каждого устройства свои нажатия. */
  update() {
    this.players = this.players.filter((p) => this.devices.get(p.device));
    for (const [id, input] of this.devices.inputs) {
      const player = this.players.find((p) => p.device === id);
      const nav = takeNav(input);
      const select = input.consumeMenuSelect();
      const back = input.consumeMenuBack() || input.consumePause();
      input.clearLatches();
      if (!player) {
        if (back) {
          this.back();
          return;
        }
        if (select) this.#join(id);
      } else if (back) {
        if (player.ready) player.ready = false;
        else this.players = this.players.filter((p) => p !== player);
      } else if (select) player.ready = true;
      else if (nav.x !== 0 && !player.ready) this.#turn(player, nav.x);
    }
    const go = this.players.length >= MIN_PLAYERS && this.players.every((p) => p.ready);
    this.wait = go ? this.wait + 1 : 0;
    if (this.wait >= START_STEPS) {
      this.wait = 0;
      const result = this.onStart(this.players.map(({ device, skin }) => ({ device, skin })));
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
    return `<div class="couch-seat p${i + 1}${player.ready ? ' ready' : ''}">
      <b>${WORDS.player(i + 1)}</b>
      <div class="couch-figure">${player.ready ? '' : '<i>&lt;</i>'}${figureIcon(player.skin, { scale: 3 })}${player.ready ? '' : '<i>&gt;</i>'}</div>
      <span class="ui-dim">${pad ? WORDS.pad : WORDS.keyboard}</span>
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
