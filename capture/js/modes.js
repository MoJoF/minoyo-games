// --- РЕЖИМЫ ИГРЫ ---
// Режим решает: какая карта, кто в какой команде, за что дают очки, куда идут боты и когда конец.
// Остальная игра (движение, стрельба, урон) общая для всех режимов.
import { game } from "./state.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { floatText, pickupBurst, pulseRing } from "./effects.js";
import { isViewer } from "./couch.js";
import { hiddenBySmoke } from "./modules.js";
import { TEXT } from "./texts.js";
import { countsForScore, setupSkirmish, skirmishGoal, skirmishKill, updateSkirmish } from "./skirmish.js";
import { checkFortressVictory, fortressDamage, fortressGoal, fortressKill, fortressRespawn, setupFortress, updateFortress } from "./fortress.js";

const FLAG_TOUCH = 14;
const CAPTURE_RADIUS = 34;
const CTF_AUTO_RETURN = 15;
const POINT_RADIUS = 75;
const POINT_CAPTURE_TIME = 4;

const isPlayerTeam = (team) => game.player && game.player.team === team;

// --- Составы ---
function soloRoster(botCount) {
  return Array.from({ length: botCount + 1 }, (_, index) => ({ team: index, isBot: index > 0 }));
}

function teamRoster(size) {
  const roster = [];
  for (let index = 0; index < size; index += 1) roster.push({ team: 0, isBot: index > 0 });
  for (let index = 0; index < size; index += 1) roster.push({ team: 1, isBot: true });
  return roster;
}

// Сколько танков в команде: всего в бою до 20 (4 команды в «Защите крепости» — по 6)
export const teamCap = (teams) => (teams <= 2 ? 10 : teams === 3 ? 7 : 6);
const sizes = (max) => Array.from({ length: max }, (_, index) => index + 1);
const SQUAD_SIZE = 5; // «Флаги на четверых»: до 4 × 5

// «Флаги на четверых»: value «команды x танков в команде» (старое значение — число ботов, все по одному)
export function parseSquads(value, maxSize = SQUAD_SIZE) {
  const match = /^(\d)x(\d+)$/.exec(String(value));
  if (match) return { teams: Math.max(2, Math.min(4, Number(match[1]))), size: Math.max(1, Math.min(maxSize, Number(match[2]))) };
  const bots = Number(value);
  return { teams: Number.isFinite(bots) && bots >= 1 && bots <= 3 ? bots + 1 : 4, size: 1 };
}

function squadRoster(value, maxSize = SQUAD_SIZE) {
  const { teams, size } = parseSquads(value, maxSize);
  const roster = [];
  for (let team = 0; team < teams; team += 1) {
    for (let index = 0; index < size; index += 1) roster.push({ team, isBot: team > 0 || index > 0 });
  }
  return roster;
}

const squadLineups = {
  label: TEXT.modes["squadLineups.label"],
  options: sizes(SQUAD_SIZE).flatMap((size) => [4, 3, 2].map((teams) => ({ value: teams + "x" + size, label: TEXT.modes.squadLabel(teams, size) }))),
  fallback: "4x1"
};

// «Защита крепости»: 2–4 команды по 1–10 танков (teamCap)
const FORTRESS_SIZE = 10;
const fortressLineups = {
  label: TEXT.modes["squadLineups.label"],
  options: [2, 3, 4].flatMap((teams) => sizes(teamCap(teams)).map((size) => ({ value: teams + "x" + size, label: TEXT.modes.squadLabel(teams, size) }))),
  fallback: "2x4"
};

const botLineups = (min, max, fallback) => ({
  label: TEXT.modes["botLineups.label"],
  options: Array.from({ length: max - min + 1 }, (_, index) => {
    const count = min + index;
    return { value: String(count), label: count + (count === 1 ? TEXT.modes["fn.label"] : count < 5 ? TEXT.modes["fn.label#2"] : TEXT.modes["fn.label#3"]) };
  }),
  fallback: String(fallback)
});

const teamLineups = {
  label: TEXT.modes["teamLineups.label"],
  options: sizes(teamCap(2)).map((size) => ({ value: String(size), label: TEXT.modes["fn.label#4"](size) })),
  fallback: "3"
};

