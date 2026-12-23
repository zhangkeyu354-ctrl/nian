"""骷髅王幽灵船甲板渲染（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <deck-p|deck-w|sky> <base|glow|dawn> <输出.png> <倍率>
甲板是透明底，天和海另外一层，网页让两层错开慢慢摇，船就晃起来了。
glow 只有灯火，网页叠上去改明暗；dawn 是终局的日出。"""
import bpy, math, sys, numpy as np
from mathutils import Vector
what, layer, out, q = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
SKY = what == 'sky'; P = what == 'deck-p'; GLOW = layer == 'glow'; DAWN = layer == 'dawn'
W, H = (2000, 1300) if SKY else (900, 1950) if P else (1920, 1200)
R = np.random.RandomState(7)

def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 64 if q == 1 else 20; s.cycles.use_denoising = True
s.cycles.max_bounces = 5; s.render.resolution_x = int(W * q); s.render.resolution_y = int(H * q)
s.render.film_transparent = not SKY and not GLOW
s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if s.render.film_transparent else 'RGB'
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35

# ---------- 天空（同时当环境光） ----------
wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True
N, L = wd.node_tree.nodes, wd.node_tree.links
def node(t, **k):
    n = N.new('ShaderNode' + t)
    for a, b in k.items():
        if a.startswith('i'): n.inputs[int(a[1:])].default_value = b
        else: setattr(n, a, b)
    return n
def world():
    bg = N['Background']
    if GLOW: bg.inputs[1].default_value = 0; return
    tc = node('TexCoord'); d = tc.outputs['Generated']; sep = node('SeparateXYZ'); L.new(d, sep.inputs[0])
    ramp = node('ValToRGB'); e = ramp.color_ramp.elements
    cols = [(0, '#ffb45e'), (.06, '#ff8a5a'), (.18, '#c65f7c'), (.42, '#4c4a8c'), (1, '#20305e')] if DAWN else [(0, '#4fd0b0'), (.05, '#2a9a92'), (.16, '#13606c'), (.4, '#0b2f45'), (1, '#071a2c')]
    e[0].position, e[1].position = cols[0][0], cols[-1][0]; e[0].color, e[1].color = (*lin(cols[0][1]), 1), (*lin(cols[-1][1]), 1)
    for p, c in cols[1:-1]: x = e.new(p); x.color = (*lin(c), 1)
    L.new(sep.outputs[2], ramp.inputs[0])
    # 云：按视线投到头顶的平面上，越靠近天边压得越扁
    dv = node('Math', operation='ADD', i1=.13); L.new(sep.outputs[2], dv.inputs[0])
    dd = node('Combine' + 'XYZ'); [L.new(dv.outputs[0], dd.inputs[i]) for i in range(3)]
    vm = node('VectorMath', operation='DIVIDE'); L.new(d, vm.inputs[0]); L.new(dd.outputs[0], vm.inputs[1])
    def cloud(scale, lo, hi, dist, off):
        mp = node('Mapping'); mp.inputs[1].default_value = off; mp.inputs[3].default_value = (1, .8, 1); L.new(vm.outputs[0], mp.inputs[0])
        n = node('TexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 9; n.inputs['Roughness'].default_value = .58; n.inputs['Distortion'].default_value = dist
        L.new(mp.outputs[0], n.inputs['Vector']); r = node('MapRange', i1=lo, i2=hi); r.interpolation_type = 'SMOOTHSTEP'; L.new(n.outputs[0], r.inputs[0]); return r.outputs[0]
    mask, shade = cloud(.62, .38, .58, .5, (3.1, 1.2, 0)), cloud(1.0, .36, .68, .8, (3.2, 1.05, 0))
    cr = node('ValToRGB'); e = cr.color_ramp.elements
    a, b, c = ('#5a3b62', '#d9705f', '#ffd98e') if DAWN else ('#04121f', '#0f4351', '#5fbda6')
    e[0].color, e[1].color = (*lin(a), 1), (*lin(c), 1); x = e.new(.55); x.color = (*lin(b), 1); L.new(shade, cr.inputs[0])
    mix = node('MixRGB'); k = node('Math', operation='MULTIPLY', i1=.93); L.new(mask, k.inputs[0]); L.new(k.outputs[0], mix.inputs[0]); L.new(ramp.outputs[0], mix.inputs[1]); L.new(cr.outputs[0], mix.inputs[2])
    # 月亮（日出时是太阳）
    md = Vector((.0 if DAWN else -.15, 1, .035 if DAWN else .2)).normalized(); dot = node('VectorMath', operation='DOT_PRODUCT'); L.new(d, dot.inputs[0]); dot.inputs[1].default_value = md
    last = mix.outputs[0]
    for lo, hi, col, st, pw in ((.9, 1, '#ff9a4a' if DAWN else '#2f9f93', .9, 3), (.985, 1, '#ffd58a' if DAWN else '#8ff0cf', 1.0, 3), (.99905 if not DAWN else .9983, .99915 if not DAWN else .9985, '#fff2c8' if DAWN else '#f0fff2', 5 if DAWN else 2.0, 1)):
        r = node('MapRange', i1=lo, i2=hi); L.new(dot.outputs['Value'], r.inputs[0]); po = node('Math', operation='POWER', i1=float(pw)); L.new(r.outputs[0], po.inputs[0])
        m = node('MixRGB', blend_type='ADD'); L.new(po.outputs[0], m.inputs[0]); L.new(last, m.inputs[1]); m.inputs[2].default_value = (*[v * st for v in lin(col)], 1)
        if pw == 1 and not DAWN:   # 月面的暗斑
            no = node('TexNoise'); no.inputs['Scale'].default_value = 34; no.inputs['Detail'].default_value = 4; L.new(d, no.inputs['Vector']); mr = node('ValToRGB'); e = mr.color_ramp.elements; e[0].position, e[1].position = .38, .62; e[0].color, e[1].color = (.42, .62, .56, 1), (1.0, 1.1, 1.0, 1); L.new(no.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], m.inputs[2])
        last = m.outputs[0]
    L.new(last, bg.inputs[0]); bg.inputs[1].default_value = (1.0 if DAWN else .95) if SKY else (1.5 if DAWN else .85)
