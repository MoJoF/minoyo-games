// --- РЕЖИМЫ ИГРЫ ---
// Режим решает: какая карта, кто в какой команде, за что дают очки, куда идут боты и когда конец.
// Остальная игра (движение, стрельба, урон) общая для всех режимов.
import { game } from "./state.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { pickupBurst } from "./effects.js";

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

const botLineups = (min, max, fallback) => ({
  label: "Соперники",
  options: Array.from({ length: max - min + 1 }, (_, index) => {
    const count = min + index;
    return { value: String(count), label: count + (count === 1 ? " бот" : count < 5 ? " бота" : " ботов") };
  }),
  fallback: String(fallback)
});

const teamLineups = {
  label: "Команды",
  options: [1, 2, 3, 4].map((size) => ({ value: String(size), label: size + " на " + size })),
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
  announce(actor === game.player ? "Флаг упал — подбери его снова" : actor.name + " выронил флаг");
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
        announce(actor === game.player ? "Свой флаг возвращён" : actor.name + " вернул флаг");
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
      ? "Флаг у тебя! Вези на базу"
      : isPlayerTeam(actor.team) ? actor.name + " взял флаг!"
        : isPlayerTeam(flag.team) ? actor.name + (game.modeDef.teamBased ? " утащил ваш флаг!" : " утащил твой флаг!")
          : actor.name + " взял флаг");
  }
}

function tryCapture(actor, resetAll) {
  if (!actor.carrying) return;
  const ownFlag = game.flags[actor.team];
  if (!ownFlag || ownFlag.state !== "home") return;
  if (Math.hypot(actor.x - ownFlag.home.x, actor.y - ownFlag.home.y) > CAPTURE_RADIUS) return;
  game.scores[actor.team] += 1;
  if (resetAll) {
    for (const flag of game.flags) {
      if (flag.carrier) flag.carrier.carrying = null;
      returnFlag(flag);
    }
  } else {
    returnFlag(actor.carrying);
    actor.carrying = null;
  }
  pickupBurst(actor.x, actor.y, game.teams[actor.team].palette.flag);
  playSound(isPlayerTeam(actor.team) ? "score" : "enemyScore");
  announce(actor === game.player ? "Флаг доставлен!" : actor.name + " доставил флаг");
}

function updateFlagTimers(dt, autoReturn) {
  for (const flag of game.flags) {
    if (flag.pickupLock > 0) flag.pickupLock = Math.max(0, flag.pickupLock - dt);
    if (autoReturn && flag.state === "dropped") {
      flag.returnTimer -= dt;
      if (flag.returnTimer <= 0) {
        returnFlag(flag);
        playSound("flagReturn", flag);
        announce(isPlayerTeam(flag.team) ? "Ваш флаг вернулся на базу" : "Флаг врага вернулся на базу");
      }
    }
  }
}

// --- Контрольные точки ---
export function createPoints() {
  game.points = game.map.points.map((point) => ({
    ...point, radius: POINT_RADIUS, owner: -1, progress: 0, capturingTeam: -1, contested: false
  }));
}

