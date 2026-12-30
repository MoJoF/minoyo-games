// История: задания, предметы, страницы дневника и разговоры. Все слова — в text.js; здесь то, что игра делает после разговора: DO — часть первая, вторая — в tale2.js, третья — в tale3.js. Как это работает — в story.js.
// S — состояние истории: S.q(id) — шаг задания (undefined — не взято, −1 — выполнено), S.f — пометки, S.has / S.give / S.take — предметы.
import { TEXT } from './text.js';
import { DO2 } from './tale2.js';
import { do3, WHEN } from './tale3.js';
import { INN } from './inn.js';
import { NOON } from './noon.js';
import { WILDS } from './wilds.js';
import { MISOKA } from './misoka.js';
import { FEST, festTalk, isFest } from './fest.js';
import { ROAD, roadTalks, fireTalks, fireTalk } from './road.js';
import { sheetsTalk } from './boards.js';
import { DUSK, DUSKS, duskTalk, isDusk } from './dusk.js';

/** Главный путь, по порядку. Остальные задания — просьбы. */
export const MAIN = ['ash', 'lamp', 'bolts', 'bells', 'gatekeeper', 'chains', 'name', 'wind', 'knots', 'curtain', 'gates', 'city', 'castle', 'dawn'];
/** Крупные дополнения: у каждого своя земля, свой путь и свои просьбы. saga — к какому дополнению относится задание. */
export const SAGAS = { inn: INN, noon: NOON, misoka: MISOKA, fest: FEST };
/** Чем открываются дополнения: [какое главное задание позади, где должен гореть фонарь]. По одному на каждый отрезок пути, чтобы не звали отовсюду сразу. */
export const CALLS = { list: ['bolts', 'plain'], invite: ['gatekeeper'], sled: ['name', 'village'], noon: ['curtain'] };
export const called = (T, id) => T.q[CALLS[id][0]] === -1 && (!CALLS[id][1] || !!T.lit[CALLS[id][1]]);
const sagaOf = (id) => Object.keys(SAGAS).find((k) => SAGAS[k].main.includes(id) || SAGAS[k].side.includes(id) || (DUSK[id] && SAGAS[k].places[DUSK[id].place]));
/** steps — что делать на каждом шаге, {n} — сколько сделано; mem — воспоминание, которое останется в журнале. */
export const QUESTS = Object.fromEntries(Object.entries(TEXT.quests).map(([id, q]) => [id, { ...q, ...(MAIN.includes(id) ? { main: true } : {}), ...(sagaOf(id) ? { saga: sagaOf(id), main: SAGAS[sagaOf(id)].main.includes(id) } : {}) }]));
export const ITEMS = TEXT.items;
/** Дневник отца: шесть листов из шести мест. Рядом — сцены пьесы Ито и огарки: чужие истории с постоялого двора. */
export const PAGES = { ...TEXT.pages, ...TEXT.acts, ...TEXT.stubs };
export const ACTS = Object.keys(TEXT.acts), STUBS = Object.keys(TEXT.stubs);

