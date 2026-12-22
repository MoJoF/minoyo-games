// Подсказки под руку: чем играют за этим экраном и как там зовётся кнопка. Сами слова — в text.js: keyboard, pad, touch и both.
import { TEXT } from './text.js';

/** Чем играет игрок i: 'keyboard', 'pad' или 'touch'. За общим столом это его место, иначе — то, что трогали последним. */
export function deviceOf(g, i = 0) { const s = g.seats[i]; return s ? (s.dev === 'kb' ? 'keyboard' : 'pad') : g.touch ? 'touch' : g.pad ? 'pad' : 'keyboard'; }
/** Чем играют все за этим экраном; 'both' — сидят и с клавиатурой, и с геймпадом. */
export function devices(g) { const D = new Set(g.seats.map((s, i) => deviceOf(g, i))); return D.size > 1 ? 'both' : D.size ? [...D][0] : deviceOf(g); }
/** Имя кнопки на устройстве: 'E', 'A' или 'E / A'. Пусто — нажимать там нечего. */
export function button(id, dev) { const [k, p] = TEXT.buttons[id] || ['', '']; return dev === 'both' ? [...new Set([k, p])].filter(Boolean).join(' / ') : dev === 'pad' ? p : dev === 'keyboard' ? k : ''; }
