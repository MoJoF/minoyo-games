// Игра за одним экраном: от 2 до 4 игроков, у каждого своё устройство и своя часть экрана.
// Правила те же, что в комнате: у игрока своя сессия в Game (game/player/player-session.js), но без сервера.

import { LOCAL_SESSION_ID, moveIntent } from '../game/game.js';
import { captureSoundState, soundCues } from '../audio/sound-cues.js';
import { takeNav } from '../input/couch-devices.js';
import { TEXT } from '../texts.js';
import { FRAMES, arrange } from './groups.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

const sessionId = (index) => (index === 0 ? LOCAL_SESSION_ID : `couch-${index + 1}`);
const IDLE = () => moveIntent({ x: 0, y: 0 });

export class Couch {
  /** @param {{ game: import('../game/game.js').Game, devices: import('../input/couch-devices.js').CouchDevices }} options */
  constructor({ game, devices }) {
    this.game = game;
    this.devices = devices;
    /** @type {{ id: string, device: string, skin: object, name: string, sounds: object | null }[]} */
    this.seats = [];
    /** Как сейчас поделён экран (groups.js). */
    this.layout = { level: 0, apart: new Set(), groups: [] };
  }

  get active() {
    return this.seats.length > 0;
  }

  /** @param {{ device: string, skin: object, name: string }[]} players  name — пусто: «Игрок N» */
  start(players) {
    this.seats = players.map(({ device, skin, name }, i) => ({ id: sessionId(i), device, skin, name, sounds: null }));
    this.devices.reset();
  }

  /** Посадить игроков в магазин: он только что загружен или создан заново. */
  attach() {
    const { game } = this;
    game.focusId = LOCAL_SESSION_ID;
    this.seats.forEach((seat, i) => {
      const session = game.addSession({ id: seat.id, order: i });
      session.nickname = seat.name || TEXT.couch.player(i + 1);
      session.player.skin = { ...seat.skin };
    });
  }

  /** Магазин снова одиночный. */
  stop() {
    for (const { id } of this.seats.slice(1)) this.game.removeSession(id);
    this.game.focusId = LOCAL_SESSION_ID;
    this.game.sessionList[0].nickname = '';
    this.seats = [];
  }

  session(seat) {
    return this.game.sessions.get(seat.id);
  }

  input(seat) {
    return this.devices.get(seat.device);
  }

  /** Номер игрока за компьютером или в режиме строительства (он всегда один); -1 — никого. */
  get wideIndex() {
    return this.seats.findIndex((seat) => {
      const s = this.session(seat);
      return Boolean(s?.computerOpen || s?.build);
    });
  }

  /** Общие окна (компьютер, панель строительства) показывают магазин глазами того, кто ими занят. */
  focusBusy() {
    this.game.focusId = this.seats[Math.max(0, this.wideIndex)].id;
  }

  /** Геймпад отключился: место займёт любое свободное устройство, на котором нажмут A (×) или E. */
  #reseat() {
    const lost = this.seats.filter((seat) => !this.input(seat));
    if (lost.length === 0) return;
    const taken = new Set(this.seats.map((seat) => seat.device));
    for (const [id, input] of this.devices.inputs) {
      if (taken.has(id) || lost.length === 0 || !input.consumeMenuSelect()) continue;
      lost.shift().device = id;
      input.clearLatches();
    }
  }

  /**
   * Нажатия на один шаг: намерения игроков, а за компьютером — выбор пунктов.
   * @param {{ computer: { handleInput(input: object): void }, buildBar: { consume(name: string): boolean } }} ui
   * @returns {{ intents: Map<string, object>, pausedBy: object | null }}  pausedBy — кто нажал паузу
   */
  read({ computer, buildBar }) {
    this.#reseat();
    this.focusBusy();
    const intents = new Map();
    let pausedBy = null;
    const seated = new Set(this.seats.map((seat) => seat.device));
    for (const [id, input] of this.devices.inputs) {
      if (seated.has(id)) continue;
      // Esc ставит паузу, даже если за клавиатурой никто не играет.
      if (input.consumePause()) pausedBy = this.seats[0];
      input.clearLatches();
    }
    for (const seat of this.seats) {
      const input = this.input(seat);
      const session = this.session(seat);
      if (!input) {
        intents.set(seat.id, IDLE());
        continue;
      }
      if (session.computerOpen) {
        computer.handleInput({
          nav: takeNav(input),
          select: input.consumeMenuSelect(),
          back: input.consumePause() || input.consumeMenuBack(),
          tab: input.consumeMenuTab(),
        });
        // Нажатие, которое закрыло компьютер или увело в строительство, не должно сработать в зале.
        input.clearLatches();
        intents.set(seat.id, IDLE());
        continue;
      }
      if (input.consumePause()) pausedBy = seat;
      const building = Boolean(session.build);
      intents.set(seat.id, {
        ...IDLE(),
        move: input.getMoveVector(),
        nav: input.consumeNav(),
        switchDir: input.consumeSwitch(),
        interactPressed: input.consumeInteract(),
        interactHeld: input.isInteractHeld(),
        takePressed: input.consumeTake() || (building && buildBar.consume('sell')),
        takeHeld: input.isTakeHeld(),
        dropPressed: input.consumeDrop() || (building && buildBar.consume('done')),
        dropHeld: input.isDropHeld(),
        undoPressed: input.consumeUndo() || (building && buildBar.consume('undo')),
        redoPressed: input.consumeRedo() || (building && buildBar.consume('redo')),
      });
      input.clearLatches();
    }
    return { intents, pausedBy };
  }

  /** Пока открыто общее меню, нажатия в игру не копятся. */
  ignoreInput() {
    for (const input of this.devices.inputs.values()) input.clearLatches();
  }

  /** Каждый кадр до отрисовки: поделить экран и отодвинуть камеру, насколько нужно. */
  arrange(view) {
    const sizes = FRAMES.map((base) => view.measure(base));
    // Мельче пикселя экрана не рисуем: пропадали бы детали.
    const usable = sizes.filter((size, i) => i === 0 || size.scale >= 1);
    this.layout = arrange(this.game, usable, this.layout);
    view.setBase(FRAMES[this.layout.level]);
  }

  seatOf(session) {
    return this.seats.findIndex((seat) => seat.id === session.id);
  }

  /** Место окна компьютера на странице: часть экрана того, кто за ним, CSS px. */
  busyRect(canvasRect, width, height) {
    const pane = this.layout.groups.find((g) => g.busy)?.pane ?? { x: 0, y: 0, w: width, h: height };
    const kx = canvasRect.width / width;
    const ky = canvasRect.height / height;
    return { left: canvasRect.left + pane.x * kx, top: canvasRect.top + pane.y * ky, width: pane.w * kx, height: pane.h * ky };
  }

  /** Звуки кадра: каждый игрок слышит своё, но одинаковый звук играет один раз. */
  sounds(panel) {
    const cues = new Set();
    for (const seat of this.seats) {
      const state = this.game.asSession(seat.id, () => captureSoundState(this.game, { room: seat.id, panel }));
      for (const cue of soundCues(seat.sounds, state)) cues.add(cue);
      seat.sounds = state;
    }
    return cues;
  }
}
