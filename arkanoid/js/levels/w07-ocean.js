// --- МИР 7: ОКЕАН ---
// Морские обитатели, корабли и сокровища на дне.
export default {
  name: 'Океан',
  icon: '🌊',
  accent: '#06b6d4',
  music: { root: 59, tempo: 92, mode: 'major', wave: 'sine' },
  levels: [
    {
      name: 'Рыбка',
      subtitle: 'Плывёт, никого не трогает',
      grid: [
        '....AAAA....',
        '..AAAAAAA..A',
        '.AWKAAAAAAAA',
        '.AAAAAAAA.AA',
        '..AAAAAAA..A',
        '....AAAA....'
      ]
    },
    {
      name: 'Медуза',
      subtitle: 'Красивая, но жжётся',
      grid: [
        '...PPPPPP...',
        '..PPPPPPPP..',
        '.PPWPPPPWPP.',
        '.PPPPPPPPPP.',
        '.P.P.P.P.P..',
        '.P..P.P..P..',
        '..P.P..P.P..',
        '.P..P.P..P..'
      ]
    },
    {
      name: 'Осьминог',
      subtitle: 'Восемь щупалец и три сердца',
      grid: [
        '....MMMM....',
        '..MMMMMMMM..',
        '..MWKMMWKM..',
        '..MMMMMMMM..',
        '.MM.MM.MM.M.',
        'M..M..M..M..',
        '.M..M..M..M.'
      ]
    },
    {
      name: 'Краб',
      subtitle: 'Ходит боком, щёлкает клешнями',
      grid: [
        'RR........RR',
        'R.R......R.R',
        '.RR.W..W.RR.',
        '...RRRRRR...',
        '..RRRRRRRR..',
        '.R.RRRRRR.R.',
        'R..R....R..R'
      ]
    },
    {
      name: 'Кит',
      subtitle: 'Фонтан над спиной великана',
      grid: [
        '.........U.U',
        '..........U.',
        '..UUUUUUUUU.',
        '.UUWUUUUUUUU',
        'UUUUUUUUUUU.',
        'UWWWWWWWWU..',
        '.WWWWWWW....'
      ]
    },
    {
      name: 'Морская звезда',
      subtitle: 'Пять лучей на песчаном дне',
      grid: [
        '.....AA.....',
        '.....AA.....',
        'AAAAAAAAAAAA',
        '.AAAAYYAAAA.',
        '...AAAAAA...',
        '..AAA..AAA..',
        '.AA......AA.'
      ]
    },
    {
      name: 'Затонувший корабль',
      subtitle: 'Сундук наверху, ключ в трюме',
      grid: [
        '..SLLLLLLS..',
        '..LYYYYYYL..',
        '..SLLLLLLS..',
        '............',
        '.....N......',
        '....NNN.....',
        '.NNNNNNNNNN.',
        '..NNNQNNNN..',
        '...NNNNNN...'
      ]
    },
    {
      name: 'Ракушка',
      subtitle: 'Приложи к уху — услышишь море',
      grid: [
        '....PPPP....',
        '..PPWPPWPP..',
        '.PPWPPPPWPP.',
        'PPWPPWWPPWPP',
        'PWPPWPPWPPWP',
        '.....PP.....'
      ]
    },
    {
      name: 'Коралловый риф',
      subtitle: 'Самый яркий район океана',
      grid: [
        '.R....A...P.',
        'RR.P.AA..PP.',
        '.RRPPA..PP..',
        '..RR.AAPP.R.',
        '...RRAAPRR..',
        'JJJJJJJJJJJJ',
        'NNNNNNNNNNNN'
      ]
    },
    {
      name: 'Акула',
      subtitle: 'Не спускай с неё глаз',
      grid: [
        '......D.....',
        '.....DD.....',
        '..DDDDDDDDD.',
        '.DKDDDDDDDDD',
        'DDDDDDDDDD.D',
        '.WWWWWWWDD..',
        '..W.W.W.....'
      ]
    },
    {
      name: 'Морская черепаха',
      subtitle: 'Медленно, но верно — через весь океан',
      grid: [
        '....GGGG....',
        '..GJJGGJJG..',
        '.GJJGGGGJJG.',
        'TGGGJJJJGGGT',
        'TTGJJGGJJGTT',
        '..GGGGGGGG..',
        '..TT....TT..'
      ]
    },
    {
      name: 'Маяк',
      subtitle: 'Свет в шторм для заблудших кораблей',
      grid: [
        '....YYYY....',
        'Y...YWWY...Y',
        '.Y..RRRR..Y.',
        '....WWWW....',
        '....RRRR....',
        '....WWWW....',
        '...RRRRRR...',
        '..DDDDDDDD..'
      ]
    },
    {
      name: 'Жёлтая подлодка',
      subtitle: 'Все мы живём в ней',
      grid: [
        '......Y.....',
        '......Y.....',
        '.....YYY....',
        '.YYYYYYYYYY.',
        'YYCYYCYYCYYY',
        '.YYYYYYYYYY.',
        '............',
        '..C....C....'
      ]
    },
    {
      name: 'Якорь',
      subtitle: 'Бросить якорь!',
      grid: [
        '.....DD.....',
        '....D..D....',
        '.....DD.....',
        '...DDDDDD...',
        '.....DD.....',
        'D....DD....D',
        'DD...DD...DD',
        '.DDD.DD.DDD.',
        '...DDDDDD...'
      ]
    },
    {
      name: 'Водоворот',
      subtitle: 'Течение затягивает и выбрасывает',
      grid: [
        'CCCCCCCCCCCC',
        'C.O......O.C',
        'C.UUUUUUUU.C',
        'C.U.O..O.U.C',
        'C.UUUUUUUU.C',
        'C..........C',
        'CCCCC..CCCCC'
      ]
    },
    {
      name: 'Пузыри',
      subtitle: 'Они прозрачные — пока не лопнут',
      grid: [
        '.II...II..I.',
        'I..I.I..I...',
        '.II...II..I.',
        '....I...II..',
        '.CC..I.I..I.',
        'C..C..I..I.I',
        '.CC....I..I.'
      ]
    },
    {
      name: 'Сундук пирата',
      subtitle: 'Два ключа, одно сокровище',
      grid: [
        '.NNNNNNNNNN.',
        'NLLLLLLLLLLN',
        'NLYYYYYYYYLN',
        'NLLLLLLLLLLN',
        '.NNNNNNNNNN.',
        '............',
        '...Q....Q...'
      ]
    },
    {
      name: 'Морской конёк',
      subtitle: 'Папа вынашивает малышей',
      grid: [
        '....YYY.....',
        '...YYKY.....',
        '..YYYYYY....',
        '.....YYY....',
        '....YYYY.Y..',
        '....YYYYY...',
        '.....YYY....',
        '......YY.Y..',
        '.......YY...'
      ]
    },
    {
      name: 'Глубоководный удильщик',
      subtitle: 'Не плыви на огонёк',
      grid: [
        '.......Y....',
        '......D.....',
        '.....D......',
        '..DDDDDDD...',
        '.DDWKDDDDDD.',
        'DDDDDDDDDDDD',
        'DWDWDWDDDD..',
        '.DDDDDDDD...'
      ]
    },
    {
      name: 'Кракен',
      subtitle: 'БОСС: чудовище из морской бездны',
      grid: [
        'C.C.C..C.C.C',
        '.UUUU..UUUU.',
        '..E......E..'
      ],
      boss: {
        name: 'Кракен',
        hp: 44,
        pixel: 9,
        speed: 1.5,
        fireEvery: 125,
        sprite: [
          '....MMMM....',
          '..MMMMMMMM..',
          '.MMYKMMYKMM.',
          '.MMMMMMMMMM.',
          '..MMMMMMMM..',
          '.M.M.MM.M.M.',
          'M..M.MM.M..M',
          '.M..M..M..M.'
        ]
      }
    }
  ]
};