// ---------------------------------------------------------------- разговоры
// Дело — функция от S: она может вернуть, какой разговор идёт следующим. Несколько дел — список: первые встают на место строк со звёздочкой, остальные идут после последней реплики.
const WELL = ['haru', 'natsu', 'aki', 'fuyu'];
const heard = (id) => (S) => { if (S.q('fox') === 0 && !S.f['well_' + id]) { S.f['well_' + id] = 1; if (S.count('fox') >= WELL.length) S.to('fox', 1); } };
export const DO = {
  wake: (S) => S.begin('ash'),
  gen0: (S) => { S.to('ash', 1); S.camp('loot'); },
  gen2: (S) => { S.end('ash', ['echo']); S.begin('lamp'); S.begin('gate'); S.begin('diary'); S.syncPages(); },
  gateYes: (S) => { S.end('gate', ['edge']); S.give('oil'); },
  genDiary: (S) => S.end('diary', ['petal']),
  saburo0: (S) => { if (S.q('lamp') === 0) S.to('lamp', 1); },
  saburo2: (S) => { S.end('lamp', ['heart']); S.begin('bolts'); },
  tsune0: (S) => S.to('lamp', 2),
  tetsu0: (S) => S.begin('steel'),
  tetsu2: (S) => { S.take('iron', 3); S.to('steel', 2); }, tetsu4: (S) => S.end('steel', ['blade', 'blade']),
  mitsu0: (S) => { S.begin('crane'); S.give('crane'); },
  mitsu2: (S) => S.end('crane', ['leech']),
  mitsuLit: (S) => S.take('crane'),
  mitsuFox: (S) => { S.begin('fox'); for (const id of WELL) if (S.f['well_' + id]) S.f['well_' + id] = 0; },
  foxYes: (S) => { S.f.foxfire = 1; S.end('fox', ['crit']); },
  oharu: heard('haru'),
  onatsu: heard('natsu'),
  oaki: heard('aki'),
  ofuyu: heard('fuyu'),
  ofuyuFox: heard('fuyu'),
  ofuyu0: (S) => (S.f.letterRead ? 'ofuyuRead' : 'ofuyuSealed'),
  ofuyuSealed: (S) => { S.take('letter'); S.f.daughter = 1; S.end('letter', ['calm']); },
  ofuyuRead: (S) => { S.take('letter'); S.f.daughter = 1; S.end('letter', ['stone']); },
  rin1: (S) => { S.take('crane'); S.f.rinHome = 1; S.to('crane', 1); },
  jiroGo: (S) => { if (S.q('duel') === undefined) S.begin('duel'); S.camp('jiro'); },
  jiro1: (S) => S.end('duel', ['mirror']),
  goro0: (S) => { S.begin('straw'); for (const c of ['straw1', 'straw2', 'straw3']) S.camp(c); },
  goro2: (S) => S.end('straw', ['haste']),
  old0: (S) => S.begin('broom'),
  old2: (S) => { S.take('paper'); S.end('broom', ['wind']); },
  oldGone: (S) => { S.f.part1 = 1; S.end('gatekeeper', ['phoenix']); S.begin('chains'); },
  luna0: (S) => S.to('bolts', 1),
  luna2: (S) => { S.take('bolt', 3); S.join('luna'); S.to('bolts', 3); },
  roku0: (S) => { S.begin('ferry'); S.f.roku = 1; },
  roku2: (S) => { S.f.roku = 2; S.give('oil'); S.end('ferry', ['heart']); },
  stone0: (S) => { if (S.q('graves') === undefined) S.begin('graves'); },
  graveDone: (S) => S.end('graves', ['spirit']),
  hoshi0: (S) => { if (S.q('bolts') === 3) S.to('bolts', 4); },
  hoshi2: (S) => { S.end('bolts', ['hunter']); S.begin('bells'); },
  kiku0: (S) => S.begin('flowers'),
  kiku2: (S) => { S.take('poppy'); S.take('lotus'); S.take('iris'); S.end('flowers', ['stone', 'heart']); },
  letterOpen: (S) => { S.f.letterRead = 1; S.begin('letter'); S.give('letter'); S.give('paper'); if (S.q('broom') === 0) S.to('broom', 1); },
  letterShut: (S) => { S.begin('letter'); S.give('letter'); S.give('paper'); if (S.q('broom') === 0) S.to('broom', 1); },
  sparSlow: (S) => S.spar(false), sparFast: (S) => S.spar(true), sparFirst: (S) => { S.f.sparWell = 1; S.coin(15); },
  fogBack: (S) => (S.party('luna') ? 'fogLuna' : 'fogAlone'),
  fogLuna: (S) => { if (S.q('bells') === 0) S.to('bells', 1); },
  tomoeOut: (S) => S.to('gatekeeper', 1),
  tomoeSpare: (S) => { S.f.tomoe = 'alive'; S.fell(false); S.give('saya'); S.to('gatekeeper', 2); S.boon('saya'); },
  tomoeKill: (S) => { S.f.tomoe = 'dead'; S.fell(true); S.give('saya'); S.to('gatekeeper', 2); S.boon('saya'); S.boon('storm'); },
  ...DO2, ...do3(['ash', 'lamp', 'bolts', 'gatekeeper', 'curtain'].map((id) => QUESTS[id].mem)),
  ...INN.deeds, ...NOON.deeds, ...WILDS.deeds, ...MISOKA.deeds, ...FEST.deeds, ...ROAD.deeds, ...DUSKS.deeds,
};
for (const id in TEXT.talks) { const m = id.match(/^(rest_[a-z]+)_/); if (m) DO[id] = (S) => (S.near(m[1].slice(5)) ? S.fire() : m[1]); }   // сначала мысль о месте, потом: ждёт у огня — «идём?», идёт рядом — меню привала

/** Сшивает слова с делами. */
function bind(id) {
  const todo = [DO[id] || []].flat(), out = [];
  for (const l of TEXT.talks[id] || []) {
    if (typeof l === 'string') { if (todo.length) out.push(...[todo.shift()].flat()); continue; }
    out.push(Array.isArray(l) && WHEN[l[2]] ? [l[0], l[1], WHEN[l[2]]] : l);
  }
  const last = out.at(-1); if (last && last.ask) out.splice(-1, 0, ...todo.flat()); else out.push(...todo.flat());   // после выбора разговор уходит дальше: всё, что осталось, — до него
  return out;
}
export const TALKS = Object.fromEntries([...new Set([...Object.keys(TEXT.talks), ...Object.keys(DO)])].map((id) => [id, bind(id)]));
Object.assign(TALKS, { titles: [{ who: '', text: TEXT.credits.game, screen: 'roll' }, () => 'finAll'], addons: [{ who: '', text: TEXT.credits.addons.text, screen: 'addons' }] });   // после развязки: титры и дополнения, credits.js
Object.assign(TALKS, roadTalks(), fireTalks());   // меню у огня, доски объявлений, лавки и кости: их разговоры собираются из списков
/** Разговор по имени. Меню у фонаря складываются на ходу: в их имени сказано, что в них есть. */
export const talkAt = (id) => TALKS[id] || (/^sheets:/.test(id || '') ? sheetsTalk(id) : /^(fire|ways|way|again):/.test(id || '') ? fireTalk(id) : isFest(id) ? festTalk(id) : isDusk(id) ? duskTalk(id) : undefined);
/** Реплика i разговора id: { who, text, ask } или null, если разговор кончился. */
export function wordOf(id, i) { if (id?.startsWith('page:')) return i ? null : { who: ACTS.includes(id.slice(5)) ? TEXT.story.fromPlay : STUBS.includes(id.slice(5)) ? TEXT.story.fromStub : TEXT.story.fromDiary, text: PAGES[id.slice(5)], page: true }; const l = talkAt(id)?.[i]; if (!l || typeof l === 'function') return null; return Array.isArray(l) ? { who: l[0], text: l[1] } : l; }
