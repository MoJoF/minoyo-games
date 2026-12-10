// --- МИР 4: КОСМОС ---
// Планеты, корабли, туманности и чёрные дыры с порталами.
export default {
  name: 'Космос',
  icon: '🚀',
  accent: '#6366f1',
  music: { root: 55, tempo: 100, mode: 'minor', wave: 'triangle' },
  levels: [
    {
      name: 'Ракета',
      subtitle: 'Обратный отсчёт: три, два, один...',
      grid: [
        '.....RR.....',
        '....WWWW....',
        '....WCCW....',
        '....WCCW....',
        '....WWWW....',
        '...RWWWWR...',
        '..RRWWWWRR..',
        '.....AA.....',
        '....AYYA....'
      ]
    },
    {
      name: 'Окольцованный гигант',
      subtitle: 'Кольца из льда и камня',
      grid: [
        '.....YY.....',
        '...AAAAAA...',
        '..AYYYYYYA..',
        'NNNNNNNNNNNN',
        '..AYYYYYYA..',
        '...AAAAAA...',
        '.....YY.....'
      ]
    },
    {
      name: 'Луна и кратеры',
      subtitle: 'Обратная сторона ничем не хуже',
      grid: [
        '....WWWW....',
        '..WWWDWWWW..',
        '.WDDWWWWDWW.',
        '.WDDWWWWWWW.',
        '.WWWWWDDWWW.',
        '.WWDWWDDWWW.',
        '..WWWWWWWW..',
        '....WWWW....'
      ]
    },
    {
      name: 'Горизонт событий',
      subtitle: 'Порталы внутри кольца перебрасывают мяч',
      grid: [
        'V.V.V..V.V.V',
        '.VVVVVVVVVV.',
        'VV........VV',
        'V..O....O..V',
        'VV........VV',
        '.VVVVVVVVVV.',
        'V.V.V..V.V.V'
      ]
    },
    {
      name: 'Большой Ковш',
      subtitle: 'Звёзды крепкие, а линии созвездия невидимы',
      grid: [
        '3...........',
        '.II.........',
        '...3........',
        '....II......',
        '......3II3..',
        '......I..I..',
        '......3II3..'
      ]
    },
    {
      name: 'Орбитальная станция',
      subtitle: 'Солнечные панели и стыковочный узел',
      grid: [
        'UU.UU..UU.UU',
        'UU.UU..UU.UU',
        'DDDDDWWDDDDD',
        'UU.UU.WUU.UU',
        'UU.UU..UU.UU',
        '.....WW.....'
      ]
    },
    {
      name: 'Летающая тарелка',
      subtitle: 'Луч похищения уже включён',
      grid: [
        '....CCCC....',
        '...CWWWWC...',
        '.DDDDDDDDDD.',
        'DYDDYDDYDDYD',
        '.DDDDDDDDDD.',
        '...J....J...',
        '..J......J..',
        '.J........J.'
      ]
    },
    {
      name: 'Комета',
      subtitle: 'Ледяное ядро и длинный хвост',
      grid: [
        '.........WW.',
        '.......CWWW.',
        '.....CCWWW..',
        '...UCCC.....',
        '.UUC........',
        'UU..........'
      ]
    },
    {
      name: 'Марсоход',
      subtitle: 'Шесть колёс на красной пыли',
      grid: [
        '.......D....',
        '......DDD...',
        '..DDDDDD....',
        '.AWWWWWWWA..',
        '.WWWWWWWWW..',
        '.KK.KK.KK...',
        'AAAAAAAAAAAA',
        'ANAANAAANAAA'
      ]
    },
    {
      name: 'Солнечная система',
      subtitle: 'От Меркурия до Нептуна',
      grid: [
        'AA..........',
        'YAA..C...U..',
        'YYA.........',
        'YAA...R...G.',
        'AA......N...',
        '.........P..'
      ]
    },
    {
      name: 'Пояс астероидов',
      subtitle: 'Камни дрейфуют — целься с упреждением',
      grid: [
        'DD.DDD.DD.DD',
        '..H.........',
        'D.DD.D.DDD.D',
        '.......H....',
        'DDD.DD.D.DDD',
        '....H.......',
        '.D.DDD.DD.D.'
      ]
    },
    {
      name: 'Спиральная галактика',
      subtitle: 'Миллиарды звёзд вокруг яркого ядра',
      grid: [
        '...VVVV.....',
        '..V....VV...',
        '.V..WWW..V..',
        '.V.W...W.V..',
        '.V.W.Y.W..V.',
        '..V.W..W..V.',
        '...V.WW..V..',
        '....V...V...',
        '.....VVV....'
      ]
    },
    {
      name: 'Космонавт',
      subtitle: 'Выход в открытый космос',
      grid: [
        '...WWWWWW...',
        '..WWCCCCWW..',
        '..WCCWCCCW..',
        '..WWCCCCWW..',
        '.WWWWWWWWWW.',
        '.WW.WRRW.WW.',
        '....WWWW....',
        '....WW.WW...'
      ]
    },
    {
      name: 'Спутник связи',
      subtitle: 'Сигнал идёт — панели развёрнуты',
      grid: [
        'UUU......UUU',
        'UUU..WW..UUU',
        'UUUDDWWDDUUU',
        'UUU..WW..UUU',
        'UUU..D...UUU',
        '.....D......'
      ]
    },
    {
      name: 'Туманность',
      subtitle: 'Половина облака газа невидима',
      grid: [
        '..IIPPPPII..',
        '.IPPIIIIPPI.',
        'IPPIVVVVIPPI',
        'IPIVVCCVVIPI',
        'IPIVVCCVVIPI',
        'IPPIVVVVIPPI',
        '.IPPIIIIPPI.',
        '..IIPPPPII..'
      ]
    },
    {
      name: 'Сверхновая',
      subtitle: 'Звезда вот-вот взорвётся',
      grid: [
        '.....Y......',
        '..Y..A..Y...',
        '...AABAA....',
        'YAABBXBBAAY.',
        '...AABAA....',
        '..Y..A..Y...',
        '.....Y......'
      ]
    },
    {
      name: 'Червоточина',
      subtitle: 'Два прохода сквозь пространство',
      grid: [
        'O..........O',
        '.VVVVVVVVVV.',
        '.V22222222V.',
        '.V2O....O2V.',
        '.V22222222V.',
        '.VVVVVVVVVV.'
      ]
    },
    {
      name: 'Метеоритный дождь',
      subtitle: 'Камни всё крепче ближе к земле',
      grid: [
        'A..A..A..A..',
        '.A..A..A..A.',
        '..R..R..R..R',
        '............',
        '3..3..3..3..',
        '.2..2..2..2.',
        '..1..1..1..1'
      ]
    },
    {
      name: 'Шлюз станции',
      subtitle: 'Груз под замком — найди ключ-карту',
      grid: [
        'SLLLLLLLLLLS',
        'SLWWWWWWWWLS',
        'SLWYYYYYYWLS',
        'SLLLLLLLLLLS',
        '............',
        '.UU.UQUU.UU.',
        '.UUUUUUUUUU.'
      ]
    },
    {
      name: 'Пожиратель звёзд',
      subtitle: 'БОСС: космическое чудовище с бездонной пастью',
      grid: [
        '.O........O.',
        '..3.3..3.3..',
        '.WWWWWWWWWW.'
      ],
      boss: {
        name: 'Пожиратель звёзд',
        hp: 38,
        pixel: 9,
        speed: 1.5,
        fireEvery: 140,
        sprite: [
          '...VVVVVV...',
          '.VVVVVVVVVV.',
          'VVYYVVVVYYVV',
          'VVYKVVVVYKVV',
          'VVVVVVVVVVVV',
          'VVKWKWKWKWVV',
          '.VVKKKKKKVV.',
          '..V.V..V.V..'
        ]
      }
    }
  ]
};
