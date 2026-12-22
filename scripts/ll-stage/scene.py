"""情书夜书房渲染（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <p|w> <base|glow> <输出.png> <倍率>
base 是整间书房；glow 只有烛光，网页把它叠在上面做烛火明暗。"""
import bpy, math, sys, numpy as np
from mathutils import Vector
mode, layer, out, q = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
P = mode == 'p'
W, H = (900, 1800) if P else (1920, 1200)

def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 56 if q == 1 else 24; s.cycles.use_denoising = True
s.cycles.max_bounces = 5; s.render.resolution_x = int(W * q); s.render.resolution_y = int(H * q)
s.render.image_settings.file_format = 'PNG'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .28
wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True
bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.10, .09, .16, 1); bg.inputs[1].default_value = .55 if layer == 'base' else 0
MOON = 1 if layer == 'base' else 0
CANDLE = .75 if layer == 'base' else 1

def mat(name, c, rough=.5, metal=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def noise_bump(m, scale, strength, dist=.02, stretch=(1, 1, 1), mix=None):
    N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 8
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
    L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], no.inputs['Vector']); L.new(no.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    if mix:
        cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements
        e[0].position, e[1].position = .32, .7; e[0].color = (*lin(mix[0]), 1); e[1].color = (*lin(mix[1]), 1)
        L.new(no.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], p.inputs['Base Color'])
    return m
gold = mat('gold', '#d9a04e', .27, 1)
walnut = noise_bump(mat('walnut', '#4a2817', .42, Coat_Weight=.15, Coat_Roughness=.35), 2.0, .1, .01, (.35, 6, 6), ('#2a140b', '#6b3b20'))
leather = noise_bump(mat('leather', '#5c1626', .52, Sheen_Weight=.25), 26, .28, .012, mix=('#56121f', '#7e2234'))
paper = noise_bump(mat('paper', '#ecd9b4', .8), 40, .08, .004)
wax = mat('wax', '#a3172e', .3, Subsurface_Weight=.2, Coat_Weight=.4)
stone = noise_bump(mat('stone', '#5d5666', .9), 5, .5, .05, mix=('#4b4456', '#6d6474'))
candlewax = mat('cw', '#f3e2bd', .5, Subsurface_Weight=.5)
glass = mat('ink', '#10131f', .08, Coat_Weight=1)

