"""Детали кораблей: сетка с UV в метрах и узлы, у которых есть назначение.

Подключается из ship_*.py через exec после scene.py и textures.py.
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

TAU = math.tau


def V(*a):
    return Vector(a)


Z = Vector((0, 0, 1))

# hd: чистовая отделка выбранного корабля (плоские головки болтов, больше граней там, где видно,
# без невидимых граней). B и C построены без неё.
DETAIL = {'hd': False}


def basis(axis):
    z = axis.normalized()
    x = z.orthogonal().normalized()
    return x, z.cross(x)


def fine(r, most):
    """Число сегментов по радиусу: мелочи не нужно столько граней, сколько баку."""
    if DETAIL['hd']:
        return max(8, min(max(most, 18), int(9 + r * 40)))
    return max(5, min(most, int(5 + r * 42) if r < 0.075 else int(9 + r * 34)))


def circle(c, x, y, r, n, phase=0.0):
    return [c + (x * math.cos(TAU * i / n + phase) + y * math.sin(TAU * i / n + phase)) * r for i in range(n)]


class Part:
    """Одна деталь корабля: копит вершины, грани и UV, потом становится объектом."""

    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot = name, V(*pivot)
        self.verts, self.faces, self.mats, self.smooth, self.uvs, self.keys = [], [], [], [], [], []

    # ---------------------------------------------------------------- основа
    def add(self, verts, faces, mat, smooth=True, closed=True, out=None, uvs=None):
        """Добавляет кусок. Замкнутому нормали разворачиваются наружу по знаку объёма,
        открытому по направлению out(центр грани). uvs это список UV на каждый угол грани."""
        verts = [Vector(v) for v in verts]
        faces = [list(f) for f in faces]
        uvs = [list(u) for u in uvs] if uvs else None
        flip = []
        if closed:
            mid = sum(verts, Vector()) / len(verts)
            vol = 0.0
            for f in faces:
                for i in range(1, len(f) - 1):
                    vol += (verts[f[0]] - mid).dot((verts[f[i]] - mid).cross(verts[f[i + 1]] - mid))
            if vol < 0:
                flip = range(len(faces))
        elif out is not None:
            for k, f in enumerate(faces):
                c = sum((verts[i] for i in f), Vector()) / len(f)
                n = Vector()
                for i in range(len(f)):
                    n += (verts[f[i]] - c).cross(verts[f[(i + 1) % len(f)]] - c)
                if n.dot(out(c)) < 0:
                    flip.append(k)
        for k in flip:
            faces[k].reverse()
            if uvs:
                uvs[k].reverse()
        slot = 'paint' if mat in SWATCH else mat
        if slot not in self.keys:
            self.keys.append(slot)
        base = len(self.verts)
        self.verts += verts
        for k, f in enumerate(faces):
            self.faces.append([base + i for i in f])
            self.mats.append(self.keys.index(slot))
            self.smooth.append(smooth)
            if mat in SWATCH:
                self.uvs.append([swatch_uv(mat)] * len(f))
            elif uvs:
                self.uvs.append(uvs[k])
            else:
                self.uvs.append(self._box_uv([verts[i] for i in f], TILE.get(mat, 1.0)))

    @staticmethod
    def _box_uv(pts, tile):
        c = sum(pts, Vector()) / len(pts)
        n = Vector()
        for i in range(len(pts)):
            n += (pts[i] - c).cross(pts[(i + 1) % len(pts)] - c)
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        return [(p[a] / tile, p[b] / tile) for p in pts]

    def loft(self, rings, mat, smooth=True, cap0=True, cap1=True, closed=True, out=None):
        """Поверхность по кольцам с равным числом точек; UV идут по дуге и вдоль."""
        n, m = len(rings[0]), len(rings)
        tile = TILE.get(mat, 1.0)

        def around(r):
            s = [0.0]
            for i in range(n):
                s.append(s[-1] + (r[(i + 1) % n] - r[i]).length)
            return s

        wide = max(rings, key=lambda r: around(r)[-1])
        u = around(wide)
        k = max(1, round(u[-1] / tile)) / (u[-1] or 1)
        u = [x * k for x in u]
        v = [0.0]
        for a, b in zip(rings, rings[1:]):
            v.append(v[-1] + sum((b[i] - a[i]).length for i in range(n)) / n / tile)
        verts = [p for r in rings for p in r]
        faces, uvs = [], []
        for j in range(m - 1):
            for i in range(n):
                a, b = j * n + i, j * n + (i + 1) % n
                faces.append([a, b, b + n, a + n])
                uvs.append([(u[i], v[j]), (u[i + 1], v[j]), (u[i + 1], v[j + 1]), (u[i], v[j + 1])])
        for on, j, order in ((cap0, 0, range(n - 1, -1, -1)), (cap1, m - 1, range(n))):
            if on:
                f = [j * n + i for i in order]
                faces.append(f)
                uvs.append(self._box_uv([verts[i] for i in f], tile))
        self.add(verts, faces, mat, smooth, closed, out, uvs)

    def lathe(self, origin, axis, profile, mat, seg=32, smooth=True, cap0=True, cap1=True):
        """Тело вращения: profile это пары (расстояние по оси, радиус)."""
        o, z = Vector(origin), Vector(axis).normalized()
        x, y = basis(z)
        seg = fine(max(r for _, r in profile), seg)
        self.loft([circle(o + z * h, x, y, r, seg) for h, r in profile], mat, smooth, cap0, cap1)

    def cyl(self, p0, p1, r0, mat, r1=None, seg=16, chamfer=0.0):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        r1 = r0 if r1 is None else r1
        c = min(chamfer, d.length / 3, r0 * 0.6, r1 * 0.6) if max(r0, r1) >= 0.12 else 0.0
        prof = [(0, r0 - c), (c, r0), (d.length - c, r1), (d.length, r1 - c)] if c else [(0, r0), (d.length, r1)]
        self.lathe(p0, d, prof, mat, seg)

    def box(self, center, size, mat, rot=None, bevel=0.02, segments=1):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.3), segments=segments,
                            affect='EDGES', profile=0.5)
        self._take(bm, mat, Vector(center), rot, bool(bevel))

    def hull(self, points, mat, bevel=0.0, segments=2):
        """Выпуклый многогранник по точкам, с фаской на кромках."""
        bm = bmesh.new()
        for p in points:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=list(bm.verts))
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=list(bm.verts), edges=list(bm.edges))
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, affect='EDGES', profile=0.5)
        self._take(bm, mat, Vector(), None, bool(bevel))

    def _take(self, bm, mat, at, rot, smooth):
        bm.verts.index_update()
        m = rot.to_matrix() if rot is not None and hasattr(rot, 'to_matrix') else rot
        verts = [(m @ v.co if m is not None else v.co.copy()) + at for v in bm.verts]
        self.add(verts, [[v.index for v in f.verts] for f in bm.faces], mat, smooth)
        bm.free()

    def sphere(self, center, r, mat, seg=20, rings=12, axis=(0, 0, 1)):
        rings = min(rings, fine(r, seg) // 2 + 1)
        prof = [(-r * math.cos(math.pi * j / rings), max(r * math.sin(math.pi * j / rings), r * 0.03))
                for j in range(rings + 1)]
        self.lathe(center, axis, prof, mat, seg)

    def foil(self, center, r, amp=0.022, seg=44, rings=26, seed=1, axis=(0, 0, 1), mat='gold'):
        """Шар в мятой изоляции: складки формой, мелкая мятость картой."""
        c, z = Vector(center), Vector(axis).normalized()
        x, y = basis(z)
        rows = []
        for j in range(rings + 1):
            a = math.pi * j / rings
            row = []
            for i in range(seg):
                b = TAU * i / seg
                d = (x * math.cos(b) + y * math.sin(b)) * max(math.sin(a), 0.03) - z * math.cos(a)
                k = noise.noise(d * 3.1 + V(seed * 7.3, 0, 0)) + 0.6 * noise.noise(d * 8.0 + V(0, seed * 3.1, 0))
                row.append(c + d * (r + amp * k))
            rows.append(row)
        self.loft(rows, mat, True)

    def blanket(self, quad, out, nu=14, nv=12, puff=0.07, seed=1, mat='gold'):
        """Стёганый лист изоляции на четырёхугольнике: края прижаты, между стяжками складки."""
        a, b, c, d = (Vector(p) for p in quad)
        o = Vector(out).normalized()
        w, h = (b - a).length, (d - a).length
        tile = TILE[mat]
        verts, uv = [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                s, t = i / nu, j / nv
                p = a.lerp(b, s).lerp(d.lerp(c, s), t)
                edge = min(s, 1 - s) * w, min(t, 1 - t) * h
                k = min(1, min(edge) / 0.12)
                wr = 0.5 + 0.6 * noise.noise(p * 2.7 + V(seed, 0, 0)) + 0.35 * noise.noise(p * 7.0)
                verts.append(p + o * puff * k * max(0.1, wr))
                uv.append((s * w / tile, t * h / tile))
        faces, uvs = [], []
        for j in range(nv):
            for i in range(nu):
                q = j * (nu + 1) + i
                f = [q, q + 1, q + nu + 2, q + nu + 1]
                faces.append(f)
                uvs.append([uv[k] for k in f])
        self.add(verts, faces, mat, True, False, lambda _: o, uvs)

    def ring(self, center, axis, radius, r, mat, seg=32, sides=8):
        if DETAIL['hd']:
            seg = max(14, min(max(seg, 24), int(14 + radius * 22)))
            sides = 4 if r < 0.032 else 6 if r < 0.05 else 8
        else:
            seg = min(seg, max(10, int(10 + radius * 26)))
            sides = min(sides, 3 if r < 0.05 else 4 if r < 0.075 else 6)
        c, z = Vector(center), Vector(axis).normalized()
        x, y = basis(z)
        rows = []
        for i in range(seg):
            a = TAU * i / seg
            d = x * math.cos(a) + y * math.sin(a)
            rows.append([c + d * (radius + r * math.cos(TAU * k / sides)) + z * r * math.sin(TAU * k / sides)
                         for k in range(sides)])
        verts = [p for row in rows for p in row]
        faces = [[i * sides + k, i * sides + (k + 1) % sides, ((i + 1) % seg) * sides + (k + 1) % sides,
                  ((i + 1) % seg) * sides + k] for i in range(seg) for k in range(sides)]
        self.add(verts, faces, mat, True)

    def sweep(self, path, normals, profile, mat, closed=True, smooth=True):
        """Профиль (вбок, вверх) вдоль пути по поверхности, с усом на углах: ровные рамы и ленты."""
        n = len(path)
        rows = []
        for i in range(n):
            a = path[(i - 1) % n] if closed or i else path[i]
            b = path[(i + 1) % n] if closed or i < n - 1 else path[i]
            t0, t1 = (path[i] - a), (b - path[i])
            t0 = t0.normalized() if t0.length > 1e-7 else t1.normalized()
            t1 = t1.normalized() if t1.length > 1e-7 else t0
            t = (t0 + t1).normalized()
            up = normals[i].normalized()
            side = up.cross(t).normalized()
            up = t.cross(side).normalized()
            miter = 1.0 / max(0.5, t.dot(t1))
            rows.append([path[i] + side * s * miter + up * h for s, h in profile])
        k = len(profile)
        verts = [p for r in rows for p in r]
        faces = []
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            for q in range(k - 1 if DETAIL['hd'] else k):
                faces.append([i * k + q, i * k + (q + 1) % k, j * k + (q + 1) % k, j * k + q])
        if not closed:
            faces += [list(range(k))[::-1], [(n - 1) * k + q for q in range(k)]]
        if DETAIL['hd']:
            # Без нижней грани кусок незамкнут: наружу это от середины своего сечения.
            mids = [sum((self_p for self_p in r), Vector()) / k for r in rows]
            self.add(verts, faces, mat, smooth, False, lambda c: c - min(mids, key=lambda m: (m - c).length_squared))
            return
        self.add(verts, faces, mat, smooth)

    def pipe(self, points, r, mat='metal', bend=0.12, seg=8, clamp=0.0, clamp_mat='dark'):
        """Трубка или жгут с гнутыми углами; clamp это шаг хомутов."""
        steps = (0, 0.5, 1)
        if DETAIL['hd']:
            # Почти прямой трубке (рёбра сопла, поручни) изгиб не нужен, а тонкой хватает пяти граней.
            seg = 5 if seg <= 4 else 6 if r < 0.022 else 8 if r < 0.05 else 10
            steps = (0.5,) if bend <= 0.02 else (0, 0.33, 0.67, 1)
        else:
            seg = min(seg, 6 if r < 0.075 else 8)
        pts = [Vector(p) for p in points]
        path = [pts[0]]
        for i in range(1, len(pts) - 1):
            a, b, c = pts[i - 1], pts[i], pts[i + 1]
            d0, d1 = (a - b), (c - b)
            k = min(bend, d0.length * 0.45, d1.length * 0.45)
            p0, p1 = b + d0.normalized() * k, b + d1.normalized() * k
            for s in steps:
                path.append(p0.lerp(b, s).lerp(b.lerp(p1, s), s))
        path.append(pts[-1])
        path = [p for i, p in enumerate(path) if i == 0 or (p - path[i - 1]).length > 1e-4]
        rows, prev = [], None
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if prev is None:
                x = t.orthogonal().normalized()
            else:
                x = (prev - t * prev.dot(t)).normalized()
            prev = x
            rows.append(circle(p, x, t.cross(x), r, seg))
        self.loft(rows, mat, True)
        if clamp:
            for a, b in zip(pts, pts[1:]):
                d = b - a
                count = int((d.length - 2 * bend) / (clamp * 2.2))
                for i in range(count):
                    c = a + d.normalized() * (bend + clamp * 2.2 * (i + 0.5))
                    self.cyl(c - d.normalized() * 0.025, c + d.normalized() * 0.025, r * 1.45, clamp_mat, seg=6)

    def bolts(self, points, normals, r=0.018, mat='metal'):
        if DETAIL['hd']:
            # Низкая шестигранная головка; мелкие заклёпки живут в карте нормалей обшивки.
            if r < 0.019:
                return
            for p, n in zip(points, normals):
                n = n.normalized()
                x, y = basis(n)
                self.loft([circle(p, x, y, r, 6), circle(p + n * r * 0.38, x, y, r * 0.86, 6)], 'metal', False, False,
                          True, False, lambda c, p=p, n=n: c - p + n * 0.01)
            return
        for p, n in zip(points, normals):
            n = n.normalized()
            x, y = basis(n)
            self.loft([circle(p, x, y, r, 3), circle(p + n * r * 0.8, x, y, r * 0.8, 3)], mat, False, False, True,
                      False, lambda c, p=p, n=n: c - p + n * 0.01)

    def bolt_circle(self, center, axis, radius, count, r=0.016, mat='metal'):
        c, z = Vector(center), Vector(axis).normalized()
        x, y = basis(z)
        self.bolts(circle(c, x, y, radius, count), [z] * count, r, mat)

    # ---------------------------------------------------------------- готовое
    def make(self, col, name=None, rotation=None, cull=False):
        me = bpy.data.meshes.new(col.name + '_' + self.name)
        turn = (rotation.to_matrix() if rotation is not None else Matrix.Identity(3)).inverted()
        me.from_pydata([turn @ (v - self.pivot) for v in self.verts], [], self.faces)
        for k in self.keys:
            me.materials.append(bpy.data.materials['btv_' + k])
        me.polygons.foreach_set('material_index', self.mats)
        layer = me.uv_layers.new(name='UVMap')
        layer.uv.foreach_set('vector', [x for f in self.uvs for p in f for x in p])
        me.set_sharp_from_angle(angle=math.radians(62))
        me.polygons.foreach_set('use_smooth', self.smooth)
        me.update()
        ob = bpy.data.objects.new(name or f'{col.name}_{self.name}_LOD0', me)
        ob.location = self.pivot
        if rotation is not None:
            ob.rotation_euler = rotation
        col.objects.link(ob)
        if cull:
            drop_hidden(me, getattr(self, 'keep', None))
        mod = ob.modifiers.new('normals', 'WEIGHTED_NORMAL')
        mod.keep_sharp, mod.weight = True, 60
        if DETAIL['hd']:
            # Модификатор запекается в сетку: тогда общие сетки (опоры) не множатся при выгрузке.
            # Без update() граф отдаёт для нового объекта чужую сетку.
            layer = get_scene().view_layers[0]
            layer.update()
            baked = bpy.data.meshes.new_from_object(ob.evaluated_get(layer.depsgraph))
            ob.modifiers.remove(mod)
            ob.data = baked
            bpy.data.meshes.remove(me)
            baked.name = ob.name
        return ob


def drop_hidden(me, keep=None):
    """Убирает грани, которые не видно ни с одной стороны: все лучи из них упираются в ту же деталь.

    Стекло не заслоняет. Только для неподвижного корпуса. keep(центр) оставляет грани, на которые смотрят
    изнутри: кабину пилот видит с кресла.
    """
    glass = [i for i, m in enumerate(me.materials) if m.name == 'btv_glass']
    co = [v.co.copy() for v in me.vertices]
    # Треугольники самой сетки: неплоский четырёхугольник иначе заслонял бы сам себя.
    me.calc_loop_triangles()
    tris = {}
    for t in me.loop_triangles:
        tris.setdefault(t.polygon_index, []).append([co[i] for i in t.vertices])
    tree = BVHTree.FromPolygons(co, [list(t.vertices) for t in me.loop_triangles
                                     if me.polygons[t.polygon_index].material_index not in glass])
    golden = math.pi * (3 - math.sqrt(5))
    dirs = []
    for i in range(160):
        h = 1 - 2 * (i + 0.5) / 160
        k = math.sqrt(1 - h * h)
        dirs.append(Vector((math.cos(golden * i) * k, math.sin(golden * i) * k, h)))
    rnd = random.Random(3)

    def seen(a, b, c):
        n = (b - a).cross(c - a)
        area = n.length / 2
        n.normalize()
        mid = (a + b + c) / 3
        samples = [mid] + [mid.lerp(p, 0.97) for p in (a, b, c, (a + b) / 2, (b + c) / 2, (c + a) / 2)]
        for _ in range(min(80, int(area / 0.0015))):
            u, v = rnd.random(), rnd.random()
            if u + v > 1:
                u, v = 1 - u, 1 - v
            samples.append(a + (b - a) * u + (c - a) * v)
        out = [d for d in dirs if d.dot(n) > 0.04]
        return any(tree.ray_cast(p + n * 0.0015, d)[0] is None for p in samples for d in out)

    hidden = [p.index for p in me.polygons
              if p.material_index not in glass and not (keep and keep(p.center)) and not any(seen(*t) for t in tris.get(p.index, []))]
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in hidden], context='FACES')
    bm.to_mesh(me)
    bm.free()
    me.update()


# ---------------------------------------------------------------- поверхности, окна, люки

def surf_normal(fn, s, t, ref, e=(0.01, 0.01)):
    n = (fn(s + e[0], t) - fn(s - e[0], t)).cross(fn(s, t + e[1]) - fn(s, t - e[1]))
    n.normalize()
    if n.dot(ref(fn(s, t))) < 0:
        n.negate()
    return n


class Skin:
    """Поверхность корпуса: fn(s, t) -> точка, ref(p) -> куда наружу, eps в единицах s и t."""

    def __init__(self, fn, ref, eps=(0.01, 0.01)):
        self.fn, self.ref, self.eps = fn, ref, eps

    def n(self, s, t):
        return surf_normal(self.fn, s, t, self.ref, self.eps)

    def at(self, s, t, off=0.0):
        p = self.fn(s, t)
        return p + self.n(s, t) * off if off else p

    def grid(self, part, ss, ts, mat, holes=(), off=0.0, inward=False, uv=None):
        """Сетка по линиям ss × ts; клетки внутри holes (s0, s1, t0, t1) пропускаются."""
        for hole in holes:
            ss = sorted(set([x for x in ss if min(abs(x - hole[0]), abs(x - hole[1])) > 1e-6] + [hole[0], hole[1]]))
            ts = sorted(set([x for x in ts if min(abs(x - hole[2]), abs(x - hole[3])) > 1e-6] + [hole[2], hole[3]]))
        index, verts, faces, uvs, params = {}, [], [], [], []

        def vert(i, j):
            if (i, j) not in index:
                index[i, j] = len(verts)
                verts.append(self.at(ss[i], ts[j], off))
                params.append((ss[i], ts[j]))
            return index[i, j]

        for i in range(len(ss) - 1):
            for j in range(len(ts) - 1):
                s, t = (ss[i] + ss[i + 1]) / 2, (ts[j] + ts[j + 1]) / 2
                if any(h[0] < s < h[1] and h[2] < t < h[3] for h in holes):
                    continue
                f = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)]
                faces.append(f)
                if uv:
                    uvs.append([uv(*params[k]) for k in f])
        sign = -1 if inward else 1
        part.add(verts, faces, mat, True, False, lambda c: self.ref(c) * sign, uvs or None)

    def outline(self, poly, step=0.2):
        """Точки и нормали по замкнутому многоугольнику в (s, t)."""
        params = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            length = (self.fn(*b) - self.fn(*a)).length
            count = max(2, int(length / step) + 1)
            params += [(a[0] + (b[0] - a[0]) * i / count, a[1] + (b[1] - a[1]) * i / count) for i in range(count)]
        return [self.fn(*p) for p in params], [self.n(*p) for p in params]


def shrink(poly, skin, gap):
    """Сдвигает вершины многоугольника к его середине примерно на gap метров."""
    cs = sum(p[0] for p in poly) / len(poly)
    ct = sum(p[1] for p in poly) / len(poly)
    c = skin.fn(cs, ct)
    out = []
    for s, t in poly:
        k = gap / max((skin.fn(s, t) - c).length, gap * 2)
        out.append((s + (cs - s) * k, t + (ct - t) * k))
    return out


def fill(part, skin, poly, mat, off, inward=False, divide=6):
    """Заполняет выпуклый многогранник в (s, t) веером с кольцами, повторяя кривизну."""
    cs = sum(p[0] for p in poly) / len(poly)
    ct = sum(p[1] for p in poly) / len(poly)
    edge = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        edge += [(a[0] + (b[0] - a[0]) * i / divide, a[1] + (b[1] - a[1]) * i / divide) for i in range(divide)]
    n = len(edge)
    verts = []
    for k in (1.0, 0.66, 0.33):
        verts += [skin.at(cs + (s - cs) * k, ct + (t - ct) * k, off) for s, t in edge]
    verts.append(skin.at(cs, ct, off))
    faces = [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i]
             for r in range(2) for i in range(n)]
    faces += [[2 * n + i, 2 * n + (i + 1) % n, 3 * n] for i in range(n)]
    sign = -1 if inward else 1
    part.add(verts, faces, mat, True, False, lambda c: skin.ref(c) * sign)


def reveal(part, skin, poly, depth, mat):
    """Стенки проёма от обшивки внутрь."""
    path, normals = skin.outline(poly)
    n = len(path)
    mid = sum(path, Vector()) / n
    verts = path + [p - q * depth for p, q in zip(path, normals)]
    faces = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    part.add(verts, faces, mat, True, False, lambda c: mid - c)


def window(part, skin, poly, frame='metal', width=0.075, depth=0.12, bolt_step=0.14):
    """Иллюминатор: стенки проёма, уплотнитель, стекло и рама на болтах. Дыру в обшивке делает вызывающий."""
    reveal(part, skin, poly, depth, 'rubber')
    path, normals = skin.outline(poly)
    w = width
    part.sweep(path, normals, [(-w, -0.01), (-w, 0.025), (-w * 0.75, 0.042), (w * 0.55, 0.042), (w * 0.85, 0.02),
                               (w * 0.85, -0.01)], frame)
    if not DETAIL['hd']:
        part.sweep(path, normals, [(0.01, -0.055), (0.01, -0.02), (w * 0.55, -0.02), (w * 0.55, -0.055)], 'rubber')
    fill(part, skin, poly, 'glass', -0.035)
    pts, ns = skin.outline(poly, bolt_step * (1.5 if DETAIL['hd'] else 1))
    mid = sum(pts, Vector()) / len(pts)
    part.bolts([p + n * 0.042 - (p - mid).normalized() * (-w * 0.42) for p, n in zip(pts, ns)], ns, 0.017, 'dark')


def hatch(col, frame_part, skin, rect, name, hinge_hi=True, room=0.75, frame='metal', node=None):
    """Люк: рама и уплотнитель в frame_part, утопленная створка отдельным объектом на петлях,
    за ней тамбур с поручнем и лампой. rect = (s0, s1, t0, t1), петли по краю s1 (hinge_hi) или s0."""
    s0, s1, t0, t1 = rect
    poly = [(s0, t0), (s1, t0), (s1, t1), (s0, t1)]
    path, normals = skin.outline(poly)
    frame_part.sweep(path, normals, [(-0.11, -0.012), (-0.11, 0.035), (-0.085, 0.06), (0.0, 0.06), (0.015, 0.04),
                                     (0.015, -0.012)], frame)
    if not DETAIL['hd']:
        frame_part.sweep(path, normals, [(0.0, -0.075), (0.0, -0.045), (0.06, -0.045), (0.06, -0.075)], 'rubber')
    pts, ns = skin.outline(poly, 0.17)
    mid = sum(pts, Vector()) / len(pts)
    frame_part.bolts([p + n * 0.06 + (p - mid).normalized() * 0.07 for p, n in zip(pts, ns)], ns, 0.02, 'dark')
    reveal(frame_part, skin, poly, 0.12, 'deck')
    # Тамбур: стенки и задняя переборка, смотрят внутрь.
    n = len(path)
    cen = sum(path, Vector()) / n
    back = sum(normals, Vector()).normalized()
    a = [p - back * 0.12 for p in path]
    b = [cen + (p - cen) * 0.94 - back * room for p in path]
    faces = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
    inside = cen - back * room * 0.5
    frame_part.add(a + b, faces, 'deck', False, False, lambda c: inside - c)
    frame_part.add(b, [list(range(n))], 'dark', False, False, lambda c: back)
    up = skin.at((s0 + s1) / 2, t1) - skin.at((s0 + s1) / 2, t0)
    side = skin.at(s1, (t0 + t1) / 2) - skin.at(s0, (t0 + t1) / 2)
    high = up.length
    up.normalize()
    side.normalize()
    deep = cen - back * (room - 0.02)
    frame_part.pipe([deep - side * 0.25 - back * 0.02 + up * -0.35, deep - side * 0.25 + up * 0.35], 0.022, 'yellow')
    lamp_at = cen - back * (room * 0.55) + up * (high / 2 - 0.12)
    frame_part.sphere(lamp_at, 0.055, 'glow', 10, 6)
    frame_part.cyl(lamp_at, lamp_at + up * 0.13, 0.025, 'dark', seg=8)
    for k in (-0.2, 0.05, 0.3):
        frame_part.box(deep + side * 0.14 + up * k, (0.14, 0.14, 0.14), 'seat', bevel=0.02, segments=1)
    # Створка.
    hs = s1 if hinge_hi else s0
    hinge = skin.at(hs, (t0 + t1) / 2, 0.05)
    door = Part(name, hinge)
    inner = shrink(poly, skin, 0.05)
    (a0, b0), (a1, b1) = inner[0], inner[2]
    ss = [a0 + (a1 - a0) * i / 8 for i in range(9)]
    ts = [b0 + (b1 - b0) * i / 10 for i in range(11)]
    skin.grid(door, ss, ts, 'white', off=-0.02)
    skin.grid(door, ss, ts, 'deck', off=-0.085, inward=True)
    p2, n2 = skin.outline(inner)
    m = len(p2)
    door.add([p - q * 0.02 for p, q in zip(p2, n2)] + [p - q * 0.085 for p, q in zip(p2, n2)],
             [[i, (i + 1) % m, m + (i + 1) % m, m + i] for i in range(m)], 'metal', True, False,
             lambda c: c - cen)
    rib = shrink(poly, skin, 0.17)
    p3, n3 = skin.outline(rib)
    door.sweep([p - q * 0.02 for p, q in zip(p3, n3)], n3, [(-0.025, -0.005), (-0.012, 0.018), (0.012, 0.018),
                                                            (0.025, -0.005)], 'metal')
    at = lambda u, v, off: skin.at(a0 + (a1 - a0) * u, b0 + (b1 - b0) * v, off)
    near = 0.2 if hinge_hi else 0.8
    for v in (0.4, 0.58):
        door.cyl(at(near, v, -0.02), at(near, v, 0.075), 0.024, 'metal', seg=10)
    door.pipe([at(near, 0.38, 0.075), at(near, 0.6, 0.075)], 0.028, 'yellow')
    wheel = at(0.5, 0.45, 0.012)
    wn = skin.n((a0 + a1) / 2, b0 + (b1 - b0) * 0.45)
    door.ring(wheel + wn * 0.03, wn, 0.11, 0.018, 'metal', 24, 6)
    door.cyl(wheel - wn * 0.03, wheel + wn * 0.05, 0.035, 'metal', seg=12)
    wx, wy = basis(wn)
    for d in (wx, wy, -wx, -wy):
        door.cyl(wheel + wn * 0.03, wheel + wn * 0.03 + d * 0.11, 0.012, 'metal', seg=6)
    cu, cv = (a0 + a1) / 2, b0 + (b1 - b0) * 0.76
    du, dv = (a1 - a0) * 0.2, (b1 - b0) * 0.09
    lamp = [(cu - du, cv - dv), (cu + du, cv - dv), (cu + du, cv + dv), (cu - du, cv + dv)]
    lp, ln = skin.outline(lamp, 0.05)
    door.sweep([p - q * 0.02 for p, q in zip(lp, ln)], ln, [(-0.035, -0.005), (-0.02, 0.022), (0.012, 0.022),
                                                             (0.02, -0.005)], 'metal')
    fill(door, skin, lamp, 'dark', -0.012, divide=4)
    # Петли: половина на створке, половина на раме.
    edge = 0.93 if hinge_hi else 0.07
    for v in (0.2, 0.8):
        e = skin.at(hs, t0 + (t1 - t0) * v, 0.07)
        door.cyl(e - up * 0.09, e + up * 0.09, 0.035, 'metal', seg=12, chamfer=0.008)
        door.pipe([e, at(edge, v, 0.0), at(edge - 0.2 if hinge_hi else edge + 0.2, v, -0.01)], 0.022, 'metal', 0.04, 6)
        for k in (-1, 1):
            frame_part.cyl(e + up * k * 0.095, e + up * k * 0.16, 0.042, 'metal', seg=12, chamfer=0.008)
            frame_part.pipe([e + up * k * 0.128, skin.at(hs, t0 + (t1 - t0) * v, 0.03) + up * k * 0.128 +
                             side * (0.09 if hinge_hi else -0.09)], 0.02, 'metal', 0.02, 6)
    # Ось петель наклонена вместе с лобовой гранью: у узла это местная Z (в игре Y).
    ob = door.make(col, node, Z.rotation_difference(up).to_euler() if DETAIL['hd'] else None)
    ob['swing'] = 1 if hinge_hi else -1
    return ob


def cockpit(part, floor, forward, scale=1.0, lamp=True):
    """Два кресла, пульт с экранами и пара тёплых огоньков. floor это пол между креслами."""
    o, f = Vector(floor), Vector(forward).normalized()
    r = f.cross(Z).normalized()
    rot = Matrix((r, f, Z)).transposed()
    at = lambda x, y, z: o + (r * x + f * y + Z * z) * scale
    box = lambda x, y, z, sx, sy, sz, mat, tilt=0.0: part.box(
        at(x, y, z), (sx * scale, sy * scale, sz * scale), mat, rot @ Matrix.Rotation(tilt, 3, 'X'), 0.035 * scale)
    for x in (-0.42, 0.42):
        box(x, -0.12, 0.42, 0.5, 0.48, 0.1, 'seat')
        box(x, -0.4, 0.82, 0.5, 0.11, 0.8, 'seat', 0.18)
        box(x, -0.5, 1.33, 0.26, 0.12, 0.2, 'seat', 0.18)
        box(x, -0.12, 0.18, 0.12, 0.12, 0.4, 'metal')
        for k in (-1, 1):
            box(x + k * 0.27, -0.12, 0.64, 0.07, 0.4, 0.06, 'dark')
            part.pipe([at(x + k * 0.14, -0.42, 1.14), at(x + k * 0.1, -0.28, 0.5)], 0.02 * scale, 'orange')
    box(0, 0.5, 0.66, 1.45, 0.3, 0.42, 'dark', -0.35)
    box(0, 0.36, 0.25, 0.2, 0.4, 0.54, 'deck')
    for x in (-0.46, -0.02, 0.42):
        box(x, 0.37, 0.8, 0.3, 0.03, 0.17, 'screen', -0.35)
        for k in range(3):
            box(x - 0.09 + k * 0.08, 0.355, 0.67, 0.035, 0.025, 0.025, 'glow' if (k + int(x * 10)) % 2 else 'green', -0.35)
    if lamp:
        for x in (-0.62, 0.62):
            part.sphere(at(x, 0.3, 0.98), 0.045 * scale, 'glow', 8, 6)
            part.pipe([at(x, 0.3, 0.98), at(x, 0.48, 0.92), at(x * 0.9, 0.5, 0.72)], 0.014 * scale, 'dark', 0.05, 5)


# ---------------------------------------------------------------- техника

def nozzle(part, throat, direction, length, r_exit, seg=36, ribs=16, gimbal=True, mount=0.0):
    """Маршевое сопло: колокол с внутренней чашей, рёбра и пояса, камера, карданный подвес."""
    o, z = Vector(throat), Vector(direction).normalized()
    x, y = basis(z)
    r0 = r_exit * 0.32
    rad = lambda t: r0 + (r_exit - r0) * t ** 0.62
    steps = [0, 0.1, 0.24, 0.42, 0.62, 0.81, 1.0] if seg >= 24 else [0, 0.2, 0.45, 0.72, 1.0]
    outer = [circle(o + z * length * t, x, y, rad(t), seg) for t in steps]
    part.loft(outer, 'metal', True, False, False, False, lambda c: c - (o + z * (c - o).dot(z)))
    inner = [circle(o + z * length * t, x, y, rad(t) * 0.93, seg) for t in steps]
    part.loft(inner, 'dark', True, True, False, False,
              lambda c: (o + z * (c - o).dot(z)) - c + z * r_exit * 0.04)
    lip = [circle(o + z * length, x, y, r, seg) for r in (r_exit, r_exit * 0.93)]
    part.loft(lip, 'metal', False, False, False, False, lambda c: z)
    part.ring(o + z * length * 0.985, z, r_exit * 1.01, r_exit * 0.035, 'metal', seg, 6)
    for t in (0.42,) if seg >= 24 else ():
        part.ring(o + z * length * t, z, rad(t) + 0.004, r_exit * 0.028, 'dark', seg, 6)
    for i in range(ribs):
        a = TAU * i / ribs
        d = x * math.cos(a) + y * math.sin(a)
        path = [o + z * length * t + d * (rad(t) + r_exit * 0.012) for t in (0.04, 0.24, 0.45, 0.7, 0.97)]
        part.pipe(path, r_exit * 0.017, 'metal', 0.02, 4)
    # Камера сгорания, коллектор и питающие трубки.
    part.lathe(o, -z, [(-0.02, r0 * 1.05), (r_exit * 0.1, r0 * 1.5), (r_exit * 0.34, r0 * 1.55),
                       (r_exit * 0.45, r0 * 0.8)], 'metal', 18)
    part.ring(o + z * length * 0.02, z, r0 * 1.3, r_exit * 0.06, 'metal', seg // 2, 8)
    for k in (0, 1, 2) if seg >= 24 else ():
        a = TAU * k / 3 + 0.5
        d = x * math.cos(a) + y * math.sin(a)
        part.pipe([o - z * r_exit * 0.22 + d * r0 * 1.5, o - z * r_exit * 0.05 + d * r0 * 2.3,
                   o + z * length * 0.2 + d * (rad(0.2) + r_exit * 0.06), o + z * length * 0.36 + d * rad(0.36)],
                  r_exit * 0.035, 'metal' if k else 'dark', 0.08, 8)
    if gimbal:
        g = o - z * r_exit * 0.58
        part.sphere(g, r_exit * 0.16, 'metal', 16, 10)
        part.ring(g, z, r_exit * 0.27, r_exit * 0.04, 'dark', 24, 6)
        part.cyl(g, g - z * (r_exit * 0.16 + mount), r_exit * 0.1, 'metal', seg=12)
        part.cyl(g - z * (r_exit * 0.16 + mount), g - z * (r_exit * 0.26 + mount), r_exit * 0.34, 'dark', seg=16,
                 chamfer=0.02)
        for d in (x, y):
            a = g - z * (r_exit * 0.2 + mount) + d * r_exit * 0.75
            b = o + z * length * 0.04 + d * r0 * 1.35
            m = a.lerp(b, 0.55)
            part.cyl(a, m, r_exit * 0.055, 'dark', seg=10)
            part.cyl(m, b, r_exit * 0.032, 'metal', seg=8)
            for p in (a, b):
                part.sphere(p, r_exit * 0.065, 'metal', 8, 6)


def thruster(part, base, direction, length=0.22, r=0.095, seg=10):
    """Малый двигатель ориентации с настоящим раструбом."""
    o, z = Vector(base), Vector(direction).normalized()
    x, y = basis(z)
    seg = 14 if DETAIL['hd'] else seg
    part.cyl(o, o + z * length * 0.3, r * 0.55, 'metal', seg=10)
    outer = [(length * t, r * k) for t, k in ((0.28, 0.34), (0.45, 0.6), (0.7, 0.84), (1.0, 1.0))]
    part.loft([circle(o + z * h, x, y, q, seg) for h, q in outer], 'metal', True, True, False)
    lip = [circle(o + z * length, x, y, q, seg) for q in (r, r * 0.82)]
    part.loft(lip, 'metal', False, False, False, False, lambda c: z)
    inner = [circle(o + z * length * t, x, y, r * k * 0.82, seg) for t, k in ((0.45, 0.6), (0.7, 0.84), (1.0, 1.0))]
    part.loft(inner, 'dark', True, True, False, False, lambda c: (o + z * (c - o).dot(z)) - c + z * r * 0.1)


def rcs_block(part, at, dirs, size=0.3):
    """Связка двигателей ориентации на общем коллекторе."""
    p = Vector(at)
    part.box(p, (size, size, size), 'white', bevel=size * 0.18)
    part.box(p, (size * 1.04, size * 0.3, size * 0.3), 'dark', bevel=0.01, segments=1)
    for d in dirs:
        d = Vector(d).normalized()
        part.cyl(p + d * size * 0.45, p + d * size * 0.58, size * 0.24, 'dark', seg=12, chamfer=0.01)
        thruster(part, p + d * size * 0.55, d, size * 0.8, size * 0.33)
        x, _ = basis(d)


def pad(part, at, radius=0.55):
    """Опорная тарелка с рёбрами и шаровым шарниром; низ лежит на at.z."""
    at = Vector(at)
    part.lathe(at, Z, [(0, radius * 0.8), (0.025, radius * 0.93), (0.07, radius), (0.12, radius * 0.975),
                       (0.15, radius * 0.9), (0.135, radius * 0.84), (0.11, radius * 0.5), (0.17, radius * 0.24)],
               'metal', 32)
    for i in range(6):
        a = TAU * i / 6 + 0.2
        d = V(math.cos(a), math.sin(a), 0)
        side = V(-d.y, d.x, 0) * 0.016
        pts = [at + d * radius * 0.86 + Z * 0.12, at + d * radius * 0.86 + Z * 0.155,
               at + d * radius * 0.2 + Z * 0.28, at + d * radius * 0.2 + Z * 0.12]
        part.hull([p + side * k for p in pts for k in (-1, 1)], 'metal')
    part.bolt_circle(at + Z * 0.15, Z, radius * 0.93, 12, 0.018, 'dark')
    part.lathe(at, Z, [(0.15, radius * 0.24), (0.26, radius * 0.19), (0.3, radius * 0.1)], 'dark', 20)


def clevis(part, p, axis, size):
    """Шарнир: ось, две щеки и гайки."""
    p, a = Vector(p), Vector(axis).normalized()
    part.cyl(p - a * size * 1.5, p + a * size * 1.5, size * 0.42, 'dark', seg=8)
    for k in (-1, 1):
        part.cyl(p + a * k * size * 0.55, p + a * k * size * 0.95, size, 'metal', seg=14)


def strut(part, a, b, r, ends=True):
    """Тяга с проушинами на концах."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    part.cyl(a, b, r, 'metal', seg=12)
    if ends:
        side = d.orthogonal().normalized()
        for p, q in ((a, d), (b, -d)):
            part.cyl(p - side * r * 1.7, p + side * r * 1.7, r * 1.35, 'metal', seg=10)


