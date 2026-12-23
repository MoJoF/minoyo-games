// Клавиатура: два набора клавиш, по одному на игрока. Их меняют в игре: НАСТРОЙКИ → управление.
// Клавиша — это место на клавиатуре (e.code), поэтому русская раскладка ничего не сбивает. Имена клавиш — TEXT.keyNames.
// Одному годятся оба набора сразу. ESC, TAB и цифры не меняются, а в меню всегда работают ещё стрелки, WASD, ENTER и ПРОБЕЛ.
import { TEXT } from './text.js';

export const MOVES = { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight' };
export const ACTS = ['up', 'left', 'down', 'right', 'run', 'atk', 'block', 'dodge', 'skill', 'ult', 'use', 'heal', 'swap'];
export const FACTORY = [
  { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', run: 'ShiftLeft', atk: 'KeyG', block: 'KeyH', dodge: 'Space', skill: 'KeyR', ult: 'KeyT', use: 'KeyE', heal: 'KeyQ', swap: 'KeyC' },
  { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', run: 'ShiftRight', atk: 'KeyK', block: 'KeyL', dodge: 'KeyJ', skill: 'KeyI', ult: 'KeyO', use: 'Enter', heal: 'KeyU', swap: 'KeyP' },
];
export const DEVS = ['kb', 'kb2'];   // как эти половины клавиатуры зовутся за общим столом
export const isKeys = (dev) => DEVS.includes(dev);

const live = FACTORY.map((o) => ({ ...o }));
export const keyOf = (n, act) => live[n][act];
/** Что делает клавиша в наборе n. */
export const actOf = (n, code) => ACTS.find((a) => live[n][a] === code);
export const taken = (code) => live.some((o, n) => actOf(n, code));
/** Можно ли занять клавишу. CTRL и ALT нельзя: CTRL + W закрывает вкладку. */
export const allowed = (code) => /^(Key[A-Z]|Digit\d|Numpad\w+|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space|Enter|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backslash|Minus|Equal|Backquote)$/.test(code);
/** Назначить клавишу. Если она занята, прежнему действию достаётся та, что освободилась: без клавиши не остаётся никто. */
export function bind(n, act, code) {
  if (!allowed(code)) return false; const old = live[n][act];
  live.forEach((o, k) => { const a = actOf(k, code); if (a) o[a] = old; }); live[n][act] = code; return true;
}
export const factory = (n) => { for (const a of ACTS) bind(n, a, FACTORY[n][a]); };
export const changed = (n) => ACTS.some((a) => live[n][a] !== FACTORY[n][a]);
export const saveKeys = () => JSON.stringify(live);
/** Прочитать сохранённое. Испорченное или неполное не берём: остаются клавиши по умолчанию. */
export function loadKeys(text) {
  let got; try { got = JSON.parse(text); } catch { return false; } if (!Array.isArray(got) || got.length !== 2) return false;
  const all = got.flatMap((o) => ACTS.map((a) => o && o[a])); if (!all.every((c) => typeof c === 'string' && allowed(c)) || new Set(all).size !== all.length) return false;
  got.forEach((o, n) => { for (const a of ACTS) live[n][a] = o[a]; }); return true;
}

/** Имя клавиши для игрока; long — полное, для списка клавиш: у SHIFT там видно, какой он. */
export function nameOf(code, long = false) {
  const N = TEXT.keyNames; if (long && N.long[code]) return N.long[code]; if (N.short[code]) return N.short[code];
  return code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'NUM');
}
/** Имена для подсказок: act — действие или move — все четыре стороны разом. */
export function namesOf(n, act, long) {
  if (act !== 'move') return ACTS.includes(act) ? nameOf(live[n][act], long) : null;
  const L = Object.keys(MOVES).map((a) => live[n][a]); if (L.every((c, i) => c === Object.values(MOVES)[i])) return TEXT.keyNames.arrows;
  const S = L.map((c) => nameOf(c)); return S.join(S.every((s) => s.length === 1) ? '' : ' ');
}

/**
 * Нажатия игрока в разговоре, выборе дара и играх праздника. raw — всё, что нажато, boards — его наборы, shared — за клавиатурой двое.
 * Ходьба становится стрелками, остальное — 'Do:действие'. Общее (ESC, цифры, касания) достаётся первому, а ENTER без хозяина — второму.
 */
export function seatKeys(raw, boards, shared = false) {
  const out = new Set();
  for (const code of raw) {
    let own = false, step = false; for (const n of boards) { const a = actOf(n, code); if (!a) continue; own = true; if (MOVES[a]) { step = true; out.add(MOVES[a]); } else out.add('Do:' + a); }
    if (step || /^Key[A-Z]$/.test(code) || /^Arrow/.test(code)) continue;
    if (own || !shared || (!taken(code) && (code === 'Enter' ? boards.includes(1) : boards.includes(0)))) out.add(code);
  }
  return out;
}

/** Меню и дневник слушают обе половины клавиатуры: ходьба — это стрелки, «говорить, взять» — ENTER. busy — буквы, у которых на этом экране своё дело. */
export function menuKeys(raw, busy = []) {
  const out = new Set(raw); for (const code of raw) if (!busy.includes(code) && !/^(Arrow|Enter$|Space$)/.test(code)) for (const n of [0, 1]) { const a = actOf(n, code); if (MOVES[a]) out.add(MOVES[a]); else if (a === 'use') out.add('Enter'); }
  return out;
}
