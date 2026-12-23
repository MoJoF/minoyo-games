// --- БОССЫ СЦЕНАМИ: КАРТЫ, ВОЛНЫ И РЕПЛИКИ ---
// Только данные: «Лесной Дредноут» (forest-6), «Наковальня» (desert-6) и «Метель» (winter-6) — по три сцены в каждой.
// Первая сцена — прежний бой (карта, волны, доп. задания и находка миссии), но босс не гибнет, а уходит на доле
// прочности leave.at; дальше — свой вид и свои правила. Логика — js/boss-*.js, рисование — js/render-boss-*.js.
// Зовёт missions.js: tools — его помощники (карты миров, враг e, только для «Полного боя» — more, точка p, CAST).
import { TEXT } from "./texts.js";

// Ничего лишнего, кроме того, что нужно движку от карты с видом сбоку (js/side.js)
function sideStage(spec) {
  const { id, label, width, height, theme, walls = [], ...rest } = spec;
  return {
    id, label, width, height, theme, side: true, groundScale: 0.2, guardian: null, bases: [], freeSpawns: [],
    walls, covers: [], ledges: [], lifts: [], pickups: [], points: [], roads: [], rivers: [], bridges: [], decor: [], ...rest
  };
}
const ledge = (x, y, w) => ({ x, y, w });

