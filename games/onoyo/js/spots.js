// Вопросы на карте: разбойничьи станы, придорожные алтари, бродячие мечники, клады и случайные встречи. Здесь — где они стоят и из чего сделаны; что делают — в road.js, слова — в text.js.
// Вопрос появляется на карте, когда о нём прочли на доске объявлений, когда в месте загорелся большой фонарь или когда героиня прошла рядом. Состояние — T.poi: 1 — отмечен, 2 — раскрыт.
import { TEXT } from './text.js';
import { makeRng } from './math.js';
import { chat } from './homes.js';
import { HOSTS } from './misoka.js';

/** Случайные встречи каждой земли. Какая на каком месте — решает жребий истории T.dice: у каждого прохождения свой порядок. */
export const POOL = {
  home: ['biwa', 'cow', 'fox', 'deserter', 'peddler', 'match', 'riddler', 'pilgrims', 'parcel', 'wounded', 'toll', 'painter'],
  inn: ['umbrella', 'noshade'],
  noon: ['dreams', 'loneshade', 'waiter'],
};
/** Кто как выглядит; mark — не человек, а находка; foes — кто нападёт, если до этого дойдёт. */
const EVENTS = {
  biwa: { look: 'biwa', job: 'sit' }, cow: { look: 'man', beast: 'cow' }, fox: { look: 'fox', critter: true }, deserter: { look: 'deserter', foes: ['spear', 'swordsman', 'swordsman'] }, peddler: { look: 'peddler' }, match: { look: 'match' }, riddler: { look: 'riddler', job: 'sit' },
  pilgrims: { look: 'pilgrim', foes: ['assassin', 'assassin', 'swordsman'] }, parcel: { mark: 'bundle' }, wounded: { look: 'wounded', job: 'sit' }, toll: { look: 'toll', foes: ['ronin', 'swordsman'] }, painter: { look: 'painter' },
  umbrella: { mark: 'umbrella' }, noshade: { look: 'noshade' }, dreams: { look: 'dreams' }, loneshade: { mark: 'shade' }, waiter: { look: 'waiter', job: 'sit' },
};

