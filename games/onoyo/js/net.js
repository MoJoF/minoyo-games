// Игра по сети: комнаты и возврат после обрыва общие (/net/rooms.js), здесь — порт сервера и слова Onoyo.
import { createRooms } from '../../../net/rooms.js';
import { TEXT } from './text.js';

/** on: { room(старый хозяин, вернулись ли после обрыва), msg(from, d), lost(), close(), error(text) } */
export const createNet = (on) => createRooms({ game: 'onoyo', port: 8085, noAnswer: TEXT.net.noAnswer, noConnect: TEXT.net.noConnect, refusal: (m) => m.text }, on);