export function forestScenes(mission, { forestMap, themes, e, more, p, CAST }) {
  const text = (key) => TEXT["forest-6"][key];
  const talk = (index, music) => ({ lines: text("talk[" + index + "]"), music });

  // --- Сцена 2: состав лесовозов ---
  const DECK = 700;
  const wagons = [
    { x: 40, w: 780 }, { x: 940, w: 920 }, { x: 1990, w: 1000 }, { x: 3140, w: 560 }, { x: 4200, w: 880 }, { x: 5220, w: 680 }
  ];
  const logs = (x, w, h) => ({ kind: "rideLogs", x, y: DECK - h, w, h });
  const door = (id, x) => ({ id: "door-" + id, on: "diesel:" + id, x, y: DECK - 370, w: 28, h: 370, text: text("ride.door") });
  const doors = [door(0, 1800), door(1, 3630)];
  const deck = (x) => p(x, DECK - 26);
  const ride = sideStage({
    id: "forest-6-ride", label: text("ride.label"), width: 6500, height: 920, viewHeight: 700, theme: themes.forest,
    walls: [
      ...wagons.map((wagon) => ({ kind: "rideDeck", x: wagon.x, y: DECK, w: wagon.w, h: 46 })),
      logs(40, 84, 160),
      // Штабеля второй платформы: лесенкой вверх и вниз
      logs(1080, 126, 80), logs(1206, 210, 160), logs(1416, 126, 80),
      logs(4420, 168, 80),
      { kind: "rideCab", x: 5900, y: 420, w: 420, h: 326 },
      ...doors.map((gate) => ({ kind: "gate", gateId: gate.id, x: gate.x, y: gate.y, w: gate.w, h: gate.h }))
    ],
    gates: doors,
    ledges: [ledge(2130, 560, 210), ledge(2420, 490, 160), ledge(2730, 560, 230), ledge(4690, 540, 210)],
    // Связка брёвен на кране — через широкий разрыв
    lifts: [{ x: 3692, x2: 4056, w: 150, y1: DECK - 6, period: 7, offset: 0, beam: 330 }],
    saws: [
      { x1: 2130, x2: 2390, y: DECK - 12, r: 38, slot: 12, period: 3.8, offset: 0 },
      { x1: 2560, x2: 2850, y: DECK - 12, r: 38, slot: 12, period: 3.4, offset: 1.4 }
    ],
    vents: [
      { x: 3230, y: DECK, w: 40, h: 170, period: 3.2, on: 1, warn: 0.8, offset: 0 },
      { x: 4650, y: DECK, w: 40, h: 150, period: 3, on: 1, warn: 0.8, offset: 0.6 },
      { x: 4980, y: DECK, w: 40, h: 170, period: 3, on: 1, warn: 0.8, offset: 2 },
      { x: 5370, y: DECK, w: 42, h: 190, period: 3.3, on: 1.1, warn: 0.9, offset: 0 },
      { x: 5530, y: DECK, w: 42, h: 190, period: 3.3, on: 1.1, warn: 0.9, offset: 1.1 },
      { x: 5680, y: DECK, w: 42, h: 190, period: 3.3, on: 1.1, warn: 0.9, offset: 2.2 }
    ],
    pickups: [deck(720), deck(2060), deck(4260), deck(5280)],
    ride: {
      deckY: DECK, groundY: 850, voidY: 880, speed: 620, wagons, cab: { x: 5900, y: 420, w: 420 },
      diesels: [
        { x: 1700, y: DECK - 36, w: 96, h: 72, health: 7, label: text("ride.diesel") },
        { x: 3460, y: DECK - 36, w: 96, h: 72, health: 9, label: text("ride.diesel") },
        { x: 5818, y: DECK - 62, w: 140, h: 124, health: 16, label: text("ride.heart"), heart: true }
      ],
      checkpoints: [1000, 2040, 3190, 4250, 5270].map((x) => ({ x: x - 30, respawn: deck(x) })),
      branch: [430, 516], branchZones: [[260, 860], [1040, 1700], [2080, 2900], [4300, 5000]],
      logZones: [[900, 1500], [3140, 3400], [4200, 4900], [5220, 5500]], logLimit: 5740
    }
  });

  // --- Сцена 3: овраг ---
  const LAIR = { cx: 1150, cy: 900, rx: 640, ry: 470 };
  const lairRocks = [14, 66, 118, 168, 222, 292, 340].map((degree, index) => {
    const angle = degree * Math.PI / 180;
    const share = index % 2 ? 0.62 : 0.74;
    return { rockId: index, x: Math.round(LAIR.cx + Math.cos(angle) * LAIR.rx * share - 44), y: Math.round(LAIR.cy + Math.sin(angle) * LAIR.ry * share - 40), w: 88, h: 80 };
  });
  const ravine = {
    ...forestMap({
      id: "forest-6-lair", label: text("lair.label"), width: 2300, height: 1800, seed: 41, density: 0.94, spacing: 82,
      clear: [
        { x: 1150, y: 900, r: 455 }, { x: 990, y: 900, r: 430 }, { x: 1310, y: 900, r: 430 }, { x: 830, y: 900, r: 320 }, { x: 1470, y: 900, r: 320 }
      ],
      rocks: lairRocks,
      pickups: [p(1150, 900), p(700, 900), p(1600, 900)]
    }),
    lair: LAIR
  };

  mission.star3 = { type: "time", value: 420 };
  mission.fullFight = { star3: { type: "time", value: 540 } };
  mission.scenes = [
    {
      map: mission.map, start: mission.start, respawn: mission.respawn, messages: mission.messages, waves: mission.waves,
      side: mission.side, relic: mission.relic, fadeOut: "black", talk: talk(0, "forest"),
      objective: { type: "bossRetreat", leave: { at: 0.55, how: "drive", exit: p(2900, 760), from: CAST.bor, text: text("leave") } }
    },
    {
      map: ride, start: deck(190), respawn: [deck(190)], bossMusic: true, ambientShake: 0.7, fadeOut: "black", talk: talk(1, "forest"),
      messages: [
        { at: 0.8, text: text("ride.goal") },
        { at: 4.5, from: CAST.gaika, text: text("ride.jump") }
      ],
      objective: {
        type: "ride", chip: text("ride.chip"), firstBranch: 11, branchEvery: 7, firstLog: 14, logEvery: 4.4,
        inFull: { branchEvery: 5.4, logEvery: 3.4 },
        lines: {
          branch: { from: CAST.bor, text: text("ride.branch") },
          log: { from: CAST.gaika, text: text("ride.log") },
          fall: { from: CAST.bor, text: text("ride.fall") },
          diesel: [{ from: CAST.gaika, text: text("ride.diesel1") }, { from: CAST.gaika, text: text("ride.diesel2") }],
          stop: { from: CAST.gaika, text: text("ride.stop") }
        }
      },
      waves: [
        { at: 0, enemies: [e("scout", 660, 660, "guard", 420)] },
        { zone: { x: 940, y: 660, r: 260 }, enemies: [e("trooper", 1310, 510, "guard", 460), e("scout", 1590, 660, "guard", 420)] },
        { zone: { x: 1990, y: 660, r: 260 }, enemies: [e("turret", 2500, 460, "guard", 520), e("shotgun", 2930, 660, "guard", 320), more("trooper", 2800, 530, "guard", 420)] },
        { zone: { x: 3140, y: 660, r: 260 }, enemies: [e("torcher", 3560, 660, "guard", 380), more("trooper", 3340, 660, "guard", 420)] },
        { zone: { x: 4200, y: 660, r: 260 }, from: CAST.bor, text: text("ride.near"), enemies: [e("turret", 4790, 510, "guard", 560), e("trooper", 4880, 660, "guard", 460), more("heavy", 5030, 660, "guard", 420)] },
        { zone: { x: 5220, y: 660, r: 200 }, from: CAST.gaika, text: text("ride.vents"), enemies: [] }
      ]
    },
    {
      map: ravine, start: p(1150, 1210), respawn: [p(1150, 1240)], bossMusic: true, bringAllies: true,
      messages: [
        { at: 0.6, text: text("lair.goal") },
        { at: 3, from: CAST.bor, text: text("lair.hint") }
      ],
      waves: [],
      objective: {
        type: "lair", health: 0.55, chip: text("lair.chip"),
        lines: { cracked: { from: CAST.gaika, text: text("lair.cracked") }, bare: { from: CAST.bor, text: text("lair.bare") } },
        minions: [
          { at: 0.42, text: text("lair.minions"), enemies: [e("scout", 700, 900, "hunt"), more("scout", 1600, 900, "hunt")] },
          { at: 0.22, text: text("lair.minions"), enemies: [e("torcher", 700, 900, "hunt"), more("scout", 1600, 900, "hunt"), more("trooper", 1150, 560, "hunt")] }
        ],
        finale: { from: CAST.bor, text: text("lair.dying"), wreck: "forest", victory: text("lair.victory") }
      }
    }
  ];
}

