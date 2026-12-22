// Фоновый поток: готовит звуки и карты земли, чтобы игра не замирала. Заказывает его order() из forge.js.
import { supplies, forge } from './forge.js';
import { PLACES, survey } from './places.js';
self.onmessage = ({ data: what }) => {
  if (what === 'sounds') for (const j of supplies()) { const d = forge(j); self.postMessage([String(j), d], [d.buffer]); }
  else for (const id in PLACES) { const s = survey(id); self.postMessage([id, s], [s.map.buffer, s.wetAt.buffer, s.shoreAt.buffer]); }
  self.postMessage(null);
};
