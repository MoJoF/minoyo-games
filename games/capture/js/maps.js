// --- КАРТЫ ---
// Карта — это только данные: размер, базы, стены, укрытия, точки появления, бонусы, контрольные точки.
// walls — неразрушаемые стены, covers — кирпич (ломается), bases[i] — база команды/участника i.

import { TEXT } from "./texts.js";

const crossroads = {
  id: "crossroads",
  label: TEXT.maps["crossroads.label"],
  width: 1200,
  height: 1000,
  theme: { ground: "#1b3026", tileLight: "rgba(193,222,160,.03)", tileDark: "rgba(0,0,0,.03)", border: "rgba(199,226,194,.12)" },
  guardian: { x: 600, y: 500 },
  bases: [
    {
      rect: { x: 70, y: 370, w: 205, h: 260 },
      home: { x: 138, y: 500 },
      spawns: [{ x: 130, y: 560 }, { x: 200, y: 440 }],
      walls: [
        { x: 70, y: 370, w: 205, h: 18 },
        { x: 70, y: 612, w: 205, h: 18 },
        { x: 257, y: 370, w: 18, h: 260 }
      ]
    },
    {
      rect: { x: 925, y: 370, w: 205, h: 260 },
      home: { x: 1062, y: 500 },
      spawns: [{ x: 1070, y: 560 }, { x: 1000, y: 440 }],
      walls: [
        { x: 925, y: 370, w: 205, h: 18 },
        { x: 925, y: 612, w: 205, h: 18 },
        { x: 925, y: 370, w: 18, h: 260 }
      ]
    },
    {
      rect: { x: 477.5, y: 70, w: 245, h: 260 },
      home: { x: 600, y: 268 },
      spawns: [{ x: 600, y: 200 }, { x: 540, y: 140 }],
      walls: [
        { x: 477.5, y: 312, w: 245, h: 18 },
        { x: 477.5, y: 70, w: 18, h: 260 },
        { x: 704.5, y: 70, w: 18, h: 260 }
      ]
    },
    {
      rect: { x: 477.5, y: 670, w: 245, h: 260 },
      home: { x: 600, y: 732 },
      spawns: [{ x: 600, y: 800 }, { x: 660, y: 860 }],
      walls: [
        { x: 477.5, y: 670, w: 245, h: 18 },
        { x: 477.5, y: 670, w: 18, h: 260 },
        { x: 704.5, y: 670, w: 18, h: 260 }
      ]
    }
  ],
  // Для «Каждый за себя»: кроме баз есть углы. Танков больше, чем точек, — остальные места найдёт combat.js (wideSpawns).
  freeSpawns: [
    { x: 130, y: 560 }, { x: 1070, y: 560 }, { x: 600, y: 200 }, { x: 600, y: 800 },
    { x: 90, y: 90 }, { x: 1110, y: 90 }, { x: 90, y: 910 }, { x: 1110, y: 910 }
  ],
  walls: [],
  covers: [
    { x: 440, y: 405, w: 72, h: 19 },
    { x: 687, y: 565, w: 72, h: 19 },
    { x: 433, y: 574, w: 54, h: 20 },
    { x: 713, y: 396, w: 54, h: 20 },
    { x: 533, y: 423, w: 20, h: 67 },
    { x: 647, y: 510, w: 20, h: 67 },
    { x: 577, y: 377, w: 48, h: 17 },
    { x: 577, y: 606, w: 48, h: 17 },
    { x: 465, y: 484, w: 34, h: 18 },
    { x: 701, y: 498, w: 34, h: 18 }
  ],
  pickups: [{ x: 300, y: 200 }, { x: 900, y: 200 }, { x: 300, y: 800 }, { x: 900, y: 800 }],
  points: []
};

// «Долина» — для двух команд: синие слева, красные справа, всё зеркально.
const VALLEY_WIDTH = 1800;
const mirror = (rect) => ({ ...rect, x: VALLEY_WIDTH - rect.x - (rect.w || 0) });
const mirrorPoint = (point) => ({ ...point, x: VALLEY_WIDTH - point.x });
const blueBase = {
  rect: { x: 60, y: 360, w: 260, h: 280 },
  home: { x: 150, y: 500 },
  spawns: [{ x: 110, y: 430 }, { x: 110, y: 570 }, { x: 240, y: 430 }, { x: 240, y: 570 }],
  walls: [
    { x: 60, y: 360, w: 260, h: 18 },
    { x: 60, y: 622, w: 260, h: 18 },
    { x: 302, y: 360, w: 18, h: 90 },
    { x: 302, y: 550, w: 18, h: 90 }
  ]
};
const valleyWallsLeft = [
  { x: 520, y: 130, w: 40, h: 160 },
  { x: 520, y: 710, w: 40, h: 160 },
  { x: 760, y: 420, w: 30, h: 160 }
];
const valleyCoversLeft = [
  { x: 420, y: 470, w: 20, h: 60 },
  { x: 640, y: 250, w: 72, h: 19 },
  { x: 640, y: 731, w: 72, h: 19 },
  { x: 700, y: 110, w: 19, h: 72 },
  { x: 700, y: 818, w: 19, h: 72 },
  { x: 380, y: 230, w: 60, h: 19 },
  { x: 380, y: 751, w: 60, h: 19 }
];

const valley = {
  id: "valley",
  label: TEXT.maps["valley.label"],
  width: VALLEY_WIDTH,
  height: 1000,
  theme: { ground: "#3a4a2a", tileLight: "rgba(240,226,170,.035)", tileDark: "rgba(0,0,0,.035)", border: "rgba(240,226,170,.14)" },
  guardian: null,
  bases: [
    blueBase,
    {
      rect: mirror(blueBase.rect),
      home: mirrorPoint(blueBase.home),
      spawns: blueBase.spawns.map(mirrorPoint),
      walls: blueBase.walls.map(mirror)
    }
  ],
  freeSpawns: [],
  walls: [...valleyWallsLeft, ...valleyWallsLeft.map(mirror)],
  covers: [
    ...valleyCoversLeft,
    ...valleyCoversLeft.map(mirror),
    { x: 880, y: 330, w: 40, h: 19 },
    { x: 880, y: 651, w: 40, h: 19 }
  ],
  pickups: [{ x: 620, y: 500 }, { x: 1180, y: 500 }],
  points: [
    { id: "A", x: 900, y: 170 },
    { id: "B", x: 900, y: 500 },
    { id: "C", x: 900, y: 830 }
  ]
};

export const MAPS = { crossroads, valley };