def shock_leg(part, hinge, foot, r, wrap='white', split=0.56):
    """Стойка амортизатора: цилиндр в кожухе, хромовый шток, пыльник, шарниры и колени."""
    h, f = Vector(hinge), Vector(foot)
    d = (f - h).normalized()
    side = d.cross(Z).normalized()
    length = (f - h).length
    at = lambda t: h + d * length * t
    part.lathe(h, d, [(r * 0.8, r * 0.75), (r, r), (length * split - 0.04, r), (length * split, r * 0.92)],
               wrap, 24)
    for t in (0.16, split * 0.6, split - 0.05):
        part.ring(at(t), d, r * 1.02, r * 0.1, 'metal', 24, 4)
    part.cyl(at(split), at(split + 0.035), r * 1.12, 'dark', seg=28, chamfer=0.012)
    boot = [(length * (split + 0.035) + 0.028 * i, r * (0.95 - 0.04 * i + (0.14 if i % 2 else 0))) for i in range(7)]
    part.lathe(h, d, boot, 'rubber', 12)
    part.cyl(at(split), f, r * 0.56, 'metal', seg=16)
    part.cyl(f - d * 0.16, f + d * 0.02, r * 0.82, 'dark', seg=20, chamfer=0.015)
    part.sphere(f, r * 0.82, 'metal', 12, 7)
    clevis(part, h, side, r * 0.95)
    # Складное колено-ограничитель и гидролиния вдоль стойки.
    a, c = at(split - 0.1), at(min(0.93, split + 0.3))
    out = side.cross(d).normalized()
    if out.z < 0:
        out.negate()
    k = a.lerp(c, 0.5) + out * r * 3.0
    for s in (-1, 1):
        part.cyl(a + side * s * r * 0.55 + out * r, k + side * s * r * 0.3, r * 0.16, 'metal', seg=8)
        part.cyl(k + side * s * r * 0.3, c + side * s * r * 0.4 + out * r * 0.5, r * 0.16, 'metal', seg=8)
    clevis(part, k, side, r * 0.3)
    for p, q in ((a, r), (c, r * 0.56)):
        part.ring(p, d, q * 1.08, r * 0.14, 'dark', 20, 6)
    part.pipe([h + side * r * 1.2 + d * 0.15, a + side * r * 1.2, at(split) + side * r * 1.35,
               f + side * r * 0.9 - d * 0.2], 0.022, 'dark', 0.1, 5, 0.6, 'metal')


