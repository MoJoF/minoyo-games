// --- ПУШКИ ---
// magazine — снарядов в магазине, interval — пауза между выстрелами, reload — перезарядка пустого магазина.
// Урон по укрытиям считается отдельно (coverDamage), чтобы рельса не сносила кирпич одним выстрелом.

import { TEXT } from "./texts.js";

export const WEAPONS = {
  smoke: {
    label: TEXT.weapons["WEAPONS.smoke.label"],
    description: TEXT.weapons["WEAPONS.smoke.description"],
    damage: 1.5,
    coverDamage: 1,
    magazine: 3,
    interval: 0.38,
    reload: 1.6,
    speed: 640,
    range: 560,
    radius: 4.5,
    spread: 0.02,
    knockback: 9,
    sound: "smokeShot"
  },
  tweens: {
    label: TEXT.weapons["WEAPONS.tweens.label"],
    description: TEXT.weapons["WEAPONS.tweens.description"],
    damage: 0.5,
    coverDamage: 0.34,
    magazine: 12,
    interval: 0.1,
    reload: 1.5,
    speed: 660,
    range: 420,
    radius: 3.5,
    spread: 0.08,
    knockback: 3,
    twin: true,
    sound: "tweensShot"
  },
  railgun: {
    label: TEXT.weapons["WEAPONS.railgun.label"],
    description: TEXT.weapons["WEAPONS.railgun.description"],
    damage: 4,
    coverDamage: 2,
    magazine: 1,
    interval: 0.4,
    reload: 3, // было 4.5 — в 1.5 раза быстрее (IDEAS, 16.12.2026)
    range: 720,
    charge: 0.8,
    chargeMoveMultiplier: 0.6,
    pierce: 2,
    knockback: 18,
    beam: true,
    sound: "railFire"
  }
};

// --- Новые пушки (ROADMAP, п. 2) ---
// Пушка с experimental: true видна только на полигоне (?debug=weapons) — так обкатываются будущие прототипы.
Object.assign(WEAPONS, {
  scatter: {
    label: TEXT.weapons["scatter.label"],
    description: TEXT.weapons["scatter.description"],
    damage: 0.75,
    coverDamage: 0.35,
    magazine: 3,
    interval: 0.55,
    reload: 1.7,
    speed: 620,
    range: 260,
    radius: 3.5,
    spread: 0.02,
    pellets: 5,
    pelletSpread: 0.17, // ±10°
    falloff: 0.4, // урон на краю дальности
    knockback: 5,
    sound: "scatterShot"
  },
  mortar: {
    label: TEXT.weapons["mortar.label"],
    description: TEXT.weapons["mortar.description"],
    damage: 2.5,
    splashEdge: 1,
    splash: 70,
    coverDamage: 2.5,
    magazine: 1,
    interval: 0.3,
    reload: 2.2,
    range: 800,
    botRange: 600, // враги и боты бьют не дальше прежнего — иначе мортирщики в кампании стали бы злее
    minRange: 140,
    flightTime: 1.1,
    lob: true,
    radius: 7,
    spread: 0,
    knockback: 14,
    sound: "mortarShot"
  },
  torch: {
    label: TEXT.weapons["torch.label"],
    description: TEXT.weapons["torch.description"],
    flame: true,
    damage: 0.16, // за тик 0.1 с
    burnDps: 0.3,
    burnTime: 3,
    cone: 0.31, // ±18°
    range: 180,
    coverDamage: 0.12,
    magazine: 25, // тиков в баке
    interval: 0.1,
    reload: 2,
    spread: 0,
    knockback: 0,
    sound: "flame"
  },
  bouncer: {
    label: TEXT.weapons["bouncer.label"],
    description: TEXT.weapons["bouncer.description"],
    damage: 1.2,
    bounceBonus: 0.3,
    bounces: 2,
    selfDamage: 0.5,
    coverDamage: 0.6,
    magazine: 4,
    interval: 0.32,
    reload: 1.8,
    speed: 480,
    range: 700,
    radius: 5,
    spread: 0.02,
    knockback: 6,
    sound: "bouncerShot"
  },
  hornet: {
    label: TEXT.weapons["hornet.label"],
    description: TEXT.weapons["hornet.description"],
    damage: 1.6,
    coverDamage: 1,
    magazine: 4, // было 2 (IDEAS, 16.12.2026)
    interval: 0.4,
    reload: 3,
    speed: 260,
    maxSpeed: 520,
    acceleration: 420,
    range: 650,
    radius: 5.5,
    spread: 0.03,
    homing: true,
    seekDelay: 0.25,
    seekCone: 0.7, // ±40°
    turnRate: 2.2,
    knockback: 8,
    // Лазер наведения (только у игроков, js/combat.js updateLockOn): короткое нажатие — одна ракета при
    // отпускании; держишь огонь дольше hold — ракет нет, включается лазер. Луч на враге time с — все оставшиеся ракеты уходят веером
    // (spread) и наводятся на него сами, круто доворачивая (turnRate), за спину не теряют. Сбивают захват
    // только дым, рывок и приманка.
    lockOn: { hold: 0.3, time: 1.8, range: 650, spread: 1.2, seekDelay: 0.12, turnRate: 4.5, maxSpeed: 600, acceleration: 520, reach: 1.8 },
    sound: "rocketShot"
  },
  tesla: {
    label: TEXT.weapons["tesla.label"],
    description: TEXT.weapons["tesla.description"],
    chain: true,
    damage: 1.2,
    chainDamage: [1.2, 0.8, 0.5],
    jump: 150,
    slow: 0.3,
    slowTime: 1,
    coverDamage: 0.5, // разряд без цели бьёт в укрытие или объект на пути (все пушки ломают объекты, 17.12.2026)
    magazine: 5,
    interval: 0.45,
    reload: 2.4,
    range: 300,
    spread: 0,
    knockback: 3,
    sound: "teslaZap"
  }
});

