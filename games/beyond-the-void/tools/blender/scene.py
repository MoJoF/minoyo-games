"""Общая часть моделей Beyond the Void: сцена BTV_ships, свет, человек для масштаба, снимки.

Запускается только внутри открытого Blender через MCP, чужие сцены не трогает.
ship_a.py, ship_b.py и ship_c.py подключают этот файл через exec и строят по кораблю.
Запуск самого файла снимает построенные корабли в shots/.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

SCENE = 'BTV_ships'
_HERE = os.path.dirname(__file__)
for _name in ('textures.py', 'kit.py'):
    exec(compile(open(os.path.join(_HERE, _name), encoding='utf-8').read(), _name, 'exec'))


def get_scene():
    """Возвращает сцену студии, создавая её при первом вызове."""
    return bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)


def collection(name, clear=False):
    """Коллекция внутри сцены студии; clear удаляет все её объекты."""
    scn = get_scene()
    col = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if name not in scn.collection.children:
        scn.collection.children.link(col)
    if clear:
        for ob in list(col.objects):
            data = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if data is not None and data.users == 0:
                bpy.data.batch_remove([data])
    return col


def placed(ob, co):
    """Точка сетки в координатах сцены (масштаба и родителей у деталей нет)."""
    return ob.location + ob.rotation_euler.to_matrix() @ co


def lod_of(ob):
    return int(ob.name[-1]) if ob.name[-5:-1] == '_LOD' else 0


def report(col):
    """Треугольники (всего и по частям), габариты, материалы и низшая точка коллекции."""
    total, parts, lo, hi, mats = 0, {}, Vector((1e9,) * 3), Vector((-1e9,) * 3), set()
    for ob in col.objects:
        if ob.type != 'MESH':
            continue
        me = ob.data
        me.calc_loop_triangles()
        parts[ob.name] = len(me.loop_triangles)
        total += len(me.loop_triangles)
        mats.update(m.name for m in me.materials)
        for v in me.vertices:
            p = placed(ob, v.co)
            for i in range(3):
                lo[i], hi[i] = min(lo[i], p[i]), max(hi[i], p[i])
    return {'triangles': total, 'size_xyz': [round(hi[i] - lo[i], 2) for i in range(3)],
            'lowest': round(lo.z, 3), 'materials': sorted(mats), 'objects': len(col.objects), 'parts': parts}


# ---------------------------------------------------------------- свет и грунт

def _plain(name, hexcode, rough=0.95):
    m = bpy.data.materials.get('btv_' + name) or bpy.data.materials.new('btv_' + name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb_linear(hexcode) + [1.0]
    b.inputs['Roughness'].default_value = rough
    return m


def _solid(name, col, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


# Свет внутри кабин только для снимков: в GLB не входит.
CABIN_LIGHT = {'ship_b': (0.0, -5.9, 4.55), 'ship_c': (0.0, -4.0, 4.05)}


def stage():
    """Грунт, два источника с отсветом грунта, камера и почти чёрный фон с отражениями."""
    scn = get_scene()
    col = collection('stage', clear=True)
    rnd = random.Random(5)
    n, half = 120, 55.0
    verts, faces = [], []
    for j in range(n + 1):
        for i in range(n + 1):
            verts.append((-half + 2 * half * i / n, -half + 2 * half * j / n, -0.015 - rnd.random() * 0.045))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append([a, a + 1, a + n + 2, a + n + 1])
    _solid('ground', col, verts, faces, _plain('ground', '55524E'), True)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    rock = bpy.data.meshes.new('rock')
    bm.to_mesh(rock)
    bm.free()
    rock.materials.append(_plain('rock', '4A4744'))
    for k in range(500):
        x, y, s = rnd.uniform(-32, 32), rnd.uniform(-32, 32), rnd.random() ** 3 * 0.13 + 0.015
        if x * x + y * y < 40:
            s = min(s, 0.05)
        ob = bpy.data.objects.new('stone', rock)
        ob.location = (x, y, -0.03 + s * 0.3)
        ob.scale = (s * rnd.uniform(0.7, 1.4), s * rnd.uniform(0.7, 1.4), s * rnd.uniform(0.4, 0.8))
        ob.rotation_euler.z = rnd.uniform(0, 6.3)
        col.objects.link(ob)

    for name, elev, azim, energy, shadow in (('sun', 35, V(0.45, -0.89, 0), 4.1, True),
                                             ('fill', 18, V(-0.6, 0.8, 0), 0.12, False),
                                             ('bounce', -40, V(0.8, -0.2, 0), 0.2, False)):
        light = bpy.data.lights.get('btv_' + name) or bpy.data.lights.new('btv_' + name, 'SUN')
        light.energy, light.angle, light.use_shadow = energy, math.radians(0.53), shadow
        light.color = (1.0, 0.97, 0.93) if name == 'sun' else (0.85, 0.88, 0.95)
        ob = bpy.data.objects.new('btv_' + name, light)
        e = math.radians(elev)
        ob.rotation_euler = (azim.normalized() * math.cos(e) + V(0, 0, math.sin(e))).to_track_quat('Z', 'Y').to_euler()
        col.objects.link(ob)
    for ship, at in CABIN_LIGHT.items():
        light = bpy.data.lights.get('btv_cab_' + ship) or bpy.data.lights.new('btv_cab_' + ship, 'POINT')
        light.energy, light.color, light.shadow_soft_size = 14.0, (1.0, 0.72, 0.45), 0.1
        ob = bpy.data.objects.new('btv_cab_' + ship, light)
        ob.location = at
        col.objects.link(ob)

    cam = bpy.data.cameras.get('btv_cam') or bpy.data.cameras.new('btv_cam')
    cam.clip_start, cam.clip_end = 0.1, 3000
    co = bpy.data.objects.new('btv_cam', cam)
    col.objects.link(co)
    scn.camera = co

    # Фон почти чёрный; в отражениях снизу освещённый грунт, чтобы металл и фольга не проваливались.
    world = bpy.data.worlds.get('btv_world') or bpy.data.worlds.new('btv_world')
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    new = nt.nodes.new
    out, mix = new('ShaderNodeOutputWorld'), new('ShaderNodeMixShader')
    env, sky, path = new('ShaderNodeBackground'), new('ShaderNodeBackground'), new('ShaderNodeLightPath')
    coord, sep, ramp = new('ShaderNodeTexCoord'), new('ShaderNodeSeparateXYZ'), new('ShaderNodeValToRGB')
    remap = new('ShaderNodeMapRange')
    nt.links.new(coord.outputs['Generated'], sep.inputs[0])
    remap.inputs['From Min'].default_value, remap.inputs['From Max'].default_value = -1, 1
    nt.links.new(sep.outputs['Z'], remap.inputs['Value'])
    nt.links.new(remap.outputs[0], ramp.inputs['Fac'])
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.25, (0.09, 0.085, 0.08, 1)
    els[1].position, els[1].color = 0.5, (0.16, 0.15, 0.14, 1)
    for pos, c in ((0.55, (0.012, 0.014, 0.02, 1)), (0.85, (0.09, 0.1, 0.12, 1)), (1.0, (0.02, 0.025, 0.035, 1))):
        els.new(pos).color = c
    nt.links.new(ramp.outputs[0], env.inputs['Color'])
    sky.inputs['Color'].default_value = srgb_linear('05070A') + [1.0]
    nt.links.new(path.outputs['Is Camera Ray'], mix.inputs['Fac'])
    nt.links.new(env.outputs[0], mix.inputs[1])
    nt.links.new(sky.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    scn.world = world
    scn.render.engine = 'BLENDER_EEVEE'
    scn.render.resolution_percentage = 100
    scn.render.image_settings.file_format = 'JPEG'
    scn.render.image_settings.quality = 86
    scn.view_settings.view_transform = 'Standard'
    scn.eevee.taa_render_samples = 48


def human(col, at):
    """Фигура в скафандре 1,9 м для масштаба; в GLB не входит."""
    p = Part('human')
    o = V(*at)
    for s in (1, -1):
        p.lathe(o + V(s * 0.14, 0, 0.1), Z, [(0, 0.1), (0.1, 0.115), (0.4, 0.11), (0.45, 0.125), (0.82, 0.13)], 'white', 20)
        p.box(o + V(s * 0.14, -0.05, 0.07), (0.2, 0.34, 0.14), 'metal', bevel=0.05, segments=3)
        p.pipe([o + V(s * 0.27, 0, 1.45), o + V(s * 0.42, 0, 1.14), o + V(s * 0.45, -0.05, 0.84)], 0.085, 'white', 0.1, 16)
        p.sphere(o + V(s * 0.45, -0.05, 0.82), 0.09, 'seat', 14, 8)
        p.sphere(o + V(s * 0.27, 0, 1.45), 0.11, 'white', 16, 10)
    p.lathe(o, Z, [(0.88, 0.2), (0.93, 0.245), (1.1, 0.23), (1.35, 0.29), (1.48, 0.27), (1.56, 0.17)], 'white', 24)
    p.ring(o + V(0, 0, 0.95), Z, 0.245, 0.025, 'seat', 24, 8)
    p.box(o + V(0, 0.29, 1.28), (0.46, 0.24, 0.62), 'metal', bevel=0.07, segments=3)
    head = o + V(0, 0, 1.71)
    p.sphere(head, 0.19, 'white', 32, 20)
    face, r = V(0, -1, 0.05).normalized(), 0.194
    cap = [(r * math.cos(a), r * math.sin(a)) for a in (math.radians(x) for x in (52, 42, 32, 22, 12, 2))]
    p.lathe(head, face, cap, 'dark', 40, True, True, False)
    p.ring(head + face * r * math.cos(math.radians(52)), face, r * math.sin(math.radians(52)), 0.012, 'seat', 40, 8)
    return p.make(col)


# ---------------------------------------------------------------- снимки

def shoot(path, ships, azim, elev, lens, margin=1.08, focus=None, size=(1920, 1080), lods=False):
    """Снимок: видны только коллекции ships, камера сама подбирает расстояние до focus или до всего.

    azim это направление на камеру в градусах: 0 с носа (-Y), 90 со стороны +X.
    lods показывает все уровни детализации (вызывающий сам разводит их по местам).
    """
    scn = get_scene()
    for c in scn.collection.children:
        c.hide_render = c.name.startswith('ship_') and c.name not in ships
        for ob in c.objects:
            if c.name.startswith('ship_'):
                ob.hide_render = not lods and lod_of(ob) != 0
            if ob.name.startswith('human_'):
                ob.hide_render = ob.name[6:] not in ships
            if ob.name.startswith('btv_cab_'):
                ob.hide_render = ob.name[8:] not in ships
    cam = scn.camera
    cam.data.lens = lens
    a, e = math.radians(azim), math.radians(elev)
    back = V(math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))
    q = back.to_track_quat('Z', 'Y')
    right, up = q @ V(1, 0, 0), q @ V(0, 1, 0)
    pts = [Vector(p) for p in focus] if focus else []
    if not focus:
        for name in ships:
            for ob in bpy.data.collections[name].objects:
                if ob.type == 'MESH' and (lods or lod_of(ob) == 0):
                    pts += [placed(ob, v.co) for v in ob.data.vertices]
            fig = bpy.data.objects.get('human_' + name)
            if fig:
                pts += [fig.location + v.co for v in fig.data.vertices]
    th = 18.0 / lens
    tv = th * size[1] / size[0]
    lo = [min(p.dot(ax) for p in pts) for ax in (right, up)]
    hi = [max(p.dot(ax) for p in pts) for ax in (right, up)]
    mid = sum(pts, Vector()) / len(pts)
    target = mid + right * ((lo[0] + hi[0]) / 2 - mid.dot(right)) + up * ((lo[1] + hi[1]) / 2 - mid.dot(up))
    for _ in range(4):
        dist = 0
        for p in pts:
            r = p - target
            dist = max(dist, abs(r.dot(right)) * margin / th + r.dot(back), abs(r.dot(up)) * margin / tv + r.dot(back))
        sx = [(p - target).dot(right) / (dist - (p - target).dot(back)) for p in pts]
        sy = [(p - target).dot(up) / (dist - (p - target).dot(back)) for p in pts]
        target += right * (max(sx) + min(sx)) / 2 * dist + up * (max(sy) + min(sy)) / 2 * dist
    cam.location = target + back * dist
    cam.rotation_euler = q.to_euler()
    scn.render.resolution_x, scn.render.resolution_y = size
    scn.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=SCENE)
    return path


def corners(x0, x1, y0, y1, z0, z1):
    return [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]


# Где стоит фигура, что снимать крупно (ракурс и рамка) и место в общем кадре.
PEOPLE = {'ship_a': (1.7, -4.6, 0), 'ship_b': (3.7, -6.9, 0), 'ship_c': (4.1, -3.6, 0)}
CLOSE = {'ship_a': (16, 8, corners(-1.3, 1.3, -2.1, -1.6, 4.5, 7.15)),
         'ship_b': (42, 15, corners(-0.4, 1.9, -7.8, -4.7, 2.3, 4.9)),
         'ship_c': (52, 27, corners(-0.3, 2.3, -5.3, -1.2, 2.7, 4.3))}
ROW = {'ship_a': -15.0, 'ship_b': 0.0, 'ship_c': 14.0}


def shoot_all(only=None, views=('main', 'side', 'close', 'all')):
    """Три снимка на каждый построенный корабль и общий кадр, в shots/ рядом со скриптом."""
    stage()
    have = [n for n in PEOPLE if n in bpy.data.collections and bpy.data.collections[n].objects]
    humans = collection('people', clear=True)
    for n in have:
        human(humans, PEOPLE[n]).name = 'human_' + n
    out = os.path.join(_HERE, 'shots')
    done = []
    for n in have:
        if only and n not in only:
            continue
        stem = os.path.join(out, n.replace('_', '-'))
        if 'main' in views:
            done.append(shoot(stem + '.jpg', [n], 40, 8, 58))
        if 'side' in views:
            done.append(shoot(stem + '-side.jpg', [n], 90, 4, 90))
        if 'lods' in views:
            # Три уровня рядом, поперёк взгляда: слева LOD0, в середине LOD1, справа LOD2.
            a = math.radians(40)
            right = V(math.cos(a), math.sin(a), 0)
            moved = [(ob, right * 12.5 * lod_of(ob)) for ob in bpy.data.collections[n].objects if ob.type == 'MESH']
            for ob, shift in moved:
                ob.location += shift
            done.append(shoot(stem + '-lods.jpg', [n], 40, 8, 70, 1.04, lods=True))
            for ob, shift in moved:
                ob.location -= shift
        if 'close' in views:
            doors = [(ob, ob.rotation_euler.copy()) for ob in bpy.data.collections[n].objects
                     if 'swing' in ob and lod_of(ob) == 0]
            for ob, rest in doors:
                swing = Matrix.Rotation(math.radians(55) * ob['swing'], 3, 'Z')
                ob.rotation_euler = (rest.to_matrix() @ swing).to_euler()
            az, el, box = CLOSE[n]
            done.append(shoot(stem + '-close.jpg', [n], az, el, 70, 1.04, box))
            for ob, was in doors:
                ob.rotation_euler = was
    if len(have) == 3 and 'all' in views:
        # Общий кадр: корабли временно разъезжаются в ряд поперёк взгляда.
        a = math.radians(40)
        right = V(math.cos(a), math.sin(a), 0)
        moved = []
        for n in have:
            shift = right * ROW[n]
            obs = list(bpy.data.collections[n].objects)
            obs += [bpy.data.objects[k] for k in ('human_' + n, 'btv_cab_' + n) if k in bpy.data.objects]
            for ob in obs:
                ob.location += shift
                moved.append((ob, shift))
        done.append(shoot(os.path.join(out, 'ships.jpg'), have, 40, 8, 58, 1.04))
        for ob, shift in moved:
            ob.location -= shift
    return done


if os.path.basename(__file__) == 'scene.py':
    result = {'shots': shoot_all()}
