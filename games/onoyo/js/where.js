// Где делается каждый шаг каждого задания. Отсюда дневник и строка задания вверху экрана берут место и сторону, куда идти, а метка выбранного задания — точку. Названия мест и слова — в text.js.
import { PLACES } from './places.js';
import { TEXT } from './text.js';
import { alive } from './sim.js';
import { seen, shown, tale } from './story.js';
import { SOUP } from './spots.js';
import { KIN } from './fest.js';
import { duskAim, duskTo, duskWhere } from './dusk.js';

/** Задание → шаги. Шаг — место или { место: что там собрать }; собранное (T.got, T.f, 'q:задание' — выполнено) из подсказки пропадает. */
export const WHERE = {
  // часть первая
  ash: ['estate', 'estate', 'estate'], lamp: ['village', 'village', 'plain', 'village', 'village'], bolts: ['swamp', 'swamp', 'swamp', 'garden', 'garden', 'garden'], bells: ['hollow', 'hollow', 'temple'], gatekeeper: ['temple', 'temple', 'plain'],
  gate: ['estate', 'estate'], diary: [{ estate: 'pageEstate', village: 'pageVillage', plain: 'pagePlain', swamp: 'pageSwamp', garden: 'pageGarden', hollow: 'pageHollow' }, 'estate'],
  steel: [{ plain: 'ironPlain', swamp: 'ironSwamp', hollow: 'ironHollow' }, 'village', 'village'], fox: ['village', 'village'], crane: ['plain', 'village'], ferry: ['swamp', 'swamp'], graves: ['swamp'], duel: ['plain', 'plain'], straw: ['plain', 'plain'],
  broom: ['hollow', 'plain'], flowers: [{ plain: 'poppy', swamp: 'lotus', hollow: 'iris' }, 'garden'], letter: ['village'],
  // часть вторая
  chains: ['harbor', 'harbor', 'harbor'], name: ['harbor', 'harbor'], wind: ['pass', 'pass', 'pass'], knots: ['snow', 'snow', 'snow', 'snow'], curtain: ['theatre', 'theatre', 'theatre', 'theatre', 'theatre'],
  nets: [{ plain: 'net_goro', village: 'net_tsune', snow: 'net_ole' }, 'harbor'], crew: ['harbor', 'harbor'], goat: ['pass', 'pass'], embers: ['snow', 'snow'], masks: ['theatre', 'theatre'], whose: ['theatre', 'theatre'],
  script: [{ harbor: 'act1', pass: 'act2', snow: 'act3', theatre: 'act4' }, 'theatre'],
  // часть третья
  gates: ['temple'], city: ['town', 'town', 'town'], castle: ['castle', 'castle', 'castle'], dawn: ['rooms', 'rooms', 'rooms'],
  evening: ['town', 'town', 'town'], cure: [{ pass: 'herbPass', garden: 'herbGarden', hollow: 'herbHollow' }, 'town', 'rooms'], names: ['castle', 'town'],
  // «Сотая свеча»
  invite: ['garden', 'inn', 'inn'], miller: ['inn', 'mill', 'mill', 'inn'], bride: ['inn', 'bride', 'bride', 'bride', 'inn'], hangman: ['inn', 'cross', 'inn'], hundred: [{ mill: 'q:miller', bride: 'q:bride', cross: 'q:hangman' }, 'inn', 'inn'],
  hide: [{ mill: 'hideMill', bride: 'hideBride', cross: 'hideCross' }, 'inn'], stubs: [{ inn: ['stub1', 'stub5'], mill: 'stub2', bride: 'stub3', cross: 'stub4' }, 'inn'],
  // «Остров, где не садится солнце»
  noon: ['harbor', 'harbor', 'quay'], sleepers: [{ quay: 'sl_jin', tea: 'sl_kohei', salt: 'sl_maru' }, 'quay'], mirrors: ['salt', 'salt', 'palace'], shadow: ['palace', 'palace', 'palace'], lastlight: ['cape', 'cape', 'cape'],
  relics: [{ palace: 'relicFlute', tea: 'relicBowl', salt: 'relicPoem' }, 'palace'], lullaby: [{ salt: 'lu_takuma', tea: 'lu_seki', palace: 'lu_sono' }, 'quay'], teapot: ['quay', 'tea'],
  // новые уголки
  tub: ['springs', 'springs', 'springs'], towels: ['springs', 'springs', 'springs'], nameless: ['swords', 'swords'], whowon: ['swords', 'swords'], kite: [{ plain: 'scrapPlain', springs: 'scrapSprings', swords: 'scrapSwords' }, 'village', 'village'],
  // заказы с досок и просьбы дороги
  ribbon: ['plain', 'village'], convoy: ['plain', 'plain'], pock: ['plain', 'plain'], pup: ['pass', 'snow'], cats: ['town', 'town'], soup: ['harbor', 'harbor'], vigil: ['inn'], fencer: ['quay'], debt: ['town', 'town'],
  roof: Array(6).fill('village'), hens: ['plain', 'plain'], fish: ['harbor', 'harbor'], quiet: ['snow'], wall: ['town', 'town', 'town'], wet: ['inn', 'inn', 'inn'], stray: ['quay', 'salt'],
  // «Лишняя чашка»
  sled: ['village', 'village', 'misoka', 'misoka'], cups: ['misoka', 'stairs'], mask12: ['slope', 'misoka', 'misoka'], bean: ['misoka', 'stairs', 'peak'], oldyear: ['peak', 'peak', 'peak'], names7: ['misoka'], bells108: ['stairs'], fortune: ['misoka'], barrel: ['misoka', 'misoka'], table: ['estate', 'estate', 'estate'], snowball: ['misoka'],
  // «Все смотрят вверх»
  list: ['plain', 'plain', 'meadow', 'meadow'], hauls: [{ plain: 'haul1', hollow: 'haul2', swamp: 'haul3' }, 'den'], dango: ['meadow', 'meadow', 'meadow'], lamps: ['meadow', 'meadow', 'meadow'], drum: ['meadow', 'meadow'], sal: ['springs', { village: 'salGold', swamp: 'salGreen', springs: 'salBlue' }, 'meadow', 'meadow'], lookup: ['meadow', 'meadow', 'meadow', 'meadow'],
  fmasks: [{ meadow: ['fmFox', 'fmOni', 'fmGoat'], den: 'fmCat', springs: 'fmZen' }, 'meadow'], wishes: [{ meadow: ['wish0', 'wish1', 'wish2'], den: 'pillow' }], koi: ['meadow'], rings: ['meadow', 'meadow', 'meadow'], scraps: [{ meadow: ['scrap0', 'scrap1', 'scrap2'], den: 'scrap3' }, 'meadow'],
};

