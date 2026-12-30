"""Корабль A «Паук», выбран автором: наследник лунного модуля. Нос в -Y, левый борт пилота это +X.

Выгружается в assets/models/ship.glb: три уровня (lod_a.py), подвижное отдельными узлами, метки ship_spot_*.
"""
import os
exec(open(os.path.join(os.path.dirname(__file__), 'scene.py'), encoding='utf-8').read())

exec(compile(open(os.path.join(os.path.dirname(__file__), 'lod_a.py'), encoding='utf-8').read(), 'lod_a.py', 'exec'))

Z0, Z1, W, R = 2.25, 4.15, 1.25, 2.3
DISH_AXIS = Vector((0.25, -0.75, 0.6)).normalized()
CROSS = [(W, -R), (W, -W), (R, -W), (R, W), (W, W), (W, R), (-W, R), (-W, W), (-R, W), (-R, -W), (-W, -W), (-W, -R)]


def front(z):
    """Наклонный лоб кабины: окна смотрят вниз и вперёд."""
    return -1.75 - 0.2 * (z - 6.0)


def stage_part(body, col):
    bm = bmesh.new()
    low_ring, high_ring = ([bm.verts.new((x, y, z)) for x, y in CROSS] for z in (Z0, Z1))
    for i in range(12):
        bm.faces.new([low_ring[i], low_ring[(i + 1) % 12], high_ring[(i + 1) % 12], high_ring[i]])
    bm.faces.new(low_ring[::-1])
    bm.faces.new(high_ring)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.07, segments=2, affect='EDGES', profile=0.5)
    body._take(bm, 'metal', Vector(), None, True)
    for i in range(12):
        a, b = V(*CROSS[i], 0), V(*CROSS[(i + 1) % 12], 0)
        out = (b - a).cross(Z).normalized()
        if out.dot((a + b) / 2) < 0:
            out.negate()
        wide = (b - a).length > 1.5
        low, high = out * 0.025 + V(0, 0, Z0 + 0.07), out * 0.025 + V(0, 0, Z1 - 0.07)
        cuts = 2 if wide else 1
        for k in range(cuts):
            p, q = a.lerp(b, k / cuts + 0.008), a.lerp(b, (k + 1) / cuts - 0.008)
            body.blanket((p + low, q + low, q + high, p + high), out, 8 if wide else 6, 9, 0.045, 10 + i + k * 20)
        # Окантовка и крепёж листа.
        for h in (low, high):
            body.pipe([a.lerp(b, 0.02) + h + out * 0.085, a.lerp(b, 0.98) + h + out * 0.085], 0.016, 'metal', 0.02, 6)
        count = 4 if wide else 2
        edge = [a.lerp(b, (k + 0.5) / count) + h + out * 0.012 for k in range(count) for h in (low, high)]
        body.bolts(edge, [out] * len(edge), 0.026, 'dark')
        body.cyl(a + V(0, 0, Z0 - 0.02), a + V(0, 0, Z1 + 0.02), 0.055, 'metal', seg=10, chamfer=0.01)
    # Четыре бака по диагоналям: фольга, ленты, ложементы, горловины и магистрали.
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        c = V(sx * 1.92, sy * 1.92, 3.1)
        out, side = V(sx, sy, 0).normalized(), V(-sy, sx, 0).normalized()
        body.foil(c, 0.9, 0.022, 27, 15, 40 + k)
        for axis, rad in ((Z, 0.935), (side, 0.935)):
            body.ring(c, axis, rad, 0.028, 'metal', 40, 6)
        for d in (out, side, -side):
            body.box(c + d * 0.945, (0.13, 0.13, 0.1), 'dark', bevel=0.02)
            body.bolts([c + d * 1.0 + Z * 0.02, c + d * 1.0 - Z * 0.02], [d, d], 0.018, 'metal')
        filler(body, c + Z * 0.93, (sx * 0.12, sy * 0.12, 1))
        foot = V(sx * W, sy * W, 0)
        for dz in (-0.55, 0.55):
            for s in (-1, 1):
                strut(body, c + side * s * 0.55 + Z * dz - out * 0.55, foot + side * s * 0.12 + V(0, 0, 3.1 + dz * 1.5), 0.04, False)
        body.pipe([c + V(0, 0, -0.9), c + V(0, 0, -1.02), V(sx * W, sy * W, 2.02), V(sx * 0.45, sy * 0.45, 2.1)],
                  0.05, 'metal', 0.18, 8, 0.45)
        body.pipe([c + V(0, 0, 0.98) - out * 0.18, V(sx * 1.25, sy * 1.25, 4.38), V(sx * 0.6, sy * 0.6, 4.42)],
                  0.035, 'dark', 0.15, 8, 0.35, 'metal')
        body.cyl(c - Z * 0.99 - out * 0.02, c - Z * 0.86, 0.11, 'dark', seg=14, chamfer=0.015)
    # Палуба: плиты, лючки, блоки оборудования.
    body.box((0, 0, 4.22), (2.56, 4.52, 0.14), 'metal', bevel=0.055, segments=2)
    body.box((0, 0, 4.215), (4.52, 2.56, 0.12), 'metal', bevel=0.05, segments=2)
    for x, y in ((1.75, 0), (-1.75, 0), (0, 1.75)):
        body.box((x, y, 4.3), (0.8, 0.8, 0.03), 'white', bevel=0.012)
        body.bolts([V(x + dx, y + dy, 4.315) for dx in (-0.33, 0, 0.33) for dy in (-0.33, 0.33)], [Z] * 6, 0.018, 'dark')
        handrail(body, (x - 0.22, y, 4.32), (x + 0.22, y, 4.32), Z, 0.07)
    for x, y, sx, sy in ((1.75, -0.8, 0.55, 0.45), (-1.7, 0.82, 0.6, 0.42), (-0.7, 1.95, 0.45, 0.4)):
        body.box((x, y, 4.42), (sx, sy, 0.28), 'white', bevel=0.05)
        body.box((x, y, 4.57), (sx * 0.6, sy * 0.6, 0.03), 'dark', bevel=0.008)
        body.pipe([(x, y, 4.45), (x * 0.7, y, 4.36), (x * 0.35, y * 0.5, 4.34)], 0.028, 'rubber', 0.1, 6, 0.3)
    hazard(body, flat((-0.6, -2.262, 4.165), (1, 0, 0), Z), 0, 1.2, 0, 0.11, 0.12)
    # Переходник к кабине на болтах.
    body.lathe((0, 0.1, 4.28), Z, [(0, 1.5), (0.06, 1.5), (0.09, 1.44), (0.3, 1.44), (0.33, 1.5), (0.39, 1.5),
                                   (0.56, 1.22)], 'dark', 48)
    body.bolt_circle((0, 0.1, 4.67), Z, 1.34, 18, 0.026)
    # Табличка с номером на правом борту.
    body.box((2.42, -0.68, 3.76), (0.07, 0.86, 0.72), 'white', bevel=0.02)
    digits(body, flat((2.458, -0.98, 3.54), (0, 1, 0), Z), 0.44)
    body.bolts([V(2.455, y, z) for y in (-1.06, -0.3) for z in (3.46, 4.06)], [V(1, 0, 0)] * 4, 0.022, 'metal')
    # Посадочный радар и фара под брюхом.
    body.box((0.75, -0.75, 2.17), (0.55, 0.55, 0.14), 'deck', bevel=0.03)
    for dx in (-0.13, 0.13):
        for dy in (-0.13, 0.13):
            body.box((0.75 + dx, -0.75 + dy, 2.08), (0.22, 0.22, 0.05), 'metal', bevel=0.012)
    floodlight(body, (-0.85, -1.0, 2.05), (0, -0.4, -1), 0.13, (-0.85, -0.8, 2.25))


