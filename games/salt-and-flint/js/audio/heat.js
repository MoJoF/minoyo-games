// Накал боя: из событий рядом с камерой выходят слой музыки 0–3 и песня. Без Web Audio, состояние не меняется на месте.

export const HEAT = {
  fade: 2.5,        // с, за сколько накал падает в e раз
  cap: 3,
  loud: 1,          // выше этого идёт настоящая стрельба
  faint: 0.35,      // ниже этого тишина
  build: 2,         // с настоящей стрельбы до боевой песни
  calmFor: 8,       // наименьшее время спокойной музыки перед боем
  battleFor: 20,    // наименьшая длина боя
  release: 12,      // с тишины до отбоя; вместе со спадом накала выходит 14–18
  layerFor: 6,      // наименьшее время одного слоя
  restAfter: 150, rest: 40,
  bed: [120, 270],  // через сколько спокойная песня уступает другой
  gap: 5,           // пауза между calm и night
};

/** @returns {object} Начальное состояние: спокойная музыка, слой 1. */
export const createHeat = () => ({ energy: 0, active: 0, quiet: 0, mode: 'calm', modeFor: HEAT.calmFor, layer: 1, layerFor: 0, bed: 'calm', bedFor: 0, pause: 0, idle: 0 });

/**
 * Добавляет накал от события.
 * @param {object} state - Состояние.
 * @param {number} amount - Вес события с учётом громкости на месте камеры, не меньше 0.
 * @returns {object} Новое состояние.
 */
export const stoke = (state, amount) => ({ ...state, energy: Math.min(HEAT.cap, state.energy + Math.max(0, amount || 0)) });

/**
 * Какая песня должна звучать.
 * @param {object} state - Состояние.
 * @returns {'calm'|'night'|'battle'|null} null это пауза тишины между песнями.
 */
export const songOf = (state) => (state.mode === 'battle' ? 'battle' : state.pause > 0 ? null : state.bed);

/** Какой слой хочется при таком накале, с запасом между 2 и 3. */
function wish({ mode, energy, layer, idle }) {
  if (mode === 'battle') return energy >= (layer >= 3 ? 1.2 : 2) ? 3 : 2;
  if (energy >= HEAT.faint) return 2;
  return idle % (HEAT.restAfter + HEAT.rest) >= HEAT.restAfter ? 0 : 1;
}

/**
 * Прошло время: накал остывает, при нужде меняются песня и слой.
 * @param {object} state - Состояние.
 * @param {number} dt - Секунды, не больше секунды за раз.
 * @param {{ calm?: number, night?: number }} [lengths] - Длины спокойных песен в секундах.
 * @returns {object} Новое состояние.
 */
export function cool(state, dt, lengths = {}) {
  const s = { ...state, energy: state.energy * Math.exp(-dt / HEAT.fade), modeFor: state.modeFor + dt, layerFor: state.layerFor + dt };
  const heard = s.energy >= HEAT.faint; let turned = false;
  if (s.mode === 'calm') {
    s.active = s.energy >= HEAT.loud ? s.active + dt : Math.max(0, s.active - dt / 2);
    if (s.active >= HEAT.build && s.modeFor >= HEAT.calmFor) { Object.assign(s, { mode: 'battle', modeFor: 0, active: 0, quiet: 0, pause: 0 }); turned = true; }
  } else {
    s.quiet = heard ? 0 : s.quiet + dt;
    if (s.quiet >= HEAT.release && s.modeFor >= HEAT.battleFor) { Object.assign(s, { mode: 'calm', modeFor: 0, quiet: 0 }); turned = true; }
  }
  if (s.mode === 'calm') {
    if (s.pause > 0) { s.pause = Math.max(0, s.pause - dt); if (!s.pause) { s.bed = s.bed === 'calm' ? 'night' : 'calm'; s.bedFor = 0; } }
    else { s.bedFor += dt; if (!heard && s.bedFor >= Math.max(HEAT.bed[0], Math.min(HEAT.bed[1], lengths[s.bed] || HEAT.bed[1]))) s.pause = HEAT.gap; }
  }
  s.idle = heard || s.mode === 'battle' ? 0 : s.idle + dt;
  const want = wish(s);
  if (want !== s.layer && (turned || s.layerFor >= (want > s.layer ? HEAT.layerFor / 2 : HEAT.layerFor))) { s.layer = want; s.layerFor = 0; }
  return s;
}
