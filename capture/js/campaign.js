// --- КАМПАНИЯ: миссии, волны врагов, цели, босс, звёзды ---
// Миссия собирается в «режим» (как режимы в modes.js), поэтому бой, боты и отрисовка остаются общими.
import { moduleKeys, startTutorial, updateTutorial } from "./tutorial.js";
import { COVER_MAX_HEALTH, DEER_STAGGER, PALETTE } from "./config.js";
import { game, resetGameState } from "./state.js";
import { CAST, MISSIONS, MISSION_BY_ID, WORLDS, missionForBattle } from "./missions.js";
import { BOT_NAMES, createActor, markHuman } from "./match.js";
import { MAX_PARTY, couchHumans } from "./couch.js";
import { FIREWORK_COLORS, createPickups, damageActor, dropArch, dropShutter, fellTree, placeBarricade, placeCart, plowTrees, topple, DOME, QUAD, dropQuad, fuelBlast, killActor, spawnBullet, spawnShell, startTrain } from "./combat.js";
import { MODULES, hiddenBySmoke, placeMine } from "./modules.js";
import { WEAPONS } from "./weapons.js";
import {
  WEAKEN_SCALE, createSideQuests, relicResult, rewardsOf, saveRelic, saveSideDone, sideChips, sideItems, sideMarkers, sideOnKill, sideResults, sideZones, updateSideQuests
} from "./sidequests.js";
import { recordKills, worldPerks, worldQuestsDone } from "./worldquests.js";
import { grantHelpDrone, updateHelpDrones } from "./helpdrones.js";
import { openGates, pressBlocks, resetPresses, stopPresses, updatePresses } from "./factory.js";
import { createPoints, nearestEnemy, pointGoal, updatePoints } from "./modes.js";
import { hasLineOfFire, isBlocked, moveBody } from "./world.js";
import { streamAt, surfaceAt } from "./terrain.js";
import { playSound } from "./sound.js";
import { announce, closeCutscene, playCutscene, renderScoreboard, setStatus, showMissionResult, updateHud } from "./ui.js";
import { explosion, floatText, jamWave, pickupBurst, recordEvent, shakeScreen, sparks, stunWave } from "./effects.js";
import { bossPace, sightOf, updateBot } from "./ai.js";
import { mendGoal, setupRammer, setupRepairer } from "./factory-foes.js";
import { setupGorn } from "./gorn.js";
import { bellPass, setupPassFoe } from "./pass.js";
import { bellDepot } from "./depot.js";
import { anvilTunnels } from "./anvil.js";
import { UNDER, allOf } from "./layers.js";
import { bellBoiler } from "./boiler.js";
import { pipeSway, settleOnGround, sideAt } from "./side.js";
import { resetTeleports, unlockTeleports, updateTeleports } from "./teleports.js";
import { resetGlitchTiles, setupSboy, updateGlitchFloor, updateGlitchTiles } from "./sboy.js";
import { TEXT } from "./texts.js";
import { barkhanObjective, reachObjective, trainObjective, updateWastes } from "./wastes.js";
import { TRUCK_FRAMES, convoyGoal, operationGoal, pumpGoal, relayGoal, roundsGoal, stationsGoal, torchGoal } from "./frames.js";
import { makePatrol, makeRoutePatrol, patrolGoal } from "./patrol.js";
import { markBreakables } from "./breakables.js";
import { clearPistonSlams, resetPistons, updatePistons } from "./pistons.js";
import { attachHook, reachableHook, resetHooks } from "./hooks.js";
import { bossRetreat } from "./boss-common.js";
import { lairGoal, rideGoal, setupRollLog } from "./boss-forest.js";
import { roofGoal, setupMainGun, shaftGoal } from "./boss-desert.js";
import { gorgeGoal, lampGoal } from "./boss-winter.js";
import { grantStrike, resetStrike, strikeLeft, updateStrike } from "./support.js";

const PROGRESS_KEY = "capture.campaign";
const PLAYER_RESPAWN = 3;
const ALLY_RESPAWN = 7;
const FLAG_TOUCH = 16;
const END_DELAY = 1.6;
// Миссия из сцен (def.scenes), секунды: затухание в чёрный или белый, пауза в темноте, проявление новой сцены
const SCENE_FADE_OUT = 1.2;
const SCENE_HOLD = 0.4;
const SCENE_FADE_IN = 1;
// Отряд: до 4 танков. Каждый лишний танк делает врагов крепче: живой друг на 30%, бот-напарник на 15%.
export const PARTY_SIZE = 4;
export const PARTY_HEALTH_STEP = { friend: 0.3, bot: 0.15 };
const PARTY_LOADOUTS = [["medium", "tesla", "repair"], ["light", "tweens", "dash"], ["heavy", "mortar", "shield"]];

// Кто едет с игроком. Места: "bot" — бот-напарник, "open" — место для друга (заработает с сервером).
// Когда появится сеть, сюда же добавятся живые игроки: они займут места "open".
export function partyOf(settings) {
  const squad = settings.squad || {};
  const slots = squad.mode === "friends" && Array.isArray(squad.slots) ? squad.slots.slice(0, PARTY_SIZE - 1) : [];
  // Живые друзья из сетевой комнаты и игроки у этого экрана (js/couch.js) — для врагов это одно и то же.
  const locals = settings.locals === undefined ? couchHumans() : settings.locals;
  const friends = Math.min(MAX_PARTY - 1, (settings.netHumans || []).length + locals.length);
  // Свои у экрана и друзья занимают места отряда раньше ботов.
  const bots = Math.max(0, Math.min(slots.filter((slot) => slot === "bot").length, PARTY_SIZE - 1 - friends));
  return {
    mode: squad.mode === "friends" || friends ? "friends" : "solo",
    bots, friends, size: 1 + bots + friends,
    scale: 1 + PARTY_HEALTH_STEP.bot * bots + PARTY_HEALTH_STEP.friend * friends
  };
}

// Враги кампании: корпус и пушка как у игрока, плюс особые свойства.
export const ENEMY_TYPES = {
  // module — модуль врага (см. js/modules.js): разведчики рвутся рывком, громилы прикрываются щитом…
  scout: { name: TEXT.campaign["ENEMY_TYPES.scout.name"], hull: "light", weapon: "tweens", module: "dash" },
  trooper: { name: TEXT.campaign["ENEMY_TYPES.trooper.name"], hull: "medium", weapon: "smoke" },
  sniper: { name: TEXT.campaign["ENEMY_TYPES.sniper.name"], hull: "light", weapon: "railgun", module: "mine" },
  heavy: { name: TEXT.campaign["ENEMY_TYPES.heavy.name"], hull: "heavy", weapon: "smoke", health: 8, module: "shield" },
  turret: { name: TEXT.campaign["ENEMY_TYPES.turret.name"], hull: "heavy", weapon: "smoke", health: 6, turret: true, palette: 5 },
  // С новыми пушками (ROADMAP, п. 2): у каждого своя угроза, которую видно заранее.
  shotgun: { name: TEXT.campaign["ENEMY_TYPES.shotgun.name"], hull: "medium", weapon: "scatter", module: "mine" },          // засада вплотную, издалека слаб
  mortar: { name: TEXT.campaign["ENEMY_TYPES.mortar.name"], hull: "medium", weapon: "mortar" },           // бьёт навесом из-за стен, метка падения
  torcher: { name: TEXT.campaign["ENEMY_TYPES.torcher.name"], hull: "light", weapon: "torch", health: 4, module: "dash" }, // быстрый, жжёт вблизи
  tesla: { name: TEXT.campaign["ENEMY_TYPES.tesla.name"], hull: "medium", weapon: "tesla", module: "shield" },             // молния по толпе, замедляет
  ricochet: { name: TEXT.campaign["ENEMY_TYPES.ricochet.name"], hull: "light", weapon: "bouncer", module: "dash" },        // достаёт за углом в узких местах
  gunner: { name: TEXT.campaign["ENEMY_TYPES.gunner.name"], hull: "heavy", weapon: "shredder", module: "shield" },  // раскручивает стволы — выманивай и бей, пока не раскрутил
  rocketTurret: { name: TEXT.campaign["ENEMY_TYPES.rocketTurret.name"], hull: "heavy", weapon: "hornet", health: 6, turret: true, palette: 5 }, // резкий манёвр сбивает захват
  boss: { name: TEXT.campaign["ENEMY_TYPES.boss.name"], hull: "heavy", weapon: "smoke", health: 55, radius: 38, speed: 105, palette: 4, boss: true, module: "mine" },
  // «Лесной Дредноут», сцена 2 (js/boss-forest.js): бревно катится по крышам состава навстречу — разбить или перепрыгнуть
  rollLog: { name: TEXT.campaign["ENEMY_TYPES.rollLog.name"], hull: "heavy", weapon: "smoke", health: 2, radius: 24, palette: 5, rollLog: true },
  // Пустыня
  howitzer: { name: TEXT.campaign["ENEMY_TYPES.howitzer.name"], hull: "heavy", weapon: "mortar", health: 6, turret: true, palette: 5 }, // бьёт навесом через скалы
  fort: { name: TEXT.campaign["ENEMY_TYPES.fort.name"], hull: "heavy", weapon: "smoke", health: 80, radius: 66, palette: 4, fort: true },
  mainGun: { name: TEXT.campaign["ENEMY_TYPES.fort.name"], hull: "heavy", weapon: "smoke", health: 80, radius: 84, palette: 4, mainGun: true }, // «Наковальня», сцена 3: главный калибр (js/boss-desert.js)
  // Зима
  drone: { name: TEXT.campaign["ENEMY_TYPES.drone.name"], hull: "light", weapon: "tweens", health: 1, radius: 13, speed: 230, drone: true },   // летит над всем и таранит
  // «Карманный» мир финала «Завода»: кактусы раннера — едут навстречу платформе (цель gornPocket), не стреляют
  cactus: { name: TEXT.campaign["ENEMY_TYPES.cactus.name"], hull: "light", weapon: "smoke", health: 1, radius: 18, cactus: "cactus" },
  cactusBig: { name: TEXT.campaign["ENEMY_TYPES.cactusBig.name"], hull: "heavy", weapon: "smoke", health: 3, radius: 30, cactus: "cactusBig" },
  cactusJump: { name: TEXT.campaign["ENEMY_TYPES.cactusJump.name"], hull: "light", weapon: "smoke", health: 2, radius: 18, cactus: "cactusJump" },
  sniperIce: { name: TEXT.campaign["ENEMY_TYPES.sniperIce.name"], hull: "medium", weapon: "railgun", module: "shield" },               // засел на склоне
  queen: { name: TEXT.campaign["ENEMY_TYPES.queen.name"], hull: "heavy", weapon: "smoke", health: 70, radius: 46, palette: 4, queen: true },
  // Рождество
  snowman: { name: TEXT.campaign["ENEMY_TYPES.snowman.name"], hull: "heavy", weapon: "scatter", health: 5, turret: true, snowman: true, palette: 5 },      // турель-снеговик, дробь вблизи
  sleigh: { name: TEXT.campaign["ENEMY_TYPES.sleigh.name"], hull: "heavy", weapon: "smoke", health: 70, radius: 40, palette: 4, sleigh: true }, // бронесани-паровоз
  wagon: { name: TEXT.campaign["ENEMY_TYPES.wagon.name"], hull: "heavy", weapon: "smoke", health: 12, radius: 30, palette: 5, wagon: true },     // вагон «Бубенчика» с пушкой
  // Перевал (новый финал «Рождества», сцена 2, js/pass.js): их двигает цель сцены bellPass
  passLoco: { name: TEXT.campaign["ENEMY_TYPES.sleigh.name"], hull: "heavy", weapon: "smoke", health: 70, radius: 44, palette: 4, pass: "passLoco" },   // «Бубенчик»: под бронёй, пока целы вагоны
  passWagon: { name: TEXT.campaign["ENEMY_TYPES.wagon.name"], hull: "heavy", weapon: "smoke", health: 6, radius: 34, palette: 5, pass: "passWagon" },  // бьёт салютом
  rollWagon: { name: TEXT.campaign["ENEMY_TYPES.rollWagon.name"], hull: "heavy", weapon: "smoke", health: 3, radius: 32, palette: 5, pass: "rollWagon" }, // отцепился и катится на «Снегиря»
  giftMine: { name: TEXT.campaign["ENEMY_TYPES.giftMine.name"], hull: "light", weapon: "smoke", health: 1, radius: 18, palette: 1, pass: "giftMine" },
  // Депо (сцена 3, js/depot.js): «Бубенчик» на поворотном круге — под бронёй, стоит, крутится вместе с кругом
  depotLoco: { name: TEXT.campaign["ENEMY_TYPES.sleigh.name"], hull: "heavy", weapon: "smoke", health: 70, radius: 40, palette: 4, depotLoco: true },
  // Новый финал «Рождества», сцена 4 (js/boiler.js): открытый котёл «Бубенчика» — стоит в тупике, не стреляет
  boiler: { name: TEXT.campaign["ENEMY_TYPES.boiler.name"], hull: "heavy", weapon: "smoke", health: 90, radius: 70, palette: 4, boiler: true },
  fallenFir: { name: TEXT.campaign["ENEMY_TYPES.fallenFir.name"], hull: "heavy", weapon: "smoke", health: 3, radius: 34, palette: 1, pass: "fallenFir" },
  // Завод (js/factory-foes.js)
  repairer: { name: TEXT.campaign["ENEMY_TYPES.repairer.name"], hull: "light", weapon: "tweens", health: 3, repairer: true },  // чинит своих — цель №1
  // Разновидности для всех миров (12.12.2026): новые корпус «Сверхлёгкий», ремонтный луч и модули.
  // В миссиях они заменяют каждого третьего разведчика/стрелка (missions.js, VARIETY), по миру — свой набор.
  runner: { name: TEXT.campaign["ENEMY_TYPES.runner.name"], hull: "ultralight", weapon: "tweens", module: "dash" },        // налетает, кусает и удирает
  wasp: { name: TEXT.campaign["ENEMY_TYPES.wasp.name"], hull: "ultralight", weapon: "hornet", module: "dash" },               // ракеты с налёта
  bomber: { name: TEXT.campaign["ENEMY_TYPES.bomber.name"], hull: "ultralight", weapon: "scatter", module: "mine" },     // рвётся вплотную, сеет мины
  medic: { name: TEXT.campaign["ENEMY_TYPES.medic.name"], hull: "ultralight", weapon: "mender", module: "dash" },         // чинит своих лучом — бей первым
  lancer: { name: TEXT.campaign["ENEMY_TYPES.lancer.name"], hull: "light", weapon: "railgun", module: "dash" },           // рельса и рывок на новую позицию
  jumper: { name: TEXT.campaign["ENEMY_TYPES.jumper.name"], hull: "light", weapon: "smoke", module: "jump" },               // перепрыгивает укрытия и воду
  trickster: { name: TEXT.campaign["ENEMY_TYPES.trickster.name"], hull: "light", weapon: "tesla", module: "decoy" },         // пускает приманку
  harpooner: { name: TEXT.campaign["ENEMY_TYPES.harpooner.name"], hull: "medium", weapon: "scatter", module: "hook" },      // подтягивает к себе под дробь
  smoker: { name: TEXT.campaign["ENEMY_TYPES.smoker.name"], hull: "medium", weapon: "bouncer", module: "smoke" },          // прячется в завесе
  jammer: { name: TEXT.campaign["ENEMY_TYPES.jammer.name"], hull: "medium", weapon: "tesla", module: "emp" },            // глушит модули и дронов
  engineer: { name: TEXT.campaign["ENEMY_TYPES.engineer.name"], hull: "medium", weapon: "smoke", module: "turret" },         // ставит турель
  bastion: { name: TEXT.campaign["ENEMY_TYPES.bastion.name"], hull: "heavy", weapon: "railgun", module: "anchor" },         // встаёт на якорь и бьёт издалека
  berserk: { name: TEXT.campaign["ENEMY_TYPES.berserk.name"], hull: "heavy", weapon: "tweens", module: "overdrive" },     // форсаж: двойной темп огня
  gorn: { name: TEXT.cast.gorn, hull: "heavy", weapon: "smoke", health: 120, radius: 72, palette: 4, gorn: true },
  sboy: { name: TEXT.cast.sboy, hull: "heavy", weapon: "smoke", health: 220, radius: 60, palette: 4, sboy: true }, // босс DLC «Сбой» (js/sboy.js)
  // DLC «Защитница Пустошей»: вожак налётчиков (сцена «Ущелье» уровня «Одна») — рывками уходит из-под огня
  jackal: { name: TEXT["wastes-1"]["gorge.jackal"], hull: "medium", weapon: "scatter", module: "dash", palette: 5 },
  // «Матка роя» (уровень «Ночь дронов»): та же «Метель» — висит над мачтой, зовёт дронов; words — её реплики
  swarmMother: { name: TEXT["world:wastes"]["foe.mother"], hull: "heavy", weapon: "smoke", health: 60, radius: 46, palette: 4, queen: true,
    words: { swarm: TEXT["world:wastes"]["foe.mother.swarm"], storm: TEXT["world:wastes"]["foe.mother.storm"], call: TEXT["world:wastes"]["foe.mother.call"] } },
  hedgehog: { name: TEXT["world:wastes"]["foe.hedgehog"], hull: "heavy", weapon: "scatter", health: 24, radius: 30, module: "shield", palette: 4 }, // «Ёж»: тяжёлый со щитом
  shepherd: { name: TEXT["world:wastes"]["foe.shepherd"], hull: "heavy", weapon: "mender", health: 40, radius: 32, module: "shield", palette: 4 }, // «Пастух»: чинит своих
  // Бронепоезд (js/wastes.js, цель train): паровоз и вагоны с пушками — турели, которые везут по рельсам
  loco: { name: TEXT["world:wastes"]["foe.loco"], hull: "heavy", weapon: "smoke", health: 50, radius: 40, palette: 4, turret: true },
  trainGun: { name: TEXT["world:wastes"]["foe.car"], hull: "heavy", weapon: "smoke", health: 7, radius: 30, palette: 5, turret: true },
  trainMortar: { name: TEXT["world:wastes"]["foe.mortarCar"], hull: "heavy", weapon: "mortar", health: 7, radius: 30, palette: 5, turret: true },
  // «Бархан» (финал DLC, цель barkhan): корпус под бронёй и две гусеницы
  barkhan: { name: TEXT["world:wastes"]["foe.barkhan"], hull: "heavy", weapon: "smoke", health: 200, radius: 66, palette: 4 },
  barkhanTrack: { name: TEXT["world:wastes"]["foe.track"], hull: "heavy", weapon: "smoke", health: 30, radius: 34, palette: 4 },
  rammer: { name: TEXT.campaign["ENEMY_TYPES.rammer.name"], hull: "heavy", weapon: "scatter", health: 7, speed: 95, rammer: true } // целится и разгоняется
};

// --- Состав врагов по сложности (идея автора, 23.12.2026) ---
// Чем выше сложность, тем больше лёгких и сверхлёгких танков: прочности у них меньше, но попасть труднее, и бьют они с
// ходу. У «Новичков» наоборот — машины потяжелее и неповоротливее. share — какая доля таких врагов меняется (по
// счётчику, поровну на всю миссию), to — на кого, по очереди. Число врагов в миссии не меняется.
const LINEUP = {
  easy: {
    runner: { share: 1, to: ["trooper"] },
    wasp: { share: 1, to: ["trooper"] },
    bomber: { share: 1, to: ["shotgun"] },
    lancer: { share: 1, to: ["sniper"] },
    trickster: { share: 1, to: ["tesla"] },
    scout: { share: 0.6, to: ["trooper"] },
    ricochet: { share: 0.5, to: ["trooper"] },
    jumper: { share: 0.5, to: ["trooper"] }
  },
  normal: {
    trooper: { share: 0.25, to: ["scout", "ricochet", "scout", "jumper"] },
    scout: { share: 0.2, to: ["runner", "wasp"] }
  },
  hard: {
    trooper: { share: 0.65, to: ["ricochet", "wasp", "runner", "lancer", "jumper"] },
    scout: { share: 0.5, to: ["runner", "wasp"] },
    shotgun: { share: 0.6, to: ["bomber"] },
    tesla: { share: 0.5, to: ["trickster"] },
    sniper: { share: 0.4, to: ["lancer"] },
    heavy: { share: 0.35, to: ["lancer", "ricochet"] }
  }
};
const MAX_WASPS = 3; // «Оводов» (сверхлёгкий с ракетами) в бою сразу — не больше: от стаи ракет не уйти

// Кем выйдет враг на этой сложности. Не меняем: охрану колонн (follow), копии и миражи, врагов с именем и тех, на кого
// завязана сцена (exact), цели охот («сбей громил») и DLC «Защитница Пустошей» (ждёт плана автора)
function lineupType(spec) {
  const mission = game.mission;
  const rule = (LINEUP[game.settings.difficulty] || LINEUP.normal)[spec.type];
  if (!rule || spec.exact || spec.follow || spec.disguise || spec.mirage || spec.name || mission.def.world === "wastes") return spec.type;
  const plain = spec.type === "scout" || spec.type === "trooper"; // таких много, замену охота засчитает
  if (!plain && (mission.def.side || []).some((quest) => quest.enemies && quest.enemies.includes(spec.type))) return spec.type;
  const count = mission.lineup || (mission.lineup = { due: {}, used: 0 });
  const due = (count.due[spec.type] ?? 0.5) + rule.share;
  count.due[spec.type] = due >= 1 ? due - 1 : due;
  if (due < 1) return spec.type;
  const pick = () => rule.to[count.used++ % rule.to.length];
  const type = pick();
  if (type !== "wasp" || rule.to.length < 2) return type;
  return game.actors.filter((actor) => actor.alive && !actor.dormant && actor.enemyType === "wasp").length < MAX_WASPS ? type : pick();
}

// --- Прогресс: лучшие звёзды за миссию ---
export function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {};
  } catch (error) {
    return {};
  }
}

export function saveStars(missionId, stars) {
  const progress = loadProgress();
  progress[missionId] = Math.max(progress[missionId] || 0, stars);
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch (error) {
    // Без хранилища прогресс живёт до перезагрузки страницы.
  }
}

// ?unlock=all в адресе открывает все миссии всех миров (для проверки уровней). Звёзды не меняет и не сохраняется:
// без параметра всё снова по прогрессу.
const UNLOCK_ALL = typeof location !== "undefined" && new URLSearchParams(location.search).get("unlock") === "all";

// Модули-награды: открываются первой победой в миссии. Пока не открыт — в меню с замком (бот может носить любой).
// На полигоне (range.js) пробовать можно всё.
export const MODULE_REWARDS = { jump: { mission: "glitch-7", text: TEXT.campaign["MODULE_REWARDS.jump.text"] } };

export function moduleLocked(id, progress = loadProgress()) {
  const reward = MODULE_REWARDS[id];
  if (!reward || UNLOCK_ALL) return false;
  return !(progress[reward.mission] > 0);
}

// Цепочка миссии: основная кампания или своё DLC (открывается с первой миссии, не ждёт основную).
function chainOf(missionId) {
  const mission = MISSION_BY_ID[missionId];
  return mission ? MISSIONS.filter((candidate) => candidate.chain === mission.chain) : [];
}

export function isMissionUnlocked(missionId, progress = loadProgress()) {
  if (UNLOCK_ALL && MISSION_BY_ID[missionId]) return true;
  const chain = chainOf(missionId);
  const index = chain.findIndex((mission) => mission.id === missionId);
  // Первая миссия цепочки открыта сразу, если миру не нужна чужая победа (requires: DLC «Сбой» ждёт «Горна»).
  if (index === 0) return !chain[0].requires || (progress[chain[0].requires] || 0) > 0;
  return index > 0 && (progress[chain[index - 1].id] || 0) > 0;
}

export function nextMissionId(missionId) {
  const chain = chainOf(missionId);
  const index = chain.findIndex((mission) => mission.id === missionId);
  return index >= 0 && index < chain.length - 1 ? chain[index + 1].id : null;
}