def engine_part(col):
    # Точка поворота: шаровая опора карданного подвеса.
    e = Part('engine', (0, 0, 1.75 + 0.92 * 0.58))
    nozzle(e, (0, 0, 1.75), (0, 0, -1), 1.05, 0.92, 48, 16)
    e.make(col, 'ship_engine_LOD0')


def cabin_rings():
    """Восьмиугольные сечения кабины от лобовой грани к корме."""
    def octa(y, hw, zb, zt, ch, yf=None):
        pts = [(hw - ch, zb), (hw, zb + ch), (hw, zt - ch), (hw - ch, zt), (-hw + ch, zt), (-hw, zt - ch),
               (-hw, zb + ch), (-hw + ch, zb)]
        return [V(x, yf(z) if yf else y, z) for x, z in pts]

    return [octa(0, 1.35, 4.8, 7.15, 0.55, front), octa(-1.1, 1.75, 4.65, 7.45, 0.75),
            octa(0.85, 1.75, 4.65, 7.45, 0.75), octa(1.45, 1.3, 4.95, 7.1, 0.55)]


def cabin_part(cab, col):
    rings = cabin_rings()
    glass = [[(s * 0.15, 6.05), (s * 1.0, 6.55), (s * 0.81, 6.92), (s * 0.15, 6.92)] for s in (1, -1)]
    door = (-0.45, 0.45, 4.93, 5.82)
    holes = [[(x, z) for x, z in g] for g in glass] + [[(door[0], door[2]), (door[1], door[2]), (door[1], door[3]),
                                                        (door[0], door[3])]]
    face_skin = Skin(lambda s, t: V(s, front(t), t), lambda p: V(0, -1, 0))

    def shell(k, shift, mat, inward, bevel):
        centre = V(0, -0.15, 6.05)
        rr = [[centre + (p - centre) * k for p in r] for r in rings]
        outline = [V(p.x, front(p.z) + shift, p.z) for p in rr[0]]
        bm = bmesh.new()
        vr = [[bm.verts.new(p) for p in r] for r in [outline] + rr[1:]]
        for a, b in zip(vr, vr[1:]):
            for i in range(8):
                bm.faces.new([a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]])
        bm.faces.new(vr[0])
        bm.faces.new(vr[-1])
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', profile=0.5,
                            clamp_overlap=True)
        bm.normal_update()
        # Лобовую грань (уже с фаской по краю) заменяем такой же, но с проёмами.
        face = max((f for f in bm.faces if f.normal.y < -0.9), key=lambda f: f.calc_area())
        loop = list(face.verts)
        bmesh.ops.delete(bm, geom=[face], context='FACES_ONLY')
        loops = [[v.co.copy() for v in loop]] + [[V(x, front(z) + shift, z) for x, z in h] for h in holes]
        verts2 = loop + [bm.verts.new(p) for h in loops[1:] for p in h]
        for t in tessellate_polygon([[V(p.x, p.z, 0) for p in l] for l in loops]):
            bm.faces.new([verts2[k] for k in t])
        bm.verts.index_update()
        verts = [v.co.copy() for v in bm.verts]
        faces = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        sign = -1 if inward else 1
        cab.add(verts, faces, mat, bool(bevel), False, lambda c: (c - centre) * sign)

    shell(1.0, 0.0, 'white', False, 0.055)
    shell(0.93, 0.11, 'cabin', True, 0.0)
    for g in glass:
        window(cab, face_skin, g, 'metal', 0.075, 0.12, 0.13)
    hatch(col, cab, face_skin, door, 'hatch', hinge_hi=False, room=0.42, node='ship_hatch_LOD0')
    interior(cab)
    digits(cab, lambda u, v: (V(0.66 + u, front(5.55 + v), 5.55 + v), V(0, -1, -0.2).normalized()), 0.5)
    # Боковые стенки: накладные панели, иллюминатор, швы с заклёпками, поручни.
    for s in (1, -1):
        side = Skin(lambda y, z, s=s: V(s * 1.75, y, z), lambda p, s=s: V(s, 0, 0))
        access_panel(cab, side, (-0.98, -0.2, 5.55, 6.15))
        access_panel(cab, side, (0.05, 0.72, 5.5, 6.62))
        for y in (-1.07, -0.08, 0.83):
            pts = [V(s * 1.752, y, 5.5 + 0.18 * i) for i in range(8)]
            cab.box((s * 1.752, y + 0.045, 6.15), (0.012, 0.03, 1.45), 'metal', bevel=0.004, segments=1)
            cab.bolts(pts, [V(s, 0, 0)] * len(pts), 0.016, 'metal')
        c, n = V(s * 1.755, -0.55, 6.6), V(s, 0, 0)
        cab.cyl(c - n * 0.02, c + n * 0.015, 0.25, 'dark', seg=32)
        cab.ring(c + n * 0.03, n, 0.265, 0.045, 'metal', 32, 8)
        cab.ring(c + n * 0.018, n, 0.215, 0.02, 'rubber', 32, 6)
        cab.cyl(c + n * 0.022, c + n * 0.03, 0.22, 'glass', seg=32)
        cab.bolt_circle(c + n * 0.07, n, 0.27, 12, 0.016, 'dark')
        handrail(cab, (s * 1.47, -1.02, 7.0), (s * 1.47, 0.75, 7.0), (s, 0, 1), 0.11)
        # Утеплитель на нижнем скосе и жгуты вдоль борта.
        top = [V(s * 1.76, -1.0, 5.38), V(s * 1.76, 0.75, 5.38), V(s * 1.05, 0.75, 4.67), V(s * 1.05, -1.0, 4.67)]
        cab.blanket((top[3], top[2], top[1], top[0]), (s, 0, -1), 10, 6, 0.035, 60 + s)
        cab.pipe([(s * 1.79, -1.0, 5.45), (s * 1.79, 0.7, 5.45), (s * 1.6, 1.3, 5.45), (s * 0.8, 1.55, 5.3)],
                 0.035, 'dark', 0.2, 8, 0.4, 'metal')
        cab.pipe([(s * 1.37, -0.95, 7.13), (s * 1.37, 0.5, 7.13), (s * 1.3, 1.35, 6.95), (s * 0.9, 1.6, 6.6)],
                 0.028, 'metal', 0.18, 8, 0.45)
    # Крыша: швы, лючки.
    for y in (-1.05, 0.0, 0.82):
        cab.box((0, y, 7.452), (2.0, 0.03, 0.012), 'metal', bevel=0.004, segments=1)
        cab.bolts([V(x * 0.12, y + 0.06, 7.45) for x in range(-8, 9, 2)], [Z] * 9, 0.016, 'metal')
    roof = Skin(lambda x, y: V(x, y, 7.45), lambda p: Z)
    access_panel(cab, roof, (-0.85, -0.3, -0.85, -0.25))
    access_panel(cab, roof, (0.3, 0.85, -0.85, -0.25))
    # Задний отсек в фольге, два белых бака, горловины.
    cab.box((0, 1.66, 5.95), (1.7, 0.5, 1.5), 'metal', bevel=0.08)
    back = [V(-0.82, 1.91, 5.25), V(0.82, 1.91, 5.25), V(0.82, 1.91, 6.65), V(-0.82, 1.91, 6.65)]
    cab.blanket(back, (0, 1, 0), 10, 9, 0.05, 77)
    for s in (1, -1):
        c = V(s * 1.35, 1.55, 5.25)
        cab.sphere(c, 0.55, 'white', 26, 14)
        cab.ring(c, Z, 0.565, 0.028, 'metal', 36, 6)
        cab.ring(c, (1, 0, 0), 0.565, 0.028, 'metal', 36, 6)
        filler(cab, c + Z * 0.55, Z, 'red')
        strut(cab, c + V(-s * 0.35, -0.2, -0.3), V(s * 0.85, 0.95, 4.75), 0.04)
        cab.pipe([c - Z * 0.55, c - Z * 0.75, V(s * 0.5, 1.2, 4.6)], 0.035, 'metal', 0.12)
    # Двигатели ориентации на выносах и навигационные огни.
    for sx in (1, -1):
        for y in (-1.0, 0.95):
            p = V(sx * 2.2, y, 6.75)
            strut(cab, V(sx * 1.72, y, 6.75), p - V(sx * 0.15, 0, 0), 0.055)
            strut(cab, V(sx * 1.73, y, 6.2), p - V(sx * 0.1, 0, 0.13), 0.035)
            cab.pipe([(sx * 1.75, y + 0.16, 6.85), p + V(-sx * 0.15, 0.1, 0.12)], 0.022, 'dark', 0.05, 6)
            rcs_block(cab, p, [(sx, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1 if y < 0 else 1, 0)], 0.3)
        nav_light(cab, (sx * 2.2, 0.95 + 0.155, 6.86), (0, 1, 0), 'red' if sx > 0 else 'green')
        nav_light(cab, (sx * 2.2, -1.155, 6.86), (0, -1, 0), 'red' if sx > 0 else 'green')
        floodlight(cab, (sx * 1.12, -1.72, 5.35), (sx * 0.15, -1, -0.45), 0.11, (sx * 1.0, -1.55, 5.45))
    # Стыковочный узел.
    cab.lathe((0, 0.15, 7.4), Z, [(0, 0.66), (0.07, 0.66), (0.09, 0.6), (0.34, 0.6), (0.36, 0.66), (0.44, 0.66)], 'metal', 48)
    cab.ring((0, 0.15, 7.86), Z, 0.5, 0.05, 'dark', 48, 8)
    cab.cyl((0, 0.15, 7.8), (0, 0.15, 7.86), 0.4, 'deck', seg=40, chamfer=0.015)
    cab.bolt_circle((0, 0.15, 7.84), Z, 0.59, 20, 0.022, 'dark')
    for i in range(3):
        a = TAU * i / 3 + 0.3
        cab.box((0.44 * math.cos(a), 0.15 + 0.44 * math.sin(a), 7.9), (0.09, 0.09, 0.1), 'metal', bevel=0.02)
    cab.pipe([(-1.0, 0.5, 7.45), (-1.0, 0.5, 9.0)], 0.02, 'metal', 0.02, 8)
    cab.cyl((-1.0, 0.5, 7.44), (-1.0, 0.5, 7.62), 0.07, 'dark', seg=16, chamfer=0.01)
    cab.sphere((-1.0, 0.5, 9.0), 0.05, 'red', 12, 8)
    cab.pipe([(0.95, 0.7, 7.45), (1.05, 0.7, 8.3)], 0.045, 'metal', 0.02, 10)
    cab.cyl((0.95, 0.7, 7.44), (0.97, 0.7, 7.6), 0.11, 'dark', seg=20, chamfer=0.015)


