// --- МИР 8: ФЭНТЕЗИ ---
// Замки, магия, драконы и подземелья с сокровищами.
export default {
  name: 'Фэнтези',
  icon: '🐉',
  accent: '#a855f7',
  music: { root: 50, tempo: 104, mode: 'minor', wave: 'triangle' },
  levels: [
    {
      name: 'Замок',
      subtitle: 'Зубчатые стены и подъёмные ворота',
      grid: [
        'D.D.D..D.D.D',
        'DDDDD..DDDDD',
        'DDDDDDDDDDDD',
        'DDWDDDDDDWDD',
        'DDDDDNNDDDDD',
        'DDDDNNNNDDDD',
        'DDDDNNNNDDDD'
      ]
    },
    {
      name: 'Волшебная палочка',
      subtitle: 'Взмах — и искры во все стороны',
      grid: [
        '.........Y..',
        '........YWY.',
        '.........Y..',
        '........N...',
        '.......N....',
        '......N.....',
        '.....N......',
        '....N.......',
        '..P...P...P.'
      ]
    },
    {
      name: 'Зелье здоровья',
      subtitle: 'Красное — значит лечебное',
      grid: [
        '.....NN.....',
        '.....WW.....',
        '....WRRW....',
        '...WRRRRW...',
        '..WRRPRRRW..',
        '..WRRRRRRW..',
        '...WRRRRW...',
        '....WWWW....'
      ]
    },
    {
      name: 'Драконье яйцо',
      subtitle: 'Внутри что-то шевелится',
      grid: [
        '.....GG.....',
        '....GJJG....',
        '...GJGGJG...',
        '...GGJJGG...',
        '..GJGGGGJG..',
        '..GGJJJJGG..',
        '..GJGGGGJG..',
        '...GGJJGG...',
        '....GGGG....'
      ]
    },
    {
      name: 'Единорог',
      subtitle: 'Радужная грива и золотой рог',
      grid: [
        '.........Y..',
        '........Y...',
        '......WWW...',
        '..P..WWKW...',
        '.PPWWWWWWW..',
        '.PWWWWWWW...',
        '..WWWWWWW...',
        '..W.W..W.W..'
      ]
    },
    {
      name: 'Гримуар',
      subtitle: 'Книга заклинаний с печатью на обложке',
      grid: [
        'VVVVVVVVVVV.',
        'VYVVVVVVVYVV',
        'VVVVYYYVVVVV',
        'VVVYVVVYVVVV',
        'VVVVYYYVVVVV',
        'VYVVVVVVVYVV',
        'VVVVVVVVVVVV',
        '.WWWWWWWWWWW'
      ]
    },
    {
      name: 'Меч и щит',
      subtitle: 'Снаряжение настоящего рыцаря',
      grid: [
        '..W....UUUU.',
        '..W...UUYUUU',
        '..W...UYYYUU',
        '..W...UUYUUU',
        '.YYY...UUUU.',
        '..N.....UU..',
        '..N.........'
      ]
    },
    {
      name: 'Кристалл маны',
      subtitle: 'Сердце кристалла само восстанавливается',
      grid: [
        '.....CC.....',
        '....CCCC....',
        '...CCWCCC...',
        '..CCWCCECC..',
        '..CCCEECCC..',
        '...CCCCCC...',
        '....CCCC....',
        '.....CC.....'
      ]
    },
    {
      name: 'Феникс',
      subtitle: 'Восстаёт из пепла снова и снова',
      grid: [
        'A....R....A.',
        'AA..RRR..AA.',
        '.AAARRRAAA..',
        '..AARYRAA...',
        '....RRR.....',
        '...ARRRA....',
        '..A.AYA.A...',
        '....A.A.....'
      ]
    },
    {
      name: 'Подземелье',
      subtitle: 'Сокровища в запертых камерах',
      grid: [
        'SSSSS..SSSSS',
        'SLLLS..SLLLS',
        'SL3LS..SL3LS',
        'SSLSS..SSLSS',
        '............',
        '.DDD.QQ.DDD.',
        '.D.D....D.D.'
      ]
    },
    {
      name: 'Тролль под мостом',
      subtitle: 'Плати пошлину или проваливай',
      grid: [
        'NNNNNNNNNNNN',
        '.N..N..N..N.',
        '............',
        '....GGGG....',
        '...GKGGKG...',
        '...GGWWGG...',
        '....GGGG....',
        'CCCCCCCCCCCC'
      ]
    },
    {
      name: 'Корона',
      subtitle: 'Тяжела ты, шапка Мономаха',
      grid: [
        '.Y...Y...Y..',
        '.YY.YYY.YY..',
        '.YYYYYYYYY..',
        '.YRYYUYYRY..',
        '.YYYYYYYYY..',
        '.333333333..'
      ]
    },
    {
      name: 'Грибной круг',
      subtitle: 'Здесь танцуют феи по ночам',
      grid: [
        '..RR....RR..',
        '.RWRR..RWRR.',
        '..TT....TT..',
        '............',
        'RR..RR..RR..',
        'WRRWRRWRRWR.',
        '.TT..TT..TT.',
        '............',
        'GGGGGGGGGGGG'
      ]
    },
    {
      name: 'Посох мага',
      subtitle: 'В навершии — частица силы',
      grid: [
        '....VVV.....',
        '...VCXCV....',
        '....VVV.....',
        '.....N......',
        '.....N......',
        '.....N......',
        '.....N......',
        '....NNN.....'
      ]
    },
    {
      name: 'Древние руны',
      subtitle: 'Письмена проступают от прикосновения',
      grid: [
        'I.I.III.I..I',
        'II..I.I.II.I',
        'I.I.III.I.II',
        '............',
        'III.I.I.III.',
        'I...III.I.I.',
        'III.I.I.III.'
      ]
    },
    {
      name: 'Пещера дракона',
      subtitle: 'Золото охраняют пороховые бочки',
      grid: [
        'DDDDDDDDDDDD',
        'DD.B.YY.B.DD',
        'D..BYYYYB..D',
        'D...YYYY...D',
        'DD........DD',
        'DDD......DDD'
      ]
    },
    {
      name: 'Эльфийский лук',
      subtitle: 'Стрела летит точно в цель',
      grid: [
        '.G..........',
        '..G.....W...',
        '...G...W....',
        '....G.W.....',
        '....GWWWWWA.',
        '....G.W.....',
        '...G...W....',
        '..G.....W...',
        '.G..........'
      ]
    },
    {
      name: 'Башня мага',
      subtitle: 'Свет в окне горит всю ночь',
      grid: [
        '.....V......',
        '....VVV.....',
        '...VVVVV....',
        '....DDD.....',
        '....DYD.....',
        '....DDD.....',
        '....DYD.....',
        '...DDDDD....',
        '..DDDNDDD...'
      ]
    },
    {
      name: 'Сокровищница',
      subtitle: 'Двойные замки и два ключа',
      grid: [
        'LLLLLLLLLLLL',
        'LYYY3YY3YYYL',
        'LLLLLLLLLLLL',
        '............',
        '.S..S..S..S.',
        '............',
        '...QQ..QQ...'
      ]
    },
    {
      name: 'Древний дракон',
      subtitle: 'БОСС: хозяин гор и пламени',
      grid: [
        '.B.B....B.B.',
        '333......333',
        '..A.A..A.A..'
      ],
      boss: {
        name: 'Древний дракон',
        hp: 48,
        pixel: 10,
        speed: 1.5,
        fireEvery: 120,
        sprite: [
          'RR.......RR',
          '.RR.....RR.',
          '..RRRRRRR..',
          '.RRYRRRYRR.',
          'RRRRRRRRRRR',
          'RAWAWAWAWAR',
          '.RRRRRRRRR.',
          '..R.....R..'
        ]
      }
    }
  ]
};
