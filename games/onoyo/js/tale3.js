// История, часть третья — «Чужое утро»: замковый город, чёрный замок, дальние покои и три развязки. Здесь только дела: что меняется после разговора. Слова — в text.js.
// S.f.final — чем всё кончилось: 'keeper' (Яоми заплатила одна), 'night' (утра нет), 'four' (плату разделили).
import { TEXT } from './text.js';

/** Страница, с которой уходят буквы: level — сколько из десяти уже пропало. */
export const blot = (s, level) => [...s].map((c, i) => (/[а-яё]/i.test(c) && (i * 7 + (i >> 2) * 3) % 10 < level ? '·' : c)).join('');

const day = (S) => S.f.final === 'keeper' || S.f.final === 'four';
const wide = (S) => S.f.tomoe === 'alive' && S.f.ito === 'alive';   // все, кто хранил части катаны, живы — плату есть с кем делить

/** Условия реплик: так они названы в text.js, а так проверяются. */
export const WHEN = {
  'если журавлика не донесли': (S) => !!S.f.craneLate,
  'если дневник не дочитан': (S) => S.q('diary') !== -1,
  'если дневник дочитан': (S) => S.q('diary') === -1,
  'если письмо Синдзи взято': (S) => S.q('letter') !== undefined,
  'если письмо дошло': (S) => S.q('letter') === -1,
  'если лестницу ещё не отнесли': (S) => S.q('evening') === 1,
  'если рассвет на четверых': (S) => S.f.final === 'four',
  'если не рассвет на четверых': (S) => S.f.final !== 'four',
  'если утро наступило': day,
  'если утро не наступило': (S) => !day(S),
  'если узел на имя': (S) => S.f.knot === 'name',
  'если узел не на имя': (S) => S.f.knot !== 'name',
  'если узел на цель': (S) => S.f.knot === 'why',
  'если узел на жену': (S) => S.f.knot === 'wife',
  'если лекарь признался': (S) => S.f.doctor,
  'если сундук имён открыт': (S) => S.f.kuroPaper,
  'если отвар дошёл': (S) => S.f.cure,
  'если отвар не дошёл': (S) => !S.f.cure,
  'если Сидзуку выздоровела': (S) => S.f.final === 'four' || S.f.cure,
  'если Сидзуку ещё болеет': (S) => S.f.final !== 'four' && !S.f.cure,
  // дополнения
  'если Тё не найден': (S) => !S.f.choTrue,
  'если Тё найден': (S) => S.f.choTrue,
  'если вещи Сэйрана не собраны': (S) => !S.f.relics,
  'если сёстры помирились': (S) => S.q('teapot') === -1,
  'если капитан Хагу жив': (S) => S.f.hagu !== 'dead',
  'если капитана Хагу нет': (S) => S.f.hagu === 'dead',
};

/** mems — воспоминания из журнала: их клинок просит в развязке «Хранительница». */
export const do3 = (mems) => ({
  tomoeGate: (S) => { S.f.gate = 1; S.end('gates', ['hunter']); S.begin('city'); },
  gateBar: (S) => { S.f.gate = 1; S.end('gates', ['hunter']); S.begin('city'); S.camp('noise'); },
  cap0: (S) => { S.begin('city'); S.to('city', 1); },
  capYes: (S) => { S.end('city', ['crit']); S.begin('castle'); },
  yasu0: (S) => { S.f.pw_bird = 1; },
  mon0: (S) => { S.f.pw_air = 1; },
  riku0: (S) => { S.f.pw_call = 1; },
  riku1: (S) => { S.take('dango'); S.give('ladder'); S.to('evening', 1); },
  tami0: (S) => { S.begin('evening'); S.give('dango'); },
  tami2: (S) => S.end('evening', ['haste']),
  heizo1: (S) => { S.take('ladder'); S.f.heizo = 1; S.to('evening', 2); },
  gem0: (S) => { S.f.daughter = 1; S.f.doctor = 1; S.begin('cure'); },
  gem2: (S) => { S.take('herb', 3); S.give('potion'); S.to('cure', 2); },
  bunta0: (S) => S.begin('names'),
  buntaGive: (S) => { S.f.names = 'give'; return 'buntaEnd'; },
  buntaRead: (S) => { S.f.names = 'read'; return 'buntaEnd'; },
  buntaEnd: (S) => { S.take('scrolls'); S.end('names', ['shade', 'pierce']); },
  chest0: (S) => { S.begin('names'); S.give('scrolls'); S.to('names', 1); S.f.kuroPaper = 1; },
  kuroOut: (S) => S.to('castle', 2),
  kuroAsk: (S) => { S.f.kuro = 'ask'; return 'kuroGive'; },
  kuroTake: (S) => { S.f.kuro = 'take'; return 'kuroGive'; },
  kuroGive: (S) => { S.f.daughter = 1; S.fell(false); S.give('dawn'); S.end('castle', ['blade']); S.boon('dawn'); S.begin('dawn'); },
  roomsIn: (S) => S.to('dawn', 1),
  mats0: (S) => { S.f.matsu = 1; S.give('oil'); },
  matsCure: (S) => { S.take('potion'); S.f.cure = 1; S.end('cure', ['leech']); },
  choose: (S) => (S.f.final ? 'chooseAgain' : 'chooseFirst'),
  chooseFirst: (S) => (wide(S) ? 'chooseWide' : 'chooseTwo'),
  chooseAgain: (S) => (wide(S) ? 'chooseWide' : 'chooseTwo'),
  endKeep: [mems.map((m, i) => [TEXT.story.journal, blot(m, 2 + i * 2)]), (S) => { S.f.final = 'keeper'; S.shine(); }, () => 'finKeep'],
  finKeep: () => 'titles',
  endNight: [(S) => { S.f.final = 'night'; S.shine(); }, () => 'finNight'],
  finNight: () => 'titles',
  endFour: [(S) => { S.f.final = 'four'; S.shine(); }, () => 'finFour'],
  finFour: () => 'titles',
  finAll: (S) => { S.end('dawn'); S.f.done = 1; return 'addons'; },
});
