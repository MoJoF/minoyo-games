// Фоновый поток: готовит звуки, чтобы игра не замирала. Заказывает его audio.js.
import { STOCK, sound } from './synth.js';
for (const name in STOCK) for (let i = 0; i < STOCK[name]; i++) { const d = sound(name, i); self.postMessage([name + i, d], [d.buffer]); }
self.postMessage(null);
