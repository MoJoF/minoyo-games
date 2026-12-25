// Что можно делать в каждом месте. spots — предметы: at — где подпись, near — где встать, r — насколько близко, act — что будет.
// voices — голоса, их слышно только в наушниках: сами звучат один раз, когда Юна рядом; again — что останется слушать потом;
// pop — точка, из которой после голоса что-то появляется.
// g — игра: g.say, g.change, g.play, g.go и другое (main.js). Слова — в texts.js.
import * as room from './places/room.js';
import * as stairs from './places/stairs.js';
import * as cafe from './places/cafe.js';
import { TRACKS } from './sound.js';
import { TEXT } from '../texts.js';

const { MID, TOP } = stairs, T = TEXT.room, P = TEXT.stairs, C = TEXT.cafe;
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
      st.mom ? { id: 'leave', at: [190, 63, 12], near: [186, 63, -4], r: 22, act: () => { g.play('steps'); g.go('end'); } } : look('metro', [176, 63, 14], [172, 63, 0], 16, C.look.metro),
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
export const PLACES = { room: ROOM, stairs: STAIRS, cafe: CAFE };
/** Порядок мест. Кто дошёл до конца готовой части, продолжит со следующего, когда оно появится. */
export const ORDER = ['room', 'stairs', 'cafe'];
/** Песни, которые уже можно скачать: каждое законченное дело открывает следующую песню этого места. */
export const opened = (save) => ORDER.flatMap((id) => TRACKS[id].slice(0, PLACES[id].alive(save.st[id])));