def dish(part, at, axis, r, seg=36):
    """Антенна-тарелка: двойная чаша с ободом, облучатель на трёх ножках, привод."""
    o, z = Vector(at), Vector(axis).normalized()
    x, y = basis(z)
    prof = [(r * 0.30 * k * k, r * k) for k in (0.08, 0.35, 0.6, 0.82, 1.0)]
    for mat, sign, lift in (('white', -1, 0.0), ('metal', 1, 0.02)):
        rows = [circle(o + z * (h + lift), x, y, q, seg) for h, q in prof]
        part.loft(rows, mat, True, True, False, False, lambda c, s=sign: z * s)
    part.ring(o + z * (r * 0.3 + 0.01), z, r, 0.022, 'metal', seg, 8)
    for i in range(8):
        a = TAU * i / 8
        d = x * math.cos(a) + y * math.sin(a)
        part.pipe([o + z * (h - 0.012) + d * q for h, q in prof[1:]], 0.012, 'metal', 0.02, 4)
    feed = o + z * r * 0.72
    for i in range(3):
        a = TAU * i / 3
        d = x * math.cos(a) + y * math.sin(a)
        part.cyl(o + z * r * 0.24 + d * r * 0.9, feed, 0.012, 'metal', seg=6)
    part.cyl(feed - z * 0.06, feed + z * 0.05, r * 0.09, 'dark', seg=16, chamfer=0.01)
    part.cyl(o - z * 0.14, o + z * 0.03, r * 0.16, 'dark', seg=20, chamfer=0.015)
    clevis(part, o - z * 0.16, x, 0.07)