export function starLabels(def) {
  // Свои условия всех трёх звёзд (снежки: доиграть, тройка, первое место)
  if (def.starLabels) return def.starLabels;
  const third = def.star3.type === "time"
    ? TEXT.campaign["starLabels.1"](formatClock(def.star3.value))
    : def.star3.label;
  return [TEXT.campaign["starLabels[0]"], TEXT.campaign["starLabels[1]"], third];
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

// --- Запуск миссии ---
let enemyCounter = 0;

// --- Сцены ---
// Миссия может быть цепочкой сцен (def.scenes, новый финал «Завода»): у каждой сцены своя карта, вид, старт отряда,
// цель, волны, реплики, доп. задания и находка; остальное (жизни, звёзды, название) — от миссии.
// Цель сцены выполнена — управление блокируется, экран затухает, строится следующая сцена. Проигрыш — повтор
// с начала текущей сцены: время, сбитые враги и доп. задания прошлых сцен сохраняются (контрольная точка).
function sceneDef(base, index) {
  if (!base.scenes) return base;
  const at = Math.max(0, Math.min(base.scenes.length - 1, index || 0));
  return {
    ...base, allies: [], messages: [], side: [], relic: null, respawn: null, bossMusic: false,
    ...base.scenes[at], id: base.id, scenes: base.scenes, sceneIndex: at, lastScene: at === base.scenes.length - 1
  };
}

// Что переходит из сцены в сцену
function emptyCarry() {
  return { time: 0, kills: 0, killsByType: {}, deaths: 0, side: [], relic: null, perks: [] };
}

// Награды доп. заданий, которые остаются до конца миссии из сцен (perks): запасной танк, быстрый ремонт, дроны.
// Остальные (ослабить гарнизон, сорвать волну, союзник, разведка) действуют только в своей сцене.
const CARRY_REWARDS = {
  life: true, regen: true, strike: true,
  droneMedic: "medic", droneGunner: "gunner", droneScout: "scout", droneInterceptor: "interceptor", droneShield: "shield"
};

function scenePerks(mission) {
  const earned = mission.side.filter((quest) => !quest.relic && quest.done).flatMap((quest) => rewardsOf(quest.spec));
  return [...(mission.carry.perks || []), ...earned.filter((reward) => CARRY_REWARDS[reward])];
}

function applyPerks(mission, perks) {
  for (const reward of perks) {
    if (reward === "life") {
      mission.lives += 1;
      mission.maxLives += 1;
    } else if (reward === "regen") {
      mission.fastRegen = true;
    } else if (reward === "strike") {
      grantStrike(mission); // награда мира (worldquests.js): огневая поддержка с начала миссии и в каждой сцене
    } else if (CARRY_REWARDS[reward]) {
      grantHelpDrone(mission, CARRY_REWARDS[reward]);
    }
  }
}

// Находка лежит в одной из сцен: найденная — остаётся найденной, ненайденная — видна в итогах, пока не нашли
function mergeRelic(earlier, current) {
  if (current && (current.found || !earlier)) return current;
  return earlier;
}

function sceneCarry(mission) {
  const humans = game.actors.filter((actor) => actor.human);
  return {
    time: mission.baseTime + mission.time,
    kills: mission.kills,
    killsByType: { ...mission.killsByType },
    deaths: mission.carry.deaths + humans.reduce((sum, actor) => sum + (actor.deaths || 0), 0),
    side: [...mission.carry.side, ...sideResults(mission)],
    relic: mergeRelic(mission.carry.relic, relicResult(mission)),
    perks: scenePerks(mission),
    // Боссы сценами (js/boss-common.js): ослабленный приём босса и спасённые союзники — для следующих сцен
    bossDisarm: mission.bossDisarm || null,
    allies: [...(mission.carry.allies || []), ...mission.side.filter((quest) => quest.done && quest.spec.type === "rescue").map((quest) => quest.spec)]
  };
}

// Контрольная точка: сцена, на которой проиграли. «Ещё раз» (main.js) взводит её перед новым стартом —
// иначе миссия, выбранная в меню, начинается с первой сцены.
let checkpoint = null;
let resumeArmed = false;
export function armCheckpoint() {
  resumeArmed = true;
}
export function clearCheckpoint() {
  checkpoint = null;
  resumeArmed = false;
}

// Хост: цель сцены выполнена — затухание, потом следующая сцена (switchScene, после шага боя)
function startSceneTransition(reason) {
  const mission = game.mission;
  // talk — разговор между сценами (def.talk): окно диалога на тёмном экране, следующая сцена — когда он кончился
  mission.transition = { timer: 0, color: mission.def.fadeOut || "black", next: mission.def.sceneIndex + 1, talk: mission.def.talk || null, talkState: null };
  game.controlsLocked = true;
  if (!mission.def.quietEnd) playSound("pointCaptured");
  if (reason) announce(reason);
}

function updateSceneFade(dt, mission) {
  if (mission.transition) {
    mission.transition.timer += dt;
    game.fade = { alpha: Math.min(1, mission.transition.timer / SCENE_FADE_OUT), color: mission.transition.color };
  } else if (game.fade) {
    game.fade.alpha -= dt / SCENE_FADE_IN;
    if (game.fade.alpha <= 0) {
      game.fade = null;
      game.controlsLocked = false;
    }
  }
}

// Строим новую сцену вне слоёв карты (inLayer подменяет стены) — из checkVictory, в конце шага боя
function switchScene() {
  const mission = game.mission;
  const transition = mission && mission.transition;
  if (!transition || transition.timer < SCENE_FADE_OUT + SCENE_HOLD) return;
  if (transition.talk && transition.talkState !== "done") {
    if (!transition.talkState) {
      // Окно диалога — у хоста и у гостей (событие sceneTalk); пропустить может каждый у себя, сцену меняет хост
      transition.talkState = "playing";
      recordEvent(["sceneTalk", transition.talk.lines, transition.talk.music]);
      playCutscene(transition.talk.lines, () => {
        transition.talkState = "done";
      }, transition.talk.music || "sad");
    }
    return;
  }
  startMission(game.settings, mission.def.id, transition.next, sceneCarry(mission));
  game.fade = { alpha: 1, color: transition.color };
  game.controlsLocked = true;
}

// Гость: хост перешёл на другую сцену (номер — в снимке) — строим её карту сами, танки придут снимками
export function enterSceneGuest(index) {
  if (!game.mission) return;
  closeCutscene(); // разговор между сценами: хост уже пошёл дальше
  startMission(game.settings, game.mission.def.id, index, null);
}

export function startMission(settings, missionId, sceneIndex = null, carry = null) {
  if (sceneIndex === null) {
    const resume = resumeArmed && checkpoint && checkpoint.id === missionId ? checkpoint : null;
    resumeArmed = false;
    sceneIndex = resume ? resume.index : 0;
    carry = resume ? resume.carry : null;
  }
  const def = sceneDef(missionForBattle(MISSION_BY_ID[missionId] || MISSIONS[0]), sceneIndex);
  // Миссия начинается (не следующая сцена) — с наградами за выполненные задания мира
  carry = carry || { ...emptyCarry(), perks: worldPerks(WORLDS.find((world) => world.id === def.world)) };
  resetGameState();
  resetStrike();
  enemyCounter = 0;
  const map = def.map;
  game.settings = settings;
  game.map = map;
  resetPresses(map);
  resetTeleports(map);
  resetPistons(map);
  clearPistonSlams(map);
  resetHooks(map);
  resetGlitchTiles();
  if (map.flippable) map.side = false; // арена босса «Сбой» начинает сверху
  game.usedBases = [];
  game.teams = [
    { index: 0, name: TEXT.campaign["startMission[0].name"], palette: PALETTE[0] },
    { index: 1, name: TEXT.campaign["startMission[1].name"], palette: PALETTE[1] }
  ];
  game.scores = [0, 0];
  game.obstacles = [
    ...map.walls.map((wall) => ({ ...wall })),
    // Своя прочность — у бочек с топливом (UPDATE.md, U1); у остальных укрытий — общая
    // unbreakable — укрытие не ломается (карусель «Ярмарки», Y3)
    ...map.covers.map((cover, index) => ({ ...cover, id: "cover-" + index, health: cover.health ?? COVER_MAX_HEALTH, destructible: !cover.unbreakable }))
  ];
  markBreakables(game.obstacles, map); // дома, деревья и ящики ломаются (js/breakables.js)
  game.obstacleVersion += 1;

  const party = partyOf(settings);
  const mission = {
    def,
    party,
    partyScale: party.scale,
    time: 0, // с начала сцены (волны и реплики считают от него); всё время миссии — baseTime + time
    baseTime: carry.time,
    carry, // что пришло из прошлых сцен (контрольная точка для «Ещё раз»)
    sceneIndex: def.sceneIndex ?? null,
    transition: null,
    // Жизни общие на отряд: за каждого живого друга — ещё две.
    lives: def.lives + 2 * party.friends,
    maxLives: def.lives + 2 * party.friends,
    kills: carry.kills,
    respawn: def.respawn || [def.start],
    waves: def.waves.map((wave, index) => ({ ...wave, index, started: false, count: 0, nextAt: null, delayLeft: null })),
    events: new Set(),
    messages: (def.messages || []).map((message) => ({ ...message, shown: false })),
    ending: null,
    finished: false,
    stormOn: false,
    objective: null,
    objectiveActor: null,
    side: [],
    killsByType: { ...carry.killsByType },
    baseZones: [],
    bossDisarm: carry.bossDisarm || null
  };
  game.mission = mission;
  game.modeDef = buildModeDef(def);
  game.scrollX = null;
  game.split = Boolean(def.split); // сцена с разделённым экраном (туннель финала «Завода»)
  game.ambientShake = def.ambientShake || 0; // камера всё время немного трясётся (цех поршней)
  game.alarm = Boolean(def.alarm); // тревога на всю сцену: сирена, красный свет, приглушённый свет
  game.factoryHum = Boolean(def.factoryHum); // звуки цеха, пока нет тревоги (сцена с крюками)

  // pilot — миссия за другого героя (Гайка в «Памяти»): свой танк, имя и цвет вместо выбранных в меню.
  // squadPalette — цвет игрока и друзей (в DLC «Защитница Пустошей» — как у Сойки)
  // loadout — общая пушка и модуль у всех (снежки: у всех Smoke, модулей нет), корпус — свой
  const pilot = def.pilot;
  const player = createActor({
    id: "player", name: pilot ? pilot.name : settings.name, isBot: false, team: 0, paletteIndex: pilot ? pilot.palette ?? 0 : def.squadPalette ?? 0,
    hullId: pilot ? pilot.hull : settings.hull, weaponId: pilot ? pilot.weapon : loadoutWeapon(def, settings.weapon),
    moduleId: pilot ? pilot.module : loadoutModule(def, settings.module), difficulty: settings.difficulty, botIndex: 0
  });
  player.human = true;
  game.player = player;
  game.actors.push(player);
  placeAt(player, def.start.x, def.start.y);
  // «Искра» — позывной игрока в сюжете, ботам его не даём.
  const names = BOT_NAMES.filter((name) => name !== CAST.iskra).sort(() => Math.random() - 0.5);
  // companion — герой, который едет с игроком в каждой сцене (Сойка в DLC «Защитница Пустошей»): встаёт рядом со стартом
  const allies = [...(def.companion ? [{ ...def.companion, x: def.start.x + 80, y: def.start.y + 60 }] : []), ...(def.allies || [])];
  allies.forEach((ally, index) => {
    const actor = createActor({
      id: "ally-" + index, name: ally.name || names[index], isBot: true, team: 0, paletteIndex: ally.palette ?? 0,
      hullId: ally.hull, weaponId: ally.weapon, moduleId: ally.module, difficulty: "normal", botIndex: index + 1
    });
    game.actors.push(actor);
    placeAt(actor, ally.x, ally.y);
    if (ally.cloak) actor.cloakAlly = true; // «Чёрные» Колибри: вдали от отряда — в невидимости (js/wastes.js)
  });
  // Напарники из отряда встают рядом с игроком.
  const friendNames = names.slice(allies.length);
  for (let index = 0; index < party.bots; index += 1) {
    const [hullId, weaponId, moduleId] = PARTY_LOADOUTS[index % PARTY_LOADOUTS.length];
    const actor = createActor({
      id: "party-" + index, name: friendNames[index] || TEXT.campaign["startMission.name"](index), isBot: true, team: 0, paletteIndex: def.squadPalette ?? 0,
      // общая пушка миссии (def.loadout, «Крестовик») — и у ботов отряда
      hullId, weaponId: loadoutWeapon(def, weaponId), moduleId: loadoutModule(def, moduleId), difficulty: "hard", botIndex: allies.length + index + 1
    });
    actor.party = true;
    game.actors.push(actor);
    const angle = Math.PI * (0.5 + index * 0.6);
    placeAt(actor, def.start.x + Math.cos(angle) * 90, def.start.y + Math.sin(angle) * 90);
  }
  // Живые друзья из сетевой комнаты и игроки у этого экрана: их танками управляют их пульты.
  if (settings.locals === undefined) settings.locals = couchHumans();
  [...settings.locals, ...(settings.netHumans || [])].forEach((human, index) => spawnRemoteAlly(human, index));
  game.locals = game.actors.filter((actor) => actor.local);

  mission.objective = OBJECTIVES[def.objective.type](def.objective, mission);
  mission.side = createSideQuests(mission, SIDE_API);
  applyPerks(mission, carry.perks || []);
  // Спасённые в прошлых сценах едут и в эту (def.bringAllies)
  if (def.bringAllies) (carry.allies || []).forEach((ally, index) => spawnSideAlly({ ...ally, x: def.start.x + 70 + index * 60, y: def.start.y + 50 }));
  mission.baseZones = game.zones.slice();
  game.sideItems = [...(mission.objective.items ? mission.objective.items() : []), ...sideItems(mission)];
  stageWaves(mission);
  createPickups();
  startTutorial(missionId, settings);
  game.timeLeft = Infinity;
  game.phase = "running";
  renderScoreboard();
  setStatus("");
  updateHud();
}

// Общая пушка и модуль миссии (def.loadout) — или выбранные в меню
const loadoutWeapon = (def, weapon) => (def.loadout && def.loadout.weapon) || weapon;
const loadoutModule = (def, module) => (def.loadout && "module" in def.loadout ? def.loadout.module : module);

// Танк живого друга в кампании (в начале миссии или если друг вошёл посреди боя).
export function spawnRemoteAlly(human, index = 0) {
  const def = game.mission.def;
  const actor = createActor({
    id: human.local ? "local-" + human.local : "net-" + human.id + (human.sub ? "-" + human.sub : ""), name: human.name, isBot: false, team: 0, paletteIndex: def.squadPalette ?? 0,
    hullId: human.hull || "medium", weaponId: loadoutWeapon(def, human.weapon || "smoke"), moduleId: loadoutModule(def, human.module),
    difficulty: game.settings.difficulty, botIndex: 0
  });
  markHuman(actor, human);
  game.actors.push(actor);
  const spot = game.mission.respawn[0] || game.mission.def.start;
  const angle = Math.PI * (1.3 + index * 0.7);
  placeAt(actor, spot.x + Math.cos(angle) * 110, spot.y + Math.sin(angle) * 110);
  return actor;
}

// Подбитый союзник из доп. задания: после спасения едет с отрядом как обычный бот.
function spawnSideAlly(spec) {
  const actor = createActor({
    id: "side-" + spec.id, name: spec.name, isBot: true, team: 0, paletteIndex: spec.palette ?? 0,
    hullId: spec.hull || "medium", weaponId: spec.weapon || "smoke", moduleId: spec.module, difficulty: "hard", botIndex: 7
  });
  game.actors.push(actor);
  placeAt(actor, spec.x, spec.y);
  actor.invulnerable = 1.5;
  if (spec.cloak) actor.cloakAlly = true;
  return actor;
}

// Цели DLC «Защитница Пустошей» (js/wastes.js)
const WASTES_API = {
  spawn: (spec) => spawnEnemy(spec),
  complete: (reason) => completeMission(reason),
  fail: (reason) => failMission(reason),
  scaled: (health) => scaledHealth(health)
};

// Каркасы миссий (js/frames.js)
const FRAMES_API = {
  complete: (reason) => completeMission(reason),
  scaled: (health) => scaledHealth(health),
  createStructure: (...args) => createStructure(...args),
  createTruck: (spec, id) => createTruck(spec, id),
  updateRepair: (truck, dt) => updateRepair(truck, dt, game.mission),
  fellBlocks: (x, y, radius) => fellBlocks(x, y, radius),
  surfaceAt: (x, y) => surfaceAt(x, y),
  returnFlag: (flag, message) => returnFlagHome(flag, message)
};

// Боссы сценами (js/boss-common.js, boss-forest.js, boss-desert.js, boss-winter.js)
const BOSS_API = {
  complete: (reason) => completeMission(reason),
  scaled: (health) => scaledHealth(health),
  createStructure: (...args) => createStructure(...args),
  spawn: (spec) => spawnEnemy(spec),
  say: (entry) => say(entry),
  plow: (actor, x, y, reach) => plowTrees(actor, x, y, reach),
  disarmed: (attack) => bossDisarmed(attack),
  alive: () => enemiesAlive(),
  tunnels: (spec, mission) => (spec.tunnels ? tunnelsOf(spec, mission) : null)
};

const SIDE_API = {
  spawnEnemy: (spec) => spawnEnemy(spec),
  createStructure: (...args) => createStructure(...args),
  spawnAlly: spawnSideAlly,
  scaledHealth: (health) => scaledHealth(health),
  weakenGarrison: () => weakenGarrison(game.mission),
  disarmBoss: (attack) => disarmBoss(game.mission, attack),
  sabotageWave: () => sabotageWave(game.mission),
  grantStrike: () => grantStrike(game.mission)
};

// --- Награды доп. заданий, меняющие весь уровень ---
const BOSS_TYPES_ALL = ["boss", "fort", "gorn", "sboy", "queen", "sleigh", "swarmMother", "barkhan", "barkhanTrack", "loco"];
const isBossActor = (actor) => BOSS_TYPES_ALL.includes(actor.enemyType);

// Броня меньше: и у тех, кто уже на поле, и у тех, кто появится позже (spawnEnemy)
function shrinkArmor(actor, scale) {
  actor.maxHealth = Math.max(1, actor.maxHealth * scale);
  actor.health = Math.min(actor.maxHealth, actor.health * scale);
  actor.renderHealth = actor.health;
}

// «weaken»: весь гарнизон (кроме боссов) — минус четверть брони
function weakenGarrison(mission) {
  if (mission.weaken) return;
  mission.weaken = WEAKEN_SCALE;
  for (const actor of game.actors) {
    if (actor.team === 1 && actor.alive && actor.enemyType && !isBossActor(actor)) shrinkArmor(actor, WEAKEN_SCALE);
  }
}

// «bossDisarm»: у босса уровня (уже вышел или ещё выйдет) пропадает одна атака до конца миссии.
// attack — какая (spec.disarm задания). У трёх первых боссов приём не пропадает, а слабеет (и в следующих сценах боя —
// js/boss-*.js): ram — таран Дредноута медленнее и без мин, ring — в кольце «Наковальни» вдвое меньше снарядов,
// drones — «Метель» зовёт вдвое меньше дронов. Пропадают: whistle — гудок и разгон «Бубенчика», slag — кольца шлака «Горна» (js/gorn.js). Вместо неё босс берёт
// одну из оставшихся атак.
function disarmBoss(mission, attack) {
  mission.bossDisarm = attack;
}

export function bossDisarmed(attack) {
  return Boolean(game.mission && game.mission.bossDisarm === attack);
}

// «sabotage»: одна волна врага не придёт. Сначала — повторяющиеся подкрепления (больше не приходят),
// иначе — самая большая из ещё не начавшихся (не ворота, не босс). Сообщения и чекпоинты волны остаются.
// Возвращает, сколько машин не придёт (0 — срывать нечего).
function sabotageWave(mission) {
  const usable = (wave) => wave.enemies.length && !wave.gate && !wave.unlock && !wave.enemies.some((spec) => BOSS_TYPES_ALL.includes(spec.type));
  const repeating = mission.waves.find((wave) => wave.every && usable(wave) && !(wave.limit && wave.count >= wave.limit));
  if (repeating) {
    const runs = repeating.limit ? repeating.limit - repeating.count : 1;
    const count = Math.max(1, runs) * repeating.enemies.length;
    if (repeating.started) repeating.limit = repeating.count; // следующие заходы не придут
    else repeating.enemies = []; // ещё не начиналась — не придёт совсем
    return count;
  }
  const pending = mission.waves.filter((wave) => !wave.started && usable(wave))
    .sort((a, b) => b.enemies.length - a.enemies.length)[0];
  if (!pending) return 0;
  // Ждавшие этой волны на месте (stageWaves) уезжают с поля; сбитые заранее — не в счёт
  const staged = pending.staged || [];
  const count = pending.enemies.filter((spec, index) => !staged[index] || staged[index].alive).length;
  const leaving = new Set(staged.filter(Boolean));
  game.actors = game.actors.filter((actor) => !leaving.has(actor));
  pending.staged = null;
  pending.enemies = [];
  return count;
}

function buildModeDef(def) {
  return {
    id: "campaign",
    label: def.title,
    description: def.brief,
    teamBased: true,
    scoreLimit: Infinity,
    timeLimit: Infinity,
    scoreUnit: "",
    dropFlagOnHit: false,
    usesGuardian: false,
    usesPickups: true,
    quietKills: true,
    setup() {},
    update: updateMission,
    checkVictory: switchScene,
    filterControls(actors) {
      const objective = game.mission.objective;
      if (objective.filterControls) objective.filterControls(actors);
    },
    onActorUpdate(actor) {
      const objective = game.mission.objective;
      if (objective.onActorUpdate) objective.onActorUpdate(actor);
    },
    onKill: onMissionKill,
    // Задание может не дать танку погибнуть (снежки — заморозка вместо гибели, combat.js, damageActor)
    onLethal(victim, attacker) {
      const objective = game.mission.objective;
      return Boolean(objective.onLethal && objective.onLethal(victim, attacker));
    },
    respawnTime(actor) {
      if (actor === game.player || actor.human) return PLAYER_RESPAWN;
      if (actor.team === 0 && actor.kind === "tank") return ALLY_RESPAWN;
      return Infinity;
    },
    spawnPoints() {
      return game.mission.respawn;
    },
    botGoal,
    hudChips
  };
}

// Поставить танк в ближайшее свободное место рядом с точкой.
function placeAt(actor, x, y) {
  let spotX = x;
  let spotY = y;
  // Вид сбоку: точка чуть в полу — поднимаем, а не уводим в сторону
  const side = sideAt(x);
  if (side) for (let step = 0; step < 12 && isBlocked(spotX, spotY, actor.radius + 2); step += 1) spotY -= 6;
  for (let ring = 0; ring < 8 && isBlocked(spotX, spotY, actor.radius + 2); ring += 1) {
    const angle = ring * 2.4;
    spotX = x + Math.cos(angle) * (ring + 1) * 30;
    spotY = y + Math.sin(angle) * (ring + 1) * 30;
  }
  actor.x = spotX;
  actor.y = spotY;
  const focus = game.player && game.player !== actor ? game.player : { x: game.map.width / 2, y: game.map.height / 2 };
  const dx = focus.x - actor.x;
  const dy = focus.y - actor.y;
  const length = Math.hypot(dx, dy) || 1;
  actor.aimX = dx / length;
  actor.aimY = dy / length;
  actor.hullAngle = Math.atan2(actor.aimY, actor.aimX);
  actor.hullTarget = actor.hullAngle;
  actor.renderX = actor.x;
  actor.renderY = actor.y;
  if (side) settleOnGround(actor); // встать на полку или пол под точкой
}

// --- Враги ---
function spawnEnemy(spec) {
  const typeId = lineupType(spec);
  const type = ENEMY_TYPES[typeId] || ENEMY_TYPES.trooper;
  enemyCounter += 1;
  // disguise — ложная копия (босс «Сбой»): имя, цвет и танк как у игрока
  const disguise = spec.disguise;
  const actor = createActor({
    id: "enemy-" + enemyCounter, name: disguise ? disguise.name : type.name, isBot: true, team: 1,
    paletteIndex: disguise ? disguise.palette : type.palette ?? 1,
    hullId: disguise ? disguise.hull : type.hull, weaponId: disguise ? disguise.weapon : type.weapon,
    moduleId: type.module, difficulty: game.settings.difficulty, botIndex: enemyCounter
  });
  if (disguise) actor.maxHealth = actor.health = actor.renderHealth = 1.5;
  actor.disposable = true;
  actor.enemyType = typeId;
  // Кем он был до замены (VARIETY в missions.js и LINEUP) — охотам засчитывается и за них
  actor.plannedType = spec.type;
  actor.countsAs = [...new Set([typeId, spec.type, spec.as])].filter(Boolean);
  const scale = game.mission.partyScale; // от сложности прочность не зависит (js/config.js, DIFFICULTY)
  if (type.health || scale !== 1 || spec.healthScale) {
    actor.maxHealth = Math.max(1, Math.round((type.health || actor.maxHealth) * scale * (spec.healthScale || 1)));
    actor.health = actor.maxHealth;
    actor.renderHealth = actor.health;
  }
  if (type.radius) {
    actor.radius = type.radius;
    actor.scale = type.radius / 20;
  }
  // DLC «Защитница Пустошей»: своё имя (spec.name) и мираж (spec.mirage — исчезает от первого попадания, его
  // выстрелы не ранят: combat.js, damageMultiplier)
  if (spec.name) actor.name = spec.name;
  if (spec.mirage) {
    actor.mirage = true;
    actor.maxHealth = actor.health = actor.renderHealth = 1;
  }
  // Награда доп. задания «weaken»: гарнизон ослаблен (появившиеся позже — тоже; боссы — нет)
  if (game.mission.weaken && !BOSS_TYPES_ALL.includes(spec.type)) shrinkArmor(actor, game.mission.weaken);
  if (type.speed !== undefined) actor.baseSpeed = type.speed;
  if (type.turret) {
    actor.kind = type.snowman ? "snowman" : "turret";
    actor.baseSpeed = 0;
    actor.immovable = true;
  }
  actor.order = { type: spec.order || (type.turret ? "guard" : "hunt"), post: { x: spec.x, y: spec.y }, radius: spec.radius || 520 };
  if (type.fort) setupFort(actor, spec);
  if (type.mainGun) setupMainGun(actor, spec);
  if (type.gorn) setupGorn(actor, spec, { spawn: spawnEnemy, target: bossTarget, alive: enemiesAlive });
  if (type.sboy) setupSboy(actor, spec, { spawn: spawnEnemy, target: bossTarget, alive: enemiesAlive, ally: spawnSideAlly });
  if (type.drone) setupDrone(actor, spec);
  if (type.rollLog) setupRollLog(actor);
  if (type.cactus) Object.assign(actor, { kind: type.cactus, immovable: true, noRegen: true, controller: standStill });
  if (type.queen) setupQueen(actor);
  if (type.words) actor.words = type.words;
  if (type.sleigh) setupSleigh(actor, spec);
  if (type.wagon) setupWagon(actor, spec);
  if (type.pass) setupPassFoe(actor, spec, type.pass);
  if (type.depotLoco) Object.assign(actor, { kind: "sleigh", immovable: true, noRegen: true, baseSpeed: 0, domed: true, watching: true, swarmed: true, controller: standStill });
  if (type.boiler) Object.assign(actor, { kind: "boiler", immovable: true, noRegen: true, baseSpeed: 0, controller: standStill });
  if (spec.follow) actor.order = { type: "follow", follow: spec.follow, post: { x: spec.x, y: spec.y }, radius: 420 };
  // Только смотрит (зал «Горна»): стоит, башней следит за ближним из отряда, не стреляет; боты отряда его не трогают
  if (spec.watch) Object.assign(actor, { watching: true, controller: watchSquad });
  if (type.repairer) setupRepairer(actor);
  if (type.rammer) setupRammer(actor);
  if (type.boss) {
    actor.kind = "boss";
    actor.immovable = true;
    actor.noRegen = true;
    actor.controller = bossController;
    actor.bossState = { mode: "advance", timer: 3, shots: 0, shotTimer: 0, chargeX: 1, chargeY: 0, hit: new Set(), summoned: [], cycle: 0 };
    // Пробуждение (L1): Дредноут стоит в лесу у логова (spec.emerge), ревёт мотором и выезжает на x, y, ломая деревья
    if (spec.emerge) Object.assign(actor.bossState, { mode: "emerge", timer: 1.1, emergeTo: { x: spec.x, y: spec.y }, still: 0 });
    game.boss = actor;
  }
  actor.invulnerable = 0.4;
  game.actors.push(actor);
  if (type.fort || type.gorn || type.sboy || type.drone || type.queen || type.sleigh || type.wagon || type.cactus || type.pass || type.depotLoco || type.boiler || type.rollLog || type.mainGun) {
    // Форт стоит ровно там, где задан (его стена уже в препятствиях); дроны и «Метель» летают над всем.
    const at = actor.spawnAt || spec;
    Object.assign(actor, { x: at.x, y: at.y, renderX: at.x, renderY: at.y, aimX: 0, aimY: 1, hullAngle: Math.PI / 2, hullTarget: Math.PI / 2 });
  } else if (spec.under) {
    // Подземелье (N1, «Наковальня»): стоит ровно там, где задан, — в ходах (его стены — свои, js/layers.js)
    Object.assign(actor, { x: spec.x, y: spec.y, renderX: spec.x, renderY: spec.y, layer: UNDER });
  } else if (type.boss && spec.emerge) {
    const angle = Math.atan2(spec.y - spec.emerge.y, spec.x - spec.emerge.x);
    Object.assign(actor, { x: spec.emerge.x, y: spec.emerge.y, renderX: spec.emerge.x, renderY: spec.emerge.y, aimX: Math.cos(angle), aimY: Math.sin(angle), hullAngle: angle, hullTarget: angle });
    shakeScreen(7, spec.emerge);
    playSound("bossWake", spec.emerge);
  } else {
    placeAt(actor, spec.x, spec.y);
  }
  // Вид сбоку: игрок прыгает, а не кружит — враги целятся чуть хуже и стреляют реже, без упреждения
  if (sideAt(actor.x) && actor.ai) {
    actor.ai.aimError += 0.07;
    actor.ai.fireDelay *= 1.35;
    actor.ai.leadShots = false;
  }
  return actor;
}

function enemiesAlive() {
  let count = 0;
  // Охрана доп. заданий не в счёт: её можно не трогать. Ждущие своей волны — тоже (они ещё «впереди»).
  for (const actor of game.actors) if (actor.team === 1 && actor.alive && !actor.side && !actor.dormant) count += 1;
  return count;
}

// --- Враги ждут своей волны на месте ---
// Из ниоткуда появляются только подкрепления с края карты. Остальные машины поздних волн стоят
// на своих местах с начала миссии: их видно, к ним можно подъехать и сбить заранее.
// Пока волна не началась, машина только охраняет точку (dormant); с волной получает свой приказ.
const STAGE_EDGE = 300;        // ближе к краю карты — подкрепление «из-за края», заранее не ставим
const STAGE_RADIUS = 300;      // ждущая машина замечает чужих только в этом радиусе
const STAGE_SKIP = ["boss", "fort", "gorn", "sboy", "queen", "sleigh", "wagon"];

function stageable(spec) {
  const type = ENEMY_TYPES[spec.type] || ENEMY_TYPES.trooper;
  // emerge — вылезает из снега по ходу боя (C4: снеговики у дороги на «Санном пути»), заранее не стоит
  if (STAGE_SKIP.some((flag) => type[flag]) || spec.follow || spec.disguise || spec.queen || spec.emerge) return false;
  const { width, height } = game.map;
  return Math.min(spec.x, spec.y, width - spec.x, height - spec.y) > STAGE_EDGE;
}

function stageWaves(mission) {
  for (const wave of mission.waves) {
    // Сразу начинающиеся волны и повторяющиеся подкрепления — как раньше
    if (wave.every || wave.at === 0 || !wave.enemies.length) continue;
    wave.staged = wave.enemies.map((spec) => {
      if (!stageable(spec)) return null;
      const actor = spawnEnemy(spec);
      actor.dormant = true;
      actor.waitOrder = actor.order;
      actor.order = { type: "guard", post: { x: spec.x, y: spec.y }, radius: STAGE_RADIUS };
      actor.invulnerable = 0;
      return actor;
    });
  }
}

// Волна началась: ждавшая машина получает свой приказ (если её ещё не сбили — она так и остаётся сбитой)
function wakeStaged(actor) {
  actor.dormant = false;
  actor.order = actor.waitOrder;
  delete actor.waitOrder;
  return actor;
}

// --- Волны ---
function waveReady(wave, mission) {
  if (wave.every && wave.started) return mission.time >= wave.nextAt;
  if (wave.at !== undefined) return mission.time >= wave.at;
  if (wave.afterClear) {
    const earlier = mission.waves.slice(0, wave.index);
    return earlier.every((other) => other.started) && enemiesAlive() === 0;
  }
  if (wave.on) return mission.events.has(wave.on);
  // cleared — все машины волн с этой меткой (tag) сбиты (UPDATE.md, U2: турели заставы)
  if (wave.cleared) {
    const group = mission.waves.filter((other) => other.tag === wave.cleared);
    return group.length > 0 && group.every((other) => other.started && (other.actors || []).every((actor) => !actor.alive));
  }
  if (wave.zone) {
    // Участок открывает любой живой игрок отряда (в сети — и гость, уехавший вперёд). Волны считаются на поверхности
    // (js/match.js): участок под землёй (zone.under, N1: пещера под «Наковальней») — по танкам в подземелье
    const { x, y, r } = wave.zone;
    const actors = wave.zone.under ? allOf("actors").filter((actor) => actor.layer === UNDER) : game.actors;
    return actors.some((actor) => actor.human && actor.alive && Math.hypot(actor.x - x, actor.y - y) < r);
  }
  return true;
}

function updateWaves(dt, mission) {
  // Волна с unlock: все её машины сбиты — открываются площадки с этим ключом («8 бит»: дверь комнаты)
  for (const wave of mission.waves) {
    if (!wave.unlock || !wave.started || wave.unlocked || (wave.actors || []).some((actor) => actor.alive)) continue;
    wave.unlocked = true;
    if (unlockTeleports(wave.unlock)) announce(wave.unlockText || TEXT.campaign["updateWaves.1"]);
  }
  for (const wave of mission.waves) {
    if (wave.stopped) continue;
    if (wave.started && !wave.every) continue;
    if (wave.every && wave.limit && wave.count >= wave.limit) continue;
    if (wave.every && mission.objective.done) continue;
    // Начатый отсчёт задержки идёт до конца, даже если игрок уже уехал из участка (UPDATE.md, U4:
    // проскочил Берёзовку быстрее 5 с — подмога всё равно выходит, иначе последняя волна заставы не начиналась)
    // Передышка (I3, северное сияние): волны с врагами ждут, пока она не кончится
    if (mission.calmUntil && mission.time < mission.calmUntil && wave.enemies.length && !wave.started) continue;
    const counting = wave.delay && !wave.started && wave.delayLeft != null;
    if (!counting && !waveReady(wave, mission)) continue;
    // unless — волна не нужна, если событие уже случилось (V1: про козырёк молчим, когда лавина уже сошла)
    if (wave.unless && mission.events.has(wave.unless)) {
      wave.started = true;
      continue;
    }
    if (wave.delay && !wave.started) {
      if (wave.delayLeft === null) wave.delayLeft = wave.delay;
      wave.delayLeft -= dt;
      if (wave.delayLeft > 0) continue;
    }
    wave.started = true;
    wave.count += 1;
    if (wave.every) wave.nextAt = mission.time + wave.every;
    if (wave.checkpoint) mission.respawn = [wave.checkpoint];
    // Повторяющаяся волна (every) с texts — каждый раз своя реплика по кругу (L5: не «Подкрепление врага!» раз за разом)
    if (wave.texts) say({ from: wave.from, text: wave.texts[(wave.count - 1) % wave.texts.length] });
    else if (wave.text) say(wave);
    const staged = wave.count === 1 && wave.staged;
    wave.actors = wave.enemies.map((spec, index) => staged && staged[index] ? wakeStaged(staged[index]) : spawnEnemy(spec));
    // Гарнизон с начала миссии: часть охраны уходит в патруль (js/patrol.js); patrol — свой маршрут (N1: ходы под
    // «Наковальней»: круг вокруг поста там упёрся бы в скалу). Под землёй (under) — только свой маршрут
    if (wave.patrol) makeRoutePatrol(wave.actors, wave.patrol);
    else if (wave.at === 0 && !mission.def.noPatrols && !wave.under) makePatrol(wave.actors);
    // Союзник посреди миссии (Гайка в DLC «Сбой»): появляется вместе с волной
    for (const spec of wave.allies || []) spawnSideAlly(spec);
    runWaveFx(wave, mission);
  }
}

// Сценарные события волны (UPDATE.md, U2) — без урона по отряду:
//   emit — событие миссии (открывает ворота и баррикады с gate.on, запускает волны с on);
//   fx   — список действий: { boom: { x, y, scale } } — взрыв для красоты (hurt: true — бьёт врагов, как бочка);
//          { fire: { x, y, r, time } } — огонь на месте (горящий дом), time — сколько горит (без него — до конца);
//          { look: { x, y, r, time } } — камера на time секунд показывает точку вместе с отрядом (управление не
//          отнимается: отряд остаётся в кадре); solo — только точку, без отряда; lock — и управление отнято на это
//          время (N1: вступление «Наковальни», форт с генераторами);
//          { out: { x, y, r } } — гасит огонь в круге (пожар потушили, U3: Берёзовка);
//          { truck: { route: [{ x, y }, …], speed, label } } — свой грузовик проезжает по маршруту и исчезает в конце
//          (L3: Гайка увозит груз со «Лесопилки»). Неуязвим и на бой не влияет — просто видно, что дело идёт;
//          { train: { x, speed, cars, crossing: { y1, y2 } } } — поезд по путям x с севера на юг, на переезде
//          перекрывает дорогу (P1: станция Сухой Ключ, startTrain в js/combat.js);
//          { storm: { time, blind } } — буря (песчаная, метель или дым — по миру) на time секунд (P2: у блокпоста);
//          blind — в ней турели врага слепнут: видят только вплотную (V2: метель на «Перевале», js/ai.js);
//          { fireworks: { x, y, r, time, stun } } — салют над точкой time секунд (Y2: «Ярмарка»); stun — враги
///          стоят и «смотрят» (оглушены, со звёздочками), пока идёт салют, — и те, кто подъехал во время него;
//          stunRadius — «смотрят» только враги в этом радиусе от x, y (C4: заслон у Ольховки);
//          { deer: { from: { x, y }, to: { x, y }, count, time } } — стадо оленей перебегает из from в to за time
//          секунд (C2: «Санный путь»). Сквозь танки и пули — просто картинка;
//          { hold: { time, chip } } — сани/грузовик стоят time секунд, на табличке — chip (C2: пропускают оленей);
//          { snowPuff: [{ x, y }, …] } — снег взлетает из сугроба (C4: снеговики-турели вылезают у дороги);
//          { sandPuff: [{ x, y }, …] } — то же из песка (W3, «Караван»: засада из-под бархана);
//          { crack: { from: { x, y }, to: { x, y } } } — трещина во льду (I1: «Ледяное озеро», game.iceFx);
//          { sink: { type, after, from, text } } — машина этой волны вида type через after с (как только окажется
//          на льду) проваливается в полынью и тонет без взрыва (I2); from/text — реплика в этот момент;
//          { aurora: { time, calm } } — северное сияние time секунд (I3); calm — столько секунд новые волны ждут;
//          { lights: { x, y, r, garlands } } — в погашенном городе (map.darkTown) загораются фонари и окна волной от
//          x, y в радиусе r (без r — везде); garlands — и гирлянды (S1–S2: «Сочельник»);
//          { dome: true } — купол станции (стена карты kind "dome") раскрывается, из него поднимается «Метель» (L2);
//          { fell: id } — враг валит дерево карты (map.fells) поперёк дороги (B1: «Обоз», fellTree в js/combat.js);
//          грузовик перед завалом стоит, пока его не разобьют (событие fellCleared);
//          { villagers: { menders, wavers, time, heal } } — из дверей menders жители бегут к грузовику и латают его
//          (heal прочности за ремонт), из дверей wavers выходят и машут; time — сколько всё длится (B2: «Обоз»);
//          { cart: id } — вагонетка встаёт в начало пути map.carts (G2: «Рудник Глубокий», placeCart в js/combat.js);
//          { mineCollapse: true } — вход в шахту (map.mine) заваливает (G1); { stopWaves: tag } — волны с этой меткой
//          больше не приходят;
//          { ladle: index } — ковш карты (map.ladles) опрокидывается над шлаком, без урона (F2: «Проходная»);
//          { dronesLost: time } — дроны time секунд без связи: кружат на месте, не нападают (A3: «Антенны «Полюса»»);
//          { lodge: true } — в избе (дом карты с lodge) затопили печь: свет в окнах, дым, свет шире (N1: «Зимовье»);
//          { flare: { x, y, time, from: { x, y } } } — сигнальная ракета взлетает из from и time секунд висит над x, y:
//          ночь почти светлеет (N2, game.flares, render.js);
//          { alarm: true } — тревога в крепости: колокол бьёт, жаровни на стенах разгораются (T1: «Крепость на холме»,
//          map.alarm); { barricade: { id, x, y, w, h, health, event } } — завал из брёвен, который можно расстрелять
//          (T3, placeBarricade в js/combat.js); разбили — событие event;
//          { pressesOff: group } — прессы карты с этой group застывают наверху (P1: «Цех прессов», stopPresses);
//          { hermetic: true } — открываются гермоворота карты (map.hermetic; P3: победа «Цеха прессов»);
//          { shutter: { id, x, y, w, h } } — Кронверк опускает стальной заслон (K2: «Заводоуправление»,
//          dropShutter в js/combat.js); таран, врезавшись, сминает его (событие shutterBroken);
//          { steam: { x, y } } — клуб пара и дыма с шипением (O3: насос оживает с деталью);
//          { oasis: { x, y, r } } — оазис оживает на ступень: в круге r у воды буря не мешает видеть, растёт зелень,
//          насос бьёт фонтаном (O1–O2: «Оазис», game.oasis, stormHere в js/terrain.js).
function runWaveFx(wave, mission) {
  if (wave.emit) mission.events.add(wave.emit);
  for (const fx of wave.fx || []) {
    if (fx.boom) {
      const { x, y, scale = 1 } = fx.boom;
      if (fx.boom.hurt) fuelBlast(x, y, null, scale);
      else {
        explosion(x, y, "#ff8a3d", scale);
        shakeScreen(6 * scale, { x, y });
        playSound("barrelBlast", { x, y });
      }
    }
    if (fx.fire) {
      const { x, y, r = 40, time } = fx.fire;
      game.fires.push({ x, y, r, until: time ? mission.time + time : Infinity });
    }
    if (fx.look) {
      const { x, y, r = 200, time = 2, solo = false, lock = false } = fx.look;
      game.cameraFocus = solo ? { x, y, r, solo: true } : { x, y, r };
      mission.lookUntil = mission.time + time;
      mission.lookLock = lock;
      if (lock) game.controlsLocked = true;
    }
    if (fx.truck) spawnCargoTruck(fx.truck, mission);
    if (fx.train) startTrain(fx.train);
    if (fx.fireworks) {
      const { x, y, r = 240, time = 8, stun = false, stunRadius = 0 } = fx.fireworks;
      mission.show = { x, y, r, stun, stunRadius, until: mission.time + time, next: 0, count: 0 };
    }
    // Ёлка зажигается (Y3, победа на «Ярмарке»): гирлянда горит в полную силу, свет над площадью шире (render.js).
    // Гостю — событием treeLit (netplay.js)
    // Заслон Кронверка (K2): стальная штора падает на въезд — смять её может только таран
    if (fx.shutter) dropShutter(fx.shutter);
    // Арка (W2): ветер валит каменную арку карты — глыбы перекрывают ущелье
    if (fx.arch) dropArch(fx.arch);
    // Дерево поперёк дороги (B1, «Обоз»): враг валит дерево карты (map.fells) — завал, грузовик ждёт
    if (fx.fell) fellTree(fx.fell);
    // Купол станции раскрывается (L2, «Метель»): лепестки расходятся, из шахты поднимается матка
    if (fx.dome && game.domeOpenAt == null) {
      game.domeOpenAt = game.elapsed;
      const dome = game.obstacles.find((obstacle) => obstacle.kind === "dome");
      if (dome) playSound("domeOpen", { x: dome.x + dome.w / 2, y: dome.y + dome.h / 2 });
    }
    // Прессы встали (P1, «Цех прессов»): плиты группы застывают наверху — тягач едет без ожидания
    if (fx.pressesOff) stopPresses(fx.pressesOff);
    // Вагонетка встаёт на рельсы (G2): map.carts
    if (fx.cart) placeCart(fx.cart);
    // Обвал шахты (G1): вход заваливает камнями (map.mine, рисует render.js)
    if (fx.mineCollapse && game.mineCollapsedAt == null) {
      game.mineCollapsedAt = game.elapsed;
      const mine = game.map.mine;
      if (mine) {
        for (let index = 0; index < 4; index += 1) sparks(mine.x + (index - 1.5) * 30, mine.y + 20, "#c9a06a", 18, 260);
        shakeScreen(12, mine);
        playSound("archFall", mine);
      }
    }
    // Шлаковый ковш (F2): опрокидывается над каналом — струя расплава и искры (render.js, drawLadles)
    if (fx.ladle !== undefined && !game.ladlePours.some((pour) => pour.index === fx.ladle)) {
      game.ladlePours.push({ index: fx.ladle, at: game.elapsed });
      const ladle = (game.map.ladles || [])[fx.ladle];
      if (ladle) playSound("ladlePour", ladle);
    }
    // Дроны теряют связь (A3): time секунд кружат на месте и не нападают
    if (fx.dronesLost) game.dronesLostUntil = game.elapsed + fx.dronesLost;
    // Печь в избе (N1): свет в окнах и дым (render.js, drawCabin / nightLights)
    if (fx.lodge && game.lodgeLitAt == null) {
      game.lodgeLitAt = game.elapsed;
      const lodge = game.obstacles.find((obstacle) => obstacle.lodge);
      if (lodge) playSound("stoveLight", { x: lodge.x + lodge.w / 2, y: lodge.y + lodge.h / 2 });
    }
    // Сигнальная ракета (N2): взлетает и висит над поляной — ночь почти светлеет
    if (fx.flare) {
      const { x, y, time = 7, from = { x, y } } = fx.flare;
      game.flares.push({ x, y, time, from, at: game.elapsed });
      playSound("flareLaunch", from);
    }
    // Тревога в крепости (T1): набат, жаровни разгораются по очереди (map.alarm, рисует render.js)
    if (fx.alarm && game.alarmAt == null) {
      game.alarmAt = game.elapsed;
      const bell = game.map.alarm && game.map.alarm.bell;
      if (bell) {
        playSound("alarmBell", bell);
        shakeScreen(3, bell);
      }
    }
    // Завал из брёвен (T3): поперёк моста — разбить или уйти бродом
    if (fx.barricade) placeBarricade(fx.barricade);
    // Волны с этой меткой (tag) больше не приходят: повторяющиеся — с текущего захода, неначатые — совсем (G1)
    if (fx.stopWaves) {
      for (const other of mission.waves) {
        if (other.tag === fx.stopWaves) other.stopped = true;
      }
    }
    // Гермоворота ядра (P3, победа «Цеха прессов»): замок принимает перфокарту, створки расходятся (render-factory.js)
    if (fx.hermetic) {
      game.hermeticAt = game.elapsed;
      const door = game.map.hermetic;
      if (door) playSound("hermeticOpen", { x: door.x, y: door.y + door.h / 2 });
    }
    // Пар (O3): насос «чихает» паром и дымом — деталь встала на место
    if (fx.steam) {
      const { x, y } = fx.steam;
      sparks(x, y, "#f2f4f6", 26, 220);
      sparks(x, y, "#5b5f66", 10, 160);
      playSound("steamHiss", { x, y });
      shakeScreen(3, { x, y });
    }
    // Оазис оживает (O1–O2): ступень за ступенью — шире круг, где буря не мешает видеть, гуще зелень, выше фонтан
    if (fx.oasis) {
      const { x, y, r } = fx.oasis;
      const before = game.oasis;
      game.oasis = { x, y, r, stage: before ? before.stage + 1 : 1, at: game.elapsed, from: before ? before.r : 0 };
      playSound("oasisWater", { x, y });
      sparks(x, y - 150, "#8fd8ff", 24, 260);
    }
    // Огни Звонца (S1–S2, «Сочельник», карта darkTown): Тихон зажигает фонари и окна волной от x, y в радиусе r
    // (без r — весь город); garlands — и гирлянды (победа). game.townLights, рисует render.js; звон — у отряда
    if (fx.lights) {
      const { x, y, r = 0, garlands = false } = fx.lights;
      game.townLights.push({ x, y, r, garlands, at: game.elapsed });
      playSound(garlands ? "bellJingle" : "candleLight", game.player || { x, y });
    }
    if (fx.lightTree) {
      game.treeLitAt = game.elapsed;
      recordEvent(["treeLit"]);
    }
    // Буря по событию (P2): как у босса «Метель» — mission.blizzardUntil, дальше её ведёт updateStorm
    if (fx.storm) {
      mission.blizzardUntil = Math.max(mission.blizzardUntil || 0, mission.time + (fx.storm.time || 20));
      if (fx.storm.blind) mission.stormBlind = true;
    }
    if (fx.deer) {
      const { from, to, count = 5, time = 4 } = fx.deer;
      game.deer.push({ id: "deer-" + mission.time.toFixed(1), x0: from.x, y0: from.y, x1: to.x, y1: to.y, at: game.elapsed, time, count });
    }
    // Снег взлетает (C4): из сугроба вылезает снеговик-турель
    for (const puff of fx.snowPuff || []) {
      sparks(puff.x, puff.y, "#ffffff", 20, 240);
      playSound("snowBurst", puff);
    }
    // Песок взлетает (W3, «Караван»): засада вылезает из-под бархана
    for (const puff of fx.sandPuff || []) {
      sparks(puff.x, puff.y, "#d9b77a", 24, 260);
      sparks(puff.x, puff.y, "#a8834f", 12, 160);
      playSound("smokePuff", puff);
    }
    if (fx.crack) {
      game.iceFx.push({ kind: "crack", x: fx.crack.from.x, y: fx.crack.from.y, x2: fx.crack.to.x, y2: fx.crack.to.y, at: game.elapsed });
      playSound("iceCrack", fx.crack.from);
      playSound("iceCrack", fx.crack.to);
      shakeScreen(3, fx.crack.from);
    }
    if (fx.sink) {
      const victim = (wave.actors || []).find((actor) => actor.alive && actor.enemyType === fx.sink.type);
      if (victim) (mission.sinks ||= []).push({ actor: victim, at: mission.time + (fx.sink.after || 3), say: fx.sink.text ? { from: fx.sink.from, text: fx.sink.text } : null });
    }
    if (fx.aurora) {
      const { time = 12, calm = 10 } = fx.aurora;
      game.aurora = { at: game.elapsed, time };
      mission.calmUntil = Math.max(mission.calmUntil || 0, mission.time + calm);
      playSound("aurora", game.player || { x: 0, y: 0 });
    }
    // Жители (B2, Сосновка): из домов выходят люди — машущие стоят у дверей, ремонтники бегут к грузовику и латают
    // его (heal прочности за время ремонта, искры). game.villagers — рисует render.js, гостю — снимок vl
    if (fx.villagers) {
      const { menders = [], wavers = [], time = 6, heal = 0 } = fx.villagers;
      const truck = mission.objectiveActor;
      const x = truck ? Math.round(truck.x) : fx.villagers.x;
      const y = truck ? Math.round(truck.y) : fx.villagers.y;
      game.villagers.push({ at: game.elapsed, x, y, time, menders, wavers });
      if (heal && truck) mission.repair = { from: mission.time + VILLAGER_WALK, to: mission.time + time - VILLAGER_WALK, heal, sparkAt: 0 };
      playSound("villageCheer", { x, y });
    }
    if (fx.hold) mission.truckHold = { until: mission.time + fx.hold.time, chip: fx.hold.chip };
    if (fx.out) {
      const { x, y, r = 80 } = fx.out;
      game.fires = game.fires.filter((fire) => Math.hypot(fire.x - x, fire.y - y) > r);
    }
  }
}

// Грузовик из сценарного события (runWaveFx): едет по точкам маршрута, в конце исчезает
function spawnCargoTruck(spec, mission) {
  const truck = createActor({
    id: "cargo-" + mission.time.toFixed(1), name: spec.label || "", isBot: false, team: 0, paletteIndex: 0,
    hullId: "heavy", weaponId: "smoke", difficulty: "normal", botIndex: 0
  });
  Object.assign(truck, {
    kind: "truck", cargo: true, immovable: true, noRegen: true, radius: 26, scale: 1.3,
    invulnerable: Infinity, baseSpeed: spec.speed || 110, routeIndex: 1
  });
  truck.controller = (actor, dt) => {
    const target = spec.route[actor.routeIndex];
    if (!target) {
      game.actors = game.actors.filter((other) => other !== actor);
      return;
    }
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const distance = Math.hypot(dx, dy);
    const step = actor.baseSpeed * dt;
    if (distance <= step) {
      actor.x = target.x;
      actor.y = target.y;
      actor.routeIndex += 1;
    } else {
      actor.x += dx / distance * step;
      actor.y += dy / distance * step;
    }
    actor.aimX = dx / (distance || 1);
    actor.aimY = dy / (distance || 1);
    actor.hullAngle = Math.atan2(actor.aimY, actor.aimX);
  };
  game.actors.push(truck);
  placeAt(truck, spec.route[0].x, spec.route[0].y);
}

/// Полынья (I2): машина из sink — как только она на льду и время пришло — ломает лёд и тонет SINK_TIME секунд
// (стоит, не стреляет), потом исчезает без взрыва. Полынья (game.iceFx, kind "hole") рисуется render.js и у гостя
const SINK_TIME = 1.4;
function updateSinks(mission) {
  for (const sink of mission.sinks) {
    const actor = sink.actor;
    if (sink.done || !actor.alive) {
      sink.done = true;
      continue;
    }
    if (sink.started) {
      actor.stunTimer = Math.max(actor.stunTimer || 0, 0.5);
      if (mission.time - sink.started >= SINK_TIME) {
        sink.done = true;
        actor.sunk = true;
        killActor(actor, null);
      }
      continue;
    }
    if (mission.time < sink.at || surfaceAt(actor.x, actor.y) !== "ice") continue;
    sink.started = mission.time;
    actor.stunTimer = SINK_TIME + 0.5;
    game.iceFx.push({ kind: "hole", x: actor.x, y: actor.y, r: actor.radius * 1.8, at: game.elapsed, sinkId: actor.netId ?? null, actor });
    playSound("iceCrack", actor);
    playSound("iceSplash", actor);
    sparks(actor.x, actor.y, "#dff3ff", 16, 200);
    if (sink.say) say(sink.say);
  }
  mission.sinks = mission.sinks.filter((sink) => !sink.done);
}

// Салют (runWaveFx, Y2): вспышка каждые 0.35 с в случайной точке над площадью, треск — через одну;
// враги со stun стоят до конца салюта
function updateShow(mission) {
  const show = mission.show;
  if (!show) return;
  if (mission.time >= show.until) {
    for (const actor of game.actors) if (actor.showStunned) {
      actor.showStunned = false;
      actor.stunned = false;
    }
    mission.show = null;
    return;
  }
  if (show.stun) {
    for (const actor of game.actors) {
      if (!actor.alive || actor.team !== 1 || actor.side || actor === game.boss || actor.immovable) continue;
      // stunRadius — смотрят только те, кто рядом (C4: салют над Ольховкой); без него — все враги («Ярмарка»)
      if (show.stunRadius && Math.hypot(actor.x - show.x, actor.y - show.y) > show.stunRadius) continue;
      actor.stunTimer = Math.max(actor.stunTimer || 0, show.until - mission.time);
      actor.stunned = true;
      actor.showStunned = true;
    }
  }
  if (mission.time < show.next) return;
  show.next = mission.time + 0.35;
  show.count += 1;
  const angle = Math.random() * Math.PI * 2;
  const distance = Math.sqrt(Math.random()) * show.r;
  const bx = show.x + Math.cos(angle) * distance;
  const by = show.y + Math.sin(angle) * distance;
  const color = FIREWORK_COLORS[show.count % FIREWORK_COLORS.length];
  sparks(bx, by, color, 22, 300);
  sparks(bx, by, "#ffffff", 6, 120);
  if (show.count % 2) playSound("fireworks", { x: bx, y: by });
}

// Огонь гаснет в своё время, взгляд камеры возвращается к отряду (runWaveFx)
function updateWaveFx(mission) {
  updateShow(mission);
  if (mission.sinks && mission.sinks.length) updateSinks(mission);
  if (game.aurora && game.elapsed - game.aurora.at > game.aurora.time) game.aurora = null;
  // Олени убежали: последний (с запаздыванием DEER_STAGGER на каждого) — за time секунд после своего старта
  if (game.deer.length) game.deer = game.deer.filter((herd) => game.elapsed - herd.at < herd.time + herd.count * DEER_STAGGER + 0.5);
  if (game.fires.length) game.fires = game.fires.filter((fire) => fire.until > mission.time);
  if (mission.lookUntil && mission.time >= mission.lookUntil) {
    mission.lookUntil = 0;
    game.cameraFocus = null;
    if (mission.lookLock) game.controlsLocked = false;
    mission.lookLock = false;
  }
}

function pendingEnemies(mission) {
  let count = 0;
  for (const wave of mission.waves) {
    // Сбитые до начала своей волны уже не придут
    if (!wave.started && !wave.every) count += wave.enemies.filter((spec, index) => !wave.staged || !wave.staged[index] || wave.staged[index].alive).length;
  }
  return count;
}

// Цель сцены выполнена: если у неё есть продолжение (spec.then) — сразу начинается следующая цель в той же
// сцене (туннель → бой на площадке), иначе сцена или миссия завершена.
function finishObjective(spec, mission, reason) {
  if (spec.then) {
    mission.objective = OBJECTIVES[spec.then.type](spec.then, mission);
    return;
  }
  completeMission(reason || "");
}

// --- Цели миссий ---
const OBJECTIVES = {
  // Пройти комнаты («8 бит»): комнаты — острова карты (map.islands, по порядку), двери между ними — площадки-телепорты,
  // запертые до зачистки комнаты (волны с unlock). Выход в последней комнате открыт, когда сбиты волны gate.
  rooms(spec, mission) {
    const exit = spec.exit;
    const rooms = game.map.islands || [];
    const gates = () => mission.waves.filter((wave) => wave.gate);
    const open = () => gates().every((wave) => wave.started && (wave.actors || []).every((actor) => !actor.alive));
    game.zones = [{ x: exit.x, y: exit.y, r: exit.r, color: "#7dffcf", label: TEXT.campaign["rooms.rooms[0].label"] }];
    let announced = false;
    return {
      update() {
        if (this.done) return;
        const ready = open();
        if (ready && !announced && gates().length) {
          announced = true;
          announce(spec.opened || TEXT.campaign["update.update"]);
        }
        const arrived = game.actors.some((actor) => actor.human && actor.alive && Math.hypot(actor.x - exit.x, actor.y - exit.y) < exit.r);
        if (ready && arrived) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#2"]);
        }
      },
      chips() {
        const player = game.player;
        const room = player ? rooms.findIndex((rect) => player.x >= rect.x && player.x <= rect.x + rect.w && player.y >= rect.y && player.y <= rect.y + rect.h) : -1;
        return [
          { text: TEXT.campaign["chips.chips[0].text"](Math.max(1, room + 1), rooms.length), color: "#7dffcf" },
          ...(gates().length && !open() && room === rooms.length - 1 ? [{ text: TEXT.campaign["chips.chips[1][0].text"], color: "#ff6ad5" }] : [])
        ];
      },
      markers() {
        return [{ x: exit.x, y: exit.y, color: "#7dffcf", label: "★" }];
      }
    };
  },

  // Починить машины («Память», играем за Гайку): у каждой машины полоса ремонта — чинят ремонтным лучом (свой танк
  // с пушкой mender). Враги машины не ломают. Починил — открываются площадки-телепорты с lock = id машины и
  // случается событие "mend:id" (для волн с on). Все починены и сбиты волны gate — открыт выход, доехать до него.
  mend(spec, mission) {
    const machines = spec.machines.map((machine) => {
      const actor = createStructure("memory", { ...machine, health: machine.health || 8 }, 0, "memory-" + machine.id);
      Object.assign(actor, { health: 0.5, renderHealth: 0.5, invulnerable: Infinity, machineId: machine.id, fixedText: machine.fixed });
      return actor;
    });
    const exit = spec.exit;
    const gates = () => mission.waves.filter((wave) => wave.gate);
    const open = () => machines.every((machine) => machine.fixed) &&
      gates().every((wave) => wave.started && (wave.actors || []).every((actor) => !actor.alive));
    let announced = false;
    return {
      update() {
        if (this.done) return;
        for (const machine of machines) {
          if (machine.fixed || machine.health < machine.maxHealth - 0.01) continue;
          machine.fixed = true;
          pickupBurst(machine.x, machine.y, "#7dffcf");
          playSound("pickup", machine);
          const opened = unlockTeleports(machine.machineId);
          announce(machine.fixedText || TEXT.campaign["update.update#3"](machine.name, opened ? TEXT.campaign["update.update#21"] : "!"));
          mission.events.add("mend:" + machine.machineId);
        }
        const ready = open();
        if (ready && !announced) {
          announced = true;
          announce(spec.opened || TEXT.campaign["update.update#4"]);
        }
        const arrived = game.actors.some((actor) => actor.human && actor.alive && Math.hypot(actor.x - exit.x, actor.y - exit.y) < exit.r);
        if (ready && arrived) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#5"]);
        }
      },
      chips() {
        const fixed = machines.filter((machine) => machine.fixed).length;
        return [
          { text: TEXT.campaign["chips.chips[0].text#2"](fixed, machines.length), color: "#7dffcf" },
          ...(fixed === machines.length && !open() ? [{ text: TEXT.campaign["chips.chips[1][0].text#2"], color: "#ff6ad5" }] : [])
        ];
      },
      markers() {
        const list = machines.filter((machine) => !machine.fixed).map((machine) => ({ x: machine.x, y: machine.y, color: "#ffcf6a", label: "🔧" }));
        if (machines.every((machine) => machine.fixed)) list.push({ x: exit.x, y: exit.y, color: "#7dffcf", label: "★" });
        return list;
      }
    };
  },

  // Бегущий экран («Конвейер»): завеса сбоя ползёт слева направо со скоростью scroll.speed. Кто из отряда отстал —
  // получает урон и его толкает вперёд; враги за завесой стираются; напарники-боты перескакивают к игрокам.
  // Добраться до выхода (если есть волны gate — после того, как их сбили). Погиб — завеса откатывается к точке возрождения.
  run(spec, mission) {
    const exit = spec.exit;
    const scroll = { speed: 60, delay: 6, damage: 1.2, stop: exit.x - 700, ...spec.scroll };
    const start = mission.def.start.x;
    const gates = () => mission.waves.filter((wave) => wave.gate);
    const open = () => gates().every((wave) => wave.started && (wave.actors || []).every((actor) => !actor.alive));
    game.zones = [{ x: exit.x, y: exit.y, r: exit.r, color: "#7dffcf", label: TEXT.campaign["run.run[0].label"] }];
    game.scrollX = start - 600;
    let announced = false;
    const humans = () => game.actors.filter((actor) => actor.human);
    return {
      update(dt) {
        if (this.done) return;
        const people = humans();
        // Возродился — завеса отступает, чтобы не стереть его сразу
        for (const actor of people) {
          if (!actor.alive) actor.runDown = true;
          else if (actor.runDown) {
            actor.runDown = false;
            game.scrollX = Math.min(game.scrollX, actor.x - 520);
          }
        }
        if (mission.time > scroll.delay && people.some((actor) => actor.alive)) {
          game.scrollX = Math.min(scroll.stop, game.scrollX + scroll.speed * dt);
        }
        const line = game.scrollX;
        const lead = people.filter((actor) => actor.alive).sort((a, b) => b.x - a.x)[0];
        for (const actor of game.actors) {
          if (!actor.alive || actor.x > line + (actor.radius || 0) * 0.5) continue;
          if (actor.human) {
            damageActor(actor, scroll.damage * dt, null, null, 0, true);
            if (actor.alive) moveBody(actor, 1, 0, 140 * dt);
          } else if (actor.team === 0 && actor.kind === "tank" && lead) {
            placeAt(actor, lead.x - 60, lead.y - 20);
            actor.fallVel = 0;
          } else if (actor.team === 1 && actor.x < line - 40 && actor !== game.boss) {
            damageActor(actor, 999, null, null, 0, true);
          }
        }
        const opened = open();
        if (opened && !announced && gates().length) {
          announced = true;
          announce(spec.opened || TEXT.campaign["update.update#6"]);
        }
        // Выход — портал во всю высоту: хватит доехать до него по x (хоть по полу, хоть по полке)
        const arrived = people.some((actor) => actor.alive && actor.x > exit.x - exit.r);
        if (arrived && opened) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#7"]);
        }
      },
      chips() {
        const front = Math.max(...humans().map((actor) => actor.x), start);
        const progress = Math.round(Math.max(0, Math.min(1, (front - start) / Math.max(1, exit.x - start))) * 100);
        const player = game.player;
        const close = player && player.alive && game.scrollX != null && player.x - game.scrollX < 260;
        return [
          { text: TEXT.campaign["chips.chips[0].text#3"](progress), color: "#7dffcf" },
          ...(close ? [{ text: TEXT.campaign["chips.chips[1][0].text#3"], color: "#ff6ad5" }] : []),
          ...(gates().length && !open() ? [{ text: TEXT.campaign["chips.chips[2][0].text"], color: "#ff6ad5" }] : [])
        ];
      },
      markers() {
        return [{ x: exit.x, y: exit.y, color: "#7dffcf", label: "★" }];
      }
    };
  },

  // Подъезд к боссу (финал «Завода», зал «Горна»): кто-то из игроков въехал в круг spec.zone — управление
  // блокируется, реплика spec.lockText (от spec.from); через spec.dropAt с под танками отряда проваливается пол
  // (game.floorDrop), ещё через spec.fallTime с — цель сцены выполнена (затухание, следующая сцена).
  approach(spec, mission) {
    const zone = spec.zone;
    const dropAt = spec.dropAt ?? 2.2;
    const fallTime = spec.fallTime ?? 1.8;
    let lockedAt = null;
    game.zones = [{ x: zone.x, y: zone.y, r: zone.r, color: GOAL_COLOR, label: spec.label }];
    return {
      update() {
        if (this.done) return;
        if (lockedAt === null) {
          const arrived = game.actors.some((actor) => actor.human && actor.alive && Math.hypot(actor.x - zone.x, actor.y - zone.y) < zone.r);
          if (!arrived) return;
          lockedAt = mission.time;
          game.controlsLocked = true;
          // Кат-сцена: враги замирают на месте (без звёздочек), чтобы не съезжаться к неуязвимому отряду
          for (const actor of game.actors) if (actor.team === 1 && actor.alive) actor.stunTimer = dropAt + fallTime + 1;
          // У «Горна» музыка обрывается
          if (spec.musicOff) game.musicOff = true;
          // Камера отъезжает, чтобы в кадре были и отряд, и босс
          if (spec.look) game.cameraFocus = { x: spec.look.x, y: spec.look.y, r: spec.look.r || 0 };
          say({ from: spec.from, text: spec.lockText, urgent: true });
          shakeScreen(6, game.player || zone);
          return;
        }
        const since = mission.time - lockedAt;
        if (!game.floorDrop && since >= dropAt) {
          const squad = game.actors.filter((actor) => actor.team === 0 && actor.kind === "tank" && actor.alive);
          // Напарники-боты тоже стоят и падают вместе с игроками
          for (const actor of squad) if (!actor.human) actor.stunTimer = 30;
          game.floorDrop = { t: 0, holes: squad.map((actor) => [Math.round(actor.x), Math.round(actor.y)]) };
          shakeScreen(14, game.player || zone);
          playSound("explosion");
        }
        if (game.floorDrop) game.floorDrop.t = since - dropAt;
        if (since >= dropAt + fallTime) {
          this.done = true;
          finishObjective(spec, mission, spec.victory);
        }
      },
      chips() {
        return [{ text: spec.chip, color: GOAL_COLOR }];
      },
      markers() {
        return lockedAt === null ? [{ x: zone.x, y: zone.y, color: GOAL_COLOR, label: "▶", goal: true }] : [];
      }
    };
  },

  // Площадь (новый финал «Рождества», сцена 1): мирный «Бубенчик» катается по кольцу вокруг ёлки. Отряд подбил
  // первый вагон (паровоз не пробить, вагоны — можно; боты отряда их не трогают) — управление заблокировано, охрана замирает, «Бубенчик» объявляет новый маршрут
  // (spec.rerouteText) и уходит с кольца по съезду (spec.exit: at — вершина кольца, path — путь в горы), сносит
  // ворота (событие spec.gateEvent — ворота карты с этим on), камера держит в кадре и его, и отряд. Ушёл за ворота —
  // реплика spec.chaseLine, через spec.endDelay с цель сцены выполнена (затухание, следующая сцена — погоня).
  bellDepart(spec, mission) {
    const sleigh = () => game.actors.find((actor) => actor.kind === "sleigh");
    const wagons = () => sleigh()?.bossState.wagons || [];
    let lockedAt = null;
    let gateAt = null;
    let chasedAt = null;
    return {
      update() {
        if (this.done) return;
        const loco = sleigh();
        if (lockedAt === null) {
          const broken = wagons().some((wagon) => !wagon.alive);
          if (!broken || !loco) return;
          lockedAt = mission.time;
          game.controlsLocked = true;
          // Охрана замирает до конца сцены; сани и вагоны едут дальше (у них свой ход)
          for (const actor of game.actors) {
            if (actor.team === 1 && actor.alive && actor.kind !== "sleigh" && actor.kind !== "wagon") actor.stunTimer = 60;
          }
          for (const actor of game.actors) if (actor.team === 0 && actor.isBot && actor.alive) actor.stunTimer = 60;
          Object.assign(loco.bossState, { mode: "leave", exit: spec.exit, speed: CALM_SPEED });
          say({ text: spec.rerouteText, urgent: true });
          playSound("railCharge", loco);
          shakeScreen(6, loco);
          return;
        }
        // Камера только на санях (отряд стоит у ёлки, его в кадр не берём), после ворот — держим ворота
        const gate = spec.gate;
        const focus = gateAt === null && loco ? loco : gate;
        game.cameraFocus = { x: focus.x, y: focus.y, r: 300, solo: true };
        if (gateAt === null && loco && loco.y < gate.y + 60 && Math.abs(loco.x - gate.x) < 200) {
          gateAt = mission.time;
          mission.events.add(spec.gateEvent);
          explosion(gate.x, gate.y, "#ffb347", 1.3);
          sparks(gate.x, gate.y, "#a0683a", 18, 320);
          sparks(gate.x, gate.y, "#ffd15f", 10, 260);
          shakeScreen(12, gate);
          playSound("explosion", gate);
        }
        if (gateAt !== null && chasedAt === null && mission.time - gateAt >= (spec.chaseDelay ?? 1.6)) {
          chasedAt = mission.time;
          say({ ...spec.chaseLine, urgent: true });
        }
        if (chasedAt !== null && mission.time - chasedAt >= (spec.endDelay ?? 2.5)) {
          this.done = true;
          finishObjective(spec, mission, spec.victory);
        }
      },
      chips() {
        return lockedAt === null ? [{ text: spec.chip, color: GOAL_COLOR }] : [];
      },
      // Метки на вагонах, пока ни один не подбит
      markers() {
        if (lockedAt !== null) return [];
        return wagons().filter((wagon) => wagon.alive).map((wagon) => ({ x: wagon.x, y: wagon.y - 50, color: GOAL_COLOR, label: "✖" }));
      }
    };
  },

  // Перевал (новый финал «Рождества», сцена 2): погоня на санях «Снегирь» — js/pass.js
  bellPass(spec, mission) {
    return bellPass(spec, mission, {
      spawnEnemy,
      say,
      finish: (reason) => finishObjective(spec, mission, reason)
    });
  },

  // Депо (новый финал «Рождества», сцена 3): поворотный круг и стрелки — js/depot.js
  bellDepot(spec, mission) {
    return bellDepot(spec, mission, {
      spawnEnemy,
      say,
      finish: (reason) => finishObjective(spec, mission, reason)
    });
  },

  // Котёл (новый финал «Рождества», сцена 4): последняя цель, пар, снеговики, угасание — js/boiler.js
  bellBoiler(spec, mission) {
    return bellBoiler(spec, mission, {
      spawnEnemy,
      say,
      complete: (reason) => completeMission(reason || "")
    });
  },

  // Погоня (финал «Завода», туннель): сверху вниз ползёт стена с измельчителем (game.scrollY — её нижний край).
  // Кого догнала — получает урон и его толкает вниз; враги за стеной стираются; напарники-боты перескакивают к игрокам.
  // Все живые игроки внизу (y > spec.exit.y) — экран снова общий (game.split). Стена доходит до конца туннеля
  // (scroll.stop) и встаёт, измельчитель крутится ещё spec.spinDown с и резко замирает, реплика spec.stopText —
  // через spec.endDelay с цель сцены выполнена.
  chase(spec, mission) {
    const scroll = { speed: 95, delay: 4, damage: 1.5, ...spec.scroll };
    const exitY = spec.exit.y;
    const start = mission.def.start.y;
    game.scrollY = start - 420;
    game.grinderSpin = 1;
    const humans = () => game.actors.filter((actor) => actor.human);
    let stoppedAt = null;
    let quietAt = null;
    let merged = false;
    let rush = false; // все встретились внизу, а стена далеко — она быстро доезжает до конца туннеля
    return {
      update(dt) {
        if (this.done) return;
        const people = humans();
        // Возродился — стена отступает, чтобы не задавить его сразу
        for (const actor of people) {
          if (!actor.alive) actor.runDown = true;
          else if (actor.runDown) {
            actor.runDown = false;
            if (stoppedAt === null) game.scrollY = Math.min(game.scrollY, actor.y - 360);
          }
        }
        const alive = people.filter((actor) => actor.alive);
        const lead = alive.slice().sort((a, b) => b.y - a.y)[0];
        if (lead) mission.respawn = [{ x: lead.x, y: lead.y }];
        if (stoppedAt === null) {
          const speed = rush ? Math.max(scroll.speed, 1600) : scroll.speed;
          if (mission.time > scroll.delay && alive.length) game.scrollY = Math.min(scroll.stop, game.scrollY + speed * dt);
          if (game.scrollY >= scroll.stop) {
            stoppedAt = mission.time;
            shakeScreen(10, game.player || lead);
          }
        }
        const line = game.scrollY;
        for (const actor of game.actors) {
          if (!actor.alive || actor.y - (actor.radius || 0) > line) continue;
          if (actor.human) {
            if (quietAt === null) damageActor(actor, scroll.damage * dt, null, null, 0, true);
            if (actor.alive) moveBody(actor, 0, 1, 170 * dt);
          } else if (actor.team === 0 && actor.kind === "tank") {
            // Напарников стена толкает, как игроков, но без урона; застрял далеко позади — переносим к игрокам.
            // (Переносить при каждом касании нельзя: бот едет обратно к игроку, его снова переносит —
            // и так каждый кадр, с новым поиском пути: игра тормозила.)
            moveBody(actor, 0, 1, 170 * dt);
            if (lead && actor.y < line - 160) placeAt(actor, lead.x + 60, lead.y + 40);
          } else if (actor.team === 1 && actor !== game.boss) {
            damageActor(actor, 999, null, null, 0, true);
          }
        }
        if (!merged && alive.length && alive.every((actor) => actor.y > exitY)) {
          merged = true;
          game.split = false;
          if (spec.mergeText) say({ from: spec.mergeFrom, text: spec.mergeText });
          const nearest = Math.min(...alive.map((actor) => actor.y));
          if (nearest - game.scrollY > (spec.rushGap ?? 450)) rush = true;
        }
        if (stoppedAt !== null && merged && quietAt === null && mission.time - stoppedAt >= (spec.spinDown ?? 3)) {
          quietAt = mission.time;
          game.grinderSpin = 0;
          shakeScreen(8, game.player || lead);
          playSound("pressSlam");
          if (spec.stopText) say({ from: spec.from, text: spec.stopText, urgent: true });
        }
        if (quietAt !== null && mission.time - quietAt >= (spec.endDelay ?? 2.5)) {
          this.done = true;
          finishObjective(spec, mission, spec.victory);
        }
      },
      chips() {
        const front = Math.max(start, ...humans().map((actor) => actor.y));
        const progress = Math.round(Math.max(0, Math.min(1, (front - start) / Math.max(1, exitY - start))) * 100);
        const player = game.player;
        const close = quietAt === null && player && player.alive && game.scrollY != null && player.y - game.scrollY < 240;
        return [
          { text: TEXT.campaign["chase.progress"](progress), color: "#7dffcf" },
          ...(close ? [{ text: TEXT.campaign["chase.close"], color: "#ff5a4f" }] : [])
        ];
      },
      markers() {
        return merged ? [] : [{ x: game.map.width / 2, y: exitY + 200, color: "#7dffcf", label: "▼", goal: true }];
      }
    };
  },

  // Ядро «Горна», фаза 1 (финал «Завода», площадка под туннелем): волны spec.waves одна за другой — следующая,
  // когда сбита предыдущая, через spec.gap с. wave.shake — камера трясётся, пока волна жива; wave.lasers — «Горн»
  // бьёт лазерами сверху по меткам у игроков (метка → spec.laserWarn с → луч). Перед волной с wave.stun Гайка
  // ставит всем игрокам общий модуль «Оглушение» (MODULES.groupStun): он срабатывает, когда нажали все живые
  // игроки, или через spec.stunWait с после первого нажатия. Тогда все враги оглушены (не ездят и не стреляют),
  // лазеры стихают, появляется консоль (spec.console). Консоль сбита — цель выполнена.
  gornCore(spec, mission) {
    const laserWarn = spec.laserWarn ?? 1.1;
    const state = { index: -1, next: spec.firstDelay ?? 2, actors: [], shakeAt: 0, laserAt: 0, stun: null, stunned: false, console: null };
    if (spec.respawn) mission.respawn = spec.respawn;
    game.lasers = [];
    const humans = () => game.actors.filter((actor) => actor.human && actor.alive);
    // «Оглушение» сначала заряжается (значок заполняется spec.stunCharge с); зарядилось — управление на миг
    // блокируется, Гайка говорит применить его всем, блокировка снимается — теперь нажатия считаются
    const stunCharge = spec.stunCharge ?? MODULES.groupStun.cooldown;
    const startStun = (line) => {
      say({ ...line, urgent: true });
      state.stun = { pressed: new Set(), firstAt: null, readyAt: mission.time + stunCharge, ready: false, lockUntil: null };
      for (const actor of game.actors) {
        if (!actor.human) continue;
        actor.savedModule = actor.moduleId;
        actor.moduleId = "groupStun";
        actor.moduleCooldown = stunCharge;
      }
    };
    const updateCharge = () => {
      const stun = state.stun;
      if (!stun.ready && mission.time >= stun.readyAt) {
        stun.ready = true;
        // Зарядилось — игра на паузе (game.worldHold, match.js), пока Гайка говорит; потом нажатия считаются.
        // Блок управления на это время — чтобы у гостей их танки тоже стояли
        game.worldHold = spec.stunLock ?? 2.5;
        stun.lockUntil = mission.time + 0.01; // снимается в первом же кадре после паузы
        game.controlsLocked = true;
        for (const actor of game.actors) if (actor.human) actor.moduleCooldown = 0;
        playSound("pointCaptured");
        say({ ...spec.stunReady, urgent: true });
      }
      if (stun.lockUntil !== null && mission.time >= stun.lockUntil) {
        stun.lockUntil = null;
        game.controlsLocked = false;
      }
    };
    const startWave = (index) => {
      state.index = index;
      const wave = spec.waves[index];
      if (wave.stun) startStun(wave.stun);
      if (wave.text) say(wave);
      state.actors = wave.enemies.map((enemy) => spawnEnemy(enemy));
    };
    const dropLaser = () => {
      const targets = humans();
      if (!targets.length) return;
      const target = targets[Math.floor(Math.random() * targets.length)];
      const angle = Math.random() * Math.PI * 2;
      const offset = Math.random() * 70;
      game.lasers.push({ x: target.x + Math.cos(angle) * offset, y: target.y + Math.sin(angle) * offset, r: 70, warn: laserWarn, life: 0.35 });
    };
    const updateLasers = (dt) => {
      for (const laser of game.lasers) {
        if (laser.warn > 0) {
          laser.warn -= dt;
          if (laser.warn > 0) continue;
          laser.warn = 0;
          explosion(laser.x, laser.y, "#ff5a4f", 0.9);
          shakeScreen(6, laser);
          for (const actor of game.actors) {
            if (actor.alive && actor.team === 0 && actor.kind === "tank" && Math.hypot(actor.x - laser.x, actor.y - laser.y) < laser.r + actor.radius) {
              damageActor(actor, spec.laserDamage ?? 2, null, null, 0, false);
            }
          }
        } else laser.life -= dt;
      }
      game.lasers = game.lasers.filter((laser) => laser.warn > 0 || laser.life > 0);
    };
    const triggerStun = () => {
      state.stun = null;
      state.stunned = true;
      game.lasers = [];
      for (const actor of game.actors) {
        if (actor.team === 1 && actor.alive) {
          actor.stunTimer = Infinity;
          actor.stunned = true;
        }
        if (actor.human) {
          actor.moduleId = actor.savedModule ?? actor.moduleId;
          actor.moduleCooldown = 0;
        }
      }
      shakeScreen(12, game.player || spec.console);
      // Сирена глохнет, красный свет гаснет, от каждого игрока расходится синяя волна
      game.alarm = false;
      playSound("stunBlast");
      for (const actor of humans()) stunWave(actor.x, actor.y);
      state.console = createStructure("console", spec.console, 1, "core-console");
      state.console.structure = true;
      say({ ...spec.consoleLine, urgent: true });
    };
    return {
      update(dt) {
        if (this.done) return;
        updateLasers(dt);
        if (state.stunned) return;
        const wave = spec.waves[state.index];
        const cleared = state.index < 0 || state.actors.every((actor) => !actor.alive);
        if (wave && wave.shake && !cleared && mission.time >= state.shakeAt) {
          state.shakeAt = mission.time + 0.7;
          shakeScreen(5, game.player || state.actors[0]);
        }
        if (wave && wave.lasers && mission.time >= state.laserAt) {
          state.laserAt = mission.time + (spec.laserEvery ?? 1.4);
          dropLaser();
        }
        if (state.stun) {
          updateCharge();
          if (!state.stun.ready || state.stun.lockUntil !== null) return;
          const alive = humans();
          const all = alive.length > 0 && alive.every((actor) => state.stun.pressed.has(actor.id));
          const timedOut = state.stun.firstAt !== null && mission.time - state.stun.firstAt >= (spec.stunWait ?? 15);
          if (all || timedOut) triggerStun();
          return;
        }
        if (cleared && state.index < spec.waves.length - 1) {
          state.next -= dt;
          if (state.next <= 0) {
            startWave(state.index + 1);
            state.next = spec.gap ?? 3;
          }
        }
      },
      // «Оглушение»: нажатие модуля засчитываем здесь, сам модуль у танка не срабатывает
      filterControls(actors) {
        if (!state.stun) return;
        for (const actor of actors) {
          if (!actor.human || !actor.controls.module || actor.moduleId !== "groupStun") continue;
          actor.controls.module = false;
          if (!state.stun.ready || state.stun.lockUntil !== null || state.stun.pressed.has(actor.id)) continue;
          state.stun.pressed.add(actor.id);
          if (state.stun.firstAt === null) state.stun.firstAt = mission.time;
          playSound("teslaFizzle", actor);
          const total = humans().length;
          if (state.stun.pressed.size < total) announce(TEXT.campaign["core.stunWait"](state.stun.pressed.size, total));
        }
      },
      onKill(victim) {
        if (victim !== state.console || this.done) return;
        this.done = true;
        finishObjective(spec, mission, spec.victory);
      },
      chips() {
        if (state.console) return [{ text: TEXT.campaign["core.console"], color: "#ff5a4f" }];
        if (state.stun && !state.stun.ready) {
          return [{ text: TEXT.campaign["core.charging"](Math.ceil(state.stun.readyAt - mission.time)), color: "#9fdcff" }];
        }
        if (state.stun) {
          const total = humans().length;
          const pressed = state.stun.pressed.size;
          return [{ text: pressed ? TEXT.campaign["core.stun"](pressed, total) : TEXT.campaign["core.stunHint"], color: "#9fdcff" }];
        }
        if (state.index < 0) return [];
        const left = state.actors.filter((actor) => actor.alive).length;
        return [{ text: TEXT.campaign["core.wave"](state.index + 1, spec.waves.length, left), color: PALETTE[1].color }];
      },
      markers() {
        if (state.console && state.console.alive) return [{ x: state.console.x, y: state.console.y, color: "#ff5a4f", label: "✖", goal: true }];
        return state.actors.filter((actor) => actor.alive).map((actor) => ({ x: actor.x, y: actor.y, color: actor.palette.color, label: "•" }));
      }
    };
  },

  // Цех поршней (финал «Завода», фаза 2): вид сбоку — поршни (map.pistons), полки, лифты и площадки-телепорты,
  // нападения (волны с raid: true). Пока живо нападение с gravity: true, гравитация каждые spec.flipEvery с
  // переворачивается (за 1.5 с — надпись). Все нападения отбиты — гравитация обычная, событие spec.portalEvent
  // открывает проход (ворота карты с on) в комнату
  // сверху (map.room). Игрок вошёл в комнату — появляется консоль (spec.console). Сбили — управление блокируется,
  // время замедляется (game.timeScale = spec.slowMo), стены комнаты трогаются с места (game.closingWalls, полностью
  // сошлись бы за spec.closeTime с), Гайка кричит Искре держаться — через spec.endAfter с, пока стены почти не
  // сдвинулись, цель сцены выполнена.
  gornPress(spec, mission) {
    const flipEvery = spec.flipEvery ?? 7;
    const room = game.map.room;
    const state = { flipAt: null, portal: false, console: null, closingAt: null };
    game.gravityDir = 1;
    const humans = () => game.actors.filter((actor) => actor.human && actor.alive);
    const raids = () => mission.waves.filter((wave) => wave.raid);
    const flipping = () => mission.waves.filter((wave) => wave.gravity);
    const flip = (dir) => {
      if (game.gravityDir === dir) return;
      game.gravityDir = dir;
      for (const actor of game.actors) {
        actor.grounded = false;
        actor.onLift = null;
      }
      shakeScreen(7, game.player || room);
      playSound("wind");
    };
    return {
      update() {
        if (this.done) return;
        const fighting = flipping().some((wave) => wave.started && (wave.actors || []).some((actor) => actor.alive));
        if (fighting) {
          if (state.flipAt === null) state.flipAt = mission.time + flipEvery;
          const left = state.flipAt - mission.time;
          if (left <= 1.5 && game.gravityWarn === 0) announce(TEXT.campaign["press.flipWarn"]);
          game.gravityWarn = left <= 1.5 ? Math.max(0.01, left) : 0;
          if (left <= 0) {
            flip(-game.gravityDir);
            state.flipAt = mission.time + flipEvery;
            game.gravityWarn = 0;
          }
        } else {
          state.flipAt = null;
          game.gravityWarn = 0;
          flip(1);
        }
        if (!state.portal && raids().every((wave) => wave.started && !(wave.actors || []).some((actor) => actor.alive))) {
          state.portal = true;
          mission.events.add(spec.portalEvent);
          say(spec.portalLine);
        }
        if (state.portal && !state.console && humans().some((actor) => actor.x > room.x1 + 80)) {
          state.console = createStructure("console", spec.console, 1, "press-console");
          state.console.structure = true;
          say({ ...spec.consoleLine, urgent: true });
        }
        if (state.closingAt !== null) {
          // Трогаются медленно и разгоняются (квадрат): сцена кончается раньше, чем стены заметно сойдутся
          const k = Math.min(1, ((mission.time - state.closingAt) / (spec.closeTime ?? 5)) ** 2);
          game.closingWalls = k;
          // Стены толкают танки к середине комнаты
          const gap = (room.x2 - room.x1) * (1 - 0.75 * k);
          const left = (room.x1 + room.x2) / 2 - gap / 2;
          const right = left + gap;
          for (const actor of game.actors) {
            if (!actor.alive || actor.kind !== "tank" || actor.x < room.x1) continue;
            actor.x = Math.max(left + actor.radius, Math.min(right - actor.radius, actor.x));
          }
          if (mission.time - state.closingAt >= (spec.endAfter ?? 1.3)) {
            this.done = true;
            finishObjective(spec, mission, spec.victory);
          }
        }
      },
      onKill(victim) {
        if (victim !== state.console || state.closingAt !== null) return;
        state.closingAt = mission.time;
        game.controlsLocked = true;
        game.timeScale = spec.slowMo ?? 0.35;
        shakeScreen(10, victim);
        playSound("gateOpen", victim);
        say({ ...spec.closeLine, urgent: true });
      },
      chips() {
        if (state.closingAt !== null) return [];
        if (state.console) return [{ text: TEXT.campaign["press.console"], color: "#ff5a4f" }];
        if (state.portal) return [{ text: TEXT.campaign["press.portal"], color: "#7dffcf" }];
        return [{ text: TEXT.campaign["press.run"], color: "#ffd15f" }];
      },
      markers() {
        if (state.console && state.console.alive) return [{ x: state.console.x, y: state.console.y, color: "#ff5a4f", label: "✖", goal: true }];
        if (state.portal) return [{ x: room.x1 + 40, y: spec.portalY, color: "#7dffcf", label: "▶", goal: true }];
        return [];
      }
    };
  },

  // Крюки на ленте (финал «Завода», фаза 2б «Гайка, Ёж и Стриж бегут помочь»). Карта — полосы вида сбоку и две комнаты
  // сверху. По порядку: управление заблокировано (spec.introLock с, реплики по рации) → подъём к подвесной ленте →
  // все игроки наверху (или прошло spec.climbWait с после первого) — линия крюков открывается (game.railsOpen), у игроков
  // модуль «Крюк»; нажал под крюком — висит и едет над цехом сборки (js/hooks.js), манипулятор тянется к танку →
  // площадка → барьер, комната «Гамма» сверху: тревога, нападение, потом Дредноут; сбит — ворота (spec.gamma.gateEvent)
  // → снова подъём и крюки → второй цех сверху: нападение, панель управления; сбита — управление заблокировано,
  // через spec.endDelay с цель сцены выполнена (затухание). Упал в пропасть под лентой — обратно на площадку.
  gornHooks(spec, mission) {
    const rails = game.map.rails || [];
    const state = {
      stage: "intro", ride: 0, arrivedAt: null, lockUntil: spec.introLock ?? 0, presses: new Map(), landed: new Set(),
      raid: [], bosses: null, console: null, endAt: null, fellWarned: false
    };
    const humans = () => game.actors.filter((actor) => actor.human && actor.alive);
    const bots = () => game.actors.filter((actor) => actor.team === 0 && actor.isBot && actor.alive && actor.kind === "tank");
    const ride = () => spec.rides[state.ride];
    const railOf = (entry) => rails[entry.rail];
    if (state.lockUntil > 0) game.controlsLocked = true;
    // Модуль «Крюк»: пока игрок не проехал линию, вместо своего модуля
    const setHook = (actor, on) => {
      if (on && actor.moduleId !== "railHook") {
        actor.hookSaved = actor.moduleId;
        actor.moduleId = "railHook";
        actor.moduleCooldown = 0;
      } else if (!on && actor.moduleId === "railHook") {
        actor.moduleId = actor.hookSaved ?? null;
        actor.moduleCooldown = 0;
      }
    };
    const place = (actor, point) => {
      const x = point.x + (Math.random() * 2 - 1) * 60;
      Object.assign(actor, { x, y: point.y, renderX: x, renderY: point.y, fallVel: 0, grounded: false, onLift: null, rail: null });
      actor.invulnerable = Math.max(actor.invulnerable || 0, 1);
    };
    const openRide = () => {
      const entry = ride();
      game.railsOpen[entry.rail] = true;
      mission.respawn = entry.respawn;
      if (entry.lock) state.lockUntil = mission.time + entry.lock;
      playSound("pointCaptured");
      say({ ...entry.line, urgent: true });
      state.stage = "ride";
      state.rideAt = mission.time;
    };
    // Танки, отставшие от уже пройденной линии (боты), — сразу на площадку за ней
    const catchUp = (index) => {
      const entry = spec.rides[index];
      const rail = railOf(entry);
      for (const actor of bots()) if (!actor.rail && actor.x < rail.drop && actor.x > entry.zone.x1 - 2500) place(actor, entry.land);
    };
    const updateRide = () => {
      const entry = ride();
      const rail = railOf(entry);
      // Нажатия «Крюка» (запоминаем на 0.35 с: можно нажать чуть раньше, чем крюк подъехал)
      for (const [actor, at] of state.presses) {
        if (mission.time - at > 0.35 || !actor.alive || actor.rail) {
          state.presses.delete(actor);
          continue;
        }
        const hook = reachableHook(actor);
        if (!hook) continue;
        attachHook(actor, hook);
        state.presses.delete(actor);
        playSound("hookLatch", actor);
      }
      // Боты цепляются сами, когда стоят у площадки; застрявшие внизу через 6 с — сразу на площадку
      for (const actor of bots()) {
        if (actor.rail || actor.x >= rail.drop || state.landed.has(actor) || actor.landedRail === entry.rail) continue;
        if (mission.time - state.rideAt > 6 && Math.hypot(actor.x - entry.board.x, actor.y - entry.board.y) > 240) place(actor, entry.board);
        if (Math.abs(actor.x - entry.board.x) > 160) continue;
        const hook = reachableHook(actor);
        if (hook) attachHook(actor, hook);
      }
      // Кто проехал линию — на площадке; игрокам возвращаем их модуль
      for (const actor of game.actors) {
        if (!actor.alive || actor.team !== 0 || actor.kind !== "tank") continue;
        if (!actor.rail && !state.landed.has(actor) && (actor.landedRail === entry.rail || actor.x >= rail.drop)) {
          state.landed.add(actor);
          if (actor.human) mission.respawn = entry.landRespawn;
        }
        if (actor.human) setHook(actor, !state.landed.has(actor));
      }
      const alive = humans();
      if (alive.length && alive.every((actor) => state.landed.has(actor))) {
        for (const actor of game.actors) if (actor.human) setHook(actor, false);
        catchUp(state.ride);
        state.landed.clear();
        state.stage = state.ride === 0 ? "gamma" : "workshop";
      }
    };
    // Упал в пропасть под линией — обратно на площадку (уже проехавшие — на площадку за линией)
    const catchFalls = () => {
      spec.rides.forEach((entry, index) => {
        const rail = railOf(entry);
        // Линия уже пройдена отрядом — упавшего ставим на площадку за ней, а не к началу
        const finished = index < state.ride || (index === state.ride && !["intro", "climb", "ride"].includes(state.stage));
        for (const actor of game.actors) {
          if (!actor.alive || actor.team !== 0 || actor.kind !== "tank" || actor.rail || !sideAt(actor.x)) continue;
          if (actor.y < entry.voidY || actor.x < rail.x1 - 200 || actor.x > entry.land.x + 400) continue;
          place(actor, finished || state.landed.has(actor) ? entry.land : entry.board);
          if (actor.human && !state.fellWarned) {
            state.fellWarned = true;
            say(spec.fallLine);
          }
        }
      });
    };
    const raidLeft = () => state.raid.filter((actor) => actor.alive).length;
    return {
      update() {
        if (this.done) return;
        if (state.stage === "end") {
          game.controlsLocked = true;
          if (mission.time >= state.endAt) {
            this.done = true;
            finishObjective(spec, mission, spec.victory);
          }
          return;
        }
        if (state.lockUntil !== null) {
          if (mission.time < state.lockUntil) game.controlsLocked = true;
          else {
            state.lockUntil = null;
            if (!game.fade) game.controlsLocked = false;
          }
        }
        if (state.stage === "intro" && state.lockUntil === null) state.stage = "climb";
        if (state.stage === "climb") {
          const zone = ride().zone;
          const alive = humans();
          const up = alive.filter((actor) => actor.x >= zone.x1 && actor.x <= zone.x2 && actor.y <= zone.y);
          if (up.length && state.arrivedAt === null) state.arrivedAt = mission.time;
          if (alive.length && (up.length === alive.length || (state.arrivedAt !== null && mission.time - state.arrivedAt >= (spec.climbWait ?? 20)))) {
            state.arrivedAt = null;
            openRide();
          }
        }
        if (state.stage === "ride") updateRide();
        catchFalls();
        // Сектор «Гамма»: вошли — тревога и нападение; отбились — Дредноут; сбит — ворота дальше
        const gamma = spec.gamma;
        if (state.stage === "gamma" && humans().some((actor) => actor.x > gamma.x1)) {
          game.alarm = true;
          mission.respawn = gamma.respawn;
          say({ ...gamma.alarmLine, urgent: true });
          state.raid = gamma.raid.map((enemy) => spawnEnemy(enemy));
          state.stage = "gammaRaid";
        }
        if (state.stage === "gammaRaid" && !raidLeft()) {
          state.bosses = gamma.bosses.map((boss) => spawnEnemy(boss));
          shakeScreen(10, state.bosses[0]);
          playSound("gateOpen", state.bosses[0]);
          say({ ...gamma.bossLine, urgent: true });
          state.stage = "gammaBoss";
        }
        // Второй цех: вошли — нападение; отбились — панель управления
        const shop = spec.workshop;
        if (state.stage === "workshop" && humans().some((actor) => actor.x > shop.x1)) {
          mission.respawn = shop.respawn;
          say({ ...shop.raidLine, urgent: true });
          state.raid = shop.raid.map((enemy) => spawnEnemy(enemy));
          state.stage = "workshopRaid";
        }
        if (state.stage === "workshopRaid" && !raidLeft()) {
          state.console = createStructure("console", shop.console, 1, "hooks-console");
          state.console.structure = true;
          say({ ...shop.consoleLine, urgent: true });
          state.stage = "panel";
        }
      },
      // «Крюк»: нажатие запоминаем здесь, сам модуль у танка не срабатывает
      filterControls(actors) {
        for (const actor of actors) {
          if (!actor.human || !actor.controls.module || actor.moduleId !== "railHook") continue;
          actor.controls.module = false;
          if (!actor.rail) state.presses.set(actor, mission.time);
        }
      },
      // Боты на линии крюков едут к площадке у ленты (там цепляются сами); проехавшие ждут на площадке за линией,
      // а не догоняют игрока на крюке (иначе их перенесло бы к нему в воздух над пропастью)
      allyGoal(actor) {
        if (state.stage !== "ride" || actor.rail) return null;
        const entry = ride();
        if (state.landed.has(actor) || actor.x >= railOf(entry).drop) return { target: entry.land, escort: true };
        return { target: entry.board, escort: true };
      },
      onKill(victim) {
        // Два Дредноута: полоска сверху — у живого; ворота — когда сбиты оба
        if (state.bosses && state.bosses.includes(victim) && state.stage === "gammaBoss") {
          const left = state.bosses.find((boss) => boss.alive);
          if (left) game.boss = left;
        }
        if (state.bosses && state.bosses.includes(victim) && state.stage === "gammaBoss" && state.bosses.every((boss) => !boss.alive)) {
          mission.events.add(spec.gamma.gateEvent);
          mission.respawn = spec.gamma.after;
          say({ ...spec.gamma.openLine, urgent: true });
          state.ride = 1;
          state.stage = "climb";
        }
        if (victim === state.console && state.stage === "panel") {
          state.stage = "end";
          state.endAt = mission.time + (spec.endDelay ?? 1.8);
          game.controlsLocked = true;
          shakeScreen(10, victim);
          say({ ...spec.workshop.doneLine, urgent: true });
        }
      },
      chips() {
        const stage = state.stage;
        if (stage === "intro" || stage === "end") return [];
        if (stage === "climb") return [{ text: TEXT.campaign["hooks.climb"], color: "#ffd15f" }];
        if (stage === "ride") {
          const alive = humans();
          const done = alive.filter((actor) => actor.rail || state.landed.has(actor)).length;
          const text = done === alive.length ? TEXT.campaign["hooks.hold"] : TEXT.campaign["hooks.ride"](done, alive.length);
          return [{ text, color: "#9fdcff" }];
        }
        if (stage === "gamma") return [{ text: TEXT.campaign["hooks.gamma"], color: "#ffd15f" }];
        if (stage === "gammaRaid" || stage === "workshopRaid") return [{ text: TEXT.campaign["hooks.raid"](raidLeft()), color: PALETTE[1].color }];
        if (stage === "gammaBoss") return [{ text: TEXT.campaign["hooks.boss"], color: "#ff5a4f" }];
        if (stage === "workshop") return [{ text: TEXT.campaign["hooks.workshop"], color: "#ffd15f" }];
        if (stage === "panel") return [{ text: TEXT.campaign["hooks.panel"], color: "#ff5a4f" }];
        return [];
      },
      markers() {
        const stage = state.stage;
        if (stage === "climb" || stage === "ride") {
          const board = ride().board;
          return [{ x: board.x, y: board.y - 30, color: "#9fdcff", label: "⚓", goal: true }];
        }
        if (stage === "gamma") return [{ x: spec.gamma.door.x, y: spec.gamma.door.y, color: "#7dffcf", label: "▶", goal: true }];
        if (stage === "workshop") return [{ x: spec.workshop.door.x, y: spec.workshop.door.y, color: "#7dffcf", label: "▶", goal: true }];
        if (stage === "panel" && state.console && state.console.alive) {
          return [{ x: state.console.x, y: state.console.y, color: "#ff5a4f", label: "✖", goal: true }];
        }
        if (stage === "gammaBoss" && state.bosses) {
          return state.bosses.filter((actor) => actor.alive).map((actor) => ({ x: actor.x, y: actor.y, color: "#ff5a4f", label: "☠" }));
        }
        if (stage === "gammaRaid" || stage === "workshopRaid") {
          return state.raid.filter((actor) => actor.alive).map((actor) => ({ x: actor.x, y: actor.y, color: actor.palette.color, label: "•" }));
        }
        return [];
      }
    };
  },

  // Падение в трубу (финал «Завода», фаза 3). Карта — комната сверху (map.room, стены уже сдвинуты) и длинная полоса
  // вида сбоку. По порядку: комната, управление заблокировано, лязг механизмов, «Горн» (spec.lockLine) → пол
  // проваливается (game.floorDrop) → затухание в чёрный → отряд висит в трубе (game.hold, game.pipe): двигаться
  // нельзя, только башня — волны дронов снизу (spec.pipe.waves) → труба уходит вверх, танки зависают в воздухе
  // и падают на площадку → платформер: слева идёт волна (game.scrollX, бьёт и толкает), справа пропасть; полки
  // appear появляются перед самым дальним игроком (game.reveal), горизонтальные лифты, дроны слева
  // (spec.run.drones) → портал в конце (spec.run.exit) — цель сцены выполнена (затухание, следующая сцена).
  // Упал в пропасть — урон и обратно на место, где стоял последним (spec.run.fall).
  gornFall(spec, mission) {
    const pipe = spec.pipe;
    const run = spec.run;
    const state = {
      stage: "room", at: 0, grind: false, wave: 0, waveAt: null, drones: [], queue: [], pins: new Map(),
      revealed: 0, checkpoint: -1, safe: new Map(), nextDrone: 0, fellWarned: false
    };
    const appearing = (game.map.ledges || []).filter((ledge) => ledge.appear).sort((a, b) => a.x - b.x);
    const humans = () => game.actors.filter((actor) => actor.human);
    const alive = () => humans().filter((actor) => actor.alive);
    const squad = () => game.actors.filter((actor) => actor.team === 0 && actor.kind === "tank" && actor.alive);
    const extra = () => Math.max(0, humans().length - 1);
    const go = (stage) => {
      state.stage = stage;
      state.at = mission.time;
    };
    const since = () => mission.time - state.at;
    game.closingWalls = 1;
    game.controlsLocked = true;
    // Места в трубе: середина, потом по очереди справа и слева; ветер мотает всех вместе (pipeSway, js/side.js)
    const pinSpot = (slot) => ({
      x: pipe.x + (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * pipe.gap + (game.pipe ? pipeSway(game.elapsed, game.pipe.out) : 0),
      y: pipe.y
    });
    const pinAll = (teleport = false) => {
      const used = new Set(state.pins.values());
      for (const actor of squad()) {
        if (!state.pins.has(actor)) {
          let slot = 0;
          while (used.has(slot)) slot += 1;
          used.add(slot);
          state.pins.set(actor, slot);
        }
        const spot = pinSpot(state.pins.get(actor));
        // Далеко (только что возродился на площадке) — переносим сразу, без проезда через экран
        const far = teleport || Math.hypot(actor.x - spot.x, actor.y - spot.y) > 150;
        Object.assign(actor, { x: spot.x, y: spot.y, fallVel: 0, grounded: false, onLift: null });
        if (far) Object.assign(actor, { renderX: spot.x, renderY: spot.y, aimX: 0, aimY: 1 });
      }
    };
    // Волна дронов вылетает не разом, а по одному раз в pipe.trickle с (очередь state.queue)
    const spawnDrones = (wave) => {
      const count = wave.count + 2 * extra();
      for (let index = 0; index < count; index += 1) state.queue.push({ at: mission.time + index * pipe.trickle, top: wave.top && index % 3 === 2 });
      if (wave.text) say({ from: wave.from, text: wave.text, urgent: true });
      playSound("droneIntercept", { x: pipe.x, y: pipe.y + 300 });
    };
    const releaseDrones = () => {
      while (state.queue.length && state.queue[0].at <= mission.time) {
        const { top } = state.queue.shift();
        // Снизу (труба несётся вверх — дроны поднимаются навстречу), часть — сверху, если wave.top
        const x = pipe.x + (Math.random() * 2 - 1) * pipe.spread;
        const y = top ? 30 + Math.random() * 40 : pipe.y + 480 + Math.random() * 200;
        const drone = spawnEnemy({ type: "drone", x, y });
        drone.baseSpeed *= pipe.droneSpeed ?? 1;
        state.drones.push(drone);
      }
    };
    const revealTo = (x) => {
      game.reveal = Math.max(game.reveal ?? -Infinity, x);
      while (state.revealed < appearing.length && appearing[state.revealed].x < game.reveal) {
        const ledge = appearing[state.revealed];
        playSound("platformBuild", { x: ledge.x + ledge.w / 2, y: ledge.y });
        state.revealed += 1;
      }
    };
    const front = () => Math.max(...alive().map((actor) => actor.x), run.start.x);
    return {
      update(dt) {
        if (this.done) return;
        const stage = state.stage;
        if (stage === "room" || stage === "fadeOut") {
          game.controlsLocked = true;
          const t = mission.time;
          if (!state.grind && t >= spec.grindAt) {
            state.grind = true;
            playSound("mechGrind", game.player || mission.def.start);
            shakeScreen(8, game.player || mission.def.start);
            say({ ...spec.lockLine, urgent: true });
          }
          if (!game.floorDrop && t >= spec.dropAt) {
            game.floorDrop = { t: 0, holes: squad().map((actor) => [Math.round(actor.x), Math.round(actor.y)]) };
            shakeScreen(14, game.player || mission.def.start);
            playSound("explosion", game.player || mission.def.start);
          }
          if (game.floorDrop) game.floorDrop.t = t - spec.dropAt;
          if (stage === "room" && game.floorDrop && game.floorDrop.t >= 1.1) go("fadeOut");
          if (state.stage !== "fadeOut") return;
          // Затухание в чёрный — своё (сцена та же): держим долю, updateSceneFade потом проявит экран сам
          const fade = spec.fadeTime ?? 0.8;
          game.fade = { alpha: Math.min(1, since() / fade), color: "black" };
          if (since() < fade + 0.3) return;
          // В трубе: стены комнаты больше не нужны, отряд висит в воздухе
          game.floorDrop = null;
          game.closingWalls = 0;
          game.hold = true;
          game.pipe = { t: 0, out: 0, hover: false };
          mission.respawn = [pinSpot(0)];
          pinAll(true);
          game.fade = { alpha: 1, color: "black" };
          say({ ...pipe.line, urgent: true });
          go("pipe");
          return;
        }
        if (stage === "pipe" || stage === "exit" || stage === "hover") {
          game.pipe.t += dt;
          pinAll();
          if (stage === "pipe") {
            releaseDrones();
            const left = state.drones.filter((actor) => actor.alive).length + state.queue.length;
            if (left === 0 && state.wave < pipe.waves.length) {
              if (state.waveAt === null) state.waveAt = mission.time + (state.wave === 0 ? pipe.firstAt : pipe.gapTime);
              if (mission.time >= state.waveAt) {
                spawnDrones(pipe.waves[state.wave]);
                state.wave += 1;
                state.waveAt = null;
              }
            } else if (left === 0 && state.wave >= pipe.waves.length) {
              say(pipe.doneLine);
              go("exit");
            }
            return;
          }
          if (stage === "exit") {
            // Труба уходит вверх — под отрядом открывается полувиртуальный цех
            game.pipe.out = Math.min(1, since() / pipe.outTime);
            if (game.pipe.out >= 1) {
              game.pipe.hover = true;
              playSound("teleport", game.player || pinSpot(0));
              say({ ...pipe.hoverLine, urgent: true });
              go("hover");
            }
            return;
          }
          if (since() >= pipe.hoverTime) {
            // Зависание кончилось — отряд падает на площадку
            game.hold = false;
            game.pipe = null;
            for (const actor of squad()) actor.fallVel = 0;
            mission.respawn = run.respawn;
            revealTo(run.start.x + run.reveal);
            playSound("wind");
            go("fall");
          }
          return;
        }
        if (stage === "fall") {
          if (alive().every((actor) => actor.grounded) || since() > 3) {
            game.scrollX = run.start.x - run.wave.back;
            say({ ...run.line, urgent: true });
            playSound("gateOpen", game.player || run.start);
            state.nextDrone = mission.time + run.drones.first;
            go("run");
          }
          return;
        }
        // --- Платформер: волна слева, пропасть, полки появляются перед танком ---
        const people = humans();
        for (const actor of people) {
          // Возродился — волна отступает, чтобы не накрыть его сразу (как у «Конвейера»)
          if (!actor.alive) actor.runDown = true;
          else if (actor.runDown) {
            actor.runDown = false;
            game.scrollX = Math.min(game.scrollX, actor.x - 520);
          }
        }
        if (since() > run.wave.delay && alive().length) game.scrollX = Math.min(run.wave.stop, game.scrollX + run.wave.speed * dt);
        const line = game.scrollX;
        const leader = alive().sort((a, b) => b.x - a.x)[0];
        // Напарники-боты (в сетевой игре отряд добирают ботами) не тонут в волне и не падают в пропасть — догоняют
        // самого дальнего игрока
        const catchUp = (actor) => {
          if (!leader) return;
          Object.assign(actor, { x: leader.x - 50, y: leader.y - 20, renderX: leader.x - 50, renderY: leader.y - 20, fallVel: 0, grounded: false, onLift: null });
        };
        for (const actor of game.actors) {
          if (actor.alive && actor.team === 0 && actor.kind === "tank" && !actor.human && actor.y >= run.fall.voidY) catchUp(actor);
          if (!actor.alive || actor.x > line + (actor.radius || 0) * 0.5) continue;
          if (actor.team === 0 && actor.kind === "tank" && !actor.human) catchUp(actor);
          else if (actor.team === 0 && actor.kind === "tank") {
            damageActor(actor, run.wave.damage * dt, null, null, 0, true);
            if (actor.alive) moveBody(actor, 1, 0, 160 * dt);
          } else if (actor.team === 1 && actor.kind !== "drone" && actor.x < line - 40) {
            damageActor(actor, 999, null, null, 0, true);
          }
        }
        const lead = front();
        revealTo(lead + run.reveal);
        run.checkpoints.forEach((checkpoint, index) => {
          if (index > state.checkpoint && lead > checkpoint.x) {
            state.checkpoint = index;
            mission.respawn = checkpoint.respawn;
          }
        });
        // Где стоял последним (не на лифте) — туда вернёт, если сорвался в пропасть
        for (const actor of alive()) {
          if (!sideAt(actor.x)) continue;
          if (actor.grounded && !actor.onLift) state.safe.set(actor, { x: actor.x, y: actor.y });
          if (actor.y < run.fall.voidY) continue;
          damageActor(actor, run.fall.damage, null, null, 0, true);
          if (!actor.alive) continue;
          const spot = state.safe.get(actor) || mission.respawn[0];
          Object.assign(actor, { x: spot.x, y: spot.y - 4, renderX: spot.x, renderY: spot.y - 4, fallVel: 0, grounded: false, onLift: null });
          actor.invulnerable = Math.max(actor.invulnerable || 0, 1);
          game.scrollX = Math.min(game.scrollX, spot.x - 420);
          playSound("teleport", actor);
          if (!state.fellWarned) {
            state.fellWarned = true;
            say(run.fall.line);
          }
        }
        // Дроны из-за волны
        if (mission.time >= state.nextDrone) {
          state.nextDrone = mission.time + run.drones.every;
          const flying = game.actors.filter((actor) => actor.alive && actor.kind === "drone").length;
          if (flying < run.drones.max + extra() && lead < run.wave.stop) {
            const y = run.drones.y1 + Math.random() * (run.drones.y2 - run.drones.y1);
            spawnEnemy({ type: "drone", x: Math.max(40, line - 40), y });
            if (!state.droneWarned) {
              state.droneWarned = true;
              say(run.drones.line);
            }
          }
        }
        if (alive().some((actor) => actor.x > run.exit.x - run.exit.r && Math.abs(actor.y - run.exit.y) < run.exit.h)) {
          this.done = true;
          game.controlsLocked = true;
          playSound("teleport", run.exit);
          finishObjective(spec, mission, spec.victory);
        }
      },
      // В воздухе — только башня: ни ехать, ни модуль
      filterControls(actors) {
        if (!game.hold) return;
        for (const actor of actors) {
          if (!actor.human) continue;
          actor.controls.moveX = 0;
          actor.controls.moveY = 0;
          actor.controls.module = false;
        }
      },
      chips() {
        const stage = state.stage;
        if (stage === "pipe") {
          const left = state.drones.filter((actor) => actor.alive).length + state.queue.length;
          return [{ text: left ? TEXT.campaign["fall.pipe"](left) : TEXT.campaign["fall.pipeWait"], color: "#9fdcff" }];
        }
        if (stage !== "run") return [];
        const start = run.start.x;
        const progress = Math.round(Math.max(0, Math.min(1, (front() - start) / Math.max(1, run.exit.x - start))) * 100);
        const player = game.player;
        const close = player && player.alive && game.scrollX != null && player.x - game.scrollX < 280;
        return [
          { text: TEXT.campaign["fall.run"](progress), color: "#7dffcf" },
          ...(close ? [{ text: TEXT.campaign["fall.wave"], color: "#ff6ad5" }] : [])
        ];
      },
      markers() {
        if (state.stage !== "run") return [];
        return [{ x: run.exit.x, y: run.exit.y, color: "#7dffcf", label: "★", goal: true }];
      }
    };
  },

  // «Карманный» мир (финал «Завода», фаза 3б): весь мир — 8 бит (js/render-gb.js). По порядку: платформер по
  // искажённому миру → барьер: отряд на платформе раннера (game.runner, game.hold — только башня), платформа едет,
  // навстречу — кактусы (обычные, большие, прыгающие); не сбил — врезался (урон всем на платформе). Сбито
  // spec.runner.target — платформа разгоняется и встаёт у второго барьера, ворота открываются → комната сверху:
  // четыре секции пола (game.puzzle, повороты по 90°), у каждой — круг-рычаг: въехал игрок — секция повернулась
  // (считает хост, следующий поворот — когда съехал и въехал снова, не чаще раза в 0.5 с). Все на месте —
  // последняя консоль (реплика Бор). Её броня не опускается ниже 1 (minHealth): тогда управление блокируется,
  // секции крутятся сами, мир распадается (game.gbBreak), реплики «Горна», Гайки, Ежа → последний выстрел →
  // белый экран, музыка обрывается → миссия выполнена (аутро — def.outro).
  gornPocket(spec, mission) {
    const run = spec.runner;
    const pads = game.map.gb.puzzle.pads;
    const state = {
      stage: "walk", at: 0, pins: new Map(), killed: 0, spawned: 0, nextCactus: 0, cacti: [],
      padInside: pads.map(() => false), padReady: pads.map(() => 0), console: null, lineIndex: 0, hitWarned: false
    };
    game.puzzle = [...spec.start];
    const humans = () => game.actors.filter((actor) => actor.human);
    const alive = () => humans().filter((actor) => actor.alive);
    const squad = () => game.actors.filter((actor) => actor.team === 0 && actor.kind === "tank" && actor.alive);
    const go = (stage) => {
      state.stage = stage;
      state.at = mission.time;
    };
    const since = () => mission.time - state.at;
    const cartTop = run.floorY - run.cart;
    // Места на платформе: по 110 ед. друг от друга
    const pinAll = () => {
      const used = new Set(state.pins.values());
      for (const actor of squad()) {
        if (!state.pins.has(actor)) {
          let slot = 0;
          while (used.has(slot)) slot += 1;
          used.add(slot);
          state.pins.set(actor, slot);
        }
        const x = game.runner.x + 60 + state.pins.get(actor) * 110;
        const y = cartTop - actor.radius;
        const far = Math.hypot(actor.x - x, actor.y - y) > 150;
        Object.assign(actor, { x, y, fallVel: 0, grounded: true, onLift: null });
        if (far) Object.assign(actor, { renderX: x, renderY: y });
      }
    };
    const cartWidth = () => 120 + 110 * Math.max(0, squad().length - 1);
    const spawnCactus = () => {
      const type = run.sequence[state.spawned % run.sequence.length];
      state.spawned += 1;
      const x = Math.min(game.runner.x + game.runner.w + run.ahead, run.end + game.runner.w + run.ahead);
      const cactus = spawnEnemy({ type, x, y: run.floorY - (ENEMY_TYPES[type].radius || 18) });
      cactus.cactusHome = cactus.y;
      state.cacti.push(cactus);
    };
    const moveCacti = (dt) => {
      const front = game.runner.x + game.runner.w;
      for (const cactus of state.cacti) {
        if (!cactus.alive) continue;
        cactus.x -= run.cactusSpeed * dt;
        // Прыгающий: то подскакивает, то перескакивает вперёд-назад
        if (cactus.kind === "cactusJump") {
          cactus.hop = (cactus.hop ?? 0.6) - dt;
          if (cactus.hop <= 0) {
            cactus.hop = 0.9 + Math.random() * 0.6;
            cactus.hopAt = mission.time;
            cactus.x += (Math.random() < 0.5 ? -1 : 1) * 90;
          }
          const k = cactus.hopAt != null ? (mission.time - cactus.hopAt) / 0.55 : 1;
          cactus.y = cactus.cactusHome - (k < 1 ? Math.sin(k * Math.PI) * 170 : 0);
        }
        cactus.renderX = cactus.x;
        cactus.renderY = cactus.y;
        if (cactus.x - cactus.radius > front) continue;
        // Врезался в платформу: все на ней получают урон, кактус взрывается
        cactus.rammed = true;
        for (const actor of squad()) damageActor(actor, 1, cactus, { x: -1, y: 0 }, 0);
        damageActor(cactus, 999, null, null, 0, true);
        explosion(cactus.x, cactus.y, cactus.palette.color, 0.8);
        shakeScreen(8, cactus);
        playSound("explosion", cactus);
        if (!state.hitWarned) {
          state.hitWarned = true;
          say(run.hitLine);
        }
      }
    };
    return {
      update(dt) {
        const stage = state.stage;
        if (stage === "walk") {
          if (!alive().some((actor) => actor.x > run.startX)) return;
          // Барьер: отряд — на платформу раннера, враги платформера остаются позади
          for (const actor of game.actors) {
            if (actor.alive && actor.team === 1 && actor.x < run.startX + 200) damageActor(actor, 999, null, null, 0, true);
          }
          game.runner = { x: run.x0, speed: 0, w: cartWidth() };
          game.hold = true;
          pinAll();
          mission.respawn = [{ x: run.x0 + 60, y: cartTop - 30 }];
          state.nextCactus = mission.time + run.first;
          playSound("gbTurn", game.player || run);
          say({ ...run.line, urgent: true });
          go("runner");
          return;
        }
        if (stage === "runner" || stage === "boost") {
          const runner = game.runner;
          runner.w = cartWidth();
          const top = stage === "boost" ? run.boost : run.speed;
          runner.speed = Math.min(top, runner.speed + run.accel * dt);
          runner.x += runner.speed * dt;
          if (runner.x >= run.end) {
            runner.x = run.end;
            runner.speed = 0;
          }
          pinAll();
          mission.respawn = [{ x: runner.x + 60, y: cartTop - 30 }];
          if (stage === "runner") {
            moveCacti(dt);
            const waiting = state.cacti.filter((cactus) => cactus.alive).length;
            if (mission.time >= state.nextCactus && waiting < 3) {
              spawnCactus();
              state.nextCactus = mission.time + run.every;
            }
            if (state.killed >= run.target) {
              // Хватит: оставшиеся кактусы рассыпаются, платформа разгоняется к барьеру
              for (const cactus of state.cacti) if (cactus.alive) damageActor(cactus, 999, null, null, 0, true);
              say({ ...run.boostLine, urgent: true });
              go("boost");
            }
          } else if (runner.speed === 0) {
            game.hold = false;
            mission.events.add(spec.gateEvent);
            mission.respawn = spec.room.respawn;
            playSound("gateOpen", game.player || spec.room.door);
            say({ ...spec.stopLine, urgent: true });
            go("stopped");
          }
          return;
        }
        if (stage === "stopped") {
          if (alive().some((actor) => actor.x > spec.room.x1 + 60)) {
            say({ ...spec.puzzleLine, urgent: true });
            go("puzzle");
          }
          return;
        }
        if (stage === "puzzle") {
          pads.forEach((pad, index) => {
            const inside = alive().some((actor) => Math.hypot(actor.x - pad.x, actor.y - pad.y) < pad.r);
            if (inside && !state.padInside[index] && mission.time >= state.padReady[index] && game.puzzle[index] !== 0) {
              game.puzzle[index] = (game.puzzle[index] + 1) % 4;
              state.padReady[index] = mission.time + 0.5;
              playSound(game.puzzle[index] === 0 ? "gbPickup" : "gbTurn", pad);
            }
            state.padInside[index] = inside;
          });
          if (game.puzzle.every((turn) => turn === 0)) {
            state.console = createStructure("console", spec.console, 1, "gb-console");
            state.console.structure = true;
            state.console.minHealth = 1;
            for (const drone of spec.consoleDrones || []) spawnEnemy(drone);
            shakeScreen(6, state.console);
            playSound("gateOpen", state.console);
            say({ ...spec.consoleLine, urgent: true });
            go("console");
          }
          return;
        }
        if (stage === "console") {
          if (state.console.health > 1.01) return;
          // Последняя консоль «держится»: управление блокируется, секции крутятся, мир распадается
          game.controlsLocked = true;
          game.gbSpin = true;
          for (const actor of game.actors) {
            if (actor.alive && actor.team === 1 && actor !== state.console) damageActor(actor, 999, null, null, 0, true);
          }
          playSound("gbError", state.console);
          go("collapse");
          return;
        }
        if (stage === "collapse") {
          game.controlsLocked = true;
          const t = since();
          game.gbBreak = Math.min(0.75, t / spec.collapse.time * 0.75);
          const next = spec.collapse.lines[state.lineIndex];
          if (next && t >= next.at) {
            state.lineIndex += 1;
            say({ ...next, urgent: true });
            if (next.error) playSound("gbError", state.console);
            shakeScreen(5, state.console);
          }
          if (t >= spec.collapse.time) {
            game.controlsLocked = false;
            state.console.minHealth = 0;
            go("last");
          }
          return;
        }
        if (stage === "last") {
          game.gbBreak = 0.75 + 0.1 * Math.sin(mission.time * 3);
          return;
        }
        if (stage === "white") {
          // Белый экран, тишина — потом миссия выполнена (аутро — катсцена def.outro)
          game.controlsLocked = true;
          game.fade = { alpha: Math.min(1, since() / 0.35), color: "white" };
          if (!state.ended && since() >= spec.whiteHold) {
            state.ended = true;
            completeMission(spec.victory || "");
          }
        }
      },
      // На платформе — только башня
      filterControls(actors) {
        if (!game.hold) return;
        for (const actor of actors) {
          if (!actor.human) continue;
          actor.controls.moveX = 0;
          actor.controls.moveY = 0;
          actor.controls.module = false;
        }
      },
      onKill(victim) {
        if (ENEMY_TYPES[victim.enemyType] && ENEMY_TYPES[victim.enemyType].cactus && !victim.rammed && state.stage === "runner") {
          state.killed += 1;
        }
        if (victim === state.console && state.stage === "last") {
          game.musicOff = "cut";
          game.gbSpin = false;
          game.gbBreak = 1;
          go("white");
        }
      },
      chips() {
        const stage = state.stage;
        if (stage === "walk") return [{ text: TEXT.campaign["pocket.walk"], color: "#9bbc0f" }];
        if (stage === "runner") return [{ text: TEXT.campaign["pocket.runner"](state.killed, run.target), color: "#9bbc0f" }];
        if (stage === "stopped") return [{ text: TEXT.campaign["pocket.gate"], color: "#9bbc0f" }];
        if (stage === "puzzle") return [{ text: TEXT.campaign["pocket.puzzle"](game.puzzle.filter((turn) => turn === 0).length), color: "#9bbc0f" }];
        if (stage === "console") return [{ text: TEXT.campaign["pocket.console"], color: "#ff5a4f" }];
        if (stage === "last") return [{ text: TEXT.campaign["pocket.last"], color: "#ffffff" }];
        return [];
      },
      markers() {
        const stage = state.stage;
        if (stage === "walk") return [{ x: run.startX + 60, y: run.floorY - 60, color: "#9bbc0f", label: "▶", goal: true }];
        if (stage === "stopped") return [{ x: spec.room.door.x, y: spec.room.door.y, color: "#9bbc0f", label: "▶", goal: true }];
        if (stage === "puzzle") {
          return pads.filter((pad, index) => game.puzzle[index] !== 0).map((pad) => ({ x: pad.x, y: pad.y, color: "#9bbc0f", label: "↻" }));
        }
        if ((stage === "console" || stage === "last") && state.console && state.console.alive) {
          return [{ x: state.console.x, y: state.console.y, color: "#ff5a4f", label: "✖", goal: true }];
        }
        return [];
      }
    };
  },

  // Подняться к выходу (вид сбоку, «Шахта»). Выход открыт, когда сбиты враги волн с gate: true.
  climb(spec, mission) {
    const exit = spec.exit;
    const start = mission.def.start.y;
    const gates = () => mission.waves.filter((wave) => wave.gate);
    const open = () => gates().every((wave) => wave.started && (wave.actors || []).every((actor) => !actor.alive));
    game.zones = [{ x: exit.x, y: exit.y, r: exit.r, color: "#7dffcf", label: TEXT.campaign["climb.climb[0].label"] }];
    let announced = false;
    return {
      update() {
        if (this.done) return;
        const opened = open();
        if (opened && !announced && gates().length) {
          announced = true;
          announce(spec.opened || TEXT.campaign["update.update#8"]);
        }
        const arrived = game.actors.some((actor) => actor.human && actor.alive && Math.hypot(actor.x - exit.x, actor.y - exit.y) < exit.r);
        if (arrived && opened) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#9"]);
        }
      },
      chips() {
        const player = game.player;
        const height = player ? Math.round(Math.max(0, Math.min(1, (start - player.y) / Math.max(1, start - exit.y))) * 100) : 0;
        return [
          { text: TEXT.campaign["chips.chips[0].text#4"](height), color: "#7dffcf" },
          ...(gates().length && !open() ? [{ text: TEXT.campaign["chips.chips[1][0].text#4"], color: "#ff6ad5" }] : [])
        ];
      },
      markers() {
        return [{ x: exit.x, y: exit.y, color: "#7dffcf", label: "★" }];
      }
    };
  },

  // Уничтожить всех врагов всех волн. Волны без врагов (только реплики) победу не держат.
  eliminate(spec, mission) {
    return {
      update() {
        if (mission.waves.every((wave) => wave.started || !wave.enemies.length) && enemiesAlive() === 0) this.done = true;
        if (this.done) completeMission(spec.victory);
      },
      chips() {
        return [{ text: TEXT.campaign["chips.chips[0].text#5"](enemiesAlive(), pendingEnemies(mission)), color: PALETTE[1].color }];
      }
    };
  },

  // Удержать склад заданное время.
  // spec.depot.kind — что защищаем (по умолчанию склад; W3: водовоз каравана у оазиса — "truck")
  defend(spec, mission) {
    const depot = createStructure(spec.depot.kind || "depot", spec.depot);
    mission.objectiveActor = depot;
    return {
      update() {
        // Сколько удержали, 0…1 — по нему в заводоуправлении загорается свет в окнах (K1; у гостя — снимок hp)
        game.holdProgress = Math.min(1, mission.time / spec.duration);
        if (mission.time >= spec.duration) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#10"]);
        }
      },
      chips() {
        return [
          { text: TEXT.campaign["chips.chips[0].text#6"](formatClock(spec.duration - mission.time)), color: "#fff6c8" },
          { text: spec.depot.label + " " + Math.ceil(depot.health) + "/" + Math.ceil(depot.maxHealth), color: PALETTE[0].color }
        ];
      },
      markers() {
        return depot.alive ? [{ x: depot.x, y: depot.y, color: PALETTE[0].flag, label: "⌂" }] : [];
      }
    };
  },

  // Довести грузовик до конца дороги.
  escort(spec, mission) {
    const truck = createTruck(spec.truck, "truck");
    truck.controller = (actor, dt) => updateTruck(actor, dt, spec, mission);
    if (spec.truck.jammer) Object.assign(truck, { jammer: spec.truck.jammer, jamCharge: 0 });
    placeAt(truck, spec.route[0].x, spec.route[0].y);
    const end = spec.route[spec.route.length - 1];
    const finish = { x: end.x, y: end.y, r: 80, color: PALETTE[0].flag, label: spec.endLabel || TEXT.campaign["escort.escort[0].label"] };
    // Свой порядок движения миссии: перебежки, лёд, ворота с пультами, мешки (js/frames.js, TRUCK_FRAMES)
    const frame = spec.frame ? TRUCK_FRAMES[spec.frame](truck, spec, mission, FRAMES_API) : null;
    truck.frame = frame;
    const zones = () => [finish, ...(frame && frame.zones ? frame.zones() : [])];
    game.zones = zones();
    mission.objectiveActor = truck;
    return {
      update(dt) {
        if (truck.jammer) updateJammer(truck, dt, mission);
        if (mission.repair) updateRepair(truck, dt, mission);
        if (!frame || mission.ending) return;
        if (frame.update) frame.update(dt);
        mission.baseZones = zones();
      },
      ...(frame && frame.items ? { items: frame.items } : {}),
      chips() {
        const own = frame && (truck.waiting ? frame.wait && frame.wait(truck.waiting) : frame.moving && frame.moving());
        const progress = Math.round((truck.routeIndex - 1) / (spec.route.length - 1) * 100);
        return [
          { text: spec.truck.label + " " + Math.ceil(truck.health) + "/" + Math.ceil(truck.maxHealth), color: PALETTE[0].color },
          { text: own && truck.waiting !== "hold" ? own : truck.waiting === "hold" ? mission.truckHold.chip : truck.waiting === "escort" ? TEXT.campaign["chips.chips[1].text"] : truck.waiting === "danger" ? TEXT.campaign["chips.chips[1].text#2"] : truck.waiting === "press" ? TEXT.campaign["chips.chips[1].text#3"] : truck.waiting === "blocked" ? TEXT.campaign["chips.blocked"] : TEXT.campaign["chips.chips[1].text#4"](progress), color: "#fff6c8" },
          ...(frame && frame.chips ? frame.chips() : [])
        ];
      },
      markers() {
        const list = [{ x: end.x, y: end.y, color: "#fff6c8", label: "★" }, ...(frame && frame.markers ? frame.markers() : [])];
        if (truck.alive) list.push({ x: truck.x, y: truck.y, color: PALETTE[0].flag, label: "⛟" });
        return list;
      }
    };
  },

  // Захватить все точки.
  points(spec, mission) {
    createPoints();
    for (const point of game.points) {
      point.radius = 95;
      if (spec.owner !== undefined) {
        point.owner = spec.owner;
        point.capturingTeam = spec.owner;
        point.progress = 1;
      }
    }
    return {
      update(dt) {
        updatePoints(dt);
        // Точку взяли впервые — событие для волн («point:A») и сообщение из spec.captured
        for (const point of game.points) {
          if (point.owner !== 0 || point.progress < 1 || mission.events.has("point:" + point.id)) continue;
          mission.events.add("point:" + point.id);
          if (spec.captured) announce(spec.captured.replace("{id}", point.id));
        }
        if (game.points.every((point) => point.owner === 0 && point.progress >= 1)) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#11"]);
        }
      },
      chips() {
        return game.points.map((point) => ({
          text: (spec.pointLabel || TEXT.campaign["fn.text"]) + " " + point.id,
          color: point.owner >= 0 ? game.teams[point.owner].palette.color : "#d9e2e0"
        }));
      }
    };
  },

  // Украсть знамя и привезти домой. spec.item — как зовётся добыча (по умолчанию знамя в крепости).
  steal(spec, mission) {
    const item = { name: TEXT.campaign["steal.steal.name"], acc: TEXT.campaign["steal.steal.acc"], where: TEXT.campaign["steal.steal.where"], to: TEXT.campaign["steal.steal.to"], ...(spec.item || {}) };
    const lower = item.name.toLowerCase();
    const flag = {
      team: 1, home: { ...spec.flag }, x: spec.flag.x, y: spec.flag.y,
      state: "home", carrier: null, droppedBy: null, pickupLock: 0, returnTimer: 0
    };
    game.flags = [flag];
    game.zones = [{ x: spec.deliver.x, y: spec.deliver.y, r: spec.deliver.r, color: PALETTE[0].flag, label: TEXT.campaign["steal.steal[0].label"] }];
    return {
      update(dt) {
        if (flag.pickupLock > 0) flag.pickupLock = Math.max(0, flag.pickupLock - dt);
        if (flag.state === "dropped") {
          flag.returnTimer -= dt;
          if (flag.returnTimer <= 0) returnFlagHome(flag, TEXT.campaign["update.update#12"](item.name, item.where));
        }
      },
      onActorUpdate(actor) {
        if (flag.state !== "carried" && Math.hypot(actor.x - flag.x, actor.y - flag.y) < actor.radius + FLAG_TOUCH) {
          if (actor.team === 1 && flag.state === "dropped" && actor.kind !== "turret") {
            returnFlagHome(flag, TEXT.campaign["onActorUpdate.onActorUpdate"](item.acc, item.to));
          } else if (actor.team === 0 && actor.kind === "tank" && !actor.carrying &&
              !(flag.droppedBy === actor && flag.pickupLock > 0)) {
            flag.state = "carried";
            flag.carrier = actor;
            flag.droppedBy = null;
            actor.carrying = flag;
            playSound("flagTake", actor);
            if (!mission.events.has("flagTaken")) mission.events.add("flagTaken");
            else announce(actor === game.player ? TEXT.campaign["onActorUpdate.onActorUpdate#2"](item.name) : TEXT.campaign["onActorUpdate.onActorUpdate#3"](actor.name, item.acc));
          }
        }
        if (actor.carrying === flag &&
            Math.hypot(actor.x - spec.deliver.x, actor.y - spec.deliver.y) < spec.deliver.r) {
          actor.carrying = null;
          flag.state = "home";
          flag.carrier = null;
          flag.x = spec.deliver.x;
          flag.y = spec.deliver.y;
          flag.home = { x: spec.deliver.x, y: spec.deliver.y };
          pickupBurst(actor.x, actor.y, PALETTE[1].flag);
          playSound("score");
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["onActorUpdate.onActorUpdate#4"](item.name));
        }
      },
      chips() {
        const text = flag.state === "home" && !this.done ? item.name + " " + item.where
          : flag.state === "carried" ? TEXT.campaign["chips.chips"](item.name, flag.carrier === game.player ? TEXT.campaign["chips.chips#4"] : flag.carrier.name)
            : flag.state === "dropped" ? TEXT.campaign["chips.chips#2"](item.name, Math.ceil(flag.returnTimer)) : TEXT.campaign["chips.chips#3"](item.name);
        return [{ text, color: PALETTE[1].flag }];
      },
      markers() {
        const carrier = flag.state === "carried" ? flag.carrier : null;
        return carrier && carrier === game.player
          ? [{ x: spec.deliver.x, y: spec.deliver.y, color: PALETTE[0].flag, label: "⌂" }]
          : [];
      }
    };
  },

  // Перехватить колонну: рудовозы врага едут по маршруту (по одному на группу охраны spec.escorts), надо подбить need из них.
  // spec.texts — свои слова вместо «рудовозов» и «туннеля» (W2: цистерны с водой в «Защитнице Пустошей»):
  // { end, lost, won, clean, killed(сбито, надо), chip(сбито, надо) }
  intercept(spec, mission) {
    const total = spec.escorts ? spec.escorts.length : 4;
    const state = { spawned: 0, destroyed: 0, escaped: 0, trucks: [] };
    const end = spec.route[spec.route.length - 1];
    const words = spec.texts || {};
    game.zones = [{ x: end.x, y: end.y, r: 90, color: PALETTE[1].flag, label: words.end || TEXT.campaign["intercept.intercept[0].label"] }];
    return {
      state,
      update() {
        if (this.done || mission.ending) return;
        if (state.spawned < total && mission.time >= spec.first + state.spawned * spec.interval) {
          spawnOreTruck(spec, mission, state, state.spawned);
          state.spawned += 1;
        }
        if (state.escaped > total - spec.need) {
          this.done = true;
          failMission(words.lost || TEXT.campaign["update.update#13"]);
        } else if (state.spawned === total && state.destroyed + state.escaped === total) {
          this.done = true;
          completeMission(state.escaped ? words.won || TEXT.campaign["update.update#14"] : words.clean || TEXT.campaign["update.update#15"]);
        }
      },
      onKill(victim) {
        if (victim.kind !== "oreTruck") return;
        state.destroyed += 1;
        // Рудовоз опрокидывается набок рядом с путями, руда высыпается (D1, render.js — drawOreWrecks)
        const heading = Math.atan2(victim.aimY || 0, victim.aimX || 1);
        game.oreWrecks.push({ x: victim.x - Math.sin(heading) * 44, y: victim.y + Math.cos(heading) * 44, angle: heading + 0.35, at: game.elapsed });
        sparks(victim.x, victim.y, "#a46b42", 22, 260);
        playSound("archFall", victim);
        announce((words.killed || TEXT.campaign["onKill.onKill"])(state.destroyed, spec.need));
      },
      star3() {
        return state.escaped === 0;
      },
      chips() {
        return [
          { text: (words.chip || TEXT.campaign["chips.chips[0].text#7"])(state.destroyed, spec.need), color: PALETTE[1].color },
          { text: TEXT.campaign["chips.chips[1].text#5"](state.escaped, state.trucks.filter((truck) => truck.alive).length), color: "#fff6c8" }
        ];
      },
      markers() {
        return state.trucks.filter((truck) => truck.alive).map((truck) => ({ x: truck.x, y: truck.y, color: PALETTE[1].flag, label: "⛟" }));
      }
    };
  },

  // Взорвать здания врага (буровые вышки).
  destroy(spec, mission) {
    const targets = spec.targets.map((spot, index) => {
      const actor = createStructure(spec.style || "drill",
        { x: spot.x, y: spot.y, w: spec.w, h: spec.h, label: spec.label, health: scaledHealth(spec.health), style: spec.style }, 1,
        "target-" + index);
      actor.structure = true;
      actor.disposable = true;
      actor.damageScale = 1;
      // Цистерны топлива (уровень «Колибри») рвутся по площади, как цистерны доп. заданий
      if (spec.style === "fuel") actor.explosive = true;
      return actor;
    });
    return {
      update() {
        if (!this.done && targets.every((target) => !target.alive)) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#16"]);
        }
      },
      onKill(victim) {
        if (!targets.includes(victim)) return;
        const left = targets.filter((target) => target.alive).length;
        // События для волн: сколько уже взорвано («destroyed:3» — обвал шахты, G1) и какая именно
        mission.events.add("destroyed:" + (targets.length - left));
        mission.events.add("target:" + targets.indexOf(victim));
        // Буровая вышка валится набок (G3)
        if ((spec.style || "drill") === "drill") topple(victim.x, victim.y, 0.7 + targets.indexOf(victim) * 1.9);
        // Мачта антенны валится (A1), её фонари на станции гаснут (A2, map.beacons)
        if (spec.style === "radio") topple(victim.x, victim.y, 0.7 + targets.indexOf(victim) * 1.9, "mast");
        if (game.map.beacons) game.beaconsOff.push({ group: targets.indexOf(victim), at: game.elapsed });
        if (left) announce(TEXT.campaign["onKill.onKill#2"](spec.label, left));
        shakeScreen(10, victim);
      },
      chips() {
        const left = targets.filter((target) => target.alive).length;
        return [{ text: spec.label + ": " + (targets.length - left) + "/" + targets.length, color: PALETTE[1].color }];
      },
      markers() {
        return targets.filter((target) => target.alive).map((target) => ({ x: target.x, y: target.y, color: PALETTE[1].flag, label: "✖" }));
      }
    };
  },

  // Продержаться заданное время: базы нет, враги идут волнами со всех сторон.
  survive(spec, mission) {
    return {
      update() {
        if (!this.done && mission.time >= spec.duration) {
          this.done = true;
          for (const actor of game.actors) {
            if (actor.team === 1 && actor.alive && !actor.side) {
              actor.alive = false;
              explosion(actor.x, actor.y, actor.palette.color, 0.8);
            }
          }
          completeMission(spec.victory || TEXT.campaign["update.update#17"]);
        }
      },
      // Третья звезда: союзники (не отряд игрока) ни разу не подбиты
      star3() {
        return game.actors.filter((actor) => actor.team === 0 && actor.kind === "tank" && !actor.human && !actor.party)
          .every((actor) => actor.deaths === 0);
      },
      chips() {
        return [
          { text: TEXT.campaign["chips.chips[0].text#8"](formatClock(spec.duration - mission.time)), color: "#fff6c8" },
          { text: TEXT.campaign["chips.chips[1].text#6"](enemiesAlive()), color: PALETTE[1].color }
        ];
      }
    };
  },

  // Снежки (бонус «Зимы», winter-7): каждый сам за себя. Соперники (spec.rivals: имя, корпус, место) — боты, у
  // каждого своя команда (2, 3, …), все синие, со Smoke и без модулей. Через spec.duration с время вышло — победа.
  // Уровень «Снежки» (winter-7): каждый сам за себя, у всех пушка «Снежки» (js/weapons.js).
  // «Смертельный» снежок не убивает: танк замерзает на spec.freeze секунд (полная броня, стоит, снаряды сквозь него,
  // боты его не трогают), а бросивший получает очко (kills; гостям уходит в снимке kd). Время вышло — победа.
  snowball(spec, mission) {
    const freezeTime = spec.freeze || 3;
    spec.rivals.forEach((rival, index) => {
      const team = index + 2;
      game.teams[team] = { index: team, name: rival.name, palette: PALETTE[0] };
      game.scores[team] = 0;
      const actor = createActor({
        id: "rival-" + index, name: rival.name, isBot: true, team, paletteIndex: 0,
        hullId: rival.hull, weaponId: "snowball", moduleId: null, difficulty: "normal", botIndex: index + 1
      });
      actor.voice = rival.voice;
      game.actors.push(actor);
      placeAt(actor, rival.x, rival.y);
    });
    // Каждый сам за себя и среди своих: друзья (у этого экрана и по сети) и боты отряда — каждый в своей команде
    // (после соперников). Гости по сети — на свои места (spec.spots), друзья у экрана — рядом с игроком (общий экран)
    let nextTeam = spec.rivals.length + 2;
    // Гости с несколькими игроками у своего экрана (remote общий) — на одном месте, рядом друг с другом
    const guestSpots = new Map();
    for (const actor of game.actors.filter((other) => other.kind === "tank" && other.team === 0 && other !== game.player)) {
      const team = nextTeam++;
      game.teams[team] = { index: team, name: actor.name, palette: PALETTE[0] };
      game.scores[team] = 0;
      actor.team = team;
      // Боты отряда приходят со своими пушками и модулями — в снежках у всех одно и то же
      actor.weaponId = "snowball";
      actor.ammo = WEAPONS.snowball.magazine;
      actor.moduleId = null;
      if (actor.remote && spec.spots && spec.spots.length) {
        if (!guestSpots.has(actor.remote)) guestSpots.set(actor.remote, { at: spec.spots[guestSpots.size % spec.spots.length], count: 0 });
        const group = guestSpots.get(actor.remote);
        placeAt(actor, group.at.x + group.count * 70, group.at.y);
        group.count += 1;
      }
    }
    // Участники: танки игроков (команда 0) и соперники; по очкам, при равенстве — кого реже морозили
    const players = () => game.actors.filter((actor) => actor.kind === "tank" && actor.team !== 1);
    const standings = () => players().slice().sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    const open = (actor) => actor.alive && !(actor.frozen > 0);
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    // Реплики: не чаще раза в BANTER_GAP секунд; с участием игрока — всегда, между ботами — через раз
    const BANTER_GAP = 6;
    let banterAt = -Infinity;
    const banter = (victim, scorer) => {
      if (mission.time - banterAt < BANTER_GAP) return;
      const withPlayer = victim.human || (scorer && scorer.human);
      if (!withPlayer && Math.random() < 0.5) return;
      // Говорит бот: заморозил игрока — хвастается; заморозили его — жалуется; между ботами — кто-то из двух
      const options = [];
      if (scorer && scorer.voice) options.push([scorer, "hit"]);
      if (victim.voice) options.push([victim, "frozen"]);
      if (!options.length) return;
      const [speaker, mood] = options[Math.floor(Math.random() * options.length)];
      const lines = TEXT["winter-7"]["banter." + speaker.voice + "." + mood];
      banterAt = mission.time;
      say({ from: speaker.name, text: lines[Math.floor(Math.random() * lines.length)] });
    };
    // Куда спрятаться от угрозы: за дом или снежный вал — точка с той стороны, что дальше от неё
    const coverSpot = (actor, threat) => {
      let best = null;
      let bestScore = 520;
      for (const obstacle of game.obstacles) {
        if (obstacle.kind !== "house" && obstacle.kind !== "snowWall") continue;
        const cx = obstacle.x + obstacle.w / 2;
        const cy = obstacle.y + obstacle.h / 2;
        const away = Math.hypot(cx - threat.x, cy - threat.y) || 1;
        const reach = Math.max(obstacle.w, obstacle.h) / 2 + actor.radius + 22;
        const spot = { x: cx + (cx - threat.x) / away * reach, y: cy + (cy - threat.y) / away * reach };
        if (isBlocked(spot.x, spot.y, actor.radius + 4)) continue;
        const score = distance(actor, spot);
        if (score < bestScore) {
          best = spot;
          bestScore = score;
        }
      }
      return best;
    };
    // Кого гнать: ближнего незамёрзшего, но не всей толпой на одного (+260 за каждого, кто его уже гонит);
    // кто только что попал — того в ответ; лидера — охотнее
    const pickTarget = (actor) => {
      const top = Math.max(...players().map((other) => other.kills));
      let best = null;
      let bestScore = Infinity;
      for (const other of players()) {
        if (other === actor || !open(other)) continue;
        const hunters = players().filter((hunter) => hunter !== actor && hunter.snow && hunter.snow.target === other).length;
        let score = distance(actor, other) + hunters * 260;
        if (other === actor.lastAttacker && game.elapsed - actor.lastDamageAt < 4) score -= 300;
        if (top > 0 && other.kills === top) score -= 120;
        if (score < bestScore) {
          best = other;
          bestScore = score;
        }
      }
      return best;
    };
    // Свои танки этого экрана: игрок и друзья у экрана
    const mine = (actor) => actor === game.player || game.locals.includes(actor);
    return {
      bareHud: true,
      standings,
      // Таблица мест в итогах: место, имя, заморозил, замёрз; owner — netId (гость отметит свою строку сам);
      // строку итогов и звёзды по лучшему своему месту считает placeResult
      results() {
        return standings().map((actor, index) => ({
          place: index + 1, name: actor.name, points: actor.kills, frozen: actor.deaths, owner: actor.netId ?? null, mine: mine(actor)
        }));
      },
      // Соперник: перезаряжается или побит, а угроза рядом — прячется за дом; иначе гонит свою цель
      rivalGoal(actor) {
        const brain = actor.snow || (actor.snow = { target: null, pickAt: 0, hideUntil: 0, hidAt: -Infinity, cover: null });
        const now = mission.time;
        const threat = pickTarget(actor);
        const weak = actor.reloadTimer > 0 || actor.ammo === 0 || actor.health <= actor.maxHealth * 0.4;
        if (weak && threat && distance(actor, threat) < 520 && now - brain.hidAt > 4) {
          brain.cover = coverSpot(actor, threat);
          brain.hidAt = now;
          brain.hideUntil = now + 1.6 + Math.random();
        }
        if (now < brain.hideUntil && brain.cover) return { target: brain.cover, rush: true };
        if (now >= brain.pickAt || !brain.target || !open(brain.target)) {
          brain.target = threat;
          brain.pickAt = now + 4 + Math.random() * 3;
        }
        if (brain.target) return { target: brain.target, engage: true };
        return { target: { x: game.map.width / 2, y: game.map.height / 2 }, hold: true, patrol: 300 };
      },
      onLethal(victim, attacker) {
        victim.health = victim.maxHealth;
        victim.frozen = freezeTime;
        victim.stunTimer = freezeTime;
        victim.slowTimer = 0;
        victim.deaths += 1;
        const scorer = attacker && attacker !== victim && game.actors.includes(attacker) ? attacker : null;
        if (scorer) {
          scorer.kills += 1;
          floatText(scorer.x, scorer.y - scorer.radius - 22, TEXT["winter-7"]["objective.point"], "#bfe6ff");
        }
        banter(victim, scorer);
        sparks(victim.x, victim.y, "#dff3ff", 16, 220);
        sparks(victim.x, victim.y, "#8fd0ff", 8, 160);
        playSound("freeze", victim);
        return true;
      },
      update(dt) {
        for (const actor of players()) {
          if (!(actor.frozen > 0)) continue;
          actor.frozen = Math.max(0, actor.frozen - dt);
          if (actor.frozen === 0) {
            actor.stunTimer = 0;
            // Секунда передышки после оттаивания: не замёрзнуть снова, не успев тронуться (баланс, S5)
            actor.invulnerable = Math.max(actor.invulnerable || 0, spec.thawGrace ?? 1);
            sparks(actor.x, actor.y, "#cfe8ff", 6, 90);
            playSound("thaw", actor);
          }
        }
        if (this.done || mission.time < spec.duration) return;
        this.done = true;
        completeMission(spec.victory);
      },
      // Таймер и табло: место, имя, очки; свой танк подсвечен
      chips() {
        const clock = formatClock(Math.max(0, spec.duration - mission.time));
        const chips = [{ text: TEXT["winter-7"]["objective.timer"](clock), color: "#bfe6ff", timer: true }];
        standings().forEach((actor, index) => {
          const own = mine(actor);
          // owner — гостю: свою строку он подсветит сам (netplay.js)
          chips.push({ text: TEXT["winter-7"]["objective.place"](index + 1, actor.name, actor.kills), color: own ? "#ffd15f" : "#8fd0ff", mine: own, owner: actor.netId ?? null });
        });
        return chips;
      }
    };
  },

  // DLC «Защитница Пустошей» (js/wastes.js): доехать до точки (reach), бронепоезд (train), «Бархан» (barkhan)
  reach: (spec, mission) => reachObjective(spec, mission, WASTES_API),
  train: (spec, mission) => trainObjective(spec, mission, WASTES_API),
  barkhan: (spec, mission) => barkhanObjective(spec, mission, WASTES_API),
  // Каркасы основной кампании (js/frames.js): операция по шагам, колонна, насос, щитовые, насосные, раунды, огонь
  operation: (spec, mission) => operationGoal(spec, mission, FRAMES_API),
  convoy: (spec, mission) => convoyGoal(spec, mission, FRAMES_API),
  pump: (spec, mission) => pumpGoal(spec, mission, FRAMES_API),
  relay: (spec, mission) => relayGoal(spec, mission, FRAMES_API),
  stations: (spec, mission) => stationsGoal(spec, mission, FRAMES_API),
  rounds: (spec, mission) => roundsGoal(spec, mission, FRAMES_API),
  torch: (spec, mission) => torchGoal(spec, mission, FRAMES_API),

  // Охота на командира: сбить его, пока он не удрал из последнего укрытия.
  hunt(spec, mission) {
    const start = spec.hideouts ? spec.hideouts[0] : spec.routes[0][0];
    const boss = spawnEnemy({ type: spec.commander.type, exact: true, x: start.x, y: start.y, order: "guard", radius: 380 });
    boss.name = spec.commander.name;
    boss.maxHealth = scaledHealth(spec.commander.health);
    boss.health = boss.maxHealth;
    boss.renderHealth = boss.health;
    boss.commander = true;
    boss.disposable = false;
    boss.hunt = { spec, hideout: 0, running: false, path: null, step: 1, grace: 3, healthAtHideout: boss.health };
    boss.controller = commanderController;
    const end = spec.routes[spec.routes.length - 1];
    const escape = end[end.length - 1];
    game.zones = [{ x: escape.x, y: escape.y, r: 90, color: PALETTE[1].flag, label: spec.escapeLabel || TEXT.campaign["hunt.hunt[0].label"] }];
    return {
      update() {},
      onKill(victim) {
        if (victim !== boss || this.done) return;
        this.done = true;
        completeMission(spec.victory || TEXT.campaign["onKill.onKill#3"](boss.name));
      },
      chips() {
        const hunt = boss.hunt;
        return [
          { text: boss.name + " " + Math.ceil(boss.health) + "/" + Math.ceil(boss.maxHealth), color: PALETTE[1].color },
          { text: hunt.running ? TEXT.campaign["chips.chips[1].text#7"] : TEXT.campaign["chips.chips[1].text#8"](Math.min(hunt.hideout, spec.routes.length - 1), spec.routes.length), color: "#fff6c8" }
        ];
      },
      markers() {
        return boss.alive ? [{ x: boss.x, y: boss.y, color: PALETTE[1].flag, label: "★" }] : [];
      }
    };
  },

  // Собрать вещи по всей карте (мешки с подарками). Каждая взятая — событие "gift:N" для волн.
  gather(spec, mission) {
    const items = spec.items.map((spot, index) => ({ x: spot.x, y: spot.y, taken: false, cat: index === spec.catItem }));
    let taken = 0;
    let catHop = 3;
    return {
      update() {
        if (this.done || mission.ending) return;
        for (const item of items) {
          if (item.taken) continue;
          // Кот в мешке (L4): время от времени мешок пищит и подпрыгивает (game.catHopAt, снимок ch)
          if (item.cat && mission.time >= catHop) {
            catHop = mission.time + 3.5 + Math.random() * 3.5;
            game.catHopAt = game.elapsed;
            playSound("catSqueak", item);
          }
          const finder = game.actors.find((actor) => actor.alive && actor.team === 0 && actor.kind === "tank" &&
            Math.hypot(actor.x - item.x, actor.y - item.y) < 75);
          if (!finder) continue;
          item.taken = true;
          taken += 1;
          mission.events.add("gift:" + taken);
          pickupBurst(item.x, item.y, "#ffd15f");
          playSound("score", item);
          // Кот выскакивает и удирает прочь от танка (game.catRun, снимок cr)
          if (item.cat) {
            const away = Math.atan2(item.y - finder.y, item.x - finder.x) + (Math.random() - 0.5) * 0.8;
            game.catRun = { x: item.x, y: item.y, tx: item.x + Math.cos(away) * 320, ty: item.y + Math.sin(away) * 320, at: game.elapsed };
            floatText(item.x, item.y - 40, TEXT["xmas-3"]["cat.meow"], "#ffffff");
            playSound("catMeow", item);
            say({ from: CAST.tikhon, text: TEXT["xmas-3"]["cat.text"] });
          }
          if (taken < items.length) announce(TEXT.campaign["update.update#18"](spec.label || TEXT.campaign["update.update#22"], taken, items.length));
        }
        if (taken === items.length) {
          this.done = true;
          completeMission(spec.victory || TEXT.campaign["update.update#19"]);
        }
      },
      items() {
        return items.filter((item) => !item.taken).map((item) => [item.cat ? "catSack" : spec.item || "giftSack", Math.round(item.x), Math.round(item.y)]);
      },
      chips() {
        return [{ text: (spec.label || TEXT.campaign["chips.chips[0].text#9"]) + ": " + taken + "/" + items.length, color: "#ffd15f" }];
      },
      markers() {
        return items.filter((item) => !item.taken).map((item) => ({ x: item.x, y: item.y, color: "#ffd15f", label: "★" }));
      }
    };
  },

  // Победить босса. tunnels — второй путь (UPDATE.md §29, «Наковальня»): снести опоры под фортом и выбраться,
  // пока ходы рушатся (js/anvil.js)
  // Боссы сценами (js/boss-common.js): бой до ухода босса. «Дредноут»: состав лесовозов (вид сбоку), овраг (js/boss-forest.js)
  bossRetreat: (spec, mission) => bossRetreat(spec, mission, BOSS_API),
  ride: (spec, mission) => rideGoal(spec, mission, BOSS_API),
  lair: (spec, mission) => lairGoal(spec, mission, BOSS_API),
  // «Наковальня»: шахта молота (вид сбоку) и главный калибр на крыше (js/boss-desert.js)
  shaft: (spec, mission) => shaftGoal(spec, mission, BOSS_API),
  roof: (spec, mission) => roofGoal(spec, mission, BOSS_API),
  // «Метель»: погоня по ущелью и охота с прожекторами (js/boss-winter.js)
  gorge: (spec, mission) => gorgeGoal(spec, mission, BOSS_API),
  lamps: (spec, mission) => lampGoal(spec, mission, BOSS_API),
  boss(spec, mission) {
    const tunnels = tunnelsOf(spec, mission);
    return {
      update() {
        if (tunnels) tunnels.update();
        if (game.boss && !game.boss.alive && !this.done) {
          this.done = true;
          for (const actor of game.actors) {
            if (actor.team === 1 && actor.alive && actor !== game.boss) {
              actor.alive = false;
              explosion(actor.x, actor.y, actor.palette.color, 0.8);
            }
          }
          completeMission(spec.victory || TEXT.campaign["update.update#20"]);
        }
      },
      chips() {
        const boss = game.boss;
        const extra = tunnels ? tunnels.chips() : [];
        return boss ? [{ text: boss.name + " " + Math.ceil(boss.health) + "/" + Math.ceil(boss.maxHealth), color: boss.palette.color }, ...extra] : extra;
      },
      markers() {
        const boss = game.boss;
        const extra = tunnels ? tunnels.markers() : [];
        return boss && boss.alive ? [{ x: boss.x, y: boss.y, color: boss.palette.color, label: "☠" }, ...extra] : extra;
      }
    };
  }
};

