// Дома, в которые можно войти: где стоят, куда смотрит дверь, что внутри и кто живёт. Слова жителей — в text.js, обстановка — SETS в scenery.js.
// Отдельных мест для них нет: крыша и верх стен исчезают, пока своя героиня внутри (main.js), поэтому и входить можно без перехода.
// Дом — [x, z, ширина, глубина, { … }]: side — сторона двери (s, n, e, w); skin — какой он снаружи: house, lodge, villa, hut, store, manor; door — на сколько дверь сдвинута от середины; wide — большой: подруги входят следом; set — обстановка; cloth — цвет занавески.
// folk и marks — кто и что внутри: folk — [имя, u, v, поворот, занятие], marks — [имя, u, v, как выглядит]. Когда кто дома и что скажет — ASKS в spots.js: что житель говорит о доме, то в нём и должно быть видно. Счёт от середины дома, лицом к двери: u — поперёк (от −1 до 1), v — от дальней стены (−1) к двери (1), поворот 0 — лицом к двери.
import { TEXT } from './text.js';
import { fireOf, lampsOf } from './indoor.js';

const WALL = 0.4, GAP = 1.9;   // толщина стены и ширина двери
const TURN = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
const RED = [0.72, 0.16, 0.14], INDIGO = [0.2, 0.28, 0.56], GREEN = [0.22, 0.42, 0.28], OCHRE = [0.78, 0.54, 0.22], PLUM = [0.44, 0.22, 0.42], SNOW = [0.82, 0.86, 0.94], TEAL = [0.2, 0.46, 0.5];

