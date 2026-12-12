// --- ПУШКИ ---
// magazine — снарядов в магазине, interval — пауза между выстрелами, reload — перезарядка пустого магазина.
// Урон по укрытиям считается отдельно (coverDamage), чтобы рельса не сносила кирпич одним выстрелом.

export const WEAPONS = {
  smoke: {
    label: "Smoke",
    description: "Надёжная пушка: 3 снаряда по 1.5 урона, средняя дальность. Хороша против всего понемногу.",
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
    label: "Tweens",
    description: "Два ствола стреляют по очереди: 12 мелких снарядов по 0.5 урона. Ближний бой, есть разброс.",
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
    label: "Railgun",
    description: "Заряд 0.8 с, во время заряда танк замедляется, а враги видят луч прицела. Пробивает двоих, 4 урона, дальность 720.",
    damage: 4,
    coverDamage: 2,
    magazine: 1,
    interval: 0.4,
    reload: 4.5,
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
    label: "Scatter",
    description: "Дробовик: 5 дробин веером по 0.6 урона, вплотную — 3. Дальность 260, издалека дробь слабеет до 40%.",
    damage: 0.6,
    coverDamage: 0.3,
    magazine: 2,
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
    label: "Mortar",
    description: "Миномёт: навесом через стены в точку прицела (140–600). Взрыв радиусом 70: в центре 2.5, на краю 1. Летит 1.1 с, место падения видно.",
    damage: 2.5,
    splashEdge: 1,
    splash: 70,
    coverDamage: 2.5,
    magazine: 1,
    interval: 0.3,
    reload: 2.2,
    range: 600,
    minRange: 140,
    flightTime: 1.1,
    lob: true,
    radius: 7,
    spread: 0,
    knockback: 14,
    sound: "mortarShot"
  },
  torch: {
    label: "Torch",
    description: "Огнемёт: держи огонь — конус 180 пикс. бьёт всех в нём (1.6 в с) и поджигает (0.3 в с, 3 с). Бак на 2.5 с, жжёт ящики.",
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
    label: "Bouncer",
    description: "Рикошет: 4 снаряда по 1.2, отскакивают от стен до 2 раз, каждый отскок +0.3 урона. Отскочивший снаряд ранит и тебя (вполсилы).",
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
    label: "Hornet",
    description: "Ракеты: 2 по 1.6. Через 0.25 с ракета сама доворачивает к врагу впереди (конус 40°). Медленная, разгоняется; резкий манёвр сбивает её.",
    damage: 1.6,
    coverDamage: 1,
    magazine: 2,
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
    sound: "rocketShot"
  },
  tesla: {
    label: "Tesla",
    description: "Тесла: разряд без снаряда в ближайшего врага (300 пикс.), потом ещё в 2 рядом. Урон 1.2 → 0.8 → 0.5, все задетые замедлены на 30% на 1 с.",
    chain: true,
    damage: 1.2,
    chainDamage: [1.2, 0.8, 0.5],
    jump: 150,
    slow: 0.3,
    slowTime: 1,
    coverDamage: 0,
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
// Сильная сторона — давить огнём на средней дистанции; слабая — раскрутка (из засады первым не выстрелит),
// медленный ход и долгая смена ленты.
Object.assign(WEAPONS, {
  shredder: {
    label: "Shredder",
    description: "Пулемёт Гатлинга: держи огонь — стволы раскручиваются за 0.8 с, потом до 15 пуль в секунду по 0.18. Лента на 90, смена 3.2 с. Пока стволы крутятся, танк медленнее.",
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
    reload: 3.2,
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
    label: "Mender",
    description: "Ремонтный луч Гайки, 320 пикс.: целишь в своего — чинит на 0.5, во врага — 0.6 урона. 6 зарядов, смена 2 с. С усилением урона чинит в полтора раза больше.",
    heals: true,
    heal: 0.5,
    damage: 0.6,
    coverDamage: 0,
    magazine: 6,
    interval: 0.3,
    reload: 2,
    range: 320,
    spread: 0,
    knockback: 2,
    sound: "droneHeal"
  }
});

// В меню и у ботов — все, кроме прототипов; на полигоне — все.
export const WEAPON_IDS = Object.keys(WEAPONS).filter((id) => !WEAPONS[id].experimental);
export const ALL_WEAPON_IDS = Object.keys(WEAPONS);

export function weaponOf(actor) {
  return WEAPONS[actor.weaponId] || WEAPONS.smoke;
}