world()

def mat(name, c, rough=.5, metal=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def grain(m, stretch, cols, scale=2.2, bump=.35, rnd=True):
    """木纹：顺着长边拉长的噪声；每块板随机深浅"""
    n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    oi = n.new('ShaderNodeObjectInfo'); ad = n.new('ShaderNodeVectorMath'); l.new(tc.outputs['Object'], ad.inputs[0])
    sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs[0].default_value = (17, 9, 5); l.new(oi.outputs['Random'], sc.inputs['Scale']); l.new(sc.outputs[0], ad.inputs[1])
    no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 9; no.inputs['Distortion'].default_value = .6
    l.new(ad.outputs[0], mp.inputs[0]); l.new(mp.outputs[0], no.inputs['Vector'])
    cr = n.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .3, .72; e[0].color, e[1].color = (*lin(cols[0]), 1), (*lin(cols[1]), 1); l.new(no.outputs[0], cr.inputs[0])
    hs = n.new('ShaderNodeHueSaturation'); mr = n.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .72; mr.inputs[4].default_value = 1.25; l.new(oi.outputs['Random'], mr.inputs[0]); l.new(mr.outputs[0], hs.inputs['Value']); l.new(cr.outputs[0], hs.inputs['Color'])
    l.new((hs if rnd else cr).outputs[0], p.inputs['Base Color'])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .02; l.new(no.outputs[0], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal']); return m
def emit(c, e):
    m = mat('em', '#000000'); p = m.node_tree.nodes['Principled BSDF']; p.inputs['Emission Color'].default_value = (*lin(c), 1); p.inputs['Emission Strength'].default_value = e; return m
def link(o, m=None, smooth=True):
    if o.name not in bpy.context.collection.objects: bpy.context.collection.objects.link(o)
    if m: o.data.materials.append(m)
    if smooth and o.type == 'MESH': o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def box(loc, dim, m, bevel=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; return link(o, m)
def lathe(profile, loc, m, seg=40, rot=(0, 0, 0)):
    r = np.array(profile); n = len(r); a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V = [(p[0] * math.cos(t), p[0] * math.sin(t), p[1]) for p in r for t in a]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    me = bpy.data.meshes.new('l'); me.from_pydata(V, [], F); o = bpy.data.objects.new('l', me); o.location = loc; o.rotation_euler = rot; return link(o, m)
def curve(pts, r, m, cyclic=False):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3
    sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic
    for a, b in zip(sp.points, pts): a.co = (*b, 1)
    o = bpy.data.objects.new('c', c); c.materials.append(m); bpy.context.collection.objects.link(o); return o
def rope(pts, r, m, turns=9):
    """两股拧起来的绳子"""
    p = np.array(pts, float); seg = np.linalg.norm(np.diff(p, axis=0), axis=1); t = np.r_[0, np.cumsum(seg)]; n = max(24, int(t[-1] / r * 1.6)); u = np.linspace(0, t[-1], n)
    c = np.stack([np.interp(u, t, p[:, i]) for i in range(3)], 1); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    a = np.cross(d, [0.13, .21, .97]); a /= np.linalg.norm(a, axis=1)[:, None] + 1e-9; b = np.cross(d, a); f = u / r / 1.7
    for k in (0, math.pi): curve((c + r * .52 * (np.cos(f + k)[:, None] * a + np.sin(f + k)[:, None] * b)).tolist(), r * .62, m)
def light(kind, loc, to, e, c, size, **k):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); return o
def camera(loc, pitch, fov):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o
    o.location = loc; o.rotation_euler = (math.radians(90 + pitch), 0, 0); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); c.clip_end = 3000; return o

if SKY:
    camera((0, 0, 7), -5, 54)
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; m = o.modifiers.new('o', 'OCEAN')
    m.geometry_mode = 'GENERATE'; m.repeat_x = m.repeat_y = 9; m.resolution = 15 if q == 1 else 11; m.spatial_size = 90; m.wave_scale = 2.6; m.choppiness = 1.25; m.wind_velocity = 17; m.time = 3; m.random_seed = 4
    o.location = (-405, -20, 0)
    sea = mat('sea', '#04262e' if not DAWN else '#2a3558', .13, 0, IOR=1.33, Specular_IOR_Level=.7, Emission_Strength=1.0); sea.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*lin('#0b3a40' if not DAWN else '#5a3a58'), 1); link(o, sea)
    n, l = sea.node_tree.nodes, sea.node_tree.links; no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = .9; no.inputs['Detail'].default_value = 6; b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .35; b.inputs['Distance'].default_value = .5
    tc = n.new('ShaderNodeTexCoord'); l.new(tc.outputs['Object'], no.inputs['Vector']); l.new(no.outputs[0], b.inputs['Height']); l.new(b.outputs[0], n['Principled BSDF'].inputs['Normal'])
    # 远处的幽灵船：剪影、破帆、亮着的舷窗
    dark = mat('hull', '#071318' if not DAWN else '#2b2036', .8); sail = mat('sail', '#12313a' if not DAWN else '#7a4b55', .9); lamp = emit('#ffb648', 9 if not DAWN else 2)
    def ship(x, y, k, flip=1):
        V, F = [], []; n = 26
        for i in range(n):
            t = i / (n - 1) * 2 - 1; top = 3.0 + 2.6 * abs(t) ** 2.4 + (1.6 if t < -.62 else 0); w = 2.2 * (1 - abs(t) ** 3) + .05
            for yy, zz in ((-w, top), (-w * .8, 1.2), (0, -1.5), (w * .8, 1.2), (w, top)): V.append((x + flip * t * 11 * k, y + yy * k, zz * k))
            if i: a = 5 * i; F += [(a - 5 + j, a - 4 + j, a + 1 + j, a + j) for j in range(4)] + [(a - 5, a, a + 4, a - 1)]
        me = bpy.data.meshes.new('s'); me.from_pydata(V, [], F); link(bpy.data.objects.new('s', me), dark, False)
        for mx, h in ((-6, 17), (0, 21), (5.6, 17)):
            curve([(x + flip * mx * k, y, 2 * k), (x + flip * mx * k, y, h * k)], .22 * k, dark)
            for z0, z1, w in ((5, 10.5, 4.6), (11.2, 15.4 if h > 18 else 14.4, 3.5)) + (((16, 19.3, 2.4),) if h > 18 else ()):
                V, F = [], []; r = np.random.RandomState(int(mx * 10 + z0 * 7 + 99))
                for i in range(13):
                    u = i / 12 * 2 - 1; rag = r.uniform(0, .28) * (z1 - z0)
                    for j in range(5): v = j / 4; V.append((x + flip * (mx + u * w * .5 * (1 + .12 * (1 - v)) + 1.0 * math.sin(math.pi * v)) * k, y - .6 * k + math.cos(u * 1.4) * .8 * k, (z1 - (z1 - z0 - rag) * v) * k))
                    if i: a = 5 * i; F += [(a - 5 + g, a - 4 + g, a + 1 + g, a + g) for g in range(4)]
                me = bpy.data.meshes.new('s'); me.from_pydata(V, [], F); link(bpy.data.objects.new('s', me), sail)
                curve([(x + flip * (mx - w * .55) * k, y - .5 * k, z1 * k), (x + flip * (mx + w * .55) * k, y - .5 * k, z1 * k)], .12 * k, dark)
        curve([(x + flip * 10 * k, y, 5 * k), (x + flip * 16 * k, y, 8.5 * k)], .2 * k, dark)
        for i in range(6): bpy.ops.mesh.primitive_uv_sphere_add(radius=.32 * k, location=(x + flip * (-7 + 2.6 * i) * k, y - 2.3 * k, 2.6 * k), segments=8, ring_count=6); link(bpy.context.object, lamp)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.6 * k, location=(x - flip * 11 * k, y, 8 * k), segments=8, ring_count=6); link(bpy.context.object, lamp)
    ship(34, 210, 1.15, -1); ship(-150, 430, 1.1, 1); ship(170, 520, 1.1, -1)
    if DAWN: light('SUN', (0, 100, 12), (0, 0, 0), 2.5, (1, .6, .35), .05)
    else: light('SUN', (-30, 200, 42), (0, 0, 0), .11, (.6, 1, .85), .09)
