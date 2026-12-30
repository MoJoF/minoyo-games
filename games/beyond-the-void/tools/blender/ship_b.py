"""Корабль B «Ферма»: горизонтальный грузовой аппарат."""
import os
exec(open(os.path.join(os.path.dirname(__file__), 'scene.py'), encoding='utf-8').read())

ZC = 3.3        # высота оси
NOSE = -8.1     # начало капсулы по Y
PROFILE = [(0, 0.55), (0.05, 0.69), (0.16, 0.83), (0.9, 1.31), (1.38, 1.63), (1.55, 1.71), (1.75, 1.72),
           (3.85, 1.72), (4.02, 1.70), (4.45, 1.42)]
XS, ZS = 1.05, (ZC - 0.85, ZC + 0.85)
YS = [-3.7 + i * 1.445 for i in range(8)]
TANKS = (-2.05, 0.75, 3.55)


def radius(h):
    for (a, ra), (b, rb) in zip(PROFILE, PROFILE[1:]):
        if h <= b:
            return ra + (rb - ra) * (h - a) / (b - a)
    return PROFILE[-1][1]


def point(h, deg, off=0.0):
    """Точка капсулы: h от носа, deg вокруг оси (0 это борт +X, 90 верх)."""
    a, r = math.radians(deg), radius(h) + off
    return V(r * math.cos(a), NOSE + h, ZC + r * math.sin(a))


def axis_out(p):
    return p - V(0, p.y, ZC)


SKIN = Skin(point, axis_out, (0.01, 0.5))


def around(y, r, deg):
    a = math.radians(deg)
    return V(r * math.cos(a), y, ZC + r * math.sin(a))


def place(h0, deg, flip=False):
    """place() для меток на капсуле: u вдоль борта (вправо для зрителя), v вверх."""
    s = -1 if flip else 1

    def f(u, v):
        h, d = h0 + u * s, deg + s * math.degrees(v / 1.72)
        return SKIN.fn(h, d), SKIN.n(h, d)

    return f


