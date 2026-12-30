// Подсказки под руку: чем играют за этим экраном и как там зовётся кнопка. Сами слова — в text.js: keyboard, pad, touch и both.
import { TEXT } from './text.js';
import { DEVS, isKeys, namesOf } from './keys.js';

/** Чем играет игрок i: 'keyboard', 'pad' или 'touch'. За общим столом это его место, иначе — то, что трогали последним. */
export function deviceOf(g, i = 0) { const s = g.seats[i]; return s ? (isKeys(s.dev) ? 'keyboard' : 'pad') : g.touch ? 'touch' : g.pad ? 'pad' : 'keyboard'; }
/** Чем играют все за этим экраном; 'both' — сидят и с клавиатурой, и с геймпадом. */
export function devices(g) { const D = new Set(g.seats.map((s, i) => deviceOf(g, i))); return D.size > 1 ? 'both' : D.size ? [...D][0] : deviceOf(g); }

export const BRANDS = ['auto', 'xbox', 'ps4', 'ps5'];
/** Чей это геймпад — по имени, которое сообщает браузер. 054c — номер Sony, 05c4, 09cc и 0ba0 — DualShock 4. */
export function brandOf(id = '') {
  if (/045e|xbox|xinput/i.test(id) || !/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id)) return 'xbox';   // просто «Wireless Controller» зовётся геймпад PlayStation
  return /05c4|09cc|0ba0|dualshock|ps4/i.test(id) ? 'ps4' : 'ps5';
}
/** Как зовутся кнопки у игрока i; без i — на общих подсказках: по первому геймпаду за столом. */
export function brand(g, i) {
  if (g.brand && g.brand !== 'auto') return g.brand; const s = i === undefined ? g.seats.find((q) => !isKeys(q.dev)) : g.seats[i];
  return (g.brands && g.brands[s ? s.dev : 'last']) || 'xbox';
}
/** Чьи клавиши называть: игрока i, а без i — всех, кто сидит за клавиатурой. 0 — первый набор, 1 — второй; кто играет один, видит первый. */
export function boardsOf(g, i) { const L = (i === undefined ? g.seats : [g.seats[i]]).filter((s) => s && isKeys(s.dev)).map((s) => DEVS.indexOf(s.dev)); return L.length ? L.sort() : [0]; }
/** Вместо {A}, {LB}, {START} — имена кнопок с этого геймпада, вместо {atk}, {use}, {move} — клавиши; {2:atk} — клавиша второго игрока. Годятся и строка, и список строк. */
export function named(o, br = 'xbox', boards = [0], long = false) {
  if (Array.isArray(o)) return o.map((q) => named(q, br, boards, long)); if (typeof o !== 'string') return o;
  return o.replace(/\{([A-Z]+)\}/g, (all, k) => TEXT.padNames[br][k] || all).replace(/\{(?:([12]):)?([a-z]+)\}/g, (all, n, k) => [...new Set((n ? [n - 1] : boards).map((b) => namesOf(b, k, long)))].filter(Boolean).join(' / ') || all);
}
/** Подсказка из набора { keyboard, pad, touch, both }: для игрока i, а без i — для всех за этим экраном. twin — если за клавиатурой двое и слова нужны другие. Функция получает more. */
export function hint(set, g, i, ...more) {
  const B = boardsOf(g, i), dev = i === undefined ? devices(g) : deviceOf(g, i), s = dev === 'keyboard' && B.length > 1 && set.twin ? set.twin : set[dev]; return named(typeof s === 'function' ? s(...more) : s, brand(g, i), B);
}

/** Имя кнопки на устройстве: 'E', 'A' или 'E / A'. Пусто — нажимать там нечего. */
export function button(id, dev, br = 'xbox', boards = [0]) { const [k, p] = named(TEXT.buttons[id] || ['', ''], br, boards); return dev === 'both' ? [...new Set([k, p])].filter(Boolean).join(' / ') : dev === 'pad' ? p : dev === 'keyboard' ? k : ''; }
/** Одна кнопка для нескольких игроков рядом, list — их места: имена через косую, клавиатура первой, телефону — ничего. */
export function buttons(id, g, list) {
  const got = list.map((i) => [deviceOf(g, i), i]).filter(([d]) => d !== 'touch').sort((a, b) => (b[0] === 'keyboard') - (a[0] === 'keyboard'));
  return [...new Set(got.map(([d, i]) => button(id, d, brand(g, i), boardsOf(g, i))))].filter(Boolean).join(' / ');
}
