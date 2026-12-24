// Рисует лист товаров client/assets/sprites/goods.png и печатает места спрайтов для rendering/sprite-catalog.js.
//
//   node supermarket/tools/draw-goods.mjs
//
// Стиль — как у товаров атласа: приглушённые цвета, тёмный контур, блик сверху слева. Фигура задаётся заливкой
// (символ — цвет из PALETTE, точка — прозрачно), контур в один пиксель вокруг неё добавляется сам.

import { fileURLToPath } from 'node:url';
import { writePng } from './png.mjs';

const OUT = fileURLToPath(new URL('../client/assets/sprites/goods.png', import.meta.url));
const SHEET_W = 128;

const PALETTE = {
  '#': '7d7390', '%': '8b8fb0', // контуры
  W: 'fff7f0', w: 'e6e1f2', g: 'cbbfcf', G: 'ada3b9', // белый и серые
  r: 'f0abab', R: 'e08a92', d: 'c0707f', // красный
  o: 'ffcabb', O: 'f5b183', a: 'dd9368', // оранжевый
  y: 'ffe5ba', Y: 'f6d28c', b: 'd9ab6b', // жёлтый
  c: 'c8dcbe', C: '97c4aa', e: '76a58c', E: '9ea676', // зелёный
  t: 'a0cac2', T: '87afbb', // бирюзовый
  s: 'a6c7e7', S: '97abd4', n: '7b8ac6', // синий
  v: 'caaff5', V: 'b5a5d3', q: '9a82bd', // фиолетовый
  p: 'ffd9f4', P: 'ebaebc', m: 'c19caf', M: 'ad80a6', // розовый
  k: 'd9b38c', K: 'a36637', x: '815534', // коричневый
};

/** Прямоугольник цвета с узором строк: fill(4, 2, 'r') → ['rrrr', 'rrrr']. */
const fill = (w, h, c) => Array.from({ length: h }, () => c.repeat(w));

/** Упаковка: полосы [высота, цвет], слева светлая грань, справа тень, поверх — рисунок и «надпись». */
function pack(w, bands, { art = [], at = [0, 0], light = 'W', shade = '', label = null } = {}) {
  const rows = bands.flatMap(([h, c]) => fill(w, h, c)).map((r) => [...r]);
  if (shade) for (const r of rows) r[w - 1] = shade;
  if (light) rows.forEach((r, i) => { if (i > 0 && i < rows.length - 1) r[0] = light; });
  // Надпись — штрихи через один, как на товарах атласа.
  if (label) {
    const [y, x0, x1, ink, paper] = label;
    for (let x = x0; x <= x1; x += 1) {
      rows[y][x] = x % 2 ? ink : paper;
      rows[y + 1][x] = (x * 3) % 4 < 2 ? ink : paper;
    }
  }
  art.forEach((line, y) => [...line].forEach((c, x) => { if (c !== '.') rows[y + at[1]][x + at[0]] = c; }));
  return rows.map((r) => r.join(''));
}

/** Складывает части по вертикали, выравнивая по центру. */
function stack(...parts) {
  const w = Math.max(...parts.map((p) => p[0].length));
  return parts.flat().map((line) => {
    const left = Math.floor((w - line.length) / 2);
    return '.'.repeat(left) + line + '.'.repeat(w - line.length - left);
  });
}

