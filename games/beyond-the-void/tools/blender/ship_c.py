"""Корабль C «Капля»: спускаемый аппарат с несущим корпусом, теплозащита снизу, посадочные двигатели в нишах."""
import os
exec(open(os.path.join(os.path.dirname(__file__), 'scene.py'), encoding='utf-8').read())

ZC = 2.8
# y, полуширина, высота вверх, глубина вниз
SHAPE = [(-6.45, 0.22, 0.14, 0.12), (-6.25, 0.85, 0.52, 0.38), (-5.75, 1.42, 0.92, 0.62), (-4.8, 1.98, 1.38, 0.84),
         (-3.4, 2.34, 1.74, 0.97), (-1.7, 2.45, 1.9, 1.02), (0.2, 2.33, 1.8, 1.02), (2.0, 2.0, 1.55, 0.95),
         (3.8, 1.55, 1.22, 0.8), (5.2, 1.15, 0.95, 0.66), (6.2, 0.9, 0.76, 0.55)]
BAYS_Y = ((-2.85, -1.75), (1.0, 2.1))
BAYS_T = ((228.0, 260.0), (280.0, 312.0))
ENGINES = [(x, (a + b) / 2) for x in (-1.2, 1.2) for a, b in BAYS_Y]
# Развёртка теплозащиты: метров вдоль, начало, метров поперёк.
TILE_MAP = (12.65, -6.45, 8.0, ENGINES)


def at(y):
    """Размеры сечения в точке y: гладкая кривая (Катмулл - Ром) по опорным сечениям."""
    k = 0
    while k < len(SHAPE) - 2 and y > SHAPE[k + 1][0]:
        k += 1
    p = [SHAPE[max(k - 1, 0)], SHAPE[k], SHAPE[k + 1], SHAPE[min(k + 2, len(SHAPE) - 1)]]
    h = p[2][0] - p[1][0]
    t = min(max((y - p[1][0]) / h, 0), 1)
    out = []
    for i in (1, 2, 3):
        m1 = (p[2][i] - p[0][i]) / (p[2][0] - p[0][0]) * h
        m2 = (p[3][i] - p[1][i]) / (p[3][0] - p[1][0]) * h
        t2, t3 = t * t, t * t * t
        out.append((2 * t3 - 3 * t2 + 1) * p[1][i] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p[2][i]
                   + (t3 - t2) * m2)
    return out


def point(y, deg):
    """Точка обшивки: deg вокруг оси (0 это борт +X, 90 верх, 270 киль)."""
    w, up, down = at(y)
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    if s >= 0:
        return V(w * c, y, ZC + up * s)
    return V(w * math.copysign(abs(c) ** 0.8, c), y, ZC - down * abs(s) ** 0.6)


def outward(p):
    return p - V(0, p.y, ZC)


SKIN = Skin(point, outward, (0.02, 0.4))


def tile_uv(y, deg):
    d = (deg - 270 + 180) % 360 - 180
    return (math.radians(d) * 1.6 / TILE_MAP[2] + 0.5, (y - TILE_MAP[1]) / TILE_MAP[0])


def place(y0, deg, flip=False, per=1.9):
    """place() для меток: u вдоль борта вправо для зрителя, v вверх."""
    s = -1 if flip else 1

    def f(u, v):
        y, d = y0 + u * s, deg + s * math.degrees(v / per)
        return SKIN.fn(y, d), SKIN.n(y, d)

    return f