// --- Флаги (общие правила для «Флагов на четверых» и «Захвата флага») ---
export function createFlags(teamCount) {
  game.flags = Array.from({ length: teamCount }, (_, team) => {
    const home = game.map.bases[team].home;
    return { team, home, x: home.x, y: home.y, state: "home", carrier: null, droppedBy: null, pickupLock: 0, returnTimer: 0 };
  });
}

function returnFlag(flag) {
  flag.state = "home";
  flag.x = flag.home.x;
  flag.y = flag.home.y;
  flag.carrier = null;
  flag.droppedBy = null;
  flag.pickupLock = 0;
}

export function dropFlag(actor) {
  const flag = actor.carrying;
  if (!flag) return;
  flag.state = "dropped";
  flag.carrier = null;
  flag.x = actor.x;
  flag.y = actor.y;
  flag.droppedBy = actor;
  flag.pickupLock = 1.2;
  flag.returnTimer = CTF_AUTO_RETURN;
  actor.carrying = null;
  playSound("flagDrop", actor);
  // dropText — у «знамени» миссии свой текст (огонь, js/frames.js)
  announce(flag.dropText ? flag.dropText : actor === game.player ? TEXT.modes["dropFlag.1"] : TEXT.modes["dropFlag.2"](actor.name));
}

function touchFlags(actor) {
  for (const flag of game.flags) {
    if (flag.state === "carried") continue;
    if (Math.hypot(actor.x - flag.x, actor.y - flag.y) > actor.radius + FLAG_TOUCH) continue;
    if (flag.state === "dropped" && flag.droppedBy === actor && flag.pickupLock > 0) continue;
    if (flag.team === actor.team) {
      if (flag.state === "dropped") {
        returnFlag(flag);
        playSound("flagReturn", actor);
        announce(actor === game.player ? TEXT.modes["touchFlags.1"] : TEXT.modes["touchFlags.2"](actor.name));
      }
      continue;
    }
    if (actor.carrying) continue;
    flag.state = "carried";
    flag.carrier = actor;
    flag.droppedBy = null;
    actor.carrying = flag;
    playSound("flagTake", actor);
    announce(actor === game.player
      ? TEXT.modes["touchFlags.3"]
      : isPlayerTeam(actor.team) ? TEXT.modes["touchFlags.4"](actor.name)
        : isPlayerTeam(flag.team) ? actor.name + (game.modeDef.teamBased ? TEXT.modes["touchFlags.5"] : TEXT.modes["touchFlags.6"])
          : TEXT.modes["touchFlags.7"](actor.name));
  }
}

// needOwnHome — доставка засчитывается, только если свой флаг дома (классика «Захвата флага» 2 команды).
// На четверых свой флаг почти всегда у кого-то (любое попадание выбивает) — там это правило не действует.
// Домой уезжает только доставленный флаг: чужие флаги, которые везут другие, остаются у них.
function tryCapture(actor, needOwnHome) {
  if (!actor.carrying) return;
  const ownFlag = game.flags[actor.team];
  if (!ownFlag) return;
  if (Math.hypot(actor.x - ownFlag.home.x, actor.y - ownFlag.home.y) > CAPTURE_RADIUS) return;
  if (needOwnHome && ownFlag.state !== "home") {
    // Приехал, а засчитать нельзя — скажем почему (не чаще раза в 4 с)
    if ((isViewer(actor) || actor.remote) && !(actor.flagHintAt > game.elapsed - 4)) {
      actor.flagHintAt = game.elapsed;
      announce(TEXT.modes["tryCapture.1"], actor);
    }
    return;
  }
  game.scores[actor.team] += 1;
  returnFlag(actor.carrying);
  actor.carrying = null;
  // Доставку должно быть хорошо видно: флаг уезжает на базу врага, а очко — вот оно
  const color = game.teams[actor.team].palette.flag;
  pickupBurst(actor.x, actor.y, color);
  pulseRing(ownFlag.home.x, ownFlag.home.y, 90, color);
  floatText(actor.x, actor.y - actor.radius - 24, "+1", color);
  playSound(isPlayerTeam(actor.team) ? "score" : "enemyScore");
  const mine = actor === game.player;
  let text = mine ? TEXT.modes["tryCapture.2"] : TEXT.modes["tryCapture.3"](actor.name);
  if (game.modeDef.teamBased && game.player && game.scores.length === 2) {
    const own = game.player.team;
    text += TEXT.modes["tryCapture.4"](game.scores[own], game.scores[1 - own]);
  }
  announce(text);
}

