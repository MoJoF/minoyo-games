"""Бесшовные карты и материалы. Только Principled BSDF, Image Texture, Normal Map и разбор каналов:
всё это уходит в GLB картинками и числами. Выполняется внутри Blender (numpy есть)."""
import bpy, math, os, tempfile
import numpy as np

TEXDIR = os.path.join(tempfile.gettempdir(), 'btv_tex')

# Метров на одну повторяющуюся плитку карты.
TILE = {'white': 2.0, 'metal': 1.0, 'gold': 1.3}
# Одноцветные краски: все лежат в одной картинке, это один материал.
SWATCH = {'dark': '25282D', 'rubber': '121315', 'orange': 'C8502E', 'yellow': 'F2A33A', 'red': 'C0362F',
          'green': '2F9A5E', 'seat': '555B66', 'screen': '1E5268', 'ink': 'E8ECEF', 'lens': 'AFC2CC', 'deck': '3A3F46',
          'cabin': 'C4C6C0', 'belt': '2B2F36'}


def _noise(n, cut, seed, stretch=(1.0, 1.0)):
    """Бесшовный шум -1..1: белый шум, сглаженный в частотах."""
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.standard_normal((n, n)))
    fx, fy = np.meshgrid(np.fft.fftfreq(n) * n * stretch[0], np.fft.fftfreq(n) * n * stretch[1])
    f *= np.exp(-(fx * fx + fy * fy) / (cut * cut))
    a = np.real(np.fft.ifft2(f))
    return (a - a.mean()) / (np.abs(a - a.mean()).max() + 1e-9)