else:
    # ---------- 甲板 ----------
    hw = 2.25 if P else 5.2; BOW = 11.5 if P else 12.5
    cam = camera((0, -4.6, 5.3), -27.5 if P else -26, 74 if P else 62)
    wid = lambda y: hw * math.sqrt(max(0, 1 - max(0, (y + 1) / (BOW + 1)) ** 2.3))
    dark, lite = ('#2a1309', '#7a4524'), ('#3a1b0e', '#94572e')
    plank = grain(mat('plank', '#5a3018', .5, Coat_Weight=.18, Coat_Roughness=.3), (5, .5, 5), dark)
    side = grain(mat('side', '#5a2c16', .55), (.6, .6, 6), ('#351a0f', '#86492a')); railm = grain(mat('rail', '#6b3a1c', .4, Coat_Weight=.3), (1, 1, 1), ('#43200f', '#9c5b2f'))
    brass = mat('brass', '#d79a45', .28, 1); iron = mat('iron', '#23262b', .42, .85); ropem = mat('rope', '#b08a58', .9); gold = mat('gold', '#f0b04a', .22, 1)
    red = mat('red', '#8c1620', .75, Sheen_Weight=.6); bone = mat('bone', '#d9c9a4', .6, Subsurface_Weight=.2)
    pw = .42; n = int(math.ceil(hw / pw)) + 1
    for i in range(-n, n + 1):
        x = i * pw; ys = -9 + R.uniform(0, 3)
        end = next((y for y in np.arange(BOW, -9, -.1) if wid(y) > abs(x) - pw * .3), None)
        if end is None: continue
        y = -9.0
        while y < end:
            l = min(R.uniform(3, 5), end - y)
            if l > .1:
                box((x, y + l / 2, -.05 + R.uniform(-.006, .006)), (pw - .018, l - .02, .1), plank, .012)
                for yy in (y + .12, y + l - .12):
                    for dx in (-.11, .11): bpy.ops.mesh.primitive_uv_sphere_add(radius=.02, location=(x + dx, yy, .0), segments=8, ring_count=4); link(bpy.context.object, iron)
            y += l
    box((0, 1, -.16), (hw * 2.1, 22, .05), mat('gap', '#0a0503', .9), .01) if P else box((0, -1, -.16), (hw * 2.1, 14, .05), mat('gap', '#0a0503', .9), .01)
    # 船舷：顺着船头收拢的板墙、扶手、立柱
    ys = np.r_[np.linspace(-9, 4, 20), np.linspace(4, BOW, 60)[1:]]
    def wall(z0, z1, off, th, m, up=lambda y: 0):
        for sx in (-1, 1):
            V, F = [], []
            for y in ys:
                w = wid(y) + off; u = up(y)
                for dx, z in ((0, z0), (0, z1), (th, z1), (th, z0)): V.append((sx * (w + dx), y + (dx if y > BOW - 1.5 else 0), z + u))
            for i in range(1, len(ys)): a = 4 * i; F += [(a - 4 + j, a - 4 + (j + 1) % 4, a + (j + 1) % 4, a + j) for j in range(4)]
            me = bpy.data.meshes.new('w'); me.from_pydata(V, [], F); o = link(bpy.data.objects.new('w', me), m, False); b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 2; b.limit_method = 'ANGLE'
    sheer = lambda y: .55 * max(0, (y - 1) / (BOW - 1)) ** 2
    wall(-.1, .3, 0, .16, side); wall(.31, .62, .02, .14, side, sheer); wall(.63, .92, .0, .16, side, sheer); wall(.95, 1.08, -.1, .36, railm, sheer); wall(.60, .66, -.03, .1, brass, sheer)
    for sx in (-1, 1):
        y = -7.0
        while y < BOW - 1.2:
            w = wid(y); box((sx * (w - .03), y, .5 + sheer(y) * .6), (.15, .17, 1.05 + sheer(y)), railm, .03)
            bpy.ops.mesh.primitive_uv_sphere_add(radius=.055, location=(sx * (w - .11), y, .78 + sheer(y)), segments=16, ring_count=8); link(bpy.context.object, brass); y += 1.35
    curve([(0, BOW - 1.5, .9), (0, BOW + 6, 3.3)], .2, railm); [rope([(.26 * math.cos(t), BOW + a, .95 + (a + 1.5) * .32 + .26 * math.sin(t)) for t in np.linspace(0, 6.28 * 3, 40)], .05, ropem) for a in (.2, 2.2)]
    rope([(0, BOW + 5.5, 3.1), (0, BOW - 4, 11)], .05, ropem)
    # 索具
    def shroud(sx, y0, y1, top, ty, tx):
        k = 3 if P else 5; base = [Vector((sx * (wid(y) + .12), y, 1.05 + sheer(y))) for y in np.linspace(y0, y1, k)]; tip = [Vector((sx * tx, ty + .12 * i, top)) for i in range(k)]
        for a, b in zip(base, tip): rope([a, b], .024 if P else .035, ropem); lathe([(0, -.1), (.09, -.06), (.1, 0), (.09, .06), (0, .1)], a + Vector((0, 0, .12)), iron, 14, (0, math.pi / 2, 0))
        for f in np.arange(.06, .95, .055): rope([base[i].lerp(tip[i], f) for i in range(k)], .014 if P else .02, ropem)
    if P: shroud(-1, 2.6, 5.4, 9, 3.6, 1.5); shroud(1, 2.6, 5.4, 9, 3.6, 1.5)
    else: shroud(-1, 1.6, 4.6, 10, 2.8, 2.6); shroud(1, 1.6, 4.6, 10, 2.8, 2.6)
    # 灯笼
    flame = emit('#ff9a3a', 34); lamps = []; glassm = mat('glass', '#ffb765', .25, 0, Transmission_Weight=.0, Emission_Strength=1.6); glassm.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*lin('#ff9e3d'), 1)
    def lantern(x, y, z, k=1.0, e=120, post=True, sx=1):
        if post:
            curve([(x + sx * .42, y, .2), (x + sx * .42, y, z + .75 * k), (x + sx * .36, y, z + .95 * k), (x + sx * .2, y, z + 1.03 * k), (x, y, z + .98 * k)], .045 * k, iron)
        curve([(x, y, z + .98 * k), (x, y, z + .62 * k)], .015, iron)
        g = lathe([(0, 0), (.16 * k, 0), (.2 * k, .22 * k), (.15 * k, .44 * k), (0, .44 * k)], (x, y, z), glassm, 6); g.visible_shadow = False
        lathe([(0, -.08 * k), (.12 * k, -.08 * k), (.21 * k, -.02 * k), (.21 * k, .02 * k), (0, .02 * k)], (x, y, z), brass, 6); lathe([(.23 * k, .42 * k), (.2 * k, .47 * k), (.08 * k, .6 * k), (.05 * k, .64 * k), (0, .66 * k)], (x, y, z), brass, 6)
        for t in range(6): a = t * math.pi / 3; curve([(x + .17 * k * math.cos(a), y + .17 * k * math.sin(a), z), (x + .21 * k * math.cos(a), y + .21 * k * math.sin(a), z + .22 * k), (x + .16 * k * math.cos(a), y + .16 * k * math.sin(a), z + .44 * k)], .014 * k, brass)
        if not DAWN: light('POINT', (x - sx * .1, y - .1, z + .1), (0, 0, 0), e * (.55 if not GLOW else 1), (1, .55, .22), .14)
        lamps.append((x, y, z + .22 * k))
    if P: lantern(-1.62, 3.0, 1.75, 1.25, 150, True, -1); lantern(1.62, 3.0, 1.75, 1.25, 150, True, 1); None
    else: lantern(-4.35, 2.6, 1.8, 1.4, 330, True, -1); lantern(4.35, 2.6, 1.8, 1.4, 330, True, 1); lantern(-2.3, 9.2, 1.9, 1.3, 110, True, -1); lantern(2.3, 9.2, 1.9, 1.3, 110, True, 1)
    # 摆设
    def barrel(x, y, k=1.0, lie=None):
        z = np.linspace(0, 1.15, 16); r = .36 + .09 * np.sin(np.pi * z / 1.15); rot = (0, 0, R.uniform(0, 6)) if lie is None else (math.pi / 2, 0, lie); zz = 0 if lie is None else .42 * k
        lathe([(0, 0)] + [(a * k, b * k) for a, b in zip(r, z)] + [(.33 * k, 1.15 * k), (.32 * k, 1.1 * k), (0, 1.1 * k)], (x, y, zz), side, 32, rot)
        for h in (.12, .36, .8, 1.03): q_ = .365 + .09 * math.sin(math.pi * h / 1.15); lathe([(q_ * k, (h - .04) * k), ((q_ + .018) * k, (h - .035) * k), ((q_ + .018) * k, (h + .035) * k), (q_ * k, (h + .04) * k)], (x, y, zz), iron, 32, rot)
    def coil(x, y, r, n=4):
        for j in range(n): rope([((x + (r - .015 * j) * math.cos(t)), y + (r - .015 * j) * math.sin(t), .06 + .1 * j) for t in np.linspace(0, 6.3, 60)], .06, ropem)
        rope([(x + r * math.cos(t) * (1 + t * .12), y - r * .9 * math.sin(t) * (1 + t * .15), .06) for t in np.linspace(0, 2.6, 30)], .06, ropem)
    def crate(x, y, k, rot):
        o = box((x, y, .35 * k), (.66 * k, .66 * k, .66 * k), side, .015, (0, 0, rot)); c, si = math.cos(rot), math.sin(rot)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): dx, dy = a * .32 * k, b * .32 * k; box((x + dx * c - dy * si, y + dx * si + dy * c, .35 * k), (.1 * k, .1 * k, .72 * k), railm, .012, (0, 0, rot))
        for h in (.05, .65):
            for a in range(4): t = rot + a * math.pi / 2; box((x + .33 * k * math.cos(t), y + .33 * k * math.sin(t), h * k), (.06 * k, .7 * k, .1 * k), railm, .01, (0, 0, t))
    def balls(x, y, k=1):
        for dz, pts in ((0, [(i, j) for i in range(3) for j in range(3)]), (1, [(i + .5, j + .5) for i in range(2) for j in range(2)]), (2, [(1, 1)])):
            for i, j in pts: bpy.ops.mesh.primitive_uv_sphere_add(radius=.13 * k, location=(x + (i - 1) * .26 * k, y + (j - 1) * .26 * k, .13 * k + dz * .18 * k), segments=20, ring_count=12); link(bpy.context.object, iron)
    def cannon(sx, y):
        w = wid(y); x = sx * (w - 1.0)
        pr = [(0, -.95), (.07, -.93), (.09, -.86), (.05, -.8), (.2, -.72), (.24, -.66), (.24, -.5), (.2, -.48), (.185, .1), (.21, .12), (.21, .18), (.17, .2), (.145, .85), (.19, .92), (.19, 1.0), (.1, 1.0), (.09, .7), (0, .7)]
        lathe(pr, (x, y, .62), iron, 32, (0, sx * (math.pi / 2 - .06), 0))
        for d in (-.23, .23): box((x - sx * .2, y + d, .36), (1.05, .1, .34), railm, .03); [lathe([(0, -.05), (.17, -.05), (.17, .05), (0, .05)], (x - sx * .2 + a, y + d * 1.35, .17), side, 24, (math.pi / 2, 0, 0)) for a in (-.36, .36)]
        box((x - sx * .2, y, .3), (1.0, .5, .1), railm, .02)
    def chest(x, y, rot, k=1.0):
        c, si = math.cos(rot), math.sin(rot); T = lambda a, b, z: (x + (a * c - b * si) * k, y + (a * si + b * c) * k, z * k)
        box(T(0, 0, .24), (1.0 * k, .62 * k, .48 * k), side, .02, (0, 0, rot))
        for a in (-.44, 0, .44): box(T(a, 0, .24), (.09 * k, .66 * k, .5 * k), gold, .012, (0, 0, rot))
        for z in (.03, .47): box(T(0, 0, z), (1.04 * k, .66 * k, .06 * k), gold, .012, (0, 0, rot))
        V, F = [], []; n = 14
        for i in range(n):
            a = math.pi * i / (n - 1) * .95; r = .33; yy, zz = .33 - r + r * math.cos(a) + .3, .5 + .12 + r * math.sin(a) + .16
            yy = .34 + .33 * math.sin(a) * .9; zz = .52 + .33 - .33 * math.cos(a)
            for xx in (-.5, .5): V.append(T(xx, yy, zz))
            if i: b = 2 * i; F.append((b - 2, b - 1, b + 1, b))
        me = bpy.data.meshes.new('lid'); me.from_pydata(V, [], F); o = link(bpy.data.objects.new('lid', me), side); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .05
        r = np.random.RandomState(3); jew = [mat('g1', '#d01030', .05, 0, Coat_Weight=1), mat('g2', '#10b080', .05, 0, Coat_Weight=1), mat('g3', '#2060e0', .05, 0, Coat_Weight=1)]
        for i in range(170):
            a, b = r.uniform(-.44, .44), r.uniform(-.27, .27); z = .47 + .16 * (1 - (a / .5) ** 2) * (1 - (b / .33) ** 2) + r.uniform(0, .05); lathe([(0, 0), (.055 * k, 0), (.06 * k, .006), (.055 * k, .014), (0, .014)], T(a, b, z), gold, 14, (r.uniform(-.7, .7), r.uniform(-.7, .7), 0))
        for i in range(9): bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.06 * k, location=T(r.uniform(-.35, .35), r.uniform(-.22, .1), .66)); link(bpy.context.object, jew[i % 3], False)
        for i in range(26): a, b = r.uniform(-.8, .8), r.uniform(-.75, -.36); lathe([(0, 0), (.055 * k, 0), (.06 * k, .006), (.055 * k, .014), (0, .014)], T(a, b, .01 + .01 * (i % 3)), gold, 14, (r.uniform(-.1, .1), r.uniform(-.1, .1), 0))
    if P:
        barrel(-1.75, 4.6, .95); barrel(-1.25, 5.6, .85); crate(1.6, 4.9, .95, .3); crate(1.2, 6.2, .8, -.2); coil(-1.55, .6, .32, 3); balls(1.65, .7, .95); chest(1.35, -2.35, -.5, .8); coil(-1.45, -2.6, .4, 4); barrel(1.75, 2.0, .8)
    else:
        cannon(-1, 4.6); cannon(1, 4.6); cannon(-1, .4); cannon(1, .4); barrel(-4.3, 6.4); barrel(-3.7, 7.2, .9); crate(4.2, 6.6, 1.1, .3); crate(3.5, 7.4, .9, -.2); balls(-3.6, 1.9, 1.1); balls(3.6, 1.9, 1.1); coil(-4.4, -1.4, .42, 4); chest(4.0, -1.55, -.45, 1.05); coil(2.0, 8.2, .4, 3); barrel(-4.9, 1.9, .9)
        rope([(-3.6 + .5 * math.sin(t * 2), -2.4 + t * .25, .06) for t in np.linspace(0, 5, 60)], .05, ropem)
    if not GLOW:
        if DAWN: light('SUN', (0, 40, 9), (0, 0, 0), 5.5, (1, .62, .36), .03); light('AREA', (0, -4, 9), (0, 1, 0), 380, (.75, .65, 1), 8)
        else: light('SUN', (-14, 40, 26), (0, 0, 0), 1.7 if P else 2.3, (.45, .95, .85), .03); light('AREA', (0, -5, 10), (0, 1, 0), 330, (.55, .72, 1), 8)
    if not DAWN: light('AREA', (0, 1.0, 6.5), (0, 0, 0), (90 if P else 240) * (1 if GLOW else .8), (1, .62, .3), 1.6)
    bpy.context.view_layer.update()
    from bpy_extras.object_utils import world_to_camera_view as wcv
    print('LAMPS', what, [(round(v.x * 100, 2), round(100 - v.y * 100, 2)) for v in (wcv(s, cam, Vector(f)) for f in lamps)], 'HORIZON', round(100 - wcv(s, cam, Vector((0, 1e6, 5.3))).y * 100, 2))
s.render.filepath = out; bpy.ops.render.render(write_still=True)
