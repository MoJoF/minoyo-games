"""Бариста Мэлн: лист 64×192 в раскладке листа Рэйчел и лист бега 64×96.

Ряды основного листа: стоя, сидя, на табурете (анфас, профиль влево, спина),
затем шаг анфас, в профиль и со спины по четыре кадра. Лист бега: анфас,
профиль влево, спина. Кадры стоя, шага и бега лежат в barista_data.py,
сидячие позы собираются здесь: верх берётся из кадра стоя, низ рисуется заново.
"""
from PIL import Image
from barista_data import STAND, WALK_DOWN, WALK_LEFT, WALK_UP, RUN_DOWN, RUN_LEFT, RUN_UP

P = {'#': '3e3c42', 'o': '4b3a47', 'k': '453f49', 'D': '535153', 'F': '615b5d', 'E': '7c6d72', 'g': '8f897b',
     'd': '5e4441', 'm': '74544f', 'l': '9e6a55', 'h': 'b98a68',
     'L': 'ffefd7', 'J': 'fee1b8', 'N': 'f2b888', 'T': 'c49a82', 'M': 'a9786a', 'W': 'f0d8c3', 'w': 'c5bcb8'}

# сидя: с какой строки заменять низ кадра стоя и чем
SIT_F = (20, '''
.kkkkDkgwDkDkkk.
..#kkDgwJgDkk#..
...hNkgggwkNh...
...#WJ####JW#...
....DDk##kDD....
....FDk##kDF....
....kkk##kkk....
....k#k##k#k....
...#ggE##Egg#...
...gFFF##FFFg...
................
................'''.split())
SIT_S = (20, '''
....MDkWgkkk#D..
....#DkWkNJJkD..
...#FFDkkWWW##..
..#DDDDDDkkkk#..
..#Dkkkkkkkk##..
..#Dk#..........
..#kk#..........
..#kk#..........
.#ggEk#.........
.gFFFk#.........
................
................'''.split())
SIT_B = (24, '''
...#DDkkkkDD#...
....########....
................
................
................
................
................
................'''.split())

# табурет тот же, что на листе Рэйчел: (x, y, цвет); 0 анфас, 1 профиль, 2 со спины
STOOL = {0: [(4, 29, 'm'), (10, 30, 'm'), (10, 31, 'F'), (5, 31, 'm'), (5, 30, 'm'), (10, 29, 'm')],
         1: [(10, 26, '#'), (10, 27, '#'), (10, 28, 'm'), (7, 29, 'l'), (8, 29, 'l'), (9, 29, 'F'), (10, 29, 'm'),
             (11, 29, '#'), (5, 30, 'm'), (10, 30, 'm'), (5, 31, 'm'), (10, 31, 'F'), (5, 29, 'm'), (6, 29, 'l')],
         2: [(5, 26, '#'), (10, 26, '#'), (5, 27, '#'), (10, 27, '#'), (5, 28, 'm'), (10, 28, 'm'), (4, 29, 'm'),
             (5, 29, 'm'), (6, 29, 'D'), (7, 29, 'l'), (8, 29, 'l'), (9, 29, 'F'), (10, 29, 'm'), (11, 29, '#'),
             (5, 30, 'm'), (10, 30, 'm'), (5, 31, 'm'), (10, 31, 'F')]}


def sitting(stand, patch):
    """Возвращает кадр сидя: верх кадра stand, ниже строки patch[0] новая поза."""
    y, rows = patch
    return stand[:y] + rows


def on_stool(frame, view):
    """Дорисовывает табурет там, где кадр прозрачен."""
    g = [list(r) for r in frame]
    for x, y, c in STOOL[view]:
        if g[y][x] == '.':
            g[y][x] = c
    return [''.join(r) for r in g]


def frames():
    """Шесть рядов основного листа по четыре кадра; None это пустая клетка."""
    sit = [sitting(stand, patch) for stand, patch in zip(STAND, (SIT_F, SIT_S, SIT_B))]
    return [STAND + [None], sit + [None], [on_stool(f, i) for i, f in enumerate(sit)] + [None],
            WALK_DOWN, WALK_LEFT, WALK_UP]


def draw(rows):
    """Превращает 32 строки по 16 знаков в картинку."""
    im = Image.new('RGBA', (16, 32))
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c != '.':
                im.putpixel((x, y), tuple(int(P[c][i:i + 2], 16) for i in (0, 2, 4)) + (255,))
    return im


def grid(table):
    """Складывает кадры таблицы в лист с клетками 16×32."""
    im = Image.new('RGBA', (64, 32 * len(table)))
    for j, row in enumerate(table):
        for i, rows in enumerate(row):
            if rows:
                im.paste(draw(rows), (i * 16, j * 32))
    return im


def sheet():
    """Основной лист 64×192."""
    return grid(frames())


def run_sheet():
    """Лист бега 64×96."""
    return grid([RUN_DOWN, RUN_LEFT, RUN_UP])