const ROUND7 = 'densi?nm_shino kima?nm_kyubei tokuzo?nm_shinta tise?nm_ryuhei kama?nm_yasuti toshi?nm_toku sawa?nm_yohei';   // семь домов Мисоки, пока имя не узнано
/**
 * Кто или что двигает каждый шаг: сюда ставится метка задания, за которым игрок следит. Слова через пробел: имя жителя или находки, «@» — отряд или поединок, «*» — большой фонарь,
 * «=» — цели другого задания, «x,z» — точка. «имя?пометка» — пока такой пометки нет в T.f. Пустая строка — точки нет, шаг делается на ходу.
 */
export const AIM = {
  ash: ['gen', '@loot', 'gen'], lamp: ['saburo', 'tsune', '@oil', '*', 'saburo'], bolts: ['luna', 'bolt1 bolt2 bolt3', 'luna', 'hoshi', '* @patrol', 'hoshi'], bells: ['bell0 bell1 bell2', 'bell0 bell1 bell2', ''], gatekeeper: ['@tomoe', '@tomoe', 'broom'],
  gate: ['clueBar clueTrack clueNote', 'gen'], diary: ['pageEstate pageVillage pagePlain pageSwamp pageGarden pageHollow', 'gen'], steel: ['ironPlain ironSwamp ironHollow', 'tetsu', 'anvil'],
  fox: ['haru?well_haru natsu?well_natsu aki?well_aki fuyu?well_fuyu', 'mitsu'], crane: ['rin', 'mitsu'], ferry: ['-24.4,22', 'roku'], graves: ['grave0 grave1 grave2 grave3'], duel: ['jiro @jiro', 'jiro @jiro'], straw: ['@straw1 @straw2 @straw3', 'goro'],
  broom: ['shinji', 'old'], flowers: ['poppy lotus iris', 'kiku'], letter: ['fuyu'],
  chains: ['kanji', 'kanji', 'reya'], name: ['@ship', 'reya'], wind: ['aurora', 'aurora', '0,-43'], knots: ['una?una post0 post1 post2 post3 post4 post5', 'una', 'aurora', 'siver'], curtain: ['@ito', '@ito', '@ito', '* oilStage', 'old'],
  nets: ['goro?net_goro tsune?net_tsune ole?net_ole', 'sen'], crew: ['bosun cook cabin', 'isao'], goat: ['goat 16,30', 'den'], embers: ['coal fire0 fire1 fire2', 'maren'], masks: ['mask0 mask1 mask2', 'zen'],
  whose: ['kadzu?home_kadzu yuki?home_yuki torvin?home_torvin', 'prom'], script: ['act1 act2 act3 act4', 'prom'],
  gates: ['tomoe gateBar'], city: ['seiji', 'yasu?pw_bird mon?pw_air riku?pw_call', 'seiji'], castle: ['@kuro', '@kuro', '@kuro'], dawn: ['*', '*', 'sword'],
  evening: ['riku', 'heizo', 'tami'], cure: ['herbPass herbGarden herbHollow', 'gem', 'mats'], names: ['chest', 'bunta'],
  invite: ['cho', 'aoya', 'aoya'], miller: ['soske', 'riichi', 'sluice0 sluice1 sluice2 sluice3', 'soske'], bride: ['onayo', 'candleStand', 'candleStand veil0 veil1 veil2', 'dress dressOpen', 'onayo'], hangman: ['toda', 'sabu?wit_sabu monk?wit_monk widow?wit_widow', 'toda'],
  hundred: ['=miller =bride =hangman', 'kinue', 'aoya'], hide: ['hideMill hideBride hideCross', 'cho'], stubs: ['stub1 stub2 stub3 stub4 stub5', 'kinue'],
  noon: ['sigure', 'sigure', 'hagu'], sleepers: ['jin?sl_jin kohei?sl_kohei maru?sl_maru', 'hagu'], mirrors: ['takuma', 'mir0 mir1 mir2 mir3 mir4', ''], shadow: ['akari', 'clPortrait clDial clHull', 'akari'], lastlight: ['dusk', 'dusk', '@kage @hagu dusk'],
  relics: ['relicFlute relicBowl relicPoem', 'sono'], lullaby: ['takuma?lu_takuma seki?lu_seki sono?lu_sono', 'yui'], teapot: ['fumio', 'seki'],
  tub: ['@source', 'boulder', 'yume'], towels: ['towel0 towel1 towel2', 'macaque', 'zenkichi'], nameless: ['steel0 steel1 steel2', 'steelKeep'], whowon: ['hei?won_hei bun?won_bun', 'hei bun'], kite: ['scrapPlain scrapSprings scrapSwords', 'kid', ''],
  cats: ['cat0 cat1 cat2 cat3 cat4', 'jinbei'], debt: ['otoki', 'matabei'], vigil: ['thirdDoor @knock0 @knock1 @knock2'], fencer: ['genba @genba'], pock: ['@pockCamp', 'oren'], convoy: ['tobei', '17.6,9.4'], soup: ['nami', 'nami'],
  roof: ['roofer', 'kenta', 'tetsu', 'nobu', 'kihei', 'roofer'], hens: ['', 'oren'], fish: ['rod', 'umizo'], quiet: ['bjorn'], wall: ['naoki', 'wallGap', 'naoki'], wet: ['wet0 wet1 wet2 wet3', 'soak', 'kinue'], stray: ['stray', '-9,4.6'],
  ribbon: ['miyu -2,-30', '-25,6'], pup: ['pup', '9.6,11.4'],
  sled: ['toshi sleigh', 'toshi sleigh', 'densi?met_densi kima?met_kima tokuzo?met_tokuzo tise?met_tise kama?met_kama sawa?met_sawa', 'toshi'], cups: [`${ROUND7}`, 'megen'], mask12: ['clHooks clTrail', '', 'yohei'], bean: ['sudzu', '0,-26', '0,-45'], oldyear: ['toshi', '@year', '@year'],
  names7: [`${ROUND7}`], bells108: ['megen'], fortune: ['omiPine'], barrel: ['debtBarrel', 'zenpati'], snowball: ['tama'], table: ['feastBox', 'gen?sat_gen saburo?sat_saburo rin?sat_rin mitsu?sat_mitsu tomoe?sat_tomoe ito?sat_ito tetsu?sat_tetsu den?sat_den sudzu?sat_sudzu toshi?sat_toshi jiro?sat_jiro', 'feastCup'],
  list: ['nacu festCart', 'nacu festCart', 'fsPodium fsPole fsHouse', 'nacu'], hauls: ['@haul1 @haul2 @haul3', '@gombei'], dango: ['toyo counter', 'toyo counter', 'toyo counter'], lamps: ['nacu', 'rowPost0 rowPost1 rowPost2 rowPost3 rowPost4', 'nacu'], drum: ['nacu', 'bigDrum'], sal: ['zenkichi', 'tetsu?salGold salGreen salBlue', 'zenkichi', 'zenTable'], lookup: ['nacu', KIN.map((o) => `${o.id}?gu_${o.id}`).join(' '), 'nacu', 'zenkichi fuse'],
  fmasks: ['fmFox fmOni fmCat fmZen goat?fmGoat', 'maskStall'], wishes: ['genta?wish0 ei?wish2 pillow toyo?wish1'], koi: ['fishTub'], rings: ['ringStall gombei', 'rgRing rgPeg rgPrize', 'gombei ringStall'], scraps: ['scrap0 scrap1 scrap2 scrap3', 'nacu'],
};
Object.assign(WHERE, duskWhere); Object.assign(AIM, duskAim);   // ночные и дневные просьбы: dusk.js

