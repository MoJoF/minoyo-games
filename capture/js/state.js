// --- СОСТОЯНИЕ МАТЧА ---
// Один общий объект: его читают все модули. Симуляция ведётся на этом устройстве
// (позже то же самое будет считать сервер, а гости — только рисовать снимки).

export const game = {
  phase: "menu", // menu | running | paused | finished
  modeDef: null,
  map: null,
  settings: null,
  elapsed: 0,
  timeLeft: Infinity,
  actors: [],
  player: null,
  locals: [], // танки других игроков у этого же экрана (js/couch.js)
  teams: [], // [{ index, name, palette }]
  scores: [],
  bullets: [],
  mines: [], // мины-модули на земле
  gadgets: [], // устройства модулей: дым, турель, приманка, гарпун (js/modules.js)
  storm: 0, // песчаная буря 0…1 (кампания, мир «Пустыня»)
  bossFx: null, // боссы сценами (js/boss-common.js): простые данные сцены — у гостя из снимка bf
  dawn: 0, // рассвет 0…1: ночная тьма тает («Зимовье», mission.dawn)
  scrollX: null, // бегущий экран («Конвейер», DLC «Сбой»): левее этой линии — завеса сбоя
  scrollY: null, // погоня сверху вниз (туннель финала «Завода»): выше этой линии — стена с измельчителем
  grinderSpin: 0, // измельчитель на стене: 1 — крутится, 0 — замер
  floorDrop: null, // провал пола под отрядом: { t — секунды с начала, holes: [[x, y], …] }
  tutorial: null, // обучение в первом бою (js/tutorial.js)
  split: false, // экран разделён между игроками у одного экрана (render.js)
  cameraFocus: null, // сцена показывает точку { x, y, r }: камера переезжает к ней (render.js)
  lasers: [], // лазеры «Горна» по меткам: { x, y, r, warn — секунд до удара, life — сколько ещё горит луч }
  ambientShake: 0, // постоянная лёгкая тряска камеры в сцене (def.ambientShake)
  alarm: false, // тревога: воет сирена, мигает красный свет, основной свет приглушён (финал «Завода»)
  musicOff: false, // сцена выключила музыку
  gravityDir: 1, // вид сбоку: 1 — гравитация вниз, −1 — вверх (js/side.js)
  gravityWarn: 0, // сколько секунд до переворота гравитации (надпись на экране)
  pistonStarts: [], // поршни карты (js/pistons.js): когда начали бить, по часам хоста; null — ещё нет
  closingWalls: 0, // стены комнаты сдвигаются (0…1, финал «Завода», цель gornPress)
  railsOpen: [], // крюки на ленте (js/hooks.js): по каждой линии map.rails — можно ли уже цепляться
  factoryHum: false, // звуки цеха (гул, лязг) — пока нет тревоги (финал «Завода», сцена с крюками)
  hold: false, // отряд завис в воздухе: танки стоят, только крутят башню (финал «Завода», фаза 3, js/side.js heldInAir)
  pipe: null, // падение в трубе (фаза 3): { t — секунд падения, out — 0…1 труба уходит вверх, hover — зависание }
  reveal: null, // x, до которого появились полки appear (фаза 3: платформы появляются перед танком)
  runner: null, // «карманный» мир: платформа раннера { x — левый край, speed, w } (танки на ней — game.hold)
  fires: [], // огонь для красоты (UPDATE.md, U2: горящий дом): [{ x, y, r, until }] — урона нет
  treeLitAt: null, // когда зажглась ёлка на победе «Ярмарки» (Y3; render.js — свет и гирлянда)
  trains: [], // поезда (UPDATE.md, P1): [{ x, front, speed, cars, carLength, at, crossing }] — едут с севера на юг
  wastesHits: [], // DLC «Защитница Пустошей» (js/wastes.js): камни и солнечные зайчики [{ kind, x, y, at, sx, sy, hit }]
  iceFx: [], // «Ледяное озеро» (I1–I2): [{ kind: "crack", x, y, x2, y2, at } | { kind: "hole", x, y, r, at, sinkId }]
  aurora: null, // северное сияние (I3): { at, time }
  holdProgress: 0, // оборона: сколько удержали, 0…1 (K1: свет в окнах заводоуправления)
  oasis: null, // оазис (O1–O2): { x, y, r, stage, at } — у воды буря слабее, вокруг растёт зелень, насос бьёт фонтаном
  townLights: [], // огни Звонца (S1): [{ x, y, r, garlands, at }] — от точки волной загораются фонари, окна, гирлянды
  archFalls: [], // упавшие арки «Каньона Ветров» (W2): [{ id арки из map.arches, at }]
  pressesOff: [], // группы остановленных прессов (P1, «Цех прессов»: пульты взорваны)
  hermeticAt: null, // когда начали открываться гермоворота ядра (P3, «Цех прессов»: победа)
  carts: [], // вагонетки «Рудника» (G2): [{ id из map.carts, at — когда толкнули, crashed }]
  derricks: [], // упавшие буровые вышки (G3) и мачты антенн (A1): [{ x, y, angle, at, kind }]
  mineCollapsedAt: null, // когда обвалилась шахта (G1)
  alarmAt: null, // когда в крепости подняли тревогу (T1, «Крепость на холме»)
  domeOpenAt: null, // когда раскрылся купол станции (L2, «Метель»)
  anvil: null, // туннели под «Наковальней» (§29, js/anvil.js): { mask, collapseAt, fallAt, total, rocks }
  heliSpin: 0, // винты вертолёта (L3): 0 — малый газ, 0.6 — командир едет к вертолёту, 1 — он рядом
  heliGoneAt: null, // когда вертолёт улетел (командир ушёл)
  catHopAt: null, // когда мешок с котом последний раз подпрыгнул (L4, «Украденные подарки»)
  catRun: null, // кот выскочил из мешка: { x, y, tx, ty, at }
  lodgeLitAt: null, // когда в избе затопили печь (N1, «Зимовье»)
  flares: [], // сигнальные ракеты (N2): { x, y, at, time, from }
  beaconsOff: [], // погасшие фонари станции (A2): [{ group, at }]
  oreWrecks: [], // опрокинутые рудовозы (D1): [{ x, y, angle, at }]
  pressPause: null, // рубильник (F1): { group, at, until, before } — часы завода; before — сколько стояли раньше
  ladlePours: [], // опрокинутые ковши (F2): [{ index, at }]
  railSwitch: null, // стрелка (D2): { thrownAt, usedAt } — null, пока не трогали
  dronesLostUntil: null, // до какого времени дроны без связи (A3)
  fellTrees: [], // поваленные деревья «Обоза» (B1): [{ id из map.fells, at, health, hitAt }] — завал поперёк дороги
  avalanches: [], // лавины «Перевала» (V1): [{ id козырька, at, cx, y0, w0, y2, w2, pile }] — полоса схода и сугроб после
  villagers: [], // жители Сосновки («Обоз», B2): [{ at, x, y — грузовик, menders, wavers — двери [{ x, y }], time }]
  deer: [], // олени («Санный путь», C2): стада [{ id, x0, y0, x1, y1, at, time, count }] — бегут через дорогу, не мешают
  blizzard: null, // метель в ночном лесу (js/boiler.js): { power 0…1, wx, wy — куда дует, speed — снос, ед/с }
  pass: null, // перевал «Рождества» (js/pass.js): мир едет навстречу саням { dist — сколько проехали, speed }
  puzzle: null, // «карманный» мир: повороты четырёх секций головоломки (0…3, по 90°), 0 — на месте
  gbSpin: false, // секции крутятся сами (последняя консоль разбита)
  gbBreak: 0, // пиксельный мир распадается: 0…1
  teleports: [], // площадки-телепорты с флагом open («Память», js/teleports.js)
  glitchTiles: [], // глитч-плитки пола («Сбой», js/sboy.js)
  inverted: 0, // сколько ещё секунд управление наоборот (босс «Сбой»)
  invertWarn: 0, // через сколько секунд поменяются оси
  beams: [],
  effects: [],
  flags: [],
  points: [],
  pickups: [],
  obstacles: [],
  obstacleVersion: 0,
  debris: [], // обломки разрушенных домов, деревьев и ящиков на земле (js/breakables.js)
  brokenIds: [], // id разрушенных (для гостя)
  fade: null, // затухание экрана между сценами миссии: { alpha 0…1, color "black" | "white" } (campaign.js)
  controlsLocked: false, // переход между сценами: танки игроков стоят и не стреляют
  worldHold: 0, // пауза мира, с (финал «Завода»: «Оглушение» зарядилось): всё стоит, match.js
  timeScale: 1, // замедление времени (финал «Завода»: консоль 2 сбита), match.js
  usedBases: [],
  guardian: null,
  diamond: null,
  companion: null,
  status: "",
  announceTimer: 0,
  shake: 0,
  winnerTeam: null,
  pointTick: 0,
  mission: null, // состояние миссии кампании
  zones: [], // круги-цели на земле
  markers: [], // стрелки у края экрана
  sideItems: [], // вещи доп. заданий на земле: [вид, x, y]
  helpDrones: [], // дроны-помощники игроков (js/helpdrones.js)
  openGates: [], // id открытых ворот завода (js/factory.js)
  netClock: null, // у гостя — время боя хоста из снимков (прессы завода идут по нему)
  boss: null,
  demo: false, // бой ботов за главным меню (js/demo.js)
  demoOver: false,
  spectate: null, // точка, за которой смотрит камера, когда своего танка нет
  activeLayer: 0, // слой карты, который сейчас считается или рисуется (js/layers.js)
  skirmish: null, // свободный бой команда на команду: турели, наёмники, знамя (js/skirmish.js)
  fortress: null // «Защита крепости»: крепости команд и выбывшие (js/fortress.js)
};

