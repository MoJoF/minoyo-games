"""Дальние уровни «Паука»: LOD1 с теми же подвижными узлами и LOD2 одним узлом.

Подключается из ship_a.py через exec и строится после LOD0: точки поворота берутся у его узлов.
"""


def rod(part, p0, p1, r0, mat, n=6, r1=None, caps=False, smooth=True):
    """Труба или конус с заданным числом граней (без поправки на радиус, как у крупного уровня)."""
    p0, p1 = Vector(p0), Vector(p1)
    x, y = basis((p1 - p0).normalized())
    part.loft([circle(p0, x, y, r0, n), circle(p1, x, y, r0 if r1 is None else r1, n)], mat, smooth, caps, caps)


def ball(part, centre, r, mat, seg, rings):
    c = Vector(centre)
    rows = [circle(c - Z * r * math.cos(math.pi * j / rings), V(1, 0, 0), V(0, 1, 0),
                   max(r * math.sin(math.pi * j / rings), r * 0.04), seg) for j in range(rings + 1)]
    part.loft(rows, mat, True)


def cabin_shell(part, lod):
    """Корпус кабины без проёмов: на лобовой грани лежат тёмные окна и номер."""
    rings = cabin_rings()
    part.loft(rings, 'white', False)
    for s in (1, -1):
        glass = [(s * 0.15, 6.05), (s * 1.0, 6.55), (s * 0.81, 6.92), (s * 0.15, 6.92)]
        mid = (s * 0.52, 6.6)
        layers = [('metal', 1.14, 0.008), ('dark', 1.0, 0.016)] if lod == 1 else [('dark', 1.06, 0.01)]
        for mat, grow, off in layers:
            pts = [(mid[0] + (x - mid[0]) * grow, mid[1] + (z - mid[1]) * grow) for x, z in glass]
            part.add([V(x, front(z) - off, z) for x, z in pts], [[0, 1, 2, 3]], mat, False, False,
                     lambda c: V(0, -1, -0.2))
    if lod == 1:
        frame = [(-0.53, 4.87), (0.53, 4.87), (0.53, 5.9), (-0.53, 5.9)]
        part.add([V(x, front(z) - 0.002, z) for x, z in frame], [[0, 1, 2, 3]], 'metal', False, False,
                 lambda c: V(0, -1, -0.2))
    digits(part, lambda u, v: (V(0.66 + u, front(5.55 + v), 5.55 + v), V(0, -1, -0.2).normalized()), 0.5)
    digits(part, flat((2.458, -0.98, 3.54), (0, 1, 0), Z), 0.44)


def cross_block(part):
    half = [[V(x, y, z) for x, y in CROSS] for z in (Z0, Z1)]
    part.loft(half, 'gold', False, False, False)
    for row, up in ((half[0], -1), (half[1], 1)):
        part.add(row, [list(f) for f in tessellate_polygon([[V(p.x, p.y, 0) for p in row]])], 'metal', False, False,
                 lambda c, up=up: Z * up)


def leg_shape(part, lod):
    """Передняя опора: стойка, шток, раскосы и тарель."""
    d, side = V(0, -1, 0), V(1, 0, 0)
    hinge, foot = d * 2.44 + V(0, 0, 3.95), d * 4.9 + V(0, 0, 0.34)
    knee = hinge.lerp(foot, 0.5)
    n = 10 if lod == 1 else 5
    split = hinge.lerp(foot, 0.56)
    rod(part, hinge, split, 0.17, 'gold', n, caps=True)
    rod(part, split, foot, 0.095, 'metal', n)
    for s in (1, -1):
        low = d * 2.34 + side * s * 1.15 + V(0, 0, 2.38)
        rod(part, low, knee + side * s * 0.17, 0.065, 'metal', 6 if lod == 1 else 3)
        if lod == 1:
            rod(part, low + V(0, 0, 1.62), knee + side * s * 0.17 + V(0, 0, 0.14), 0.045, 'metal', 5)
            part.box(low - d * 0.06, (0.2, 0.2, 0.2), 'dark', bevel=0)
    pad_at = d * 4.9
    sides = 18 if lod == 1 else 7
    part.loft([circle(pad_at + Z * z, V(1, 0, 0), V(0, 1, 0), r, sides) for z, r in
               ((0.0, 0.54), (0.07, 0.6), (0.18, 0.18))], 'metal', False)
    return hinge


