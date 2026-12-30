// Выбор персонажа: из паузы (в любой момент) и перед открытием нового магазина.
// Слева — выбранный персонаж шагает и поворачивается, справа — все сорок. Выбор стрелками, крестовиной,
// мышью и касанием, как в остальных меню.

import { CUSTOMER_SKINS } from '../game/customers/customers.js';
import { sameSkin } from '../game/player/player-session.js';
import { TUTORIAL_REWARD_CENTS } from '../game/economy/tutorial.js';
import { characterFrame } from '../rendering/sprite-catalog.js';
import { TEXT } from '../texts.js';
import { figureIcon } from './icons.js';
import { button } from './kit.js';
import { handleMenuInput } from './menu-navigation.js';
import { fitToCanvas, windowHead } from './window.js';

const WORDS = TEXT.character;
/** Фигурка слева: кадр шага и сколько шагов до поворота. */
const STEP_MS = 170;
const STEPS = [0, 1, 2, 1];
const TURNS = ['down', 'left', 'up', 'right'];
const STEPS_PER_TURN = 12;

export class CharacterScreen {
  /** @param {HTMLElement} root  #character-screen */
  constructor(root) {
    this.root = root;
    this.shownStep = -1;
    root.addEventListener('click', (event) => {
      const target = event.target.closest('[data-skin], [data-character]');
      if (!target) return;
      if (target.dataset.skin) this.#pick(CUSTOMER_SKINS[Number(target.dataset.skin)]);
      else if (target.dataset.character !== 'back') this.onDone(this.skin, { lessons: target.dataset.character === 'lessons' });
      else this.back();
    });
  }

  get visible() {
    return !this.root.hidden;
  }

  /**
   * @param {object} options
   * @param {{ sheet: string, index: number }} options.skin  кто выбран сейчас
   * @param {boolean} [options.newShop]  перед открытием магазина: с обучением или без него и «Назад»
   * @param {(skin: object) => void} [options.onPick]  выбран другой
   * @param {(skin: object, how: { lessons: boolean }) => void} options.onDone
   * @param {() => void} [options.onBack]  передумал; без него — то же, что onDone
   */
  show({ skin, newShop = false, onPick = () => {}, onDone, onBack = () => onDone(this.skin) }) {
    Object.assign(this, { skin, onPick, onDone, onBack });
    const cells = CUSTOMER_SKINS.map((s, i) => `<button type="button" class="character-cell" data-skin="${i}" aria-label="${WORDS.option(i + 1)}">${figureIcon(s)}</button>`);
    this.root.innerHTML = `
      <div class="win floating fit character-win">
        ${windowHead(newShop ? WORDS.newShopTitle : WORDS.title, 'people', { close: 'data-character="back"', closeLabel: WORDS.back })}
        <div class="character-main">
          <div class="character-side">
            <div class="character-stage"></div>
            ${newShop
              ? `<p class="ui-dim">${WORDS.lessonsNote(TUTORIAL_REWARD_CENTS / 100)}</p>
                ${button(WORDS.withLessons, { character: 'lessons' }, { kind: 'primary big' })}
                ${button(WORDS.withoutLessons, { character: 'done' })}
                ${button(WORDS.back, { character: 'back' }, { iconName: 'back' })}`
              : button(WORDS.done, { character: 'done' }, { kind: 'primary big', iconName: 'check' })}
          </div>
          <div class="character-grid">${cells.join('')}</div>
        </div>
      </div>`;
    this.root.hidden = false;
    this.#mark();
    this.root.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  hide() {
    this.root.hidden = true;
  }

  back() {
    this.onBack();
  }

  #pick(skin) {
    if (sameSkin(skin, this.skin)) return;
    this.skin = skin;
    this.#mark();
    this.onPick(skin);
  }

  #mark() {
    this.shownStep = -1;
    this.root.querySelector('.character-stage').innerHTML = figureIcon(this.skin, { scale: 4 });
    for (const cell of this.root.querySelectorAll('[data-skin]')) {
      cell.setAttribute('aria-pressed', String(sameSkin(CUSTOMER_SKINS[Number(cell.dataset.skin)], this.skin)));
    }
  }

  handleInput({ nav, select, back }) {
    if (back) this.back();
    else handleMenuInput(this.root, { nav, select });
  }

  /** Каждый кадр: место и масштаб холста, шаги фигурки. */
  layout(canvasRect) {
    if (!this.visible) return;
    fitToCanvas(this.root, canvasRect);
    const step = Math.floor(performance.now() / STEP_MS);
    if (step === this.shownStep) return;
    this.shownStep = step;
    const direction = TURNS[Math.floor(step / STEPS_PER_TURN) % TURNS.length];
    const { sx, sy, sw, sh, flip } = characterFrame(this.skin, direction, STEPS[step % STEPS.length]);
    const figure = this.root.querySelector('.character-stage .ui-figure');
    // Меняется только видимая часть листа: новая картинка мигала бы, пока загружается.
    figure.firstElementChild.setAttribute('viewBox', `${sx} ${sy} ${sw} ${sh}`);
    figure.classList.toggle('flip', flip);
  }
}