// Туннели под «Наковальней» (js/anvil.js)
function tunnelsOf(spec, mission) {
  return spec.tunnels ? anvilTunnels(spec.tunnels, mission, {
    structure: createStructure, health: scaledHealth, say, fail: failMission, place: placeAt
  }) : null;
}

function returnFlagHome(flag, message) {
  flag.state = "home";
  flag.x = flag.home.x;
  flag.y = flag.home.y;
  flag.carrier = null;
  flag.droppedBy = null;
  flag.pickupLock = 0;
  playSound("flagReturn", flag);
  announce(message);
}

// Здание (склад): неподвижный «танк» своей команды плюс стена, чтобы сквозь него не ездили.
function createStructure(kind, spec, team = 0, id = kind) {
  const actor = createActor({
    id, name: spec.label, isBot: false, team, paletteIndex: team === 0 ? 0 : 5,
    hullId: "heavy", weaponId: "smoke", difficulty: "normal", botIndex: 0
  });
  Object.assign(actor, {
    kind, immovable: true, noRegen: true, damageScale: 0.5,
    radius: Math.hypot(spec.w, spec.h) / 2,
    width: spec.w, height: spec.h,
    maxHealth: spec.health, health: spec.health, renderHealth: spec.health,
    baseSpeed: 0, invulnerable: 0, x: spec.x, y: spec.y, renderX: spec.x, renderY: spec.y,
    style: spec.style || kind
  });
  game.actors.push(actor);
  game.obstacles.push({ x: spec.x - spec.w / 2, y: spec.y - spec.h / 2, w: spec.w, h: spec.h, kind, id: id + "-wall", owner: actor });
  game.obstacleVersion += 1;
  return actor;
}