def floodlight(part, at, direction, r=0.12, base=None):
    """Посадочная фара на кронштейне."""
    p, d = Vector(at), Vector(direction).normalized()
    part.lathe(p, d, [(-r * 1.1, r * 0.45), (-r * 0.7, r * 0.85), (0, r), (r * 0.2, r * 1.08)], 'metal', 14, True, True, False)
    x, y = basis(d)
    part.loft([circle(p + d * r * 0.2, x, y, q, 24 if DETAIL['hd'] else 20) for q in (r * 1.08, r * 0.86)], 'dark', False, False, False,
              False, lambda c: d)
    part.lathe(p, d, [(r * 0.05, r * 0.86), (r * 0.18, r * 0.55), (r * 0.24, r * 0.12)], 'glow', 14, True, True, True)
    part.ring(p + d * r * 0.2, d, r * 0.97, r * 0.1, 'dark', 20, 6)
    if base is not None:
        part.pipe([Vector(base), p - d * r * 1.3, p - d * r * 0.8], 0.025, 'dark', 0.05, 8)


def nav_light(part, at, normal, colour):
    """Навигационный огонь: основание и колпак своего цвета."""
    p, n = Vector(at), Vector(normal).normalized()
    part.cyl(p - n * 0.02, p + n * 0.04, 0.075, 'metal', seg=16, chamfer=0.01)
    part.lathe(p + n * 0.04, n, [(0, 0.052), (0.035, 0.045), (0.06, 0.025), (0.068, 0.005)], colour, 16)


