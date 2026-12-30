// --- ОЧКИ И КОМБО ---
// Блоки, разбитые подряд без касания платформы, дают множитель: каждые 5 блоков +1 (до x5).
import { COMBO_STEP, COMBO_MAX_MULT } from './config.js';
import { state } from './state.js';
import { addFloater } from './effects.js';
import { sound } from './sound.js';
import { updateUI } from './ui.js';

export function comboMultiplier() {
  return Math.min(COMBO_MAX_MULT, 1 + Math.floor(state.combo / COMBO_STEP));
}

// Очки без комбо (бонусы, босс).
export function addScore(points, x, y, color = '#fde68a') {
  if (points <= 0) return;
  state.score += points;
  if (state.scorer) state.contrib[state.scorer.slot] += points; // вклад игрока (онлайн)
  if (x !== undefined) addFloater(`+${points}`, x, y, color, 13);
  updateUI();
}

// Очки за разбитый блок с учётом комбо.
export function addBrickScore(points, x, y) {
  const mult = comboMultiplier();
  state.combo++;
  const newMult = comboMultiplier();
  if (newMult > mult) {
    sound.combo(newMult);
    addFloater(`КОМБО x${newMult}`, x, y - 14, '#f0abfc', 16);
  }
  const total = points * mult;
  addScore(total, x, y, mult > 1 ? '#f0abfc' : '#fde68a');
}

export function resetCombo() {
  state.combo = 0;
}