export function updatePoints(dt) {
  for (const point of game.points) {
    const counts = new Map();
    for (const actor of game.actors) {
      if (!actor.alive) continue;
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
        announce((isPlayerTeam(team) ? "Точка " : "Враги взяли точку ") + point.id + (isPlayerTeam(team) ? " наша!" : ""));
      }
    } else {
      point.progress = Math.max(0, point.progress - rate);
      if (point.progress === 0) {
        if (point.owner !== -1) announce("Точка " + point.id + " нейтральна");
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
export function nearestEnemy(actor) {
  let best = null;
  let bestDistance = Infinity;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team) continue;
    const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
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
    return { target: { x: home.x + (actor.team === 0 ? 140 : -140), y: home.y + actor.ai.guardOffset }, hold: true };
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
  const needsHelp = (point) => point.owner !== actor.team || point.contested || point.progress < 1;
  let point = preferred;
  if (!needsHelp(preferred)) {
    const nearest = points
      .filter(needsHelp)
      .sort((left, right) => Math.hypot(left.x - actor.x, left.y - actor.y) - Math.hypot(right.x - actor.x, right.y - actor.y))[0];
    if (nearest) point = nearest;
  }
  const offset = actor.ai ? actor.ai.guardOffset * 0.6 : 0;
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

export const MODES = {
  ffa: {
    ...common,
    id: "ffa",
    label: "Каждый за себя",
    description: "Все против всех.",
    goal: { label: "Убийств до победы", options: [5, 10, 15, 20, 30, 50] },
    mapId: "crossroads",
    teamBased: false,
    scoreLimit: 10,
    timeLimit: 300,
    scoreUnit: "уничтожений",
    usesGuardian: true,
    lineup: botLineups(1, 7, 5),
    roster: (value) => soloRoster(Number(value)),
    respawnTime: () => 3,
    onKill(killer) {
      if (killer) game.scores[killer.team] += 1;
    },
    botGoal: huntGoal
  },
  tdm: {
    ...common,
    id: "tdm",
    label: "Команда на команду",
    description: "Синие против красных. Огня по своим нет.",
    goal: { label: "Убийств команды до победы", options: [10, 20, 30, 40, 60, 100] },
    mapId: "valley",
    teamBased: true,
    scoreLimit: 20,
    timeLimit: 360,
    scoreUnit: "уничтожений",
    lineup: teamLineups,
    roster: (value) => teamRoster(Number(value)),
    onKill(killer) {
      if (killer) game.scores[killer.team] += 1;
    },
    botGoal: huntGoal
  },
  ctf: {
    ...common,
    id: "ctf",
    label: "Захват флага",
    description: "Укради флаг врага и привези на свою базу, пока твой флаг дома. Упавший флаг сам вернётся через 15 с.",
    goal: { label: "Флагов до победы", options: [1, 2, 3, 5, 7, 10] },
    mapId: "valley",
    teamBased: true,
    scoreLimit: 3,
    timeLimit: 480,
    scoreUnit: "флагов",
    lineup: teamLineups,
    roster: (value) => teamRoster(Number(value)),
    respawnTime: () => 5,
    setup() { createFlags(2); },
    update(dt) { updateFlagTimers(dt, true); },
    onActorUpdate(actor) {
      touchFlags(actor);
      tryCapture(actor, false);
    },
    botGoal: (actor) => flagGoal(actor, true)
  },
  koth: {
    ...common,
    id: "koth",
    label: "Контроль точек",
    description: "Три точки A, B и C. Стой в круге, чтобы захватить. Каждая точка приносит команде очко в секунду.",
    goal: { label: "Очков до победы", options: [100, 150, 200, 300, 500] },
    mapId: "valley",
    teamBased: true,
    scoreLimit: 150,
    timeLimit: 480,
    scoreUnit: "очков",
    lineup: teamLineups,
    roster: (value) => teamRoster(Number(value)),
    respawnTime: () => 5,
    setup() { createPoints(); },
    update(dt) { updatePoints(dt); },
    botGoal: pointGoal
  },
  flags4: {
    ...common,
    id: "flags4",
    label: "Флаги на четверых",
    description: "Классика The Capture: у каждого своя база и флаг. Любое попадание выбивает флаг.",
    goal: { label: "Флагов до победы", options: [3, 5, 7, 10, 15] },
    mapId: "crossroads",
    teamBased: false,
    scoreLimit: 5,
    timeLimit: Infinity,
    scoreUnit: "флагов",
    dropFlagOnHit: true,
    usesGuardian: true,
    usesPickups: false,
    lineup: botLineups(1, 3, 3),
    roster: (value) => soloRoster(Number(value)),
    respawnTime: (actor) => Math.min(3 + (actor.deaths - 1) * 2, 10),
    setup() { createFlags(game.teams.length); },
    update(dt) { updateFlagTimers(dt, false); },
    onActorUpdate(actor) {
      touchFlags(actor);
      tryCapture(actor, true);
    },
    botGoal: (actor) => flagGoal(actor, false)
  }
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
  ffa: ["убийство", "убийства", "убийств"],
  tdm: ["убийство", "убийства", "убийств"],
  ctf: ["флаг", "флага", "флагов"],
  koth: ["очко", "очка", "очков"],
  flags4: ["флаг", "флага", "флагов"]
};

export function goalWord(modeId, count) {
  const words = GOAL_WORDS[modeId] || GOAL_WORDS.ffa;
  return plural(count, ...words);
}

export function timeLabel(minutes) {
  return minutes ? minutes + " мин" : "Без лимита";
}

// Описание режима с условиями победы — для меню.
export function describeMode(mode, goals) {
  const { score, time } = cleanGoals(mode, goals);
  const goal = (mode.teamBased ? "Побеждает команда, которая первой наберёт " : "Побеждает тот, кто первым наберёт ") +
    score + " " + goalWord(mode.id, score);
  const clock = time
    ? ", или лидер через " + time + " " + plural(time, "минуту", "минуты", "минут") + "."
    : ". Время не ограничено.";
  return mode.description + " " + goal + clock;
}
