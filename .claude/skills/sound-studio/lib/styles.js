// Стили: из чего собирается музыка каждого жанра. Только данные, играет ими compose.js.
//
// bpm: пределы темпа; keys: удобные тональности; main, other, calm: гармонии из PROGRESSIONS для главного раздела, контраста и передышки;
// tracks: дорожки по ролям, у каждой роли список вариантов; plays: что роль играет, список вариантов, выбор за зерном;
// drums: рисунки для тихого (0), обычного (1) и полного (2) звучания; lead: { density, leap, range }; form: порядок разделов; beats: долей в такте.
const t = (play, vol, o = {}) => ({ play, vol, ...o }), kit = (name, vol, o = {}) => ({ kit: name, vol, ...o });

export const STYLES = {
  synthwave: {
    title: 'Синтвейв', about: 'ночной город, неон, ровный пульс', bpm: [84, 108], keys: ['A', 'F#', 'D', 'E', 'C#'], main: ['neon', 'longing', 'drive'], other: ['drive', 'longing', 'march'], calm: ['longing', 'neon'],
    tracks: { pad: [t('neonPad', 0.62, { room: 0.5, duck: 0.45 })], arp: [t('neonPluck', 0.5, { echo: 0.35, room: 0.2, pan: 0.18, duck: 0.25, layer: 0 })], bass: [t('sawBass', 0.72, { duck: 0.5, layer: 1 })], lead: [t('neonLead', 0.62, { echo: 0.4, room: 0.35, layer: 2, human: 0.4 }), t('razorLead', 0.5, { echo: 0.4, room: 0.3, layer: 2 })], bell: [t('bell', 0.3, { echo: 0.5, room: 0.5, pan: -0.3 })], drums: [kit('retro', 0.72, { room: 0.12, layer: 1 })] },
    plays: { pad: [{ chord: 'hold', size: 4, center: 60 }], arp: [{ arp: 'updown', step: 0.25, octaves: 2, gate: 0.7, center: 60 }, { arp: '0 2 1 3 2 4 3 5', step: 0.25, gate: 0.7, center: 60 }, { arp: 'up', step: 0.25, octaves: 2, gate: 0.6, mask: 'xx.xx.xx', center: 62 }], bass: [{ bass: 'R.R.R.R.R.R.R.R.' }, { bass: 'R-r.R-r.R-r.8-r.' }, { bass: 'rrRrrrRrrrRrrr8r' }], drums: ['retro', 'retroRun'] },
    drums: ['pulse', 'retro', 'retroRun'], lead: { density: 1.2, leap: 0.3, range: [69, 86] }, form: 'intro a a2 b a2 rest b a', mix: { vol: 0.8, room: { time: 2.4, dark: 0.45 }, echo: { beats: 0.75, back: 0.4, cut: 3200 } },
  },
  darksynth: {
    title: 'Дарксинт', about: 'схватка, перегруз, железный ритм', bpm: [112, 134], keys: ['E', 'D', 'F', 'C'], main: ['threat', 'march', 'drive'], other: ['siege', 'drive'], calm: ['threat', 'lament'],
    tracks: { pad: [t('darkPad', 0.6, { room: 0.35, duck: 0.5 })], arp: [t('chipArp', 0.36, { echo: 0.25, pan: 0.25, layer: 1 }), t('neonPluck', 0.4, { echo: 0.2, pan: -0.2, layer: 1 })], bass: [t('growlBass', 0.72, { drive: 0.35, duck: 0.45, layer: 0 }), t('acidBass', 0.66, { drive: 0.3, duck: 0.4, layer: 0 })], lead: [t('razorLead', 0.52, { echo: 0.25, room: 0.25, drive: 0.15, layer: 2 })], bell: [t('neonStab', 0.52, { room: 0.35, layer: 1 })], drums: [kit('heavy', 0.72, { room: 0.1, layer: 0 })] },
    plays: { pad: [{ chord: 'hold', size: 3, center: 48 }], arp: [{ arp: 'up', step: 0.25, octaves: 2, gate: 0.4, mask: 'X.xxX.xx', center: 60 }, { arp: 'thumb', step: 0.25, octaves: 1, gate: 0.45, center: 64 }], bass: [{ bass: 'R.rrR.rrR.rrR.8a', low: 28 }, { bass: 'RrrRrrRrRrrRrr8r', low: 28 }, { bass: 'R.R.r.R.R.R.r.5a', low: 28 }], bell: [{ chord: 'x......x....x...', size: 3, center: 60, gate: 0.6 }], drums: ['crush'] },
    drums: ['floor', 'crush', 'siege'], lead: { density: 1.8, leap: 0.4, range: [64, 81] }, form: 'intro a a2 b a rest b a2', mix: { vol: 0.74, room: { time: 1.6, dark: 0.6 }, echo: { beats: 0.5, back: 0.3, cut: 2400 } },
  },
  neonrain: {
    title: 'Неоновый дождь', about: 'пустая улица, дождь, мысли вслух', bpm: [66, 82], keys: ['F#', 'C', 'G', 'D'], main: ['noir', 'longing'], other: ['longing', 'lament'], calm: ['noir'],
    tracks: { pad: [t('warmPad', 0.7, { room: 0.6 }), t('choirPad', 0.5, { room: 0.6 })], arp: [t('electricPiano', 0.5, { room: 0.35, echo: 0.25, human: 1 })], bass: [t('subBass', 0.62, { layer: 1 })], lead: [t('flute', 0.42, { room: 0.55, echo: 0.35, layer: 2, human: 0.8 }), t('neonLead', 0.4, { room: 0.5, echo: 0.45, layer: 2, low: 3200 })], bell: [t('glassPad', 0.34, { room: 0.6, pan: 0.3 })], drums: [kit('dusty', 0.6, { room: 0.18, layer: 1, human: 0.7 })] },
    plays: { pad: [{ chord: 'hold', size: 4, center: 57, open: true }], arp: [{ chord: '..x.....x-....x.', size: 3, center: 65, gate: 1.2 }, { arp: '0 1 2 3 . 2 1 .', step: 0.5, gate: 1.3, center: 62 }], bass: [{ bass: 'R-----..r---5-..' }, { bass: 'R-------....8-a-' }], drums: ['half', 'dusty'] },
    drums: ['none', 'half', 'dusty'], swing: 0.35, swingGrid: 0.25, lead: { density: 0.7, leap: 0.35, range: [66, 82] }, form: 'intro a a2 b rest a b a2', mix: { vol: 0.86, room: { time: 3.4, dark: 0.6 }, echo: { beats: 1.5, back: 0.42, cut: 1900 } },
  },
  ambient: {
    title: 'Эмбиент', about: 'простор, почти без ритма', bpm: [54, 70], keys: ['D', 'A', 'E', 'G'], main: ['float', 'longing'], other: ['float', 'longing'], calm: ['float'],
    tracks: { pad: [t('glassPad', 0.6, { room: 0.8 }), t('warmPad', 0.7, { room: 0.7 })], arp: [t('softPluck', 0.36, { room: 0.6, echo: 0.55, human: 1 }), t('harp', 0.36, { room: 0.6, echo: 0.5, human: 1 })], bass: [t('subBass', 0.5, { layer: 0 })], lead: [t('whistle', 0.3, { room: 0.8, echo: 0.4, layer: 2, human: 1 }), t('choirPad', 0.4, { room: 0.8, layer: 1 })], bell: [t('musicBox', 0.32, { room: 0.8, echo: 0.6, pan: -0.25 })], drums: [kit('dusty', 0.3, { layer: 3, room: 0.5 })] },
    plays: { pad: [{ chord: 'hold', size: 4, center: 62, open: true }], arp: [{ arp: 'random', step: 1, gate: 2, mask: 'x..x.x..', octaves: 2, center: 64 }, { arp: 'wave', step: 1, gate: 1.8, mask: 'xx.x', center: 64 }], bass: [{ bass: 'R---------------' }], drums: ['heart'] },
    drums: ['none', 'none', 'heart'], lead: { density: 0, leap: 0.3, range: [66, 81] }, form: 'intro a b a2 rest b a', mix: { vol: 0.95, room: { time: 5, dark: 0.5, vol: 1 }, echo: { beats: 2, back: 0.5, cut: 2200 } },
  },
  lofi: {
    title: 'Лоуфай', about: 'тёплый вечер, работа руками, уют', bpm: [70, 86], keys: ['C', 'F', 'G', 'Bb'], main: ['sleepy'], other: ['bright', 'sleepy'], calm: ['sleepy'],
    tracks: { pad: [t('feltPiano', 0.55, { room: 0.25, human: 1, low: 2600 }), t('electricPiano', 0.55, { room: 0.25, human: 1 })], arp: [t('guitar', 0.4, { room: 0.25, human: 1, pan: 0.25, low: 3000 })], bass: [t('uprightBass', 0.66, { human: 0.6, layer: 0 })], lead: [t('softPluck', 0.5, { room: 0.35, echo: 0.2, layer: 2, human: 1 }), t('flute', 0.34, { room: 0.4, layer: 2, human: 1 })], bell: [t('musicBox', 0.24, { room: 0.4, pan: -0.3 })], drums: [kit('dusty', 0.74, { layer: 1, human: 0.8 })] },
    plays: { pad: [{ chord: 'x-----..x---....', size: 4, center: 60 }, { chord: 'x-------..x-----', size: 4, center: 60 }], arp: [{ arp: 'alberti', step: 0.5, gate: 1.1, mask: '.xxx', center: 64 }], bass: [{ bass: 'R---..r-5---..a-' }, { bass: 'R-----r.8---5-a-' }], drums: ['dusty'] },
    drums: ['none', 'dusty', 'dusty'], swing: 0.55, swingGrid: 0.25, lead: { density: 1, leap: 0.3, range: [67, 84] }, form: 'intro a a2 b a rest b a2', mix: { vol: 0.86, room: { time: 1.6, dark: 0.7 }, echo: { beats: 1, back: 0.25, cut: 1800 } },
  },
  chiptune: {
    title: 'Чиптюн', about: 'приставка, бег, азарт', bpm: [128, 160], keys: ['C', 'D', 'G', 'A'], main: ['bright', 'drive', 'hero'], other: ['hero', 'march'], calm: ['longing', 'bright'],
    tracks: { pad: [t('chipPad', 0.44, { layer: 1 })], arp: [t('chipArp', 0.44, { pan: 0.3, echo: 0.15 })], bass: [t('chipBass', 0.72, { layer: 0 })], lead: [t('chipLead', 0.6, { pan: -0.12, echo: 0.2, layer: 1 }), t('chipThin', 0.56, { pan: -0.12, echo: 0.2, layer: 1 })], bell: [t('chipThin', 0.24, { pan: 0.4, echo: 0.4 })], drums: [kit('chip', 0.7, { layer: 0 })] },
    plays: { pad: [{ chord: 'x..x..x.x..x..x.', size: 3, center: 60, gate: 0.6 }], arp: [{ arp: 'up', step: 0.125, octaves: 1, gate: 0.9, size: 3, center: 67 }, { arp: 'updown', step: 0.25, octaves: 2, gate: 0.6, size: 3, center: 67 }], bass: [{ bass: 'R.8.R.8.R.8.R.8.' }, { bass: 'R.RR8.R.R.RR8.a.' }], drums: ['chip'] },
    drums: ['pulse', 'chip', 'chip'], lead: { density: 2, leap: 0.45, range: [69, 88] }, form: 'intro a a2 b a b rest a2', mix: { vol: 0.8, room: { time: 0.8, dark: 0.4, vol: 0.4 }, echo: { beats: 0.75, back: 0.3, cut: 5000 } },
  },
  epic: {
    title: 'Легенда', about: 'оркестр, большие барабаны, высокий смысл', bpm: [84, 104], keys: ['D', 'C', 'E', 'G'], main: ['march', 'neon', 'siege'], other: ['hero', 'siege'], calm: ['lament', 'longing'],
    tracks: { pad: [t('strings', 0.7, { room: 0.55 })], arp: [t('strings', 0.44, { room: 0.35, pan: 0.2, layer: 1 })], bass: [t('strings', 0.6, { room: 0.35, pan: -0.15, layer: 0 })], lead: [t('brass', 0.6, { room: 0.5, layer: 2, human: 0.4 }), t('reed', 0.5, { room: 0.55, layer: 2, human: 0.6 })], bell: [t('choirPad', 0.5, { room: 0.7, layer: 1 })], drums: [kit('taiko', 0.76, { room: 0.35, layer: 1 })] },
    plays: { pad: [{ chord: 'hold', size: 4, center: 60 }], arp: [{ arp: 'up', step: 0.25, gate: 0.55, mask: 'Xoxo', center: 64 }, { arp: 'alberti', step: 0.25, gate: 0.55, mask: 'XoxoXoxx', center: 62 }], bass: [{ bass: 'R---R---R---R-R-', low: 43 }, { bass: 'R-rrR-rrR-rrR-rr', low: 43 }], bell: [{ chord: 'hold', size: 3, center: 67 }], drums: ['drums', 'march'] },
    drums: ['heart', 'drums', 'march'], lead: { density: 1, leap: 0.45, range: [57, 74] }, form: 'intro a a2 b rest a b a2', mix: { vol: 0.86, room: { time: 3.6, dark: 0.45 }, echo: { beats: 1, back: 0.2, vol: 0.4 } },
  },
  folk: {
    title: 'Народный наигрыш', about: 'дорога, костёр, живые струны', bpm: [88, 116], keys: ['D', 'G', 'A', 'E'], main: ['wander', 'old'], other: ['old', 'wander'], calm: ['lament', 'wander'],
    tracks: { pad: [t('reed', 0.3, { room: 0.4 })], arp: [t('guitar', 0.56, { room: 0.25, human: 0.8, pan: -0.15 }), t('harp', 0.56, { room: 0.35, human: 0.8, pan: -0.15 })], bass: [t('uprightBass', 0.6, { human: 0.5, layer: 1 })], lead: [t('flute', 0.5, { room: 0.45, human: 0.7, layer: 1 }), t('whistle', 0.4, { room: 0.45, human: 0.7, layer: 1 })], bell: [t('harp', 0.34, { room: 0.5, pan: 0.3 })], drums: [kit('taiko', 0.5, { room: 0.25, layer: 2, human: 0.5 })] },
    plays: { pad: [{ chord: 'hold', size: 2, center: 55 }], arp: [{ strum: 'x.x.xxx.x.x.xxx.', center: 58, spread: 0.03 }, { arp: 'thumb', step: 0.5, gate: 1.3, center: 60 }], bass: [{ bass: 'R---....5---..a-' }, { bass: 'R---5---R---5-a-' }], drums: ['frame'] },
    drums: ['none', 'frame', 'drums'], swing: 0.2, lead: { density: 1.6, leap: 0.3, range: [67, 86] }, form: 'intro a a2 b a rest b a2', mix: { vol: 0.86, room: { time: 1.9, dark: 0.55 }, echo: { beats: 0.75, back: 0.15, vol: 0.3 } },
  },
  jazz: {
    title: 'Дымный джаз', about: 'бар под утро, детектив, контрабас', bpm: [92, 124], keys: ['C', 'F', 'G', 'D'], main: ['noir'], other: ['longing', 'noir'], calm: ['noir'],
    tracks: { pad: [t('electricPiano', 0.56, { room: 0.3, human: 0.9, pan: -0.2 })], arp: [t('guitar', 0.34, { room: 0.3, human: 0.9, pan: 0.3, low: 2400, layer: 1 })], bass: [t('uprightBass', 0.8, { human: 0.5 })], lead: [t('reed', 0.46, { room: 0.45, human: 0.9, layer: 2, low: 2600 }), t('brass', 0.36, { room: 0.5, human: 0.9, layer: 2, low: 1500 })], bell: [t('glassPad', 0.26, { room: 0.5 })], drums: [kit('dusty', 0.6, { human: 0.6, room: 0.2, layer: 0 })] },
    plays: { pad: [{ chord: '...x..x....x....', size: 4, center: 62, gate: 1.4 }, { chord: 'x-....x-..x-....', size: 4, center: 62 }], arp: [{ chord: '....x.......x...', size: 3, center: 67, gate: 0.8 }], bass: [{ bass: 'R---3---5---a---' }, { bass: 'R---5---8---a---' }], drums: ['brush'] },
    drums: ['brush', 'brush', 'dusty'], swing: 0.9, lead: { density: 1.7, leap: 0.45, range: [60, 79] }, form: 'intro a a2 b a rest b a2', mix: { vol: 0.9, room: { time: 1.5, dark: 0.65 }, echo: { beats: 1, back: 0.15, vol: 0.3 } },
  },
  house: {
    title: 'Клуб', about: 'танцпол, прямая бочка, подъёмы', bpm: [118, 126], keys: ['A', 'F', 'G', 'C'], main: ['drive', 'longing', 'neon'], other: ['longing', 'drive'], calm: ['longing'],
    tracks: { pad: [t('warmPad', 0.62, { room: 0.4, duck: 0.7 })], arp: [t('neonPluck', 0.44, { echo: 0.4, duck: 0.4, pan: 0.2, layer: 1 })], bass: [t('sawBass', 0.7, { duck: 0.65, layer: 0 }), t('subBass', 0.76, { duck: 0.6, layer: 0 })], lead: [t('neonLead', 0.46, { echo: 0.4, room: 0.3, duck: 0.3, layer: 2 })], bell: [t('neonStab', 0.56, { room: 0.35, echo: 0.3, duck: 0.4, layer: 1 })], drums: [kit('studio', 0.76, { room: 0.06, layer: 0 })] },
    plays: { pad: [{ chord: 'hold', size: 4, center: 60 }], arp: [{ arp: 'pinky', step: 0.25, gate: 0.5, center: 64 }, { arp: 'converge', step: 0.25, octaves: 2, gate: 0.5, mask: 'x.xxx.x.', center: 62 }], bass: [{ bass: '..R...R...R...R.' }, { bass: '..R.r.R...R.r.8a' }], bell: [{ chord: 'x..x..x...x..x..', size: 4, center: 64, gate: 0.6 }], drums: ['house'] },
    drums: ['floor', 'house', 'house'], lead: { density: 1.3, leap: 0.3, range: [69, 86] }, form: 'intro a a2 b a rest b a2', mix: { vol: 0.78, room: { time: 1.8, dark: 0.5 }, echo: { beats: 0.75, back: 0.4, cut: 3000 } },
  },
  dungeon: {
    title: 'Подземелье', about: 'тревога, эхо, редкие шаги', bpm: [60, 78], keys: ['C', 'D', 'B', 'E'], main: ['threat', 'siege'], other: ['siege', 'lament'], calm: ['threat'],
    tracks: { pad: [t('darkPad', 0.7, { room: 0.6 })], arp: [t('koto', 0.36, { room: 0.6, echo: 0.5, human: 1, pan: 0.3 }), t('musicBox', 0.32, { room: 0.7, echo: 0.5, human: 1, pan: 0.3 })], bass: [t('reeseBass', 0.5, { layer: 1 })], lead: [t('choirPad', 0.46, { room: 0.8, layer: 2 }), t('reed', 0.34, { room: 0.7, layer: 2 })], bell: [t('gong', 0.4, { room: 0.7 })], drums: [kit('taiko', 0.56, { room: 0.6, layer: 1 })] },
    plays: { pad: [{ chord: 'hold', size: 3, center: 48 }], arp: [{ arp: 'random', step: 0.5, gate: 1.4, mask: 'x..x...x..x.....', center: 66 }], bass: [{ bass: 'R---------------' }, { bass: 'R-------....r-a-' }], bell: [{ bass: 'R---------------', low: 36 }], drums: ['heart'] },
    drums: ['none', 'heart', 'frame'], lead: { density: 0.4, leap: 0.4, range: [60, 76] }, form: 'intro a b a2 rest b a', mix: { vol: 0.92, room: { time: 4.6, dark: 0.65 }, echo: { beats: 1.5, back: 0.45, cut: 1600 } },
  },
  orient: {
    title: 'Восточный сад', about: 'струны, флейта, пустота между нотами', bpm: [66, 88], keys: ['D', 'E', 'A', 'G'], main: ['wander', 'lament'], other: ['lament', 'wander'], calm: ['wander'],
    scale: 'hirajoshi', tracks: { pad: [t('choirPad', 0.32, { room: 0.6 })], arp: [t('koto', 0.56, { room: 0.35, echo: 0.2, human: 0.8 })], bass: [t('uprightBass', 0.5, { room: 0.3, human: 0.6, layer: 1 })], lead: [t('flute', 0.48, { room: 0.55, echo: 0.2, human: 0.9, layer: 1 })], bell: [t('bell', 0.24, { room: 0.6, pan: -0.3 })], drums: [kit('taiko', 0.54, { room: 0.4, layer: 2, human: 0.4 })] },
    plays: { pad: [{ chord: 'hold', size: 2, center: 57 }], arp: [{ arp: '0 2 1 3 . 2 4 .', step: 0.5, gate: 1.4, center: 60 }, { arp: 'up', step: 0.25, octaves: 2, gate: 1.2, mask: 'x...xxxx........', center: 60 }], bass: [{ bass: 'R-----------....' }], drums: ['frame'] },
    drums: ['none', 'heart', 'frame'], lead: { density: 0.8, leap: 0.4, range: [67, 84] }, form: 'intro a a2 rest b a b', mix: { vol: 0.9, room: { time: 3, dark: 0.5 }, echo: { beats: 1.5, back: 0.3, cut: 2400 } },
  },
};
