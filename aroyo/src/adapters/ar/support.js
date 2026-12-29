// Умеет ли это устройство AR. Отдельно от webxr.js, чтобы не загружать остальной код AR раньше времени.

/** @returns {Promise<'yes'|'insecure'|'no'>} */
export async function arSupport() {
  if (!isSecureContext) return 'insecure';
  try { return await navigator.xr?.isSessionSupported('immersive-ar') ? 'yes' : 'no'; } catch (error) { console.warn('WebXR не отвечает', error); return 'no'; }
}