// Разрушенное здание больше не мешает проезду.
function removeStructureWall(actor) {
  const before = game.obstacles.length;
  game.obstacles = game.obstacles.filter((obstacle) => obstacle.owner !== actor);
  if (game.obstacles.length !== before) game.obstacleVersion += 1;
}

// Сани на льду (C3): во сколько раз быстрее скользят и как часто хрустит лёд, с
const ICE_SLIDE = 2;
const ICE_CRACK_EVERY = 0.35;

// Глушилка Гайки на грузовике (UPDATE.md, W1, «Каньон Ветров»): spec.truck.jammer { charge, radius, stun }.
// Заряжается charge секунд; заряженная — ждёт, пока рядом с грузовиком (radius) окажется вражеская турель, и бьёт
// разрядом: турели и дроны в круге stun секунд не стреляют (звёздочки). Первый заряд и первый разряд — события
// миссии jamReady и jam (реплики Гайки). Заряд виден кольцом вокруг грузовика (render.js), гостю — снимок jc
function updateJammer(truck, dt, mission) {
  for (const actor of game.actors) if (actor.jammed && !(actor.stunTimer > 0)) {
    actor.jammed = false;
    actor.stunned = false;
  }
  if (!truck.alive) return;
  const jammer = truck.jammer;
  if (truck.jamCharge < 1) {
    truck.jamCharge = Math.min(1, truck.jamCharge + dt / jammer.charge);
    if (truck.jamCharge >= 1) {
      mission.events.add("jamReady");
      playSound("jamReady", truck);
    }
    return;
  }
  const near = game.actors.filter((actor) => actor.alive && actor.team === 1 && (actor.kind === "turret" || actor.kind === "drone") &&
    Math.hypot(actor.x - truck.x, actor.y - truck.y) < jammer.radius);
  if (!near.some((actor) => actor.kind === "turret")) return;
  truck.jamCharge = 0;
  for (const actor of near) {
    actor.stunTimer = Math.max(actor.stunTimer || 0, jammer.stun);
    actor.stunned = true;
    actor.jammed = true;
    sparks(actor.x, actor.y, "#6fd3ff", 12, 200);
  }
  jamWave(truck.x, truck.y, jammer.radius);
  shakeScreen(5, truck);
  playSound("jamPulse", truck);
  floatText(truck.x, truck.y - 46, TEXT.campaign["updateJammer.pulse"], "#6fd3ff");
  mission.events.add("jam");
}

