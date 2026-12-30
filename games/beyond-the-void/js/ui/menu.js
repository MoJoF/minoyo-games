// Меню «Терминатор»: пункты столбцом, у выбранного линия от края экрана до слова. Ходят стрелками, геймпадом, мышью и пальцем.

/**
 * Создаёт меню.
 *
 * @param {HTMLElement} box - Куда рисовать.
 * @param {HTMLElement} live - Строка для чтения вслух.
 * @param {{move: Function, use: Function, back: Function, start: Function}} sound - Звуки интерфейса.
 * @param {string} pauseLabel - Имя списка для чтения вслух, если заголовка нет.
 */
export function createMenu(box, live, sound, pauseLabel) {
  let rows = [], onBack = null, last = '';
  const el = (tag, name, text = '') => { const e = document.createElement(tag); if (name) e.className = name; e.textContent = text; return e; };
  const buttons = () => [...box.querySelectorAll('button, textarea')].filter((b) => !b.disabled && b.getClientRects().length);
  const mark = (b) => { for (const other of box.querySelectorAll('.on')) other.classList.remove('on'); b.classList.add('on'); };
  box.addEventListener('focusin', (e) => { if (e.target.matches('button')) mark(e.target); });
  box.addEventListener('pointerover', (e) => { const b = e.target.closest?.('button'); if (b && e.pointerType === 'mouse' && !b.disabled) b.focus({ preventScroll: true }); });
  return {
    get open() { return !box.hidden; },
    /**
     * Показать экран.
     *
     * @param {{title?: string, brand?: string, text?: string|string[], items: {text: string, act: Function, turn?: (way: number) => void, warn?: boolean}[], body?: HTMLElement, back?: Function, at?: number, home?: boolean}} page
     *   title — заголовок, brand — имя игры крупно, items — пункты (turn — что делают влево и вправо), body — готовый блок,
     *   back — куда ведёт «назад», at — какой пункт выбран, home — главное меню, под ним видно планету.
     */
    show(page) {
      const name = page.title ?? page.brand ?? '', kept = !box.hidden && name === last ? box.scrollTop : 0; last = name;   // тот же экран перерисован: список стоит на месте
      rows = page.items; onBack = page.back ?? null; box.className = page.home ? 'home' : 'panel'; const wrap = el('div', 'wrap');
      if (page.brand) wrap.append(el('h1', 'brand', page.brand)); if (page.title) wrap.append(el('h1', '', page.title));
      for (const line of [page.text ?? []].flat()) wrap.append(el('p', '', line)); if (page.body) wrap.append(page.body);
      const list = el('div', 'list'); for (const row of rows) { const b = el('button', row.warn ? 'warn' : '', row.text); b.type = 'button'; b.onclick = () => { sound.start(); sound.use(); row.act(); }; list.append(b); } wrap.append(list);
      box.setAttribute('aria-label', page.title ?? page.brand ?? pauseLabel); box.replaceChildren(wrap); box.hidden = false; box.scrollTop = kept; live.textContent = [page.title, page.text].flat().filter(Boolean).join('. ');
      const first = list.children[page.at ?? 0] ?? list.lastElementChild; if (first) { mark(first); first.focus({ preventScroll: true }); if (page.at) first.scrollIntoView({ block: 'nearest' }); }
    },
    hide() { box.hidden = true; box.replaceChildren(); rows = []; onBack = null; live.textContent = ''; },
    /** Шаг по меню: up, down, left, right, use или back. */
    nav(k) {
      sound.start(); if (k === 'back') { if (onBack) { sound.back(); onBack(); } return; }
      const all = buttons(), now = all.indexOf(document.activeElement); if (!all.length) return;
      if (k === 'up' || k === 'down') { const next = all[now < 0 ? 0 : (now + (k === 'down' ? 1 : all.length - 1)) % all.length]; if (next.matches('button')) mark(next); next.focus(); next.scrollIntoView({ block: 'nearest' }); sound.move(); return; }
      if (k === 'use') { (all[now] ?? all[0]).click(); return; }
      const row = rows[[...(box.querySelector('.list')?.children ?? [])].indexOf(document.activeElement)]; if (row?.turn) { sound.move(); row.turn(k === 'right' ? 1 : -1); }
    },
  };
}