def hull_part(col):
    hull = Part('hull')
    glass = [(-5.05, -4.12, 46, 70), (-5.05, -4.12, 77, 103), (-5.05, -4.12, 110, 134)]
    sides = [(-4.3, -3.82, 20, 36), (-4.3, -3.82, 144, 160)]
    door = (-2.55, -1.35, 5.0, 42.0)
    ys = sorted(set([s[0] for s in SHAPE] + [-6.35, -6.05, -5.4, -4.45, -3.9, -2.9, -1.0, -0.4, 0.85, 1.45, 2.6, 3.2,
                                             4.5, 5.7]))
    bays = [(a, b, c, d) for a, b in BAYS_Y for c, d in BAYS_T]
    # Все куски обшивки режутся по общим линиям, иначе на стыках остаются щели.
    ys = sorted(set(ys + [v for h in glass + sides + [door] + bays for v in h[:2]]))
    upper = sorted(set([i * 7.5 for i in range(25)] + [v for h in glass + sides + [door] for v in h[2:]]))
    lower = sorted(set([180 + i * 7.5 for i in range(25)] + [v for h in bays for v in h[2:]]))
    SKIN.grid(hull, [y for y in ys if y >= -5.75], upper, 'white', glass + sides + [door])
    SKIN.grid(hull, ys, lower, 'tile', bays, uv=tile_uv)
    # Носовой колпак: развёртка спереди, иначе плитки сходятся веером.
    nose_uv = lambda y, d: (point(y, d).x / TILE_MAP[2] + 0.5, (point(y, d).z - ZC + 1.0) / TILE_MAP[0])
    SKIN.grid(hull, [y for y in ys if y <= -5.75], upper, 'tile', uv=nose_uv)
    for y, way in ((ys[0], -1), (ys[-1], 1)):
        hull.add([point(y, d) for d in range(0, 360, 10)], [list(range(36))], 'tile' if way < 0 else 'deck', False,
                 False, lambda c, w=way: V(0, w, 0))
    # Кромка теплозащиты: накладной пояс с крепежом.
    for side, deg in ((1, 0.0), (-1, 180.0)):
        ys2 = [y for y in ys if y >= -5.75]
        path = [point(y, deg) for y in ys2]
        ns = [SKIN.n(y, deg + side * 0.5) for y in ys2]
        hull.sweep(path, ns, [(-0.075, 0.0), (-0.055, 0.045), (0.055, 0.045), (0.075, 0.0)], 'metal', False)
        pts = [-5.4 + 0.45 * i for i in range(26)]
        hull.bolts([point(y, deg) + SKIN.n(y, deg + side * 0.5) * 0.04 for y in pts],
                   [SKIN.n(y, deg + side * 0.5) for y in pts], 0.026, 'dark')
    # Швы панелей: тонкие накладки с заклёпками.
    for y in (-3.4, 0.2, 3.8):
        degs = [i * 7.5 for i in range(25)]
        hull.sweep([point(y, d) for d in degs], [SKIN.n(y, d) for d in degs],
                   [(-0.04, 0.0), (-0.028, 0.018), (0.028, 0.018), (0.04, 0.0)], 'metal', False)
        hull.bolts([SKIN.at(y + 0.09, d, 0.004) for d in range(8, 180, 12)],
                   [SKIN.n(y + 0.09, d) for d in range(8, 180, 12)], 0.02, 'metal')
    # Окна.
    for s0, s1, t0, t1 in glass:
        window(hull, SKIN, [(s0, t0), (s1, t0), (s1, t1), (s0, t1)], 'metal', 0.07, 0.13, 0.16)
    for s0, s1, t0, t1 in sides:
        window(hull, SKIN, [(s0, t0), (s1, t0), (s1, t1), (s0, t1)], 'metal', 0.055, 0.12, 0.16)
    hatch(col, hull, SKIN, door, 'hatch', hinge_hi=True, room=0.7)
    # Внутренняя обшивка кабины.
    inner_ys = [-5.6, -5.4, -5.05, -4.8, -4.45, -4.12, -3.82, -3.45]
    SKIN.grid(hull, inner_ys, [i * 10 for i in range(19)], 'deck', glass + sides, off=-0.13, inward=True)
    for y, way in ((-5.6, 1), (-3.45, -1)):
        hull.add([SKIN.at(y, d, -0.12) for d in range(0, 181, 15)], [list(range(13))], 'deck', False, False,
                 lambda c, w=way: V(0, w, 0))
    hull.box((0, -4.525, ZC + 0.18), (2.6, 2.17, 0.07), 'deck', bevel=0.02)
    cockpit(hull, (0, -4.22, ZC + 0.22), (0, -1, 0), 0.76)
    # Метки: пояса, номер, стрелка, штриховка.
    for flip, deg in ((False, 1), (True, 179)):
        sgn = -1 if flip else 1
        number(hull, place(0.9 if flip else -0.35, deg + sgn * 16, flip), '03', 0.6)
        hazard(hull, place(-1.35 if flip else -2.55, deg + sgn * 3, flip), 0, 1.2, 0, 0.1, 0.12)
    arrow(hull, place(-3.25, 17), 0, 0, 0.36, 'orange')
    rect_on(SKIN, 2.3, 2.9, 2, 178, hull, 'orange', 0.018, 2, 24)
    rect_on(SKIN, -5.7, -5.4, 40, 140, hull, 'orange', 0.018, 2, 14)
    # Лючки обслуживания.
    for rect in ((-0.9, -0.1, 55, 76), (0.7, 1.5, 100, 122), (1.0, 1.6, 30, 50), (-3.0, -2.75, 75, 105),
                 (3.0, 3.6, 60, 90), (-0.8, -0.2, 140, 165)):
        access_panel(hull, SKIN, rect)
    # Поручни на крыше и у люка.
    for deg in (64, 116):
        a, b = SKIN.at(-2.9, deg), SKIN.at(-1.4, deg)
        handrail(hull, a, b, SKIN.n(-2.15, deg), 0.14)
    handrail(hull, SKIN.at(-2.75, 8), SKIN.at(-2.75, 36), SKIN.n(-2.75, 22), 0.11)
    # Заправка, двигатели ориентации в карманах, фары, огни.
    filler(hull, SKIN.fn(1.95, 45), SKIN.n(1.95, 45), 'orange')
    filler(hull, SKIN.fn(1.95, 135), SKIN.n(1.95, 135), 'red')
    for y, deg in ((-5.25, 14), (-5.25, 166), (4.6, 40), (4.6, 140)):
        p, n = SKIN.fn(y, deg), SKIN.n(y, deg)
        side = n.cross(V(0, 1, 0)).normalized()
        hull.cyl(p - n * 0.06, p + n * 0.035, 0.24, 'metal', seg=24, chamfer=0.015)
        hull.cyl(p + n * 0.03, p + n * 0.05, 0.19, 'dark', seg=20)
        for d in (side * 0.075 + V(0, 0.06, 0), -side * 0.075 + V(0, 0.06, 0), V(0, -0.09, 0)):
            q = p + d - n * d.dot(n) + n * 0.04
            thruster(hull, q, n, 0.11, 0.058)
    for x, y in ((-0.7, -5.0), (0.7, -5.0)):
        z = ZC - at(y)[2] * 0.93
        floodlight(hull, (x, y - 0.1, z - 0.14), (0, -0.55, -1), 0.13, (x, y + 0.05, z + 0.08))
    # Ниши посадочных двигателей.
    for a, b in BAYS_Y:
        for c, d in BAYS_T:
            poly = [(a, c), (b, c), (b, d), (a, d)]
            reveal(hull, SKIN, poly, 0.5, 'deck')
            fill(hull, SKIN, poly, 'dark', -0.5, divide=4)
            path, ns = SKIN.outline(poly)
            hull.sweep(path, ns, [(-0.07, -0.008), (-0.055, 0.03), (0.01, 0.03), (0.022, -0.008)], 'metal')
            pts, pn = SKIN.outline(poly, 0.22)
            mid = sum(pts, Vector()) / len(pts)
            hull.bolts([p + n * 0.03 + (p - mid).normalized() * 0.035 for p, n in zip(pts, pn)], pn, 0.022, 'dark')
    # Антенна-перо и стыковочный узел сверху.
    top = point(-0.9, 90).z
    hull.lathe((0, -0.9, top - 0.16), Z, [(0, 0.68), (0.18, 0.66), (0.2, 0.58), (0.3, 0.58), (0.32, 0.64),
                                          (0.38, 0.64)], 'metal', 48)
    hull.ring((0, -0.9, top + 0.23), Z, 0.48, 0.05, 'dark', 40, 8)
    hull.cyl((0, -0.9, top + 0.16), (0, -0.9, top + 0.22), 0.38, 'deck', seg=36, chamfer=0.015)
    hull.bolt_circle((0, -0.9, top + 0.22), Z, 0.57, 18, 0.022, 'dark')
    base = point(3.4, 90).z
    for x, h in ((-0.3, 0.75), (0.3, 0.55)):
        hull.pipe([(x, 3.4, base - 0.1), (x, 3.4 + h * 0.35, base + h)], 0.018, 'metal', 0.02, 6)
        hull.cyl((x, 3.4, base - 0.1), (x, 3.43, base + 0.06), 0.06, 'dark', seg=12)
    hull.make(col)

    d = Part('dish', (0, 1.15, point(1.15, 90).z + 0.28))
    base = V(0, 1.15, point(1.15, 90).z + 0.28)
    axis = V(0.2, -0.45, 0.87).normalized()
    dish(d, base + axis * 0.18, axis, 0.48)
    d.make(col)
    m = Part('dish_mast')
    m.cyl(base - V(0, 0, 0.36), base - V(0, 0, 0.2), 0.16, 'dark', seg=20, chamfer=0.02)
    m.pipe([base - V(0, 0, 0.25), base], 0.05, 'metal', 0.02, 10)
    m.make(col)