/** Вид: camp — стан с сундуком, jizo — алтарь, duel — бродячий мечник, dig — клад, event — случайная встреча, task — место заказа с доски. */
export const SPOTS = {
  // разбойничьи станы
  pockCamp: ['plain', -7, 28, 'camp', { foes: ['ronin', 'swordsman', 'swordsman', 'archer'], k: 1.25, mon: 14 }],
  tollCamp: ['garden', 11, -23, 'camp', { foes: ['spear', 'swordsman', 'archer'], mon: 16, gift: ['thorn', 'crit'] }],
  wolfCamp: ['snow', -30, 6, 'camp', { foes: ['ronin', 'spear', 'archer'], mon: 20, gift: ['fury', 'blade'] }],
  millCamp: ['mill', -16, 21, 'camp', { foes: ['assassin', 'assassin', 'caster'], mon: 22, gift: ['hunter', 'blade'] }],
  leafCamp: ['tea', -26, -24, 'camp', { foes: ['ronin', 'swordsman', 'swordsman', 'archer'], mon: 24, gift: ['spark', 'blade'] }],
  // придорожные алтари
  jizoVillage: ['village', -3.6, -24, 'jizo'], jizoSwamp: ['swamp', -13, -10, 'jizo'], jizoTemple: ['temple', -16, 22, 'jizo'], jizoSnow: ['snow', -9, 26, 'jizo'], jizoCross: ['cross', -21, 7, 'jizo'], jizoSalt: ['salt', -28, 25, 'jizo'],
  // бродячие мечники
  duelHollow: ['hollow', -26, 1, 'duel', { who: 'itami', foe: 'ronin', k: 1.7, mon: 12, gift: ['echo', 'blade'] }],
  duelTown: ['town', -20, 27, 'duel', { who: 'sanzo', foe: 'swordsman', k: 2.6, mon: 16, gift: ['crit', 'blade'] }],
  duelSwords: ['swords', -28, 14, 'duel', { who: 'oiku', foe: 'spear', k: 2.4, mon: 16, gift: ['stone', 'heart'] }],
  // клады: где копать, написано на досках
  digPlain: ['plain', -27, 30, 'dig', { note: 'note:plain3', mon: 26, gift: ['wind', 'heart'] }],
  digHarbor: ['harbor', -34, -24, 'dig', { note: 'note:harbor3', mon: 30, gift: ['mirror', 'heart'] }],
  // случайные встречи
  evVillage: ['village', -8, 21, 'event'], evPlain: ['plain', 13, 27, 'event'], evSwamp: ['swamp', -1, 5, 'event'], evGarden: ['garden', -14, -18, 'event'], evHollow: ['hollow', -10, 36, 'event'], evHarbor: ['harbor', -10, 8, 'event'], evPass: ['pass', -5, 0, 'event'], evTheatre: ['theatre', -27, 30, 'event'], evTown: ['town', 0, 17, 'event'], evSprings: ['springs', 0, -7, 'event'],
  evCross: ['cross', -12, 14, 'event'], evQuay: ['quay', 0, 9, 'event'], evTea: ['tea', 1, 20, 'event'], evSalt: ['salt', -22, -2, 'event'],
  // заказы с досок
  miyuLost: ['plain', -2, -30, 'task', { q: 'ribbon' }], tobeiCart: ['plain', -36, 6, 'task', { q: 'convoy' }], pupLost: ['pass', -22, 38, 'task', { q: 'pup' }], thirdDoor: ['inn', -22, -6, 'task', { q: 'vigil' }],
};
/** О каких местах рассказывает доска. */
export const REGION = { village: ['village', 'estate', 'garden', 'swamp'], plain: ['plain', 'hollow', 'temple', 'springs'], harbor: ['harbor', 'theatre', 'swamp'], snow: ['snow', 'pass'], town: ['town', 'castle', 'swords', 'temple'], inn: ['inn', 'mill', 'bride', 'cross'], quay: ['quay', 'tea', 'salt', 'palace', 'cape'] };
/** Доски объявлений: [x, z, поворот]. */
export const NOTICE = { village: [3.6, -4, 0], plain: [18.2, 13.6, -Math.PI / 2], harbor: [0.4, 14, 0], snow: [0.6, 3, 0], town: [-3.4, 1.4, 0], inn: [-5.4, 15.4, 0], quay: [3.6, 4.6, 0] };

const areaOf = (P) => P.area || 'home', order = new Map();
/** Какая встреча ждёт на этом месте: порядок перемешан жребием истории. */
export function eventAt(dice, slot, area) {
  const key = `${dice}|${area}`; let m = order.get(key);
  if (!m) { const r = makeRng(dice || 1), pool = POOL[area].slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } m = {}; slotsOf[area].forEach((s, i) => { m[s] = pool[i]; }); order.set(key, m); }
  return m[slot];
}
const slotsOf = { home: [], inn: [], noon: [], misoka: [] };

