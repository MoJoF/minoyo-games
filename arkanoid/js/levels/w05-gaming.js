// --- МИР 5: ГЕЙМИНГ ---
// Отсылки к известным видеоиграм и игровой культуре.
export default {
  name: 'Гейминг',
  icon: '🎮',
  accent: '#22c55e',
  music: { root: 64, tempo: 132, mode: 'major', wave: 'square' },
  levels: [
    {
      name: 'Геймпад',
      subtitle: 'Крестовина слева, четыре кнопки справа',
      grid: [
        '.DDDDDDDDDD.',
        'DDWDDDDDDRDD',
        'DWWWDDDDUDGD',
        'DDWDDDDDDYDD',
        '.DDDD..DDDD.',
        '.DDD....DDD.'
      ]
    },
    {
      name: 'Здоровье и мана',
      subtitle: 'Полоски над головой героя',
      grid: [
        '............',
        'RRRRRRRRWWWW',
        'RRRRRRRRWWWW',
        '............',
        'UUUUUUUWWWWW',
        '............',
        '.R.R..R.R...',
        'RRRRRRRRRR..',
        '.RRR..RRR...'
      ]
    },
    {
      name: 'Легендарный меч',
      subtitle: 'Только достойный вытащит его из камня',
      grid: [
        '.....CC.....',
        '.....CC.....',
        '.....CC.....',
        '.....CC.....',
        '....UCCU....',
        '..UUUYYUUU..',
        '.....NN.....',
        '.....NN.....',
        '.....YY.....'
      ]
    },
    {
      name: 'Золотые кольца',
      subtitle: 'Собери сотню — и получи жизнь',
      grid: [
        '.YY..YY..YY.',
        'Y..YY..YY..Y',
        'Y..YY..YY..Y',
        '.YY..YY..YY.',
        '............',
        '.YY..YY..YY.',
        'Y..YY..YY..Y',
        'Y..YY..YY..Y',
        '.YY..YY..YY.'
      ]
    },
    {
      name: 'Портальная пушка',
      subtitle: 'Синий вход, оранжевый выход',
      grid: [
        'A..........U',
        'AO........OU',
        'A..........U',
        '.DDDDDDDDDD.',
        '.D.WWWWWW.D.',
        '.DDDDDDDDDD.',
        '....DDDD....'
      ]
    },
    {
      name: 'Алмазная кирка',
      subtitle: 'Копай вниз — но не прямо под собой',
      grid: [
        '..CCCCCC....',
        '.CCWCCCCC...',
        '.C...NNCC...',
        '.....NN.C...',
        '....NN......',
        '...NN.......',
        '..NN........',
        '.NN.........'
      ]
    },
    {
      name: 'Предатель',
      subtitle: 'Кто-то на корабле ведёт себя подозрительно',
      grid: [
        '....RRRR....',
        '...RRRRRR...',
        '..RRRCCCCC..',
        '..RRRCWCCC..',
        '.RRRRRRRRR..',
        '.RRRRRRRRR..',
        '..RRRRRRRR..',
        '..RRR..RRR..'
      ]
    },
    {
      name: 'Птица и трубы',
      subtitle: 'Пролети между трубами, не задев их',
      grid: [
        'GG..GG..GG..',
        'GG..GG..GG..',
        'GG......GG..',
        '....GG......',
        '..Y.GG..GG..',
        '.YAY....GG..',
        'GG..GG..GG..',
        'GG..GG..GG..'
      ]
    },
    {
      name: 'Злая птица',
      subtitle: 'Рогатка заряжена, свиньи прячутся',
      grid: [
        '.....R......',
        '....RRRR....',
        '..RRRRRRR...',
        '.RRWKRWKRR..',
        '.RRRRAARRR..',
        '.RRRTTTTRR..',
        '..RRTTTTR...',
        '...RRRRR....'
      ]
    },
    {
      name: 'Волчий медальон',
      subtitle: 'Он дрожит рядом с магией',
      grid: [
        '..D......D..',
        '..DD....DD..',
        '..DDDDDDDD..',
        '.DDRDDDDRDD.',
        '.DDDDDDDDDD.',
        '..DDDWWDDD..',
        '...DWDDWD...',
        '....DDDD....'
      ]
    },
    {
      name: 'Сочный арбуз',
      subtitle: 'Режь фрукты, только не трогай бомбы',
      grid: [
        'GGGGGGGGGGGG',
        'JRRRRRRRRRRJ',
        '.JRRKRRKRRJ.',
        '..JRRRRRRJ..',
        '...JRKRRJ...',
        '....JRRJ....',
        '.....JJ.....'
      ]
    },
    {
      name: 'Шахматный конь',
      subtitle: 'Ходит буквой Г',
      grid: [
        '.....WW.....',
        '....WWWW....',
        '...WWKWWW...',
        '..WWWWWWW...',
        '......WWW...',
        '.....WWWWW..',
        '....WWWWWWW.',
        '...WWWWWWWWW'
      ]
    },
    {
      name: 'Конфетный ряд',
      subtitle: 'Три в ряд — и сладкий взрыв',
      grid: [
        'RYGUPRYGUPRY',
        'YGUPRYGUPRYG',
        'GUPRXGUPRYGU',
        'UPRYGUPXYGUP',
        'PRYGUPRYGUPR',
        'BB..BB..BB..'
      ]
    },
    {
      name: 'Танковый бой',
      subtitle: 'Защити штаб за кирпичной стеной',
      grid: [
        'N.N.N..N.N.N',
        'N.N.N..N.N.N',
        'N.N.NSSN.N.N',
        'N.N.N..N.N.N',
        '.....NN.....',
        'SS.NN..NN.SS',
        '....NNNN....',
        '....NYYN....'
      ]
    },
    {
      name: 'Сундук с лутом',
      subtitle: 'Легендарная добыча под замком',
      grid: [
        '.NNNNNNNNNN.',
        'NYYYYYYYYYYN',
        'NNNNNLLNNNNN',
        'NAAAALLAAAAN',
        'NAAAAAAAAAAN',
        'NNNNNNNNNNNN',
        '............',
        '.....Q......'
      ]
    },
    {
      name: 'Зелье маны',
      subtitle: 'Восстанавливает силы мага',
      grid: [
        '.....NN.....',
        '.....WW.....',
        '....W..W....',
        '...WUUUUW...',
        '..WUUCUUUW..',
        '..WUUUUUUW..',
        '..WUUUUCUW..',
        '...WUUUUW...',
        '....WWWW....'
      ]
    },
    {
      name: 'Клавиши WASD',
      subtitle: 'Четыре клавиши, которые знает каждый',
      grid: [
        'DDDDDDDDDDDD',
        'DDDDDWDDDDDD',
        'DDDDWWWDDDDD',
        'DDDDDDDDDDDD',
        '..DDDDDDDD..'
      ]
    },
    {
      name: 'Мышь геймера',
      subtitle: 'Подсветка, колесо и 16 000 DPI',
      grid: [
        '.....J......',
        '....DJDD....',
        '...DDJDDD...',
        '...DDDDDD...',
        '...DDDDDD...',
        '...DJJJJD...',
        '...DDDDDD...',
        '....DDDD....'
      ]
    },
    {
      name: 'Кубок турнира',
      subtitle: 'Финал чемпионата — победитель получает всё',
      grid: [
        '.YYYYYYYYYY.',
        'Y.YYYYYYYY.Y',
        'Y.YY3333YY.Y',
        '.YYYYYYYYYY.',
        '...YYYYYY...',
        '.....YY.....',
        '....NNNN....',
        '...NNNNNN...'
      ]
    },
    {
      name: 'Финальный босс',
      subtitle: 'БОСС: у него три фазы и бесконечное самомнение',
      grid: [
        '.X........X.',
        'SS22222222SS',
        '....H.......'
      ],
      boss: {
        name: 'Финальный босс',
        hp: 40,
        pixel: 9,
        speed: 1.6,
        fireEvery: 135,
        sprite: [
          '..WWWWWWW..',
          '.WWWWWWWWW.',
          'WWKKWWWKKWW',
          'WWKKWWWKKWW',
          'WWWWWKWWWWW',
          '.WWWWWWWWW.',
          '..WKWKWKW..',
          '..WWWWWWW..'
        ]
      }
    }
  ]
};
