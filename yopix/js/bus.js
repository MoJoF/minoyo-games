/**
 * Шина событий: части редактора узнают об изменениях, не зная друг о друге.
 *
 * project:opened    { project }                    показан другой документ
 * project:changed   { project, outcome }           документ изменился; outcome от ядра: revision, structure, areas
 * project:list      {}                             открыли, закрыли или переименовали вкладку
 * project:saved     { project }                    изменилось project.saved: сохранён ли в браузере
 * sync:changed      { project }                    изменилась связь рисунка с сервером: project.sync и его state
 * project:empty     {}                             закрыли последнюю вкладку
 * project:cursor    { project }                    выбран другой слой или кадр
 * session:changed   { keys: string[] }             изменились настройки работы: инструмент, цвета, сетка и другие
 * view:changed      {}                             холст сдвинули или приблизили
 * player:changed    {}                             проигрывание началось, кончилось или показало следующий кадр
 * selection:changed {}                             изменилось выделение или поднятые пиксели
 * pointer:pressed   {}                             нажали на холст: проигрывание останавливается
 * pointer:cell      { cell: [x, y] | null }        курсор над другим пикселем
 * toast:show        { text, bad }                  коротко сказать человеку
 */
export class EventBus {
  #listeners = new Map();

  /** Подписывает на событие. Возвращает функцию, которая отписывает. */
  on(event, callback) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, new Set());
    this.#listeners.get(event).add(callback);
    return () => this.#listeners.get(event).delete(callback);
  }

  /** Сообщает о событии всем подписанным. Ошибка одного не мешает остальным. */
  emit(event, payload = {}) {
    for (const callback of [...(this.#listeners.get(event) ?? [])]) {
      try {
        callback(payload);
      } catch (error) {
        console.error(`Ошибка в обработчике ${event}`, error);
      }
    }
  }
}
