// --- МИР 2: РЕТРО ---
// Отсылки к аркадам, приставкам и гаджетам 80-х и 90-х.
export default {
  name: 'Ретро',
  icon: '🕹️',
  accent: '#f59e0b',
  music: { root: 60, tempo: 128, mode: 'major', wave: 'square' },
  levels: [
    {
      name: 'Пинг-понг',
      subtitle: 'Две ракетки и мяч — с этого всё началось',
      grid: [
        'WWWWWWWWWWWW',
        '2..........2',
        '2....W.....2',
        '2...WWW....2',
        '2....W.....2',
        '2..........2',
        'WWWWWWWWWWWW'
      ]
    },
    {
      name: 'Астероиды',
      subtitle: 'Векторный корабль среди каменных глыб',
      grid: [
        '..DD.....DDD',
        '.DDDD...DD.D',
        '.D2DD....DDD',
        '..DD........',
        '......W.....',
        '.....WWW....',
        '...DD.W..DD.',
        '..DDDD..D2DD',
        '...DD....DD.'
      ]
    },
    {
      name: 'Змейка',
      subtitle: 'Классика кнопочных телефонов: съешь яблоко',
      grid: [
        '............',
        '.GGGGGGGGG..',
        '.........G..',
        '..GGGGGGGG..',
        '..G.........',
        '..GGGGGGGGJ.',
        '............',
        '.....R......'
      ]
    },
    {
      name: 'Сапёр',
      subtitle: 'Где-то здесь спрятаны мины и пустые клетки',
      grid: [
        'DDDDDDDDDDDD',
        'DIDDBDDIDDDD',
        'DDDDDDDDDBDD',
        'DBDDIDDDDDID',
        'DDDDDDBDDDDD',
        'DDIDDDDDIDDD',
        'DDDDBDDDDDDD',
        'DDDDDDDDDDDD'
      ]
    },
    {
      name: 'Аудиокассета',
      subtitle: 'Перемотай карандашом на сторону Б',
      grid: [
        'DDDDDDDDDDDD',
        'DAAAAAAAAAAD',
        'DA.WW..WW.AD',
        'DA.WS..SW.AD',
        'DA.WW..WW.AD',
        'DAAAAAAAAAAD',
        'DD.KKKKKK.DD',
        'DDDDDDDDDDDD'
      ]
    },
    {
      name: 'Дискета',
      subtitle: '1,44 мегабайта чистого счастья',
      grid: [
        'ZZZZZZZZZZ..',
        'ZZ.DDDDD.ZZ.',
        'ZZ.DDS.D.ZZZ',
        'ZZ.DDDDD.ZZZ',
        'ZZZZZZZZZZZZ',
        'ZZWWWWWWWWZZ',
        'ZZWWWWWWWWZZ',
        'ZZWWWWWWWWZZ',
        'ZZZZZZZZZZZZ'
      ]
    },
    {
      name: 'Джойстик',
      subtitle: 'Рычаг, две кнопки и бесконечные вечера',
      grid: [
        '.....RR.....',
        '....RRRR....',
        '....RRRR....',
        '.....DD.....',
        '.....DD.....',
        '..KKKKKKKK..',
        '.KKKYKKUKKK.',
        '.KKKKKKKKKK.'
      ]
    },
    {
      name: '8-битное сердце',
      subtitle: 'Полная шкала здоровья — и бонусный мяч внутри',
      grid: [
        '..RRR..RRR..',
        '.RRRRRRRRRR.',
        'RRWRRRRRRRRR',
        'RRRRRRRRRRRR',
        '.RRRRXXRRRR.',
        '..RRRRRRRR..',
        '...RRRRRR...',
        '....RRRR....',
        '.....RR.....'
      ]
    },
    {
      name: 'Лягушка на дороге',
      subtitle: 'Машины едут — лови момент',
      grid: [
        'GGGGGGGGGGGG',
        '...H........',
        'DDDDDDDDDDDD',
        '........H...',
        'DDDDDDDDDDDD',
        '.H..........',
        '......H.....',
        '.....J......'
      ]
    },
    {
      name: 'Туннели лабиринта',
      subtitle: 'Выход слева ведёт направо — как в старой аркаде',
      grid: [
        'ZZZZZZZZZZZZ',
        'Z.W.W.W.W.WZ',
        'Z.ZZZ..ZZZ.Z',
        'O.W.W.W.W.WO',
        'Z.ZZZ..ZZZ.Z',
        'Z.W.W.W.W.WZ',
        'ZZZZZ..ZZZZZ'
      ]
    },
    {
      name: 'Галактическое вторжение',
      subtitle: 'Две волны пришельцев спускаются строем',
      grid: [
        '.G..G..G..G.',
        'GGGGGGGGGGGG',
        'G.GG.GG.GG.G',
        '............',
        '.P..P..P..P.',
        'PPPPPPPPPPPP',
        'P.PP.PP.PP.P',
        '............',
        '.....B......'
      ]
    },
    {
      name: 'Кубик-головоломка',
      subtitle: 'Собери все грани за 20 ходов',
      grid: [
        '...RRGGUU...',
        '...RRGGUU...',
        '...YYWWAA...',
        '...YYWWAA...',
        '...GGRRYY...',
        '...GGRRYY...',
        '..SSSSSSSS..'
      ]
    },
    {
      name: 'Тамагочи',
      subtitle: 'Покорми питомца, пока он не заскучал',
      grid: [
        '....PPPP....',
        '..PPPPPPPP..',
        '.PPDDDDDDPP.',
        '.PDWWWWWWDP.',
        '.PDWKWWKWDP.',
        '.PDWWKKWWDP.',
        '.PPDDDDDDPP.',
        '..PP.Y.Y.PP.',
        '....PPPP....'
      ]
    },
    {
      name: 'Пиксельный меч',
      subtitle: 'Опасно идти одному — возьми это',
      grid: [
        '..........W.',
        '.........WW.',
        '........WW..',
        '.......WW...',
        '..Y...WW....',
        '...YNWW.....',
        '....NY......',
        '...N..Y.....',
        '..N.........'
      ]
    },
    {
      name: 'Аркадный автомат',
      subtitle: 'Опусти жетон и жми «старт»',
      grid: [
        '..VVVVVVVV..',
        '..VCCCCCCV..',
        '..VC.YY.CV..',
        '..VC.YY.CV..',
        '..VCCCCCCV..',
        '..VVRVVUVV..',
        '..VVVVVVVV..',
        '..VV....VV..'
      ]
    },
    {
      name: 'Ламповый телевизор',
      subtitle: 'На экране только помехи — их не видно',
      grid: [
        '....D..D....',
        '.....DD.....',
        'NNNNNNNNNNNN',
        'NIIIIIIIINAN',
        'NIIIIIIIINDN',
        'NIIIIIIIINAN',
        'NIIIIIIIINDN',
        'NNNNNNNNNNNN',
        '.NN......NN.'
      ]
    },
    {
      name: 'Бочки и балки',
      subtitle: 'Огромная обезьяна швыряет взрывоопасные бочки',
      grid: [
        '.NNN........',
        '.NTN...B....',
        'KKKKKKKKK...',
        '....B....B..',
        '...KKKKKKKKK',
        '..B...B.....',
        'KKKKKKKKK...',
        '.......B..B.'
      ]
    },
    {
      name: 'Лестницы и золото',
      subtitle: 'Сокровище под замком — ключ внизу',
      grid: [
        '..LLLLLLLL..',
        '..LYYYYYYL..',
        '..LLLLLLLL..',
        '............',
        '1N1111111N11',
        '.N.......N..',
        '.N...Q...N..',
        '11111111N111',
        '........N...'
      ]
    },
    {
      name: 'Падающие фигуры',
      subtitle: 'Тетромино ещё летят — успей их сбить',
      grid: [
        'UUUU........',
        '............',
        '....H.......',
        'RR..........',
        '.RR....YY...',
        '.......YY...',
        '......H.....',
        'GG.MMM.AAAAA',
        '.GG..M......'
      ]
    },
    {
      name: 'Король пришельцев',
      subtitle: 'БОСС: главный захватчик лично прилетел за тобой',
      grid: [
        'SS..2222..SS',
        '..11....11..',
        '.B..1111..B.'
      ],
      boss: {
        name: 'Король пришельцев',
        hp: 30,
        pixel: 10,
        speed: 1.3,
        fireEvery: 160,
        sprite: [
          '..G.....G..',
          '...G...G...',
          '..GGGGGGG..',
          '.GGRGGGRGG.',
          'GGGGGGGGGGG',
          'G.GGGGGGG.G',
          'G.G.....G.G',
          '...GG.GG...'
        ]
      }
    }
  ]
};