export const HOMES = {
  estate: [[4, -13, 6.4, 5, { side: 's', skin: 'hut', set: 'hermit', cloth: OCHRE, marks: [['genBed', -0.85, -0.6]] }]],
  village: [
    [-12, -10, 8, 6, { side: 's', set: 'weaver', cloth: INDIGO, folk: [['kimi', 0.1, -0.35, 0.9]] }],
    [-19, 17, 8, 6, { side: 's', set: 'family', cloth: OCHRE, folk: [['kihei', 0.55, 0.15, -0.9, 'sit']], marks: [['kiheiCat', -0.55, -1.03, 'catnap']] }],
    [14, -13, 8, 6, { side: 's', set: 'kite', cloth: RED, marks: [['bowls', 0.45, -0.1]] }],
    [-20, -3.6, 7, 5.4, { side: 's', set: 'cradle', cloth: GREEN, folk: [['ume', 0.1, -0.35, 0.4]] }],
    [4, 14.6, 8, 5.6, { side: 'n', set: 'shop', cloth: RED, folk: [['osugi', 0.35, -0.5, -0.3]] }],
    [-13, -21.4, 7, 5.8, { side: 's', set: 'school', cloth: INDIGO, folk: [['nobu', 0.4, -0.55, -0.2], ['pupilA', -0.2, 0.62, Math.PI, 'sit'], ['pupilB', 0.4, 0.66, Math.PI, 'sit'], ['pupilC', 0.95, 0.66, Math.PI, 'sit']] }],
    [-27, 23.2, 6.6, 5.4, { side: 'n', skin: 'hut', set: 'hermit', cloth: PLUM, folk: [['gohei', 0.55, 0.05, -1, 'sit']] }],
    [-26, 8.8, 7, 5.4, { side: 'n', set: 'family', cloth: TEAL, folk: [['saku', 0.55, 0.1, -0.8], ['sakuHome', 0.02, -0.72, -1.4, 'sit'], ['miyuHome', -0.55, -0.7, 0, 'sleep']] }],
  ],
  plain: [
    [-27, -15, 8, 6, { side: 's', set: 'family', cloth: OCHRE, folk: [['kumi', 0.5, 0.05, -0.8]], marks: [['kumiStraw', -0.55, -0.7, 'strawlie'], ['kumiHat', -0.45, 0.2, 'strawsit']] }],
    [24.4, 9.4, 8.4, 6.4, { side: 'w', set: 'tavern', cloth: RED, folk: [['oren', 0.5, -0.62, -0.5], ['hanji', -0.62, -0.5, 0.7, 'sit'], ['patronA', -0.35, 0.25, 1.9, 'sit'], ['patronB', 0.95, 0.5, -1.4, 'sit']] }],
    [-31, 20, 6.6, 5.6, { side: 'e', skin: 'hut', set: 'fisher', cloth: GREEN, folk: [['benkei', 0.45, -0.1, -0.5]] }],
  ],
  swamp: [[-28, 26.6, 7, 5.4, { side: 'e', skin: 'hut', set: 'ferry', cloth: TEAL, marks: [['rokuList', 0.4, -0.6]] }]],
  garden: [
    [-27, -13.6, 6.6, 5.6, { side: 'e', set: 'scribe', cloth: PLUM, folk: [['ranset', 0.35, -0.35, -0.5, 'sit']] }],
    [-19, 24.2, 7.4, 5.4, { side: 'n', set: 'dyer', cloth: PLUM, folk: [['fuji', 0.45, -0.2, -0.6]] }],
  ],
  hollow: [[-20, 31.4, 6.4, 5.4, { side: 'e', skin: 'hut', set: 'hermit', cloth: SNOW, folk: [['kuma', 0.5, 0.05, -0.8, 'sit']] }]],
  harbor: [
    [-14, -3.4, 7.4, 6, { side: 's', set: 'fisher', cloth: TEAL, folk: [['nami', 0.55, 0, -0.8], ['tatsuo', -0.22, 0.52, Math.PI], ['tatsuoBed', -0.9, -0.55, 0, 'sleep']] }],
    [1.6, -15, 8, 6, { side: 's', set: 'sailors', cloth: INDIGO, folk: [['umizo', 0.15, 0, -0.6, 'sit']] }],
    [-21, -19, 8, 6, { side: 's', set: 'dice', cloth: RED, folk: [['gin', 0.1, -0.7, 0]] }],
    [-35.4, 9, 6.6, 5.4, { side: 'e', set: 'letters', cloth: SNOW, folk: [['chiyo', 0.35, -0.3, -0.5, 'sit']] }],
    [12.6, -4, 9, 7, { side: 's', skin: 'store', set: 'shop', cloth: OCHRE, folk: [['zenbei', 0.35, -0.5, -0.3]] }],
  ],
  pass: [[21, 25.4, 6.4, 5.2, { side: 's', skin: 'lodge', set: 'goat', cloth: SNOW, marks: [['goatBed', 0.6, -0.35]] }]],
  snow: [
    [-14, -4.6, 7.4, 6, { side: 's', skin: 'lodge', set: 'northWeaver', cloth: RED, folk: [['ingrid', 0.05, -0.25, 0.8]] }],
    [14.6, -5, 7.4, 6, { side: 's', skin: 'lodge', set: 'hunter', cloth: GREEN, folk: [['bjorn', 0.5, 0, -0.8, 'sit']] }],
    [-8, 16, 7.4, 6, { side: 's', skin: 'lodge', set: 'shop', cloth: SNOW, folk: [['hanna', 0.35, -0.5, -0.3]] }],
    [10.6, 8.4, 7.4, 5.4, { side: 's', skin: 'lodge', set: 'north', cloth: INDIGO, folk: [['sigrid', 0.5, -0.3, -0.7]] }],
  ],
  theatre: [
    [12, 18.4, 8, 5.4, { side: 's', set: 'robes', cloth: PLUM, folk: [['omaki', 0.4, -0.3, -0.4]] }],
    [-13, 17.6, 8, 6, { side: 's', set: 'actor', cloth: RED, folk: [['danno', 0.1, -0.4, 0.2]] }],
    [-10, 32.4, 8, 5.4, { side: 'n', set: 'scribe', cloth: OCHRE, folk: [['mosuke', 0.35, -0.3, -0.5, 'sit']] }],
  ],
  town: [
    [-14, 1.6, 8, 6, { side: 's', set: 'family', cloth: GREEN, folk: [['harue', 0.5, 0.1, -0.8], ['seji', -0.4, 0.05, 1.5, 'sit']] }],
    [-30, -3, 7.4, 6, { side: 's', set: 'go', cloth: PLUM, folk: [['honjo', 0.2, -0.65, 0, 'sit'], ['pupilGo', 0.2, 0.32, Math.PI, 'sit']] }],
    [13, 1.4, 8, 6, { side: 's', set: 'scribe', cloth: INDIGO, folk: [['shoan', 0.35, -0.35, -0.5, 'sit']] }],
    [24, 5.6, 8, 6, { side: 's', set: 'shop', cloth: RED, folk: [['matabei', 0.35, -0.4, -0.3]] }],
    [-8, 17.6, 8, 6, { side: 's', set: 'child', cloth: OCHRE, folk: [['otoki', 0.85, -0.3, -0.8], ['taro', -0.34, -0.42, 0], ['ken', 0.42, 0.5, 0]] }],
    [-18, -9, 7.4, 5.4, { side: 's', set: 'guard', cloth: TEAL, folk: [['jinbei', 0.5, 0, -0.8, 'sit']], marks: [['hearthCats', 0, 0, 'catring']] }],
  ],
  inn: [
    [-20, 17.4, 8, 6, { side: 's', set: 'guest', cloth: INDIGO, folk: [['sakichi', 0.45, -0.1, -0.6, 'sit']] }],
    [21, 17.4, 8, 6, { side: 's', set: 'kitchen', cloth: OCHRE, folk: [['omine', 0.35, -0.3, -0.3]] }],
  ],
  mill: [[20.6, 15, 8, 6, { side: 'w', set: 'mill', cloth: SNOW, marks: [['millTable', 0.1, -0.1]] }]],
  quay: [
    [-15, -10, 8, 6, { side: 's', skin: 'villa', set: 'dark', cloth: INDIGO, folk: [['hisa', 0.4, -0.2, -0.5]] }],
    [-27, -7, 8, 6, { side: 's', skin: 'villa', set: 'guard', cloth: RED, folk: [['genba', 0.45, -0.2, -0.5], ['genbaBed', -0.92, -0.6, 0, 'sleep']] }],
    [15, -11, 8, 6, { side: 's', skin: 'villa', set: 'shop', cloth: OCHRE, folk: [['kaito', 0.35, -0.5, -0.3]] }],
    [28, -8, 8, 6, { side: 's', skin: 'villa', set: 'go', cloth: TEAL, folk: [['shima', 0.2, -0.65, 0, 'sit']] }],
  ],
  tea: [
    [-10.6, -14, 8, 6, { side: 's', skin: 'villa', set: 'tea', cloth: GREEN, marks: [['sekiShelf', 0.4, -0.6]] }],
    [11, -14.4, 8, 6, { side: 's', skin: 'villa', set: 'tea', cloth: RED, marks: [['tomeShelf', 0.4, -0.6]] }],
  ],
  springs: [[-5, 15.6, 8, 6, { side: 's', set: 'guest', cloth: TEAL, folk: [['kyoko', 0.45, -0.1, -0.6, 'sit']] }]],
  misoka: [
    [-14, -16, 9, 7, { side: 's', set: 'elder', cloth: INDIGO, folk: [['densi', 0.5, -0.35, -0.6, 'sit'], ['shino', -0.35, -0.5, 0.5, 'sit']] }],
    [14, -15, 8, 6, { side: 's', set: 'bakery', cloth: RED, folk: [['kima', -0.1, -0.3, 0.6], ['kyubei', 0.95, -0.1, -0.9]] }],
    [-27, -8, 8, 6, { side: 'e', set: 'joiner', cloth: OCHRE, folk: [['tokuzo', 0.2, -0.55, 0], ['shinta', -0.6, 0.3, 0.8]], marks: [['notches', 0.9, 0.62]] }],
    [27, -5, 7, 6, { side: 'w', set: 'widow', cloth: PLUM, folk: [['tise', 0.45, -0.3, -0.5, 'sit']], marks: [['ryuCat', -0.45, 0.02]] }],
    [-24, 16, 8, 6, { side: 'n', set: 'brothers', cloth: GREEN, folk: [['kama', -0.4, -0.2, 1.2, 'sit'], ['tomezo', 0.62, -0.2, -1.2, 'sit']] }],
    [24, 15, 8, 6, { side: 'n', set: 'seamstress', cloth: TEAL, folk: [['sawa', 0.3, -0.45, -0.2, 'sit'], ['momo', 0.9, 0.3, -1], ['yohei', -0.5, -0.1, 0.7]] }],
    [11, 20, 7, 5.6, { side: 'n', set: 'orphans', cloth: RED, folk: [['toku', 0.5, -0.4, -0.5]], marks: [['tosiCup', 0, 0.05]] }],
  ],
  rooms: [[0, -6, 15, 11, { side: 's', skin: 'manor', set: 'chamber', cloth: INDIGO, door: 0, wide: true }]],   // дом Сидзуку: сени, а за створками её комната; кто в нём — places3.js
  swords: [[9, -13.4, 6.8, 5.4, { side: 's', skin: 'hut', set: 'scribe', cloth: SNOW, marks: [['swordBook', 0.35, -0.4]] }]],
};