export function desertScenes(mission, { themes, e, more, p, CAST }) {
  const text = (key) => TEXT["desert-6"][key];
  const talk = (index, music) => ({ lines: text("talk[" + index + "]"), music });

  // --- Сцена 2: шахта молота ---
  // Шесть этажей через 400: в середине — сплошной пол, по краям — решётки (снизу пролетают насквозь). Пружины по
  // очереди справа и слева, поэтому на каждом этаже надо проехать под бойком (или обойти провал)
  const FLOOR = [2800, 2400, 2000, 1600, 1200, 800];
  const slab = (x1, x2, y) => ({ kind: "shaftFloor", x: x1, y, w: x2 - x1, h: 38 });
  const right = (y, rise = 500) => ({ x: 1226, y, w: 150, rise });
  const left = (y, rise = 500) => ({ x: 124, y, w: 150, rise });
  const shaft = sideStage({
    id: "desert-6-shaft", label: text("shaft.label"), width: 1500, height: 3000, viewHeight: 780, theme: themes.desert, noMinimap: true,
    walls: [
      { kind: "shaftWall", x: 0, y: 0, w: 80, h: 3000 }, { kind: "shaftWall", x: 1420, y: 0, w: 80, h: 3000 },
      { kind: "shaftFloor", x: 80, y: 2800, w: 1340, h: 60 },
      slab(380, 1140, FLOOR[1]), slab(380, 1140, FLOOR[2]), slab(380, 560, FLOOR[3]), slab(940, 1140, FLOOR[3]), slab(380, 1140, FLOOR[4]), slab(380, 1140, FLOOR[5]),
      slab(80, 640, 390), slab(860, 1420, 390)
    ],
    ledges: [
      ...FLOOR.slice(1).flatMap((y) => [ledge(80, y, 300), ledge(1140, y, 280)]),
      ledge(660, FLOOR[3] - 30, 190)
    ],
    hammer: {
      period: 3.6,
      heads: [{ x: 750, y: FLOOR[0] }, { x: 750, y: FLOOR[1] }, { x: 750, y: FLOOR[2] }, { x: 530, y: FLOOR[4] }, { x: 980, y: FLOOR[4] }]
    },
    springs: [right(FLOOR[0]), left(FLOOR[1]), right(FLOOR[2]), left(FLOOR[3]), right(FLOOR[4]), { x: 675, y: FLOOR[5], w: 150, rise: 520 }],
    hotPlates: [
      { x: 930, y: FLOOR[1], w: 130 }, { x: 440, y: FLOOR[1], w: 130 }, { x: 400, y: FLOOR[2], w: 120 }, { x: 980, y: FLOOR[3], w: 120 },
      { x: 400, y: FLOOR[3], w: 120 }, { x: 690, y: FLOOR[4], w: 130 }, { x: 940, y: FLOOR[5], w: 130 }, { x: 430, y: FLOOR[5], w: 130 }
    ],
    pickups: [p(1010, 2774), p(330, 1974), p(1180, 1574), p(330, 1174)],
    shaft: {
      floors: FLOOR.map((y, index) => ({ y, respawn: p(index === 0 ? 170 : index % 2 ? 1180 : 320, y - 24) })),
      exit: { x: 750, y: 440, w: 110 }, slagFrom: 3040, slagDelay: 7, slagSpeed: 30, slagLag: 620
    }
  });

  // --- Сцена 3: крыша ---
  const deck = { x: 150, y: 130, w: 1500, h: 1010 };
  const plate = (group, x, y, w = 150) => ({ group, x: x - w / 2, y: y - 30, w, h: 60 });
  const roof = {
    id: "desert-6-roof", label: text("roof.label"), width: 1800, height: 1270, viewHeight: 880, theme: themes.desert, guardian: null, bases: [], freeSpawns: [],
    walls: [
      { kind: "roofWall", x: 0, y: 0, w: 1800, h: deck.y + 26 }, { kind: "roofWall", x: 0, y: deck.y + deck.h - 26, w: 1800, h: 1270 - deck.y - deck.h + 26 },
      { kind: "roofWall", x: 0, y: 0, w: deck.x + 26, h: 1270 }, { kind: "roofWall", x: deck.x + deck.w - 26, y: 0, w: 1800 - deck.x - deck.w + 26, h: 1270 }
    ],
    covers: [], points: [], roads: [], rivers: [], bridges: [], decor: [], pickups: [p(300, 1000), p(1500, 1000), p(900, 1050), p(900, 900)],
    roof: { deck, gun: p(900, 340) },
    plates: [
      plate(0, 520, 680), plate(0, 900, 800), plate(0, 1280, 680),
      plate(1, 370, 850), plate(1, 740, 620), plate(1, 1150, 920),
      plate(2, 1430, 850), plate(2, 1060, 620), plate(2, 650, 920)
    ].map((spot, id) => ({ ...spot, id }))
  };

  mission.star3 = { type: "time", value: 480 };
  mission.fullFight = { star3: { type: "time", value: 600 } };
  mission.scenes = [
    {
      map: mission.map, start: mission.start, respawn: mission.respawn, messages: mission.messages, waves: mission.waves,
      side: mission.side, relic: mission.relic, fadeOut: "black", talk: talk(0, "desert"),
      objective: {
        type: "bossRetreat", tunnels: mission.objective.tunnels, victory: mission.objective.victory,
        leave: { at: 0.55, how: "gate", exit: { x: 1700, y: 650, r: 95, label: text("leave.label") }, from: CAST.gaika, text: text("leave") }
      }
    },
    {
      map: shaft, start: p(170, 2776), respawn: [p(170, 2776)], bossMusic: true, noMinimap: true, fadeOut: "white", talk: talk(1, "desert"),
      messages: [
        { at: 0.8, text: text("shaft.goal") },
        { at: 3.5, from: CAST.gaika, text: text("shaft.spring") }
      ],
      objective: {
        type: "shaft", chip: text("shaft.chip"),
        lines: {
          slag: { from: CAST.bor, text: text("shaft.slag") },
          floors: [null, { from: CAST.gaika, text: text("shaft.floor2") }, null, { from: CAST.soyka, text: text("shaft.floor4") }, null, { from: CAST.bor, text: text("shaft.floor6") }]
        }
      },
      waves: [
        { at: 0, enemies: [e("scout", 1000, 2770, "guard", 380)] },
        { at: 0, enemies: [e("scout", 560, 2370, "guard", 460), more("trooper", 900, 2370, "guard", 420)] },
        { at: 0, enemies: [e("turret", 1080, 1970, "guard", 520), more("shotgun", 960, 1970, "guard", 360)] },
        { at: 0, enemies: [e("turret", 540, 1570, "guard", 560), more("trooper", 230, 1570, "guard", 420)] },
        { at: 0, enemies: [e("trooper", 1090, 1170, "guard", 460), e("scout", 750, 1170, "guard", 360), more("torcher", 1200, 1170, "guard", 360)] },
        { at: 0, enemies: [e("heavy", 520, 770, "guard", 460), e("scout", 880, 770, "guard", 420)] }
      ]
    },
    {
      map: roof, start: p(900, 1050), respawn: [p(900, 1050)], bossMusic: true, bringAllies: true,
      messages: [{ at: 0.6, text: text("roof.goal") }],
      waves: [],
      objective: {
        type: "roof", health: 0.55, chip: text("roof.chip"),
        lines: {
          aim: { from: CAST.bor, text: text("roof.aim") }, open: { from: CAST.gaika, text: text("roof.open") }, sweep: { from: CAST.soyka, text: text("roof.sweep") }
        },
        minions: [
          { at: 0.4, text: text("roof.minions"), enemies: [e("scout", 260, 1040, "hunt"), more("scout", 1540, 1040, "hunt")] },
          { at: 0.2, text: text("roof.minions"), enemies: [e("trooper", 260, 1040, "hunt"), more("scout", 1540, 1040, "hunt"), more("torcher", 1540, 600, "hunt")] }
        ],
        finale: { from: CAST.soyka, text: text("roof.dying"), wreck: "desert", victory: mission.objective.victory }
      }
    }
  ];
}