// Жители латают грузовик (B2): прочность растёт равными долями за время ремонта, из-под рук — искры.
// Отряды жителей, которые уже ушли домой, убираются (game.villagers)
export const VILLAGER_WALK = 1.6;
function updateRepair(truck, dt, mission) {
  const repair = mission.repair;
  game.villagers = game.villagers.filter((group) => game.elapsed - group.at < group.time + 3);
  if (mission.time >= repair.to || !truck.alive) {
    mission.repair = null;
    return;
  }
  if (mission.time < repair.from) return;
  truck.health = Math.min(truck.maxHealth, truck.health + repair.heal / (repair.to - repair.from) * dt);
  if (mission.time >= repair.sparkAt) {
    repair.sparkAt = mission.time + 0.4;
    const side = Math.random() < 0.5 ? -1 : 1;
    sparks(truck.x + side * 24, truck.y + (Math.random() - 0.5) * 30, "#ffd36b", 6, 120);
    playSound("repairTap", truck);
  }
}

// Впереди грузовика — кусок поваленного дерева (B1)
function fellBlocks(x, y, radius) {
  return game.obstacles.some((obstacle) => obstacle.kind === "fellTree" &&
    x + radius > obstacle.x && x - radius < obstacle.x + obstacle.w && y + radius > obstacle.y && y - radius < obstacle.y + obstacle.h);
}

