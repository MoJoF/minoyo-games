// Где делается каждый шаг каждого задания. Отсюда дневник и строка задания вверху экрана берут место и сторону, куда идти. Названия мест и слова — в text.js.
import { PLACES } from './places.js';
import { TEXT } from './text.js';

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
};

const SHIP = { harbor: 'quay', quay: 'harbor' };   // между гаванью и островом возит Сигурэ
/** Дороги из места, где сейчас Яоми: { место: [сколько переходов, в какую сторону первый] }. Сначала — по открытым дорогам, потом — через закрытые: сторона та же. */
function roads(S) {
  const out = { [S.T.place]: [0, ''] };
  for (const free of [true, false]) {
    const line = Object.keys(out).sort((a, b) => out[a][0] - out[b][0]);
    for (const id of line) {
      const ways = PLACES[id].exits.filter((e) => !free || !e.lock || !e.lock(S)).map((e) => [e.to, e.side]); if (SHIP[id] && (!free || S.q('noon') === -1 || S.q('noon') >= 1)) ways.push([SHIP[id], 'boat']);
      for (const [to, side] of ways) if (!out[to]) { out[to] = [out[id][0] + 1, out[id][1] || side]; line.push(to); }
    }
  }
  return out;
}
/** Места, где сейчас есть дело по заданию: ближние — первыми. [{ id, name, here, way }], way — сторона первого перехода: n, s, w, e, boat или '' — уже здесь. */
export function whereOf(S, quest) {
  const step = WHERE[quest]?.[S.q(quest)]; if (!step) return []; const T = S.T, got = (k) => (k.startsWith('q:') ? T.q[k.slice(2)] === -1 : !!(T.got[k] || T.f[k]));
  const all = typeof step === 'string' ? [step] : Object.keys(step).filter((id) => ![step[id]].flat().every(got)), way = roads(S);
  return all.map((id) => ({ id, name: PLACES[id].name, here: id === T.place, way: way[id]?.[1] || '', far: way[id]?.[0] ?? 99 })).sort((a, b) => a.far - b.far);
}
/** Строка для дневника: «Где: Болото Каппы (ты здесь), Туманная низина (на север)». */
export const whereText = (list) => TEXT.journal.where(list.map((p) => TEXT.journal.spot(p.name, p.here ? '' : TEXT.journal.ways[p.way])).join(', '));
