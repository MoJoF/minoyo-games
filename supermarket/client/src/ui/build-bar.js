// Панель режима строительства поверх игры (этап 11а): что выбрано, цена, причина отказа
// и кнопки «Отменить», «Повторить», «Продать», «Готово» — для мыши и касания (клавиши: Z, X, R, Q).

import { VIEW } from '../core/config.js';
import { EQUIPMENT_TYPES } from '../game/world/equipment-catalog.js';
import { BUILD_SCENE_NAMES, EQUIPMENT_NAMES, objectAt, previewAt, sellCheck } from '../game/building/build-mode.js';
import { formatMoney } from '../rendering/hud.js';
import { TOUCH_ICONS } from '../rendering/touch-icons.js';
import { icon } from './icons.js';
import { button } from './kit.js';
import { canvasFontSize } from './window.js';

/** Знаки кнопок PlayStation, которых нет в подписях буквами. */
const PAD_SIGNS = { CROSS: '×', CIRCLE: '○', SQUARE: '□', TRIANGLE: '△' };

/** Кнопка устройства в тексте: буква или знак кнопки на экране. */
const keyHtml = (label) => `<kbd>${TOUCH_ICONS[label] ? icon(label.toLowerCase()) : PAD_SIGNS[label] ?? label}</kbd>`;

export class BuildBar {
  /**
   * @param {HTMLElement} root  #build-bar
   * @param {HTMLCanvasElement} canvas  панель — по верхнему краю холста
   */
  constructor(root, canvas) {
    this.root = root;
    this.canvas = canvas;
    root.innerHTML = `
      <div class="build-info"><b id="build-where"></b><span id="build-text"></span><span id="build-reason" role="status"></span></div>
      <div class="build-buttons">
        ${button('Отменить', { build: 'undo' }, { iconName: 'undo' })}
        ${button('Повторить', { build: 'redo' }, { iconName: 'redo' })}
        ${button('Продать', { build: 'sell' }, { iconName: 'coin' })}
        ${button('Готово', { build: 'done' }, { kind: 'primary', iconName: 'check' })}
      </div>`;
    this.where = root.querySelector('#build-where');
    this.text = root.querySelector('#build-text');
    this.reason = root.querySelector('#build-reason');
    this.buttons = Object.fromEntries([...root.querySelectorAll('button[data-build]')].map((b) => [b.dataset.build, b]));
    /** Нажатия кнопок, ещё не переданные игре. */
    this.pressed = new Set();
    for (const [name, button] of Object.entries(this.buttons)) {
      button.addEventListener('click', () => this.pressed.add(name));
    }
  }

  /** true один раз на нажатие кнопки панели. */
  consume(name) {
    return this.pressed.delete(name);
  }

  /** @param {{interact:string, drop:string, take:string}} [keys]  подписи кнопок устройства */
  update(game, keys = { interact: 'E', drop: 'Q', take: 'R' }) {
    const build = game.build;
    this.root.hidden = !build;
    if (!build) {
      this.pressed.clear();
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    // Под верхней строкой HUD (баланс, день, время): 28 px мира.
    Object.assign(this.root.style, { left: `${rect.left}px`, top: `${rect.top + (rect.height * 28) / VIEW.height}px`, width: `${rect.width}px`, fontSize: `${canvasFontSize(rect)}px` });

    const { interact, drop, take } = Object.fromEntries(Object.entries(keys).map(([name, label]) => [name, keyHtml(label)]));
    const scene = game.scenes.get(build.sceneId);
    const preview = previewAt(game, build);
    let text;
    if (build.typeId) {
      text = `${EQUIPMENT_NAMES[build.typeId]} ${formatMoney(EQUIPMENT_TYPES[build.typeId].cost * 100)} — ${interact} поставить`;
    } else if (build.held) {
      text = `${EQUIPMENT_NAMES[build.held.typeId] ?? ''}: ${interact} поставить, ${drop} отменить`;
    } else {
      const object = objectAt(scene, build.cursor.col, build.cursor.row);
      const sell = sellCheck(game, build);
      text = object
        ? `${EQUIPMENT_NAMES[object.type] ?? ''}: ${interact} взять${sell.ok ? `, ${take} продать +${formatMoney(sell.refund * 100)}` : ''}`
        : 'Наведите на объект';
    }
    this.where.textContent = BUILD_SCENE_NAMES[build.sceneId];
    if (text !== this.shownText) {
      this.shownText = text;
      this.text.innerHTML = text;
    }
    this.reason.textContent = build.message || (preview.ok ? '' : preview.reason ?? '');
    this.buttons.undo.disabled = build.undoStack.length === 0;
    this.buttons.redo.disabled = build.redoStack.length === 0;
    this.buttons.sell.hidden = Boolean(build.typeId || build.held);
    this.buttons.done.querySelector('span').textContent = build.held ? 'Отмена' : 'Готово';
  }
}
