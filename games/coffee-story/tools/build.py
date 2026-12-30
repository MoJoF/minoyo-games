"""Пересобирает все картинки кофейни. Запуск: python games/coffee-story/tools/build.py [папка]."""
import os, sys
sys.dont_write_bytecode = True
import numpy as np
from PIL import Image
from px import Sp
import furn as F, equip as E, ui as U, barista, scene

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def pack(groups, width, cell=16):
    """Раскладывает спрайты по сетке cell, каждый прижат к низу своей клетки.

    groups это список (название, [(имя, спрайт)]), каждая группа начинается с новой строки.
    """
    rows = 2048 // cell
    taken = np.zeros((rows, width // cell), bool)
    canvas = Sp(width, rows * cell)
    top = 0
    for name, items in groups:
        ordered = items if name == 'плитки' else sorted(items, key=lambda t: -t[1].h)
        for key, sprite in ordered:
            cw, ch = -(-sprite.w // cell), -(-sprite.h // cell)
            spot = next(((x, y) for y in range(top, rows - ch) for x in range(width // cell - cw + 1)
                         if not taken[y:y + ch, x:x + cw].any()), None)
            if spot is None:
                raise ValueError('не поместился на лист: ' + key)
            x, y = spot
            taken[y:y + ch, x:x + cw] = True
            canvas.put(sprite, x * cell + (cw * cell - sprite.w) // 2, (y + ch) * cell - sprite.h)
        top = np.where(taken.any(1))[0].max() + 1
    canvas.a = canvas.a[:top * cell]
    canvas.h = top * cell
    return canvas


def furniture_groups():
    """Всё, что лежит на листе мебели и техники."""
    tiles = [('wall', F.wall()), ('floor', F.floor()), ('counter', F.counter_mid(1)), ('counter_end', F.counter_end()),
             ('back_counter', F.counter_mid(1, True)), ('back_counter_end', F.counter_end(True))]
    furniture = [('shelf', F.shelf()), ('table_round', F.roundtable()), ('table_rect', F.recttable()),
                 ('chair_front', F.chair_front()), ('chair_back', F.chair_front(True)), ('chair_side', F.chair_side()),
                 ('stool', F.stool()), ('cabinet', F.cabinet()), ('sofa', F.sofa()), ('armchair', F.sofa(64, 'L')),
                 ('rack', F.rack()), ('umbrellas', F.umbstand()), ('plant', F.plant()), ('plant_small', F.plant(1)),
                 ('plant_hanging', F.hanging()), ('window', F.window()), ('picture', F.picture()), ('clock', F.clock()),
                 ('rug', F.rug()), ('sign', F.sign())]
    machines = [('espresso', E.espresso()), ('grinder', E.grinder()), ('dripper', E.dripper()), ('boiler', E.boiler()),
                ('kettle', E.kettle()), ('cup_rack', E.cuprack()), ('register', E.register()),
                ('display', E.display()), ('radio', E.radio())]
    goods = [('syrup_' + n, E.syrup(r)) for n, r in (('vanilla', 'A'), ('caramel', 'O'), ('berry', 'R'), ('mint', 'L'))]
    goods += [('jar_' + k, E.jar(k)) for k in scene.JARS]
    goods += [('pastry_' + k, E.pastry(k)) for k in ('cro', 'muf', 'don', 'cake', 'eclair', 'roll')]
    goods += [('plate', E.plate()), ('plate_croissant', E.plate(E.pastry('cro'), 2)),
              ('plate_cake', E.plate(E.pastry('cake'))), ('cup_coffee', E.bigcup()), ('vase', E.vase()),
              ('candle', E.candle()), ('books', E.books()), ('cat', F.cat()), ('pillow_gold', F.pillow('A')),
              ('pillow_heart', F.pillow('C', 1)), ('pillow_blue', F.pillow('B'))]
    for i, (ramp, base) in enumerate((('C', 5), ('R', 4), ('B', 4), ('L', 4))):
        mug = Sp(10, 8)
        E.ucup(mug, 1, 1, ramp, base)
        goods.append((f'mug_{i + 1}', mug.outline()))
    return [('плитки', tiles), ('мебель', furniture), ('техника', machines), ('мелочи', goods)]


def walk_gif(sheet, path, top=96, duration=170, scale=6):
    """Три направления шага или бега рядом, по кругу. top это строка листа, где они начинаются."""
    frames = []
    for i in range(4):
        im = Image.new('RGBA', (56, 34), (150, 150, 165, 255))
        for k in range(3):
            y = top + k * 32
            im.alpha_composite(sheet.crop((i * 16, y, i * 16 + 16, y + 32)), (2 + k * 18, 1))
        frames.append(im.resize((im.width * scale, im.height * scale), 0).convert('RGB'))
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=duration, loop=0)


def main():
    """Пишет листы, анимацию и сцену в OUT."""
    os.makedirs(OUT, exist_ok=True)
    out = lambda name: os.path.join(OUT, name)
    pack(furniture_groups(), 512).img().save(out('coffee-furniture.png'))
    pack([('ui', U.sheet())], 320).img().save(out('coffee-ui.png'))
    sheet = barista.sheet()
    sheet.save(out('coffee-barista.png'))
    walk_gif(sheet, out('coffee-barista-walk.gif'))
    run = barista.run_sheet()
    run.save(out('coffee-barista-run.png'))
    walk_gif(run, out('coffee-barista-run.gif'), top=0)
    full = Image.new('RGBA', (scene.W, scene.H))
    for layer in scene.layers(scene.build()):
        full.alpha_composite(layer)
    full.resize((scene.W * 2, scene.H * 2), 0).save(out('coffee-scene.png'))


if __name__ == '__main__':
    main()
