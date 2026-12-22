// Бонусы забега и награды истории (story — только там). max — сколько раз можно взять; rare — выпадает только за элиту и боссов; hero — только этой героине.
// tale — как дар звучит в истории: там вместо здоровья жизни (e.pips).
// Числовые бонусы меняют e.m (см. fresh), остальные проверяются в бою по числу взятых: has(e, 'mirror').
export const BOONS = {
  blade: { name: 'Острый клинок', text: '+15% урона', max: 4, on: (m) => { m.dmg += 0.15; } },
  heart: { name: 'Сердце быка', text: '+25 к здоровью и лечение', max: 4, on: (m, e) => { if (e.pips) { e.maxHp++; e.hp = Math.min(e.maxHp, e.hp + 2); } else { e.maxHp += 25; e.hp = Math.min(e.maxHp, e.hp + 45); } }, tale: 'ещё одна жизнь' },
  wind: { name: 'Лёгкий шаг', text: 'бег и шаг быстрее на 10%', max: 2, on: (m) => { m.speed += 0.1; } },
  leech: { name: 'Жажда', text: 'каждая победа лечит 4', max: 3, on: (m) => { m.leech += 4; }, tale: 'каждая восьмая победа возвращает жизнь' },
  crit: { name: 'Глаз сокола', text: '12% ударов — двойной урон', max: 3, on: (m) => { m.crit += 0.12; } },
  stone: { name: 'Каменная кожа', text: 'урон по тебе меньше на 12%', max: 3, on: (m) => { m.take *= 0.88; }, tale: 'каждый восьмой удар не отнимает жизнь' },
  spirit: { name: 'Покой', text: 'ульта копится на 30% быстрее', max: 2, on: (m) => { m.ult += 0.3; } },
  haste: { name: 'Ловкие руки', text: 'приём готов на 20% быстрее', max: 3, on: (m) => { m.cd *= 0.8; } },
  hunter: { name: 'Охотник', text: '+25% урона элите и боссам', max: 2, on: (m) => { m.hunt += 0.25; } },
  echo: { name: 'Тень шага', text: 'первый удар после уворота сильнее на 60%', max: 1 },
  thorn: { name: 'Шипы', text: 'удар в блок ранит нападающего', max: 1 },
  fury: { name: 'Ярость', text: 'ниже трети здоровья урон +40%', max: 1, tale: 'на последней жизни урон +40%' },
  spark: { name: 'Искра', text: 'каждый четвёртый удар бьёт молнией двоих рядом', max: 2 },
  mirror: { name: 'Зеркало', text: 'парирование разит всех вокруг', max: 1, rare: true },
  phoenix: { name: 'Феникс', text: 'один раз за забег спасает от гибели', max: 1, rare: true, tale: 'спасает от гибели, сила возвращается у фонаря' },
  storm: { name: 'Гнев неба', text: '+30% урона, но урон по тебе +10%', max: 2, rare: true, on: (m) => { m.dmg += 0.3; m.take *= 1.1; }, tale: '+30% урона, но иногда удар отнимает две жизни' },
  calm: { name: 'Полная луна', text: 'каждая комната начинается с 40% ульты', max: 1, rare: true, tale: 'в каждом новом месте ульта готова на 40%' },

  saya: { hero: 'yaomi', story: true, name: 'Ножны «Рассвета»', text: 'иайдо сильнее на треть и пускает волну света', max: 1 },
  tsuba: { hero: 'yaomi', story: true, name: 'Гарда «Рассвета»', text: 'отбитый вовремя удар сразу возвращает иайдо и пускает волну света', max: 1 },

  iai2: { hero: 'yaomi', name: 'Второй вдох', text: 'победа рывком иайдо сразу возвращает его', max: 1 },
  petal: { hero: 'yaomi', name: 'Летящий лепесток', text: 'третий удар серии пускает режущую волну', max: 1 },
  edge: { hero: 'yaomi', name: 'Последний рассвет', text: 'добивание открытых врагов намного сильнее', max: 2, on: (m) => { m.fin += 0.8; } },
  pierce: { hero: 'luna', name: 'Лунная игла', text: 'болты пробивают врагов насквозь', max: 1 },
  fan: { hero: 'luna', name: 'Веер звёзд', text: 'в залпе на два болта больше', max: 2 },
  cluster: { hero: 'luna', name: 'Полный колчан', text: 'взрыв шире на 40% и сильнее на 30%', max: 1 },
  reach: { hero: 'aurora', name: 'Длинное древко', text: 'копьё достаёт на 20% дальше', max: 2, on: (m) => { m.reach += 0.2; } },
  quake: { hero: 'aurora', name: 'Раскол льда', text: 'прыжок открывает врагов для добивания', max: 1 },
  guard: { hero: 'aurora', name: 'Северная стена', text: 'блок не пропускает урон и копит ульту', max: 1 },
  twin: { hero: 'reya', name: 'Двойной трос', text: 'добивание сразу возвращает крюк', max: 1 },
  shade: { hero: 'reya', name: 'Лезвие тени', text: 'уворот ранит всех, кто рядом', max: 1 },
  venom: { hero: 'reya', name: 'Яд дракона', text: 'удары отравляют на 4 секунды', max: 2 },
};
export const freshMods = () => ({ dmg: 1, take: 1, speed: 1, cd: 1, ult: 1, crit: 0, leech: 0, hunt: 0, fin: 0, reach: 1 });
export const has = (e, id) => (e.boons && e.boons[id]) || 0;

/** Три разных бонуса на выбор; за элиту и боссов один из них редкий, один — свой у каждой героини, если остался. */
export function offerFor(e, rng, rich) {
  const free = Object.keys(BOONS).filter((id) => has(e, id) < BOONS[id].max && (!BOONS[id].hero || BOONS[id].hero === e.kind) && !BOONS[id].story), out = [];
  const draw = (list) => { const l = list.filter((id) => !out.includes(id)); if (l.length) out.push(l[Math.floor(rng() * l.length)]); };
  if (rich) draw(free.filter((id) => BOONS[id].rare));
  if (rich || rng() < 0.6) draw(free.filter((id) => BOONS[id].hero));
  while (out.length < 3) { const n = out.length; draw(free.filter((id) => !BOONS[id].rare)); if (out.length === n) break; }
  return out;
}
export function giveBoon(e, id) { const b = BOONS[id]; if (!b) return; e.boons[id] = has(e, id) + 1; if (b.on) b.on(e.m, e); }