def filler(part, at, normal, colour='orange'):
    """Заправочная горловина: фланец на болтах, крышка с хватом и цветной пояс."""
    p, n = Vector(at), Vector(normal).normalized()
    part.cyl(p - n * 0.05, p + n * 0.03, 0.13, 'metal', seg=24, chamfer=0.012)
    part.bolt_circle(p + n * 0.03, n, 0.105, 8, 0.014, 'dark')
    part.cyl(p + n * 0.03, p + n * 0.09, 0.075, 'metal', seg=20)
    part.ring(p + n * 0.06, n, 0.077, 0.012, colour, 20, 6)
    part.cyl(p + n * 0.09, p + n * 0.12, 0.085, 'dark', seg=8, chamfer=0.008)
    x, _ = basis(n)
    part.pipe([p + n * 0.12 - x * 0.05, p + n * 0.155, p + n * 0.12 + x * 0.05], 0.012, 'metal', 0.03, 6)


def handrail(part, a, b, out, standoff=0.09, mat='yellow', r=0.022):
    """Поручень на стойках."""
    a, b, o = Vector(a), Vector(b), Vector(out).normalized() * standoff
    part.pipe([a - o * 0.1, a + o, b + o, b - o * 0.1], r, mat, 0.06, 8)
    for p in (a, b):
        part.cyl(p - o * 0.1, p + o * 0.2, r * 2.1, 'metal', seg=10, chamfer=0.006)


