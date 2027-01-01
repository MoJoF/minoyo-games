// Правила игры без экрана: что меняется за кадр. Здесь пока только ходьба по пустой комнате.
const SPEED = 0.45;    // доля комнаты в секунду
const STEP = 0.05;     // один шаг

export function createGame(save) {
  let walked = 0;
  return {
    /** mx, my — куда идти, от -1 до 1; dt — секунды. Вернёт true, когда пора звучать шагу. */
    update(dt, mx, my) {
      const x = Math.max(0, Math.min(1, save.x + mx * SPEED * dt)), y = Math.max(0, Math.min(1, save.y + my * SPEED * dt));
      walked += Math.hypot(x - save.x, y - save.y); save.x = x; save.y = y;
      if (walked < STEP) return false;
      walked = 0; save.steps++; return true;
    },
  };
}