def dish_part(col):
    base, axis = V(1.05, 0.7, 8.3), DISH_AXIS
    d = Part('dish', base + axis * 0.04)
    dish(d, base + axis * 0.2, axis, 0.6)
    # Узел повёрнут по азимуту: местная X это ось наклона, местная Z (в игре Y) ось поворота.
    d.make(col, 'ship_dish_LOD0', Matrix.Rotation(math.atan2(axis.x, -axis.y), 3, 'Z').to_euler())


def porch_part(porch):
    for x in (-0.55, 0.55):
        porch.box((x, -2.55, 4.5), (0.08, 1.2, 0.11), 'metal', bevel=0.012)
    for y in (-1.99, -3.11):
        porch.box((0, y, 4.5), (1.18, 0.07, 0.11), 'metal', bevel=0.012)
    for i in range(11):
        porch.box((0, -3.03 + i * 0.095, 4.53), (1.04, 0.035, 0.03), 'deck', bevel=0.006, segments=1)
    hazard(porch, flat((-0.55, -3.147, 4.455), (1, 0, 0), Z), 0, 1.1, 0, 0.085, 0.1)
    for s in (1, -1):
        x = s * 0.58
        porch.pipe([(x, -1.85, 5.55), (x, -3.08, 5.55), (x, -3.12, 4.52)], 0.032, 'yellow', 0.14, 10)
        porch.pipe([(x, -1.9, 5.02), (x, -3.1, 5.02)], 0.022, 'metal', 0.02, 8)
        for y in (-1.95, -2.52):
            porch.pipe([(x, y, 4.54), (x, y, 5.55)], 0.026, 'metal', 0.02, 8)
            porch.cyl((x, y, 4.53), (x, y, 4.6), 0.055, 'dark', seg=12, chamfer=0.01)
        porch.box((x, -2.5, 4.6), (0.02, 1.15, 0.09), 'metal', bevel=0.005, segments=1)
        strut(porch, (s * 0.52, -3.0, 4.44), (s * 0.5, -2.3, 3.7), 0.045)
        strut(porch, (s * 0.52, -2.1, 4.44), (s * 0.5, -1.85, 4.3), 0.035)
    top, bot = V(0, -3.14, 4.54), V(0, -4.8, 0.45)
    for s in (-0.33, 0.33):
        porch.pipe([top + V(s, 0.02, 0.0), bot + V(s, 0, 0)], 0.034, 'metal', 0.02, 10)
        porch.sphere(bot + V(s, 0, 0), 0.05, 'dark', 12, 8)
    for i in range(1, 12):
        p = bot.lerp(top, (i - 0.4) / 11)
        porch.box(p, (0.66, 0.12, 0.028), 'metal', bevel=0.008, segments=1)
        porch.box(p + V(0, -0.045, 0.018), (0.58, 0.02, 0.012), 'dark', bevel=0)
    for t in (0.32, 0.68):
        p = bot.lerp(top, t)
        q = V(0, -4.9 + (p.z - 0.3) * 2.48 / 3.65, p.z - 0.08)
        for s in (1, -1):
            strut(porch, p + V(s * 0.33, 0, 0), q + V(s * 0.1, 0, 0), 0.026)


