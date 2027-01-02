import { createRooms } from '../../../net/rooms.js';

// Протокол района. Сервер ограничивает частоту и длину кадра, браузер проверяет поля до передачи игре.
const buttons = ['attack', 'heavy', 'roll', 'guard', 'heal', 'use'];
const bool = x => typeof x === 'boolean';
const range = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
const counter = x => Number.isSafeInteger(x) && x >= 0;
const slot = x => counter(x) && x < 4;
const scene = id => counter(id) && id < 8;
const point = (p,room) => range(p?.x, 0, room===6?2172:room===7?941:1280)
  && range(p.y, 0, room===7?1672:724);
const seconds = x => range(x, 0, 10);
const word = x => typeof x === 'string' && /^[a-zA-Z]{1,20}$/.test(x);

/** Проверяет команду гостя. Отсутствующие кнопки считаются отпущенными.
 * @param {object} c Показания стика и кнопок.
 * @returns {boolean} Допустима ли команда без дополнительных полей. */
function command(c) {
  return range(c?.mx, -1, 1) && range(c.my, -1, 1)
    && Object.keys(c).every(k => k === 'mx' || k === 'my' || (buttons.includes(k) && bool(c[k])));
}

/** Проверяет присланного бойца до первого кадра и возможной смены ведущего.
 * @param {object} p Боец.
 * @param {number} room Сцена.
 * @param {boolean} enemy Принадлежит ли к врагам.
 * @returns {boolean} Поля укладываются в пределы района. */
function actor(p, enemy, room) {
  if (!point(p,room) || ![p.parryFlash??0,p.blockFlash??0].every(seconds) || !slot(p.id) || !range(p.maxHp, 1, 10000) || !range(p.hp, 0, p.maxHp)
    || !range(p.angle, -7, 7) || !word(p.action) || ![p.t, p.hurt, p.duration].every(seconds)) return false;
  if (enemy) return bool(p.boss) && range(p.range, 0, 1280) && range(p.arc, 0, 7)
    && ['spear','shield','reaper','thrower','sentinel','bellman','boss','mourner','warden','votive'].includes(p.type)
    && p.passage===(room===6||room===7)
    && (p.kind!=='lob'||point({x:p.aimX,y:p.aimY},room))
    && counter(p.sequence) && word(p.kind) && (p.stuck === undefined || bool(p.stuck));
  return range(p.stamina, 0, 100) && counter(p.flasks) && p.flasks <= 3 && p.passage===(room===6||room===7)
    && [p.invincible, p.cooldown, p.rest].every(seconds)
    && (p.target === undefined || slot(p.target)) && (p.parry === undefined || bool(p.parry));
}

/** Проверяет снимок ведущего, в том числе пустые комнаты.
 * @param {object} s Снимок после шага.
 * @returns {boolean} Валидны ли список мест, параметры боя и выходы. */
function snapshot(s) {
  return scene(s?.room) && [s.visited,s.cleared].every(n=>counter(n)&&n<256)
    && !!(s.visited&(1<<s.room)) && [s.veil,s.lift,s.cache,s.seal,s.bell].every(bool) && ['play', 'dead', 'won'].includes(s.phase)
    && counter(s.deaths) && counter(s.wins) && bool(s.shortcut)
    && Array.isArray(s.players) && range(s.players.length, 1, 4) && s.players.every(p => actor(p, false,s.room))
    && new Set(s.players.map(p => p.id)).size === s.players.length
    && Array.isArray(s.enemies) && s.enemies.length <= 4 && s.enemies.every(e => actor(e, true,s.room))
    && Array.isArray(s.exits) && s.exits.length <= 4 && s.exits.every(e => point(e,s.room) && scene(e.to) && bool(e.open)
      && ['lift','shortcut','use','fight','heavy','roll'].includes(e.need))
    && Array.isArray(s.slabs) && s.slabs.length <= 2 && s.slabs.every(p => point(p) && range(p.r, 1, 130));
}

/** Открывает клиент комнат. В игре используются места 0…3, в протоколе сервера — id подключения.
 * @param {object} text Строки noAnswer, noConnect, full, notFound, refused.
 * @param {object} callbacks Обработчики room, msg(место, пакет), lost, close, error(текст).
 * @returns {object} Транспорт. Только ведущий рассылает снимки, гости шлют ему команды. */
export function createNetwork(text, callbacks) {
  const net = createRooms({
    game: 'gravedigger', port: 8094, noAnswer: text.noAnswer, noConnect: text.noConnect,
    refusal: m => m.code === 'full' ? text.full : m.code === 'not_found' ? text.notFound : text.refused,
  }, {
    ...callbacks,
    room: () => callbacks.room(),
    msg(from, data) {
      const sender = net.players.find(p => p.id === from && !p.away);
      if (!sender || from === net.you || !data || Object.keys(data).length !== 1) return;
      if (net.isHost ? command(data.input) : from === net.host && snapshot(data.state)) {
        callbacks.msg(sender.slot, data);
      }
    },
  });
  return {
    get room() { return net.room; },
    get isHost() { return net.isHost; },
    get you() { return net.players.find(p => p.id === net.you)?.slot; },
    get ids() { return net.players.filter(p => !p.away).map(p => p.slot); },
    get lost() { return net.lost; },
    get hostAway() { return net.players.some(p => p.id === net.host && p.away); },
    enter(name, code = '') {
      const room = code.trim().toUpperCase();
      if (room && !/^[A-HJKMNP-Z2-9]{5}$/.test(room)) return callbacks.error(text.notFound);
      const last = net.back();
      net.enter(name, room, room && last?.room === room ? last.key : '');
    },
    leave: net.leave,
    say(data, to) {
      if (!net.room || net.lost) return;
      if (to === undefined) return net.say(data);
      const peer = net.players.find(p => p.slot === to && !p.away);
      if (peer) net.say(data, peer.id);
    },
  };
}