export function winterScenes(mission, { winterMap, themes, e, more, p, CAST }) {
  const text = (key) => TEXT["winter-6"][key];
  const talk = (index, music) => ({ lines: text("talk[" + index + "]"), music });

  // --- Сцена 2: ущелье. Весь экран — поле боя, кадр почти не едет: навстречу едут шпили и враги ---
  const gorge = {
    id: "winter-6-gorge", label: text("gorge.label"), width: 1500, height: 850, viewHeight: 1170, theme: themes.winter, air: true, noMinimap: true, guardian: null, bases: [], freeSpawns: [],
    walls: [{ kind: "gorgeRim", x: -200, y: 0, w: 1900, h: 44 }, { kind: "gorgeRim", x: -200, y: 806, w: 1900, h: 44 }],
    covers: [], points: [], roads: [], rivers: [], bridges: [], decor: [], pickups: [p(230, 200), p(230, 650), p(620, 425)]
  };

  // --- Сцена 3: ночное озеро с прожекторами ---
  const lampPosts = [p(420, 380), p(1580, 380), p(420, 1020), p(1580, 1020)];
  const lake = {
    ...winterMap({
      id: "winter-6-lake", label: text("lake.label"), width: 2000, height: 1400, seed: 271, density: 0.5,
      clear: [{ x: 700, y: 700, r: 600 }, { x: 1300, y: 700, r: 600 }],
      ice: [{ x: 1000, y: 700, rx: 480, ry: 330 }],
      drifts: [{ x: 180, y: 700, rx: 120, ry: 170 }, { x: 1820, y: 700, rx: 120, ry: 170 }],
      rocks: [{ x: 960, y: 250, w: 90, h: 70 }, { x: 960, y: 1090, w: 90, h: 70 }],
      covers: [{ x: 640, y: 560, w: 60, h: 24 }, { x: 1300, y: 560, w: 60, h: 24 }, { x: 640, y: 820, w: 60, h: 24 }, { x: 1300, y: 820, w: 60, h: 24 }],
      walls: lampPosts.map((spot, lamp) => ({ kind: "lampPost", lamp, x: spot.x - 15, y: spot.y - 15, w: 30, h: 30 })),
      pickups: [p(1000, 160), p(1000, 1260), p(200, 700), p(1800, 700)]
    }, { night: true }),
    viewHeight: 900, lampPosts
  };

  const ice = (at, y, gap) => ({ at, y, gap });
  mission.star3 = { type: "time", value: 480 };
  mission.fullFight = { star3: { type: "time", value: 600 } };
  mission.scenes = [
    {
      map: mission.map, start: mission.start, respawn: mission.respawn, allies: mission.allies, messages: mission.messages, waves: mission.waves,
      side: mission.side, relic: mission.relic, fadeOut: "white", talk: talk(0, "winter"),
      objective: { type: "bossRetreat", victory: mission.objective.victory, leave: { at: 0.6, how: "fly", from: CAST.gaika, text: text("leave") } }
    },
    {
      map: gorge, start: p(260, 425), respawn: [p(230, 425)], allies: [], bossMusic: true, noMinimap: true, fadeOut: "black", talk: talk(1, "winter"), bringAllies: true,
      messages: [
        { at: 0.8, text: text("gorge.goal") },
        { at: 4, from: CAST.gaika, text: text("gorge.spires") }
      ],
      objective: {
        type: "gorge", health: 0.6, until: 0.33, bossAt: [31, 40], chip: text("gorge.chip"), tiredChip: text("gorge.tired"),
        ice: [ice(4.5, 425, 330), ice(9, 270, 300), ice(12, 580, 300), ice(17.5, 330, 280), ice(20, 520, 280), ice(22.5, 330, 280), ice(28, 425, 300)],
        lines: {
          arrive: { from: CAST.bor, text: text("gorge.arrive") }, dash: { from: CAST.bor, text: text("gorge.dash") }, tired: { from: CAST.gaika, text: text("gorge.tiredSay") },
          ice: { from: CAST.gaika, text: text("gorge.ice") }, fall: { from: CAST.buryi, text: text("gorge.fall") }
        }
      },
      waves: [
        { at: 2, enemies: [e("drone", 1460, 250), e("drone", 1460, 600)] },
        { at: 7, enemies: [e("scout", 1430, 425, "hunt"), more("drone", 1460, 200)] },
        { at: 14, enemies: [e("drone", 1460, 180), e("drone", 1460, 425), e("drone", 1460, 670)] },
        { at: 19, enemies: [e("trooper", 1430, 260, "hunt"), more("scout", 1430, 620, "hunt")] },
        { at: 25, enemies: [e("drone", 1460, 300), e("drone", 1460, 550), more("trooper", 1430, 425, "hunt")] }
      ]
    },
    {
      map: lake, start: p(1000, 1190), respawn: [p(1000, 1190)], allies: [], bossMusic: true, bringAllies: true,
      messages: [
        { at: 0.6, text: text("lake.goal") },
        { at: 3, from: CAST.gaika, text: text("lake.hint") }
      ],
      waves: [],
      objective: {
        type: "lamps", health: 0.33, chip: text("lake.chip"),
        lines: {
          lit: { from: CAST.gaika, text: text("lake.lit") }, caught: { from: CAST.buryi, text: text("lake.caught") }, again: { from: CAST.gaika, text: text("lake.again") }
        },
        minions: [
          { at: 0.23, text: text("lake.minions"), enemies: [e("scout", 90, 700, "hunt"), e("scout", 1910, 700, "hunt")] },
          { at: 0.12, text: text("lake.minions"), enemies: [e("trooper", 90, 700, "hunt"), e("scout", 1910, 700, "hunt"), more("trooper", 1000, 90, "hunt")] }
        ],
        finale: { from: CAST.buryi, text: text("lake.dying"), wreck: "winter", victory: mission.objective.victory }
      }
    }
  ];
}
