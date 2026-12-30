// Клавиатура. Использует event.code (физическая клавиша), поэтому
// русская раскладка ЦФЫВ работает так же, как WASD (docs/01 §6).
// Раскладка фиксированная, не переназначается (docs/10 §7).

const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const UP = ['KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];

/** Клавиши, которые игра забирает у браузера (стрелки иначе прокручивают страницу). */
const GAME_KEYS = new Set([...LEFT, ...RIGHT, ...UP, ...DOWN, 'KeyE', 'KeyQ', 'KeyR', 'KeyZ', 'KeyX', 'Escape']);

/** Поле ввода (имя сотрудника на компьютере): туда печатают, клавиши не управляют игрой. */
function isTyping(target) {
  const tag = target?.tagName;
  // Ползунок громкости (этап 12а) — не поле для текста: Esc и выбор пунктов меню работают.
  // Выпадающий список тоже: E открывает свой список вариантов (пользователь 2026-12-07).
  // Галочка — тоже не поле.
  if (tag === 'INPUT' && (target.type === 'range' || target.type === 'checkbox')) return false;
  return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(target?.isContentEditable);
}

/** Стрелки уводят из строки текста в меню на соседний пункт: вверх и вниз — всегда, вбок — когда курсор на краю. */
function leavesField(e) {
  const field = e.target;
  if (field.type !== 'text' || e.shiftKey || !field.closest?.('.win, .menu-layer')) return false;
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') return true;
  const edge = e.code === 'ArrowLeft' ? 0 : e.code === 'ArrowRight' ? field.value.length : -1;
  return field.selectionStart === edge && field.selectionEnd === edge;
}

export class KeyboardInput {
  /** @param {EventTarget} target */
  constructor(target) {
    this.pressed = new Set();
    this.presses = new Set(); // нажатия с прошлого consumePress
    /** Вызывается при любом нажатии игровой клавиши (определение последнего устройства). */
    this.onActivity = null;

    target.addEventListener('keydown', (e) => {
      // Esc работает и в поле ввода: закрывает компьютер или меню (пользователь 2026-12-07), фокус уходит из поля.
      const escape = e.code === 'Escape';
      if (!GAME_KEYS.has(e.code) || (isTyping(e.target) && !escape && !leavesField(e))) return;
      if (escape && isTyping(e.target)) e.target.blur?.();
      e.preventDefault?.();
      // Автоповтор при удержании не считается новым нажатием.
      if (!e.repeat && !this.pressed.has(e.code)) this.presses.add(e.code);
      this.pressed.add(e.code);
      this.onActivity?.();
    });
    target.addEventListener('keyup', (e) => this.pressed.delete(e.code));
    // Потеря фокуса не должна оставлять движение зажатым (TESTING_PLAN §5.1).
    target.addEventListener('blur', () => {
      this.pressed.clear();
      this.presses.clear();
    });
  }

  #any(codes) {
    return codes.some((code) => this.pressed.has(code));
  }

  /** @returns {{ x: number, y: number }} компоненты -1, 0 или 1 */
  getMoveVector() {
    return {
      x: (this.#any(RIGHT) ? 1 : 0) - (this.#any(LEFT) ? 1 : 0),
      y: (this.#any(DOWN) ? 1 : 0) - (this.#any(UP) ? 1 : 0),
    };
  }

  /** true, если клавишу нажали после прошлого вызова; сбрасывает признак. */
  consumePress(code) {
    return this.presses.delete(code);
  }
}