def capsule(col):
    cab = Part('capsule')
    glass = [(0.52, 1.34, 41, 70), (0.52, 1.34, 76, 104), (0.52, 1.34, 110, 139)]
    door = (2.15, 3.3, -23.0, 27.0)
    holes = glass + [door]
    hs = sorted(set([h for h, _ in PROFILE] + [0.35, 0.65, 1.15, 2.4, 2.8, 3.2, 3.55, 4.25]))
    ts = [-30 + 7.5 * i for i in range(49)]
    SKIN.grid(cab, hs, ts, 'white', holes)
    SKIN.grid(cab, [h for h in hs if h >= 0.35], ts[::2] + [], 'deck', holes, off=-0.11, inward=True)
    for h, inward in ((0.35, False), (4.45, True)):
        r = radius(h) - 0.1
        cab.add(circle(V(0, NOSE + h, ZC), V(1, 0, 0), V(0, 0, 1), r, 32), [list(range(32))], 'deck', False, False,
                lambda c, d=(1 if not inward else -1): V(0, d, 0))
    cab.add(circle(V(0, NOSE + 4.45, ZC), V(1, 0, 0), V(0, 0, 1), 1.42, 48), [list(range(48))], 'metal', False,
            False, lambda c: V(0, 1, 0))
    for s0, s1, t0, t1 in glass:
        window(cab, SKIN, [(s0, t0), (s1, t0), (s1, t1), (s0, t1)], 'metal', 0.07, 0.12, 0.15)
    hatch(col, cab, SKIN, door, 'hatch', hinge_hi=True, room=0.55)
    cab.box((0, NOSE + 2.4, ZC - 0.28), (2.3, 2.6, 0.08), 'deck', bevel=0.02)
    cockpit(cab, (0, -6.15, ZC - 0.22), (0, -1, 0))
    # Стыки отсеков: бандажи на болтах.
    for h in (1.6, 4.0):
        r = radius(h)
        cab.ring((0, NOSE + h, ZC), (0, 1, 0), r + 0.005, 0.045, 'metal', 36, 3)
        cab.bolts([around(NOSE + h + 0.09, r + 0.0, a) for a in range(0, 360, 18)],
                  [axis_out(around(0, r, a)) for a in range(0, 360, 18)], 0.026, 'metal')
    # Стыковочный узел на носу.
    cab.lathe((0, NOSE + 0.04, ZC), (0, -1, 0), [(0, 0.56), (0.05, 0.56), (0.07, 0.48), (0.18, 0.48), (0.2, 0.53),
                                                 (0.25, 0.53)], 'metal', 48)
    cab.ring((0, NOSE - 0.22, ZC), (0, 1, 0), 0.4, 0.045, 'rubber', 40, 6)
    cab.cyl((0, NOSE - 0.2, ZC), (0, NOSE - 0.23, ZC), 0.34, 'dark', seg=24)
    cab.bolt_circle((0, NOSE - 0.21, ZC), (0, -1, 0), 0.47, 16, 0.02, 'dark')
    for a in (90, 210, 330):
        cab.box(around(NOSE - 0.25, 0.42, a), (0.09, 0.1, 0.09), 'metal', bevel=0.02)
    # Лючки, горловины, поручни.
    for rect in ((2.95, 3.7, 190, 220), (2.9, 3.6, 60, 82)):
        access_panel(cab, SKIN, rect)
    c, n = point(3.2, 160), SKIN.n(3.2, 160)
    cab.cyl(c - n * 0.05, c + n * 0.03, 0.27, 'dark', seg=32)
    cab.ring(c + n * 0.04, n, 0.29, 0.05, 'metal', 32, 8)
    cab.cyl(c + n * 0.035, c + n * 0.045, 0.24, 'glass', seg=32)
    cab.bolt_circle(c + n * 0.08, n, 0.295, 10, 0.018, 'dark')
    for deg in (38, 142):
        pts = [point(h, deg) for h in (1.9, 3.75)]
        ns = axis_out(pts[0])
        handrail(cab, pts[0], pts[1], ns, 0.12)
    for deg in (-38, 218):
        cab.pipe([point(h, deg, 0.05) for h in (1.75, 2.6, 3.4, 4.3)], 0.035, 'dark', 0.05, 8)
    for deg in (48, 132, 228, 312):
        p = point(4.12, deg, 0.14)
        side = axis_out(p).normalized()
        dirs = [side, (0, -1, 0)]
        cab.box(point(4.12, deg, 0.0), (0.2, 0.2, 0.2), 'metal', bevel=0.03)
        rcs_block(cab, p, dirs, 0.24)
    for x in (-0.6, 0.6):
        floodlight(cab, (x, NOSE + 1.0, ZC - 1.62), (x * 0.2, -0.8, -0.6), 0.12, (x, NOSE + 1.3, ZC - 1.4))
    cab.box((0, -5.3, ZC - 1.7), (1.1, 1.5, 0.22), 'deck', bevel=0.05)
    for y in (-5.8, -5.4, -5.0):
        cab.box((0, y, ZC - 1.83), (0.8, 0.2, 0.06), 'metal', bevel=0.015)
    nav_light(cab, point(3.0, 0 + 44), SKIN.n(3.0, 44), 'green')
    nav_light(cab, point(3.0, 180 - 44), SKIN.n(3.0, 136), 'red')
    # Номер, штриховка под люком, стрелка к нему.
    for flip, deg in ((False, 6), (True, 174)):
        number(cab, place(3.82 if flip else 3.48, deg - (0 if flip else 0), flip), '02', 0.34)
    hazard(cab, place(2.15, -34), 0, 1.15, 0, 0.14, 0.13)
    arrow(cab, place(1.7, 2), 0, 0, 0.3, 'yellow')
    cab.make(col)

    d = Part('dish', (0, -4.7, ZC + 2.45))
    axis = V(0.2, -0.65, 0.73).normalized()
    dish(d, V(0, -4.7, ZC + 2.45) + axis * 0.22, axis, 0.7)
    d.make(col)
    mast = Part('mast')
    mast.pipe([(0, -4.7, ZC + 1.65), (0, -4.7, ZC + 2.45)], 0.06, 'metal', 0.02, 12)
    mast.cyl((0, -4.7, ZC + 1.66), (0, -4.7, ZC + 1.82), 0.17, 'dark', seg=20, chamfer=0.02)
    for x, y in ((0.3, -4.5), (-0.3, -4.5), (0, -5.05)):
        strut(mast, (x, y, ZC + 1.66), (0, -4.7, ZC + 2.1), 0.022, False)
    mast.pipe([(0.07, -4.7, ZC + 2.4), (0.12, -4.62, ZC + 1.9), (0.3, -4.3, ZC + 1.69)], 0.025, 'rubber', 0.1, 6)
    mast.pipe([(-0.5, -5.2, ZC + 1.66), (-0.5, -5.2, ZC + 2.75)], 0.018, 'metal', 0.02, 6)
    mast.sphere((-0.5, -5.2, ZC + 2.75), 0.045, 'red', 10, 6)
    mast.make(col)


