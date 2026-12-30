// Шина событий: системы сообщают о случившемся и не знают, кто слушает.
//
// События игры и что в них лежит:
//   settings:changed  { key }            игрок поменял настройку
//   input:device      { kind, brand }    взяли другое устройство: 'keys', 'touch' или 'pad'; brand 'xbox' или 'ps'
//   save:failed       { }                браузер не дал записать сохранение

/**
 * Создаёт шину. Ошибка одного слушателя не мешает остальным: она уходит в журнал браузера.
 *
 * @param {(error: unknown, event: string) => void} [report] - Куда сообщать об ошибке слушателя.
 * @returns {{on: (event: string, callback: (data: object) => void) => () => void, emit: (event: string, data?: object) => void, clear: () => void}}
 *   on возвращает функцию отписки.
 */
export function createEventBus(report = (error, event) => console.error(event, error)) {
  const listeners = new Map();
  return {
    on(event, callback) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      const set = listeners.get(event); set.add(callback);
      return () => { set.delete(callback); if (!set.size && listeners.get(event) === set) listeners.delete(event); };
    },
    emit(event, data = {}) { for (const callback of [...(listeners.get(event) ?? [])]) { try { callback(data); } catch (error) { report(error, event); } } },
    clear() { listeners.clear(); },
  };
}