def bay_parts(col):
    """Двигатели в нишах и открытые створки на петлях с приводами."""
    n_ship = 0
    for a, b in BAYS_Y:
        for c, d in BAYS_T:
            x_side = 'left' if c < 270 else 'right'
            tag = 'front' if a < 0 else 'rear'
            y, deg = (a + b) / 2, (c + d) / 2
            p = SKIN.fn(y, deg)
            ceiling = p.z + 0.44
            e = Part(f'engine_{tag}_{x_side}', (p.x, y, ceiling - 0.25))
            nozzle(e, (p.x, y, ceiling - 0.22), (0, 0, -1), 0.62, 0.42, 22, 8, False)
            e.cyl((p.x, y, ceiling - 0.2), (p.x, y, ceiling + 0.06), 0.2, 'metal', seg=16)
            for k in (-1, 1):
                e.pipe([(p.x + k * 0.12, y + 0.1, ceiling - 0.15), (p.x + k * 0.25, y + 0.3, ceiling - 0.05),
                        (p.x + k * 0.25, y + 0.4, ceiling + 0.05)], 0.035, 'metal', 0.08)
            e.make(col)
            for edge, other in ((c, d), (d, c)):
                ys = [a + 0.03 + (b - a - 0.06) * i / 3 for i in range(4)]
                hinge = [SKIN.at(q, edge, 0.02) for q in ys]
                mid_n = SKIN.n(y, edge)
                chord = SKIN.fn(y, other) - SKIN.fn(y, edge)
                width = chord.length * 0.46
                out_dir = (-chord).normalized()
                swing = (mid_n * 0.5 + out_dir * 0.87).normalized()
                face = out_dir - swing * out_dir.dot(swing)
                face.normalize()
                pivot = (hinge[0] + hinge[-1]) / 2
                door = Part(f'door_{tag}_{x_side}_{int(edge)}', pivot)
                quad = [hinge[0] + swing * 0.04, hinge[-1] + swing * 0.04, hinge[-1] + swing * width,
                        hinge[0] + swing * width]
                door.hull([q + face * k for q in quad for k in (0.0, 0.035)], 'deck', 0.01, 1)
                outer = [q + face * 0.037 for q in quad]
                uvs = [[tile_uv(a, edge), tile_uv(b, edge), tile_uv(b, (edge + other) / 2), tile_uv(a, (edge + other) / 2)]]
                door.add(outer, [[0, 1, 2, 3]], 'tile', False, False, lambda _: face, uvs)
                for k in (0.3, 0.75):
                    door.pipe([hinge[0] + swing * width * k - face * 0.015, hinge[-1] + swing * width * k - face * 0.015],
                              0.018, 'metal', 0.02, 6)
                for q in (0.15, 0.85):
                    h = hinge[0].lerp(hinge[-1], q)
                    door.cyl(h - V(0, 0.08, 0), h + V(0, 0.08, 0), 0.045, 'metal', seg=12)
                inside = SKIN.at(y, edge, -0.3) + (-out_dir) * 0.12
                strut(door, inside, pivot + swing * width * 0.6 - face * 0.03, 0.026)
                door.make(col)


