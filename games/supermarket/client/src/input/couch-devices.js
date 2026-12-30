// Устройства игроков за одним экраном: у каждого геймпада и у клавиатуры свой InputManager, поэтому нажатия
// и подписи кнопок (Xbox, PlayStation) у каждого игрока свои.

import { GamepadInput } from './gamepad.js';
import { InputManager } from './input-manager.js';
import { KeyboardInput } from './keyboard.js';
import { WheelSwitchInput } from './wheel.js';

export const KEYBOARD = 'keyboard';
export const padId = (index) => `pad:${index}`;

/** Клавиатура для игрока с геймпадом: молчит. */
const NO_KEYBOARD = () => ({ pressed: new Set(), onActivity: null, getMoveVector: () => ({ x: 0, y: 0 }), consumePress: () => false });

export class CouchDevices {
  /**
   * @param {{ target: EventTarget, getPads: () => ArrayLike<any>, gamepad: () => { bindings: object, labels: string } }} options
   *   gamepad — раскладка и подписи из настроек, общие для всех геймпадов
   */
  constructor({ target, getPads, gamepad }) {
    this.getPads = getPads;
    this.gamepad = gamepad;
    const keys = new InputManager({ keyboard: new KeyboardInput(target), wheel: new WheelSwitchInput(target) });
    /** @type {Map<string, InputManager>} */
    this.inputs = new Map([[KEYBOARD, keys]]);
  }

  #pads() {
    return Array.from(this.getPads() ?? []).filter((pad) => pad?.connected);
  }

  /** Опросить всё; новый геймпад появляется сам, отключённый исчезает. Повторный вызов безопасен. */
  poll() {
    const { bindings, labels } = this.gamepad();
    const now = new Set([KEYBOARD]);
    for (const { index } of this.#pads()) {
      const id = padId(index);
      now.add(id);
      if (this.inputs.has(id)) continue;
      const own = new GamepadInput(() => this.#pads().filter((pad) => pad.index === index));
      const input = new InputManager({ keyboard: NO_KEYBOARD(), gamepad: own });
      input.lastDevice = 'gamepad';
      this.inputs.set(id, input);
    }
    for (const [id, input] of this.inputs) {
      if (!now.has(id)) {
        this.inputs.delete(id);
        continue;
      }
      if (input.gamepad) {
        input.padLabels = labels;
        if (input.gamepad.bindings !== bindings) {
          input.gamepad.bindings = bindings;
          input.holdPadActions();
        }
      }
      input.poll();
    }
  }

  /** @returns {InputManager | null}  null — отключён */
  get(id) {
    return this.inputs.get(id) ?? null;
  }

  /** Забыть старые нажатия; кнопки, которые держат сейчас, сработают только после отпускания. */
  reset() {
    this.poll();
    for (const input of this.inputs.values()) input.holdPadActions();
  }
}

/** Шаг выбора в меню: стик, стрелки или крестовина. */
export function takeNav(input) {
  const stick = input.consumeMenuNav();
  const cross = input.consumeNav();
  return stick.x !== 0 || stick.y !== 0 ? stick : cross;
}