def legs(col):
    """Одна опора на четверых: у всех узлов общая сетка, местная X это ось шарнира."""
    d = V(0, -1, 0)
    side = V(1, 0, 0)
    hinge = d * 2.44 + V(0, 0, 3.95)
    foot = d * 4.9 + V(0, 0, 0.34)
    knee = hinge.lerp(foot, 0.5)
    leg = Part('leg', hinge)
    shock_leg(leg, hinge, foot, 0.17, 'gold', 0.56)
    leg.ring(knee, foot - hinge, 0.215, 0.055, 'metal', 28, 8)
    for s in (1, -1):
        low = d * 2.34 + side * s * 1.15 + V(0, 0, 2.38)
        strut(leg, low, knee + side * s * 0.17, 0.065)
        strut(leg, low + V(0, 0, 1.62), knee + side * s * 0.17 + V(0, 0, 0.14), 0.045)
        strut(leg, low + V(0, 0, 0.05), hinge + side * s * 0.14 - V(0, 0, 0.12), 0.045, False)
        leg.box(low - d * 0.06, (0.2, 0.2, 0.2), 'dark', bevel=0.04)
        clevis(leg, low + d * 0.04, side, 0.07)
    strut(leg, d * 2.34 + side * 1.15 + V(0, 0, 2.38), d * 2.34 - side * 1.15 + V(0, 0, 2.38), 0.04, False)
    pad(leg, d * 4.9, 0.6)
    first = leg.make(col, 'ship_leg_front_LOD0')
    place_legs(col, first, hinge, 0)


