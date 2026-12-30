// Что можно делать в каждом месте. spots — предметы: at — где подпись, near — где встать, r — насколько близко, act — что будет.
// voices — голоса, их слышно только в наушниках: сами звучат один раз, когда Юна рядом; again — что останется слушать потом;
// pop — точка, из которой после голоса что-то появляется.
// g — игра: g.say, g.change, g.play, g.tune, g.dial, g.roll, g.ask, g.lead, g.go и другое (main.js). Слова — в texts.js.
import * as room from './places/room.js';
import * as stairs from './places/stairs.js';
import * as cafe from './places/cafe.js';
import * as metro from './places/metro.js';
import * as park from './places/park.js';
import * as forest from './places/forest.js';
import * as home from './places/home.js';
import { TRACKS } from './sound.js';
import { TEXT } from '../texts.js';

const { MID, TOP } = stairs, T = TEXT.room, P = TEXT.stairs, C = TEXT.cafe, U = TEXT.metro, K = TEXT.park, N = TEXT.forest, H = TEXT.home;
export const CODE = '528';
const done = (st) => !!(st.blinds && st.watered && st.key);

const ROOM = {
  id: 'room', ...room, pal: ['#3b3a4a', '#ddd2be'], start: [98, 63, 0], music: 'room',
  steam: (st) => [[51, 64, 21]],
  /** Сколько дел сделано: столько голосов добавляется в музыке. */
  alive: (st) => ['blinds', 'watered', 'key'].filter((k) => st[k]).length,
  spots(st, g) {
    const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) });
    if (!st.awake) return [{ id: 'up', at: [110, 47, 22], near: [98, 63, 0], r: 99, act: () => g.change((s) => { s.awake = 1; }, [98, 45, 4], () => g.hint('walk')) }];
    return [
      st.blinds ? look('window', [0, 42, 46], [10, 42, 0], 17, T.look.window) : { id: 'blinds', at: [0, 42, 46], near: [10, 42, 0], r: 17, act: () => { g.play('blinds'); g.change((s) => { s.blinds = 1; }, [0, 42, 34]); } },
      st.watered ? look('ficus', [8, 71, 38], [20, 66, 0], 13, T.look.ficusDone) : st.can ? { id: 'water', at: [8, 71, 36], near: [20, 68, 0], r: 15, act: () => { g.play('water'); g.change((s) => { s.watered = 1; }, [8, 71, 24]); } } : look('ficus', [8, 71, 36], [20, 62, 0], 11, T.look.ficus),
      !st.can && { id: 'can', at: [22, 72, 9], near: [22, 74, 0], r: 13, act: () => { g.play('take'); g.change((s) => { s.can = 1; }, [22, 72, 4], () => g.say(T.got.can)); } },
      !st.phones && { id: 'phones', at: [54, 11, 30], near: [55, 23, 0], r: 13, act: () => { g.play('take'); g.change((s) => { s.phones = 1; }, [54, 11, 22], () => g.say(T.got.phones, () => g.hint('phones'))); } },
      look('clock', [41, 8, 30], [50, 23, 0], 10, T.look.clock), look('pc', [28, 8, 38], [22, 23, 0], 12, T.look.pc),
      st.heard && !st.key ? { id: 'key', at: [55, 4, 56], near: [67, 22, 0], r: 12, act: () => { g.play('key'); g.change((s) => { s.key = 1; }, [55, 4, 50], () => g.say(T.got.key)); } } : look('cat', [55, 4, 56], [68, 22, 0], 11, T.look.cat),
      look('wardrobe', [107, 19, 34], [107, 26, 0], 13, T.look.wardrobe), look('bed', [98, 45, 10], [98, 47, 4], 13, T.look.bed), look('kettle', [51, 64, 22], [54, 66, 0], 21, T.look.kettle), look('tv', [95, 92, 26], [95, 107, 0], 15, T.look.tv),
      g.phones && st.heard && !done(st) ? { id: 'listen', at: [0, 93, 30], near: [8, 93, 0], r: 15, act: () => g.listen('again') } : {
        id: done(st) ? 'leave' : 'door', at: [0, 93, 30], near: [8, 93, 0], r: 15,
        act: () => (!st.phones ? g.say(T.look.doorNoPhones) : !st.key ? g.say(T.look.door) : !st.blinds ? g.say(T.look.doorBlinds) : !st.watered ? g.say(T.look.doorFicus) : (g.play('door'), g.go('stairs'))),
      },
    ].filter(Boolean);
  },
  voices: (st) => [
    { id: 'first', at: [-8, 93, 20], when: !st.heard, lines: T.first, after: (s) => { s.heard = 1; } },
    { id: 'again', at: [-8, 93, 20], when: false, lines: T.again },
    { id: 'after', at: [6, 93, 0], path: [[6, 93, 0], [30, 92, 0], [70, 72, 0], [70, 72, 0]], when: done(st) && !st.heard2, lines: T.after, after: (s) => { s.heard2 = 1; } },
  ],
};