export function resetGameState() {
  Object.assign(game, {
    phase: "menu",
    modeDef: null,
    map: null,
    tutorial: null,
    sandbox: false, // «Песочница» свободного боя — без мини-карты (match.js)
    elapsed: 0,
    timeLeft: Infinity,
    actors: [],
    player: null,
    locals: [],
    teams: [],
    scores: [],
    bullets: [],
    mines: [],
    gadgets: [],
    unseated: [],
    storm: 0,
    bossFx: null,
    dawn: 0,
    scrollX: null,
    scrollY: null,
    grinderSpin: 0,
    floorDrop: null,
    split: false,
    cameraFocus: null,
    lasers: [],
    ambientShake: 0,
    alarm: false,
    musicOff: false,
    gravityDir: 1,
    gravityWarn: 0,
    pistonStarts: [],
    closingWalls: 0,
    railsOpen: [],
    factoryHum: false,
    hold: false,
    pipe: null,
    reveal: null,
    runner: null,
    blizzard: null,
    fires: [],
    treeLitAt: null,
    trains: [],
    wastesHits: [],
    deer: [],
    villagers: [],
    iceFx: [],
    aurora: null,
    avalanches: [],
    archFalls: [],
    fellTrees: [],
    carts: [],
    derricks: [],
    mineCollapsedAt: null,
    alarmAt: null,
    domeOpenAt: null,
    anvil: null,
    heliSpin: 0,
    heliGoneAt: null,
    catHopAt: null,
    catRun: null,
    lodgeLitAt: null,
    flares: [],
    beaconsOff: [],
    oreWrecks: [],
    pressPause: null,
    ladlePours: [],
    railSwitch: null,
    dronesLostUntil: null,
    pressesOff: [],
    hermeticAt: null,
    townLights: [],
    oasis: null,
    holdProgress: 0,
    pass: null,
    puzzle: null,
    gbSpin: false,
    gbBreak: 0,
    teleports: [],
    glitchTiles: [],
    inverted: 0,
    invertWarn: 0,
    beams: [],
    helpDrones: [],
    netClock: null,
    openGates: [],
    effects: [],
    flags: [],
    points: [],
    pickups: [],
    obstacles: [],
    debris: [],
    brokenIds: [],
    fade: null,
    controlsLocked: false,
    worldHold: 0,
    timeScale: 1,
    usedBases: [],
    guardian: null,
    diamond: null,
    companion: null,
    status: "",
    announceTimer: 0,
    shake: 0,
    winnerTeam: null,
    pointTick: 0,
  mission: null, // состояние миссии кампании
  zones: [], // круги-цели на земле
  markers: [], // стрелки у края экрана
  sideItems: [], // вещи доп. заданий на земле: [вид, x, y]
  boss: null,
  demo: false,
  demoOver: false,
  spectate: null,
  activeLayer: 0,
  skirmish: null, // свободный бой команда на команду: турели, наёмники, знамя (js/skirmish.js)
  fortress: null // «Защита крепости»: крепости команд и выбывшие (js/fortress.js)
  });
  game.obstacleVersion += 1;
}

export function teamPalette(team) {
  return game.teams[team] ? game.teams[team].palette : null;
}