def place_legs(col, first, hinge, level):
    """Расставляет ещё три опоры с той же сеткой вокруг оси корабля."""
    for name, turn in (('left', 90), ('back', 180), ('right', -90)):
        ob = bpy.data.objects.new(f'ship_leg_{name}_LOD{level}', first.data)
        rot = Matrix.Rotation(math.radians(turn), 3, 'Z')
        ob.location = rot @ hinge
        ob.rotation_euler.z = math.radians(turn)
        col.objects.link(ob)


def digits(part, place, height, mat='orange'):
    """Номер 01 цельными цифрами: ноль кольцом, единица одним контуром."""
    w, t, c = height * 0.6, height * 0.16, height * 0.16

    def octagon(x0, y0, x1, y1, cut):
        return [(x0 + cut, y0), (x1 - cut, y0), (x1, y0 + cut), (x1, y1 - cut), (x1 - cut, y1), (x0 + cut, y1),
                (x0, y1 - cut), (x0, y0 + cut)]

    def put(points, faces):
        spots = [place(u, v) for u, v in points]
        normal = spots[0][1]
        part.add([p + n * 0.014 for p, n in spots], faces, mat, False, False, lambda _: normal)

    ring = octagon(0, 0, w, height, c) + octagon(t, t, w - t, height - t, c * 0.45)
    put(ring, [[i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i] for i in range(8)])
    x = w + height * 0.16
    one = [(x + w * a, height * b) for a, b in ((0.34, 0), (0.62, 0), (0.62, 1), (0.36, 1), (0.0, 0.76),
                                                (0.0, 0.54), (0.34, 0.74))]
    put(one, [list(f) for f in tessellate_polygon([[V(u, v, 0) for u, v in one]])])