const STAIRS = {
  id: 'stairs', ...stairs, pal: ['#4a2a2e', '#ecdcce'], start: [21, 16, TOP], music: 'stairs',
  alive: (st) => [st.lamp, st.umbrella === 'hung', st.open].filter(Boolean).length,
  enter: (st, g) => { if (!st.seen) g.say(P.enter, () => { st.seen = 1; }); },
  /** В темноту Юна не пойдёт: сначала лампочка. */
  gate: (st, g) => (st.lamp ? null : (x, y, z) => { if (z < MID + 6 && y >= 48 && x > 128) { g.once('dark', P.look.dark); return true; } return false; }),
  spots(st, g) {
    const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) }), carry = st.umbrella === 'hand';
    const listen = (id, voice, at, near, r) => ({ id, at, near, r, act: () => g.listen(voice) });
    return [
      !st.umbrella && { id: 'umbrella', at: [20, 34, TOP + 14], near: [20, 36, TOP], r: 13, act: () => { g.play('rustle'); g.change((s) => { s.umbrella = 'hand'; }, [20, 34, TOP + 4], () => g.say(P.look.umbrella)); } },
      look('home', [21, 3, TOP + 34], [21, 10, TOP], 14, carry ? P.look.homehang : P.look.home), look('fern', [47, 7, TOP + 20], [46, 18, TOP], 11, P.look.fern),
      st.lamp ? look('knock', [169, 8, MID + 48], [160, 22, MID], 12, P.look.lampDone) : st.heardLamp ? { id: 'hit', at: [169, 8, MID + 48], near: [160, 22, MID], r: 16, act: () => { g.play('lamp'); g.change((s) => { s.lamp = 1; }, [169, 8, MID + 42]); } } : look('knock', [169, 8, MID + 48], [160, 22, MID], 14, P.look.lamp),
      carry ? { id: 'hang', at: [147, 2, MID + 34], near: [147, 9, MID], r: 14, act: () => { g.play('rustle'); g.change((s) => { s.umbrella = 'hung'; }, [156, 3, MID + 12]); } } : g.phones && st.heardTim && st.umbrella !== 'hung' ? listen('listen', 'tim', [147, 2, MID + 34], [147, 9, MID], 13) : look('door8', [147, 2, MID + 34], [147, 9, MID], 13, P.look.door8),
      g.phones && st.heardOld && !st.open ? listen('listen', 'old', [81, 123, 34], [81, 130, 0], 13) : look('door3', [81, 123, 34], [81, 130, 0], 13, carry ? P.look.door3hang : P.look.door3),
      st.open ? { id: 'leave', at: [120, 123, 36], near: [120, 130, 0], r: 16, act: () => (st.umbrella === 'hung' ? (g.play('door'), g.go('cafe')) : g.say(P.look.streetUmbrella)) } : look('street', [120, 123, 36], [116, 130, 0], 13, P.look.street),
      !st.open && { id: 'code', at: [142, 125, 30], near: [142, 133, 0], r: 12, act: () => g.keypad(CODE, () => { g.play('lock'); g.change((s) => { s.open = 1; }, [120, 123, 10], () => g.say(P.open)); }, () => g.say(P.look.wrong)) },
      look('mail', [70, 157, 18], [80, 157, 0], 12, P.look.mail),
    ].filter(Boolean);
  },
  voices: (st) => [
    { id: 'lamp', at: [150, 40, MID], path: [[128, 30, MID], [148, 34, MID]], r: 46, when: !st.heardLamp && !st.lamp, lines: P.lamp, after: (s) => { s.heardLamp = 1; } },
    { id: 'lampAfter', at: [150, 34, MID], r: 60, when: st.lamp && st.heardLamp && !st.heardLamp2, lines: P.lampAfter, after: (s) => { s.heardLamp2 = 1; } },
    { id: 'tim', at: [147, -8, MID + 14], r: 30, when: !st.heardTim && st.umbrella !== 'hung' && (st.lamp || st.heardLamp), lines: P.tim, after: (s) => { s.heardTim = 1; } },
    { id: 'timAfter', at: [147, 6, MID], r: 60, when: st.umbrella === 'hung' && !st.heardTim2, lines: P.timAfter, after: (s) => { s.heardTim2 = 1; } },
    { id: 'old', at: [112, 134, 0], r: 60, when: !st.heardOld && !st.open, lines: P.old, after: (s) => { s.heardOld = 1; } },
  ],
};