def rect_on(skin, s0, s1, t0, t1, part, mat, off=0.014, nu=3, nv=3):
    """Накладная наклейка или плита на поверхности."""
    ss = [s0 + (s1 - s0) * i / nu for i in range(nu + 1)]
    ts = [t0 + (t1 - t0) * i / nv for i in range(nv + 1)]
    skin.grid(part, ss, ts, mat, off=off)



def access_panel(part, skin, rect, mat='white', bolt_step=0.24):
    """Клёпаный лючок обслуживания с замком."""
    s0, s1, t0, t1 = rect
    poly = [(s0, t0), (s1, t0), (s1, t1), (s0, t1)]
    rect_on(skin, s0, s1, t0, t1, part, mat, 0.016, 2, 2)
    path, ns = skin.outline(poly)
    part.sweep(path, ns, [(-0.014, -0.004), (-0.006, 0.022), (0.018, 0.022), (0.026, -0.004)], 'metal')
    pts, pn = skin.outline(shrink(poly, skin, 0.08), bolt_step)
    part.bolts([p + n * 0.016 for p, n in zip(pts, pn)], pn, 0.015, 'metal')
    s, t = (s0 + s1) / 2, (t0 + t1) / 2
    n = skin.n(s, t)
    part.cyl(skin.fn(s, t), skin.fn(s, t) + n * 0.035, 0.035, 'dark', seg=12, chamfer=0.006)


