// Игра по сети: комнаты и возврат после обрыва общие (/net/rooms.js), здесь — порт сервера и слова «Буквально на час».
import { createRooms } from '../../../net/rooms.js';
import { T } from '../texts.js';

/** on: { room(старый хозяин, вернулись ли после обрыва), msg(from, d), lost(), close(), error(text) } */
export const createNet = (on) => createRooms({ game: 'one-hour', port: 8088, noAnswer: T.net.noAnswer, noConnect: T.net.noConnect, refusal: (m) => m.text }, on);