def interior(cab):
    """Кабина, читаемая сквозь стекло без единой лампы: светлые кресла на фоне кормового пульта
    со светящимися экранами, световые полосы у окон."""
    floor = 5.42
    cab.box((0, -0.02, floor - 0.04), (2.6, 2.34, 0.08), 'seat', bevel=0)
    for x in (-0.48, 0.48):
        cab.box((x, -0.98, floor + 0.34), (0.5, 0.4, 0.12), 'cabin', bevel=0.04)
        cab.box((x, -0.78, floor + 0.74), (0.46, 0.13, 0.72), 'cabin', bevel=0.05)
        cab.box((x, -0.78, floor + 1.32), (0.26, 0.15, 0.24), 'cabin', bevel=0.06)
        cab.box((x, -1.0, floor + 0.14), (0.14, 0.14, 0.3), 'metal', bevel=0)
        for k in (-1, 1):
            cab.cyl((x + k * 0.07, -0.76, floor + 1.06), (x + k * 0.07, -0.76, floor + 1.24), 0.022, 'metal', seg=6)
            cab.box((x + k * 0.11, -0.855, floor + 0.76), (0.065, 0.02, 0.66), 'orange', bevel=0)
            cab.box((x + k * 0.25, -0.82, floor + 0.72), (0.08, 0.17, 0.62), 'belt', bevel=0.025)
            cab.box((x + k * 0.27, -1.0, floor + 0.56), (0.08, 0.4, 0.07), 'belt', bevel=0.015)
            cab.box((x + k * 0.25, -0.9, floor + 0.46), (0.05, 0.08, 0.18), 'metal', bevel=0)
    # Кормовой пульт смотрит вперёд: его и видно в окна за креслами.
    cab.box((0, 0.2, floor + 0.95), (2.2, 0.1, 1.7), 'belt', bevel=0.03)
    for z, h in ((floor + 1.08, 0.3), (floor + 1.44, 0.24)):
        for x in (-0.82, -0.41, 0.0, 0.41, 0.82):
            cab.box((x, 0.14, z), (0.33, 0.02, h), 'glow', bevel=0)
            for k, wide in enumerate((0.22, 0.14, 0.26)):
                cab.box((x - 0.14 + wide / 2, 0.126, z - h * 0.26 + k * h * 0.26), (wide, 0.008, 0.022), 'belt', bevel=0)
    # Передний пульт с экранами и тумблерами.
    cab.box((0, -1.45, floor + 0.66), (1.7, 0.24, 0.3), 'cabin', bevel=0.04)
    cab.box((0, -1.4, floor + 0.55), (3.0, 0.07, 0.07), 'metal', bevel=0)
    for x in (-0.48, 0.0, 0.48):
        cab.box((x, -1.44, floor + 0.825), (0.4, 0.17, 0.03), 'glow', bevel=0)
        for k in range(4):
            cab.box((x - 0.12 + k * 0.08, -1.58, floor + 0.7), (0.035, 0.03, 0.035),
                    ('green', 'yellow', 'red', 'ink')[(k + int(x * 3)) % 4], bevel=0)
    # Световые полосы у боковых кромок окон и под потолком.
    for x in (-1.12, 1.12):
        cab.box((x, -1.4, 6.38), (0.05, 0.08, 0.7), 'glow', bevel=0.012)
    cab.box((0, -0.55, 7.08), (1.5, 0.1, 0.04), 'glow', bevel=0.01)
    for x in (-0.7, 0.7):
        cab.box((x, -0.55, 7.23), (0.04, 0.04, 0.28), 'metal', bevel=0)