/** Точка внутри дома: u и v от −1 до 1, запас — до стен. */
export const within = ([, x, z, , , H], u, v) => { const [dx, dz] = [u * (H.W / 2 - 0.8), v * (H.D / 2 - 0.8)], c = Math.cos(H.rot), s = Math.sin(H.rot); return [x + dx * c + dz * s, z - dx * s + dz * c]; };
const local = (x, z, H, dx, dz) => { const c = Math.cos(H.rot), s = Math.sin(H.rot); return [x + dx * c + dz * s, z - dx * s + dz * c]; };

/** Слова жителя дома: пока темно — A, потом B; при свете — C, потом D. Чего нет, то пропускаем. */
export const chat = (id, place) => (S) => { const L = S.lit(place) ? ['C', 'D'] : ['A', 'B'], all = L.map((k) => id + k).filter((k) => TEXT.talks[k]); return all.find((k) => !S.heard(k)) || all.at(-1) || id + 'A'; };

/** Ставит дома места: заменяет прежние глухие постройки на том же месте и селит жителей. asks — у кого разговор не по порядку (road.js). */
export function settleHomes(place, P, asks = {}) {
  (HOMES[place] || []).forEach(([x, z, w, d, def], i) => {
    const rot = TURN[def.side], across = def.side === 's' || def.side === 'n', H = { skin: 'house', ...def, i: i + 1, rot, W: across ? w : d, D: across ? d : w }; H.door = def.door ?? (H.skin === 'store' ? 0 : -0.15 * H.W);
    const prop = ['home', x, z, w, d, H], at = P.props.findIndex(([k, a, b]) => ['house', 'lodge', 'villa', 'hut', 'shed', 'store'].includes(k) && Math.hypot(a - x, b - z) < 1.6); if (at < 0) P.props.push(prop); else P.props[at] = prop;
    for (const [id, u, v, f, job] of def.folk || []) { const [a, b] = within(prop, u, v), A = asks[id] || {}; P.folk.push({ id: A.id || id, nick: A.nick, look: A.look || id, x: a, z: b, f: f + rot, job: A.job || job, talk: A.talk || chat(id, place), when: A.when, ...(A.walk ? { walk: A.walk.map(([p, q]) => within(prop, p, q)), fast: true } : {}) }); }
    for (const [id, u, v, look = ''] of def.marks || []) { const [a, b] = within(prop, u, v), A = asks[id] || {}; P.marks.push({ id, x: a, z: b, look, rot, talk: A.talk || id, r: 2.4, when: A.when, ...(A.solid ? { solid: A.solid, turn4: rot } : {}) }); }
  });
}