const SPRITES = {
  // ---------- овощи и фрукты ----------
  tomatoes: [
    '....e.......',
    '..reCerR....',
    '.rWrCrrRR...',
    'rWrrrrrRRd..',
    'rrrrrrRRRCe.',
    'rrrrrRRRrCrR',
    'RrrrRRRrWrRR',
    '.RRRRRdrrRRd',
    '..dRRd.RRRd.',
  ],
  cucumbers: [
    '.......cCC..',
    '......cCCCe.',
    '.....cWCCCe.',
    '..cC#cCCeCe.',
    '.cCC#cCCCCe.',
    '.cWCC#cCCCe.',
    '.cCCe#CCeCe.',
    '.cCCC#CCCCe.',
    '.cCeC#CCCe..',
    '..CCCe#ee...',
    '...ee.......',
  ],
  potatoes: [
    '...yyk......',
    '.yyykkkk....',
    'yyykbkkkk...',
    'yykkkkkkbyyk',
    'kkkkbkkkyykk',
    'bkkkkkkykkbk',
    '.bkkbkkkkkkk',
    '..bbkkkbkkb.',
    '.....bbbbb..',
  ],
  carrots: [
    '.e..C.......',
    'CeCeC.......',
    '.CeCe.......',
    '..oOeC......',
    '.oOOOeCe....',
    '.oOaOOoOe...',
    '..OOOaOOO...',
    '..oOOOOaOO..',
    '...oOOOOOO..',
    '....OaOOaOO.',
    '.....OO.OOa.',
    '......O..Oa.',
  ],
  onions: [
    '....k.......',
    '....kk......',
    '...ykb...k..',
    '..yYYbk..k..',
    '.yYYkYbk.kb.',
    'yYYYkYYbyYb.',
    'yYYkYYYyYkbk',
    'YYYkYYbYYkYb',
    '.bYYkYbYkYYb',
    '..bbbb.bbbb.',
  ],
  cabbage: [
    '....cccc....',
    '..ccWcccCC..',
    '.cWcccCccCC.',
    'ccWccCcccCCe',
    'cccCccccCccC',
    'cWcccCccCccC',
    'CccCcccCcccC',
    'CCccCccCccCe',
    '.CCccCcccCe.',
    '..CCCCCCee..',
    '....eeee....',
  ],
  apples: [
    '....x..e....',
    '....xeC.....',
    '..rrxrrr....',
    '.rWrrrrRR...',
    'rWrrrrrRRd..',
    'rrrrrrrRccC.',
    'rrrrrrRcWcCC',
    'RrrrrRRccccC',
    '.RRRRRdcccCC',
    '..dRdd.CCCe.',
  ],
  bananas: [
    '.........xx.',
    '.........bx.',
    '........yYb.',
    'x......yYYb.',
    'yY....yYYbb.',
    'yYYYyyYYYbY.',
    '.yYYYYYYbYY.',
    '.bYYYYbbYYb.',
    '..bbbbYYYb..',
    '...YYYYbb...',
  ],
  oranges: [
    '...eC.......',
    '..OOCOO.....',
    '.oWOOOOa....',
    'oWOOOOOOa...',
    'oOOOOOOoOOO.',
    'OOOOOOoWOOOa',
    'OOOOOaoOOOOa',
    '.aOOaaOOOOOa',
    '..aaa.aOOaa.',
  ],
  lemons: [
    '....yYY.....',
    '..yWYYYY....',
    '.yWYYYYYYb..',
    'yYYYYYYYb...',
    'YYYYYyYYY...',
    '.bYbyWYYYY..',
    '...yYYYYYYYb',
    '....bYYYYYb.',
    '......bbb...',
  ],
  grapes: [
    '.....x......',
    '.CC..xCe....',
    'CcCCxCCCe...',
    '.vVvVqvVe...',
    'vWVvWVvWVq..',
    '.VqVVqVVq...',
    '.vVvVqvVq...',
    '.vWVvWVqq...',
    '..VqVVq.....',
    '...vVqq.....',
    '....Vq......',
  ],
  watermelon: [
    'CWWWWWWWWWWC',
    'CcrrrrrrrrcC',
    'ecrrxrrxrrce',
    '.ecrrrrrrce.',
    '.eCcrxrrcCe.',
    '..eCccccCe..',
    '...eeCCee...',
    '.....ee.....',
  ],

  // ---------- молочное ----------
  milk: stack(
    ['.ssss.', 'ssssss', 'SssssS'],
    pack(9, [[1, 'w'], [5, 'W'], [4, 's'], [2, 'S']], { shade: 'g', label: [2, 2, 6, 'n', 'W'], art: ['.WW.', 'WWWW', '.WW.'], at: [3, 6] }),
  ),
  kefir: stack(
    ['ccc', 'CCC'],
    ['.WWWW.'],
    pack(8, [[3, 'W'], [5, 'c'], [3, 'W'], [1, 'g']], { shade: 'g', label: [4, 1, 6, 'e', 'W'] }),
  ),
  yogurt: stack(
    ['wwwwwwwwww', 'GgggggggGG'],
    pack(8, [[2, 'p'], [4, 'W'], [2, 'P']], { shade: 'm', art: ['.C..', 'rrR.', 'RrRd', '.Rd.'], at: [2, 2] }),
  ),
  cheese: [
    '.........yy.',
    '......yyyyYb',
    '...yyyyyYYYb',
    'yyyyyYYYYYYb',
    'YYYYYYYYYYYb',
    'YYbbYYYYbYYb',
    'YYbYYYYYYYYb',
    'YYYYYbbYYYYb',
    'YbYYYbYYYbYb',
    'bbbbbbbbbbbb',
  ],
  'cottage-cheese': stack(
    pack(13, [[2, 's'], [5, 'W'], [2, 's'], [1, 'S']], { shade: 'S', label: [3, 2, 10, 'n', 'W'], art: ['.W.WW.', 'WWWWWW'], at: [3, 6] }),
  ),
  'sour-cream': stack(
    ['tttttttttt', 'TTTTTTTTTT'],
    pack(8, [[2, 'W'], [4, 'W'], [2, 't'], [1, 'T']], { shade: 'g', label: [2, 1, 6, 'T', 'W'], art: ['.WW.'], at: [2, 6] }),
  ),

  // ---------- напитки ----------
  water: stack(
    ['nnn'],
    ['sws'],
    ['.sws.', 'swssS'],
    pack(7, [[2, 's'], [4, 'S'], [6, 's'], [1, 'S']], { light: 'w', shade: 'S', art: ['WWWWW', '.nWn.', 'WWWWW'], at: [1, 3] }),
  ),
  cola: stack(
    ['RRR'],
    ['xKx'],
    ['.xKx.', 'xKKxx'],
    pack(7, [[2, 'x'], [5, 'R'], [4, 'x'], [1, 'x']], { light: 'K', shade: 'x', art: ['RRRRRR', 'WRWRWR', 'RWRWRR', 'RRRRRR'], at: [0, 3] }),
  ),
  lemonade: stack(
    ['OOO'],
    ['yyy'],
    ['.yyY.', 'yWyyY'],
    pack(7, [[2, 'y'], [5, 'W'], [4, 'y'], [1, 'Y']], { shade: 'Y', art: ['.YY.', 'YyyY', '.YYe'], at: [1, 3] }),
  ),
  'orange-juice': stack(
    ['.WWWW.', 'OOOOOO'],
    pack(8, [[4, 'O'], [7, 'W'], [3, 'O']], { shade: 'a', light: 'o', label: [1, 2, 6, 'W', 'a'], art: ['..e..', '.OOO.', 'OoOOa', 'OOOOa', '.aaa.'], at: [2, 5] }),
  ),
  'iced-tea': stack(
    ['CCC'],
    ['kkk'],
    ['.kKk.'],
    pack(7, [[2, 'k'], [6, 'c'], [4, 'k'], [1, 'K']], { light: 'y', shade: 'K', art: ['..e.', '.eCe', 'eCe.'], at: [1, 3] }),
  ),
  'energy-drink': stack(
    ['wgggG'],
    pack(7, [[3, 'n'], [6, 'q'], [3, 'n']], { light: 'S', shade: '#', art: ['..YY', '.YY.', 'YYYY', '.YY.', 'YY..'], at: [1, 3] }),
    ['gggGG'],
  ),

  // ---------- мясо и рыба ----------
  sausages: [
    '....PPr.....',
    '..PPWWrRPPr.',
    '.PWWrrR#PPrR',
    'PWrrR#PWWrrR',
    'PPrR#PWrrR#.',
    'rrR#PWrrR#Pr',
    '.R.PPrrR#PWr',
    '...PPrR#PWrR',
    '...rrR#PPrrR',
    '....R..rrRR.',
  ],
  salami: [
    '.........dd.',
    '.......RRRRd',
    '.....RRRRRRd',
    '...RRrRRRRRd',
    '.PPPRRRRRRd.',
    'PrWrPRRRRd..',
    'rWrrrPRRd...',
    'rrrWrPRd....',
    'PrWrrPd.....',
    '.PPPPd......',
  ],
  chicken: [
    '......ooOO..',
    '....oooOOOO.',
    '...oWooOOOOa',
    '..oWoooOOOOa',
    '.oooooOOOOOa',
    'ooOooOOOOOa.',
    'oOOOOOOOaa..',
    'WWOaaaaa....',
    'WWW.........',
    '.W..........',
  ],
  'minced-meat': stack(
    ['WWWWWWWWWWWWW'],
    pack(13, [[7, 'r'], [1, 'g']], { shade: 'G', art: ['rPrRrPrRrPr', 'PrRrPrRrPrR', 'rRrPrRrPrRr', 'RrPrRrPrRrP', 'rPrRrPrRrPr'], at: [1, 1] }),
  ),
  steak: [
    '...WWWWW....',
    '.WWrrrrrWW..',
    'WrrrrWrrrrW.',
    'WrRrWrrRrrrW',
    'WrrWrrrrrWrW',
    'WrrrrRrrWrrW',
    '.WrrrrrWrrdW',
    '..WWrrrrrdW.',
    '....WWWWWW..',
  ],
  salmon: [
    '.....SSSSs..',
    '...SSssssss.',
    '..OOoOOoOOsS',
    '.OoOOoOOoOOS',
    'OoOOoOOoOOoO',
    'OOoOOoOOoOOa',
    'aOOoOOoOOaa.',
    '.aaaaaaaa...',
  ],

  // ---------- заморозка ----------
  dumplings: pack(13, [[2, 's'], [5, 'n'], [8, 'S'], [2, 's']], {
    light: 's', shade: 'n', label: [3, 2, 10, 'W', 'n'],
    art: ['..WWW....', '.WyyWWWW.', 'WyWWyWyyW', '.WWWWyWWy', '..yy.WWyy'], at: [2, 9],
  }),
  'ice-cream': [
    '...ppPP...',
    '..pWppPP..',
    '.pWpppPPm.',
    '.ppppPPPm.',
    'yyWyypPPPm',
    'yWyyyyYPPm',
    'yyyyyYYYb.',
    '.kbkbkbk..',
    '..kkbkb...',
    '..kbkbk...',
    '...kbk....',
    '...bkb....',
    '....k.....',
  ],
  pizza: pack(15, [[2, 'R'], [10, 'o'], [2, 'R']], {
    light: 'r', shade: 'd',
    art: ['..kkkkk..', '.kYYrYYk.', 'kYrYYYeYk', 'kYYeYrYYk', 'kYrYYYYrk', 'kYYYreYYk', '.kYrYYYk.', '..kkkkk..'], at: [3, 3],
  }),
  'fish-sticks': pack(13, [[2, 's'], [4, 'S'], [5, 'W'], [2, 's']], {
    light: 's', shade: 'n', label: [3, 2, 10, 'W', 'n'], art: ['YbYbYbYbY', 'yYyYyYyYy', 'yYyYyYyYy', 'YbYbYbYbY'], at: [2, 7],
  }),
  'frozen-berries': pack(12, [[2, 'v'], [5, 'q'], [8, 'V'], [2, 'v']], {
    light: 'v', shade: 'q', label: [3, 2, 9, 'W', 'q'],
    art: ['.rR..nq.', 'rRRdnnqq', '.dd.rRq.', 'nnqrRRd.', 'nqq.dd..'], at: [2, 9],
  }),
  'french-fries': pack(12, [[2, 'y'], [5, 'R'], [8, 'r'], [2, 'R']], {
    light: 'o', shade: 'd', label: [3, 2, 9, 'W', 'R'],
    art: ['.Y.Y.Y.Y', 'YYbYYbYY', 'YYbYYbYY', 'YYbYYbYY', '.dddddd.'], at: [2, 8],
  }),

  // ---------- сладости и снеки ----------
  chocolate: pack(13, [[2, 'x'], [4, 'q'], [2, 'x']], { light: 'K', shade: 'x', label: [3, 2, 10, 'Y', 'q'] }),
  cookies: pack(13, [[2, 'b'], [4, 'k'], [6, 'y'], [2, 'b']], {
    light: 'y', shade: 'b', label: [3, 2, 10, 'x', 'W'], art: ['..kbk.kkb', '.kxkkbxkk', '.kkkxkkxk', '..bkk.kbk'], at: [1, 7],
  }),
  candies: pack(12, [[2, 'p'], [4, 'M'], [7, 'P'], [2, 'p']], {
    light: 'p', shade: 'm', label: [3, 2, 9, 'W', 'M'], art: ['R.rR.RsS', '.RrRR.ss', 'yY..cC.S', 'YyY.CcC.'], at: [2, 8],
  }),
  chips: stack(
    ['wWwWwWwWwWw'],
    pack(12, [[2, 'O'], [4, 'R'], [8, 'O'], [2, 'a']], {
      light: 'o', shade: 'a', label: [3, 2, 9, 'W', 'R'], art: ['.yYY....', 'yYyYYyY.', 'YYYYyYyY', '.bb.YYYY', '....bbb.'], at: [2, 8],
    }),
    ['wWwWwWwWwWw'],
  ),
  nuts: pack(11, [[2, 'k'], [5, 'K'], [6, 'y'], [2, 'k']], {
    light: 'k', shade: 'x', label: [3, 2, 8, 'y', 'K'], art: ['.kK..kk', 'kkKKkKK', '.KkkKK.', '..kKKkK'], at: [2, 8],
  }),
  gingerbread: [
    '...kkkkkk...',
    '.kkWWkWWkkb.',
    'kkWkWkWkWkkb',
    'kkkWkWkWkkkb',
    'bkkkkkkkkkbb',
    'bbkkkkkkbbkk',
    'kkbbbbbbkWWk',
    'kWkWkkbkWkkb',
    'bkWkWkbkkkbb',
    '.bbbbb..bbb.',
  ],

  // ---------- для дома ----------
  'toilet-paper': [
    '.WWWWWWWWWw.',
    'WWwgggggwWWg',
    'WWgGkkkGgWWg',
    'WWwgggggwWWg',
    'WWWWWWWWWWgg',
    'WwWWwWWwWWgg',
    'WWWWWWWWWWgg',
    'WWwWWwWWwWgg',
    'WWWWWWWWWWgg',
    '.WWWWWWWWgg.',
  ],
  soap: pack(13, [[2, 'p'], [4, 'W'], [2, 'P']], { light: 'p', shade: 'm', label: [2, 1, 7, 'M', 'W'], art: ['.C.', 'PRP', '.P.'], at: [9, 2] }),
  shampoo: stack(
    ['MMM', 'mmm'],
    pack(8, [[2, 'v'], [6, 'W'], [5, 'v'], [1, 'q']], { light: 'p', shade: 'V', label: [3, 2, 6, 'q', 'W'], art: ['.p.', 'pMp', '.p.'], at: [3, 5] }),
  ),
  toothpaste: pack(15, [[1, 't'], [5, 'W'], [1, 'T']], {
    light: 'n', shade: 't', label: [2, 2, 8, 'T', 'W'], art: ['sW.', 'ssS', 'WsS'], at: [11, 2],
  }),
  'washing-powder': pack(14, [[2, 's'], [5, 'S'], [8, 'n'], [2, 's']], {
    light: 's', shade: 'n', label: [3, 2, 11, 'W', 'n'],
    art: ['...WW...', '.sWWWWs.', 'WWssssWW', 'WWsWWsWW', '.sWWWWs.', '...WW...'], at: [3, 8],
  }),
  'dish-soap': stack(
    ['WWW.', '.WW.'],
    ['CCCC'],
    ['.cccC.'],
    pack(8, [[2, 'c'], [6, 'W'], [3, 'c'], [1, 'C']], { light: 'W', shade: 'C', art: ['..Y..', '.YYY.', 'CCCCC', '.sWs.'], at: [1, 3] }),
  ),
  // ---------- выпечка ----------
  baguette: [
    '..........ybb.',
    '........yyYbk.',
    '.......yYkYbb.',
    '......yYYYkbk.',
    '.....yYkYYbk..',
    '....yYYYkbb...',
    '...yYkYYbk....',
    '..yYYYkbk.....',
    '.yYkYYbk......',
    '.YYYkbk.......',
    '.bYbkk........',
    '..bkk.........',
  ],
  croissant: [
    '....yYYYb.....',
    '..yYYbYYYbY...',
    '.yYYbYYYYbYYb.',
    '.YYbYYbbYYbYYb',
    'yYbYYbkkbYYbYb',
    'YYbYbk..kbYbYk',
    'YbYYb....bYYbk',
    'YbYb......bYbk',
    'bYbk......kbbk',
    '.bk........kk.',
  ],
  'cinnamon-roll': [
    '...yYYYYYb..',
    '.yYkkkkkYYb.',
    '.YkYYYYYkYYb',
    'yYkYkkkYkYYb',
    'YkYkYWWkYkYb',
    'YkYkWYkYYkYb',
    'YYkYYkkYkYbb',
    'WYYkkYYkYYbk',
    'YWWYYYWYYbbk',
    'bYYWWWYYbbk.',
    '.kbbbbbbkk..',
  ],
  'meat-pie': [
    '...yYYYYYb...',
    '.yYYYYYYYYYb.',
    'yYYbYbYbYbYYb',
    'YYbYbYbYbYYYb',
    'YYYYYYYYYYYbb',
    'bYYYYYYYYYbbk',
    '.bbYYYYYbbkk.',
    '...bbbbkkk...',
  ],
  donut: [
    '...pPPPPp...',
    '.pPPWPPsPPp.',
    '.PPsPPPPPYPm',
    'pPYPPmmPPPPm',
    'PPPPm..mPWPm',
    'PsPPm..mPPPm',
    'PPPPPmmPPsPm',
    'mPWPPPYPPPmk',
    'YmmPPsPPmmYk',
    '.YYmmmmmYYk.',
    '..kbbbbbkk..',
  ],
  cake: [
    '......rR......',
    '.....rWRd.....',
    '......RR......',
    '..WWpWWWpWWp..',
    '.WWWWWWWWWWWp.',
    '.pWpWWpWWpWpP.',
    '.PWPPWPPWPPPP.',
    '.pPPpPPpPPpPm.',
    '.YYYYYYYYYYYb.',
    '.WpWWpWWpWWpP.',
    '.YYYYYYYYYYYb.',
    '.bbbbbbbbbbbk.',
    'wWwWwWwWwWwWwW',
  ],
};