// Грузовик под охраной: стоит на поле, сам не стреляет и не чинится; ведут его updateTruck или задание (js/frames.js)
function createTruck(spec, id) {
  const truck = createActor({
    id, name: spec.label, isBot: false, team: 0, paletteIndex: 0,
    hullId: "heavy", weaponId: "smoke", difficulty: "normal", botIndex: 0
  });
  Object.assign(truck, {
    kind: "truck", immovable: true, noRegen: true, radius: 26, scale: 1.3, damageScale: 0.35,
    maxHealth: spec.health, health: spec.health, renderHealth: spec.health,
    baseSpeed: spec.speed, routeIndex: 1, waiting: true
  });
  game.actors.push(truck);
  return truck;
}

// Грузовик едет по точкам маршрута, только когда рядом кто-то из отряда (или как велит его порядок движения truck.frame).
function updateTruck(truck, dt, spec, mission) {
  if (!truck.alive || truck.routeIndex >= spec.route.length) return;
  const escorted = game.actors.some((actor) => actor.alive && actor.team === 0 && actor.kind === "tank" &&
    Math.hypot(actor.x - truck.x, actor.y - truck.y) < spec.nearDistance);
  const danger = game.actors.some((actor) => actor.alive && actor.team === 1 &&
    Math.hypot(actor.x - truck.x, actor.y - truck.y) < 280);
  const previous = truck.waiting;
  truck.waiting = truck.frame ? truck.frame.order(escorted, danger) : !escorted ? "escort" : danger ? "danger" : false;
  // Сани пропускают оленей (C2, fx.hold) — стоят, даже если все рядом
  if (mission.truckHold && mission.time < mission.truckHold.until) truck.waiting = "hold";
  // Лёд на речке (C3): сани выехали на лёд — скользят до другого берега быстрее и не останавливаются; лёд
  // хрустит (трещины рисует render.js по следу саней). Первый выезд на лёд — событие «ice» для волн
  const onIce = Boolean(game.map.sleighs) && surfaceAt(truck.x, truck.y) === "ice";
  if (onIce && !truck.onIce) {
    mission.events.add("ice");
    playSound("iceCrack", truck);
    truck.crackAt = mission.time + ICE_CRACK_EVERY;
  }
  truck.onIce = onIce;
  if (onIce) {
    truck.waiting = false;
    if (mission.time >= truck.crackAt) {
      truck.crackAt = mission.time + ICE_CRACK_EVERY;
      playSound("iceCrack", truck);
    }
  }
  // Брод (B3): грузовик въехал в ручей — событие «ford» для волн
  if (game.map.streams && !mission.events.has("ford") && streamAt(truck.x, truck.y)) mission.events.add("ford");
  if (truck.waiting && truck.waiting !== previous && game.player.alive && mission.time - (truck.noticeAt || -99) > 6) {
    truck.noticeAt = mission.time;
    const own = truck.frame && truck.frame.wait && truck.frame.wait(truck.waiting);
    announce(own ? spec.truck.label + ": " + own : truck.waiting === "escort" ? TEXT.campaign["updateTruck.1"](spec.truck.label) : TEXT.campaign["updateTruck.2"](spec.truck.label));
  }
  if (truck.waiting) return;
  const target = spec.route[truck.routeIndex];
  const dx = target.x - truck.x;
  const dy = target.y - truck.y;
  const distance = Math.hypot(dx, dy);
  const step = truck.baseSpeed * (onIce ? ICE_SLIDE : 1) * (truck.pace || 1) * dt;
  // Завод: под пресс, который сейчас ударит, не въезжает — ждёт
  if (pressBlocks(truck.x + dx / (distance || 1) * (truck.radius + 30), truck.y + dy / (distance || 1) * (truck.radius + 30), truck.radius)) {
    truck.waiting = "press";
    return;
  }
  // Завал (B1): поперёк дороги лежит дерево — грузовик стоит, пока его не разобьют
  if (fellBlocks(truck.x + dx / (distance || 1) * (truck.radius + 34), truck.y + dy / (distance || 1) * (truck.radius + 34), truck.radius)) {
    truck.waiting = "blocked";
    return;
  }
  const arrive = () => {
    truck.x = target.x;
    truck.y = target.y;
    mission.events.add("route:" + truck.routeIndex);
    truck.routeIndex += 1;
    if (truck.routeIndex >= spec.route.length && !mission.objective.done) {
      mission.objective.done = true;
      completeMission(spec.victory || TEXT.campaign["updateTruck.3"]);
    }
  };
  // Объезд (I1, «Ледяное озеро»): bends { номер точки: сдвиг } — к этой точке грузовик едет дугой, в середине
  // отрезка — на сдвиг в сторону (плюс — вправо по ходу). Едет без остановки, дуга чуть длиннее — и чуть быстрее
  const bend = spec.bends && spec.bends[truck.routeIndex];
  if (bend && truck.routeIndex > 0) {
    const from = spec.route[truck.routeIndex - 1];
    const sx = target.x - from.x;
    const sy = target.y - from.y;
    const length = Math.hypot(sx, sy) || 1;
    const nx = -sy / length;
    const ny = sx / length;
    truck.bendT = Math.min(1, (truck.bendT || 0) + step / length);
    const t = truck.bendT;
    const offset = Math.sin(Math.PI * t) * bend;
    const slope = Math.cos(Math.PI * t) * Math.PI * bend / length;
    truck.x = from.x + sx * t + nx * offset;
    truck.y = from.y + sy * t + ny * offset;
    truck.aimX = sx / length + nx * slope;
    truck.aimY = sy / length + ny * slope;
    if (t >= 1) {
      truck.bendT = 0;
      arrive();
    }
    return;
  }
  if (distance <= step) {
    arrive();
  } else {
    // Грузовик едет по дороге и не упирается в танки и ящики.
    truck.x += dx / distance * step;
    truck.y += dy / distance * step;
  }
  // Сани (C1): на ходу позвякивает бубенчик
  if (game.map.sleighs && mission.time >= (truck.bellAt || 0)) {
    truck.bellAt = mission.time + 1.6;
    playSound("bellJingleFaint", truck);
  }
  truck.aimX = dx / (distance || 1);
  truck.aimY = dy / (distance || 1);
}