/** Куда не ведут дороги: { место: [куда, чем, у кого садиться, можно ли уже] }. Между гаванью и островом возит Сигурэ, между деревней и Мисокой — сани, между равниной и Тёплым лугом — тележка. */
const sea = (S) => S.q('noon') === -1 || S.q('noon') >= 1, snow = (S) => S.q('sled') === -1 || S.q('sled') >= 1, cart = (S) => S.q('list') === -1 || S.q('list') >= 1, SHIP = { harbor: ['quay', 'boat', 'sigure', sea], quay: ['harbor', 'boat', 'sigure', sea], village: ['misoka', 'sleigh', 'sleigh', snow], misoka: ['village', 'sleigh', 'sleigh', snow], plain: ['meadow', 'cart', 'festCart', cart], meadow: ['plain', 'cart', 'festCart', cart] };
/** Дороги из места, где сейчас Яоми: { место: [сколько переходов, в какую сторону первый, куда он ведёт] }. Сначала — по открытым дорогам, потом — через закрытые: сторона та же. */
function roads(S) {
  const out = { [S.T.place]: [0, ''] };
  for (const free of [true, false]) {
    const line = Object.keys(out).sort((a, b) => out[a][0] - out[b][0]);
    for (const id of line) {
      const ways = PLACES[id].exits.filter((e) => !free || !e.lock || !e.lock(S)).map((e) => [e.to, e.side]); if (SHIP[id] && (!free || SHIP[id][3](S))) ways.push(SHIP[id]);
      for (const [to, side] of ways) if (!out[to]) { out[to] = [out[id][0] + 1, out[id][1] || side, out[id][2] || to]; line.push(to); }
    }
  }
  return out;
}
/** Места, где сейчас есть дело по заданию: ближние — первыми. [{ id, name, here, way, via }], way — сторона первого перехода: n, s, w, e, boat, sleigh, cart или '' — уже здесь, via — место за ним. */
export function whereOf(S, quest) {
  const step = WHERE[quest]?.[S.q(quest)]; if (!step) return []; const T = S.T, got = (k) => (k.startsWith('q:') ? T.q[k.slice(2)] === -1 : !!(T.got[k] || T.f[k]));
  const all = typeof step === 'string' ? [step] : Object.keys(step).filter((id) => ![step[id]].flat().every(got)), way = roads(S);
  return all.map((id) => ({ id, name: PLACES[id].name, here: id === T.place, way: way[id]?.[1] || '', via: way[id]?.[2] || '', far: way[id]?.[0] ?? 99 })).sort((a, b) => a.far - b.far);
}
/** Строка для дневника: «Где: Болото Каппы (ты здесь), Туманная низина (на север)». */
export const whereText = (list) => TEXT.journal.where(list.map((p) => TEXT.journal.spot(p.name, p.here ? '' : TEXT.journal.ways[p.way])).join(', '));

