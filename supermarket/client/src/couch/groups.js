// Кому какая часть экрана: игроки в одной комнате смотрят одним общим кадром, в разных — экран делится.
// Разошлись по большой комнате — камера отдаляется; не хватило и этого — экран делится, пока не сойдутся.

import { GAME_CONFIG } from '../core/config.js';
import { splitView } from './split-view.js';

/** Кадры мира от ближнего к дальнему: чем больше кадр, тем дальше камера. */
export const FRAMES = Object.freeze([
  { width: 960, height: 450 },
  { width: 1120, height: 525 },
  { width: 1280, height: 600 },
]);

const TILE = GAME_CONFIG.tileSize;
/** Сколько места нужно вокруг игроков: сбоку, над ногами (рост и подсказки) и под ними (имя), px. */
const SIDE = TILE * 1.5;
const ABOVE = TILE * 3.5;
const BELOW = TILE * 1.5;
/** Приблизиться или соединить экран снова — только с запасом: на границе картинка не должна прыгать. */
const SPARE = TILE * 2;

/** Прямоугольник, который должен быть виден, чтобы видеть всех. */
function area(players) {
  const xs = players.map((p) => p.x);
  const ys = players.map((p) => p.y);
  return { x0: Math.min(...xs) - SIDE, x1: Math.max(...xs) + SIDE, y0: Math.min(...ys) - ABOVE, y1: Math.max(...ys) + BELOW };
}

function fits(game, group, pane, spare) {
  if (group.sessions.length < 2) return true;
  const { map } = game.scenes.get(group.sceneId);
  const a = area(group.sessions.map((s) => s.player));
  return (map.cols * TILE <= pane.w || a.x1 - a.x0 + spare <= pane.w) && (map.rows * TILE <= pane.h || a.y1 - a.y0 + spare <= pane.h);
}

/** Группы по комнатам в порядке игроков; тот, кто за компьютером или строит, — всегда сам по себе. */
function byScene(sessions, apart) {
  const groups = [];
  for (const session of sessions) {
    const busy = Boolean(session.computerOpen || session.build);
    const sceneId = session.player.sceneId;
    const mate = busy || apart.has(sceneId) ? null : groups.find((g) => !g.busy && g.sceneId === sceneId);
    if (mate) mate.sessions.push(session);
    else groups.push({ sceneId, busy, sessions: [session] });
  }
  return groups;
}

/**
 * @param {import('../game/game.js').Game} game
 * @param {{ width: number, height: number }[]} sizes  размеры кадра на этом экране по уровням отдаления
 * @param {{ level: number, apart: Set<string> }} was  как было в прошлом кадре
 * @returns {{ level: number, apart: Set<string>, groups: { sceneId: string, busy: boolean, sessions: object[], pane: object }[] }}
 *   apart — комнаты, в которых игроки слишком далеко друг от друга
 */
export function arrange(game, sizes, was) {
  const sessions = game.sessionList;
  const lay = (level, apart) => {
    const { width, height } = sizes[level];
    const groups = byScene(sessions, apart);
    const panes = splitView(width, height, groups.length, groups.findIndex((g) => g.busy));
    groups.forEach((group, i) => { group.pane = panes[i]; });
    return groups;
  };
  const last = sizes.length - 1;
  // Разделённые в прошлом кадре комнаты пробуют соединиться, но с запасом.
  const apart = new Set();
  for (let tries = 0; tries <= sessions.length; tries += 1) {
    for (let level = 0; level <= last; level += 1) {
      const groups = lay(level, apart);
      const bad = groups.filter((g) => !fits(game, g, g.pane, level < was.level || was.apart.has(g.sceneId) ? SPARE : 0));
      if (bad.length === 0) return { level, apart, groups };
      if (level === last) for (const g of bad) apart.add(g.sceneId);
    }
  }
  return { level: last, apart, groups: lay(last, apart) };
}