def ladder(col):
    way = Part('ladder')
    sill = V(2.05, NOSE + 2.72, ZC - 0.82)
    for y in (-0.55, 0.55):
        way.box(sill + V(0, y, -0.05), (0.78, 0.06, 0.1), 'metal', bevel=0.012)
    for i in range(7):
        way.box(sill + V(-0.3 + i * 0.1, 0, -0.02), (0.04, 1.05, 0.03), 'deck', bevel=0.006)
    way.box(sill + V(0.38, 0, -0.05), (0.06, 1.15, 0.1), 'metal', bevel=0.012)
    hazard(way, flat(sill + V(0.413, -0.57, -0.095), (0, 1, 0), Z), 0, 1.14, 0, 0.085, 0.1)
    for s in (-0.55, 0.55):
        strut(way, sill + V(-0.35, s, -0.1), (1.3, sill.y + s, ZC - 1.25), 0.042)
        way.pipe([sill + V(0.34, s, -0.05), sill + V(0.34, s, 1.0), sill + V(-0.28, s, 1.0)], 0.032, 'yellow', 0.12)
        way.pipe([sill + V(0.34, s, 0.52), sill + V(-0.3, s, 0.52)], 0.022, 'metal', 0.02, 6)
    top, bot = sill + V(0.4, 0, -0.02), V(3.15, sill.y, 0.05)
    for s in (-0.35, 0.35):
        way.pipe([top + V(0, s, 0), bot + V(0, s, 0)], 0.034, 'metal', 0.02, 10)
        way.sphere(bot + V(0, s, 0), 0.055, 'dark', 12, 8)
    for i in range(1, 8):
        p = bot.lerp(top, (i - 0.45) / 7)
        way.box(p, (0.12, 0.7, 0.028), 'metal', bevel=0.008)
        way.box(p + V(0.045, 0, 0.018), (0.02, 0.62, 0.012), 'dark', bevel=0)
    way.make(col)