/** Задание, за которым следит этот экран, или ''. Выбор хозяина хранится в самой истории, гость сети может выбрать своё. */
export function pinned(g, w) { const id = w.ghost && g.pin !== undefined ? g.pin : w.tale.pin; return id && w.tale.q[id] >= 0 ? id : ''; }
/** К какому заданию вести метку «!», или ''. Когда в настройках подсказки о месте выключены (g.hideGoal), метки нет: выбранное задание остаётся только строкой вверху экрана. */
export const led = (g, w) => (g.hideGoal ? '' : pinned(g, w));
/** Следить за заданием; если за ним уже следят — перестать. */
export function pin(g, w, id) { const to = pinned(g, w) === id ? '' : id; if (w.ghost) g.pin = to; else w.tale.pin = to; }

const WAYS = { n: (P, e) => [e.at, 0.6 - P.half[1]], s: (P, e) => [e.at, P.half[1] - 0.6], w: (P, e) => [0.6 - P.half[0], e.at], e: (P, e) => [P.half[0] - 0.6, e.at] };
/** Точки, куда вести по заданию здесь и сейчас: [x, z]. Если его делают в другом месте — выход, с которого начинается дорога туда. */
export function aimsOf(w, quest) {
  const S = tale(w), T = w.tale, P = PLACES[T.place], spots = whereOf(S, quest), out = [], here = spots.some((p) => p.here); let oil = false;
  for (const word of (AIM[quest]?.[S.q(quest)] || '').split(' ').filter(Boolean)) {
    const [id, flag] = word.split('?'); if (id[0] === '=') { if (S.q(id.slice(1)) >= 0) out.push(...aimsOf(w, id.slice(1))); continue; } if (!here || (flag && T.f[flag])) continue;
    if (id === '*') { oil = !T.lit[T.place]; continue; } if (id.includes(',')) { out.push(id.split(',').map(Number)); continue; }
    if (id[0] === '@') { const c = id.slice(1), C = P.camps?.[c], e = w.ents.find((q) => q.camp === c && alive(q)); if (C && (e || T.camps[c] !== 2)) out.push(e && (e.kneel || !e.sleep) ? [e.x, e.z] : [C.x, C.z]); continue; }
    for (const o of w.folk) if (o.who === id) out.push([o.x, o.z]);
    for (const m of P.marks) if (m.id === id && seen(w, m) && !(m.clue && T.f[m.id]) && !(m.ember && w.ember > 0) && !(m.hearth !== undefined && !(w.ember > 0))) { const q = shown(w, m); out.push([q.x, q.z]); }
  }
  if (quest === 'hens' && w.hens) out.splice(0, 9, ...w.hens.map((o) => [o.x, o.z]));
  const sure = duskTo(w, quest); if (sure) return sure;
  if (quest === 'soup' && w.race) out.splice(0, 9, SOUP.pts[w.race.i]);
  if (oil && (S.has('oil') || !out.length)) out.splice(0, 9, P.lantern);   // масло уже есть — к фонарю, нет — сначала за ним
  const far = !out.length && spots.find((p) => !p.here); if (!far) return out; if (far.way === SHIP[T.place]?.[1]) { const by = SHIP[T.place]?.[2], o = w.folk.find((q) => q.who === by) || P.marks.find((m) => m.id === by && seen(w, m)); return o ? [[o.x, o.z]] : out; }
  const E = P.exits.find((e) => e.to === far.via); return E ? [WAYS[E.side](P, E)] : out;
}
