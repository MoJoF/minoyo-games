// Какой AR доступен на этом устройстве. Отдельно от остального кода AR, чтобы не загружать его раньше времени.

/**
 * @returns {Promise<'yes'|'camera'|'insecure'|'no'>} yes — настоящий AR (WebXR); camera — камера и датчик поворота, без слежения за шагами
 */
export async function arSupport() {
  if (!isSecureContext) return 'insecure';
  try { if (await navigator.xr?.isSessionSupported('immersive-ar')) return 'yes'; } catch (error) { console.warn('WebXR не отвечает', error); }
  // Датчик поворота обещают и компьютеры без него, поэтому смотрим ещё и на сенсорный экран
  return navigator.mediaDevices?.getUserMedia && 'DeviceOrientationEvent' in window && navigator.maxTouchPoints > 0 ? 'camera' : 'no';
}

/**
 * Просит доступ к датчику поворота. Вызывать первым делом в обработчике нажатия: iPhone спрашивает только тогда.
 * @returns {Promise<'granted'|'denied'|'late'>} late — браузер не счёл вызов ответом на нажатие, надо нажать ещё раз
 */
export async function askMotion() {
  if (typeof DeviceOrientationEvent.requestPermission !== 'function') return 'granted';   // спрашивает только Safari
  try { return await DeviceOrientationEvent.requestPermission() === 'granted' ? 'granted' : 'denied'; } catch (error) { console.warn('Датчик поворота не дали', error); return 'late'; }
}