def truss(col):
    frame = Part('truss')
    for x in (-XS, XS):
        for z in ZS:
            frame.cyl((x, YS[0] - 0.1, z), (x, YS[-1] + 0.1, z), 0.085, 'metal', seg=12)
    for i, y in enumerate(YS):
        loop = [(-XS, y, ZS[0]), (XS, y, ZS[0]), (XS, y, ZS[1]), (-XS, y, ZS[1])]
        for a, b in zip(loop, loop[1:] + loop[:1]):
            frame.cyl(a, b, 0.052, 'metal', seg=8)
        for x in (-XS, XS):
            for z in ZS:
                # Узел: муфта на поясе и косынка.
                frame.cyl((x, y - 0.11, z), (x, y + 0.11, z), 0.115, 'dark', seg=6)
                dz = 1 if z < ZC else -1
                frame.add([(x, y, z), (x, y + 0.26, z), (x, y, z + 0.26 * dz), (x, y - 0.26, z)], [[0, 1, 2], [0, 2, 3]],
                          'metal', False, False, lambda c, x=x: V(x, 0, 0))
                frame.add([(x * 0.985, y, z), (x * 0.985, y + 0.26, z), (x * 0.985, y, z + 0.26 * dz),
                           (x * 0.985, y - 0.26, z)], [[0, 1, 2], [0, 2, 3]], 'metal', False, False,
                          lambda c, x=x: V(-x, 0, 0))
        if i < len(YS) - 1:
            a, b = (ZS if i % 2 else ZS[::-1])
            for x in (-XS, XS):
                frame.cyl((x, y, a), (x, YS[i + 1], b), 0.038, 'metal', seg=6)
            frame.cyl((-XS if i % 2 else XS, y, ZS[0]), (XS if i % 2 else -XS, YS[i + 1], ZS[0]), 0.038, 'metal', seg=6)
    frame.lathe((0, -3.72, ZC), (0, 1, 0), [(0, 1.45), (0.04, 1.47), (0.2, 1.3)], 'dark', 48)
    frame.bolt_circle((0, -3.52, ZC), (0, 1, 0), 1.18, 24, 0.028, 'metal')
    # Магистрали вдоль фермы с хомутами и вентилями.
    for x, z, r, mat, clamp in ((0.82, -0.98, 0.07, 'metal', 0.6), (0.62, -0.99, 0.04, 'dark', 0.6),
                                (-0.82, -0.98, 0.055, 'rubber', 0.6), (-0.75, 0.98, 0.06, 'metal', 0.6),
                                (0.75, 0.98, 0.035, 'orange', 0.0)):
        frame.pipe([(x * 0.8, -3.6, ZC + z * 0.7), (x, -3.2, ZC + z), (x, 6.0, ZC + z), (x * 0.7, 6.4, ZC + z * 0.7)],
                   r, mat, 0.25, 8, clamp * 1.6, 'deck')
    for y in (-0.65, 2.15):
        p = V(0.82, y, ZC - 0.98)
        frame.cyl(p - V(0, 0.13, 0), p + V(0, 0.13, 0), 0.11, 'deck', seg=16)
        frame.cyl(p, p - V(0, 0, 0.17), 0.028, 'metal', seg=8)
        frame.ring(p - V(0, 0, 0.18), Z, 0.085, 0.016, 'red', 20, 6)
    for y in (-0.65, 2.15, 4.95):
        frame.box((0.0, y, ZS[0] - 0.02), (0.75, 0.7, 0.26), 'white', bevel=0.05)
        frame.box((0.0, y, ZS[0] - 0.17), (0.5, 0.45, 0.05), 'dark', bevel=0.01)
        frame.pipe([(0.35, y, ZS[0] - 0.06), (0.6, y + 0.1, ZS[0] - 0.1), (0.82, y + 0.3, ZC - 0.98)], 0.022, 'rubber', 0.1)
    hazard(frame, flat((XS + 0.088, -3.55, ZS[0] - 0.05), (0, 1, 0), Z), 0, 1.0, 0, 0.1, 0.11)
    frame.make(col)

    tanks = Part('tanks')
    for k, y in enumerate(TANKS):
        c = V(0, y, ZC)
        tanks.foil(c, 1.26, 0.028, 26, 13, 3 + k, (0, 1, 0))
        for dy in (-0.52, 0.52):
            r = math.sqrt(1.27 ** 2 - dy * dy) + 0.012
            tanks.sweep([around(y + dy, r, a) for a in range(0, 360, 18)],
                        [axis_out(around(0, r, a)) for a in range(0, 360, 18)],
                        [(-0.065, 0), (-0.05, 0.025), (0.05, 0.025), (0.065, 0)], 'metal')
            for a in (35, 145, 215, 325):
                p, n = around(y + dy, r + 0.02, a), axis_out(around(0, r, a)).normalized()
                tanks.box(p + n * 0.02, (0.13, 0.19, 0.13), 'dark', bevel=0)
                corner = V(XS if math.cos(math.radians(a)) > 0 else -XS, y + dy * 1.25,
                           ZS[1] if math.sin(math.radians(a)) > 0 else ZS[0])
                strut(tanks, p, corner, 0.038, False)
        tanks.lathe(c + V(0, 0, 1.25), Z, [(0, 0.24), (0.05, 0.24), (0.1, 0.14)], 'metal', 24)
        if k == 1:
            filler(tanks, c + V(0, 0, 1.38), Z, 'orange')
        tanks.pipe([c - V(0, 0, 1.25), c - V(0, 0, 1.38), (0.62, y + 0.45, ZC - 1.25), (0.82, y + 0.8, ZC - 0.98)],
                   0.045, 'metal', 0.14)
    for x in (-0.55, 0.55):
        c = V(x, 5.55, ZC + 0.25)
        tanks.sphere(c, 0.5, 'white', 18, 10)
        tanks.ring(c, (0, 1, 0), 0.515, 0.028, 'metal', 28, 4)
        tanks.ring(c, Z, 0.515, 0.028, 'metal', 28, 4)
        strut(tanks, c - V(0, 0, 0.5), (x * 1.9, 5.55, ZS[0]), 0.035, False)
        tanks.pipe([c + V(0, 0, 0.49), c + V(0, 0, 0.64), (x * 0.4, 6.2, ZC + 0.85)], 0.03, 'dark', 0.1)
    tanks.make(col)


