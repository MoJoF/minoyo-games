// Шина событий: части игры узнают о событиях матча, не зная друг о друге.
//
// События матча (имя: данные):
//   battle:hit        { x, y, side, melee, building }   удар или стрела дошли до цели
//   battle:shot       { x, y }                          выпущена стрела
//   battle:death      { id, kind, side, x, y }          погиб боец или житель
//   building:placed   { id, kind, side, x, y }          заложена стройка
//   building:done     { id, kind, side }                стройка закончена
//   building:lost     { id, kind, side, x, y, razed }   здание разрушено, razed — разобрал сам хозяин
//   building:hurt     { id, kind, side }                по зданию бьют (не чаще раза в 10 секунд на здание)
//   economy:delivered { stock, amount, x, y, side }     житель принёс груз
//   economy:hunger    { side }                          еда закончилась
//   people:came       { side }                          пришёл новый житель
//   people:enlisted   { side, squad, kind }             житель стал бойцом
//   raid:warning      { ticks }                         скоро набег
//   raid:started      { side }                          набег вышел
//   match:over        { winner }                        матч закончен
export class EventBus {
  constructor() { this.listeners = new Map(); }

  /** Подписаться. Возвращает функцию отписки. */
  on(event, callback) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(callback);
    return () => this.listeners.get(event)?.delete(callback);
  }

  /** Сообщить о событии. Ошибка одного слушателя не мешает остальным и матчу. */
  emit(event, payload) {
    for (const callback of [...(this.listeners.get(event) ?? [])]) {
      try { callback(payload); } catch (error) { console.error(`Событие ${event}:`, error); }
    }
  }

  clear() { this.listeners.clear(); }
}
