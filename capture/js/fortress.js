// --- РЕЖИМ «ЗАЩИТА КРЕПОСТИ» ---
// 2, 3 или 4 команды; у каждой на своей базе крепость (actor kind "keep": стоит на месте, бьёт миномётом,
// сквозь неё не проехать). Прочность крепости — это и счёт команды (выбирается в меню, mode.goal).
// Крепость разрушили — команда выбывает: все её танки, турели и мини-боссы взрываются и больше не возвращаются.
// Победа — у последней устоявшей крепости; кончилось время — у той, что целее (поровну — ничья).
// Турели баз, наёмники, ассасины, осадные орудия, знамя и босс подземелья — как в других командных режимах
// (js/skirmish.js, js/minibosses.js). Боты: один-двое в команде сторожат крепость, остальные идут на ближнюю
// крепость врага; кто рядом со своей крепостью, когда её бьют, — разворачивается её защищать.

import { game } from "./state.js";
import { explosion, pulseRing, shakeScreen } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { TEXT } from "./texts.js";
import { killActor, placeActor } from "./combat.js";
import { finishMatch } from "./match.js";
import { makeUnit, teamName } from "./skirmish.js";
import { nearestEnemy } from "./modes.js";

const KEEP = { radius: 50, hull: "heavy", weapon: "mortar", wall: 0.72 };
const RESPAWN = 6;
const DEFEND_RADIUS = 600;   // сторож бьёт тех, кто ближе к крепости
const ALARM_RADIUS = 450;    // враг у крепости — и свой рядом разворачивается
const RETURN_RADIUS = 1000;

export function setupFortress() {
  const state = { keeps: [], out: new Set(), alarmAt: -99 };
  game.fortress = state;
  for (const team of game.teams) {
    const home = game.map.bases[team.index].home;
    const keep = makeUnit(state, {
      name: TEXT.fortress.keep(team.name), team: team.index, paletteIndex: team.index, hull: KEEP.hull, weapon: KEEP.weapon,
      health: game.modeDef.scoreLimit, radius: KEEP.radius, kind: "keep", role: "keep", post: { x: home.x, y: home.y }
    });
    Object.assign(keep, { immovable: true, baseSpeed: 0, noRegen: true });
    // Стена под крепостью: танки объезжают (у гостя — из холодного снимка, js/netplay.js)
    const half = KEEP.radius * KEEP.wall;
    game.obstacles.push({ x: home.x - half, y: home.y - half, w: half * 2, h: half * 2, kind: "keep", id: "keep-" + team.index, owner: keep });
    state.keeps.push(keep);
  }
  game.obstacleVersion += 1;
  // Большая команда встала на базе раньше крепости — кто оказался в её стене, встаёт рядом
  for (const actor of game.actors) {
    if (!actor.skirmish && game.fortress.keeps.some((keep) => Math.hypot(actor.x - keep.x, actor.y - keep.y) < keep.radius + actor.radius)) placeActor(actor);
  }
  updateScores();
}

function updateScores() {
  game.scores = game.teams.map((team) => {
    const keep = game.fortress.keeps[team.index];
    return keep && keep.alive ? Math.ceil(keep.health) : 0;
  });
}

export function updateFortress() {
  if (!game.fortress) return;
  updateScores();
}

// Урон по своей крепости — предупредить (не чаще раза в 8 с)
export function fortressDamage(victim) {
  const state = game.fortress;
  if (!state || victim.kind !== "keep" || !game.player || victim.team !== game.player.team) return;
  if (game.elapsed - state.alarmAt < 8) return;
  state.alarmAt = game.elapsed;
  announce(TEXT.fortress.underAttack);
}

export function fortressKill(killer, victim) {
  const state = game.fortress;
  if (!state || victim.kind !== "keep") return;
  const team = victim.team;
  state.out.add(team);
  game.obstacles = game.obstacles.filter((obstacle) => obstacle.owner !== victim);
  game.obstacleVersion += 1;
  // Большой взрыв и вся команда — следом
  for (let index = 0; index < 5; index += 1) {
    const angle = index * 1.26;
    explosion(victim.x + Math.cos(angle) * 30, victim.y + Math.sin(angle) * 30, victim.palette.color, 1.6);
  }
  pulseRing(victim.x, victim.y, 260, victim.palette.color);
  shakeScreen(16, victim);
  for (const actor of game.actors) {
    if (actor.alive && actor.team === team && actor !== victim) killActor(actor, null);
  }
  const mine = game.player && game.player.team === team;
  playSound(mine ? "defeat" : "score", victim);
  announce(mine ? TEXT.fortress.ourFell : TEXT.fortress.theirFell(teamName(team)));
  updateScores();
}

export function fortressRespawn(actor) {
  return game.fortress && game.fortress.out.has(actor.team) ? Infinity : RESPAWN;
}

// Победа: осталась одна крепость; время вышло — целее та, у которой больше прочности
export function checkFortressVictory() {
  const state = game.fortress;
  if (!state || game.phase !== "running") return;
  const standing = game.teams.filter((team) => !state.out.has(team.index));
  if (standing.length <= 1) {
    finishMatch(standing.length ? standing[0].index : null);
    return;
  }
  if (game.timeLeft > 0) return;
  const best = Math.max(...standing.map((team) => game.scores[team.index]));
  const leaders = standing.filter((team) => game.scores[team.index] === best);
  finishMatch(leaders.length === 1 ? leaders[0].index : null);
}

// --- Цели ботов ---
// Сторожа: номер бота 1 (и 4 — в больших командах)
const isGuard = (actor) => actor.isBot && (actor.botIndex === 1 || actor.botIndex === 4);

export function fortressGoal(actor) {
  const state = game.fortress;
  const own = state.keeps[actor.team];
  const enemy = nearestEnemy(actor);
  const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  if (own && own.alive) {
    if (isGuard(actor)) {
      if (enemy && near(enemy, own) < DEFEND_RADIUS) return { target: enemy, engage: true };
      // Стоим перед крепостью — со стороны центра карты
      const toX = game.map.width / 2 - own.x;
      const toY = game.map.height / 2 - own.y;
      const length = Math.hypot(toX, toY) || 1;
      const offset = actor.ai ? actor.ai.guardOffset : 0;
      return { target: { x: own.x + toX / length * 200 - toY / length * offset, y: own.y + toY / length * 200 + toX / length * offset }, hold: true };
    }
    // Крепость бьют, а мы недалеко — назад
    if (enemy && near(enemy, own) < ALARM_RADIUS && near(actor, own) < RETURN_RADIUS) return { target: enemy, engage: true };
  }
  if (enemy && near(enemy, actor) < 380) return { target: enemy, engage: true };
  // На крепость врага: команда бьёт одну — ближнюю к своей базе (так натиск не распыляется)
  const home = own || actor;
  const targets = state.keeps.filter((keep) => keep.alive && keep.team !== actor.team);
  // Поровну далеко (север и юг от запада и востока) — по кругу от своей команды, а не всем на одну
  const turn = (keep) => (keep.team - actor.team + game.teams.length) % game.teams.length;
  targets.sort((a, b) => Math.round(near(a, home) - near(b, home)) || turn(a) - turn(b));
  if (targets.length) return { target: targets[0], engage: true };
  return enemy ? { target: enemy, engage: true } : { target: { x: game.map.width / 2, y: game.map.height / 2 } };
}