def aft_part(col):
    base = Part('aft_plate')
    base.ring((0, 6.21, ZC + 0.1), (0, 1, 0), 0.68, 0.05, 'metal', 36, 6)
    base.bolt_circle((0, 6.2, ZC + 0.1), (0, 1, 0), 0.78, 20, 0.028, 'metal')
    for x, z, r in ((0, ZC + 0.28, 0.36), (-0.4, ZC - 0.2, 0.28), (0.4, ZC - 0.2, 0.28)):
        base.cyl((x, 6.15, z), (x, 6.33, z), r * 0.6, 'metal', seg=20, chamfer=0.015)
    base.make(col)
    for i, (x, z, r) in enumerate(((0, ZC + 0.28, 0.36), (-0.4, ZC - 0.2, 0.28), (0.4, ZC - 0.2, 0.28))):
        e = Part(f'engine_aft_{i + 1}', (x, 6.32, z))
        nozzle(e, (x, 6.34, z), (0, 1, 0), r * 1.6, r, 26, 8, False)
        e.make(col)


def shields(col):
    """Два складных щитка-радиатора из двух звеньев: шарниры, трубки, приводы."""
    for s, hand in ((1, 'right'), (-1, 'left')):
        root = [V(s * (at(2.15)[0] - 0.02), 2.15, ZC - 0.06), V(s * (at(4.8)[0] - 0.02), 4.8, ZC - 0.06)]
        fold = [V(s * 2.95, 2.35, ZC + 0.36), V(s * 2.55, 4.85, ZC + 0.36)]
        tip = [V(s * 3.85, 2.6, ZC + 0.92), V(s * 3.65, 4.95, ZC + 0.92)]
        part = Part(f'shield_{hand}', (root[0] + root[1]) / 2)
        for (a0, a1), (b0, b1) in ((root, fold), (fold, tip)):
            d0, d1 = (b0 - a0).normalized(), (b1 - a1).normalized()
            q = [a0 + d0 * 0.11, a1 + d1 * 0.11, b1 - d1 * 0.11, b0 - d0 * 0.11]
            n = (q[1] - q[0]).cross(q[3] - q[0]).normalized()
            if n.z < 0:
                n.negate()
            part.hull([p + n * k for p in q for k in (0.0, 0.05)], 'white', 0.012, 1)
            part.hull([p + n * k for p in q for k in (-0.075, -0.002)], 'deck', 0.012, 1)
            for i in range(7):
                t = 0.07 + i * 0.143
                part.cyl(q[0].lerp(q[1], t) + n * 0.068, q[3].lerp(q[2], t) + n * 0.068, 0.028, 'metal', seg=5)
            for u, v in ((q[0], q[1]), (q[3], q[2])):
                part.cyl(u + n * 0.075, v + n * 0.075, 0.05, 'metal', seg=10)
            part.sweep([p + n * 0.05 for p in q], [n] * 4, [(-0.05, -0.01), (-0.04, 0.02), (0.01, 0.02), (0.02, -0.01)],
                       'metal', True, False)
            for t in (0.2, 0.5, 0.8):
                part.cyl(q[0].lerp(q[1], t) - n * 0.085, q[3].lerp(q[2], t) - n * 0.085, 0.035, 'metal', seg=6)
            for u, v in ((q[0], q[1]), (q[3], q[2]), (q[0], q[3]), (q[1], q[2])):
                part.cyl(u - n * 0.085, v - n * 0.085, 0.03, 'metal', seg=6)
            o0, o1 = q[0].lerp(q[3], 0.72), q[1].lerp(q[2], 0.72)
            part.add([o0 + n * 0.1, o1 + n * 0.1, o1.lerp(q[2], 0.6) + n * 0.1, o0.lerp(q[3], 0.6) + n * 0.1],
                     [[0, 1, 2, 3]], 'orange', False, False, lambda _, n=n: n)
        for h0, h1 in (root, fold):
            axis = (h1 - h0).normalized()
            part.cyl(h0, h1, 0.055, 'dark', seg=10)
            for t in (0.06, 0.36, 0.66, 0.94):
                c = h0.lerp(h1, t)
                part.cyl(c - axis * 0.16, c + axis * 0.16, 0.11, 'metal', seg=16, chamfer=0.02)
                part.cyl(c - axis * 0.2, c - axis * 0.16, 0.07, 'dark', seg=12)
        for t in (0.22, 0.78):
            y = 2.15 + 2.65 * t
            foot = point(y, 340 if s > 0 else 200)
            end = root[0].lerp(root[1], t).lerp(fold[0].lerp(fold[1], t), 0.78) - V(0, 0, 0.1)
            knee = foot.lerp(end, 0.55)
            part.cyl(foot, knee, 0.075, 'white', seg=14)
            part.cyl(knee, end, 0.04, 'metal', seg=10)
            part.cyl(knee - (end - foot).normalized() * 0.06, knee, 0.09, 'dark', seg=14)
            clevis(part, foot, (0, 1, 0), 0.08)
            clevis(part, end, (0, 1, 0), 0.06)
            end2 = fold[0].lerp(fold[1], t).lerp(tip[0].lerp(tip[1], t), 0.55) - V(0, 0, 0.09)
            strut(part, end + V(0, 0.1, 0.02), end2, 0.035)
        nav_light(part, tip[0].lerp(tip[1], 0.04) + V(0, 0, 0.08), (0, -0.3, 1), 'green' if s > 0 else 'red')
        part.make(col)


