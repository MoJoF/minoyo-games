// Фоновый поток: лепит сетки и отдаёт их без копирования.
import { heroParts, dragonParts } from './sculpt.js';
self.onmessage = ({ data: j }) => {
  const parts = j.kind === 'extra' ? dragonParts() : heroParts(j.kind, !j.fine);
  self.postMessage({ ...j, parts }, Object.values(parts).flatMap((p) => (p.i ? [p.v.buffer, p.i.buffer] : [p.v.buffer])));
};
