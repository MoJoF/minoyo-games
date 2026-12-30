// --- МИР 1: НАЧАЛО ---
// Первые 20 уровней игры (из первой версии), без изменений.
export default {
  name: 'Начало',
  icon: '🧱',
  accent: '#38bdf8',
  music: { root: 57, tempo: 112, mode: 'minor', wave: 'square' },
  levels: [
    {
      name: 'Разминка',
      subtitle: 'Классическая кирпичная стена',
      accent: '#38bdf8',
      grid: [
        '..........',
        '.11111111.',
        '.11111111.',
        '.22222222.',
        '.11111111.',
        '.11111111.',
        '..........',
        '..........'
      ]
    },
    {
      name: 'Пирамида Майя',
      subtitle: 'Ступени к вершине с бомбовым тайником',
      accent: '#f59e0b',
      grid: [
        '....33....',
        '...2222...',
        '..111111..',
        '.111BB111.',
        '1111111111',
        '.222..222.',
        '..11..11..',
        '..........'
      ]
    },
    {
      name: 'Колоннада',
      subtitle: 'Узкие проходы и стальные опоры',
      accent: '#10b981',
      grid: [
        '.S.1111.S.',
        '.1.2..2.1.',
        '.1.2..2.1.',
        '.1.2..2.1.',
        '.1.1111.1.',
        '.S..BB..S.',
        '.1.1111.1.',
        '..........'
      ]
    },
    {
      name: 'Космический Захватчик',
      subtitle: 'Ретро-пришелец с взрывным ядром',
      accent: '#ec4899',
      grid: [
        '..1....1..',
        '...1..1...',
        '..111111..',
        '.11211211.',
        '1111111111',
        '1.11BB11.1',
        '1.1....1.1',
        '...1..1...'
      ]
    },
    {
      name: 'Шахматное Поле',
      subtitle: 'Взрывоопасная сетка TNT',
      accent: '#8b5cf6',
      grid: [
        '1.2.B.2.1.',
        '.2.1.1.2.1',
        '1.B.3.B.1.',
        '.2.1.1.2.1',
        '1.B.3.B.1.',
        '.2.1.1.2.1',
        '1.2.B.2.1.',
        '..........'
      ]
    },
    {
      name: 'Алмазный Бастион',
      subtitle: 'Стальные отражатели и бронещит',
      accent: '#06b6d4',
      grid: [
        '....33....',
        '...2BB2...',
        '..12..21..',
        '.S1....1S.',
        '.S1....1S.',
        '..12..21..',
        '...2BB2...',
        '....33....'
      ]
    },
    {
      name: 'Стальной Лабиринт',
      subtitle: 'Несокрушимые стены и рикошеты',
      accent: '#94a3b8',
      grid: [
        'SSSS..SSSS',
        '111S..S111',
        '222S..S222',
        '...S..S...',
        '.S.2BB2.S.',
        '.S.1111.S.',
        '...SSSS...',
        '.111..111.'
      ]
    },
    {
      name: 'Цитадель Босса',
      subtitle: 'Тяжёлое укрепление бастиона',
      accent: '#ef4444',
      grid: [
        'S.333333.S',
        'S.32BB23.S',
        'S.221122.S',
        '..11..11..',
        '.S233332S.',
        '.111..111.',
        '..BB..BB..',
        '.11111111.'
      ]
    },
    {
      name: 'Логотип Google',
      subtitle: 'Google: синий, красный, жёлтый, зелёный',
      accent: '#4285f4',
      grid: [
        '..RRRRRR..',
        '.U......RR',
        '.U...BB.RR',
        '.U...UUUUU',
        '.Y...UUUUU',
        '.Y......GG',
        '..GGGGGG..',
        '..........'
      ]
    },
    {
      name: 'Крипер',
      subtitle: 'Minecraft: осторожно, он взрывоопасен!',
      accent: '#22c55e',
      grid: [
        '.GGGGGGGG.',
        '.GKKGGKKG.',
        '.GKKGGKKG.',
        '.GGGBBGGG.',
        '.GGKKKKGG.',
        '.GKKKKKKG.',
        '.GKK..KKG.',
        '.GG....GG.'
      ]
    },
    {
      name: 'Вирус COVID-19',
      subtitle: 'Корона с шиповидными белками и РНК',
      accent: '#ec4899',
      grid: [
        '..R.RR.R..',
        '.RMMMMMMR.',
        '.M21BB12M.',
        'RM1BBBB1MR',
        'RM1BBBB1MR',
        '.M21BB12M.',
        '.RMMMMMMR.',
        '..R.RR.R..'
      ]
    },
    {
      name: 'Динозаврик Chrome',
      subtitle: 'Google: нет подключения к сети',
      accent: '#64748b',
      grid: [
        '.....DDDD.',
        '.....D.DD.',
        '.....DDDD.',
        '..D..DDDD.',
        '..DDDDDD..',
        '...DDDD...',
        '...DD..DD.',
        '..SS....SS'
      ]
    },
    {
      name: 'Пакман и Призрак',
      subtitle: 'Pac-Man: погоня за точками и энерджайзерами',
      accent: '#eab308',
      grid: [
        '..YY...UU.',
        '.YYYY.UUUU',
        'YYYYY.UKUK',
        '.YYYY.UUUU',
        '..YY..UUUU',
        '......U.U.',
        '.S..W..W.S',
        '..........'
      ]
    },
    {
      name: 'Гриб Марио',
      subtitle: 'Super Mario: гриб силы из Грибного Королевства',
      accent: '#ef4444',
      grid: [
        '...RRRR...',
        '..RWWWRR..',
        '.RRRRRRRR.',
        '.RWWRRWWR.',
        '.RRRRRRRR.',
        '..YYYYYY..',
        '..Y.KK.Y..',
        '...YYYY...'
      ]
    },
    {
      name: 'Тетрис',
      subtitle: 'Tetris: падающие фигуры тетромино',
      accent: '#a855f7',
      grid: [
        '.UUU..RR..',
        '..U...RR..',
        'GG.YY.MMMM',
        '.GGYY.....',
        '..222222..',
        '.111BB111.',
        '..SSSSSS..',
        '..........'
      ]
    },
    {
      name: 'Кнопка YouTube',
      subtitle: 'YouTube: ставь лайк и подписывайся!',
      accent: '#dc2626',
      grid: [
        '.RRRRRRRR.',
        'RRRRRRRRRR',
        'RRRWWRRRRR',
        'RRRWWWWRRR',
        'RRRWWWWRRR',
        'RRRWWRRRRR',
        'RRRRRRRRRR',
        '.RRRRRRRR.'
      ]
    },
    {
      name: 'Звезда Смерти',
      subtitle: 'Star Wars: суперлазер и реакторная шахта',
      accent: '#94a3b8',
      grid: [
        '...DDDD...',
        '..DDGGDD..',
        '.DDDGDDDD.',
        '.DD....DD.',
        '.111BB111.',
        '..222222..',
        '...3333...',
        '..........'
      ]
    },
    {
      name: 'Геймбой 90-х',
      subtitle: 'Game Boy: 8-битная портативная легенда',
      accent: '#6366f1',
      grid: [
        '.DDDDDDDD.',
        '.DGGGGGG.D',
        '.DGGGGGG.D',
        '.DDDDDDDD.',
        '.D.K..R..D',
        '.DKKK.R..D',
        '.D.K...R.D',
        '.DDDDDDDD.'
      ]
    },
    {
      name: 'Матрица',
      subtitle: 'The Matrix: красная или синяя таблетка?',
      accent: '#10b981',
      grid: [
        'G.G.G.G.G.',
        'G.G.G.G.G.',
        '2.G.R.U.G2',
        'G.2.B.B.2G',
        'G.G.R.U.G.',
        '2.G.G.G.G2',
        'G.2.G.G.2G',
        'G.G.G.G.G.'
      ]
    },
    {
      name: 'Омега Цитадель: Финал',
      subtitle: 'Финальная битва аркадного мастера',
      accent: '#f43f5e',
      grid: [
        'S.333333.S',
        'S.32BB23.S',
        'S.2K11K2.S',
        '.SK1..1KS.',
        '.S23BB32S.',
        '.111..111.',
        '.SBB..BBS.',
        'SSSS..SSSS'
      ]
    }
  ]
};