// ---------- картинка ----------

const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Фигура с контуром: сверху и слева — светлее, снизу и справа — темнее. */
function outline(rows) {
  const w = rows[0].length;
  const h = rows.length;
  rows.forEach((r, i) => { if (r.length !== w) throw new Error(`Строка ${i}: ширина ${r.length}, нужна ${w}: ${r}`); });
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && rows[y][x] !== '.' ? rows[y][x] : null);
  return Array.from({ length: h + 2 }, (_, j) => Array.from({ length: w + 2 }, (_, i) => {
    const [x, y] = [i - 1, j - 1];
    if (at(x, y)) return at(x, y);
    if (at(x, y - 1) || at(x - 1, y)) return '#';
    return at(x + 1, y) || at(x, y + 1) ? '%' : '.';
  }));
}

const placed = {};
const images = Object.entries(SPRITES).map(([id, rows]) => {
  try {
    return [id, outline(rows)];
  } catch (error) {
    throw new Error(`${id}: ${error.message}`);
  }
});
let x = 0;
let y = 0;
let line = 0;
for (const [id, image] of images) {
  const [w, h] = [image[0].length, image.length];
  if (x + w > SHEET_W) [x, y, line] = [0, y + line + 1, 0];
  placed[id] = [x, y, w, h];
  x += w + 1;
  line = Math.max(line, h);
}
const SHEET_H = y + line;
const pixels = Buffer.alloc(SHEET_W * SHEET_H * 4);
for (const [id, image] of images) {
  const [x0, y0] = placed[id];
  image.forEach((row, j) => row.forEach((c, i) => {
    if (c === '.') return;
    if (!PALETTE[c]) throw new Error(`${id}: нет цвета «${c}»`);
    pixels.set([...rgb(PALETTE[c]), 255], ((y0 + j) * SHEET_W + x0 + i) * 4);
  }));
}

writePng(OUT, SHEET_W, SHEET_H, pixels);

console.log(`// goods.png ${SHEET_W}×${SHEET_H}`);
for (const [id, rect] of Object.entries(placed)) console.log(`  ${id.includes('-') ? `'${id}'` : id}: [${rect.join(', ')}],`);
