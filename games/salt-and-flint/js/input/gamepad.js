// Геймпад: стики и нажатия. Раскладка стандартная, Xbox и PlayStation отличаются только подписями.

/**
 * Чей геймпад.
 * @param {string} id - Имя устройства от браузера.
 * @returns {'xbox'|'ps'} Какие подписи показывать; незнакомые считаются Xbox.
 */
export const brandOf = (id = '') => (/045e|xbox|xinput/i.test(id) || !/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) ? 'xbox' : 'ps');

/**
 * Убирает дрожание стика около середины.
 * @param {number} x - Отклонение x от -1 до 1.
 * @param {number} y - Отклонение y от -1 до 1.
 * @param {number} [zone] - Мёртвая зона.
 * @returns {[number, number]} Отклонение с плавным началом.
 */
export function dead(x, y, zone = 0.2) { const l = Math.sqrt(x * x + y * y); if (l < zone) return [0, 0]; const k = Math.min(1, (l - zone) / (0.95 - zone)) / l; return [x * k, y * k]; }

const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'up', 'down', 'left', 'right'];

export function createGamepad() {
  let before = [], had = false;
  return {
    /** Раз в кадр: { move, look, pressed, released, active, brand, gone } или null, если геймпада нет. gone — его только что отключили. */
    poll() {
      let pads = []; try { pads = [...navigator.getGamepads()].filter((p) => p?.connected && p.mapping === 'standard'); } catch { /* браузер без геймпадов */ }
      const pad = pads.sort((a, b) => b.timestamp - a.timestamp)[0]; if (!pad) { const gone = had; had = false; before = []; return gone ? { gone: true, pressed: [], released: [], active: false, move: [0, 0], look: [0, 0] } : null; }
      const now = pad.buttons.map((b) => b.pressed || b.value > 0.5), move = dead(pad.axes[0], pad.axes[1]), look = dead(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
      const pressed = had ? NAMES.filter((_, i) => now[i] && !before[i]) : [], released = NAMES.filter((_, i) => !now[i] && before[i]); before = now; had = true;
      return { move, look, pressed, released, brand: brandOf(pad.id), gone: false, active: now.some(Boolean) || move.some(Boolean) || look.some(Boolean) };
    },
  };
}