def add(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def box(loc, dim, m, bevel=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; return add(o, m)
def lathe(profile, loc, m, seg=48):
    r = np.array(profile); n = len(r); a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V = [(p[0] * math.cos(t), p[0] * math.sin(t), p[1]) for p in r for t in a]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    me = bpy.data.meshes.new('l'); me.from_pydata(V, [], F); o = bpy.data.objects.new('l', me); o.location = loc; bpy.context.collection.objects.link(o); return add(o, m)
def curve(pts, r, m, cyclic=False, loc=(0, 0, 0)):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 3
    sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic
    for a, b in zip(sp.points, pts): a.co = (*b, 1)
    o = bpy.data.objects.new('c', c); o.location = loc; c.materials.append(m); bpy.context.collection.objects.link(o); return o
def light(kind, loc, to, e, c, size, **k):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    if kind == 'SPOT': d.spot_size = k['ang']; d.spot_blend = 1
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)

hw = 3.6 if P else 7.6                     # 桌面可见半宽
BACK = 4.2                                 # 桌子后沿
# 书桌
box((0, -1.4, -.2), (hw * 2 + (3 if mode == "p" else 9), BACK * 2 + 2.8, .4), walnut, .09)
# 皮垫与烫金框
mw, y0, y1 = (2.62, -6.3, 2.7) if P else (5.0, -5.2, 2.5)
box((0, (y0 + y1) / 2, .02), (mw * 2, y1 - y0, .06), leather, .028)
def rect(w, a, b, r, inset, notch=.0):
    w -= inset; a += inset; b -= inset; pts = []
    for cx, cy, st in ((w, b, 0), (-w, b, 90), (-w, a, 180), (w, a, 270)):
        sx, sy = (1 if cx > 0 else -1), (1 if cy == b else -1)
        for t in np.linspace(0, 90, 10):     # 内凹圆角
            an = math.radians(st + 270 - t) if False else math.radians(st + 180 + (90 - t))
            pts.append((cx + notch * math.cos(an), cy + notch * math.sin(an), .055))
    return pts
curve(rect(mw, y0, y1, 0, .16, .3), .013, gold, True); curve(rect(mw, y0, y1, 0, .27, .3), .006, gold, True)
for sx in (-1, 1):                          # 四角卷草
    for cy, sy in ((y1, 1), (y0, -1)):
        for k in range(3):
            t = np.linspace(0, 4.4, 40); r = .05 + .038 * t * (1 + .25 * k); a = t + k * 1.4
            curve([(sx * (mw - .62 - .17 * k) + sx * x * math.cos(b), cy - sy * (.62 + .15 * (2 - k)) + sy * x * math.sin(b), .056) for x, b in zip(r, a)], .013, gold)
# 墙、拱窗
zc = 5.0; ww = 1.55 if P else 1.9; wy = 6.6
def arch(w, h, n=24):
    r = [(-w, 0), (-w, h)] + [(-w * math.cos(t), h + w * 1.15 * math.sin(t)) for t in np.linspace(0, math.pi, n)][1:-1] + [(w, h), (w, 0)]
    return r
def window(cx, w, h, z0):
    a = arch(w, h)
    for k, (r, m) in enumerate(((.16, stone), (.07, gold))): curve([(cx + x * (1 + .06 * (1 - k)), wy - .25 - .1 * k, z0 + z) for x, z in a], r, m, True)
    lead = mat('lead', '#17151c', .5, .6)
    for i in np.linspace(-w, w, 5)[1:-1]: curve([(cx + i, wy - .1, z0), (cx + i, wy - .1, z0 + h + w * 1.15 * math.sqrt(max(0, 1 - (i / w) ** 2)))], .022, lead)
    for j in np.arange(.55, h + w * 1.1, .55):
        ex = w if j <= h else w * math.sqrt(max(0, 1 - ((j - h) / (w * 1.15)) ** 2))
        curve([(cx - ex, wy - .1, z0 + j), (cx + ex, wy - .1, z0 + j)], .018, lead)
wins = [(0, ww, 2.6)] if P else [(-3.7, 1.35, 2.2), (0, 1.9, 2.6), (3.7, 1.35, 2.2)]
Z0 = 1.0
box((0, wy + .15, 4), (26, .3, 12), stone, .01)
def pane(cx, w, h, z0, m):                  # 夜空直接贴在窗洞里
    a = arch(w, h); V = [(cx + x, wy - .04, z0 + z) for x, z in a]
    me = bpy.data.meshes.new('pane'); me.from_pydata(V, [], [tuple(range(len(V)))]); o = bpy.data.objects.new('pane', me); bpy.context.collection.objects.link(o); o.data.materials.append(m)
# 窗外夜空：深蓝渐变、月亮、星
sky = bpy.data.materials.new('sky'); sky.use_nodes = True; N, L = sky.node_tree.nodes, sky.node_tree.links
em = N.new('ShaderNodeEmission'); tc = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); cr = N.new('ShaderNodeValToRGB')
L.new(tc.outputs['Object'], sp.inputs[0]); hz = N.new('ShaderNodeMapRange'); hz.inputs[1].default_value = 1; hz.inputs[2].default_value = 6; L.new(sp.outputs[2], hz.inputs[0]); L.new(hz.outputs[0], cr.inputs[0]); e = cr.color_ramp.elements
e[0].position, e[1].position = .25, .7; e[0].color = (*lin('#5f7fc4'), 1); e[1].color = (*lin('#152350'), 1)
no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = .5; no.inputs['Detail'].default_value = 6
mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'SCREEN'; mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .5; mr.inputs[2].default_value = .8; mr.inputs[4].default_value = .5
L.new(tc.outputs['Object'], no.inputs['Vector']); L.new(no.outputs[0], mr.inputs[0]); L.new(mr.outputs[0], mx.inputs[0]); L.new(cr.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (.3, .4, .7, 1)
L.new(mx.outputs[2], em.inputs[0]); em.inputs[1].default_value = 0.42 * MOON; L.new(em.outputs[0], N['Material Output'].inputs[0])
for cx, w, h in wins: pane(cx, w, h, Z0, sky); window(cx, w, h, Z0)
moonm = bpy.data.materials.new('mo'); moonm.use_nodes = True; p = moonm.node_tree.nodes['Principled BSDF']; p.inputs['Emission Color'].default_value = (.95, .95, 1, 1); p.inputs['Emission Strength'].default_value = 2.6 * MOON; p.inputs['Base Color'].default_value = (0, 0, 0, 1)
bpy.ops.mesh.primitive_uv_sphere_add(radius=.34, location=(.62 if P else .8, wy - .05, 3.7 if P else 3.75), segments=48, ring_count=24); o = bpy.context.object; o.scale = (1, .02, 1); add(o, moonm)
rs = np.random.RandomState(4)
for _ in range(30):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=rs.uniform(.008, .018), location=(rs.uniform(-1.3, 1.3) + (0 if P else rs.choice([-3.7, 0, 3.7])), wy - .05, rs.uniform(1.6, 4.2)), segments=8, ring_count=6); add(bpy.context.object, moonm)
# 丝绒窗帘
velvet = mat('velvet', '#6d1830', .8, Sheen_Weight=.8, Sheen_Roughness=.35, Sheen_Tint=(1, .55, .6, 1))
def drape(x0, x1, tie, seed):
    r = np.random.RandomState(seed); n, m = 240, 70; u = np.linspace(0, 1, n); z = np.linspace(-.3, 10, m); U, Z = np.meshgrid(u, z)
    pinch = np.exp(-((Z - 2.5) / 1.5) ** 2) * .62; X = x0 + (x1 - x0) * U * (1 - pinch)
    ph = 2 * np.pi * U * 5.5 + r.uniform(-.7, .7) * np.sin(4 * np.pi * U + 1); Y = wy - .75 + .17 * np.sin(ph) + .05 * np.sin(2.3 * ph + Z * .5)
    V = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(n * m).reshape(m, n); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('d'); me.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); add(o, velvet)
    xe = x0 + (x1 - x0) * .4
    curve([(x0 + (xe - x0) * t, wy - 1.02 - .05 * math.sin(t * 3), 2.55 - .22 * math.sin(t * math.pi)) for t in np.linspace(-.1, 1.05, 16)], .055, gold)
