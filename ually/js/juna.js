// Юна: два низких хвостика, тёмный сарафан, светлые рукава. Рисунок точками: '#' — тёмная, '.' — светлая; контур вокруг добавляется сам.
// front — лицом вправо-вниз, back — спиной, вправо-вверх, side — боком, вправо; влево — те же рисунки, отражённые.
const HEAD = {
  front: ['    ######    ', '  ##########  ', '  ##########  ', ' ############ ', ' ####..#.#.## ', ' ###.......#  ', '  ##.#..#..#  ', '  ##.#..#..   ', ' ###.......## ', '####  ...  ###', '###    .    ##', '##           #'],
  back: ['    ######    ', '  ##########  ', '  ##########  ', ' ############ ', ' ############ ', ' ############ ', '  ##########  ', '  ##########  ', ' ############ ', '#### #### ####', '###        ###', '##          ##'],
  side: ['    ######    ', '   ########   ', '  ##########  ', '  ########### ', '  #######.##. ', '  ######..... ', '  ######..#.  ', '  #####...#.  ', ' ####........ ', '#####  .....  ', '####          ', '###           '],
};
/** Глаза: строка и столбцы верхней точки. При моргании она пропадает, остаётся нижняя. */
const EYES = { front: [6, [5, 8]], side: [6, [10]] };
const PHONES = {
  front: ['    ......    ', '  ..      ..  ', ' .          . ', ' .            ', ' .            ', '...          .', '...          .', '.#.          .', '.#.          .', '...           '],
  back: ['    ......    ', '  ..      ..  ', ' .          . ', ' .          . ', ' .          . ', '...        ...', '...        ...', '...        ...', '...        ...', '              '],
  // сбоку дужка видна с ребра, а чашка закрывает ухо целиком; тёмный ободок отделяет её от щеки
  side: ['    ...       ', '     ..       ', '     .        ', '     .        ', '     .        ', '    ...#      ', '   .....#     ', '   .....#     ', '   .....#     ', '   .....#     ', '    ...#      '],
  // на шее: дужка сзади, чашки спереди
  neckfront: ['   ..     ..  ', '   ...   ...  '], neckback: ['  ..........  ', '  .        .  '], neckside: ['   .......    ', '      ...     '],
};
const BODY = {
  front: ['     .###.    ', '    .#####.   ', '   ..#####..  ', '   ..#####..  ', '   . #####  . ', '    #######   ', '   #########  ', '   #########  ', '     .. ..    ', '     .. ..    ', '     ## ##    '],
  back: ['     .....    ', '    .#.#.#.   ', '   ..##.##..  ', '   ..#####..  ', '   . #####  . ', '    #######   ', '   #########  ', '   #########  ', '     .. ..    ', '     .. ..    ', '     ## ##    '],
};
// Вид сбоку складывается из частей. Шаг: ноги врозь, рука вперёд → ноги вместе → ноги врозь, рука назад → ноги вместе
const SIDE = {
  body: ['     ....     ', '     ####     ', '    ######    ', '    ######    ', '    ######    ', '    ######    ', '   ########   ', '   ########   '],
  arm: { down: ['      ..      ', '      ..      ', '      ..      ', '      ..      ', '      ..      '], fore: ['      ..      ', '       ..     ', '        ..    ', '         ..   '], back: ['      ..      ', '     ..       ', '    ..        ', '   ..         '] },
  legs: { stand: ['     ..       ', '     ..       ', '     ###      '], apart: ['    ..  ..    ', '   ..    ..   ', '  ##     ###  '], pass: ['     ...      ', '   ##..       ', '     ###      '] },
};

/** Складывает рисунки один на другой: верхний закрывает нижний. */
export function stack(...layers) {
  const h = Math.max(...layers.map(([rows, , dy = 0]) => rows.length + dy)), w = Math.max(...layers.map(([rows, dx = 0]) => Math.max(...rows.map((r) => r.length)) + dx)), g = Array.from({ length: h }, () => Array(w).fill(' '));
  for (const [rows, dx = 0, dy = 0] of layers) rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== ' ') g[y + dy][x + dx] = c; })); return g.map((r) => r.join(''));
}
/** Спереди и сзади на шаге одна нога приподнята на точку: left — левая. */
function lift(body, left) {
  const n = body.length, low = body.slice(n - 3), half = (r, l) => (l ? r.slice(0, 7) : r.slice(7)), up = (l) => [half(low[1], l), half(low[2], l), ' '.repeat(7)], stay = (l) => low.map((r) => half(r, l)), a = left ? up(true) : stay(true), b = left ? stay(false) : up(false); return [...body.slice(0, n - 3), ...a.map((l, i) => l + b[i])];
}
const torso = (face, step) => (face === 'side' ? stack([SIDE.legs[!step ? 'stand' : step % 2 ? 'apart' : 'pass'], 0, 8], [SIDE.body], [SIDE.arm[step === 1 ? 'fore' : step === 3 ? 'back' : 'down'], 0, 2]) : step === 1 ? lift(BODY[face], true) : step === 3 ? lift(BODY[face], false) : BODY[face]);
const made = new Map();
/** Готовый рисунок: face — 'front', 'back' или 'side', step — 0 стоит, 1–4 шаг, phones — 'on', 'neck' или '', blink — глаза закрыты. */
export function figure({ face = 'front', step = 0, phones = '', blink = false } = {}) {
  const key = [face, step, phones, blink].join(); if (made.has(key)) return made.get(key); let head = HEAD[face];
  if (blink && EYES[face]) { const [row, cols] = EYES[face]; head = head.map((r, y) => (y === row ? [...r].map((c, x) => (cols.includes(x) ? '.' : c)).join('') : r)); }
  const dip = step % 2, L = [[torso(face, step), 0, 12], [head, 0, 1 + dip]]; if (phones === 'on') L.push([PHONES[face], 0, dip]); if (phones === 'neck') L.push([PHONES['neck' + face], 0, 11 + dip]);
  const rows = stack(...L); made.set(key, rows); return rows;
}
