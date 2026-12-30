// Шина событий: части игры узнают о событиях матча, не зная друг о друге.
//
// События матча (имя: данные):
//   battle:hit        { x, y, side, melee, building, stone }   удар или стрела дошли до цели
//   battle:shot       { x, y, side, kind, stone, heavy }  выстрел; kind — кто стрелял (у турели и штаба пусто), stone — снаряд мортиры, heavy — плазма
//   battle:deflect    { x, y, side }                    выстрел отбит клинком
//   battle:blast      { x, y, side }                    сработал заряд Искры
//   battle:crash      { x, y }                          камень упал
//   battle:death      { id, kind, side, x, y }          погиб боец или житель
//   building:placed   { id, kind, side, x, y }          заложена стройка
//   building:done     { id, kind, side }                стройка закончена
//   building:lost     { id, kind, side, x, y, razed }   здание разрушено, razed — разобрал сам хозяин
//   building:hurt     { id, kind, side, by }            по зданию бьют (не чаще раза в 10 секунд на здание)
//   economy:delivered { stock, amount, x, y, side }     житель принёс груз
//   economy:hunger    { side }                          еда закончилась
//   people:came       { side }                          пришёл новый житель
//   people:left       { side }                          житель ушёл из поселения
//   people:unhappy    { side }                          жить стало невыносимо, скоро начнут уходить
//   people:enlisted   { side, squad, kind, at }         житель стал бойцом
//   army:tired        { side, squad, x, y }             отряд без пайков устал
//   bot:says          { side, key, data }               реплика командира: key из TEXT.says, data — что подставить
//   side:fell         { side }                          сторона потеряла штаб
//   match:over        { winner }                        матч закончен, winner — номер команды или -1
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
