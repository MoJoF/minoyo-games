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

export const WEAPON_IDS = Object.keys(WEAPONS);

export function weaponOf(actor) {
  return WEAPONS[actor.weaponId] || WEAPONS.smoke;
}