SEGMENTS = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd'}


def number(part, place, text, height, mat='orange'):
    """Номер из трафаретных штрихов. place(u, v) -> (точка, нормаль), u вправо, v вверх в метрах."""
    w, t = height * 0.56, height * 0.14
    bars = {'a': (0, w, height - t, height), 'g': (0, w, height / 2 - t / 2, height / 2 + t / 2), 'd': (0, w, 0, t),
            'f': (0, t, height / 2 + t * 0.2, height - t * 1.15), 'e': (0, t, t * 1.15, height / 2 - t * 0.2),
            'b': (w - t, w, height / 2 + t * 0.2, height - t * 1.15), 'c': (w - t, w, t * 1.15, height / 2 - t * 0.2)}
    for i, ch in enumerate(text):
        x0 = i * w * 1.4 - (w * 0.45 if ch == '1' else 0)
        for key in SEGMENTS[ch]:
            u0, u1, v0, v1 = bars[key]
            decal(part, place, [(x0 + u0, v0), (x0 + u1, v0), (x0 + u1, v1), (x0 + u0, v1)], mat)


def decal(part, place, quad, mat, div=2, off=0.012):
    """Четырёхугольная метка, повторяющая поверхность."""
    a, b, c, d = (V(*p, 0) for p in quad)
    verts, ns = [], []
    for j in range(div + 1):
        for i in range(div + 1):
            q = a.lerp(b, i / div).lerp(d.lerp(c, i / div), j / div)
            p, n = place(q.x, q.y)
            verts.append(p + n * off)
            ns.append(n)
    k = div + 1
    faces = [[j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i] for j in range(div) for i in range(div)]
    ref = ns[len(ns) // 2]
    part.add(verts, faces, mat, True, False, lambda _: ref)


def hazard(part, place, u0, u1, v0, v1, step=0.16):
    """Предупреждающая штриховка: жёлтые и тёмные косые полосы."""
    h = v1 - v0
    u, k = u0, 0
    while u < u1 - 1e-4:
        a, b = u, min(u + step, u1)
        decal(part, place, [(a, v0), (b, v0), (min(b + h, u1), v1), (min(a + h, u1), v1)],
              'yellow' if k % 2 == 0 else 'dark', 1)
        u, k = b, k + 1
    decal(part, place, [(u0, v0), (u0 + h, v1), (u0 + h * 0.5, v1), (u0, v0 + h * 0.5)], 'dark', 2)


def arrow(part, place, u, v, size, mat='orange'):
    """Стрелка вправо по u."""
    decal(part, place, [(u, v - size * 0.14), (u + size * 0.6, v - size * 0.14), (u + size * 0.6, v + size * 0.14),
                        (u, v + size * 0.14)], mat, 2)
    decal(part, place, [(u + size * 0.6, v - size * 0.35), (u + size, v - 0.005), (u + size, v + 0.005),
                        (u + size * 0.6, v + size * 0.35)], mat, 2)


def flat(origin, u, v):
    """place() для плоскости."""
    o, u, v = Vector(origin), Vector(u).normalized(), Vector(v).normalized()
    n = u.cross(v).normalized()
    return lambda x, y: (o + u * x + v * y, n)
