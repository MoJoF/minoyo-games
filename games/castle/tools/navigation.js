/** Навигация меню и открытого диалога. @param {Function} home Возврат. @returns {void} */
export function navigation(home) {
  /** @param {string} key Клавиша или эквивалент на геймпаде. @returns {void} */
  function move(key) {
    const dialog = document.querySelector('dialog[open]');
    if (key === 'Escape') return dialog ? dialog.close() : home();
    const items = [...(dialog || document).querySelectorAll('button:enabled,textarea,input[type=range]')]
      .filter(node => node.getClientRects().length);
    const active = document.activeElement, index = items.indexOf(active);
    if (key === 'Enter') (items[index] || items[0])?.click();
    else if (key === 'ArrowDown' || key === 'ArrowUp') {
      const step = key === 'ArrowDown' ? 1 : -1;
      items[(index + step + items.length) % items.length]?.focus();
    } else if (active.type === 'range') {
      active.stepUp(key === 'ArrowRight' ? 1 : -1);
      active.dispatchEvent(new Event('input'));
    }
  }
  addEventListener('keydown', e => {
    if (e.target.tagName === 'TEXTAREA' && e.key !== 'Escape') return;
    if (['ArrowUp', 'ArrowDown', 'Escape'].includes(e.key)) {
      e.preventDefault();
      move(e.key);
    }
  });
  const keys = ['Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  let previous = [];
  /** Отслеживает фронт кнопки и сбрасывает его при отключении. @returns {void} */
  function poll() {
    const pad = [...navigator.getGamepads()].find(p => p?.connected && p.mapping === 'standard');
    const held = [0, 1, 12, 13, 14, 15].map(i => pad?.buttons[i]?.pressed);
    held.forEach((down, i) => { if (down && !previous[i]) move(keys[i]); });
    previous = held;
    requestAnimationFrame(poll);
  }
  if (navigator.getGamepads) requestAnimationFrame(poll);
}