if P: drape(-3.5, -.95, 1, 1); drape(3.5, .95, 1, 2)
else:
    for a, b, k in ((-8.4, -5.0, 1), (8.4, 5.0, 2), (-2.75, -1.55, 3), (2.75, 1.55, 4)): drape(a, b, 1, k)
# 烛台
flame = bpy.data.materials.new('fl'); flame.use_nodes = True; p = flame.node_tree.nodes['Principled BSDF']; p.inputs['Emission Color'].default_value = (1, .55, .16, 1); p.inputs['Emission Strength'].default_value = 26; p.inputs['Base Color'].default_value = (0, 0, 0, 1)
flames = []
def candle(x, y, h, k=1.0, e=95):
    c = [(0, 0), (.42, 0), (.44, .05), (.36, .1), (.14, .16), (.09, .28), (.15, .38), (.08, .48), (.06, .8), (.12, .9), (.07, 1.0), (.1, 1.12), (.26, 1.2), (.27, 1.26), (.13, 1.24), (0, 1.24)]
    lathe([(a * k, b * k) for a, b in c], (x, y, 0), gold); z = 1.24 * k
    lathe([(0, 0), (.105 * k, 0), (.108 * k, h * .5), (.1 * k, h - .02), (.085 * k, h), (.04 * k, h - .03), (0, h - .035)], (x, y, z), candlewax)
    for t in rs.uniform(0, 6.28, 4): curve([(x + .105 * k * math.cos(t), y + .105 * k * math.sin(t), z + h - .02), (x + .118 * k * math.cos(t), y + .118 * k * math.sin(t), z + h - rs.uniform(.15, .4))], .02 * k, candlewax)
    fz = z + h + .16; bpy.ops.mesh.primitive_uv_sphere_add(radius=.06, location=(x, y, fz)); o = bpy.context.object; o.scale = (.8, .8, 2.0); add(o, flame); o.visible_shadow = False
    light('POINT', (x, y, fz + .1), (0, 0, 0), e * CANDLE, (1, .60, .28), .09); flames.append((x, y, fz))