const shop = (id) => (S) => { const t = S.lit(S.T.place) ? 'C' : 'A'; return TEXT.talks[id + t] && !S.heard(id + t) && !S.heard('shop:' + id) ? id + t : 'shop:' + id; }, first = (id, next) => (S) => (S.heard(id) ? (typeof next === 'function' ? next(S) : next) : id);
/** Жители домов, у которых разговор не по порядку: лавки, кости, заказы. */
export const ASKS = {
  ...HOSTS,
  osugi: { talk: shop('osugi') }, zenbei: { talk: shop('zenbei') }, hanna: { talk: shop('hanna') }, kaito: { talk: shop('kaito') },
  matabei: { talk: (S) => (S.q('debt') === 0 && !S.heard('matabeiDebt') ? 'matabeiDebt' : S.q('debt') === 1 ? 'debt_' + S.f.debt : shop('matabei')(S)) },
  hanji: { talk: first('hanjiA', 'dice:hanji') }, gin: { talk: first('ginA', 'dice:gin') },
  saku: { when: (S) => S.q('ribbon') !== -1, talk: (S) => (S.heard('sakuA') ? 'sakuB' : 'sakuA') }, sakuHome: { id: 'saku', look: 'saku', when: (S) => S.q('ribbon') === -1, talk: () => 'sakuC' }, miyuHome: { look: 'miyu', when: (S) => S.q('ribbon') === -1, talk: () => 'miyuHomeC' },
  // что жители рассказывают при свете, то и видно: муж вернулся, дети шумят, кот занял подушку, пугалу надели шапку
  kiheiCat: { when: (S) => S.heard('kiheiC') }, kumiStraw: { when: (S) => !S.heard('kumiC'), solid: [[0, 0, 0.5, 1]] }, kumiHat: { when: (S) => S.heard('kumiC'), solid: [[0, 0, 0.4, 0.4]] },
  ...Object.fromEntries(['A', 'B', 'C'].map((k, i) => ['pupil' + k, { nick: 'pupil', look: ['boyA', 'girlA', 'boyB'][i], when: (S) => S.lit('village'), talk: () => 'pupil' + k }])), pupilGo: { nick: 'pupil', look: 'boyB', when: (S) => S.lit('town'), talk: () => 'pupilGo' },
  ...Object.fromEntries(['A', 'B'].map((k) => ['patron' + k, { nick: 'patron', look: k === 'A' ? 'patron' : 'patronB', when: (S) => S.lit('plain'), talk: () => 'patron' + k }])),
  tatsuo: { when: (S) => S.lit('harbor') && !S.heard('namiC'), talk: () => 'tatsuo0' }, tatsuoBed: { id: 'tatsuo', look: 'tatsuo', when: (S) => S.lit('harbor') && S.heard('namiC'), talk: () => 'tatsuo1' }, seji: { when: (S) => S.lit('town'), talk: () => 'seji0' },
  taro: { look: 'boyA', when: (S) => S.lit('town'), talk: () => 'taro0', walk: [[-0.34, -0.42], [0.42, -0.42], [0.42, 0.5], [-0.34, 0.5]] }, ken: { look: 'boyB', when: (S) => S.lit('town'), talk: () => 'ken0', walk: [[0.42, 0.5], [-0.34, 0.5], [-0.34, -0.42], [0.42, -0.42]] }, hearthCats: { when: (S) => S.q('cats') === -1 },
  bjorn: { when: (S) => !S.f.hushOn },
  oren: { talk: (S) => (S.q('pock') === 1 ? 'orenPock' : chat('oren', 'plain')(S)) }, jinbei: { talk: (S) => (S.q('cats') === 1 ? 'jinbeiCats' : S.q('cats') === 0 && !S.heard('jinbeiAsk') ? 'jinbeiAsk' : chat('jinbei', 'town')(S)) },
  nami: { talk: (S) => (S.q('soup') === 0 ? 'namiSoup' : S.q('soup') === 1 ? 'namiAgain' : chat('nami', 'harbor')(S)) }, omine: { talk: (S) => (S.q('vigil') === 0 && !S.heard('omineDoor') ? 'omineDoor' : S.q('vigil') === -1 && !S.heard('omineThanks') ? 'omineThanks' : chat('omine', 'inn')(S)) },
  sigrid: { talk: (S) => (S.q('pup') === -1 && !S.heard('sigridPup') ? 'sigridPup' : S.q('pup') === undefined && S.heard('sigridA') && !S.heard('sigridAsk') ? 'sigridAsk' : chat('sigrid', 'snow')(S)) },
  bowls: { talk: (S) => (S.f.rinHome ? 'bowls2' : 'bowls') },
  otoki: { talk: (S) => (S.q('debt') === 0 && S.heard('matabeiDebt') ? 'otokiDebt' : chat('otoki', 'town')(S)) }, genba: { when: (S) => !S.campOf('genba'), talk: (S) => (S.heard('genbaA') ? 'genbaAsk' : 'genbaA') }, genbaBed: { id: 'genba', look: 'genba', when: (S) => S.campOf('genba') === 2, talk: () => 'genbaZ' },
};

