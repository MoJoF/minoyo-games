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
          { at: 0.42, text: text("lair.minions"), enemies: [e("scout", 700, 900, "hunt"), e("scout", 1600, 900, "hunt")] },
          { at: 0.22, text: text("lair.minions"), enemies: [e("torcher", 700, 900, "hunt"), e("scout", 1600, 900, "hunt"), more("trooper", 1150, 560, "hunt")] }
        ],
        finale: { from: CAST.bor, text: text("lair.dying"), wreck: "forest", victory: text("lair.victory") }
      }
    }
  ];
}
