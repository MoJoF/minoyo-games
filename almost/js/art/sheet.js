/** Чистый холст: на странице обычный, в фоновом потоке — без страницы. */
export function sheet(w, h) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