// --- Босс: наступление с обычным огнём → веерный залп или прицел и таран → оглушение ---
function bossTarget(boss) {
  let best = null;
  let bestScore = Infinity;
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === boss.team || actor.kind !== "tank") continue;
    const score = Math.hypot(actor.x - boss.x, actor.y - boss.y) - (actor === game.player ? 150 : 0);
    if (score < bestScore) {
      best = actor;
      bestScore = score;
    }
  }
  return best;
}

function bossController(boss, dt) {
  const controls = boss.controls;
  controls.fire = false;
  controls.reload = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!boss.alive) return;
  const state = boss.bossState;
  // Выезд из логова (L1): сначала мотор ревёт на месте, потом машина едет на свою точку и валит лес перед собой.
  // Не стреляет и не таранит, пока не выехала (застряла — сразу в бой)
  if (state.mode === "emerge") {
    const goal = state.emergeTo;
    const dx = goal.x - boss.x;
    const dy = goal.y - boss.y;
    const distance = Math.hypot(dx, dy);
    controls.aimX = goal.x + dx;
    controls.aimY = goal.y + dy;
    state.timer -= dt;
    if (state.timer > 0) {
      if (Math.random() < dt * 6) shakeScreen(2, boss);
      return;
    }
    const beforeX = boss.x;
    const beforeY = boss.y;
    if (distance > 8) {
      plowTrees(boss, dx / distance, dy / distance, 44);
      moveBody(boss, dx, dy, Math.min(distance, 150 * dt));
    }
    state.still = Math.hypot(boss.x - beforeX, boss.y - beforeY) < 0.5 ? state.still + dt : 0;
    if (distance <= 8 || state.still > 1) {
      state.mode = "advance";
      state.timer = 1.5;
    }
    return;
  }
  const target = bossTarget(boss);
  const enraged = boss.health <= boss.maxHealth * (boss.rageAt ?? 0.5);

  for (const threshold of [0.66, 0.33]) {
    if (boss.health / boss.maxHealth <= threshold && !state.summoned.includes(threshold)) {
      state.summoned.push(threshold);
      announce(TEXT.campaign["bossController.1"]);
      spawnEnemy({ type: "scout", x: boss.x + 90, y: boss.y - 60, order: "hunt" });
      spawnEnemy({ type: threshold < 0.5 ? "torcher" : "scout", x: boss.x - 90, y: boss.y + 60, order: "hunt" });
    }
  }
  if (!target) return;
  const dx = target.x - boss.x;
  const dy = target.y - boss.y;
  const distance = Math.hypot(dx, dy) || 1;
  if (state.mode !== "charge" && state.mode !== "stunned") {
    controls.aimX = target.x;
    controls.aimY = target.y;
  }
  state.timer -= state.mode === "advance" ? dt * bossPace() : dt; // между атаками — с темпом сложности

  if (state.mode === "advance") {
    if (distance > 330) {
      controls.moveX = dx;
      controls.moveY = dy;
    } else {
      controls.moveX = -dy * 0.6;
      controls.moveY = dx * 0.6;
    }
    controls.fire = distance < 560 && hasLineOfFire(boss, target);
    // Подъехали вплотную — бросает мину под гусеницы и отходит вбок
    if (distance < 230 && boss.moduleCooldown === 0) {
      bossMine(boss, enraged);
      boss.moduleCooldown = enraged ? 4 : 6;
    }
    if (state.timer <= 0) {
      state.cycle += 1;
      if (state.cycle % 3 === 0) {
        // Миномётный залп: мины падают вокруг цели — камни не спасают, надо уезжать из кругов.
        state.mode = "barrage";
        state.shots = enraged ? 5 : 3;
        state.shotTimer = 0.25;
        if (!state.barrageWarned) {
          state.barrageWarned = true;
          announce(TEXT.campaign["bossController.2"]);
        }
      } else if (state.cycle % 2 === 1) {
        state.mode = "volley";
        state.shots = enraged ? 4 : 3;
        state.shotTimer = 0.35;
      } else {
        state.mode = "aim";
        // Цистерны взорваны (доп. задание): горючего мало — дольше готовится, едет медленнее и без мин
        state.timer = (enraged ? 0.75 : 1.05) + (bossDisarmed("ram") ? 0.55 : 0);
        playSound("railCharge", boss);
      }
    }
  } else if (state.mode === "volley") {
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = enraged ? 0.42 : 0.55;
      state.shots -= 1;
      const count = enraged ? 7 : 5;
      const spread = enraged ? 1.0 : 0.8;
      const base = Math.atan2(dy, dx) + (state.shots % 2 ? 0.06 : -0.06);
      for (let index = 0; index < count; index += 1) {
        const angle = base - spread / 2 + spread * index / (count - 1);
        spawnBullet(boss, angle, { speed: 400, damage: 1, range: 760, radius: 7, coverDamage: 1, knockback: 8 });
      }
      boss.recoil = 1;
      playSound("smokeShot", boss);
      shakeScreen(4, boss);
      if (state.shots <= 0) {
        state.mode = "advance";
        state.timer = enraged ? 2 : 2.8;
      }
    }
  } else if (state.mode === "barrage") {
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = enraged ? 0.38 : 0.5;
      state.shots -= 1;
      // Первая мина — с упреждением, остальные ложатся рядом: стоять на месте нельзя.
      const scatter = state.shots === (enraged ? 4 : 2) ? 0 : 110;
      const angle = Math.random() * Math.PI * 2;
      const lead = 0.8;
      spawnShell(boss,
        target.x + (target.velX || 0) * lead + Math.cos(angle) * scatter * Math.random(),
        target.y + (target.velY || 0) * lead + Math.sin(angle) * scatter * Math.random(),
        { damage: 2, splashEdge: 0.8, splash: 80, flight: 1.25 });
      boss.recoil = 1;
      playSound("mortarShot", boss);
      if (state.shots <= 0) {
        state.mode = "advance";
        state.timer = enraged ? 2 : 2.6;
      }
    }
  } else if (state.mode === "aim") {
    // Прицеливается для тарана: красная линия на земле. Последние 0.3 с направление уже не меняется.
    if (state.timer > 0.3) {
      state.chargeX = dx / distance;
      state.chargeY = dy / distance;
    }
    controls.aimX = boss.x + state.chargeX * 100;
    controls.aimY = boss.y + state.chargeY * 100;
    if (state.timer <= 0) {
      state.mode = "charge";
      state.timer = 1.1;
      state.mineTimer = 0.25;
      state.hit = new Set();
      playSound("railFire", boss);
    }
  } else if (state.mode === "charge") {
    const beforeX = boss.x;
    const beforeY = boss.y;
    // Таран валит деревья на пути (L1): арена у логова понемногу редеет
    plowTrees(boss, state.chargeX, state.chargeY, 10);
    moveBody(boss, state.chargeX, state.chargeY, (enraged ? 640 : 560) * (bossDisarmed("ram") ? 0.7 : 1) * dt);
    // След из мин за тараном: ехать за ним по пятам опасно
    state.mineTimer -= dt;
    if (state.mineTimer <= 0 && !bossDisarmed("ram")) {
      state.mineTimer = enraged ? 0.3 : 0.42;
      bossMine(boss, enraged);
    }
    for (const actor of game.actors) {
      if (!actor.alive || actor.team === boss.team || state.hit.has(actor)) continue;
      if (Math.hypot(actor.x - boss.x, actor.y - boss.y) < actor.radius + boss.radius + 4) {
        state.hit.add(actor);
        damageActor(actor, 2, boss, { x: state.chargeX, y: state.chargeY }, 70);
        shakeScreen(10, actor);
      }
    }
    const stuck = Math.hypot(boss.x - beforeX, boss.y - beforeY) < 1;
    if (stuck || state.timer <= 0) {
      state.mode = "stunned";
      state.timer = stuck ? 1.8 : 1.1;
      if (stuck) {
        shakeScreen(12, boss);
        playSound("coverBreak", boss);
        announce(TEXT.campaign["bossController.3"]);
      }
    }
  } else if (state.mode === "stunned") {
    if (state.timer <= 0) {
      state.mode = "advance";
      state.timer = enraged ? 2 : 2.8;
    }
  }
}

function bossMine(boss, enraged) {
  placeMine(boss, enraged ? 7 : 5);
  const state = boss.bossState;
  if (!state.minesWarned) {
    state.minesWarned = true;
    announce(TEXT.campaign["bossMine.1"]);
  }
}

// --- Пустыня: рудовозы, буря, форт «Наковальня» ---
function scaledHealth(health) {
  return Math.max(1, Math.round(health * game.mission.partyScale));
}

// Рудовоз врага едет по маршруту не останавливаясь; за ним — своя охрана.
function spawnOreTruck(spec, mission, state, index) {
  const start = spec.route[0];
  const truck = createActor({
    id: "ore-" + index, name: spec.truck.label, isBot: false, team: 1, paletteIndex: 1,
    hullId: "heavy", weaponId: "smoke", difficulty: "normal", botIndex: 0
  });
  const health = scaledHealth(spec.truck.health);
  Object.assign(truck, {
    kind: "oreTruck", immovable: true, noRegen: true, radius: 26, scale: 1.3, disposable: true,
    maxHealth: health, health, renderHealth: health, baseSpeed: spec.truck.speed, routeIndex: 1
  });
  const siding = game.map.siding;
  // Шаг к точке; true — доехал
  const stepTo = (actor, target, speed) => {
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= speed) {
      actor.x = target.x;
      actor.y = target.y;
      return true;
    }
    actor.x += dx / distance * speed;
    actor.y += dy / distance * speed;
    return false;
  };
  truck.controller = (actor, dt) => {
    if (!actor.alive) return;
    // В тупике (D2): заехать до упора, постоять, сдать назад к развилке — и дальше по главному пути
    if (actor.siding) {
      const run = actor.siding;
      const step = actor.baseSpeed * 0.8 * dt;
      if (run.phase === "in") {
        const point = siding.path[run.index];
        const dx = point.x - actor.x;
        const dy = point.y - actor.y;
        const distance = Math.hypot(dx, dy) || 1;
        actor.aimX = dx / distance;
        actor.aimY = dy / distance;
        if (stepTo(actor, point, step)) {
          run.index += 1;
          if (run.index >= siding.path.length) {
            run.phase = "wait";
            run.until = game.elapsed + siding.wait;
          }
        }
      } else if (run.phase === "wait") {
        if (game.elapsed >= run.until) {
          run.phase = "out";
          run.index = siding.path.length - 2;
        }
      } else {
        // Сдаёт назад: смотрит по-прежнему в тупик
        const point = run.index >= 0 ? siding.path[run.index] : siding.junction;
        if (stepTo(actor, point, step)) {
          run.index -= 1;
          if (run.index < -1) actor.siding = null;
        }
      }
      return;
    }
    const target = spec.route[actor.routeIndex];
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const distance = Math.hypot(dx, dy);
    const step = actor.baseSpeed * dt;
    if (distance <= step) {
      actor.x = target.x;
      actor.y = target.y;
      actor.routeIndex += 1;
      // Стрелка переведена (D2) — первый рудовоз на развилке уходит в тупик
      if (siding && actor.routeIndex - 1 === siding.at && game.railSwitch && game.railSwitch.usedAt == null) {
        game.railSwitch.usedAt = game.elapsed;
        actor.siding = { phase: "in", index: 0 };
        mission.events.add("siding");
        return;
      }
      if (actor.routeIndex >= spec.route.length) {
        // Ушёл в туннель
        actor.alive = false;
        state.escaped += 1;
        playSound("flagReturn", actor);
        announce(TEXT.campaign["fn.1"](state.escaped));
        return;
      }
    } else {
      actor.x += dx / distance * step;
      actor.y += dy / distance * step;
    }
    actor.aimX = dx / (distance || 1);
    actor.aimY = dy / (distance || 1);
  };
  game.actors.push(truck);
  placeAt(truck, start.x, start.y);
  state.trucks.push(truck);
  const escorts = (spec.escorts && spec.escorts[index]) || [];
  escorts.forEach((type, k) => {
    spawnEnemy({ type, x: start.x - 60 - k * 50, y: start.y + (k % 2 ? 60 : -60), follow: truck });
  });
  if (index === 0) announce(TEXT.campaign["spawnOreTruck.1"]);
}

// Песчаная буря: видно только рядом с собой (render.js), боты не видят дальше 380 пикс. (ai.js).
function stormActive(storm, time) {
  if (!storm || time < storm.first) return false;
  return (time - storm.first) % storm.every < storm.duration;
}

// Рассвет ночной миссии: dawn { from, to } — тьма тает с from до to секунд; после победы светлеет до конца.
function updateDawn(dt, mission) {
  const dawn = mission.def.dawn;
  if (!dawn) return;
  const byTime = Math.max(0, Math.min(1, (mission.time - dawn.from) / (dawn.to - dawn.from)));
  const target = mission.ending && mission.ending.success ? 1 : byTime;
  game.dawn = Math.max(byTime, Math.min(target, (game.dawn || 0) + dt / 2));
}

function updateStorm(dt, mission) {
  const storm = mission.def.storm;
  // Метель может поднять и босс «Метель» (blizzardUntil)
  if (!storm && !mission.blizzardUntil && !game.storm) return;
  const active = !mission.ending && (stormActive(storm, mission.time) || mission.time < (mission.blizzardUntil || 0));
  if (active !== mission.stormOn) {
    mission.stormOn = active;
    const style = game.map.theme.style;
    const name = style === "winter" ? TEXT.campaign["updateStorm.1"] : style === "factory" ? TEXT.campaign["updateStorm.2"] : TEXT.campaign["updateStorm.3"];
    announce(active ? TEXT.campaign["updateStorm.4"](name) : style === "winter" ? TEXT.campaign["updateStorm.5"] : style === "factory" ? TEXT.campaign["updateStorm.6"] : TEXT.campaign["updateStorm.7"]);
    playSound(active ? "wind" : "pointCaptured");
  }
  const target = active ? 1 : 0;
  game.storm = game.storm < target ? Math.min(target, game.storm + dt / 3) : Math.max(target, game.storm - dt / 3);
}

// Форт «Наковальня»: стоит на месте, купол держат генераторы. Залп веером, снаряды навесом, кольцо снарядов.
// На половине прочности поднимает купол снова — с новыми генераторами.
const FORT_GENERATORS = [
  [{ x: 600, y: 700 }, { x: 2800, y: 700 }, { x: 1700, y: 1100 }],
  [{ x: 1100, y: 570 }, { x: 2300, y: 570 }]
];

function setupFort(fort, spec) {
  Object.assign(fort, {
    kind: "fort", immovable: true, noRegen: true, baseSpeed: 0, scale: fort.radius / 20,
    controller: fortController, invulnerable: 0
  });
  fort.bossState = { mode: "idle", timer: 3, shots: 0, shotTimer: 0, cycle: 0, phase: 0, generators: [], summonTimer: 25, exposed: false };
  // asleep — спит до этого события миссии (N1: форт стоит с начала «Наковальни», просыпается, когда отряд подъехал)
  if (spec.asleep) fort.bossState.asleep = spec.asleep;
  game.boss = fort;
  const half = fort.radius * 0.72;
  game.obstacles.push({ x: spec.x - half, y: spec.y - half, w: half * 2, h: half * 2, kind: "fort", id: "fort-wall", owner: fort });
  game.obstacleVersion += 1;
  fort.x = spec.x;
  fort.y = spec.y;
  raiseDome(fort);
}

function raiseDome(fort) {
  const state = fort.bossState;
  const spots = FORT_GENERATORS[state.phase] || [];
  state.phase += 1;
  state.exposed = false;
  state.generators = spots.map((spot, index) => {
    const generator = createStructure("generator",
      { x: spot.x, y: spot.y, w: 44, h: 44, label: TEXT.campaign["fn.label"], health: scaledHealth(state.phase === 1 ? 10 : 12) }, 1,
      "gen-" + state.phase + "-" + index);
    generator.structure = true;
    generator.disposable = true;
    generator.damageScale = 1;
    generator.radius = 30;
    generator.link = fort;
    return generator;
  });
  fort.domed = state.generators.length > 0;
}

function fortController(fort, dt) {
  const controls = fort.controls;
  controls.fire = false;
  controls.reload = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!fort.alive) return;
  const state = fort.bossState;
  const enraged = fort.health <= fort.maxHealth * (fort.rageAt ?? 0.5);
  fort.domed = state.generators.some((generator) => generator.alive);
  if (!fort.domed && !state.exposed) {
    state.exposed = true;
    shakeScreen(12, fort);
    playSound("shieldBreak", fort);
    announce(state.phase === 1 ? TEXT.campaign["fortController.1"] : TEXT.campaign["fortController.2"]);
  }
  // Бой сценами (js/boss-desert.js): второго купола нет — вместо него открываются ворота
  if (enraged && state.phase === 1 && state.exposed && !game.mission.def.scenes) {
    raiseDome(fort);
    playSound("shieldUp", fort);
    announce(TEXT.campaign["fortController.3"]);
  }
  if (state.asleep) {
    if (!game.mission.events.has(state.asleep)) return;
    state.asleep = null;
    state.timer = 2;
  }
  // Подмога из ворот форта
  state.summonTimer -= dt;
  if (state.summonTimer <= 0) {
    state.summonTimer = enraged ? 22 : 30;
    if (enemiesAlive() < 9) {
      announce(TEXT.campaign["fortController.4"]);
      spawnEnemy({ type: enraged ? "torcher" : "scout", x: fort.x - 150, y: fort.y + 130, order: "hunt" });
      spawnEnemy({ type: enraged ? "heavy" : "trooper", x: fort.x + 150, y: fort.y + 130, order: "hunt" });
    }
  }
  const target = bossTarget(fort);
  if (!target) return;
  const dx = target.x - fort.x;
  const dy = target.y - fort.y;
  const distance = Math.hypot(dx, dy) || 1;
  controls.aimX = target.x;
  controls.aimY = target.y;
  if (distance > 1500) return;
  state.timer -= state.mode === "idle" ? dt * bossPace() : dt;
  if (state.mode === "idle") {
    if (state.timer > 0) return;
    state.cycle += 1;
    const pick = state.cycle % 3;
    if (pick === 1) {
      state.mode = "barrage";
      state.shots = enraged ? 6 : 4;
      state.shotTimer = 0.2;
    } else if (pick === 2) {
      state.mode = "salvo";
      state.shots = enraged ? 4 : 3;
      state.shotTimer = 0.3;
    } else {
      state.mode = "ringCharge";
      state.timer = 0.9;
      playSound("railCharge", fort);
    }
  } else if (state.mode === "barrage") {
    // Снаряды навесом по всем танкам отряда рядом: один точно, остальные вокруг.
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = enraged ? 0.32 : 0.45;
      state.shots -= 1;
      const victims = game.actors.filter((actor) => actor.alive && actor.team !== fort.team && actor.kind === "tank" &&
        Math.hypot(actor.x - fort.x, actor.y - fort.y) < 1400);
      for (const victim of victims.slice(0, 4)) {
        const scatter = state.shots % 2 ? 0 : 120 * Math.random();
        const angle = Math.random() * Math.PI * 2;
        spawnShell(fort, victim.x + (victim.velX || 0) * 0.9 + Math.cos(angle) * scatter, victim.y + (victim.velY || 0) * 0.9 + Math.sin(angle) * scatter,
          { damage: 2, splashEdge: 0.8, splash: 85, flight: 1.35, coverDamage: 2 });
      }
      fort.recoil = 1;
      playSound("mortarShot", fort);
      if (state.shots <= 0) {
        state.mode = "idle";
        state.timer = enraged ? 1.8 : 2.6;
      }
    }
  } else if (state.mode === "salvo") {
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = enraged ? 0.4 : 0.55;
      state.shots -= 1;
      const count = enraged ? 7 : 5;
      const spread = 0.7;
      const base = Math.atan2(dy, dx) + (state.shots % 2 ? 0.05 : -0.05);
      for (let index = 0; index < count; index += 1) {
        spawnBullet(fort, base - spread / 2 + spread * index / (count - 1), { speed: 430, damage: 1, range: 1100, radius: 8, coverDamage: 1, knockback: 8 });
      }
      fort.recoil = 1;
      playSound("smokeShot", fort);
      shakeScreen(4, fort);
      if (state.shots <= 0) {
        state.mode = "idle";
        state.timer = enraged ? 1.8 : 2.6;
      }
    }
  } else if (state.mode === "ringCharge") {
    if (state.timer <= 0) {
      state.mode = "ring";
      state.shots = enraged ? 3 : 2;
      state.shotTimer = 0;
    }
  } else if (state.mode === "ring") {
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = 0.5;
      state.shots -= 1;
      // Цистерны форта взорваны (доп. задание) — снарядов в кольце вдвое меньше
      const count = (enraged ? 18 : 14) / (bossDisarmed("ring") ? 2 : 1);
      const offset = state.shots * Math.PI / count;
      for (let index = 0; index < count; index += 1) {
        spawnBullet(fort, offset + index * Math.PI * 2 / count, { speed: 260, damage: 1, range: 1000, radius: 9, coverDamage: 1, knockback: 10 });
      }
      playSound("teslaZap", fort);
      shakeScreen(6, fort);
      if (state.shots <= 0) {
        state.mode = "idle";
        state.timer = enraged ? 2 : 3;
      }
    }
  }
}

// --- Зима: дроны и босс «Метель» ---
// Дрон летит над стенами и деревьями прямо к ближайшему танку отряда и взрывается вплотную (1 урона).
// Перед ударом мигает красным. Дроны из роя «Метели» сначала кружат вокруг неё (прикрывают), потом пикируют.
function setupDrone(drone, spec) {
  Object.assign(drone, { kind: "drone", flying: true, immovable: true, noRegen: true, controller: droneController });
  drone.droneState = { wobble: Math.random() * 6, escort: spec.escort || 0, queen: spec.queen || null, angle: Math.random() * Math.PI * 2 };
}

function droneController(drone, dt) {
  const controls = drone.controls;
  controls.fire = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!drone.alive) return;
  const state = drone.droneState;
  state.wobble += dt * 5;
  let goalX;
  let goalY;
  const queen = state.queen;
  const lost = !queen && game.dronesLostUntil != null && game.elapsed < game.dronesLostUntil;
  if (!lost) state.lostX = null;
  if (lost) {
    // Связь со станцией потеряна (A3): кружит вокруг места, где её застало, и никого не атакует
    if (state.lostX == null) {
      state.lostX = drone.x;
      state.lostY = drone.y;
    }
    state.angle += dt * 1.8;
    goalX = state.lostX + Math.cos(state.angle) * 60;
    goalY = state.lostY + Math.sin(state.angle) * 60;
    drone.diving = false;
  } else if (state.escort > 0 && queen && queen.alive) {
    // Кружит вокруг «Метели»
    state.escort -= dt;
    state.angle += dt * 2.2;
    goalX = queen.x + Math.cos(state.angle) * (queen.radius + 50);
    goalY = queen.y + Math.sin(state.angle) * (queen.radius + 50);
    drone.diving = false;
  } else {
    // Ждущий своей волны дрон висит на месте и бросается только на тех, кто подъехал близко
    const target = nearestTarget(drone, drone, drone.dormant ? 420 : 2400);
    if (!target) return;
    goalX = target.x;
    goalY = target.y;
    const distance = Math.hypot(target.x - drone.x, target.y - drone.y);
    drone.diving = distance < 170;
    controls.aimX = target.x;
    controls.aimY = target.y;
    if (distance < target.radius + drone.radius + 6) {
      const direction = { x: (target.x - drone.x) / (distance || 1), y: (target.y - drone.y) / (distance || 1) };
      damageActor(target, 1, drone, direction, 14);
      explosion(drone.x, drone.y, drone.palette.color, 0.6);
      playSound("explosion", drone);
      damageActor(drone, 999, null, null, 0, true);
      return;
    }
  }
  const dx = goalX - drone.x;
  const dy = goalY - drone.y;
  const length = Math.hypot(dx, dy) || 1;
  // Виляет поперёк курса — в него сложнее попасть
  const side = Math.sin(state.wobble) * 0.45;
  const moveX = dx / length - dy / length * side;
  const moveY = dy / length + dx / length * side;
  const size = Math.hypot(moveX, moveY) || 1;
  const speed = drone.baseSpeed * (drone.diving ? 1.25 : 1) * dt;
  drone.x = Math.max(20, Math.min(game.map.width - 20, drone.x + moveX / size * Math.min(speed, length)));
  drone.y = Math.max(20, Math.min(game.map.height - 20, drone.y + moveY / size * Math.min(speed, length)));
  drone.aimX = moveX / size;
  drone.aimY = moveY / size;
}

// Стоит и не стреляет (кактусы раннера: их двигает цель сцены)
function standStill(actor) {
  Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false });
}

function watchSquad(actor) {
  standStill(actor);
  let best = null;
  for (const other of game.actors) {
    if (other.team !== 0 || !other.alive || other.kind !== "tank") continue;
    if (!best || Math.hypot(other.x - actor.x, other.y - actor.y) < Math.hypot(best.x - actor.x, best.y - actor.y)) best = other;
  }
  if (best) Object.assign(actor.controls, { aimX: best.x, aimY: best.y });
}

function dronesAlive() {
  return game.actors.filter((actor) => actor.alive && actor.kind === "drone").length;
}

// «Метель»: матка роя, летает кругами вокруг цели. Приёмы по очереди: выпускает рой (перед этим светится),
// веер ледяных осколков, ледяное кольцо (в ярости). Пока рядом кружат 3+ дрона — урон по ней вдвое меньше.
// На 2/3 и 1/3 прочности поднимает метель.
function setupQueen(queen) {
  Object.assign(queen, { kind: "queen", flying: true, immovable: true, noRegen: true, controller: queenController });
  queen.bossState = { mode: "idle", timer: 3, cycle: 0, shots: 0, shotTimer: 0, angle: Math.PI / 2, blizzards: [] };
  game.boss = queen;
}

