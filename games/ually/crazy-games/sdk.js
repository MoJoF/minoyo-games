// Всё, что в сборке для CrazyGames касается их SDK. Игра о нём не знает: build.mjs подставляет в несколько мест обращения к window.UallyCG.
// Если SDK не загрузился (блокировщик) или выключен (чужой домен), игра идёт как обычно: сохраняет в браузере и берёт язык браузера.
const PATIENCE = 10000;   // сколько ждать SDK: на чужом домене он сам отвечает «выключен» примерно через 7 секунд

/**
 * Выбирает, каким устройством считать игрока в начале.
 *
 * @param {string} [type] - device.type из SDK: 'desktop', 'tablet' или 'mobile'.
 * @returns {?string} 'touch', 'keys' или null, если SDK не сказал (тогда игра решает сама).
 */
export const deviceOf = (type) => (type === 'mobile' || type === 'tablet' ? 'touch' : type === 'desktop' ? 'keys' : null);

/** Вызов SDK, который не должен уронить игру: ошибка уходит в консоль. */
function safe(f) { try { return f(); } catch (e) { console.warn('CrazyGames SDK:', e); return undefined; } }

/** Дожидается SDK. Возвращает его или null. */
async function connect() {
  const sdk = window.CrazyGames?.SDK; if (!sdk) return null;
  try {
    await Promise.race([sdk.init(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), PATIENCE))]);
    return sdk.environment === 'disabled' ? null : sdk;
  } catch (e) { console.warn('CrazyGames SDK:', e); return null; }
}

/** Где лежит сохранение: в модуле Data (с аккаунтом игрока), а если он недоступен — в браузере. */
function storage(sdk) {
  const data = sdk && safe(() => { sdk.data.getItem('ually:save'); return sdk.data; });
  const place = data || { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };
  return { getItem: (k) => place.getItem(k), setItem: (k, v) => place.setItem(k, v) };
}

/** Готовит window.UallyCG и только потом запускает игру: сохранение и язык читаются в первые же её строки. */
export async function boot(start) {
  const sdk = await connect(), info = sdk && safe(() => sdk.user.systemInfo);
  let muted = !!(sdk && safe(() => sdk.game.settings.muteAudio)), sound = null, playing = false;
  window.UallyCG = {
    store: storage(sdk),
    languages: info?.locale ? [info.locale] : null,
    device: deviceOf(info?.device?.type),
    /** fn(true) — сайт выключил звук. Его настройка главнее ползунков в меню игры. */
    audio(fn) { sound = fn; fn(muted); },
    /** Зовут каждый кадр; SDK слышит только перемены. */
    playing(on) { if (on === playing) return; playing = on; if (sdk) safe(() => (on ? sdk.game.gameplayStart() : sdk.game.gameplayStop())); },
    happy() { if (sdk) safe(() => sdk.game.happytime()); },
  };
  if (sdk) safe(() => sdk.game.addSettingsChangeListener((s) => { muted = !!s.muteAudio; sound?.(muted); }));
  if (sdk) safe(() => sdk.game.loadingStart());
  start();
  if (sdk) safe(() => sdk.game.loadingStop());
}
