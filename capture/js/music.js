// --- ФОНОВАЯ МУЗЫКА: синтез Web Audio, без файлов ---
// У каждого мира своя тема (по `theme.style`, у DLC «Рождество» — `theme.festive`), играет, пока идёт бой кампании.
// На боссе — тревожная вариация той же темы: быстрее, с пульсом баса и ударными.
// Тема — это мелодия (части по очереди), гармония по тактам и «слои» (бас, аккорды, ударные), которые
// строятся из гармонии. Ноты ставятся в очередь на 0.4 с вперёд из кадра игры (`updateMusic`),
// поэтому темп не зависит от FPS. Выход — канал музыки из sound.js (своя громкость, кнопка «Звук» глушит всё).
// Послушать любую тему: ?music=имя (например ?music=factory, ?music=factory:boss) — после первого клика играет она,
// вместо всего остального.
import { game } from "./state.js";
import { audioOut, getVolume, isMusicEnabled } from "./sound.js";

const LOOKAHEAD = 0.4;
const BOSS_TEMPO = 1.18; // во сколько раз быстрее тревожная вариация

const NOTE_INDEX = { C: 0, "C#": 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, Ab: 8, A: 9, Bb: 10, B: 11 };

function frequency(name) {
  const [, note, octave] = name.match(/^([A-G][#b]?)(\d)$/);
  const midi = (Number(octave) + 1) * 12 + NOTE_INDEX[note];
  return 440 * 2 ** ((midi - 69) / 12);
}

// Аккорды: [бас, аккорд].
const CHORDS = {
  C: ["C3", ["E4", "G4", "C5"]], F: ["F2", ["F4", "A4", "C5"]], G: ["G2", ["G4", "B4", "D5"]],
  D: ["D3", ["D4", "F#4", "A4"]], D7: ["D3", ["D4", "F#4", "C5"]], Am: ["A2", ["E4", "A4", "C5"]],
  Em: ["E2", ["E4", "G4", "B4"]], E: ["E2", ["E4", "G#4", "B4"]], Dm: ["D3", ["D4", "F4", "A4"]],
  Bb: ["Bb2", ["F4", "Bb4", "D5"]], A: ["A2", ["E4", "A4", "C#5"]], Gm: ["G2", ["G4", "Bb4", "D5"]],
  B: ["B2", ["D#4", "F#4", "B4"]]
};

// --- Темы. Мелодия: «нота:доли», «-:доли» — пауза, «|» — граница такта (для чтения) ---

// Рождество (DLC). Часть A — припев «Jingle Bells» (Дж. Пирпонт, 1857, общественное достояние), часть B — своя.
// Колокольчики, бас «ум-па», аккорды на слабые доли и бубенцы саней на каждую восьмую.
const FESTIVE = {
  bpm: 140,
  volume: 0.55,
  parts: [
    { lead: "bell", text: `
      E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:0.5 | E5:4 |
      F5:1 F5:1 F5:1.5 F5:0.5 | F5:1 E5:1 E5:1 E5:0.5 E5:0.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
      E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:0.5 | E5:4 |
      F5:1 F5:1 F5:1.5 F5:0.5 | F5:1 E5:1 E5:1 E5:0.5 E5:0.5 | G5:1 G5:1 F5:1 D5:1 | C5:3 -:1` },
    { lead: "bell", soft: true, text: `
      A5:1 C6:1 E6:1 C6:1 | A5:1 C6:1 F6:1 C6:1 | G5:1 C6:1 E6:1 G6:1 | B5:1 D6:1 G6:1 F6:1 |
      E6:1 C6:1 A5:1 C6:1 | F6:1 E6:1 D6:1 C6:1 | B5:1 D6:1 G6:1 F6:1 | E6:2 G5:1 -:1` }
  ],
  harmony: "C C C C F C D7 G C C C C F C G C Am F C G Am F G C",
  layers: ["umpa", "offChords", "jingle"]
};

// Лес: спокойная флейта над мягкими аккордами, бас щипком на сильные доли. Ми минор.
const FOREST = {
  bpm: 92,
  volume: 0.2,
  parts: [
    { lead: "flute", text: `
      E5:1.5 F#5:0.5 G5:1 B5:1 | A5:1 G5:1 E5:2 | D5:1.5 E5:0.5 G5:1 D5:1 | F#5:3 -:1 |
      E5:1.5 F#5:0.5 G5:1 B5:1 | C6:1 B5:1 G5:1 E5:1 | F#5:1 A5:1 D6:1 C6:0.5 A5:0.5 | A5:3 -:1` },
    { lead: "flute", soft: true, text: `
      G5:1 E5:1 C5:1 E5:1 | D5:1 G5:1 B5:2 | C6:1 B5:1 A5:1 E5:1 | G5:3 -:1 |
      E5:1 G5:1 C6:1.5 B5:0.5 | A5:1 F#5:1 D5:2 | E5:1.5 F#5:0.5 G5:1 F#5:1 | E5:3 -:1` }
  ],
  harmony: "Em C G D Em C D D C G Am Em C D Em Em",
  layers: ["pad", "pluckBass"]
};

// Пустыня: щипковый уд в ладу ми фригийский мажорный, гул баса и рамочный барабан (дум-тек).
const DESERT = {
  bpm: 100,
  volume: 0.28,
  parts: [
    { lead: "pluck", text: `
      E5:0.5 F5:0.5 G#5:1 F5:0.5 E5:0.5 E5:1 | B4:1 C5:0.5 B4:0.5 G#4:2 | A4:0.5 B4:0.5 C5:1 B4:0.5 A4:0.5 G#4:1 | E4:3 -:1 |
      E5:0.5 F5:0.5 G#5:1 A5:1 B5:1 | A5:1 F5:1 D5:2 | C5:0.5 D5:0.5 F5:1 E5:0.5 D5:0.5 C5:1 | B4:3 -:1` },
    { lead: "pluck", soft: true, text: `
      A4:1 C5:1 E5:1 C5:1 | D5:1 B4:1 G4:2 | A4:0.5 B4:0.5 C5:1 D5:1 C5:1 | B4:1 G#4:1 E4:2 |
      D5:1 F5:1 A5:1 F5:1 | G5:1 F5:0.5 E5:0.5 F5:2 | E5:1 F5:0.5 E5:0.5 D5:1 C5:1 | B4:2 G#4:1 E4:1` }
  ],
  harmony: "E E F E E Dm F E Am G F E Dm F E E",
  layers: ["drone", "frameDrum"]
};

// Зима: редкие стеклянные ноты (челеста) над долгим холодным фоном, низкий бас раз в такт. Ля минор.
const WINTER = {
  bpm: 76,
  volume: 0.42,
  parts: [
    { lead: "glass", text: `
      E6:1 C6:1 A5:2 | C6:1 A5:1 F5:2 | G5:1 C6:1 E6:2 | D6:3 -:1 |
      E6:1 C6:1 A5:1 B5:1 | C6:1 A5:1 F5:1 A5:1 | G#5:1 B5:1 E6:2 | B5:3 -:1` },
    { lead: "glass", soft: true, text: `
      F5:1 A5:1 D6:2 | C6:1 B5:1 A5:2 | A5:1 C6:1 F6:1 E6:1 | E6:3 -:1 |
      D6:1 C6:1 A5:1 F5:1 | G#5:1 B5:1 D6:1 B5:1 | A5:4 | -:4` }
  ],
  harmony: "Am F C G Am F E E Dm Am F C Dm E Am Am",
  layers: ["pad", "longBass"]
};

// Завод: ровный механический ритм — глухой удар пресса на сильную долю, «поршень» баса синкопами, звон металла
// на 2 и 4, шипение пара. Мелодия — удары по металлу (наковальня). Ре минор.
const FACTORY = {
  bpm: 112,
  volume: 0.3,
  parts: [
    { lead: "anvil", text: `
      D5:0.5 D5:0.5 F5:0.5 D5:0.5 A5:1 G5:1 | F5:0.5 E5:0.5 D5:1 A4:2 | D5:0.5 D5:0.5 F5:0.5 A5:0.5 C6:1 A5:1 | G5:3 -:1 |
      A5:0.5 A5:0.5 C6:0.5 A5:0.5 G5:1 F5:1 | E5:0.5 F5:0.5 G5:1 C5:2 | E5:0.5 G5:0.5 A5:0.5 G5:0.5 E5:1 C#5:1 | D5:3 -:1` },
    { lead: "anvil", soft: true, text: `
      A4:1 D5:1 F5:1 D5:1 | C5:1 E5:1 G5:2 | Bb4:1 D5:1 F5:1 D5:1 | A4:1 C#5:1 E5:2 |
      D5:1 F5:1 A5:1 F5:1 | G5:1 E5:1 C5:2 | C#5:1 E5:1 A5:1 G5:1 | F5:1 E5:1 D5:2` }
  ],
  harmony: "Dm Dm F C F C A Dm Dm C Bb A Dm C A Dm",
  layers: ["press", "piston", "clank", "steam"]
};

// Главное меню: бодрый синт-рок. Пила с фильтром ведёт мелодию, бас восьмыми, бочка и малый, хэты восьмыми,
// короткие аккорды на «и», тарелка в начале каждой фразы. Ля минор, 132 удара в минуту.
// «Защитница Пустошей» (DLC): свой пустынный рок-гимн — бас восьмыми, рамочный барабан и тарелки, мелодия
// ведущим синтом. Ми минор. Играет во всех уровнях DLC (map.theme.music) и под клип финала
const WASTES = {
  bpm: 118,
  volume: 0.25,
  parts: [
    { lead: "lead", text: `
      E5:1 G5:0.5 A5:0.5 B5:1.5 A5:0.5 | G5:1 E5:1 C5:1 E5:1 | F#5:1 A5:0.5 B5:0.5 A5:1 F#5:1 | D#5:2 F#5:1 B4:1 |
      E5:1 G5:0.5 A5:0.5 B5:1 D6:1 | C6:1.5 B5:0.5 G5:1 E5:1 | D5:0.5 F#5:0.5 A5:1 G5:0.5 F#5:0.5 D5:1 | E5:3 -:1` },
    { lead: "lead", soft: true, text: `
      A5:1 C6:1 E6:1.5 D6:0.5 | C6:1 G5:1 E5:1 G5:1 | A5:1 D6:1 F#6:1 E6:0.5 D6:0.5 | D#6:1.5 B5:0.5 F#5:2 |
      G5:0.5 B5:0.5 E6:1 D6:0.5 B5:0.5 G5:1 | E5:0.5 G5:0.5 C6:1 B5:0.5 G5:0.5 E5:1 | F#5:1 A5:0.5 B5:0.5 D#6:2 | E6:2 B5:1 E5:1` }
  ],
  harmony: "Em C D B Em C D Em Am C D B Em C B Em",
  layers: ["drive", "frameDrum", "hats", "stab", "crash"]
};

const MENU = {
  bpm: 132,
  volume: 0.22,
  parts: [
    { lead: "lead", text: `
      A4:0.5 A4:0.5 C5:0.5 E5:1 D5:0.5 C5:0.5 B4:0.5 | C5:0.5 C5:0.5 A4:0.5 C5:1 F5:1 E5:0.5 |
      E5:0.5 E5:0.5 G5:0.5 E5:1 D5:0.5 C5:0.5 D5:0.5 | D5:2 B4:1 G4:1 |
      A4:0.5 A4:0.5 C5:0.5 E5:1 A5:1 G5:0.5 | F5:0.5 E5:0.5 C5:0.5 A4:1 C5:0.5 F5:1 |
      G5:0.5 F5:0.5 D5:0.5 B4:1 D5:0.5 G5:1 | G#5:2 E5:1 -:1` },
    { lead: "lead", soft: true, text: `
      E5:1 A5:1 C6:1 B5:0.5 A5:0.5 | C6:1.5 A5:0.5 F5:2 |
      G5:1 C6:1 E6:1 D6:0.5 C6:0.5 | D6:1.5 B5:0.5 G5:2 |
      A5:0.5 C6:0.5 F6:1 E6:0.5 D6:0.5 C6:1 | B5:0.5 D6:0.5 G6:1 F6:0.5 E6:0.5 D6:1 |
      E6:1 C6:0.5 A5:0.5 E6:1 C6:0.5 A5:0.5 | A5:3 -:1` }
  ],
  harmony: "Am F C G Am F G E Am F C G F G Am Am",
  layers: ["drive", "kit", "hats", "stab", "crash"]
};

// «Тренажёр» (DLC «Сбой»): восьмибитная тема — квадратная мелодия, арпеджио шестнадцатыми, треугольный бас восьмыми,
// шумовые хэты и бочка. Ля минор, 138 ударов. На боссе — та же тема быстрее, с пульсом и ударными.
const SIM = {
  bpm: 138,
  volume: 0.24,
  parts: [
    { lead: "chip", text: `
      A4:0.5 C5:0.5 E5:0.5 A5:0.5 G5:1 E5:1 | F5:0.5 E5:0.5 D5:0.5 C5:0.5 D5:2 |
      E5:0.5 G5:0.5 C6:1 B5:0.5 G5:0.5 E5:1 | D5:1 B4:1 G#4:2 |
      A4:0.5 C5:0.5 E5:0.5 A5:0.5 C6:1 B5:1 | A5:0.5 G5:0.5 F5:0.5 A5:0.5 C6:2 |
      B5:0.5 A5:0.5 G5:0.5 E5:0.5 D5:1 G5:1 | E5:3 -:1` },
    { lead: "chip", soft: true, text: `
      E6:0.5 -:0.5 E6:0.5 D6:0.5 C6:1 A5:1 | F5:0.5 A5:0.5 C6:0.5 F6:0.5 E6:2 |
      D6:0.5 -:0.5 D6:0.5 C6:0.5 B5:1 G5:1 | E5:0.5 G#5:0.5 B5:0.5 E6:0.5 D6:2 |
      C6:1 B5:0.5 A5:0.5 E5:1 A5:1 | F5:1 A5:0.5 C6:0.5 F6:1 E6:1 |
      D6:0.5 C6:0.5 B5:0.5 G5:0.5 E5:1 G#5:1 | A5:3 -:1` }
  ],
  harmony: "Am Dm C E Am F G Am Am F G E Am F E Am",
  layers: ["arp", "triBass", "hats", "kit"]
};

// Грустная (катсцена после «Сбоя»): медленная челеста над долгим фоном и тихим басом — мотив «Тренажёра»,
// только втрое медленнее и без ритма. Ля минор, 58 ударов.
const SAD = {
  bpm: 58,
  volume: 0.4,
  parts: [
    { lead: "glass", text: `
      A5:1 C6:1 E6:1 D6:1 | C6:2 A5:2 | F5:1 A5:1 C6:1 B5:1 | A5:3 -:1 |
      G5:1 B5:1 D6:1 C6:1 | B5:2 G5:2 | E5:1 G#5:1 B5:1 D6:1 | C6:2 B5:2` },
    { lead: "glass", soft: true, text: `
      A5:1 C6:1 E6:2 | D6:1 C6:1 A5:2 | F5:1 A5:1 D6:1.5 C6:0.5 | B5:4 |
      C6:1 A5:1 F5:2 | E5:1 G#5:1 B5:2 | A5:4 | -:4` }
  ],
  harmony: "Am F F Am G Em E Am Am Dm Dm E F E Am Am",
  layers: ["pad", "longBass"]
};

// Финал «Завода» (со второй сцены — туннеля): напряжённая и быстрая. Рубленая пила в ре миноре, бас восьмыми,
// бочка-малый, хэты, аккорды на «и», поршень синкопами (как в теме завода) и тарелка в начале фраз. 152 удара.
const FINALE = {
  bpm: 152,
  volume: 0.24,
  parts: [
    { lead: "lead", text: `
      D5:0.5 D5:0.5 F5:0.5 D5:0.5 A5:1 G5:0.5 F5:0.5 | Bb4:0.5 D5:0.5 F5:0.5 Bb5:0.5 A5:1 F5:1 |
      C5:0.5 E5:0.5 G5:0.5 C6:0.5 Bb5:0.5 A5:0.5 G5:1 | A5:0.5 -:0.5 A5:0.5 C#6:0.5 E6:1 C#6:1 |
      D5:0.5 D5:0.5 F5:0.5 D5:0.5 A5:1 C6:0.5 Bb5:0.5 | Bb5:0.5 A5:0.5 F5:0.5 D5:0.5 Bb4:1 D5:1 |
      G5:0.5 Bb5:0.5 D6:0.5 Bb5:0.5 G5:1 D5:1 | E5:0.5 F5:0.5 G5:0.5 A5:0.5 C#6:2` },
    { lead: "lead", text: `
      A5:1 D6:1 F6:1 E6:0.5 D6:0.5 | F6:1.5 D6:0.5 Bb5:2 |
      G5:1 C6:1 E6:1 D6:0.5 C6:0.5 | E6:1.5 C#6:0.5 A5:2 |
      D6:0.5 F6:0.5 A6:1 G6:0.5 F6:0.5 E6:1 | D6:0.5 C6:0.5 A5:1 F5:0.5 A5:0.5 C6:1 |
      Bb5:0.5 D6:0.5 G6:1 F6:0.5 E6:0.5 D6:1 | C#6:1 E6:1 A6:2` }
  ],
  harmony: "Dm Bb C A Dm Bb Gm A Dm F C A Bb Gm A A",
  layers: ["drive", "kit", "hats", "stab", "piston", "crash"]
};

// «Карманный» мир финала «Завода»: 8 бит — квадратная мелодия, арпеджио, треугольный бас, шумовые ударные.
// Ми минор, бодро и чуть тревожно. 150 ударов.
const POCKET = {
  bpm: 150,
  volume: 0.22,
  parts: [
    { lead: "chip", text: `
      E5:0.5 G5:0.5 B5:0.5 E6:0.5 D6:1 B5:1 | C6:0.5 B5:0.5 A5:0.5 G5:0.5 A5:2 |
      G5:0.5 A5:0.5 B5:1 D6:0.5 B5:0.5 G5:1 | F#5:1 A5:1 D#5:2 |
      E5:0.5 G5:0.5 B5:0.5 E6:0.5 F#6:1 E6:1 | D6:0.5 C6:0.5 B5:0.5 C6:0.5 E6:2 |
      D6:0.5 B5:0.5 G5:0.5 B5:0.5 A5:1 F#5:1 | E5:3 -:1` },
    { lead: "chip", soft: true, text: `
      B5:1 -:0.5 B5:0.5 C6:1 B5:1 | A5:0.5 C6:0.5 E6:1 D6:2 |
      G5:1 -:0.5 G5:0.5 A5:1 B5:1 | F#5:0.5 A5:0.5 B5:1 D#6:2 |
      E6:1 D6:0.5 C6:0.5 B5:1 G5:1 | C6:1 E6:0.5 C6:0.5 A5:2 |
      B5:0.5 A5:0.5 G5:0.5 F#5:0.5 G5:1 A5:1 | B5:3 -:1` }
  ],
  harmony: "Em Am G B Em C D Em Em Am G B Em C B Em",
  layers: ["arp", "triBass", "hats", "kit"]
};

// Новый финал «Рождества», погоня по перевалу (сцена 2): быстрая, колокола ведут мелодию, бубенцы саней восьмыми,
// пульс баса, бочка-малый, тарелка в начале фраз. Ре минор, 168 ударов.
const CHASE = {
  bpm: 168,
  volume: 0.3,
  parts: [
    { lead: "bell", text: `
      D5:0.5 F5:0.5 A5:0.5 D6:0.5 C6:0.5 A5:0.5 F5:1 | G5:0.5 A5:0.5 Bb5:0.5 A5:0.5 G5:1 E5:1 |
      F5:0.5 A5:0.5 C6:0.5 F6:0.5 E6:0.5 C6:0.5 A5:1 | A5:0.5 G5:0.5 E5:0.5 C#5:0.5 A4:2 |
      D5:0.5 F5:0.5 A5:0.5 D6:0.5 F6:1 E6:0.5 D6:0.5 | C6:0.5 Bb5:0.5 A5:0.5 G5:0.5 F5:1 D5:1 |
      Bb4:0.5 D5:0.5 G5:0.5 Bb5:0.5 A5:1 G5:1 | E5:0.5 F5:0.5 G5:0.5 E5:0.5 D5:2` },
    { lead: "bell", soft: true, text: `
      A5:1 D6:1 F6:1 D6:1 | E6:1 C6:1 G5:2 | F5:1 A5:1 C6:1 F6:1 | E6:2 C#6:2 |
      D6:1 A5:1 F5:1 A5:1 | Bb5:1 G5:1 D5:2 | G5:1 Bb5:1 E6:1 D6:1 | C#6:2 A5:2` }
  ],
  harmony: "Dm Gm F A Dm Gm Gm A Dm C F A Dm Bb Gm A",
  layers: ["drive", "kit", "jingle", "crash"]
};

// Новый финал «Рождества», депо (сцена 3): тревожная — наковальня в ми миноре, гул, удары пресса, звон и хэты.
// 126 ударов.
const DEPOT = {
  bpm: 126,
  volume: 0.28,
  parts: [
    { lead: "anvil", text: `
      E5:1 -:0.5 E5:0.5 G5:1 F#5:1 | E5:0.5 F#5:0.5 G5:0.5 A5:0.5 B5:2 | C6:1 -:0.5 B5:0.5 A5:1 G5:1 | F#5:1 D#5:1 B4:2 |
      E5:1 -:0.5 E5:0.5 G5:1 B5:1 | C6:0.5 B5:0.5 A5:0.5 G5:0.5 A5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:1 E5:1 | D#5:2 B4:2` },
    { lead: "anvil", soft: true, text: `
      B5:2 G5:2 | A5:2 F#5:2 | E5:2 G5:2 | F#5:4 | B5:2 D6:2 | C6:2 A5:2 | G5:2 E5:2 | D#5:4` }
  ],
  harmony: "Em Em Am B Em Am C B Em Em Am B Em Am C B",
  layers: ["drone", "press", "clank", "hats"]
};

// Новый финал «Рождества», котёл (сцена 4): тише и грустнее — челеста над долгим фоном и тихим басом. Ре минор, 64 удара.
const BOILER = {
  bpm: 64,
  volume: 0.36,
  parts: [
    { lead: "glass", text: `
      D5:2 F5:1 A5:1 | G5:3 F5:1 | E5:2 G5:1 Bb5:1 | A5:4 | F5:2 A5:1 D6:1 | C6:2 Bb5:2 | A5:1 G5:1 E5:1 C#5:1 | D5:4` },
    { lead: "glass", soft: true, text: `
      A5:2 D6:2 | Bb5:2 G5:2 | C6:2 E5:2 | F5:4 | D6:2 A5:2 | Bb5:2 G5:2 | E5:2 C#5:2 | D5:4` }
  ],
  harmony: "Dm Gm C F Dm Bb A Dm Dm Gm C F Dm Bb A Dm",
  layers: ["pad", "longBass"]
};

// «Снежки» (бонус «Зимы», winter-7): весёлая догонялка — колокольчик бежит по аккордам, бас «ум-па», аккорды
// на слабые доли и хэты восьмыми. До мажор, 150 ударов. Часть B — мягче, на флейте-«лиде».
const SNOWBALL = {
  bpm: 150,
  volume: 0.42,
  parts: [
    { lead: "bell", text: `
      G4:0.5 C5:0.5 E5:0.5 G5:0.5 E5:1 C5:1 | A4:0.5 C5:0.5 F5:0.5 A5:0.5 F5:1 C5:1 |
      B4:0.5 D5:0.5 G5:1 F5:0.5 E5:0.5 D5:1 | E5:1 C5:1 G4:2 |
      A4:0.5 C5:0.5 E5:0.5 A5:0.5 G5:1 E5:1 | F5:0.5 E5:0.5 D5:0.5 C5:0.5 A4:1 C5:1 |
      D5:0.5 E5:0.5 F5:0.5 G5:0.5 B5:1 D6:1 | C6:2 -:2` },
    { lead: "lead", soft: true, text: `
      A5:1 F5:0.5 A5:0.5 C6:1 A5:1 | G5:1 E5:0.5 G5:0.5 C6:2 |
      F#5:1 A5:0.5 C6:0.5 D6:1 C6:1 | B5:1 G5:1 D5:2 |
      A5:0.5 G5:0.5 F5:0.5 E5:0.5 F5:1 A5:1 | G5:0.5 F5:0.5 E5:0.5 D5:0.5 E5:1 G5:1 |
      D5:1 G5:1 B5:1 D6:1 | C6:3 -:1` }
  ],
  harmony: "C F G C Am F G C F C D7 G F C G C",
  layers: ["umpa", "offChords", "hats"]
};

const THEMES = { wastes: WASTES, snowball: SNOWBALL, chase: CHASE, depot: DEPOT, boiler: BOILER, pocket: POCKET, finale: FINALE, forest: FOREST, desert: DESERT, winter: WINTER, festive: FESTIVE, factory: FACTORY, menu: MENU, sim: SIM, sad: SAD };

// --- Слои: события одного такта из его аккорда ---
const LAYERS = {
  umpa: (bass, triad, start) => [
    { beat: start, type: "bass", freq: bass },
    { beat: start + 2, type: "bass", freq: bass * 1.5 }
  ],
  offChords: (bass, triad, start) => [
    { beat: start + 1, type: "chord", freqs: triad },
    { beat: start + 3, type: "chord", freqs: triad }
  ],
  jingle: (bass, triad, start) => Array.from({ length: 8 }, (_, eighth) => ({ beat: start + eighth / 2, type: "jingle", accent: eighth % 2 === 1 })),
  pad: (bass, triad, start) => [{ beat: start, type: "pad", freqs: triad, beats: 4 }],
  pluckBass: (bass, triad, start) => [
    { beat: start, type: "bass", freq: bass, decay: 0.55 },
    { beat: start + 2, type: "bass", freq: bass * 1.5, decay: 0.4, soft: true }
  ],
  longBass: (bass, triad, start) => [{ beat: start, type: "bass", freq: bass, decay: 2.2, soft: true }],
  drone: (bass, triad, start) => [{ beat: start, type: "drone", freq: bass, beats: 4 }],
  // Завод: удар пресса раз в такт, поршень синкопами (1 и 2 и · 3 и 4 ·), звон на 2 и 4, пар в конце такта
  press: (bass, triad, start) => [{ beat: start, type: "doum" }],
  piston: (bass, triad, start) => [0, 0.5, 1.5, 2, 2.5, 3.5].map((offset) => ({ beat: start + offset, type: "piston", freq: bass, accent: offset % 2 === 0 })),
  clank: (bass, triad, start) => [{ beat: start + 1, type: "clank" }, { beat: start + 3, type: "clank", accent: true }],
  steam: (bass, triad, start) => [{ beat: start + 3.5, type: "steam" }],
  // Ритм «максум»: дум — тек — · — тек — дум — · — тек — ·
  frameDrum: (bass, triad, start) => [
    { beat: start, type: "doum" }, { beat: start + 0.5, type: "tek" }, { beat: start + 1.5, type: "tek" },
    { beat: start + 2, type: "doum" }, { beat: start + 3, type: "tek" }, { beat: start + 3.5, type: "tek", soft: true }
  ],
  // Меню: бас восьмыми, хэты восьмыми (последний в такте — открытый), аккорды на «и» первой и третьей доли,
  // тарелка раз в четыре такта
  drive: (bass, triad, start) => Array.from({ length: 8 }, (_, eighth) => ({ beat: start + eighth / 2, type: "pulse", freq: bass, accent: eighth % 2 === 0 })),
  hats: (bass, triad, start) => Array.from({ length: 8 }, (_, eighth) => ({ beat: start + eighth / 2, type: "hat", accent: eighth % 2 === 1, open: eighth === 7 })),
  stab: (bass, triad, start) => [{ beat: start + 0.5, type: "chord", freqs: triad }, { beat: start + 2.5, type: "chord", freqs: triad }],
  crash: (bass, triad, start) => (start % 16 === 0 ? [{ beat: start, type: "crash" }] : []),
  // «Тренажёр»: арпеджио аккорда шестнадцатыми (вверх-вниз) и треугольный бас восьмыми с октавой
  arp: (bass, triad, start) => Array.from({ length: 16 }, (_, step) => {
    const order = [0, 1, 2, 1];
    return { beat: start + step / 4, type: "arp", freq: triad[order[step % 4]] * 2, accent: step % 4 === 0 };
  }),
  triBass: (bass, triad, start) => Array.from({ length: 8 }, (_, eighth) => ({ beat: start + eighth / 2, type: "triBass", freq: eighth % 2 ? bass * 2 : bass })),
  // Тревога на боссе: бас восьмыми, бочка на 1 и 3, хлопок на 2 и 4
  pulse: (bass, triad, start) => Array.from({ length: 8 }, (_, eighth) => ({ beat: start + eighth / 2, type: "pulse", freq: bass * 2, accent: eighth % 2 === 0 })),
  kit: (bass, triad, start) => [
    { beat: start, type: "kick" }, { beat: start + 1, type: "snare" }, { beat: start + 2, type: "kick" },
    { beat: start + 2.5, type: "kick", soft: true }, { beat: start + 3, type: "snare" }
  ]
};

function parseMelody(text) {
  const notes = [];
  let beat = 0;
  for (const token of text.replace(/\|/g, " ").trim().split(/\s+/)) {
    const [name, length] = token.split(":");
    if (name !== "-") notes.push({ beat, freq: frequency(name), length: Number(length) });
    beat += Number(length);
  }
  return { notes, beats: beat };
}

// Все события одного круга темы, отсортированы по долям.
function compile(theme, boss) {
  const events = [];
  let offset = 0;
  for (const part of theme.parts) {
    const melody = parseMelody(part.text);
    for (const note of melody.notes) {
      events.push({ beat: offset + note.beat, type: part.lead, freq: note.freq, length: note.length, soft: part.soft && !boss });
    }
    offset += melody.beats;
  }
  const harmony = theme.harmony.split(" ");
  const layers = boss ? [...theme.layers.filter((name) => name !== "pad" && name !== "longBass" && name !== "piston" && name !== "kit"), "pulse", "kit"] : theme.layers;
  harmony.forEach((chord, bar) => {
    const [bass, triad] = CHORDS[chord];
    for (const name of layers) events.push(...LAYERS[name](frequency(bass), triad.map(frequency), bar * 4));
  });
  events.sort((a, b) => a.beat - b.beat);
  const bpm = boss ? Math.round(theme.bpm * BOSS_TEMPO) : theme.bpm;
  return { events, beats: Math.max(offset, harmony.length * 4), beat: 60 / bpm, volume: theme.volume * (boss ? 1.1 : 1) };
}

const compiled = new Map();
function songFor(key) {
  if (!compiled.has(key)) {
    const [name, variant] = key.split(":");
    compiled.set(key, compile(THEMES[name], variant === "boss"));
  }
  return compiled.get(key);
}

// Какая тема нужна сейчас: null — тишина.
const PREVIEW = typeof location !== "undefined" ? new URLSearchParams(location.search).get("music") : null;
function wantedSong() {
  if (getVolume("music") <= 0 || !isMusicEnabled()) return null;
  // Прослушивание темы: ?music=имя[:boss]
  if (PREVIEW && THEMES[PREVIEW.split(":")[0]]) return PREVIEW;
  if (game.cutsceneMusic) return game.cutsceneMusic; // катсцена (ui.js, playCutscene)
  if (game.demo) return "menu"; // главное меню: за ним бой ботов
  if (game.phase !== "running" || !game.mission || !game.map || !game.map.theme) return null;
  if (game.musicOff) return null; // сцена выключила музыку (финал «Завода»: подъехали к «Горну»)
  const theme = game.map.theme;
  // theme.music — своя тема карты (DLC «Защитница Пустошей»: wastes поверх пустынной темы)
  const name = theme.music && THEMES[theme.music] ? theme.music : theme.festive ? "festive" : THEMES[theme.style] ? theme.style : "forest";
  // Сцена с боссом (def.bossMusic) — эпичная тема с самого начала, не дожидаясь, пока босс выйдет;
  // def.calmMusic — обычная тема, даже если босс уже на поле (спящий «Горн» в зале)
  const def = game.mission.def;
  if (def.music) return def.music; // своя тема сцены (финал «Завода»)
  const boss = !def.calmMusic && ((game.boss && game.boss.health > 0 && game.boss.alive !== false) || Boolean(def.bossMusic));
  return name + (boss ? ":boss" : "");
}

const state = { playing: false, key: "", song: null, out: null, gain: null, loopStart: 0, index: 0 };

// --- Инструменты ---
function envelope(context, time, volume, attack, decay) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  gain.connect(state.gain);
  return gain;
}

function voice(type, freq, time, volume, decay, attack = 0.006) {
  const { context } = state.out;
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(envelope(context, time, volume, attack, decay));
  osc.start(time);
  osc.stop(time + attack + decay + 0.05);
  return osc;
}

function noise(time, volume, decay, filterType, cutoff, rate = 1) {
  const { context, noiseBuffer } = state.out;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  source.playbackRate.value = rate * (0.8 + Math.random() * 0.4);
  const filter = context.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = cutoff;
  source.connect(filter);
  filter.connect(envelope(context, time, volume, 0.004, decay));
  source.start(time, Math.random() * 0.5);
  source.stop(time + decay + 0.05);
}

// Нота, которая держится length долей: плавная атака, ровное звучание, мягкое затухание.
function held(type, freq, time, volume, length, attack, release, detune = 0) {
  const { context } = state.out;
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  const gain = context.createGain();
  const end = time + Math.max(attack + 0.05, length);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(volume, time + attack);
  gain.gain.setValueAtTime(volume, end);
  gain.gain.exponentialRampToValueAtTime(0.0001, end + release);
  osc.connect(gain);
  gain.connect(state.gain);
  osc.start(time);
  osc.stop(end + release + 0.05);
  return osc;
}

function play(event, time) {
  const { context } = state.out;
  const beat = state.song.beat;
  switch (event.type) {
    case "bell": {
      // Колокольчик: основной тон + негармонический обертон, быстро гаснущий
      const decay = Math.min(1.4, 0.35 + event.length * beat * 0.9);
      const volume = event.soft ? 0.11 : 0.15;
      voice("sine", event.freq, time, volume, decay);
      voice("sine", event.freq * 2, time, volume * 0.35, decay * 0.6);
      voice("sine", event.freq * 2.76, time, volume * 0.18, 0.25);
      break;
    }
    case "flute": {
      // Флейта: синус с вибрато, которое вступает не сразу, и лёгкий «воздух» в атаке
      const length = event.length * beat * 0.92;
      const volume = event.soft ? 0.085 : 0.11;
      const osc = held("sine", event.freq, time, volume, length, 0.07, 0.18);
      held("triangle", event.freq * 2, time, volume * 0.12, length, 0.09, 0.12);
      const lfo = context.createOscillator();
      const depth = context.createGain();
      lfo.frequency.value = 5.2;
      depth.gain.setValueAtTime(0, time);
      depth.gain.linearRampToValueAtTime(event.freq * 0.006, time + Math.min(0.35, length));
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(time);
      lfo.stop(time + length + 0.25);
      noise(time, volume * 0.25, 0.08, "bandpass", event.freq * 2);
      break;
    }
    case "pluck": {
      // Уд: пила через фильтр, который быстро закрывается, — звонкий щипок, тёплый хвост
      const volume = event.soft ? 0.075 : 0.095;
      const decay = Math.min(0.9, 0.3 + event.length * beat * 0.5);
      const osc = context.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = event.freq;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 2;
      filter.frequency.setValueAtTime(3200, time);
      filter.frequency.exponentialRampToValueAtTime(500, time + 0.25);
      osc.connect(filter);
      filter.connect(envelope(context, time, volume, 0.004, decay));
      osc.start(time);
      osc.stop(time + decay + 0.06);
      voice("sine", event.freq, time, volume * 0.5, decay);
      break;
    }
    case "glass": {
      // Челеста: чистый тон и тихий высокий обертон, долгий звон
      const volume = event.soft ? 0.08 : 0.1;
      const decay = Math.min(2.6, 0.8 + event.length * beat);
      voice("sine", event.freq, time, volume, decay, 0.01);
      voice("sine", event.freq * 3, time, volume * 0.12, decay * 0.4, 0.01);
      voice("triangle", event.freq / 2, time, volume * 0.15, decay * 0.7, 0.02);
      break;
    }
    case "anvil": {
      // Удар по металлу: чистый тон, негармонический обертон (×2.41), быстро гаснущий «звяк» и щелчок молотка
      const volume = event.soft ? 0.075 : 0.1;
      const decay = Math.min(0.9, 0.25 + event.length * beat * 0.6);
      voice("sine", event.freq, time, volume, decay);
      voice("sine", event.freq * 2.41, time, volume * 0.3, decay * 0.35);
      voice("square", event.freq, time, volume * 0.06, 0.1);
      noise(time, volume * 0.3, 0.03, "highpass", 5000);
      break;
    }
    case "lead": {
      // Синт-ведущий: две расстроенные пилы и квадрат октавой ниже через фильтр, который «раскрывается» на атаке
      const length = Math.max(0.08, event.length * beat * 0.9);
      const volume = event.soft ? 0.045 : 0.06;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 3;
      filter.frequency.setValueAtTime(800, time);
      filter.frequency.linearRampToValueAtTime(3400, time + 0.03);
      filter.frequency.exponentialRampToValueAtTime(1500, time + 0.03 + length);
      const gain = context.createGain();
      const end = time + length;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(volume, time + 0.012);
      gain.gain.setValueAtTime(volume, end);
      gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.09);
      filter.connect(gain);
      gain.connect(state.gain);
      for (const [type, ratio, detune, level] of [["sawtooth", 1, -9, 1], ["sawtooth", 1, 9, 1], ["square", 0.5, 0, 0.5]]) {
        const osc = context.createOscillator();
        osc.type = type;
        osc.frequency.value = event.freq * ratio;
        osc.detune.value = detune;
        const mix = context.createGain();
        mix.gain.value = level;
        osc.connect(mix);
        mix.connect(filter);
        osc.start(time);
        osc.stop(end + 0.12);
      }
      break;
    }
    case "hat":
      noise(time, event.open ? 0.03 : event.accent ? 0.032 : 0.02, event.open ? 0.2 : 0.035, "highpass", 8000);
      break;
    case "crash":
      noise(time, 0.05, 1.2, "highpass", 4500);
      break;
    case "piston": {
      // Поршень: глухая пила через низкий фильтр, короткая
      const osc = context.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = event.freq;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = event.accent ? 420 : 320;
      osc.connect(filter);
      filter.connect(envelope(context, time, event.accent ? 0.09 : 0.065, 0.004, 0.14));
      osc.start(time);
      osc.stop(time + 0.2);
      break;
    }
    case "clank":
      voice("sine", 1180, time, event.accent ? 0.05 : 0.035, 0.18, 0.002);
      voice("sine", 1730, time, event.accent ? 0.03 : 0.02, 0.1, 0.002);
      noise(time, 0.04, 0.05, "bandpass", 4200);
      break;
    case "steam":
      noise(time, 0.022, 0.28, "highpass", 7000);
      break;
    case "pad": {
      // Фон: по два слегка расстроенных треугольника на ноту, медленная атака
      const length = event.beats * beat;
      for (const freq of event.freqs) {
        held("triangle", freq, time, 0.018, length, length * 0.35, 0.6, -7);
        held("triangle", freq, time, 0.018, length, length * 0.35, 0.6, 7);
      }
      break;
    }
    case "bass":
      voice("triangle", event.freq, time, event.soft ? 0.13 : 0.2, event.decay || 0.42);
      break;
    case "drone":
      held("triangle", event.freq, time, 0.07, event.beats * beat, 0.3, 0.5);
      held("sine", event.freq * 2, time, 0.025, event.beats * beat, 0.4, 0.4);
      break;
    case "chord":
      for (const freq of event.freqs) voice("triangle", freq, time, 0.035, 0.22);
      break;
    case "jingle":
      // Бубенцы: короткий шум через высокий фильтр
      noise(time, event.accent ? 0.07 : 0.04, event.accent ? 0.12 : 0.07, "highpass", 6500);
      break;
    case "doum": {
      const osc = voice("sine", 110, time, 0.22, 0.32, 0.003);
      osc.frequency.setValueAtTime(110, time);
      osc.frequency.exponentialRampToValueAtTime(58, time + 0.18);
      break;
    }
    case "tek":
      noise(time, event.soft ? 0.03 : 0.05, 0.05, "bandpass", 3200);
      break;
    case "chip": {
      // Квадрат с коротким «щелчком» атаки и лёгким вибрато на длинных нотах
      const length = Math.max(0.06, event.length * beat * 0.85);
      const volume = event.soft ? 0.03 : 0.04;
      const osc = held("square", event.freq, time, volume, length, 0.005, 0.04);
      if (length > 0.3) {
        const lfo = context.createOscillator();
        const depth = context.createGain();
        lfo.frequency.value = 6;
        depth.gain.setValueAtTime(0, time);
        depth.gain.linearRampToValueAtTime(event.freq * 0.01, time + 0.25);
        lfo.connect(depth);
        depth.connect(osc.frequency);
        lfo.start(time);
        lfo.stop(time + length + 0.1);
      }
      break;
    }
    case "arp":
      voice("square", event.freq, time, event.accent ? 0.018 : 0.012, 0.06, 0.002);
      break;
    case "triBass":
      voice("triangle", event.freq, time, 0.11, 0.16, 0.003);
      break;
    case "pulse": {
      const osc = context.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = event.freq;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = event.accent ? 900 : 650;
      osc.connect(filter);
      filter.connect(envelope(context, time, event.accent ? 0.07 : 0.05, 0.004, 0.11));
      osc.start(time);
      osc.stop(time + 0.16);
      break;
    }
    case "kick": {
      const osc = voice("sine", 120, time, event.soft ? 0.16 : 0.26, 0.24, 0.003);
      osc.frequency.setValueAtTime(130, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.15);
      break;
    }
    case "snare":
      noise(time, 0.07, 0.14, "bandpass", 1800);
      voice("triangle", 190, time, 0.05, 0.08);
      break;
    default:
      break;
  }
}

function start(out, key) {
  const { context, master } = out;
  state.out = out;
  state.key = key;
  state.song = songFor(key);
  state.gain = context.createGain();
  state.gain.gain.setValueAtTime(0.0001, context.currentTime);
  state.gain.gain.setTargetAtTime(state.song.volume, context.currentTime, 0.4);
  state.gain.connect(master);
  state.loopStart = context.currentTime + 0.1;
  state.index = 0;
  state.playing = true;
}

function stop() {
  if (!state.playing) return;
  state.playing = false;
  state.key = "";
  const { context } = state.out;
  const gain = state.gain;
  // game.musicOff === "cut" — музыка обрывается разом (последний выстрел финала «Завода»)
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(0.0001, context.currentTime, game.musicOff === "cut" ? 0.005 : 0.25);
  setTimeout(() => gain.disconnect(), 1500);
  state.gain = null;
}

// Что играет сейчас (для проверок): "" — тишина, иначе «тема» или «тема:boss».
export function currentMusic() {
  return state.playing ? state.key : "";
}

// Каждый кадр: включить, сменить тему (плавно), выключить или дописать ноты в очередь.
export function updateMusic() {
  const key = wantedSong();
  if (!key) {
    stop();
    return;
  }
  const out = audioOut();
  if (!out || out.context.state !== "running") return;
  if (state.playing && state.key !== key) stop();
  if (!state.playing) start(out, key);
  const { song } = state;
  const now = out.context.currentTime;
  const loopLength = song.beats * song.beat;
  // Вкладка спала дольше круга — начинаем с ближайшей доли, без пачки старых нот
  if (now - state.loopStart > loopLength * 2) {
    state.loopStart = now + 0.05;
    state.index = 0;
  }
  for (;;) {
    const event = song.events[state.index];
    const time = state.loopStart + event.beat * song.beat;
    if (time > now + LOOKAHEAD) break;
    if (time >= now - 0.05) play(event, Math.max(time, now));
    state.index += 1;
    if (state.index >= song.events.length) {
      state.index = 0;
      state.loopStart += loopLength;
    }
  }
}