function queenController(queen, dt) {
  const controls = queen.controls;
  controls.fire = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!queen.alive) return;
  const state = queen.bossState;
  const mission = game.mission;
  const enraged = queen.health <= queen.maxHealth * (queen.rageAt ?? 0.5);
  const escorts = game.actors.filter((actor) => actor.alive && actor.kind === "drone" && actor.droneState.escort > 0 &&
    Math.hypot(actor.x - queen.x, actor.y - queen.y) < queen.radius + 110).length;
  const swarmed = escorts >= 3;
  const words = queen.words || {};
  if (swarmed !== Boolean(queen.swarmed) && swarmed) announce(words.swarm || TEXT.campaign["queenController.1"]);
  queen.swarmed = swarmed;
  queen.damageScale = swarmed ? 0.5 : 1;
  for (const threshold of [0.66, 0.33]) {
    if (queen.health / queen.maxHealth <= threshold && !state.blizzards.includes(threshold)) {
      state.blizzards.push(threshold);
      mission.blizzardUntil = mission.time + 12;
      announce(words.storm || TEXT.campaign["queenController.2"]);
    }
  }
  // Купол раскрывается (L2): пока «Метель» поднимается из шахты, она висит над ней и ничего не делает
  if (game.domeOpenAt != null && game.elapsed - game.domeOpenAt < DOME.rise[1]) return;
  const target = bossTarget(queen);
  if (!target) return;
  // Кружит вокруг цели на расстоянии ~400, медленнее в ярости не становится — наоборот, быстрее
  state.angle += dt * (enraged ? 0.55 : 0.4);
  const orbit = state.mode === "ringCharge" || state.mode === "ring" ? 260 : 420;
  const goalX = target.x + Math.cos(state.angle) * orbit;
  const goalY = target.y + Math.sin(state.angle) * orbit * 0.8;
  const dx = goalX - queen.x;
  const dy = goalY - queen.y;
  const length = Math.hypot(dx, dy);
  const step = Math.min(length, queen.baseSpeed * (enraged ? 1.15 : 0.9) * dt);
  if (length > 1) {
    queen.x = Math.max(60, Math.min(game.map.width - 60, queen.x + dx / length * step));
    queen.y = Math.max(60, Math.min(game.map.height - 60, queen.y + dy / length * step));
  }
  const aimX = target.x - queen.x;
  const aimY = target.y - queen.y;
  const aimLength = Math.hypot(aimX, aimY) || 1;
  queen.aimX = aimX / aimLength;
  queen.aimY = aimY / aimLength;
  controls.aimX = target.x;
  controls.aimY = target.y;

  state.timer -= state.mode === "idle" ? dt * bossPace() : dt;
  if (state.mode === "idle") {
    if (state.timer > 0) return;
    state.cycle += 1;
    const pick = state.cycle % 3;
    if (pick === 1 && dronesAlive() < (enraged ? 10 : 7)) {
      state.mode = "call";
      state.timer = 1.2;
      playSound("railCharge", queen);
    } else if (pick === 2 || !enraged) {
      state.mode = "shards";
      state.shots = enraged ? 3 : 2;
      state.shotTimer = 0.2;
    } else {
      state.mode = "ringCharge";
      state.timer = 1;
      playSound("railCharge", queen);
    }
  } else if (state.mode === "call") {
    if (state.timer <= 0) {
      // Цистерны станции взорваны (доп. задание) — рою нечем заправиться: дронов вдвое меньше
      const count = Math.ceil((enraged ? 5 : 4) / (bossDisarmed("drones") ? 2 : 1));
      for (let index = 0; index < count; index += 1) {
        const angle = index * Math.PI * 2 / count;
        spawnEnemy({ type: "drone", x: queen.x + Math.cos(angle) * 70, y: queen.y + Math.sin(angle) * 70, escort: 5 + index * 1.2, queen });
      }
      announce(words.call || TEXT.campaign["queenController.3"]);
      playSound("teslaZap", queen);
      state.mode = "idle";
      state.timer = enraged ? 2.2 : 3;
    }
  } else if (state.mode === "shards") {
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = 0.45;
      state.shots -= 1;
      const count = enraged ? 7 : 5;
      const spread = 0.8;
      const base = Math.atan2(aimY, aimX) + (state.shots % 2 ? 0.06 : -0.06);
      for (let index = 0; index < count; index += 1) {
        spawnBullet(queen, base - spread / 2 + spread * index / (count - 1), { speed: 470, damage: 1, range: 1000, radius: 8, coverDamage: 1, knockback: 8 });
      }
      queen.recoil = 1;
      playSound("smokeShot", queen);
      if (state.shots <= 0) {
        state.mode = "idle";
        state.timer = enraged ? 1.8 : 2.6;
      }
    }
  } else if (state.mode === "ringCharge") {
    if (state.timer <= 0) {
      state.mode = "ring";
      state.shots = 2;
      state.shotTimer = 0;
    }
  } else if (state.mode === "ring") {
    state.shotTimer -= dt;
    if (state.shotTimer <= 0) {
      state.shotTimer = 0.5;
      state.shots -= 1;
      const count = 16;
      const offset = state.shots * Math.PI / count;
      for (let index = 0; index < count; index += 1) {
        spawnBullet(queen, offset + index * Math.PI * 2 / count, { speed: 280, damage: 1, range: 900, radius: 9, coverDamage: 1, knockback: 10 });
      }
      playSound("teslaZap", queen);
      shakeScreen(6, queen);
      if (state.shots <= 0) {
        state.mode = "idle";
        state.timer = 2.4;
      }
    }
  }
}

// --- Рождество: бронесани «Бубенчик» ---
// Паровоз-сани ездит по кольцу вокруг площади (track — замкнутая линия), за ним — вагоны с пушками.
// Пока цел хоть один вагон, «Бубенчик» под бронёй (урон ×0.25, «· ВАГОНЫ» на полосе). Приёмы по очереди:
// салют (снаряды навесом по отряду, метки падения видны), мины-подарки на путь, гудок и разгон (таранит
// вдвое больнее). На половине прочности прицепляет два новых вагона. Кто стоит на пути — получает таран.
const WAGON_GAP = 88;
const WAGON_WEAPONS = ["scatter", "smoke", "hornet", "tesla", "smoke"];

function trackLength(track, open = false) {
  const lengths = [0];
  for (let index = 1; index <= track.length - (open ? 1 : 0); index += 1) {
    const a = track[index - 1];
    const b = track[index % track.length];
    lengths.push(lengths[index - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return lengths;
}

function trackPoint(train, s) {
  const { track, lengths } = train;
  const total = lengths[lengths.length - 1];
  const at = train.open ? Math.max(0, Math.min(total, s)) : ((s % total) + total) % total;
  let index = 1;
  while (index < lengths.length - 1 && lengths[index] < at) index += 1;
  const a = track[index - 1];
  const b = track[index % track.length];
  const span = lengths[index] - lengths[index - 1] || 1;
  const t = (at - lengths[index - 1]) / span;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

function setupSleigh(loco, spec) {
  Object.assign(loco, { kind: "sleigh", immovable: true, noRegen: true, baseSpeed: 0, scale: loco.radius / 20, controller: sleighController });
  const train = { track: spec.track, lengths: trackLength(spec.track), s: 0 };
  // Встаём на ближайшую к месту появления точку пути
  let best = Infinity;
  for (let index = 0; index < spec.track.length; index += 1) {
    const distance = Math.hypot(spec.track[index].x - spec.x, spec.track[index].y - spec.y);
    if (distance < best) {
      best = distance;
      train.s = train.lengths[index];
    }
  }
  loco.bossState = { mode: "calm", train, wagons: [], hits: new Map() };
  game.boss = loco;
  // Мирный «Бубенчик» (финал «Рождества», площадь): катается по кольцу, не стреляет, не таранит больно;
  // паровоз урона не получает (вагоны — получают, см. coupleWagons), боты отряда его не трогают. Цель сцены (bellDepart) потом уводит его с кольца
  Object.assign(loco, { damageScale: 0, watching: true });
  loco.spawnAt = trackPoint(train, train.s);
  // Вагоны прицепляем после того, как паровоз встал в список танков (spawnEnemy делает это сам)
  loco.pendingWagons = 3;
}

function coupleWagons(loco, count) {
  const state = loco.bossState;
  const start = state.wagons.length;
  for (let index = 0; index < count; index += 1) {
    const gap = start + index + 1;
    const spot = trackPoint(state.train, state.train.s - gap * WAGON_GAP);
    const wagon = spawnEnemy({ type: "wagon", x: spot.x, y: spot.y, train: loco, gap, weapon: WAGON_WEAPONS[(start + index) % WAGON_WEAPONS.length] });
    // Вагон можно подбить (первый подбитый — сигнал цели сцены bellDepart), но боты отряда по нему не стреляют
    Object.assign(wagon, { watching: true });
    state.wagons.push(wagon);
  }
}

function setupWagon(wagon, spec) {
  Object.assign(wagon, { kind: "wagon", immovable: true, noRegen: true, baseSpeed: 0, scale: wagon.radius / 20, controller: wagonController });
  wagon.weaponId = spec.weapon || "smoke";
  wagon.ammo = WEAPONS[wagon.weaponId].magazine;
  wagon.wagonState = { train: spec.train, gap: spec.gap };
}

function wagonController(wagon, dt) {
  const controls = wagon.controls;
  controls.fire = false;
  controls.reload = false;
  if (!wagon.alive) return;
  const loco = wagon.wagonState.train;
  if (!loco.alive) return;
  const state = loco.bossState;
  const spot = trackPoint(state.train, state.train.s - wagon.wagonState.gap * WAGON_GAP);
  wagon.x = spot.x;
  wagon.y = spot.y;
  ramTanks(loco, wagon, 0);
  // Мирный поезд: пушки вагонов только следят за отрядом
  const target = nearestTarget(wagon, wagon, 640);
  if (!target) return;
  controls.aimX = target.x;
  controls.aimY = target.y;
}

// Таран: танк отряда на пути паровоза или вагона получает урон и отлетает в сторону.
function ramTanks(loco, body, damage) {
  const state = loco.bossState;
  const now = game.mission.time;
  for (const actor of game.actors) {
    if (!actor.alive || actor.team !== 0 || actor.kind !== "tank") continue;
    const dx = actor.x - body.x;
    const dy = actor.y - body.y;
    const distance = Math.hypot(dx, dy) || 1;
    const reach = actor.radius + body.radius - 4;
    if (distance >= reach) continue;
    moveBody(actor, dx, dy, reach - distance + 2);
    if (damage <= 0 || now - (state.hits.get(actor) ?? -9) < 1) continue;
    state.hits.set(actor, now);
    damageActor(actor, damage, loco, { x: dx / distance, y: dy / distance }, 26);
    shakeScreen(6, actor);
  }
}

// Мирный «Бубенчик»: calm — едет по кольцу; leave — доезжает до съезда (state.exit.at — вершина кольца) и уходит
// по пути state.exit.path, разгоняясь; gone — уехал (стоит за краем карты)
const CALM_SPEED = 110;

function calmSleigh(loco, dt) {
  const state = loco.bossState;
  const armored = state.wagons.some((wagon) => wagon.alive);
  loco.swarmed = armored;
  if (state.mode === "gone") return;
  const train = state.train;
  const before = train.s;
  if (state.mode === "leave") state.speed = Math.min(state.exit.speed ?? 300, (state.speed ?? CALM_SPEED) + (state.exit.accel ?? 70) * dt);
  train.s += (state.speed ?? CALM_SPEED) * dt;
  // На кольце проехали вершину съезда — переходим на открытый путь: несколько вершин кольца позади (чтобы
  // вагоны стояли на своих местах), вершина съезда, дальше — съезд
  if (state.mode === "leave" && !train.open) {
    const total = train.lengths[train.lengths.length - 1];
    const mark = train.lengths[state.exit.at];
    const a = ((before % total) + total) % total;
    const b = ((train.s % total) + total) % total;
    const crossed = a <= b ? a < mark && b >= mark : a < mark || b >= mark;
    if (crossed) {
      const back = 10;
      const ring = train.track;
      const points = [];
      for (let k = back; k >= 0; k -= 1) points.push(ring[(state.exit.at - k + ring.length) % ring.length]);
      const track = [...points, ...state.exit.path];
      const over = b >= mark ? b - mark : b + total - mark;
      state.train = { track, lengths: trackLength(track, true), open: true, s: 0 };
      state.train.s = state.train.lengths[back] + over;
    }
  }
  const spot = trackPoint(state.train, state.train.s);
  loco.x = spot.x;
  loco.y = spot.y;
  loco.aimX = Math.cos(spot.angle);
  loco.aimY = Math.sin(spot.angle);
  loco.controls.moveX = loco.aimX;
  loco.controls.moveY = loco.aimY;
  ramTanks(loco, loco, 0);
  // Уехал: последний вагон за концом пути — все стоят там (за краем карты), их не видно
  if (state.train.open && state.train.s - state.wagons.length * WAGON_GAP >= state.train.lengths[state.train.lengths.length - 1]) state.mode = "gone";
}

// «Бубенчик» на площади (финал «Рождества», сцена 1): всегда мирный — катается по кольцу (calm), по цели сцены уходит
// с кольца (leave) и скрывается (gone). Старого боя на кольце нет.
function sleighController(loco, dt) {
  const controls = loco.controls;
  controls.fire = false;
  controls.reload = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!loco.alive) return;
  if (loco.pendingWagons) {
    coupleWagons(loco, loco.pendingWagons);
    loco.pendingWagons = 0;
  }
  calmSleigh(loco, dt);
}

// --- Охота на командира ---
// Командир сидит в укрытии и отстреливается (обычный бот с приказом guard). Если отряд подъехал близко
// или он потерял треть прочности — удирает по дороге к следующему укрытию. Добрался до последнего — ушёл.
function commanderController(boss, dt) {
  const hunt = boss.hunt;
  const spec = hunt.spec;
  const controls = boss.controls;
  if (!boss.alive) return;
  if (!hunt.running) {
    updateBot(boss, dt);
    hunt.grace = Math.max(0, hunt.grace - dt);
    const close = game.actors.some((actor) => actor.alive && actor.team === 0 && actor.kind === "tank" &&
      Math.hypot(actor.x - boss.x, actor.y - boss.y) < (spec.spook || 420));
    const hurt = boss.health <= hunt.healthAtHideout - boss.maxHealth / 3;
    if (hunt.grace === 0 && (close || hurt) && hunt.hideout < spec.routes.length) {
      hunt.running = true;
      hunt.path = spec.routes[hunt.hideout];
      hunt.step = 1;
      const last = hunt.hideout === spec.routes.length - 1;
      announce(last ? TEXT.campaign["commanderController.1"](boss.name) : TEXT.campaign["commanderController.2"](boss.name));
      playSound("flagTake", boss);
      // Вертолёт раскручивает винты (L3): командир едет к нему
      const heli = game.map.helicopter;
      if (last && heli) {
        game.heliSpin = Math.max(game.heliSpin, 0.6);
        playSound("heliSpool", heli);
      }
    }
    return;
  }
  // Удирает: едет по точкам маршрута и отстреливается от ближайшего
  const heli = game.map.helicopter;
  if (heli && hunt.hideout === spec.routes.length - 1 && game.heliSpin < 1 && Math.hypot(heli.x - boss.x, heli.y - boss.y) < 650) {
    game.heliSpin = 1;
    playSound("heliSpool", heli);
  }
  const point = hunt.path[hunt.step];
  const dx = point.x - boss.x;
  const dy = point.y - boss.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 40) {
    hunt.step += 1;
    if (hunt.step >= hunt.path.length) {
      hunt.running = false;
      hunt.hideout += 1;
      hunt.grace = 4;
      hunt.healthAtHideout = boss.health;
      boss.order = { type: "guard", post: { x: boss.x, y: boss.y }, radius: 380 };
      game.mission.events.add("hideout:" + hunt.hideout);
      if (hunt.hideout >= spec.routes.length) {
        // Сел в вертолёт — тот улетает (L3)
        // (одноразовый — иначе его, «живого», вернули бы на место возрождения); итоги — когда вертолёт улетел
        if (heli) {
          boss.disposable = true;
          boss.alive = false;
          game.heliGoneAt = game.elapsed;
          playSound("heliTakeoff", heli);
        }
        failMission(TEXT.campaign["commanderController.3"](boss.name), heli ? 4.2 : END_DELAY);
      } else {
        announce(TEXT.campaign["commanderController.4"](boss.name));
      }
    }
  }
  controls.moveX = dx / (distance || 1);
  controls.moveY = dy / (distance || 1);
  const threat = nearestTarget(boss, boss, 520);
  controls.fire = false;
  if (threat) {
    controls.aimX = threat.x;
    controls.aimY = threat.y;
    controls.fire = hasLineOfFire(boss, threat);
    if (boss.ammo === 0) controls.reload = true;
  } else {
    controls.aimX = boss.x + controls.moveX * 100;
    controls.aimY = boss.y + controls.moveY * 100;
  }
}

// --- Куда ехать ботам в миссии ---
function nearestTarget(actor, center, radius) {
  let best = null;
  let bestDistance = radius;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team || other.watching || other.frozen > 0 || hiddenBySmoke(other, actor)) continue;
    const distance = Math.hypot(other.x - center.x, other.y - center.y);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

function botGoal(actor) {
  const mission = game.mission;
  if (actor.team === 0) return allyGoal(actor);
  // Задание может само вести соперников (снежки — каждый сам за себя)
  const rival = mission.objective && mission.objective.rivalGoal ? mission.objective.rivalGoal(actor) : null;
  if (rival) return rival;
  const order = actor.order || { type: "hunt" };
  const carrier = game.flags[0] && game.flags[0].state === "carried" ? game.flags[0].carrier : null;
  if (carrier && order.type !== "guard") return { target: carrier, engage: true };
  if (order.type === "patrol") return patrolGoal(actor);

  if (order.type === "guard") {
    const intruder = nearestTarget(actor, order.post, order.radius * sightOf(actor));
    if (intruder) return { target: intruder, engage: true };
    // Обидчик рядом — отвечаем, даже если он стреляет издалека.
    const attacker = actor.lastAttacker;
    if (attacker && attacker.alive && Math.hypot(attacker.x - actor.x, attacker.y - actor.y) < 900 &&
        game.elapsed - actor.lastDamageAt < 6) {
      return { target: attacker, engage: true };
    }
    return { target: order.post, hold: true, patrol: Math.min(180, order.radius * 0.35) };
  }
  if (order.type === "siege" && mission.objectiveActor && mission.objectiveActor.alive) {
    const defender = nearestTarget(actor, actor, 350 * sightOf(actor));
    if (defender && defender.kind === "tank") return { target: defender, engage: true };
    return { target: mission.objectiveActor, engage: true };
  }
  if (order.type === "points" && game.points.length) return pointGoal(actor);
  if (order.type === "mend") {
    const goal = mendGoal(actor);
    if (goal) return goal;
  }
  if (order.type === "follow" && order.follow.alive) {
    // Охрана рудовоза: едет рядом и бьёт тех, кто подъехал к нему.
    const raider = nearestTarget(actor, order.follow, order.radius * sightOf(actor));
    if (raider) return { target: raider, engage: true };
    return { target: order.follow, escort: true };
  }
  const enemy = nearestEnemy(actor);
  return enemy ? { target: enemy, engage: true } : { target: order.post, hold: true, patrol: 160 };
}

function allyGoal(actor) {
  // Цель миссии может сама вести своих ботов (к крюкам на ленте — цель gornHooks)
  const steer = game.mission.objective && game.mission.objective.allyGoal ? game.mission.objective.allyGoal(actor) : null;
  if (steer) return steer;
  if (actor.carrying && game.zones[0]) return { target: game.zones[0], rush: true };
  if (game.points.length) return pointGoal(actor);
  const player = game.player;
  const leader = player.alive ? player : null;
  const enemy = nearestTarget(actor, leader || actor, 560);
  if (enemy) return { target: enemy, engage: true };
  if (game.flags[0] && game.flags[0].state === "dropped") return { target: game.flags[0], rush: true };
  if (leader) return { target: leader, escort: true };
  const objective = game.mission.objectiveActor;
  if (objective && objective.alive) return { target: objective, escort: true };
  return { target: actor, hold: true };
}

// --- Ход миссии ---
// Сообщение миссии или волны; from — кто говорит по рации.
function say(entry) {
  // Подсказка о кнопке модуля — под то, на чём сейчас играют (js/tutorial.js)
  const text = typeof entry.text === "function" ? entry.text(moduleKeys()) : entry.text;
  announce(entry.from ? entry.from + ": " + text : text, undefined, Boolean(entry.urgent));
}

function updateMission(dt) {
  const mission = game.mission;
  updateSceneFade(dt, mission);
  mission.time += dt;
  // Сцена уже уходит в затемнение — её реплики больше не звучат (иначе всплывут в следующей сцене)
  const teaching = Boolean(game.tutorial);
  if (teaching) mission.taught = true;
  for (const message of mission.transition ? [] : mission.messages) {
    // Пока идёт обучение, в рации тихо: остальные реплики — после него
    if (!message.shown && mission.time >= message.at && !(teaching && message.at > 1)) {
      message.shown = true;
      if (!(mission.taught && message.basics)) say(message);
    }
  }
  if (!mission.ending && !mission.transition) updateWaves(dt, mission);
  updateWaveFx(mission);
  updateStrike();
  updateStorm(dt, mission);
  updateDawn(dt, mission);
  mission.objective.update(dt);
  updateWastes(mission);
  if (!mission.ending && !mission.transition) updateSideQuests(mission, SIDE_API, dt);
  updateHelpDrones(dt, mission);
  updatePresses();
  updatePistons();
  updateTeleports(dt);
  updateGlitchFloor(dt, mission.def.glitchFloor, mission);
  updateGlitchTiles(dt);
  openGates(mission);
  game.sideItems = [...(mission.objective.items ? mission.objective.items() : []), ...sideItems(mission)];
  game.zones = [...mission.baseZones, ...sideZones(mission)];
  const taught = updateTutorial(dt); // обучение в первом бою (js/tutorial.js)
  if (taught) say({ from: CAST.gaika, text: taught });

  // Подбитые враги исчезают с поля (взрыв остаётся эффектом).
  if (game.actors.some((actor) => actor.disposable && !actor.alive)) {
    game.actors = game.actors.filter((actor) => !actor.disposable || actor.alive);
  }

  const markers = [...(mission.objective.markers ? mission.objective.markers() : []), ...sideMarkers(mission)];
  if (mission.def.objective.type === "eliminate" && enemiesAlive() <= 3) {
    for (const actor of game.actors) {
      if (actor.team === 1 && actor.alive && !actor.side) markers.push({ x: actor.x, y: actor.y, color: actor.palette.color, label: "•" });
    }
  }
  markNextArea(dt, mission, markers);
  markBossArea(mission, markers);
  game.markers = markers;

  if (mission.ending) {
    mission.ending.timer -= dt;
    if (mission.ending.timer <= 0 && !mission.finished) finishMission(mission.ending.success, mission.ending.reason);
  }
}

// «Уничтожить всех»: живых врагов нет, а следующая волна ждёт, пока в её участок кто-то въедет, —
// участок отмечен кругом «▶ Сюда», стрелкой у края экрана и на мини-карте, раз — подсказка в рации.
// Иначе игрок перебил всех издалека и стоит, не зная, куда ехать.
const GOAL_COLOR = "#ffd15f";
// Уровень с боссом: участок, въезд в который вызывает босса, виден с самого начала —
// круг «☠ Босс» на поле, стрелка у края экрана и точка на мини-карте. Пропадает, когда босс вышел.
const BOSS_TYPES = ["boss", "fort", "gorn", "sboy", "queen", "sleigh", "swarmMother"];
const BOSS_COLOR = "#ff5a4f";
function markBossArea(mission, markers) {
  if (mission.ending) return;
  for (const wave of mission.waves) {
    if (wave.started || !wave.zone || !wave.enemies.some((spec) => BOSS_TYPES.includes(spec.type))) continue;
    const { x, y, r } = wave.zone;
    game.zones.push({ x, y, r, color: BOSS_COLOR, label: TEXT.campaign["markBossArea.label"] });
    markers.push({ x, y, color: BOSS_COLOR, label: "☠", goal: true });
  }
}

function markNextArea(dt, mission, markers) {
  if (mission.def.objective.type !== "eliminate" || mission.ending || enemiesAlive() > 0) {
    mission.clearFor = 0;
    return;
  }
  mission.clearFor = (mission.clearFor || 0) + dt;
  if (mission.clearFor < 1.5) return;
  const wave = mission.waves.find((other) => !other.started && other.zone && other.enemies.length && other.delayLeft == null);
  if (!wave) return;
  const { x, y, r } = wave.zone;
  game.zones.push({ x, y, r, color: GOAL_COLOR, label: TEXT.campaign["markNextArea.label"] });
  markers.push({ x, y, color: GOAL_COLOR, label: "▶", goal: true });
  if (!wave.goalHinted) {
    wave.goalHinted = true;
    announce(TEXT.campaign["markNextArea.1"]);
  }
}

function onMissionKill(killer, victim) {
  const mission = game.mission;
  if (victim.structure) removeStructureWall(victim);
  // Цистерна или склад снарядов (доп. задание «диверсия») взрывается по площади (UPDATE.md, U1)
  if (victim.explosive) fuelBlast(victim.x, victim.y, killer, 1.3);
  if (mission.objective.onKill) mission.objective.onKill(victim);
  if (!mission.ending) sideOnKill(mission, victim, killer);
  // Выпадение «Урон ×4» (DLC «Защитница Пустошей», QUAD в js/combat.js); первый раз — наверняка и с подсказкой
  // Мираж (уровень «Миражи») тает: без выпадения, только подпись
  if (victim.mirage) floatText(victim.x, victim.y - 34, TEXT["world:wastes"]["mirage.pop"], "#fff3b0");
  if (mission.def.quadDrops && victim.team === 1 && victim.kind === "tank" && !mission.ending && !victim.mirage) {
    const teach = mission.def.quadDrops.teach && !mission.quadTaught;
    if (teach || Math.random() < QUAD.chance) {
      dropQuad(victim.x, victim.y, victim.layer || 0);
      if (teach) {
        mission.quadTaught = true;
        say(mission.def.quadDrops.teach);
      }
    }
  }
  if (victim.team === 1 && killer && killer.team === 0) {
    mission.kills += 1;
    // В счёт заданий мира — тот, кто стоял здесь по замыслу миссии: иначе на разной сложности задания шли бы по-разному
    const type = victim.plannedType || victim.enemyType;
    if (type) mission.killsByType[type] = (mission.killsByType[type] || 0) + 1;
    game.scores[0] += 1;
  }
  if (mission.ending || mission.transition) return;
  if (victim.human) {
    mission.lives -= 1;
    if (mission.lives <= 0) {
      victim.respawnTimer = Infinity;
      failMission(TEXT.campaign["onMissionKill.1"]);
    } else {
      announce(TEXT.campaign["onMissionKill.2"](killer ? TEXT.campaign["onMissionKill.1#2"](killer.name) : TEXT.campaign["onMissionKill.2#2"], mission.lives), victim);
    }
  } else if (victim === mission.objectiveActor) {
    failMission(mission.def.objective.lost || TEXT.campaign["onMissionKill.3"](victim.name));
  }
}

function completeMission(reason = TEXT.campaign["completeMission.1"]) {
  const mission = game.mission;
  if (mission.ending || mission.transition) return;
  if (mission.def.scenes && !mission.def.lastScene) {
    startSceneTransition(reason);
    return;
  }
  // victoryFx: { delay, fx } — праздник на победу (Y3, «Ярмарка»: ёлка зажигается, салют); итоги — через delay секунд
  const finale = mission.def.victoryFx;
  mission.ending = { success: true, reason, timer: finale ? finale.delay : END_DELAY };
  if (finale) runWaveFx({ fx: finale.fx }, mission);
  // Реплика праздника (S2: Тихон зажёг ёлку)
  if (finale && finale.text) say(finale);
  // Сцена кончается тишиной (финал «Завода»: белый экран, музыка оборвалась)
  if (!mission.def.quietEnd) playSound("pointCaptured");
  if (reason) announce(reason);
}

function failMission(reason, delay = END_DELAY) {
  const mission = game.mission;
  if (mission.ending || mission.transition) return;
  mission.ending = { success: false, reason, timer: delay };
  announce(reason);
}

function finishMission(success, reason) {
  const mission = game.mission;
  mission.finished = true;
  game.phase = "finished";
  game.winnerTeam = success ? 0 : 1;
  const def = mission.def;
  const humans = game.actors.filter((actor) => actor.human);
  // Миссия «по местам» (снежки): таблица мест, а звёзды и строка итогов — по лучшему своему месту (placeResult)
  const standings = mission.objective.results ? mission.objective.results() : null;
  const places = standings ? placeResult({ success, standings }) : null;
  const stars = places ? places.stars : [success, success && !mission.carry.deaths && humans.every((actor) => actor.deaths === 0), success && thirdStar(def, mission)];
  const count = stars.filter(Boolean).length;
  // Миссия из сцен: доп. задания и находка прошлых сцен — тоже в итогах
  const side = [...mission.carry.side, ...sideResults(mission)];
  const relic = mergeRelic(mission.carry.relic, relicResult(mission));
  if (def.scenes) checkpoint = success ? null : { id: def.id, index: def.sceneIndex, carry: mission.carry };
  // Задания мира: что было выполнено до этой миссии — чтобы показать новые в итогах
  const world = WORLDS.find((candidate) => candidate.id === def.world);
  const before = world ? worldQuestsDone(world) : [];
  // Новые модули: награда за первую победу в этой миссии
  const firstWin = success && !(loadProgress()[def.id] > 0);
  const newModules = success ? Object.keys(MODULE_REWARDS).filter((id) => MODULE_REWARDS[id].mission === def.id && moduleLocked(id)) : [];
  recordKills(def.world, mission.killsByType);
  if (success) {
    saveStars(def.id, count);
    saveSideDone(def.id, side.filter((quest) => quest.done).map((quest) => quest.id));
    if (relic && relic.found) saveRelic(def.id);
  }
  const worldQuests = world ? (world.quests || []).filter((quest) => !before.includes(quest.id) && worldQuestsDone(world).includes(quest.id)).map((quest) => quest.title) : [];
  playSound(success ? "victory" : "defeat");
  updateHud();
  const info = {
    id: def.id,
    success,
    reason,
    stars,
    labels: starLabels(def),
    title: def.title,
    time: formatClock(mission.baseTime + mission.time),
    kills: mission.kills,
    scene: def.scenes && !success ? def.sceneIndex : null, // «Ещё раз» — с этой сцены
    side,
    relic: relic && success ? relic : relic && relic.found ? { ...relic, lost: true } : null,
    world: def.world,
    killsByType: mission.killsByType,
    worldQuests,
    nextId: success ? nextMissionId(def.id) : null,
    finale: Boolean(success && def.finale),
    // Катсцена перед итогами (ui.js, playCutscene): финал DLC — всегда, сцена-диалог миссии — после первой победы
    outro: success ? def.outro || (firstWin && def.dialogAfter) || null : null,
    outroMusic: def.outro ? def.outroMusic || "sad" : null,
    newModules, // катсцена перед итогами (ui.js, playCutscene)
    // Таблица мест (снежки); гость пересчитает свои строку итогов и звёзды (netplay.js)
    standings,
    summary: places ? places.summary : null,
    storyAfter: success ? def.storyAfter || null : null
  };
  recordEvent(["missionResult", info]); // гостям сетевой игры
  showMissionResult(info);
}

// Итог «по местам» (снежки) для этого экрана: лучшая своя строка таблицы (mine) → строка итогов и звёзды:
// ★ доиграл, ★★ в тройке, ★★★ первое место. Гость перед этим отмечает свои строки сам (netplay.js)
export function placeResult(info) {
  const best = info.standings.find((row) => row.mine);
  const place = best ? best.place : 0;
  info.stars = [info.success, info.success && place > 0 && place <= 3, info.success && place === 1];
  info.summary = best ? TEXT["winter-7"]["result.summary"](best.place, info.standings.length, best.points, best.frozen) : null;
  return info;
}

function thirdStar(def, mission) {
  if (def.star3.type === "time") return mission.baseTime + mission.time <= def.star3.value;
  if (def.star3.type === "objective") return Boolean(mission.objective.star3 && mission.objective.star3());
  const actor = mission.objectiveActor;
  return Boolean(actor && actor.alive && actor.health / actor.maxHealth >= def.star3.value);
}

// --- Строка счёта над полем ---
function hudChips() {
  const mission = game.mission;
  if (!mission) return [];
  // Задание без жизней и общего времени (снежки): только его таблички
  if (mission.objective.bareHud) return mission.objective.chips();
  const hearts = "♥".repeat(Math.max(0, mission.lives)) + "♡".repeat(Math.max(0, mission.maxLives - mission.lives));
  const chips = [{ text: hearts, color: "#ff6b78", hearts: true }, ...mission.objective.chips(), ...sideChips(mission)];
  // Огневая поддержка (награда доп. задания): готова или сколько ждать
  const strike = strikeLeft();
  if (strike !== null) chips.push({ text: strike > 0 ? TEXT.support.cooldown(Math.ceil(strike)) : TEXT.support.ready, color: strike > 0 ? "#8d9aa8" : "#ff9f43" });
  const star3 = mission.def.star3;
  chips.push({
    text: formatClock(mission.baseTime + mission.time) + (star3.type === "time" ? " · ★ " + formatClock(star3.value) : ""),
    color: star3.type === "time" && mission.baseTime + mission.time > star3.value ? "#8d9aa8" : "#ffd15f",
    timer: true
  });
  return chips;
}