def _normal(h, strength):
    """Карта нормалей из высоты (в пикселях картинки), края смыкаются."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    v = np.dstack((-dx, -dy, np.ones_like(h)))
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    return v * 0.5 + 0.5


def _image(name, rgb, data=False, jpeg=True, quality=88):
    """Записывает картинку во временный файл, загружает и упаковывает: в GLB уйдёт тот же файл."""
    os.makedirs(TEXDIR, exist_ok=True)
    h, w = rgb.shape[:2]
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    tmp = bpy.data.images.new(name + '_tmp', w, h, alpha=True)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(rgb, 0, 1)
    tmp.pixels.foreach_set(rgba.ravel())
    path = os.path.join(TEXDIR, name + ('.jpg' if jpeg else '.png'))
    tmp.filepath_raw, tmp.file_format = path, 'JPEG' if jpeg else 'PNG'
    tmp.save(quality=quality)
    bpy.data.images.remove(tmp)
    img = bpy.data.images.load(path)
    img.name = name
    if data:
        img.colorspace_settings.name = 'Non-Color'
    img.pack()
    return img


def _hex(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def _foil_maps(n=512):
    """Мятая фольга: ячейки со случайным наклоном в двух масштабах и складки между ними."""
    rng = np.random.default_rng(7)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) / n
    x = (x + 0.018 * _noise(n, 14, 1)) % 1
    y = (y + 0.018 * _noise(n, 14, 2)) % 1
    height, tone = np.zeros((n, n)), np.zeros((n, n))
    for count, amp in ((70, 1.0), (420, 0.38)):
        pts, slope, val = rng.random((count, 2)), rng.standard_normal((count, 2)), rng.random(count)
        best = np.full((n, n), 9.0, np.float32)
        h, t = np.zeros((n, n)), np.zeros((n, n))
        for k in range(count):
            dx = (x - pts[k, 0] + 0.5) % 1 - 0.5
            dy = (y - pts[k, 1] + 0.5) % 1 - 0.5
            d = dx * dx + dy * dy
            m = d < best
            best[m] = d[m]
            h[m] = (slope[k, 0] * dx[m] + slope[k, 1] * dy[m]) * n * 0.22
            t[m] = val[k]
        height += h * amp
        tone += t * amp
    tone = tone / tone.max()
    base = _hex('C99A45')[None, None, :] * (0.86 + 0.24 * tone)[..., None]
    rough = np.clip(0.55 + 0.45 * tone + 0.15 * _noise(n, 40, 3), 0, 1)
    return base, _normal(height, 0.55), rough


def _hull_maps(n=1024):
    """Обшивка: панели 1 × 0,667 м на плитке 2 м, швы, заклёпки через 10 см, лёгкая волна и потёртости."""
    px = n / 2.0
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    col_w, row_h = n / 2, n / 3
    row = np.floor(y / row_h)
    xs = (x + (row % 2) * col_w / 2) % col_w
    ys = y % row_h
    edge_x = np.minimum(xs, col_w - xs)
    edge_y = np.minimum(ys, row_h - ys)
    seam = np.clip(1 - np.minimum(edge_x, edge_y) / 2.6, 0, 1)
    step = 0.1 * px

    def rivets(along, across):
        a = (along % step) - step / 2
        return np.clip(1 - np.hypot(a, across - 0.035 * px) / 3.2, 0, 1)

    riv = np.maximum(rivets(xs, edge_y), rivets(ys, edge_x))
    wave = _noise(n, 7, 11) * 3.0 + _noise(n, 30, 12) * 0.5
    height = wave + riv * 2.4 - seam * 2.8
    grime = _noise(n, 9, 13) * 0.6 + _noise(n, 60, 14) * 0.4
    streak = _noise(n, 30, 15, (1.0, 7.0))
    shade = 1.0 + 0.045 * grime + 0.03 * streak - 0.34 * seam - 0.10 * riv
    panel = (np.floor((x + (row % 2) * col_w / 2) / col_w) % 2) * 3 + row
    shade += 0.018 * ((panel * 5) % 7 - 3) / 3
    base = _hex('D9D7D0')[None, None, :] * shade[..., None]
    scuff = np.clip(_noise(n, 45, 16) * 2.2 - 0.7, 0, 1)
    rough = np.clip(0.78 + 0.14 * grime + 0.22 * scuff + 0.1 * seam, 0, 1)
    return base, _normal(height, 0.75), rough


def _metal_maps(n=512):
    brush = _noise(n, 110, 21, (6.0, 1.0))
    soft = _noise(n, 9, 22)
    base = _hex('7A8087')[None, None, :] * (1 + 0.07 * brush + 0.09 * soft)[..., None]
    rough = np.clip(0.8 + 0.18 * soft + 0.1 * brush, 0, 1)
    return base, _normal(brush * 0.5 + soft * 2.0, 0.5), rough


def tile_maps(length_m, y0, arc_m, engines, n=1024):
    """Теплозащита днища одним куском: u поперёк по дуге (середина это киль), v от носа к хвосту.

    Плитки 0,3 м со швами вразбежку, отдельные заменённые, следы нагрева у носа и копоть у сопел.
    """
    v, u = np.mgrid[0:n, 0:n].astype(np.float32) / n
    X, Y = (u - 0.5) * arc_m, y0 + v * length_m
    size = 0.3
    col = np.floor(X / size)
    Ys = Y + (col % 2) * size / 2
    row = np.floor(Ys / size)
    ex = np.minimum(X % size, size - X % size) / (arc_m / n)
    ey = np.minimum(Ys % size, size - Ys % size) / (length_m / n)
    gap = np.clip(1.6 - np.minimum(ex, ey), 0, 1)
    ident = np.abs(np.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1
    tone = 0.82 + 0.34 * ident + np.where(ident > 0.955, 0.75, 0.0)
    base = _hex('2A2C30')[None, None, :] * tone[..., None]
    streak = _noise(n, 70, 31, (9.0, 1.0))
    patchy = _noise(n, 14, 32)
    heat = np.clip((-3.2 - Y) / 2.8, 0, 1) * (0.75 + 0.45 * patchy)
    heat += np.clip(1 - np.abs(np.abs(X) - arc_m * 0.33) / 0.9, 0, 1) * 0.35 * (1 + patchy)
    heat += np.clip(streak * 1.6, 0, 1) * np.clip(1 - np.abs(Y + 1) / 6, 0, 1) * 0.45
    brown = _hex('6B4A34')[None, None, :]
    k = np.clip(heat, 0, 1)[..., None] * 0.45
    base = base * (1 - k) + brown * k * (0.8 + 0.4 * ident)[..., None]
    soot = np.zeros_like(Y)
    for ex0, ey0 in engines:
        d = np.hypot((X - ex0) * 1.2, (Y - ey0) * 0.8)
        soot = np.maximum(soot, np.clip(1.5 - d / 0.8, 0, 1))
    base *= (1 - 0.55 * soot * (0.8 + 0.2 * streak))[..., None]
    base *= (1 - 0.55 * gap)[..., None]
    base += (gap * 0.035)[..., None]
    height = -gap * 2.6 + (ident - 0.5) * 1.4 + _noise(n, 160, 33) * 0.35
    rough = np.clip(0.82 + 0.16 * patchy - 0.25 * soot + 0.1 * gap, 0, 1)
    return base, _normal(height, 0.8), rough


def _palette():
    names = list(SWATCH)
    img = np.zeros((128, 128, 3))
    for i, k in enumerate(names):
        r, c = divmod(i, 4)
        img[r * 32:(r + 1) * 32, c * 32:(c + 1) * 32] = _hex(SWATCH[k])
    return img


def swatch_uv(key):
    r, c = divmod(list(SWATCH).index(key), 4)
    return ((c + 0.5) / 4, (r + 0.5) / 4)


def srgb_linear(code):
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in _hex(code)]


def _new_material(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True   # как в игре: вывернутая грань на снимке станет дырой
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    return m, nt, b


def _textured(name, maps, metal, rough_max, strength=1.0):
    """Материал с картами цвета, нормалей и шероховатости. Числа металла и шероховатости
    остаются множителями, поэтому загрузчик без этих карт тоже получит верные значения."""
    base, normal, rough = maps
    orm = np.dstack((np.ones_like(rough), rough, np.ones_like(rough)))
    m, nt, b = _new_material(name)

    def tex(img):
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = img
        return node

    t = tex(_image(name + '_base', base))
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    t = tex(_image(name + '_orm', orm, True, True, 85))
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(t.outputs['Color'], sep.inputs['Color'])
    for channel, socket, factor in (('Green', 'Roughness', rough_max), ('Blue', 'Metallic', metal)):
        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = factor
        nt.links.new(sep.outputs[channel], mul.inputs[0])
        nt.links.new(mul.outputs[0], b.inputs[socket])
    t = tex(_image(name + '_normal', normal, True, True, 93))
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = strength
    nt.links.new(t.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


def make_materials(tile_args=None):
    """Строит материалы btv_*. tile_args это аргументы tile_maps для корабля с теплозащитой."""
    _textured('btv_white', _hull_maps(), 0.0, 0.62)
    _textured('btv_metal', _metal_maps(), 0.7, 0.48, 0.6)
    _textured('btv_gold', _foil_maps(), 0.72, 0.42)
    if tile_args:
        _textured('btv_tile', tile_maps(*tile_args), 0.05, 0.72)

    m, nt, b = _new_material('btv_paint')
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = _image('btv_paint_base', _palette(), False, False)
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = 0.55, 0.05

    m, nt, b = _new_material('btv_glass')
    b.inputs['Base Color'].default_value = (0.02, 0.05, 0.07, 1)
    b.inputs['Roughness'].default_value, b.inputs['Alpha'].default_value = 0.06, 0.22
    m.surface_render_method = 'BLENDED'

    m, nt, b = _new_material('btv_glow')
    b.inputs['Base Color'].default_value = (0.6, 0.35, 0.15, 1)
    b.inputs['Emission Color'].default_value = (1.0, 0.62, 0.28, 1)
    b.inputs['Emission Strength'].default_value = 2.5
