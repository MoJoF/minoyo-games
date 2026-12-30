// Офлайн-кэш и установка теперь общие для всего сайта: service worker лежит в корне (/sw.js)
// и регистрируется главной страницей и заставкой (splash/splash.js). Своего service worker у игры больше нет,
// поэтому здесь заглушки: «Доступна новая версия» не показывается, свежая версия берётся из сети сама.

/** @param {{ onUpdateReady?: () => void }} [_options] */
export async function registerServiceWorker(_options = {}) {}

/** «Обновить» в главном меню: просто перезагрузить страницу. */
export async function applyUpdate() {
  window.location.reload();
}