/** Расставляет в месте всё, что отмечено вопросами, и доску объявлений. */
export function settleSpots(place, P) {
  P.camps ||= {}; const area = areaOf(P);
  if (NOTICE[place]) { const [x, z, rot] = NOTICE[place]; P.props.push(['notice', x, z, rot]); P.marks.push({ id: 'board', x: x + Math.sin(rot) * 0.9, z: z + Math.cos(rot) * 0.9, look: '', talk: 'board:' + place, r: 2.3 }); }
  for (const id in SPOTS) {
    const [at, x, z, kind, o = {}] = SPOTS[id]; if (at !== place) continue;
    if (kind === 'camp') {
      P.props.push(['tent', x - 3.4, z - 2.6], ['tentlow', x + 3.2, z - 3], ['campfire', x, z], ['crate', x + 3.8, z + 1.8, 2], ['jars', x - 3.8, z + 2.2]);
      P.camps[id] = { x, z: z + 1.6, foes: o.foes, k: o.k, once: true, done: (S) => { S.close(id, true); S.f[id] = 1; } }; P.marks.push({ id: 'loot_' + id, x: x + 0.4, z: z - 3.4, look: 'chest', talk: 'loot_' + id, r: 2.4, when: (S) => !!S.f[id] && !S.f['got_' + id] });
    } else if (kind === 'jizo') { P.props.push(['jizo', x, z]); P.marks.push({ id, x, z: z + 1, look: 'jizo', talk: id, r: 2.3, when: (S) => S.spot(id) !== 2 }); }
    else if (kind === 'duel') {
      P.folk.push({ id: o.who, look: o.who, x, z, f: 0.4, when: (S) => S.campOf(id) !== 1, talk: (S) => (S.campOf(id) === 2 ? o.who + '2' : S.heard(o.who + '0') ? o.who + '1' : o.who + '0') });
      P.camps[id] = { x, z, foes: [o.foe], k: o.k, when: () => false, duel: true, once: true, done: (S) => { S.close(id, true); S.coin(o.mon); S.gift(...o.gift); S.say(o.who + '2'); } };
    } else if (kind === 'dig') P.marks.push({ id, x, z, look: 'mound', talk: id, r: 2.2, when: (S) => S.heard(o.note) && S.spot(id) !== 2 });
    else if (kind === 'event') {
      slotsOf[area].push(id);
      for (const ev of POOL[area]) {
        const E = EVENTS[ev], here = (S) => S.event(id, area) === ev;
        if (E.mark) P.marks.push({ id: `${ev}_${place}`, nick: ev, x, z, look: E.mark, talk: 'ev_' + ev, r: 2.3, when: (S) => here(S) && S.spot(id) !== 2 });
        else P.folk.push({ id: ev, look: E.look, critter: E.critter, beast: E.beast, x, z, f: 0.3, job: E.job, when: (S) => here(S) && S.campOf(`${ev}_${place}`) !== 1 && !(ev === 'fox' && S.spot(id) === 2 && S.heard('ev_fox9')), talk: (S) => (S.spot(id) === 2 ? `ev_${ev}9` : 'ev_' + ev) });
        if (E.foes) P.camps[`${ev}_${place}`] = { x, z, foes: E.foes, when: () => false, once: true, done: (S) => { S.close(id, true); S.say(`ev_${ev}Won`); } };
      }
    }
  }
  if (place === 'plain') {
    P.folk.push({ id: 'miyu', look: 'miyu', x: -2, z: -30, f: 0.4, job: 'sit', when: (S) => !(S.q('ribbon') >= 1 || S.q('ribbon') === -1), talk: () => 'miyu0' }, { id: 'tobei', look: 'tobei', x: -36, z: 6, f: 1.6, drive: true, when: (S) => S.q('convoy') !== -1, talk: (S) => (S.q('convoy') === 1 ? 'tobeiAgain' : S.heard('tobei0') ? 'tobeiAsk' : 'tobei0') }, { id: 'tobei', look: 'tobei', x: 17.6, z: 5.4, f: -1.2, when: (S) => S.q('convoy') === -1, talk: () => 'tobei9' });
    P.camps.snatch = { x: -21, z: 3, foes: ['assassin', 'swordsman', 'swordsman'], when: (S) => S.T.tail === 'miyu', once: true, done: (S) => S.say('snatchWon') };
    for (const [i, foes] of [['swordsman', 'swordsman'], ['archer', 'swordsman', 'assassin'], ['ronin', 'swordsman']].entries()) P.camps['raid' + i] = { x: 0, z: 0, foes, when: () => false };
  }
  if (place === 'harbor') SOUP.pts.forEach(([px, pz], i) => P.folk.push({ id: 'porter', look: ['kihei', 'umizo', 'bosun', 'man'][i], x: px, z: pz, f: i, when: (S) => S.q('soup') === 1, talk: () => 'porter' }));
  if (place === 'pass') P.folk.push({ id: 'pup', look: 'pup', critter: true, x: -22, z: 38, f: 0.6, when: (S) => !(S.q('pup') >= 1 || S.q('pup') === -1), talk: () => 'pup0' });
  if (place === 'town') [[-33.6, 24.6], [24.6, 24], [12.6, 25.4], [33, 13.4], [-25.6, 8.6]].forEach(([x, z], i) => P.marks.push({ id: 'cat' + i, x, z, look: 'cat', coat: i, talk: 'cat' + i, clue: true, when: (S) => S.q('cats') === 0 }));
  if (place === 'inn') { P.props.push(['door', -22, -6]); P.marks.push({ id: 'thirdDoor', x: -22, z: -5, look: '', nick: 'door', talk: 'door0', r: 2.4, when: (S) => S.q('vigil') !== -1 && !S.f.knock }); [['swordsman', 'assassin'], ['spear', 'archer', 'swordsman'], ['ronin', 'caster']].forEach((foes, i) => { P.camps['knock' + i] = { x: -18 + i * 3, z: -2 - i * 5, foes, when: () => false, once: true, done: (S) => { S.f.knock = i + 1; if (i < 2) { S.note('knock' + (i + 1)); S.camp('knock' + (i + 1)); } else { S.close('thirdDoor', true); S.say('doorOpen'); } } }; }); }
  // те, кто ждёт у заказов, которые появляются на досках позже (chores.js)
  if (place === 'village') P.marks.push({ id: 'roofer', x: -9.8, z: -6.1, look: 'roofer', talk: (S) => ({ '-1': 'roofer2', 5: 'rooferEnd' })[S.q('roof')] || (S.q('roof') > 0 ? 'roofer1' : 'roofer0'), r: 2.4, when: (S) => S.lit('village') });
  if (place === COOP.place) for (let i = 0; i < 5; i++) P.marks.push({ id: 'penhen' + i, x: COOP.pen[0] + [0, 1.1, -0.9, 0.5, 1.7][i], z: COOP.pen[1] + [0, 0.7, 0.9, -0.9, -0.5][i], look: 'hen', coat: i, r: -1, when: (S) => !!S.f['hen' + i] });
  if (place === 'harbor') P.marks.push({ id: 'rod', x: ROD.x, z: ROD.z, look: 'rod', rod: true, float: ROD.float, r: 2, when: (S) => S.q('fish') !== undefined });
  if (place === 'snow') P.folk.push({ id: 'bjorn', look: 'bjorn', x: HUSH.x + 2.5, z: HUSH.z, f: -Math.PI / 2, when: (S) => !!S.f.hushOn, talk: () => 'bjornB' }, { id: 'wolf', look: 'wolf', critter: true, x: HUSH.x + 1.3, z: HUSH.z - 3.4, f: 0, when: (S) => S.f.hushOn === 2 || S.q('quiet') === -1, talk: () => 'hushWolf' });
  if (place === 'town') { P.folk.push({ id: 'naoki', look: 'naoki', x: 14, z: -25.2, f: Math.PI, talk: (S) => (S.f.wall ? (S.f.wall === 'tell' ? 'naokiTell' : 'naokiHush') : S.q('wall') === 2 ? 'naoki2' : S.q('wall') === 1 ? 'naoki1' : 'naoki0') }); P.marks.push({ id: 'wallGap', x: 17.6, z: -25.9, look: 'wallgap', talk: (S) => (S.f.wall ? 'wallGap2' : S.q('wall') === 2 ? 'wallGap1' : 'wallGap0'), r: 2.2, when: (S) => S.q('wall') !== undefined && S.q('wall') !== 0 }); }
  if (place === 'inn') { [[9, 0.4], [3.4, 6.4], [-5.8, 9.4], [-9.6, 11.4]].forEach(([x, z], i) => P.marks.push({ id: 'wet' + i, nick: 'wetstep', x, z, look: 'wetstep', talk: 'wet' + i, clue: true, r: 2.2, when: (S) => S.q('wet') >= 0 && (!i || !!S.f['wet' + (i - 1)]) })); P.folk.push({ id: 'soak', look: 'soak', x: -13.4, z: 12.2, f: 1.4, when: (S) => S.q('wet') === 1 || S.q('wet') === 2, talk: (S) => (S.q('wet') === 1 ? 'soak0' : 'soak1') }, { id: 'soak', look: 'soak', x: 12.4, z: 10, f: -0.4, job: 'sit', when: (S) => S.q('wet') === -1, talk: () => 'soak1' }); }
  if (place === 'quay') P.folk.push({ id: 'stray', look: 'shade', critter: true, x: -5, z: -18.6, f: 0.4, when: (S) => S.q('stray') !== undefined && S.q('stray') < 1 && S.q('stray') !== -1, talk: () => 'stray0' });
  if (place === 'salt') { P.folk.push({ id: 'seigo', look: 'seigo', x: -9, z: 4.4, f: 0.3, job: 'sit', when: (S) => S.q('stray') !== -1, talk: () => 'seigo0' }, { id: 'seigo', look: 'seigo', x: -5.2, z: 9.4, f: 1.2, when: (S) => S.q('stray') === -1, talk: () => 'seigo1' }); P.marks.push({ id: 'ownshade', x: -4, z: 10, look: 'shade', r: -1, when: (S) => S.q('stray') === -1 }); }
  if (place === 'quay') P.camps.genba = { x: -27, z: 0, foes: ['ronin'], k: 2.8, when: () => false, duel: true, once: true, done: (S) => S.say('genbaWon') };
}

