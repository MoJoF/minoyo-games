// Фоновый поток: строит участки, чтобы кадр не ждал рельефа.
import { buildPatch } from './surface.js';

onmessage = ({ data: { key, planet, face, level, x, y } }) => {
  const from = performance.now(), patch = buildPatch(planet, face, level, x, y);
  postMessage({ key, ...patch, ms: performance.now() - from }, [patch.data.buffer]);
};