def spots(col):
    """Пустые узлы-метки: глаза пилота, порог люка, низ лестницы, срез сопла, фары (-Y узла по лучу)."""
    marks = [('seat', V(0.48, -1.1, 6.66), None), ('hatch', V(0, front(4.93), 4.93), None),
             ('ladder', V(0, -4.8, 0.45), None), ('engine', V(0, 0, 0.7), None)]
    for name, s in (('lamp_left', 1), ('lamp_right', -1)):
        beam = V(s * 0.15, -1, -0.45).normalized()
        marks.append((name, V(s * 1.12, -1.72, 5.35) + beam * 0.03, beam.to_track_quat('-Y', 'Z').to_euler()))
    for name, at_point, rotation in marks:
        ob = bpy.data.objects.new('ship_spot_' + name, None)
        ob.location = at_point
        if rotation is not None:
            ob.rotation_euler = rotation
        ob.empty_display_size = 0.2
        col.objects.link(ob)


def build():
    DETAIL['hd'] = True
    col = collection('ship_a', clear=True)
    make_materials()
    glass = bpy.data.materials['btv_glass'].node_tree
    shader = next(n for n in glass.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Alpha'].default_value = 0.1
    shader.inputs['Roughness'].default_value = 0.03
    # Слабее обычного: на единице с небольшим экраны остаются янтарными, а не выгорают в белое.
    lamp = next(n for n in bpy.data.materials['btv_glow'].node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    lamp.inputs['Emission Strength'].default_value = 1.2
    body = Part('body')
    body.keep = lambda c: abs(c.x) < 1.62 and -1.8 < c.y < 1.3 and 4.75 < c.z < 7.36
    stage_part(body, col)
    cabin_part(body, col)
    porch_part(body)
    body.make(col, 'ship_body_LOD0', cull=True)
    engine_part(col)
    dish_part(col)
    legs(col)
    build_lods(col)
    spots(col)
    DETAIL['hd'] = False
    return report(col)


result = build()