// Пулемёт Гатлинга. Держи огонь: блок из шести стволов раскручивается (слышен вой, стволы вращаются),
// потом стреляет всё чаще — от 4 до 15 пуль в секунду. Пока стволы крутятся, танк едет медленнее.
// Перезарядки нет — стволы греются (heat): на полных оборотах докрасна за ~6 с, остывают за ~3 с.
// Раскалённый пулемёт стреляет дальше, но каждый выстрел бьёт по своему танку (combat.js, afterShot).
// Сильная сторона — давить огнём на средней дистанции; слабая — раскрутка (из засады первым не выстрелит),
// медленный ход и перегрев.
Object.assign(WEAPONS, {
  shredder: {
    label: TEXT.weapons["shredder.label"],
    description: TEXT.weapons["shredder.description"],
    damage: 0.18,
    coverDamage: 0.1,
    magazine: 90,
    interval: 0.24, // при минимальной раскрутке
    fastInterval: 0.066, // на полных оборотах
    spin: true,
    spinUp: 0.8, // с до полных оборотов
    spinDown: 1.1, // с до остановки
    spinFire: 0.35, // с какой раскрутки начинает стрелять
    spinMoveMultiplier: 0.7, // скорость танка на полных оборотах
    reload: 0, // перезарядки нет — вместо неё нагрев
    heat: {
      perShot: 1 / 90, // нагрев за выстрел (полный — за 90 пуль)
      cool: 0.34, // остывание в секунду
      coolDelay: 0.35, // с после выстрела до начала остывания
      damage: 0.035 // урон своему танку за выстрел на 100% нагрева (~0.5 в секунду на полных оборотах)
    },
    speed: 780,
    range: 500,
    radius: 3,
    spread: 0.055,
    knockback: 1.2,
    tracer: true,
    sound: "shredderShot"
  }
});

// Ремонтный луч (пушка Гайки, DLC «Сбой»): разряд без снаряда, как у теслы, но в одну цель — ту, что ближе
// к линии прицела. Свой танк (или своё здание, грузовик) — чинит, врага — бьёт слабее теслы. Боты с этой пушкой
// сами лечат самых побитых своих (ai.js).
Object.assign(WEAPONS, {
  mender: {
    label: TEXT.weapons["mender.label"],
    description: TEXT.weapons["mender.description"],
    heals: true,
    heal: 0.5,
    leech: 0.2, // попал во врага — свой танк чинится на столько (IDEAS, 16.12.2026)
    damage: 0.6,
    coverDamage: 0.3, // луч без цели жжёт укрытие или объект на пути (все пушки ломают объекты, 17.12.2026)
    magazine: 6,
    interval: 0.3,
    reload: 2,
    range: 320,
    spread: 0,
    knockback: 2,
    sound: "droneHeal"
  }
});

// --- Снежки (уровень «Снежки», winter-7) ---
// mission: true — пушка только для своей миссии: её нет ни в меню, ни у ботов, ни на полигоне.
// Снежок не ломает укрытия и не убивает: «смертельный» снежок замораживает танк (js/campaign.js, snowball).
Object.assign(WEAPONS, {
  snowball: {
    label: TEXT.weapons["snowball.label"],
    description: TEXT.weapons["snowball.description"],
    damage: 1.5,
    coverDamage: 0,
    magazine: 4,
    interval: 0.32,
    reload: 1.4,
    speed: 600,
    range: 540,
    radius: 6,
    spread: 0.03,
    knockback: 14,
    snow: true,
    mission: true,
    sound: "snowThrow"
  },
  // «Крестовик» (DLC «Защитница Пустошей», уровень «Крестовик»): Tesla, которую Гайка по рации помогла собрать из
  // катушки «Голиафа», — разряд сразу в четыре стороны крестом от прицела (combat.js, fireTesla). Только в миссии
  cross: {
    label: TEXT.weapons["cross.label"],
    description: TEXT.weapons["cross.description"],
    chain: true,
    cross: true,
    damage: 1.2,
    chainDamage: [1.4, 0.8],
    jump: 140,
    slow: 0.3,
    slowTime: 1,
    coverDamage: 0.5,
    magazine: 6,
    interval: 0.5,
    reload: 2.2,
    range: 330,
    spread: 0,
    knockback: 3,
    mission: true,
    sound: "teslaZap"
  }
});

// В меню и у ботов — все, кроме прототипов и пушек миссий; на полигоне — все, кроме пушек миссий.
export const WEAPON_IDS = Object.keys(WEAPONS).filter((id) => !WEAPONS[id].experimental && !WEAPONS[id].mission);
export const ALL_WEAPON_IDS = Object.keys(WEAPONS).filter((id) => !WEAPONS[id].mission);

export function weaponOf(actor) {
  return WEAPONS[actor.weaponId] || WEAPONS.smoke;
}