if P: candle(-2.32, 3.45, .95, 1.0, 175); candle(2.35, 3.5, .6, 1.0, 150)
else: candle(-5.7, 3.3, 1.0, 1.05, 260); candle(-5.0, 3.75, .55, .85, 120); candle(5.75, 3.35, .75, 1.05, 260)
# 信封、火漆
def seal(x, y, z, r, rot=0):
    pr = [(0, .05), (r * .62, .05), (r * .7, .075), (r * .8, .07), (r * .98, .03), (r, 0)]; o = lathe(pr, (x, y, z), wax, 40)
    for v in o.data.vertices:
        a = math.atan2(v.co.y, v.co.x); f = 1 + .06 * math.sin(3 * a + x * 9) + .035 * math.sin(7 * a + 1); v.co.x *= f; v.co.y *= f
    h = [(.028 * 16 * math.sin(t) ** 3 * r * .9, .028 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) * r * .9, .055) for t in np.linspace(0, 6.28, 40)]
    c = curve(h, r * .05, wax, True, (x, y, z)); c.rotation_euler[2] = rot
def letter(x, y, z, rot, sealed=True, w=1.5, h=1.0):
    o = box((x, y, z), (w, h, .035), paper, .012, (0, 0, rot)); c, si = math.cos(rot), math.sin(rot); R = lambda a, b, k: (x + a * c - b * si, y + a * si + b * c, z + k)
    crease = mat('cr', '#b99a6b', .9)
    curve([R(-w / 2 + .02, h / 2 - .02, .022), R(0, -.08, .03), R(w / 2 - .02, h / 2 - .02, .022)], .008, crease); curve([R(-w / 2 + .02, -h / 2 + .02, .02), R(-.12, 0, .02)], .005, crease); curve([R(w / 2 - .02, -h / 2 + .02, .02), R(.12, 0, .02)], .005, crease)
    if sealed: seal(*R(0, -.06, .02), .17, rot)
def quill(x, y, rot, l=2.0):
    white = mat('q', '#e9dfd2', .7, Sheen_Weight=.4); n = 30; V, F = [], []
    for i in range(n):
        t = i / (n - 1); wd = .19 * math.sin(math.pi * min(1, t * 1.05)) ** .6 * (1 if t > .12 else 0) + .006; d = Vector((math.cos(rot), math.sin(rot), 0)); nn = Vector((-d.y, d.x, 0)); c = Vector((x, y, .5)) + d * l * t * .55 + Vector((0, 0, 1)) * (l * t * .8) + nn * .28 * t * t
        V += [c + nn * wd, c, c - nn * wd * .8]
        if i: a = 3 * i; F += [(a - 3, a - 2, a + 1, a), (a - 2, a - 1, a + 2, a + 1)]
    me = bpy.data.meshes.new('q'); me.from_pydata([tuple(v) for v in V], [], F); o = bpy.data.objects.new('q', me); bpy.context.collection.objects.link(o); add(o, white)
def inkpot(x, y): lathe([(0, 0), (.3, 0), (.33, .06), (.33, .3), (.26, .4), (.13, .44), (.13, .54), (.17, .56), (.15, .6), (.1, .58), (0, .5)], (x, y, 0), glass); lathe([(.135, .43), (.16, .45), (.16, .5), (.135, .52)], (x, y, 0), gold)
def stamp(x, y, rot):
    st = lathe([(0, 0), (.17, 0), (.18, .04), (.16, .1), (.07, .16), (.06, .3), (.1, .4), (.13, .62), (.1, .74), (0, .78)], (x, y, .17), gold); st.rotation_euler = (math.pi / 2, 0, rot)