function updateFlagTimers(dt, autoReturn) {
  for (const flag of game.flags) {
    if (flag.pickupLock > 0) flag.pickupLock = Math.max(0, flag.pickupLock - dt);
    if (autoReturn && flag.state === "dropped") {
      flag.returnTimer -= dt;
      if (flag.returnTimer <= 0) {
        returnFlag(flag);
        playSound("flagReturn", flag);
        announce(isPlayerTeam(flag.team) ? TEXT.modes["updateFlagTimers.1"] : TEXT.modes["updateFlagTimers.2"]);
      }
    }
  }
}

// --- Контрольные точки ---
export function createPoints() {
  game.points = game.map.points.map((point) => ({
    ...point, radius: point.radius || POINT_RADIUS, owner: -1, progress: 0, capturingTeam: -1, contested: false
  }));
}

export function updatePoints(dt) {
  for (const point of game.points) {
    if (point.locked) continue; // запущенная насосная заперта (js/frames.js, stationsGoal)
    const counts = new Map();
    for (const actor of game.actors) {
      if (!actor.alive || actor.team < 0) continue; // нейтральный наёмник точку не берёт
      if (Math.hypot(actor.x - point.x, actor.y - point.y) > point.radius) continue;
      counts.set(actor.team, (counts.get(actor.team) || 0) + 1);
    }
    point.contested = counts.size > 1;
    if (counts.size !== 1) continue;
    const [team, count] = counts.entries().next().value;
    const rate = dt / POINT_CAPTURE_TIME * Math.min(count, 3);
    if (point.owner === team) {
      point.progress = Math.min(1, point.progress + rate);
      point.capturingTeam = team;
    } else if (point.capturingTeam === team || point.progress === 0) {
      point.capturingTeam = team;
      point.progress = Math.min(1, point.progress + rate);
      if (point.progress >= 1) {
        point.owner = team;
        playSound(isPlayerTeam(team) ? "pointCaptured" : "pointLost", point);
        announce((isPlayerTeam(team) ? TEXT.modes["updatePoints.1"] : TEXT.modes["updatePoints.2"]) + point.id + (isPlayerTeam(team) ? TEXT.modes["updatePoints.3"] : ""));
      }
    } else {
      point.progress = Math.max(0, point.progress - rate);
      if (point.progress === 0) {
        if (point.owner !== -1) announce(TEXT.modes["updatePoints.4"](point.id));
        point.owner = -1;
        point.capturingTeam = team;
      }
    }
  }
  game.pointTick += dt;
  while (game.pointTick >= 1) {
    game.pointTick -= 1;
    for (const point of game.points) {
      if (point.owner >= 0) game.scores[point.owner] += 1;
    }
  }
}

// --- Цели ботов ---
// Танк в дыму (модуль «Дым») бот не видит — и не едет к нему, если он не вплотную.
export function nearestEnemy(actor) {
  let best = null;
  let bestDistance = Infinity;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team || hiddenBySmoke(other, actor)) continue;
    const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
    // Наёмников и турели (js/skirmish.js) не ищем через всю карту — ими занимается skirmishGoal
    if (other.skirmish && (other.team < 0 || distance > 520)) continue;
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

function huntGoal(actor) {
  const enemy = nearestEnemy(actor);
  return enemy ? { target: enemy, engage: true } : { target: { x: game.map.width / 2, y: game.map.height / 2 } };
}