def ladder(col):
    way = Part('ladder')
    y = -1.95
    sill = point(y, 3.5) + V(0.34, 0, 0)
    for dy in (-0.62, 0.62):
        way.box(sill + V(0, dy, 0), (0.74, 0.06, 0.1), 'metal', bevel=0.012)
    for i in range(7):
        way.box(sill + V(-0.28 + i * 0.095, 0, 0.02), (0.04, 1.2, 0.03), 'deck', bevel=0.006)
    way.box(sill + V(0.36, 0, 0), (0.06, 1.3, 0.1), 'metal', bevel=0.012)
    hazard(way, flat(sill + V(0.393, -0.65, -0.045), (0, 1, 0), Z), 0, 1.3, 0, 0.085, 0.1)
    for s in (-0.62, 0.62):
        way.pipe([sill + V(0.32, s, 0), sill + V(0.32, s, 1.0), sill + V(-0.2, s, 1.0)], 0.032, 'yellow', 0.12)
        way.pipe([sill + V(0.32, s, 0.52), sill + V(-0.24, s, 0.52)], 0.022, 'metal', 0.02, 6)
        strut(way, sill + V(0.2, s, -0.06), point(y + s, 345) + V(0.02, 0, 0), 0.04)
    top, bot = sill + V(0.39, 0, 0.02), V(sill.x + 1.25, y, 0.05)
    for s in (-0.36, 0.36):
        way.pipe([top + V(0, s, 0), bot + V(0, s, 0)], 0.034, 'metal', 0.02, 10)
        way.sphere(bot + V(0, s, 0), 0.055, 'dark', 12, 8)
    for i in range(1, 9):
        p = bot.lerp(top, (i - 0.45) / 8)
        way.box(p, (0.12, 0.72, 0.028), 'metal', bevel=0.008)
        way.box(p + V(0.045, 0, 0.018), (0.02, 0.64, 0.012), 'dark', bevel=0)
    way.make(col)


