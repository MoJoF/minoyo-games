// --- ПОДСКАЗКИ БОЯ: откуда прилетело, кто за краем экрана, куда сейчас ударят ---
// Здесь — учёт (попадания по своим танкам) и настройка; рисует js/render-alerts.js. На правила игры не влияет.
import { recordEvent } from "./effects.js";
import { isViewer, viewers } from "./couch.js";
import { game } from "./state.js";

export const HURT_TIME = 1.2; // сколько секунд видна дуга попадания
const MERGE_ANGLE = 0.6; // попадания почти с одной стороны — одна дуга
const marks = []; // [{ actor, angle, at }]

function addMark(actor, angle) {
  for (let index = marks.length - 1; index >= 0; index -= 1) {
    const age = game.elapsed - marks[index].at;
    if (age < 0 || age > HURT_TIME) marks.splice(index, 1); // отыграли — или уже другой бой
  }
  const same = marks.find((mark) => mark.actor === actor &&
    Math.abs(Math.atan2(Math.sin(mark.angle - angle), Math.cos(mark.angle - angle))) < MERGE_ANGLE);
  if (same) {
    same.angle = angle;
    same.at = game.elapsed;
  } else marks.push({ actor, angle, at: game.elapsed });
}

// Хост: в танк игрока попали. Сторона — где стоит стрелок, а если его нет (камень, пресс) — откуда толкнуло.
export function markHurt(victim, attacker, direction) {
  const mine = isViewer(victim);
  if (!mine && !victim.remote) return;
  const shooter = attacker && attacker !== victim && attacker.alive !== false && Number.isFinite(attacker.x) ? attacker : null;
  if (!shooter && !(direction && (direction.x || direction.y))) return;
  const angle = shooter ? Math.atan2(shooter.y - victim.y, shooter.x - victim.x) : Math.atan2(-direction.y, -direction.x);
  if (mine) addMark(victim, angle);
  else recordEvent(["hurt", victim.netId, Math.round(angle * 100) / 100]);
}

// Гость: хост сообщил, откуда попали в танк; чужие попадания не показываем.
export function hurtFromHost(netId, angle) {
  const actor = viewers().find((candidate) => candidate.netId === netId);
  if (actor) addMark(actor, angle);
}

export function hurtMarks() {
  return marks.filter((mark) => mark.actor.alive && game.elapsed >= mark.at && game.elapsed - mark.at < HURT_TIME);
}

// --- Настройка «Стрелки врагов» (меню настроек и пауза) ---
const ARROWS_KEY = "capture.enemyArrows";
let arrows = null;
export function enemyArrows() {
  if (arrows === null) {
    try {
      arrows = localStorage.getItem(ARROWS_KEY) !== "off";
    } catch (error) {
      arrows = true;
    }
  }
  return arrows;
}
export function setEnemyArrows(on) {
  arrows = Boolean(on);
  try {
    localStorage.setItem(ARROWS_KEY, arrows ? "on" : "off");
  } catch (error) {
    // Без хранилища — только до перезагрузки
  }
  return arrows;
}