def rose(x, y, z=.1):
    red = mat('rose', '#a80f2c', .6, Sheen_Weight=.6)
    for k in range(5):
        r = .05 + .055 * k; n = 3 + k
        for j in range(n):
            a0 = j * 2 * math.pi / n + k * .7; pts = []; V, F = [], []
            for u in np.linspace(-.75, .75, 9):
                for v in np.linspace(0, 1, 6):
                    a = a0 + u * 2.4 / n * 1.5; rr = r * (.6 + .6 * v ** 1.5) * (1 - .12 * abs(u)); V.append((x + rr * math.cos(a), y + rr * math.sin(a), z + (.3 - .035 * k) * v * (1 - .2 * u * u) - (.05 * k) * max(0, v - .7)))
            F = [(i * 6 + v, i * 6 + v + 1, (i + 1) * 6 + v + 1, (i + 1) * 6 + v) for i in range(8) for v in range(5)]
            me = bpy.data.meshes.new('r'); me.from_pydata(V, [], F); o = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(o); add(o, red); sm = o.modifiers.new('s', 'SOLIDIFY'); sm.thickness = .012
green = mat('gr', '#2f4a2a', .6)
def stem(x, y, dx, dy):
    curve([(x + dx * t, y + dy * t + .12 * math.sin(3 * t), .08 + .06 * (1 - t)) for t in np.linspace(0, 1, 12)], .024, green)
    for t, sd in ((.4, 1), (.65, -1)):
        cx, cy = x + dx * t, y + dy * t; n = Vector((-dy, dx, 0)).normalized() * sd; d = Vector((dx, dy, 0)).normalized()
        tip = Vector((cx, cy, .14)) + n * .32 + d * .2; b = Vector((cx, cy, .1)); m1 = (b + tip) / 2 + d * .1; m2 = (b + tip) / 2 - d * .1
        me = bpy.data.meshes.new('lf'); me.from_pydata([tuple(b), tuple(m1), tuple(tip), tuple(m2)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('lf', me); bpy.context.collection.objects.link(o); o.data.materials.append(green)
if P:
    letter(-1.1, 3.35, .05, .25); letter(-1.2, 3.42, .1, -.12, True); inkpot(1.45, 3.4); quill(1.45, 3.4, .35, 1.75); stamp(.55, 3.3, .7); rose(.05, 3.55); stem(.05, 3.55, .9, .25)
else:
    letter(-3.4, 3.2, .05, .3); letter(-3.55, 3.3, .1, -.1); letter(-6.35, .6, .05, 1.2); inkpot(4.2, 3.2); quill(4.2, 3.2, .4, 2.0); stamp(3.0, 3.1, .6); rose(-1.5, 3.3); stem(-1.5, 3.3, 1.1, .2); rose(6.3, .9); stem(6.3, .9, .2, -1.3); letter(6.5, -1.3, .05, -1.35); stamp(-6.3, -1.2, 2.2)
# 月光与补光
if MOON:
    light('SPOT', (1.2, 5.6, 7.5), (0, -.5, 0), 1000, (.50, .64, 1), .5, ang=.95)
    light('AREA', (0, -5, 10), (0, -1, 0), 300, (1, .80, .66), 6)
    light('AREA', (0, 2.0, 6.5), (0, wy, 3.2), 70, (.75, .6, 1), 4)
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(cam); s.camera = cam
if P: loc, to, c.lens = (0, -7.0, 9.4), (0, -.35, .2), 27
else: loc, to, c.lens = (0, -7.6, 7.6), (0, .1, .5), 25
cam.location = loc; cam.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL' if P else 'HORIZONTAL'; c.sensor_height = 24 if not P else 36
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view
print('FLAMES', mode, [(round(v.x * 100, 2), round(100 - v.y * 100, 2)) for v in (world_to_camera_view(s, cam, Vector(f)) for f in flames)])
s.render.filepath = out; bpy.ops.render.render(write_still=True)
