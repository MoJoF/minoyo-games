// Ударные: каждый звук это рецепт для renderSound. Наборы отличаются характером, имена звуков у всех одинаковые, поэтому ритм можно переодеть, не меняя нот.
import { renderSound } from './dsp.js';

const BASE = {
  kick: { vol: 0.95, drive: 1.6, layers: [{ from: 160, to: 44, bend: 5, time: 0.34, a: 0.001, curve: 2.2 }, { wave: 'noise', time: 0.012, vol: 0.35, filter: { type: 'high', from: 1800 } }] },
  snare: { vol: 0.8, layers: [{ from: 230, to: 160, bend: 3, time: 0.14, vol: 0.7, curve: 2.4 }, { wave: 'noise', time: 0.2, vol: 0.8, curve: 2.6, filter: { type: 'band', from: 3200, to: 2200, q: 0.6 } }, { wave: 'noise', time: 0.05, vol: 0.4, filter: { type: 'high', from: 5000 } }] },
  clap: { vol: 0.7, layers: [0, 0.011, 0.023].map((at) => ({ wave: 'noise', at, time: 0.02, vol: 0.8, filter: { type: 'band', from: 1500, q: 1.2 } })).concat({ wave: 'noise', at: 0.032, time: 0.2, curve: 3, filter: { type: 'band', from: 1400, q: 1 } }) },
  hat: { vol: 0.55, layers: [{ wave: 'noise', time: 0.05, curve: 3, filter: { type: 'high', from: 8200 } }] }, open: { vol: 0.5, layers: [{ wave: 'noise', time: 0.32, curve: 2.4, filter: { type: 'high', from: 7200 } }] },
  ride: { vol: 0.35, layers: [{ wave: 'noise', time: 0.5, vol: 0.5, curve: 3, filter: { type: 'band', from: 9000, q: 2 } }, { wave: 'square', from: 5200, time: 0.3, vol: 0.2, curve: 3 }, { wave: 'square', from: 7900, time: 0.35, vol: 0.14, curve: 3 }] },
  crash: { vol: 0.55, layers: [{ wave: 'noise', time: 1.7, curve: 3, filter: { type: 'high', from: 4800, to: 3000 } }, { wave: 'noise', time: 0.08, vol: 0.5, filter: { type: 'band', from: 2500 } }] },
  tom: { vol: 0.85, layers: [{ from: 190, to: 92, bend: 3, time: 0.3, curve: 2.2 }, { wave: 'noise', time: 0.02, vol: 0.25, filter: { type: 'band', from: 1200 } }] },
  rim: { vol: 0.5, layers: [{ wave: 'triangle', from: 1750, to: 1500, time: 0.03 }, { from: 480, time: 0.035, vol: 0.6 }] }, shaker: { vol: 0.42, layers: [{ wave: 'noise', a: 0.02, time: 0.08, curve: 2, filter: { type: 'band', from: 7000, q: 1.2 } }] },
  metal: { vol: 0.5, layers: [{ wave: 'square', from: 620, time: 0.3, vol: 0.5, curve: 3.4, ring: 1370 }, { wave: 'square', from: 933, time: 0.24, vol: 0.4, curve: 3.4, ring: 2210 }, { wave: 'noise', time: 0.03, vol: 0.4, filter: { type: 'high', from: 4000 } }] },
  zap: { vol: 0.5, layers: [{ wave: 'sawtooth', from: 2400, to: 120, bend: 4, time: 0.16 }] },
};
const swap = (over) => Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, { ...v, ...(over[k] ?? {}) }]));