def extras(part, lod):
    """Всё неподвижное, кроме крестовины и кабины: баки, палуба, площадка с лестницей, антенны."""
    near = lod == 1
    for sx in (1, -1):
        for sy in (1, -1):
            c = V(sx * 1.92, sy * 1.92, 3.1)
            ball(part, c, 0.9, 'gold', 16 if near else 8, 10 if near else 5)
            rod(part, V(sx * W, sy * W, 3.1), c, 0.07, 'metal', 5 if near else 3)
            if near:
                side = V(-sy, sx, 0).normalized()
                for axis in (Z, side):
                    x, y = basis(axis)
                    ring = circle(c, x, y, 0.93, 16)
                    for a, b in zip(ring, ring[1:] + ring[:1]):
                        rod(part, a, b, 0.028, 'metal', 3)
    bevel = 0.05 if near else 0
    part.box((0, 0, 4.22), (2.56, 4.52, 0.14), 'metal', bevel=bevel)
    part.box((0, 0, 4.215), (4.52, 2.56, 0.12), 'metal', bevel=bevel)
    part.box((2.42, -0.68, 3.76), (0.07, 0.86, 0.72), 'white', bevel=0)
    rod(part, (0, 0.1, 4.28), (0, 0.1, 4.67), 1.5, 'dark', 16 if near else 8, 1.3, True, False)
    for s in (1, -1):
        c = V(s * 1.35, 1.55, 5.25)
        ball(part, c, 0.55, 'white', 14 if near else 6, 8 if near else 4)
        for y in (-1.0, 0.95) if near else ():
            p = V(s * 2.2, y, 6.75)
            rod(part, (s * 1.72, y, 6.75), p, 0.055, 'metal')
            part.box(p, (0.3, 0.3, 0.3), 'white', bevel=0.04)
            for dv in ((s, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1 if y < 0 else 1, 0)):
                rod(part, p + V(*dv) * 0.14, p + V(*dv) * 0.3, 0.04, 'dark', 8, 0.09)
    part.box((0, 1.66, 5.95), (1.7, 0.5, 1.5), 'gold', bevel=0.08 if near else 0)
    rod(part, (0, 0.15, 7.4), (0, 0.15, 7.86), 0.6, 'metal', 16 if near else 8, caps=True, smooth=False)
    rod(part, (1.05, 0.7, 7.45), (1.05, 0.7, 8.3), 0.045, 'metal', 6 if near else 3)
    rod(part, (-1.0, 0.5, 7.45), (-1.0, 0.5, 9.0), 0.025, 'metal', 5 if near else 3)
    # Площадка и лестница.
    part.box((0, -2.55, 4.49), (1.18, 1.2, 0.09), 'metal', bevel=0)
    top, bot = V(0, -3.14, 4.54), V(0, -4.8, 0.45)
    for s in (1, -1):
        rod(part, top + V(s * 0.33, 0, 0), bot + V(s * 0.33, 0, 0), 0.034, 'metal', 6 if near else 3)
        x = s * 0.58
        rail = [V(x, -1.85, 5.55), V(x, -3.08, 5.55), V(x, -3.12, 4.52)]
        for a, b in zip(rail, rail[1:]):
            rod(part, a, b, 0.032, 'yellow', 6 if near else 3)
        rod(part, (x, -1.95, 4.54), (x, -1.95, 5.55), 0.026, 'metal', 5 if near else 3)
    for i in range(1, 12) if near else range(1, 12, 2):
        part.box(bot.lerp(top, (i - 0.4) / 11), (0.66, 0.12, 0.03), 'metal', bevel=0)
    if near:
        for x, y in ((1.75, -0.8), (-1.7, 0.82), (-0.7, 1.95)):
            part.box((x, y, 4.42), (0.55, 0.43, 0.28), 'white', bevel=0.05)
        part.box((0.75, -0.75, 2.14), (0.55, 0.55, 0.18), 'metal', bevel=0.03)
        for s in (1, -1):
            beam = V(s * 0.15, -1, -0.45).normalized()
            at = V(s * 1.12, -1.72, 5.35)
            rod(part, at - beam * 0.14, at, 0.07, 'dark', 10, 0.11, True)
            rod(part, at, at + beam * 0.01, 0.09, 'glow', 10, caps=True)


