// Должности, зарплаты, эффективность и скорость сотрудников (docs/06 §2–7). Чистая логика.

/**
 * Должности и стандартные зарплаты в день (docs/06 §3). room — нанимают, когда открыто это помещение
 * (rooms/rooms.js; пользователь 2026-12-24).
 */
export const ROLES = Object.freeze({
  cashier: { name: 'Кассир', salaryCents: 100_00 },
  guard: { name: 'Охранник', salaryCents: 100_00 },
  loader: { name: 'Грузчик', salaryCents: 100_00 },
  seller: { name: 'Продавец', salaryCents: 100_00 },
  technician: { name: 'Техник', salaryCents: 75_00 },
  cleaner: { name: 'Уборщик', salaryCents: 75_00 },
  baker: { name: 'Пекарь', salaryCents: 100_00, room: 'bakery' },
  barista: { name: 'Бариста', salaryCents: 100_00, room: 'cafe' },
});

export const ROLE_IDS = Object.freeze(Object.keys(ROLES));

/** Начальные кадровые слоты: по одному на должность (docs/06 §2). Дополнительные — за очки развития (economy/upgrades.js). */
export const INITIAL_SLOTS_PER_ROLE = 1;

/** Стоимость найма — три дневные зарплаты (docs/06 §3). */
export const HIRE_SALARY_DAYS = 3;

export const START_EFFICIENCY = 100;
export const MAX_EFFICIENCY = 200;
/** +1% за завершённую задачу (docs/06 §5). */
export const EFFICIENCY_PER_TASK = 1;

/**
 * Повышение зарплаты (пользователь 2026-12-07 — вариант Claude): один раз, оклад становится 200% стандартного
 * для текущей должности, бонус скорости +30% (оба — максимумы docs/06 §7).
 */
export const RAISE_SALARY_FACTOR = 2;
export const RAISE_SPEED_BONUS = 0.3;
/** Общая скорость выполнения задач — не больше 200% базовой (docs/06 §6). */
export const MAX_TASK_SPEED = 2;

/** Имя сотрудника, которое задаёт игрок: не длиннее 12 символов. ВРЕМЕННО: длина не задана. */
export const MAX_STAFF_NAME_LENGTH = 12;

/** Подпись над головой: имя, заданное игроком, иначе должность (пользователь 2026-12-07). */
export function staffLabel(member) {
  return member.name || ROLES[member.role].name;
}

export function hireCostCents(role) {
  return ROLES[role].salaryCents * HIRE_SALARY_DAYS;
}

/** Оклад после повышения: 200% стандартного, округление вниз до доллара (docs/06 §4). */
export function raisedSalaryCents(member) {
  const target = ROLES[member.role].salaryCents * RAISE_SALARY_FACTOR;
  return Math.floor(Math.max(member.salaryCents, target) / 100) * 100;
}

/**
 * Множитель скорости выполнения задач: эффективность + бонус зарплаты, не больше 200% (docs/06 §6).
 * training — прибавка улучшения «Обучение» (сверх предела).
 */
export function taskSpeed(member, training = 0) {
  return Math.min(MAX_TASK_SPEED, member.efficiency / 100 + (member.raised ? RAISE_SPEED_BONUS : 0)) + training;
}

/** Время действия с учётом скорости: не меньше 50% обычного (docs/06 §6). */
export function taskSeconds(member, baseSeconds, training = 0) {
  return baseSeconds / taskSpeed(member, training);
}
