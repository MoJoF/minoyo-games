// Ввод имени геймпадом: буквы сеткой в карточке игрока, у каждого своя. Не знает про DOM-события.

import { escapeHtml } from './html.js';

export const MAX_NAME = 12;
const COLUMNS = 7;
const PAGES = [
  { name: 'АБВ', keys: 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ -' },
  { name: 'ABC', keys: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ -' },
  { name: '123', keys: '1234567890 -.' },
];

/** Имя из сохранения или ввода: буквы, цифры, пробел, точка и дефис. */
export const cleanName = (text) => String(text ?? '').replace(/[^\p{L}\p{N} .-]/gu, '').replace(/ +/g, ' ').trimStart().slice(0, MAX_NAME);

export class NamePad {
  constructor(text = '') {
    this.text = text;
    this.page = 0;
    this.at = 0;
  }

  /** Ряды сетки: буквы и последний ряд — раскладка, стереть, готово. */
  get #rows() {
    const keys = [...PAGES[this.page].keys].map((key) => ({ key, label: key === ' ' ? '_' : key }));
    const rows = [];
    for (let i = 0; i < keys.length; i += COLUMNS) rows.push(keys.slice(i, i + COLUMNS));
    rows.push([
      { key: 'page', label: PAGES[(this.page + 1) % PAGES.length].name },
      { key: 'erase', label: '<' },
      { key: 'done', label: 'OK' },
    ]);
    return rows;
  }

  /** Буква: первая в слове — большая, остальные — маленькие. */
  type(letter) {
    const big = this.text === '' || / |-/.test(this.text.at(-1));
    this.text = cleanName(this.text + (big ? letter.toUpperCase() : letter.toLowerCase()));
  }

  erase() {
    this.text = [...this.text].slice(0, -1).join('');
  }

  turnPage(dir) {
    this.page = (this.page + dir + PAGES.length) % PAGES.length;
    this.at = 0;
  }

  move({ x, y }) {
    const rows = this.#rows;
    let row = 0;
    let col = this.at;
    while (col >= rows[row].length) col -= rows[row++].length;
    if (x !== 0) col = (col + x + rows[row].length) % rows[row].length;
    if (y !== 0) {
      const share = (col + 0.5) / rows[row].length;
      const next = (row + y + rows.length) % rows.length;
      const wide = (r) => r === rows.length - 1;
      // В нижнем ряду кнопки широкие: выбор переходит на ту, что под буквой.
      if (wide(row) !== wide(next)) {
        const columns = wide(next) ? rows[next].length : COLUMNS;
        col = Math.floor((wide(next) ? (col + 0.5) / COLUMNS : share) * columns);
      }
      row = next;
      col = Math.min(col, rows[row].length - 1);
    }
    this.at = rows.slice(0, row).reduce((sum, r) => sum + r.length, 0) + col;
  }

  /** Нажать выбранную клетку или клетку с номером at. @returns {boolean} true — имя готово */
  press(at = this.at) {
    this.at = at;
    const { key } = this.#rows.flat()[at];
    if (key === 'done') return true;
    if (key === 'erase') this.erase();
    else if (key === 'page') {
      this.turnPage(1);
      this.at = this.#rows.flat().findIndex((k) => k.key === 'page');
    } else this.type(key);
    return false;
  }

  html() {
    let n = -1;
    const rows = this.#rows;
    const cell = ({ label }) => {
      n += 1;
      return `<span class="name-key${n === this.at ? ' active' : ''}" data-key-at="${n}">${escapeHtml(label)}</span>`;
    };
    return `<div class="name-pad">
      <div class="name-keys">${rows.slice(0, -1).flat().map(cell).join('')}</div>
      <div class="name-foot">${rows.at(-1).map(cell).join('')}</div>
    </div>`;
  }
}