def engine_shape(part, sides):
    rows = [circle(V(0, 0, 1.75 - 1.05 * t), V(1, 0, 0), V(0, 1, 0), 0.92 * (0.32 + 0.68 * t ** 0.62), sides)
            for t in (0, 0.2, 0.45, 0.72, 1.0)]
    part.loft(rows, 'metal', True, False, False, False, lambda c: V(c.x, c.y, 0))
    part.loft([[V(p.x * 0.93, p.y * 0.93, p.z) for p in r] for r in rows], 'dark', True, True, False, False,
              lambda c: V(-c.x, -c.y, -0.3))
    rod(part, (0, 0, 1.75), (0, 0, 2.28), 0.28, 'dark', sides // 2, 0.2, True)


def dish_shape(part, sides):
    axis = DISH_AXIS
    x, y = basis(axis)
    at = V(1.05, 0.7, 8.3) + axis * 0.2
    prof = [(0.18 * k * k, 0.6 * k) for k in (0.1, 0.55, 1.0)]
    for mat, sign, lift in (('white', -1, 0.0), ('metal', 1, 0.02)):
        part.loft([circle(at + axis * (h + lift), x, y, q, sides) for h, q in prof], mat, True, True, False, False,
                  lambda c, s=sign: axis * s)
    rod(part, at + axis * 0.1, at + axis * 0.43, 0.03, 'dark', 4, caps=True)
    rod(part, at - axis * 0.16, at + axis * 0.03, 0.1, 'dark', 6, caps=True)


def moving(col, part, name, level=1):
    """Узел дальнего уровня с той же точкой и тем же поворотом, что у крупного."""
    near = bpy.data.objects[name + '_LOD0']
    part.pivot = near.location.copy()
    ob = part.make(col, f'{name}_LOD{level}', near.rotation_euler.copy())
    if 'swing' in near:
        ob['swing'] = near['swing']


def build_lods(col):
    body = Part('body1')
    cross_block(body)
    cabin_shell(body, 1)
    extras(body, 1)
    body.make(col, 'ship_body_LOD1')

    door = Part('hatch1')
    pts = [(-0.42, 4.96), (0.42, 4.96), (0.42, 5.79), (-0.42, 5.79)]
    door.loft([[V(x, front(z) - off, z) for x, z in pts] for off in (0.004, 0.035)], 'white', False)
    for k, z in ((0, 5.62),):
        door.box((k, front(z) - 0.045, z), (0.24, 0.02, 0.18), 'dark', bevel=0)
    moving(col, door, 'ship_hatch')

    engine = Part('engine1')
    engine_shape(engine, 18)
    moving(col, engine, 'ship_engine')

    dish_low = Part('dish1')
    dish_shape(dish_low, 18)
    moving(col, dish_low, 'ship_dish')

    leg = Part('leg1')
    leg.pivot = bpy.data.objects['ship_leg_front_LOD0'].location.copy()
    hinge = leg_shape(leg, 1)
    place_legs(col, leg.make(col, 'ship_leg_front_LOD1'), hinge, 1)

    far = Part('body2')
    cross_block(far)
    cabin_shell(far, 2)
    extras(far, 2)
    engine_shape(far, 8)
    dish_shape(far, 8)
    for turn in (0, 90, 180, -90):
        one = Part('leg2')
        leg_shape(one, 2)
        rot = Matrix.Rotation(math.radians(turn), 3, 'Z')
        start = len(far.verts)
        for f, m, smooth, uv in zip(one.faces, one.mats, one.smooth, one.uvs):
            key = one.keys[m]
            if key not in far.keys:
                far.keys.append(key)
            far.faces.append([start + i for i in f])
            far.mats.append(far.keys.index(key))
            far.smooth.append(smooth)
            far.uvs.append(uv)
        far.verts += [rot @ v for v in one.verts]
    far.make(col, 'ship_body_LOD2')