const F = cafe.FLOOR, [AX, AY] = cafe.WINDOW, [BX, BY] = cafe.STREET, SEATS = { tea: { at: [AX, AY, F + 26], near: [AX + 14, AY + 12, F], who: 'old' }, coffee: { at: [BX, BY, 26], near: [BX - 17, BY + 6, 0], who: 'post' } };
const CAFE = {
  id: 'cafe', ...cafe, pal: ['#3a2416', '#f0c480'], start: [30, 110, 0], music: 'cafe',
  alive: (st) => [st.sign, st.chairA && st.chairB, st.tea && st.coffee].filter(Boolean).length,
  enter: (st, g) => { if (!st.seen) g.say(C.enter, () => { st.seen = 1; }); },
  /** Пар: кофемашина и всё горячее, что ещё не выпито. */
  steam: (st) => [[35, 18, F + 28], ...(st.order ? ['tea', 'coffee', ...(st.cocoa ? [] : ['cocoa'])] : []).filter((id) => st.cup !== id).map((id) => (st[id] ? id === 'tea' ? [AX, AY, F + 22] : [BX, BY, 26] : [...cafe.SHELF[id], F + 24]))],
  /** Что Юна несёт. */
  held: (st) => cafe.CUPS[st.cup] || null,
  spots(st, g) {
    const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) }), down = st.chairA && st.chairB, both = st.tea && st.coffee, cups = st.order ? ['tea', 'coffee', 'cocoa'] : [];
    const again = !st.sign ? st.heard && 'rita' : !down ? st.guests && 'guests' : !both && st.order && 'order';
    // столик: сначала спустить стул, потом принести чашку
    const table = (cup, chair, from) => {
      const S = SEATS[cup], z = S.near[2];
      if (!st[chair]) return st.guests ? { id: 'down', at: S.at, near: S.near, r: 16, act: () => { g.play('chair'); g.change((s) => { s[chair] = 1; }, from); } } : look('chairs', S.at, S.near, 14, C.look.chairs);
      if (st[cup]) return look('table', S.at, S.near, 13, C.look[cup]); if (!st.cup) return look('table', S.at, S.near, 13, C.look.table);
      return { id: 'put', at: S.at, near: S.near, r: 16, act: () => { if (st.cup !== cup) { g.play('nope'); g.say(!g.phones ? C.wrong : S.who === 'old' ? C.wrongOld : C.wrongPost); return; } g.play('cup'); g.change((s) => { s[cup] = 1; s.cup = ''; }, [S.at[0], S.at[1], z + 14]); } };
    };
    return [
      st.sign ? look('sign', [149, 19, 60], [138, 34, 0], 15, C.look.signDone) : st.heard ? { id: 'plug', at: [120, 13, 8], near: [122, 24, 0], r: 17, act: () => { g.play('plug'); g.change((s) => { s.sign = 1; }, [149, 19, 48]); } } : look('sign', [149, 19, 60], [138, 30, 0], 20, C.look.sign),
      table('tea', 'chairA', [AX, AY, F + 14]), table('coffee', 'chairB', [BX, BY, 14]),
      // чашки на стойке: взять можно любую, прежняя вернётся на место
      ...cups.filter((id) => !st[id] && st.cup !== id).map((id) => {
        const [x, y] = cafe.SHELF[id], at = [x, y, F + 30], near = [x, 30, F]; if (id === 'cocoa' && both) return st.whose ? { id: 'drink', at, near, r: 12, act: () => { g.play('drink'); g.change((s) => { s.cocoa = 1; s.cup = ''; }, [x, y, F + 18], () => g.say(C.drunk)); } } : look('wait', at, near, 9, C.look.wait);
        return { id, at, near, r: 9, act: () => { g.play('cup'); g.change((s) => { s.cup = id; }, [x, y, F + 18]); } };
      }),
      st.cocoa && look('mug', [66, 19, F + 26], [66, 30, F], 9, C.look.mug),
      g.phones && again ? { id: 'listen', at: [36, 16, F + 32], near: [36, 30, F], r: 13, act: () => g.listen(again) } : look('machine', [35, 18, F + 32], [36, 30, F], 9, C.look.machine),
      look('buns', [11, 14, F + 26], [13, 30, F], 11, C.look.buns), !st.order && look('menu', [68, 1, 42], [66, 30, F], 12, C.look.menu), look('window', [0, 47, 40], [9, 31, F], 9, C.look.window), look('bike', [80, 112, 24], [82, 104, 0], 14, C.look.bike),
      st.mom ? { id: 'leave', at: [190, 63, 12], near: [186, 63, -4], r: 22, act: () => { g.play('steps'); g.go('metro'); } } : look('metro', [176, 63, 14], [172, 63, 0], 16, C.look.metro),
    ].filter(Boolean);
  },
  voices(st) {
    const bar = [60, 8, F], door = [112, 41, 0], old = [AX + 14, AY, F], post = [BX + 16, BY, 0];
    return [
      { id: 'rita', at: bar, r: 62, when: !st.heard && !st.sign, lines: C.rita, after: (s) => { s.heard = 1; } },
      { id: 'guests', at: door, path: [door, [126, 60, 0], bar], r: 75, when: st.sign && !st.guests, lines: C.guests, after: (s) => { s.guests = 1; } },
      { id: 'order', at: [80, 55, F], path: [old, post, bar], r: 90, when: st.chairA && st.chairB && !st.order, lines: C.order, pop: [57, 19, F + 18], after: (s) => { s.order = 1; } },
      { id: 'whose', at: [80, 55, F], path: [old, bar, post, bar], r: 90, when: st.tea && st.coffee && !st.whose, lines: C.whose, after: (s) => { s.whose = 1; } },
      { id: 'mom', at: door, path: [bar, door, bar, [130, 50, 0], [150, 60, 0]], r: 90, when: st.cocoa && !st.mom, lines: C.mom, after: (s) => { s.mom = 1; } },
    ];
  },
};
/** Сколько на часах, минут от двенадцати: встали на 7:10, а сейчас без двадцати восемь. */
export const CLOCK = { from: 430, want: 460 };
const METRO = {
  id: 'metro', ...metro, pal: ['#17353a', '#d3e4d8'], start: [-26, 80, 16], music: 'metro',
  alive: (st) => [st.gate, st.pinned, st.clock].filter(Boolean).length,
  /** Часы в углу экрана стоят вместе со станционными. */
  time: (st) => (st.clock ? '' : U.stopped),
  enter(st, g) { if (st.clock && !st.train) this.come(g); else if (!st.seen) g.say(U.enter, () => { st.seen = 1; }); },
  /** Приезжает поезд: сначала едет, потом встаёт и открывает двери. */
  come: (g) => g.roll('in', () => { g.play('doors'); g.change((s) => { s.train = 1; }, [94, 38, 18]); }),
  held: (st) => (st.token && !st.gate ? metro.TOKEN : st.clip && !st.pinned ? metro.CLIP : null),
  spots(st, g) {
    const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) }), listen = (voice, at, near, r) => ({ id: 'listen', at, near, r, act: () => g.listen(voice) });
    const notes = [[137, 55, 26], [137, 64, 0], 12], clock = [[185, 84, 53], [180, 93, 0], 15], dish = [[50, 65, 22], [50, 73, 0], 11];
    return [
      look('up', [-28, 80, 34], [-27, 80, 16], 9, U.look.up), look('machine', [10, 50, 32], [10, 62, 0], 11, U.look.machine),
      g.phones && st.heard && !st.token ? listen('duty', [40, 52, 40], [32, 56, 0], 11) : look('booth', [40, 52, 40], [32, 56, 0], 11, U.look.booth),
      !st.token && (st.heard ? { id: 'token', at: dish[0], near: dish[1], r: 13, act: () => { g.play('take'); g.change((s) => { s.token = 1; }, [50, 65, 16], () => g.say(U.got.token)); } } : look('dish', ...dish, U.look.dish)),
      !st.gate && (st.token ? { id: 'pay', at: [74, 73, 16], near: [62, 73, 0], r: 13, act: () => { g.play('token'); g.change((s) => { s.gate = 1; }, [74, 73, 8]); } } : look('turn', [74, 73, 16], [63, 74, 0], 10, U.look.turn)),
      look('guitar', [113, 63, 20], [104, 68, 0], 11, U.look.guitar), look('paper', [115, 90, 12], [115, 80, 0], 10, U.look.paper),
      st.pinned ? look('notes', ...notes, U.look.notesDone) : st.clip ? { id: 'pin', at: notes[0], near: notes[1], r: 15, act: () => { g.play('clip'); g.change((s) => { s.pinned = 1; }, [137, 55, 20]); } } : g.phones && st.heardBusker ? listen('busker', ...notes) : look('notes', ...notes, U.look.notes),
      !st.clip && (st.heardBusker ? { id: 'clip', at: [160, 90, 10], near: [160, 82, 0], r: 13, act: () => { g.play('take'); g.change((s) => { s.clip = 1; }, [160, 90, 4], () => g.say(U.got.clip)); } } : look('peg', [160, 90, 10], [160, 82, 0], 11, U.look.peg)),
      st.clock ? look('clock', ...clock, U.look.clockDone) : st.heardClock ? { id: 'wind', at: clock[0], near: clock[1], r: 16, act: () => g.dial({ ...CLOCK, good: () => { g.play('wind'); g.change((s) => { s.clock = 1; }, [185, 86, 40], () => METRO.come(g)); }, bad: () => g.say(U.look.wrong) }) } : look('clock', ...clock, U.look.clock),
      g.phones && st.heardClock && !st.clock && listen('clock', [140, 90, 16], [138, 80, 0], 11),
      !st.train && look('map', [132, 0, 34], [122, 46, 0], 11, U.look.map), !st.train && !st.clock && look('track', [196, 38, 6], [188, 46, 0], 12, U.look.track),
      st.train && !g.phones && look('train', [94, 36, 30], [94, 44, 0], 10, U.look.train),
      st.train && (st.ride ? { id: 'leave', at: [126, 16, 22], near: [126, 24, 0], r: 17, act: () => { g.play('doors'); g.change((s) => { s.shut = 1; }, [94, 38, 18], () => g.roll('out', () => g.go('park'))); } } : look('seat', [126, 16, 20], [126, 24, 0], 14, U.look.seat)),
    ].filter(Boolean);
  },
  voices(st) {
    const duty = [50, 52, 12], mom = [50, 74, 0], play = [121, 56, 8], tim = [118, 86, 8], timmom = [134, 86, 8];
    return [
      { id: 'duty', at: [50, 70, 0], path: [mom, duty, mom, duty, mom], r: 46, when: !st.heard && !st.gate, lines: U.duty, after: (s) => { s.heard = 1; } },
      { id: 'passed', at: duty, r: 90, when: st.gate && !st.passed, lines: U.passed, after: (s) => { s.passed = 1; } },
      { id: 'busker', at: play, r: 44, when: st.passed && !st.heardBusker, lines: U.busker, after: (s) => { s.heardBusker = 1; } },
      { id: 'buskerAfter', at: play, r: 90, when: st.pinned && !st.busker2, lines: U.buskerAfter, after: (s, g) => { s.busker2 = 1; g.tune('peg'); } },
      { id: 'clock', at: [126, 88, 8], path: [tim, timmom, tim, timmom], r: 60, when: st.busker2 && !st.heardClock, lines: U.clock, after: (s) => { s.heardClock = 1; } },
      { id: 'arrived', at: [110, 60, 0], path: [tim, [118, 2, 54], [94, 44, 0]], r: 140, when: st.train && !st.mom, lines: U.arrived, after: (s) => { s.mom = 1; } },
      { id: 'ride', at: [126, 14, 8], path: [[96, 20, 8], [150, 20, 8], [160, 20, 8], [126, 14, 12]], r: 23, when: st.train && st.mom && !st.ride, lines: U.ride, after: (s) => { s.ride = 1; } },
    ];
  },
};
const [SX, SY] = park.STUCK, [NX, NY] = park.SHORES, [MX, MY] = park.BRIDGE;
const PARK = {
  id: 'park', ...park, pal: ['#2f2a55', '#f3b8a0'], start: [-26, 125, -16], music: 'park',
  alive: (st) => [st.calm, st.freed, st.ducks].filter(Boolean).length,
  enter: (st, g) => { if (!st.seen) g.say(K.enter, () => { st.seen = 1; }); },
  held: (st) => (st.net && !st.freed ? park.HAND : st.jar && !st.ducks ? park.JAR : null),
  spots(st, g) {
    const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) }), listen = (voice, at, near, r) => ({ id: 'listen', at, near, r, act: () => g.listen(voice) });
    const rod = [[36, 108, 18], [36, 119, 0], 12], net = [[42, 38, 16], [41, 47, 0], 12], jar = [[22, 34, 26], [22, 43, 3], 11], valve = [[174, 114, 18], [174, 121, 0], 14], lamp = [[SX, SY, 6], [SX + 11, SY, 0], 13], shore = [[NX + 32, NY + 10, -6], [NX, NY, 0], 13], over = [[MX, MY, 44], [MX + 8, MY, 12], 12];
    return [
      look('up', [-28, 125, 2], [-27, 125, -16], 9, K.look.up), look('bench', [168, 134, 12], [168, 145, 0], 12, K.look.bench),
      g.phones && st.heardOld && !st.calm ? listen('old', ...rod) : look('rod', ...rod, K.look.rod),
      st.calm ? look('valve', ...valve, K.look.valveDone) : st.heardOld ? { id: 'close', at: valve[0], near: valve[1], r: 16, act: () => { g.play('valve'); g.change((s) => { s.calm = 1; }, [...park.FOUNTAIN, 0]); } } : look('valve', ...valve, K.look.valve),
      look('water', ...over, !st.calm ? K.look.rough : st.saw ? K.look.wave : K.look.mirror),
      !st.net && (st.heardTim ? { id: 'net', at: net[0], near: net[1], r: 13, act: () => { g.play('take'); g.change((s) => { s.net = 1; }, [42, 38, 8], () => g.say(K.got.net)); } } : look('scoop', ...net, K.look.net)),
      !st.freed && (st.net ? { id: 'push', at: lamp[0], near: lamp[1], r: 15, act: () => { g.play('splash'); g.change((s) => { s.freed = 1; }, [SX, SY, 0]); } } : look('lantern', ...lamp, K.look.lantern)),
      !st.jar && (st.heardMom ? { id: 'jar', at: jar[0], near: jar[1], r: 13, act: () => { g.play('take'); g.change((s) => { s.jar = 1; }, [22, 34, 18], () => g.say(K.got.jar)); } } : look('oats', ...jar, K.look.jar)),
      st.jar && !st.ducks ? { id: 'feed', at: shore[0], near: shore[1], r: 15, act: () => { g.play('oats'); g.change((s) => { s.ducks = 1; }, [NX + 14, NY, 0], () => g.play('ducks')); } } : look('shore', ...shore, st.ducks ? K.look.shoreDone : K.look.shore),
      g.phones && st.heardTim && !st.freed && listen('tim', [58, 84, 20], [60, 76, 5], 11), g.phones && st.heardMom && !st.ducks && listen('mom', [72, 84, 24], [74, 76, 9], 11),
      st.mom ? { id: 'leave', at: [167, 8, 34], near: [167, 14, 0], r: 16, act: () => { g.play('steps'); g.go('forest'); } } : look('gate', [167, 8, 34], [167, 18, 0], 14, K.look.gate),
    ].filter(Boolean);
  },
  voices(st) {
    const old = [36, 108, 8], tim = [56, 84, 5], mom = [70, 84, 9], rita = [84, 84, 11];
    return [
      { id: 'old', at: old, r: 36, when: !st.heardOld && !st.calm, lines: K.old, after: (s) => { s.heardOld = 1; } },
      { id: 'quiet', at: old, r: 220, when: st.calm && !st.old2, lines: K.quiet, after: (s) => { s.old2 = 1; } },
      { id: 'mirror', at: [88, 84, 10], r: 22, when: st.old2 && !st.saw, lines: K.mirror, after: (s) => { s.saw = 1; } },
      { id: 'tim', at: tim, r: 60, when: st.saw && !st.heardTim, lines: K.tim, after: (s) => { s.heardTim = 1; } },
      { id: 'timAfter', at: tim, r: 220, when: st.freed && !st.tim2, lines: K.timAfter, after: (s) => { s.tim2 = 1; } },
      { id: 'mom', at: mom, path: [rita, mom, mom, mom, mom], r: 50, when: st.tim2 && !st.heardMom, lines: K.mom, after: (s) => { s.heardMom = 1; } },
      { id: 'all', at: mom, path: [tim, old, mom, rita, tim, mom], r: 220, when: st.ducks && !st.mom, lines: K.all, after: (s) => { s.mom = 1; } },
    ];
  },
};
/** Мама спрашивает, Юна отвечает стуком по котелку. Прервали на середине — вопросы начнутся сначала. */
const ANSWER = { id: 'fire', at: [150, 70, forest.CAMP + 8] };
function quiz(g, i = 0) {
  const all = Object.values(N.quiz), q = all[i], reply = (lines, n) => () => { g.play('knock', n); g.say(lines, () => (all[i + 1] ? quiz(g, i + 1) : g.change((s) => { s.answered = 1; }, [134, 78, forest.CAMP + 6])), ANSWER); };
  g.ask(q.ask[0], [{ text: N.answer.yes, act: reply(q.yes, 1) }, { text: N.answer.no, act: reply(q.no, 2) }], ANSWER);
}
/** Олень переходит туман, и там, где он наступал, становятся видны камни. */
const across = (g) => g.lead(forest.WALK, () => g.change((s) => { s.stones = 1; }, forest.WALK[2], () => g.say(N.stones)));
const FOREST = {
  id: 'forest', ...forest, pal: ['#14224a', '#b9d4f2'], start: [20, 160, 0], music: 'forest',
  alive: (st) => [st.turned, st.stones, st.answered].filter(Boolean).length,
  enter(st, g) { if (!st.seen) g.say(N.enter, () => { st.seen = 1; }); else if (st.met && !st.stones) across(g); },
  power: (st) => (st.home ? 0.7 : undefined),   // в конце в наушниках садится батарейка
  fire: () => [[forest.FIRE[0], forest.FIRE[1], forest.CAMP + 3]], steam: (st) => (st.answered && !st.drunk ? [[134, 78, forest.CAMP + 13]] : []),
  /** Олень приходит на поляну, когда указатель повёрнут. В наушниках к нему не подойти: он слышит музыку. */
  beast(st, me) { if (!st.turned) return null; const at = forest.DEER[st.home ? 'home' : st.stones ? 'camp' : 'glade'], near = Math.hypot(at[0] - me.x, at[1] - me.y) < 46, shy = me.on && !st.stones; return { at, pose: near && !shy ? 'look' : 'side', left: near ? (at[0] - at[1] > me.x - me.y) !== shy : !st.stones }; },
  gate(st) { const o = FOREST.beast(st, { x: 0, y: 0 }); return (x, y) => !!o && Math.hypot(x - o.at[0], y - o.at[1]) < (st.stones ? 10 : 14); },
  spots(st, g) {
    const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) }), B = forest.GLADE, Z = forest.CAMP, [dx, dy, dz] = forest.DEER[st.home ? 'home' : st.stones ? 'camp' : 'glade'];
    const sign = [[forest.SIGN[0], forest.SIGN[1], 36], [forest.SIGN[0] - 8, forest.SIGN[1] + 10, 0], 16], pot = [[forest.POT[0], forest.POT[1], Z + 22], [forest.POT[0] + 12, forest.POT[1], Z], 15], deer = [[dx, dy, dz + 40], [dx + (st.stones && !st.home ? 14 : -14), dy + 4, dz], 16], home = [[196, 74, Z + 18], [186, 80, Z], 14];
    return [
      look('back', [20, 170, 10], [20, 164, 0], 9, N.look.back), look('stump', [28, 134, 12], [30, 145, 0], 10, N.look.stump), look('shroom', [66, 154, 12], [60, 150, 0], 8, N.look.shroom),
      st.turned ? look('sign', ...sign, N.look.signDone) : st.heardParty ? { id: 'turn', at: sign[0], near: sign[1], r: sign[2], act: () => { g.play('creak'); const to = ((st.way || 0) + 1) % 4; g.change((s) => { s.way = to; if (to === 3) s.turned = 1; }, [...forest.SIGN, 24]); } } : look('sign', ...sign, N.look.sign),
      st.turned && (st.stones ? look('deer', ...deer, N.look.deer) : g.phones ? look('deer', ...deer, N.look.shy) : { id: 'meet', at: deer[0], near: deer[1], r: deer[2], act: () => g.say(N.meet, () => { st.met = 1; across(g); }) }),
      !st.stones && look('gap', [120, 122, B + 14], [120, 134, B], 9, N.look.gap),
      ...(!st.stones ? [] : [look('tent', [172, 40, Z + 30], [172, 50, Z], 10, N.look.tent), look('pack', [184, 53, Z + 16], [180, 62, Z], 9, N.look.pack), look('fire', [forest.FIRE[0], forest.FIRE[1], Z + 30], [146, 67, Z], 9, N.look.fire),
      st.answered ? { id: 'pot', at: pot[0], near: pot[1], r: pot[2], act: () => { g.play('knock', 1); g.say(N.look.potDone); } } : st.heardFire ? { id: 'knock', at: pot[0], near: pot[1], r: pot[2], act: () => { g.play('knock', 1); if (g.phones) g.say(N.knocked, () => quiz(g), ANSWER); else g.say(N.look.deaf); } } : look('pot', ...pot, N.look.pot),
      st.answered && (st.drunk ? look('mug', [134, 78, Z + 14], [134, 87, Z], 11, N.look.mug) : { id: 'cocoa', at: [134, 78, Z + 16], near: [134, 87, Z], r: 12, act: () => { g.play('drink'); g.change((s) => { s.drunk = 1; }, [134, 78, Z + 8], () => g.say(N.look.cocoa)); } }),
      st.home ? { id: 'leave', at: home[0], near: home[1], r: home[2], act: () => { g.play('steps'); g.go('home'); } } : look('path', ...home, N.look.path)]),
    ].filter(Boolean);
  },
  voices(st) {
    const Z = forest.CAMP, rita = [44, 144, 10], post = [62, 138, 10], mom = [150, 70, Z + 8], old = [166, 60, Z + 8], r2 = [128, 78, Z + 8], p2 = [142, 80, Z + 8];
    return [
      { id: 'party', at: rita, path: [rita, post, rita, post], r: 42, when: !st.heardParty, lines: N.party, after: (s) => { s.heardParty = 1; } },
      { id: 'partyAfter', at: post, path: [post, rita, post, [96, 144, 10]], r: 220, when: st.turned && !st.party2 && !st.stones, lines: N.partyAfter, after: (s) => { s.party2 = 1; } },
      { id: 'fire', at: mom, path: [old, mom, r2, old, mom], r: 62, when: st.stones && !st.heardFire, lines: N.fire, after: (s) => { s.heardFire = 1; } },
      { id: 'all', at: mom, path: [r2, p2, old, mom], r: 220, when: st.answered && !st.home, lines: N.all, after: (s, g) => { g.lead(forest.WAIT); g.change((o) => { o.home = 1; }, forest.DEER.home, () => { g.play('low'); g.say(N.low); }); } },
    ];
  },
};
const DEEDS = (st) => [st.lamp, st.kettle, st.record].filter(Boolean).length, RECORDS = Object.keys(home.RACK), [LX, LY] = home.LAMP, [KX, KY] = home.KETTLE, [PX, PY] = home.PLAYER, [QX, QY] = home.TABLE, [HX, HY] = home.SOFA;
/** Гостиная. Дела идут по порядку, а в конце наушники садятся (dead), и Юна снимает их сама (off): после этого голоса слышно и так. */
const HOME = {
  id: 'home', ...home, pal: ['#5e2238', '#ffedc4'], start: [12, 88, 0], music: 'home',
  alive: DEEDS, time: (st) => H.times[st.off ? 4 : DEEDS(st)],
  /** Сколько осталось в батарейке: 1 — полная, 0 — села; не задано — её не видно. */
  power: (st) => (st.off ? undefined : st.dead ? 0 : [0.65, 0.5, 0.32, 0.15][DEEDS(st)]),
  /** Пластинка играет на всю комнату, и её слышно без наушников; без наушников слышно и всех, кто здесь. */
  sound: (st) => ({ loud: !!st.record, clear: !!st.off }), tracks: (st) => (st.record ? ['us'] : ['homeward', 'cups']), notes: (st) => (st.record ? [[PX, PY, 20]] : []),
  /** Весть о новой песне подождёт, пока Юна с мамой не поговорят. */
  hush: (st) => !!st.record && !st.all, flat: H.look.flat,
  enter(st, g) { if (!st.seen) g.say(H.enter, () => { st.seen = 1; }); else if (st.sat) HOME.finish(g); else if (st.dead && !st.off) g.hint('off'); },
  finish: (g) => g.say(H.end, () => g.go('end'), { at: [HX - 6, HY, 20] }),
  held: (st) => (st.rec && !st.record ? home.COVER[st.rec] : null), steam: (st) => [st.kettle && [KX, KY, 30], st.cups && [43, 41, 17], st.cups && [57, 41, 17]].filter(Boolean),
  spots(st, g) {
    if (st.sat || (st.dead && !st.bell)) return []; const look = (id, at, near, r, lines) => ({ id, at, near, r, act: () => g.say(lines) }), low = () => g.play('low'), lamp = [[LX, LY, 48], [LX, LY + 13, 0], 13], boil = [[KX, KY, 34], [KX - 14, KY, 0], 14], player = [[PX, PY, 26], [PX, PY + 15, 0], 12], table = [[QX, QY, 18], [QX + 22, QY + 2, 0], 10];
    const take = (id) => ({ id, at: [home.RACK[id] + 4, 8, 26], near: [home.RACK[id] + 4, 22, 0], r: 9, act: () => { g.play('take'); g.change((s) => { s.rec = id; }, [home.RACK[id] + 4, 8, 18], () => g.say(H.got[id])); } });
    const put = () => {
      if (st.rec === 'ship') { g.play('needle'); g.change((s) => { s.rec = ''; s.record = 1; }, [PX, PY, 20], low); return; }
      const { rec } = st; g.play('scratch', rec === 'cat' ? 0 : 1); g.change((s) => { s.rec = ''; }, [home.RACK[rec] + 4, 8, 18], () => g.say(!g.phones ? H.wrong : rec === 'cat' ? H.wrongCat : H.wrongSun));
    };
    const talk = (id, [x, y], dx, dy) => ({ id, at: [x, y, 28], near: [x + dx, y + dy, 0], r: 11, act: () => g.say(H.talk[id], null, { at: [x, y, 8] }) }), C = home.CROWD;
    return [
      st.bell && !st.all ? { id: 'open', at: [0, 89, 40], near: [8, 89, 0], r: 16, act: () => { g.play('door'); g.change((s) => { s.all = 1; }, [0, 89, 20]); } } : look('door', [0, 89, 40], [8, 89, 0], 12, st.all ? H.look.doorDone : H.look.door),
      st.lamp ? look('torch', ...lamp, H.look.torch) : { id: 'lamp', at: lamp[0], near: lamp[1], r: 15, act: () => { g.play('switch'); g.change((s) => { s.lamp = 1; }, [LX, LY, 40], low); } },
      look('window', [0, 39, 50], [9, 40, 0], 12, st.off ? H.look.windowDone : H.look.window), look('coat', [2, 70, 40], [11, 70, 0], 9, H.look.coat), look('stool', [17, 52, 12], [19, 65, 0], 8, H.look.stool), look('photo', [48, 0, 45], [50, 27, 0], 9, st.off ? H.look.photoDone : H.look.photo),
      !st.gift && (g.phones && st.heardShip && !st.record ? { id: 'listen', at: table[0], near: table[1], r: table[2], act: () => g.listen('ship') } : g.phones && st.heardLight && !st.kettle ? { id: 'listen', at: table[0], near: table[1], r: table[2], act: () => g.listen('light') } : look('table', ...table, st.cups ? H.look.cups : H.look.table)),
      st.rec && !st.record ? { id: 'put', at: player[0], near: player[1], r: 14, act: put } : look('player', ...player, st.record ? H.look.playing : H.look.player),
      ...(st.heardShip && !st.record ? RECORDS.filter((id) => id !== st.rec).map(take) : [look('records', [home.RACK.cat + 4, 8, 26], [home.RACK.cat + 4, 22, 0], 12, H.look.records)]),
      look('fridge', [149, 15, 46], [146, 24, 0], 8, H.look.fridge), look('bread', [145, 66, 26], [KX - 14, 67, 0], 9, H.look.bread),
      st.kettle ? look('kettle', ...boil, H.look.boiled) : st.heardLight ? { id: 'boil', at: boil[0], near: boil[1], r: 16, act: () => { g.play('boil'); g.change((s) => { s.kettle = 1; }, [KX, KY, 26], low); } } : look('kettle', ...boil, H.look.kettle),
      st.gift ? { id: 'sit', at: [HX + 11, HY, 22], near: [HX + 13, HY + 6, 0], r: 15, act: () => { g.play('rustle'); g.change((s) => { s.sat = 1; }, [HX + 10, HY, 10], () => HOME.finish(g)); } } : st.bell && talk('mom', [HX - 6, HY], 0, 6),
      ...(st.gift ? [talk('post', C.post, 0, 12), talk('timmom', C.timmom, 6, 10), talk('tim', C.tim, -4, 12), talk('old', C.old, -11, 4), talk('rita', C.rita, -8, 9)] : []),
    ].filter(Boolean);
  },
  voices(st) {
    const C = home.CROWD, up = ([x, y]) => [x, y, 8], sofa = [HX - 6, HY, 8], [rita, tim, old, post] = ['rita', 'tim', 'old', 'post'].map((id) => up(C[id])), r = 220;
    return [
      { id: 'dark', at: [18, 72, 0], path: [[14, 86, 0], [18, 60, 0], [24, 62, 0]], r, when: !st.heardDark && !st.lamp, lines: H.dark, after: (s) => { s.heardDark = 1; } },
      { id: 'light', at: [32, 27, 0], r, when: st.lamp && !st.heardLight && !st.kettle, lines: H.light, after: (s) => { s.heardLight = 1; } },
      { id: 'tea', at: [KX - 14, KY, 0], r, when: st.kettle && !st.cups, lines: H.tea, pop: [QX, QY, 14], after: (s) => { s.cups = 1; } },
      { id: 'ship', at: [72, 44, 0], r, when: st.cups && !st.heardShip && !st.record, lines: H.ship, after: (s) => { s.heardShip = 1; } },
      // последняя реплика обрывается на полуслове; если Юна послушалась и сняла наушники раньше, батарейку ждать не надо
      { id: 'last', at: [PX, PY + 17, 0], r, when: st.record && !st.dead, lines: H.last, obey: true, after: (s, g) => { g.play('dead'); g.change((o) => { o.dead = 1; }, [PX, PY + 17, 10], () => g.say(H.dead, () => g.hint('off'))); } },
      { id: 'morning', at: sofa, r, when: st.off && !st.bell, lines: H.morning, after: (s, g) => { s.bell = 1; g.play('bell'); g.say(H.bell, null, { at: sofa }); } },
      { id: 'guests', at: post, path: [rita, tim, tim, tim, old, post], r, when: st.all && !st.gift, lines: H.guests, pop: [53, 46, 16], after: (s) => { s.gift = 1; } },
      { id: 'gift', at: sofa, r, when: st.gift && !st.thanked, lines: H.gift, after: (s) => { s.thanked = 1; } },
    ];
  },
};
export const PLACES = { room: ROOM, stairs: STAIRS, cafe: CAFE, metro: METRO, park: PARK, forest: FOREST, home: HOME };
/** Порядок мест. */
export const ORDER = ['room', 'stairs', 'cafe', 'metro', 'park', 'forest', 'home'];
/** Песни, которые уже можно послушать в меню и скачать: каждое законченное дело открывает следующую песню этого места. Кто прошёл игру до конца, слушает все. */
export const opened = (save) => ORDER.flatMap((id) => (save.done ? TRACKS[id] : TRACKS[id].slice(0, PLACES[id].alive(save.st[id]))));