def aft(col):
    base = Part('aft_block')
    base.box((0, 6.55, ZC), (2.5, 0.4, 2.0), 'white', bevel=0.09)
    base.box((0, 6.8, ZC), (2.1, 0.12, 1.6), 'deck', bevel=0.03)
    base.bolts([V(x * 0.19, 6.87, ZC + z) for x in range(-5, 6) for z in (-0.73, 0.73)], [V(0, 1, 0)] * 22, 0.025, 'metal')
    for x in (-1.256, 1.256):
        side = Skin(lambda y, z, x=x: V(x, y, z), lambda p, x=x: V(x, 0, 0))
        access_panel(base, side, (6.4, 6.7, ZC - 0.6, ZC + 0.1))
    for x, z in ((-0.95, 0.75), (0.95, 0.75)):
        rcs_block(base, (x, 6.62, ZC + z + (0.36 if z > 0 else -0.36)), [(0, 1, 0), (0, 0, 1 if z > 0 else -1),
                                                                        (1 if x > 0 else -1, 0, 0)], 0.22)
    nav_light(base, (0, 6.62, ZC + 1.02), Z, 'ink')
    base.make(col)
    for x, hand in ((-0.62, 'left'), (0.62, 'right')):
        engine = Part(f'engine_aft_{hand}', (x, 7.0, ZC))
        nozzle(engine, (x, 7.18, ZC), (0, 1, 0), 0.92, 0.58, 24, 7, True, 0.03)
        engine.make(col)


def pods(col):
    for tag, y in (('front', -3.0), ('rear', 5.0)):
        for s, hand in ((1, 'right'), (-1, 'left')):
            c = V(s * 2.6, y, ZC)
            pod = Part(f'pod_{tag}_{hand}', c)
            pod.lathe(c, Z, [(-0.6, 0.44), (-0.55, 0.5), (-0.4, 0.58), (-0.36, 0.56), (0.4, 0.56), (0.45, 0.58),
                             (0.6, 0.5), (0.72, 0.36), (0.8, 0.14)], 'white', 22)
            for z, r in ((-0.38, 0.575), (0.43, 0.575)):
                pod.ring(c + V(0, 0, z), Z, r, 0.032, 'metal', 22, 4)
            pod.bolt_circle(c + V(0, 0, 0.72), Z, 0.3, 8, 0.022, 'dark')
            skin = Skin(lambda a, z, c=c: c + V(0.56 * math.cos(a), 0.56 * math.sin(a), z), lambda p, c=c: V(p.x - c.x, p.y - c.y, 0))
            mid = 0.0 if s > 0 else math.pi
            if tag == 'front':
                access_panel(pod, skin, (mid - 1.15, mid - 0.45, -0.22, 0.28))
            hazard(pod, lambda u, v, skin=skin, mid=mid: (skin.fn(mid + 0.3 + u / 0.56, -0.28 + v), skin.n(mid + 0.3 + u / 0.56, -0.28 + v)), 0, 0.6, 0, 0.1, 0.1)
            nozzle(pod, c + V(0, 0, -0.68), (0, 0, -1), 0.62, 0.48, 20, 6, False)
            pod.cyl(c + V(0, 0, -0.72), c + V(0, 0, -0.58), 0.26, 'dark', seg=20)
            for z in (-0.4, 0.4):
                for dy in (-0.45, 0.45):
                    strut(pod, (s * XS, y + dy, ZC + z * 1.8), c + V(-s * 0.45, dy * 0.45, z), 0.06, False)
            strut(pod, (s * XS, y - 0.45, ZS[0]), c + V(-s * 0.45, 0.2, 0.4), 0.035, False)
            pod.pipe([(s * XS * 0.8, y + 0.1, ZC - 0.98), (s * 1.5, y + 0.1, ZC - 0.6), (s * 2.1, y + 0.1, ZC - 0.35)],
                     0.055, 'metal', 0.2)
            nav_light(pod, c + V(s * 0.5, -0.32, 0.45), V(s, -0.6, 0.3), 'green' if s > 0 else 'red')
            pod.make(col)
            hinge = c + V(s * 0.62, 0, -0.12)
            foot = V(s * 4.15, y, 0.32)
            knee = hinge.lerp(foot, 0.5)
            leg = Part(f'leg_{tag}_{hand}', hinge)
            leg.box(hinge - V(s * 0.08, 0, 0), (0.18, 0.4, 0.3), 'metal', bevel=0.04)
            shock_leg(leg, hinge, foot, 0.15, 'white', 0.54)
            for dy in (-0.75, 0.75):
                strut(leg, (s * XS, y + dy, ZS[0]), knee + V(0, dy * 0.2, 0), 0.055)
            strut(leg, (s * XS, y, ZS[0]), hinge - V(s * 0.05, 0, 0.3), 0.045, False)
            pad(leg, (s * 4.15, y, 0), 0.55)
            leg.make(col)