def legs(col):
    for name, root, foot in (('leg_nose', V(0, -3.9, 2.15), V(0, -4.75, 0.32)),
                             ('leg_right', V(1.35, 2.75, 2.25), V(2.85, 3.35, 0.32)),
                             ('leg_left', V(-1.35, 2.75, 2.25), V(-2.85, 3.35, 0.32))):
        d = (foot - root).normalized()
        leg = Part(name, root)
        shock_leg(leg, root, foot, 0.18, 'white', 0.55)
        out = V(d.x, d.y, 0).normalized()
        side = V(-out.y, out.x, 0)
        knee = root.lerp(foot, 0.5)
        leg.ring(knee, d, 0.22, 0.05, 'metal', 28, 6)
        for s in (1, -1):
            anchor = V(root.x, root.y, 1.95) - out * 0.55 + side * s * 0.45
            strut(leg, anchor, knee + side * s * 0.16, 0.055)
        # Манжета там, где стойка выходит из корпуса.
        boss = root.lerp(foot, 0.2)
        leg.cyl(boss - d * 0.1, boss + d * 0.04, 0.29, 'deck', seg=28, chamfer=0.02)
        leg.bolt_circle(boss + d * 0.04, d, 0.24, 10, 0.022, 'metal')
        pad(leg, (foot.x, foot.y, 0), 0.56)
        leg.make(col)


def build():
    col = collection('ship_c', clear=True)
    make_materials(TILE_MAP)
    hull_part(col)
    bay_parts(col)
    aft_part(col)
    shields(col)
    ladder(col)
    legs(col)
    return report(col)


result = build()