function flagGoal(actor, defenders) {
  const home = game.map.bases[actor.team].home;
  if (actor.carrying) return { target: home, rush: true };
  const ownFlag = game.flags[actor.team];
  if (ownFlag.state === "dropped") return { target: ownFlag, rush: true };
  if (ownFlag.state === "carried" && ownFlag.carrier) return { target: ownFlag.carrier, engage: true };

  // В командах каждый второй бот сторожит базу.
  if (defenders && actor.ai && actor.ai.role === "defend") {
    const intruder = nearestEnemy(actor);
    if (intruder && Math.hypot(intruder.x - home.x, intruder.y - home.y) < 420) return { target: intruder, engage: true };
    // Стоим перед своим флагом — со стороны центра карты (баз бывает и четыре)
    const toX = game.map.width / 2 - home.x;
    const toY = game.map.height / 2 - home.y;
    const length = Math.hypot(toX, toY) || 1;
    const offset = actor.ai.guardOffset;
    return { target: { x: home.x + toX / length * 140 - toY / length * offset, y: home.y + toY / length * 140 + toX / length * offset }, hold: true };
  }

  let best = null;
  let bestDistance = Infinity;
  for (const flag of game.flags) {
    if (flag.team === actor.team) continue;
    if (flag.state === "carried" && flag.carrier && flag.carrier.team === actor.team) {
      // Флаг уже у союзника — прикрываем его.
      return { target: flag.carrier, escort: true };
    }
    const target = flag.state === "carried" ? flag.carrier : flag;
    const distance = Math.hypot(target.x - actor.x, target.y - actor.y);
    if (distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  if (!best) return huntGoal(actor);
  const isCarrier = game.actors.includes(best);
  return isCarrier ? { target: best, engage: true } : { target: best, rush: true };
}

export function pointGoal(actor) {
  // Каждый бот «закреплён» за своей точкой, но если она уже наша и спокойна — едет туда, где нужна помощь.
  const points = game.points;
  const preferred = points[(actor.ai ? actor.ai.pointPreference : 0) % points.length];
  const needsHelp = (point) => !point.locked && (point.owner !== actor.team || point.contested || point.progress < 1);
  let point = preferred;
  if (!needsHelp(preferred)) {
    const nearest = points
      .filter(needsHelp)
      .sort((left, right) => Math.hypot(left.x - actor.x, left.y - actor.y) - Math.hypot(right.x - actor.x, right.y - actor.y))[0];
    if (nearest) point = nearest;
  }
  const offset = actor.ai ? actor.ai.guardOffset * 0.6 : 0;
  // Точка вокруг ёлки (зима, js/arenas.js): стоим на кольце, а не в стволе
  if (point.ring) {
    const angle = (actor.botIndex || 0) * 2.4 + offset * 0.01;
    return { target: { x: point.x + Math.cos(angle) * point.ring, y: point.y + Math.sin(angle) * point.ring }, hold: true, point };
  }
  return { target: { x: point.x + offset, y: point.y - offset }, hold: true, point };
}

// --- Описание режимов ---
const common = {
  dropFlagOnHit: false,
  usesGuardian: false,
  usesPickups: true,
  setup() {},
  update() {},
  onKill() {},
  onActorUpdate() {},
  respawnTime() { return 4; }
};

// Командные режимы на двоих: турели баз, наёмники, знамя (js/skirmish.js)
const skirmishMode = (mode) => ({
  ...mode,
  setup() {
    mode.setup();
    setupSkirmish();
  },
  update(dt) {
    mode.update(dt);
    updateSkirmish(dt);
  },
  onKill(killer, victim) {
    // Крепость («Защита крепости») решает сам режим
    if (victim.kind === "keep") return mode.onKill(killer, victim);
    if (skirmishKill(killer, victim)) return;
    if (countsForScore(killer, victim)) mode.onKill(killer, victim);
  },
  onActorUpdate(actor) {
    if (!actor.skirmish) mode.onActorUpdate(actor);
  },
  respawnTime: (actor) => (actor.skirmish ? Infinity : mode.respawnTime(actor)),
  botGoal: skirmishGoal(mode.botGoal)
});

export const MODES = {
  ffa: {
    ...common,
    id: "ffa",
    label: TEXT.modes["MODES.ffa.label"],
    description: TEXT.modes["MODES.ffa.description"],
    goal: { label: TEXT.modes["MODES.ffa.goal.label"], options: [5, 10, 15, 20, 30, 50] },
    mapId: "crossroads",
    teamBased: false,
    scoreLimit: 10,
    timeLimit: 300,
    scoreUnit: TEXT.modes["MODES.ffa.scoreUnit"],
    usesGuardian: true,
    lineup: botLineups(1, 19, 5),
    roster: (value) => soloRoster(Number(value)),
    respawnTime: () => 3,
    onKill(killer) {
      if (killer) game.scores[killer.team] += 1;
    },
    botGoal: huntGoal
  },
  tdm: skirmishMode({
    ...common,
    id: "tdm",
    label: TEXT.modes["MODES.tdm.label"],
    description: TEXT.modes["MODES.tdm.description"],
    goal: { label: TEXT.modes["MODES.tdm.goal.label"], options: [10, 20, 30, 40, 60, 100] },
    mapId: "valley",
    teamBased: true,
    scoreLimit: 20,
    timeLimit: 360,
    scoreUnit: TEXT.modes["MODES.tdm.scoreUnit"],
    lineup: teamLineups,
    roster: (value) => teamRoster(Number(value)),
    onKill(killer) {
      if (killer) game.scores[killer.team] += 1;
    },
    botGoal: huntGoal
  }),
  ctf: skirmishMode({
    ...common,
    id: "ctf",
    label: TEXT.modes["MODES.ctf.label"],
    description: TEXT.modes["MODES.ctf.description"],
    goal: { label: TEXT.modes["MODES.ctf.goal.label"], options: [1, 2, 3, 5, 7, 10] },
    mapId: "valley",
    teamBased: true,
    scoreLimit: 3,
    timeLimit: 480,
    scoreUnit: TEXT.modes["MODES.ctf.scoreUnit"],
    lineup: teamLineups,
    roster: (value) => teamRoster(Number(value)),
    respawnTime: () => 5,
    setup() { createFlags(2); },
    update(dt) { updateFlagTimers(dt, true); },
    onActorUpdate(actor) {
      touchFlags(actor);
      tryCapture(actor, true);
    },
    botGoal: (actor) => flagGoal(actor, true)
  }),
  koth: skirmishMode({
    ...common,
    id: "koth",
    label: TEXT.modes["MODES.koth.label"],
    description: TEXT.modes["MODES.koth.description"],
    goal: { label: TEXT.modes["MODES.koth.goal.label"], options: [100, 150, 200, 300, 500] },
    mapId: "valley",
    teamBased: true,
    scoreLimit: 150,
    timeLimit: 480,
    scoreUnit: TEXT.modes["MODES.koth.scoreUnit"],
    lineup: teamLineups,
    roster: (value) => teamRoster(Number(value)),
    respawnTime: () => 5,
    setup() { createPoints(); },
    update(dt) { updatePoints(dt); },
    botGoal: pointGoal
  }),
  flags4: {
    ...common,
    id: "flags4",
    label: TEXT.modes["MODES.flags4.label"],
    description: TEXT.modes["MODES.flags4.description"],
    goal: { label: TEXT.modes["MODES.flags4.goal.label"], options: [3, 5, 7, 10, 15] },
    mapId: "crossroads",
    teamBased: false,
    scoreLimit: 5,
    timeLimit: Infinity,
    scoreUnit: TEXT.modes["MODES.flags4.scoreUnit"],
    dropFlagOnHit: true,
    usesGuardian: true,
    usesPickups: false,
    lineup: squadLineups,
    roster: squadRoster,
    respawnTime: (actor) => Math.min(3 + (actor.deaths - 1) * 2, 10),
    setup() { createFlags(game.teams.length); },
    update(dt) { updateFlagTimers(dt, false); },
    onActorUpdate(actor) {
      touchFlags(actor);
      tryCapture(actor, false);
    },
    // В командах по 2–3 один бот сторожит свой флаг, остальные — в атаке и прикрывают своего с флагом
    botGoal: (actor) => flagGoal(actor, game.actors.some((other) => other !== actor && other.team === actor.team && other.kind === "tank"))
  },
  fortress: skirmishMode({
    ...common,
    id: "fortress",
    label: TEXT.modes["MODES.fortress.label"],
    description: TEXT.modes["MODES.fortress.description"],
    goal: { label: TEXT.modes["MODES.fortress.goal.label"], options: [60, 100, 150, 200, 300] },
    goalText: TEXT.modes["MODES.fortress.goalText"],
    mapId: "crossroads",
    teamBased: true,
    scoreLimit: 150,
    timeLimit: 600,
    scoreUnit: TEXT.modes["MODES.fortress.scoreUnit"],
    lineup: fortressLineups,
    roster: (value) => squadRoster(value, FORTRESS_SIZE),
    respawnTime: fortressRespawn,
    setup() { setupFortress(); },
    update() { updateFortress(); },
    onKill(killer, victim) { fortressKill(killer, victim); },
    onDamage(victim) { fortressDamage(victim); },
    checkVictory: checkFortressVictory,
    botGoal: fortressGoal
  })
};

export const MODE_IDS = Object.keys(MODES);

// --- Условия победы, которые выбирают в меню ---
// Сколько очков до победы — у каждого режима свои варианты (mode.goal); время боя — общий список, 0 — без лимита.
// По умолчанию — scoreLimit и timeLimit самого режима.
export const TIME_OPTIONS = [3, 5, 6, 8, 10, 15, 20, 0];

export function defaultGoals(mode) {
  return { score: mode.scoreLimit, time: Number.isFinite(mode.timeLimit) ? mode.timeLimit / 60 : 0 };
}

// Проверить присланные или сохранённые значения: только варианты из списков, иначе — по умолчанию.
export function cleanGoals(mode, goals) {
  const base = defaultGoals(mode);
  const score = Number(goals && goals.score);
  const time = Number(goals && goals.time);
  return {
    score: mode.goal.options.includes(score) ? score : base.score,
    time: TIME_OPTIONS.includes(time) ? time : base.time
  };
}

// Режим с выбранными условиями: копия, сам MODES не меняется.
export function modeWithGoals(mode, goals) {
  const { score, time } = cleanGoals(mode, goals);
  return { ...mode, scoreLimit: score, timeLimit: time ? time * 60 : Infinity };
}

const plural = (count, one, few, many) => {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
};

const GOAL_WORDS = {
  ffa: [TEXT.modes["GOAL_WORDS.ffa[0]"], TEXT.modes["GOAL_WORDS.ffa[1]"], TEXT.modes["GOAL_WORDS.ffa[2]"]],
  tdm: [TEXT.modes["GOAL_WORDS.tdm[0]"], TEXT.modes["GOAL_WORDS.tdm[1]"], TEXT.modes["GOAL_WORDS.tdm[2]"]],
  ctf: [TEXT.modes["GOAL_WORDS.ctf[0]"], TEXT.modes["GOAL_WORDS.ctf[1]"], TEXT.modes["GOAL_WORDS.ctf[2]"]],
  koth: [TEXT.modes["GOAL_WORDS.koth[0]"], TEXT.modes["GOAL_WORDS.koth[1]"], TEXT.modes["GOAL_WORDS.koth[2]"]],
  flags4: [TEXT.modes["GOAL_WORDS.flags4[0]"], TEXT.modes["GOAL_WORDS.flags4[1]"], TEXT.modes["GOAL_WORDS.flags4[2]"]],
  fortress: [TEXT.modes["GOAL_WORDS.fortress[0]"], TEXT.modes["GOAL_WORDS.fortress[1]"], TEXT.modes["GOAL_WORDS.fortress[2]"]]
};

export function goalWord(modeId, count) {
  const words = GOAL_WORDS[modeId] || GOAL_WORDS.ffa;
  return plural(count, ...words);
}

export function timeLabel(minutes) {
  return minutes ? TEXT.modes["timeLabel.1"](minutes) : TEXT.modes["timeLabel.2"];
}

// Описание режима с условиями победы — для меню.
export function describeMode(mode, goals) {
  const { score, time } = cleanGoals(mode, goals);
  // Своё описание условий («Защита крепости»): прочность и что будет, когда выйдет время
  if (mode.goalText) {
    return mode.description + " " + mode.goalText(score, time, plural(time, TEXT.modes["describeMode.1#2"], TEXT.modes["describeMode.2#2"], TEXT.modes["describeMode.3#2"]));
  }
  const goal = (mode.teamBased ? TEXT.modes["describeMode.1"] : TEXT.modes["describeMode.2"]) +
    score + " " + goalWord(mode.id, score);
  const clock = time
    ? TEXT.modes["describeMode.3"](time, plural(time, TEXT.modes["describeMode.1#2"], TEXT.modes["describeMode.2#2"], TEXT.modes["describeMode.3#2"]))
    : TEXT.modes["describeMode.4"];
  return mode.description + " " + goal + clock;
}