def radiators(col):
    """Две створки на борт: белые панели с трубками теплоносителя, коллекторы и поворотный узел."""
    for s, hand in ((1, 'right'), (-1, 'left')):
        edge = [V(s * 0.9, 0, ZC + 1.35), V(s * 2.6, 0, ZC + 2.55), V(s * 4.75, 0, ZC + 2.8)]
        rad = Part(f'radiator_{hand}', edge[0] + V(0, 1.2, 0))
        for a, b in zip(edge, edge[1:]):
            d = (b - a).normalized()
            n = V(-d.z, 0, d.x) * s
            a2, b2 = a + d * 0.16, b - d * 0.16
            pts = [p + V(0, y, 0) + n * t for p in (a2, b2) for y in (-1.9, 4.3) for t in (-0.025, 0.025)]
            rad.hull(pts, 'white', 0.012, 1)
            for i in range(10):
                y = -1.72 + i * 0.644
                for side in (0.042, -0.042):
                    rad.cyl(a2 - d * 0.04 + V(0, y, 0) + n * side, b2 + d * 0.04 + V(0, y, 0) + n * side, 0.028,
                            'metal', seg=4)
            # Коллекторы по краям створки.
            for p in (a2 - d * 0.05, b2 + d * 0.05):
                rad.cyl(p + V(0, -1.95, 0), p + V(0, 4.35, 0), 0.075, 'metal', seg=14)
                for y in (-1.95, 1.2, 4.35):
                    rad.cyl(p + V(0, y - 0.04, 0), p + V(0, y + 0.04, 0), 0.098, 'dark', seg=14)
        for p in edge[:2]:
            for y in (-1.6, 1.2, 4.0):
                rad.cyl(p + V(0, y - 0.17, 0), p + V(0, y + 0.17, 0), 0.11, 'deck', seg=12)
        for y in (-0.8, 3.0):
            root = edge[0] + V(0, y, 0)
            rad.cyl(root + V(0, -0.24, 0), root + V(0, 0.24, 0), 0.19, 'metal', seg=24, chamfer=0.03)
            rad.bolt_circle(root + V(0, -0.245, 0), (0, -1, 0), 0.13, 8, 0.022, 'dark')
            rad.cyl(root + V(0, -0.3, 0), root + V(0, -0.24, 0), 0.08, 'dark', seg=16)
            strut(rad, (s * XS, y, ZS[1]), root, 0.075)
            mid = (s * XS, y + 0.3, ZS[1])
            end = edge[1] + V(-s * 0.1, y, -0.06)
            knee = Vector(mid).lerp(end, 0.55)
            rad.cyl(mid, knee, 0.065, 'dark', seg=12)
            rad.cyl(knee, end, 0.035, 'metal', seg=10)
        rad.pipe([(s * 0.75, 4.6, ZC + 0.98), (s * 0.8, 4.5, ZC + 1.25), edge[0] + V(0, 4.45, 0.05), edge[0] + V(0, 4.3, 0.1)],
                 0.045, 'rubber', 0.15)
        rad.make(col)


def build():
    col = collection('ship_b', clear=True)
    make_materials()
    capsule(col)
    ladder(col)
    truss(col)
    aft(col)
    pods(col)
    radiators(col)
    return report(col)


result = build()
