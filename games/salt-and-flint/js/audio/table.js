// Звуки Opportunity для createSounds. Своё выше и чище, чужое из той же семьи, но ниже и с хрустом приставки.
import { soundOf } from './studio/sounds.js';

/** Кольцо места покороче библиотечного: длинное на телефоне считается заметную долю секунды. */
const short = (path, k) => { const r = soundOf(path); return { ...r, layers: r.layers.map((l) => ({ ...l, ...(l.at ? { at: l.at * k } : {}), time: l.time * k, ...(l.hold ? { hold: l.hold * k } : {}) })) }; };

const sq = (from, at, time, o = {}) => ({ wave: 'square', duty: 0.25, from, at, time, ...o });
const notes = (list, step, time, last) => list.map((from, i) => sq(from, i * step, i === list.length - 1 ? last : time));

/** Тот же выстрел у чужого: ниже и грубее, чтобы отличался с закрытыми глазами. */
function foe(path) {
  const r = soundOf(path), down = (f) => f * 0.6;
  return { ...r, crush: { bits: 6, hold: 3 }, layers: r.layers.map((l) => ({ ...l, ...(l.from ? { from: down(l.from) } : {}), ...(l.to ? { to: down(l.to) } : {}) })) };
}

/** Звук выстрела: своя и чужая версии с одними правилами частоты. */
const gun = (name, path, rule) => {
  const theirs = `foe${name[0].toUpperCase()}${name.slice(1)}`;
  return { [name]: { use: path, ...rule }, [theirs]: { use: foe(path), ...rule, vol: rule.vol * 0.9 } };
};

export const TABLE = {
  // панели и лента
  ui: { use: 'ui.click', vol: 0.6, gap: 40 },
  select: { use: { vol: 0.45, layers: [sq(784, 0, 0.05), sq(1047, 0.045, 0.08)] }, vol: 0.7, gap: 80 },
  order: { use: 'ui.confirm', vol: 0.6, gap: 90 },
  refuse: { use: 'ui.refuse', vol: 0.8, gap: 250 },
  place: { use: 'work.place', vol: 0.8, gap: 90 },
  built: { use: 'work.built', vol: 0.8, gap: 400 },
  ready: { use: { vol: 0.5, layers: notes([523, 523, 784, 1047], 0.085, 0.07, 0.3) }, vol: 0.8, gap: 600 },
  message: { use: 'ui.message', vol: 0.8, gap: 700 },
  alarm: { use: 'ui.alarm', vol: 0.95, gap: 8500, most: 1 },
  coin: { use: 'ui.coin', vol: 0.6, gap: 90 },
  win: { use: { vol: 0.55, layers: notes([523, 659, 784, 1047], 0.14, 0.13, 0.7) }, gap: 2000, most: 1 },
  lose: { use: { vol: 0.55, layers: notes([440, 349, 294, 220], 0.22, 0.2, 0.9) }, gap: 2000, most: 1 },
  fell: { use: { vol: 0.75, drive: 1.4, layers: [{ wave: 'sawtooth', from: 196, time: 0.55, a: 0.03, hold: 0.3, filter: { type: 'low', from: 1400, to: 900 } }, { wave: 'sawtooth', from: 131, at: 0.5, time: 1.1, a: 0.03, hold: 0.6, filter: { type: 'low', from: 1400, to: 300 } }] }, gap: 1500, most: 1 },

  // выстрелы
  ...gun('shot', 'gun.blaster', { vol: 0.34, gap: 70, many: 4, most: 4 }),
  ...gun('plasma', 'gun.plasma', { vol: 0.42, gap: 140, many: 3, most: 3 }),
  ...gun('twin', 'gun.twin', { vol: 0.45, gap: 130, many: 3, most: 2 }),
  ...gun('turret', 'gun.turret', { vol: 0.45, gap: 110, many: 3, most: 3 }),
  ...gun('mortar', 'gun.mortar', { vol: 0.7, gap: 220, many: 3, most: 3 }),

  // попадания, гибель, взрывы
  deflect: { use: 'blade.deflect', vol: 0.55, gap: 110, many: 4, most: 3 },
  hit: { use: 'hit.body', vol: 0.28, gap: 90, many: 4, most: 3 },
  blade: { use: 'blade.hit', vol: 0.34, gap: 110, many: 4, most: 3 },
  wall: { use: 'hit.concrete', vol: 0.38, gap: 120, many: 4, most: 3 },
  metal: { use: 'hit.metal', vol: 0.36, gap: 130, many: 4, most: 3 },
  down: { use: 'hit.down', vol: 0.3, gap: 160, many: 3, most: 2 },
  lost: { use: { vol: 0.55, layers: [sq(660, 0, 0.1, { duty: 0.5 }), sq(440, 0.11, 0.26, { duty: 0.5, to: 330 })] }, vol: 0.8, gap: 450, many: 2, most: 2 },
  crash: { use: 'blast.big', vol: 0.75, gap: 240, many: 3, most: 3 },
  blast: { use: { vol: 1, drive: 2.5, layers: [...soundOf('blast.small').layers, { wave: 'square', duty: 0.3, from: 1800, to: 90, bend: 3, time: 0.45, vol: 0.5 }, { wave: 'crackle', from: 1500, at: 0.1, time: 0.5, vol: 0.6 }] }, vol: 0.85, gap: 300, many: 2, most: 2 },
  collapse: { use: 'blast.fall', vol: 0.85, gap: 350, many: 2, most: 2 },
  raze: { use: 'blast.chip', vol: 0.4, gap: 300, many: 2, most: 2 },

  // поселение
  came: { use: { vol: 0.35, layers: [{ wave: 'triangle', from: 587, time: 0.07 }, { wave: 'triangle', from: 880, at: 0.08, time: 0.12 }] }, vol: 0.45, gap: 3000, most: 1 },
  left: { use: { vol: 0.45, layers: [{ wave: 'triangle', from: 440, time: 0.12 }, { wave: 'triangle', from: 294, at: 0.13, time: 0.28 }] }, vol: 0.75, gap: 4000, most: 1 },
  hunger: { use: { vol: 0.5, layers: [sq(233, 0, 0.16, { duty: 0.5 }), sq(220, 0.2, 0.16, { duty: 0.5 }), sq(175, 0.4, 0.4, { duty: 0.5 })] }, vol: 0.85, gap: 8000, most: 1 },

  // шум места
  rain: { use: short('place.rain', 0.7), vol: 0.07 },
  city: { use: short('place.city', 0.6), vol: 0.13 },
};

/** Частый шум боя: у него общий запас голосов, чтобы пятьсот бойцов не слились в кашу. */
export const CHATTER = new Set(['shot', 'foeShot', 'plasma', 'foePlasma', 'turret', 'foeTurret', 'hit', 'blade', 'wall', 'metal', 'down']);
export const LOOPS = ['rain', 'city'];
