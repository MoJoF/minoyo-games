// Героини: числа для логики и подписи для интерфейса.
// Удар: dur — длительность, from–to — когда ранит, chain — когда можно начать следующий;
// shot — вместо замаха летят болты (n — сколько, spread — разлёт).
export const HEROES = {
  yaomi: {
    name: 'Яоми', role: 'самурай с катаной', motto: 'клинок рассвета', color: [255, 110, 130],
    hp: 100, walk: 4.1, run: 7.2, parry: 0.2, lock: 4.5, finisher: 1.8, skill: 'iai', skillCd: 5,
    skillName: 'ИАЙДО', skillText: 'рывок с ударом сквозь врагов', ultText: 'Танец лепестков — тысяча разрезов вне времени',
    trait: 'сильный завершающий удар', stats: [4, 3, 3, 2],
    combo: [
      { dur: 0.44, from: 0.12, to: 0.21, chain: 0.27, dmg: 14, reach: 2.2, arc: 1.15, push: 3.2, lunge: 5 },
      { dur: 0.44, from: 0.11, to: 0.21, chain: 0.27, dmg: 14, reach: 2.3, arc: 1.4, push: 3.2, lunge: 5 },
      { dur: 0.62, from: 0.24, to: 0.33, chain: 0.5, dmg: 28, reach: 2.6, arc: 0.8, push: 8, lunge: 7 },
    ],
  },
  luna: {
    name: 'Луна', role: 'арбалетчица', motto: 'стрела полуночи', color: [185, 205, 255],
    hp: 80, walk: 4.2, run: 7, parry: 0.18, lock: 13, finisher: 1.8, skill: 'blast', skillCd: 6,
    skillName: 'ВЗРЫВ', skillText: 'разрывной болт и отскок назад', ultText: 'Осколки луны — расстрелянная луна падает на врагов',
    trait: 'стреляет на ходу, третий выстрел — веером', stats: [3, 2, 3, 5],
    combo: [
      { dur: 0.4, from: 0.09, to: 0.12, chain: 0.3, shot: { n: 1, spread: 0 }, dmg: 11, push: 2.5, lunge: 0 },
      { dur: 0.4, from: 0.09, to: 0.12, chain: 0.3, shot: { n: 1, spread: 0 }, dmg: 11, push: 2.5, lunge: 0 },
      { dur: 0.66, from: 0.2, to: 0.24, chain: 0.52, shot: { n: 3, spread: 0.2 }, dmg: 10, push: 5, lunge: 0 },
    ],
  },
  aurora: {
    name: 'Аврора', role: 'копейщица', motto: 'копьё северного ветра', color: [225, 140, 255],
    hp: 125, walk: 3.9, run: 6.7, parry: 0.18, lock: 5.5, finisher: 1.8, skill: 'leap', skillCd: 6,
    skillName: 'ПРЫЖОК', skillText: 'удар копьём с высоты по площади', ultText: 'Северное сияние — небесное копьё раскалывает двор',
    trait: 'самая живучая, держит врагов на расстоянии', stats: [4, 5, 2, 4],
    combo: [
      { dur: 0.46, from: 0.14, to: 0.22, chain: 0.31, dmg: 15, reach: 3.3, arc: 0.36, push: 4, lunge: 5 },
      { dur: 0.52, from: 0.14, to: 0.26, chain: 0.36, dmg: 14, reach: 3, arc: 1.65, push: 5, lunge: 3 },
      { dur: 0.7, from: 0.28, to: 0.37, chain: 0.56, dmg: 30, reach: 3.3, arc: 0.6, push: 8, lunge: 6 },
    ],
  },
  reya: {
    name: 'Рэя', role: 'шиноби', motto: 'тень без имени', color: [90, 225, 255],
    hp: 85, walk: 4.7, run: 8.2, parry: 0.27, lock: 4.5, finisher: 3.4, skill: 'hook', skillCd: 4.5,
    skillName: 'КРЮК', skillText: 'притягивается к врагу и открывает его', ultText: 'Пасть дракона — зверь пожирает двор',
    trait: 'легко парирует и добивает открытых врагов', stats: [3, 2, 5, 2],
    combo: [
      { dur: 0.3, from: 0.08, to: 0.15, chain: 0.18, dmg: 9, reach: 1.9, arc: 1.15, push: 1.8, lunge: 6 },
      { dur: 0.3, from: 0.075, to: 0.15, chain: 0.18, dmg: 9, reach: 1.9, arc: 1.3, push: 1.8, lunge: 6 },
      { dur: 0.3, from: 0.08, to: 0.15, chain: 0.18, dmg: 10, reach: 1.9, arc: 1.15, push: 1.8, lunge: 6 },
      { dur: 0.5, from: 0.19, to: 0.27, chain: 0.4, dmg: 20, reach: 2.2, arc: 0.8, push: 6, lunge: 8 },
    ],
  },
};
export const HERO_IDS = Object.keys(HEROES);