/** Куда ведут заказы: [место, x, z] для каждого шага — на картах это восклицательный знак. */
export const GOALS = {
  ribbon: [['plain', -2, -30], ['village', -25, 6]], convoy: [['plain', -36, 6], ['plain', 17.6, 9.4]], pock: [['plain', -7, 28], ['plain', 20, 9.4]], pup: [['pass', -22, 38], ['snow', 9.6, 11.4]],
  cats: [null, ['town', -19, -6]], soup: [['harbor', -15, -0.2], ['harbor', -15, -0.2]], vigil: [['inn', -22, -5]], fencer: [['quay', -28.2, -3.6]], debt: [['town', 24, 9], ['town', 24, 9]],
  roof: [['village', -9.8, -6], ['village', -20, 0.6], ['village', 15, 14], ['village', -12, -22], ['village', -17, 17], ['village', -9.8, -6]], hens: [['plain', 22, 18], ['plain', 27, 11]], fish: [['harbor', 1.7, 23.4], ['harbor', 2.2, -14.6]], quiet: [['snow', 16, -5]],
  wall: [['town', 14, -25], ['town', 17.6, -25.6], ['town', 14, -25]], wet: [['inn', 9, 0.4], ['inn', -13.4, 12.2], ['inn', 15.6, 12.6]], stray: [['quay', -5, -18.6], ['salt', -9, 4.6]],
};
/** Куры О-Рэн: где разбрелись, двор (середина и радиус), дальше которого не убегают, и куда их возвращают. */
export const COOP = { place: 'plain', at: [[13.6, 17.4], [20.4, 16.2], [31.6, 17.6], [27.4, 25], [17.4, 26.6]], yard: [22, 18, 13], pen: [31, 12.6] };
/** Удочка на среднем причале и её поплавок. */
export const ROD = { x: 1.7, z: 23.4, float: [-1.7, 24.2] };
/** Место на ветру, где молчат с Бьорном. */
export const HUSH = { x: 8, z: -9.6 };
/** Просьба О-Нами: куда нести суп и сколько секунд он горячий. */
export const SOUP = { pts: [[-16, 7], [-1, -1.6], [6, 10.6], [18, 12]], len: 24 };
/** Дорога обоза: от западных ворот равнины до чайной; raids — где ждёт засада (номер точки). */
export const CART = { way: [[-34, 3.4], [-24, 2.4], [-14, 4.6], [-7, 6.7], [-1.6, 4.2], [10.6, 4.2], [14, 4.4], [17, 9]], raids: { 2: 0, 4: 1, 6: 2 }, bags: 6 };   // по дороге, мимо фонаря и через мост; вторая засада — перед мостом