export const KITS = {
  /** Обычная электронная установка. */
  studio: BASE,
  /** Восьмидесятые: гулкий малый с обрубленным хвостом, широкие тома. */
  retro: swap({ snare: { vol: 0.9, drive: 1.5, layers: [{ from: 210, to: 170, time: 0.16, vol: 0.6 }, { wave: 'noise', time: 0.26, hold: 0.17, a: 0.001, curve: 1.2, vol: 0.62, filter: { type: 'band', from: 2300, to: 1500, q: 0.5 } }, { wave: 'noise', time: 0.04, vol: 0.5, filter: { type: 'high', from: 5000 } }] }, tom: { vol: 0.95, drive: 1.3, layers: [{ from: 230, to: 78, bend: 2.4, time: 0.46, curve: 1.8 }, { wave: 'noise', time: 0.2, hold: 0.1, vol: 0.14, filter: { type: 'band', from: 900 } }] } }),
  /** Тяжёлая: перегруженная бочка и железо. */
  heavy: swap({ kick: { vol: 1, drive: 4, layers: [{ from: 210, to: 38, bend: 6, time: 0.42, a: 0.001, curve: 1.8 }, { wave: 'noise', time: 0.02, vol: 0.6, filter: { type: 'band', from: 2600 } }] }, snare: { vol: 0.92, drive: 2.6, layers: [{ from: 200, to: 130, time: 0.18, vol: 0.8 }, { wave: 'noise', time: 0.28, curve: 2, filter: { type: 'band', from: 2100, to: 1200, q: 0.5 } }] }, metal: { vol: 0.62, drive: 1.8, layers: [{ wave: 'square', from: 410, time: 0.5, vol: 0.6, curve: 3, ring: 1130 }, { wave: 'square', from: 777, time: 0.42, vol: 0.5, curve: 3, ring: 1810 }, { wave: 'noise', time: 0.05, vol: 0.5, filter: { type: 'high', from: 3000 } }] } }),
  /** Приставка: шум ступенями и импульсы. */
  chip: swap({ kick: { vol: 0.9, crush: { bits: 5, hold: 2 }, layers: [{ wave: 'steps', from: 220, to: 40, bend: 4, time: 0.18, curve: 1.4 }] }, snare: { vol: 0.62, crush: { bits: 5, hold: 3 }, layers: [{ wave: 'noise', hold8: 6, time: 0.15, curve: 1.8 }, { wave: 'steps', from: 240, to: 120, time: 0.06, vol: 0.6 }] }, hat: { vol: 0.3, crush: { bits: 4 }, layers: [{ wave: 'noise', hold8: 2, time: 0.035, curve: 1.5, filter: { type: 'high', from: 5000 } }] }, open: { vol: 0.3, crush: { bits: 4 }, layers: [{ wave: 'noise', hold8: 2, time: 0.17, curve: 1.5, filter: { type: 'high', from: 5000 } }] }, tom: { vol: 0.8, crush: { bits: 5, hold: 2 }, layers: [{ wave: 'steps', from: 320, to: 110, bend: 2, time: 0.2 }] }, crash: { vol: 0.42, crush: { bits: 5, hold: 2 }, layers: [{ wave: 'noise', hold8: 4, time: 0.8, curve: 2 }] }, metal: { vol: 0.4, crush: { bits: 4 }, layers: [{ wave: 'square', duty: 0.25, from: 1200, time: 0.12, ring: 700 }] } }),
  /** Пыльная: глухая и мягкая, для лоуфая. */
  dusty: swap({ kick: { vol: 0.85, drive: 1.3, layers: [{ from: 120, to: 46, bend: 4, time: 0.26, a: 0.002, curve: 2 }] }, snare: { vol: 0.55, drive: 1.4, layers: [{ from: 190, to: 150, time: 0.1, vol: 0.6 }, { wave: 'noise', time: 0.16, curve: 2.6, filter: { type: 'low', from: 3200, to: 1400 } }] }, hat: { vol: 0.24, layers: [{ wave: 'noise', time: 0.045, curve: 3, filter: { type: 'band', from: 6200, q: 0.8 } }] }, open: { vol: 0.24, layers: [{ wave: 'noise', time: 0.22, curve: 2.4, filter: { type: 'band', from: 5600, q: 0.8 } }] } }),
  /** Большие барабаны: для марша, осады и легенды. */
  taiko: swap({ kick: { vol: 1, drive: 1.5, layers: [{ from: 105, to: 42, bend: 3, time: 0.75, a: 0.002, curve: 2 }, { from: 210, to: 90, time: 0.2, vol: 0.4 }, { wave: 'noise', time: 0.03, vol: 0.3, filter: { type: 'low', from: 900 } }] }, tom: { vol: 0.95, drive: 1.3, layers: [{ from: 165, to: 74, bend: 3, time: 0.5, curve: 2 }, { wave: 'noise', time: 0.025, vol: 0.35, filter: { type: 'band', from: 800 } }] }, snare: { vol: 0.75, layers: [{ from: 260, to: 190, time: 0.16, vol: 0.6 }, { wave: 'noise', time: 0.22, curve: 2.2, filter: { type: 'band', from: 2600, q: 0.7 } }] } }),
};
/** Выравнивание наборов по замеру: при vol 1 обычный рисунок набора даёт около −23 LUFS. */
export const KIT_LEVEL = { studio: 0.3, retro: 0.24, heavy: 0.15, chip: 0.4, dusty: 0.55, taiko: 0.18 };
export const DRUMS = Object.keys(BASE);
/** Готовый звук ударного: рецепт набора, посчитанный в буфер. */
export const drumSound = (kit, name, rate) => renderSound({ seed: name.length * 7 + 3, ...KITS[kit][name] }, rate);
