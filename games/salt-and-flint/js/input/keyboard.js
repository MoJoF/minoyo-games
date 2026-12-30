// Клавиатура: клавиша становится действием. Зажатые стрелки и WASD двигают камеру.
import { BUILD_MENU } from '../data/rules.js';

const WAY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
/** Какая клавиша что делает во время матча. Подписи к ним — в texts.js. */
export const KEYS = { Escape: 'cancel', KeyB: 'build', KeyF: 'next', KeyG: 'army', KeyH: 'home', KeyX: 'stop', KeyC: 'form', Space: 'pause', KeyP: 'pause', Enter: 'confirm', NumpadEnter: 'confirm', KeyQ: 'zoomOut', KeyE: 'zoomIn', Minus: 'slower', Equal: 'faster', Delete: 'raze' };

export function createKeyboard(onAction) {
  const held = new Set();
  const typing = (e) => /^(TEXTAREA|INPUT)$/.test(e.target?.tagName ?? '');
  const down = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return; const way = WAY[e.code], digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (way) held.add(way);
    const action = digit ? (BUILD_MENU[digit - 1] ? { do: 'plan', kind: BUILD_MENU[digit - 1] } : null) : KEYS[e.code] ? { do: KEYS[e.code] } : way ? { do: 'way', way, arrow: e.code.startsWith('Arrow') } : null;
    if (action && !(e.repeat && action.do !== 'way') && onAction(action, e)) e.preventDefault();
  };
  const up = (e) => { if (WAY[e.code]) held.delete(WAY[e.code]); }, blur = () => held.clear();
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur);
  return { axis: () => [(held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0)], clear: blur, destroy() { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); } };
}