/** Где дом непроходим: стены с просветом двери и тяжёлые вещи внутри. things — [u, v, радиус или размер] из thingsOf; размер — половины ширины и глубины и сдвиг середины. inner — вещь внутри дома: на карте её не рисуем. */
export function wallsOf(x, z, H, things) {
  const { W, D, door } = H, out = [], half = GAP / 2, wall = (dx, dz, len, along) => { const [a, b] = local(x, z, H, dx, dz), q = along === (Math.abs(Math.sin(H.rot)) < 0.5); out.push({ x: a, z: b, hx: (q ? len : WALL) / 2, hz: (q ? WALL : len) / 2 }); };
  wall(0, -D / 2 + WALL / 2, W, true); for (const s of [-1, 1]) wall(s * (W - WALL) / 2, 0, D, false);
  const l = door - half + W / 2, r = W / 2 - door - half; wall(-W / 2 + l / 2, D / 2 - WALL / 2, l, true); wall(W / 2 - r / 2, D / 2 - WALL / 2, r, true);
  const q = Math.abs(Math.sin(H.rot)) < 0.5;
  for (const [u, v, k] of things) { const [hx, hz, dx = 0, dz = 0] = Array.isArray(k) ? k : [], [a, b] = local(x, z, H, u * (W / 2 - 0.8) + dx, v * (D / 2 - 0.8) + dz); out.push({ x: a, z: b, low: true, inner: true, ...(hx ? { hx: q ? hx : hz, hz: q ? hz : hx } : { r: k }) }); }
  return out;
}

/** Дома комнаты-места: границы, порог снаружи и внутри, очаг. */
export const homesOf = (props) => props.filter(([k]) => k === 'home').map(([, x, z, w, d, H]) => ({ i: H.i, x, z, hx: w / 2, hz: d / 2, H, out: local(x, z, H, H.door, H.D / 2 + 0.9), in: local(x, z, H, H.door, H.D / 2 - 1.1), gate: local(x, z, H, H.door, H.D / 2), fire: within([0, x, z, 0, 0, H], ...fireOf(H.set)), lamps: H.wide ? lampsOf(H.set).map((q) => within([0, x, z, 0, 0, H], ...q)) : [] }));
/** Дом, внутри которого точка (x, z); null — под открытым небом. */
export const homeAt = (R, x, z) => (R.homes && R.homes.find((h) => Math.abs(x - h.x) < h.hx - 0.1 && Math.abs(z - h.z) < h.hz - 0.1)) || null;
/** Между теми, кто под крышей, и теми, кто снаружи, стены: идти надо через дверь. Возвращает, куда сейчас шагать, или null, если путь прямой. */
export function through(R, a, b) {
  if (!R.homes) return null; const A = homeAt(R, a.x, a.z), B = homeAt(R, b.x, b.z); if (A === B) return null;
  const h = A || B, q = A ? h.out : h.in, first = A ? h.in : h.out, near = Math.hypot(a.x - h.gate[0], a.z - h.gate[1]) < 1.7; return near ? q : first;
}
