"""UNO 霓虹派对桌渲染（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <p|w> <base|neon> <输出.png> <倍率>
base 是整间屋子（霓虹没点亮）；neon 只有霓虹灯管和它照出来的光，白色，网页按当前颜色染色后叠上去。
最后打印 TRACK：桌面箭头轨道在图上的百分比位置，抄进 apps/web/src/un/track.ts。"""
import bpy, math, sys, json, numpy as np
from mathutils import Vector
mode, layer, out, q = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
P = mode == 'p'; BASE = layer == 'base'
W, H = (900, 1800) if P else (1920, 1200)
A, B = (3.05, 4.15) if P else (5.9, 3.35)           # 桌面半长轴（横、纵）
SQ = 2.5                                             # 超椭圆指数，角稍方

def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
RED, YEL, GRN, BLU = '#ed1c24', '#ffd400', '#00a651', '#0072bc'

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 36 if q == 1 else 20; s.cycles.use_denoising = True
s.cycles.max_bounces = 5; s.render.resolution_x = int(W * q); s.render.resolution_y = int(H * q)
s.render.image_settings.file_format = 'PNG'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .3
wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True
bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.13, .10, .26, 1); bg.inputs[1].default_value = .5 if BASE else 0

def mat(name, c, rough=.5, metal=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def grain(m, scale, strength, dist=.02, mix=None):
    N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 8
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
    L.new(tc.outputs['Object'], no.inputs['Vector']); L.new(no.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    if mix:
        cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements
        e[0].position, e[1].position = .32, .7; e[0].color = (*lin(mix[0]), 1); e[1].color = (*lin(mix[1]), 1)
        L.new(no.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], p.inputs['Base Color'])
    return m
def glow(name, c, e):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (.5, .5, .5, 1); p.inputs['Emission Color'].default_value = (*lin(c), 1); p.inputs['Emission Strength'].default_value = e; p.inputs['Roughness'].default_value = .3
    return m
felt = grain(mat('felt', '#252a5e', .95, Sheen_Weight=.35), 60, .25, .01, ('#20255a', '#2f3673'))
leather = grain(mat('leather', '#2a1630', .38, Coat_Weight=.35, Coat_Roughness=.25), 34, .22, .012, ('#2b1432', '#3c1c44'))
brass = mat('brass', '#e2a94f', .24, 1)
chrome = mat('chrome', '#c9cede', .14, 1)
dark = mat('dark', '#14101f', .35, Coat_Weight=.6)
velvet = mat('velvet', '#5a1f7a', .75, Sheen_Weight=.9, Sheen_Roughness=.35, Sheen_Tint=(.9, .6, 1, 1))
velvet2 = mat('velvet2', '#3f1660', .75, Sheen_Weight=.8, Sheen_Roughness=.35, Sheen_Tint=(.8, .6, 1, 1))
wall = grain(mat('wall', '#2c2050', .7), 8, .2, .02, ('#271c48', '#35275f'))
neon = glow('neon', '#ffffff', 0 if BASE else 13)
sign = glow('sign', '#ffffff', 0 if BASE else 9)
tube_off = mat('tubeoff', '#e8e4f2', .2, Coat_Weight=1)

if not BASE:                                 # 灯光层：绒布、皮革、地毯换成浅灰，只留下光照在哪里、有多亮
    for m, c in ((felt, '#8d93ab'), (leather, '#6f6880'), (velvet, '#77708c'), (velvet2, '#5f5a74'), (wall, '#77708c')):
        p = m.node_tree.nodes['Principled BSDF']
        for l in list(p.inputs['Base Color'].links): m.node_tree.links.remove(l)
        p.inputs['Base Color'].default_value = (*lin(c), 1)
def link(o): bpy.context.collection.objects.link(o); return o
def add(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def mesh(V, F, m, loc=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); o = link(bpy.data.objects.new('m', me)); o.location = loc; return add(o, m, smooth)
def box(loc, dim, m, bevel=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; return add(o, m)
def lathe(profile, loc, m, seg=48):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); n = len(profile)
    V = [(r * math.cos(t), r * math.sin(t), z) for r, z in profile for t in a]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    return mesh(V, F, m, loc)
def curve(pts, r, m, cyclic=False, loc=(0, 0, 0)):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.use_fill_caps = True
    sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic
    for a, b in zip(sp.points, pts): a.co = (*b, 1)
    o = link(bpy.data.objects.new('c', c)); o.location = loc; c.materials.append(m); return o
def light(kind, loc, to, e, c, size, **k):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    else: d.shadow_soft_size = size
    if kind == 'SPOT': d.spot_size = k['ang']; d.spot_blend = 1
    o = link(bpy.data.objects.new('l', d)); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
def oval(a, b, n=160, t0=0, t1=2 * math.pi, end=False):
    r = []
    for t in np.linspace(t0, t1, n, endpoint=end):
        c, d = math.cos(t), math.sin(t); r.append((a * math.copysign(abs(c) ** (2 / SQ), c), b * math.copysign(abs(d) ** (2 / SQ), d)))
    return r
def even(pts, n):                            # 按弧长均匀取点
    p = np.array(pts); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; u = np.linspace(0, d[-1], n)
    return list(zip(np.interp(u, d, p[:, 0]), np.interp(u, d, p[:, 1])))
def sweep(profile, m):                      # 沿桌边扫一圈截面：profile = (向外偏移, 高度)
    n = 240; V, F = [], []
    for o, z in profile: V += [(x, y, z) for x, y in oval(A + o, B + o, n)]
    k = len(profile)
    for i in range(k - 1): F += [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for j in range(n)]
    return mesh(V, F, m)
def slab(a, b, z, m, n=240):
    V = [(x, y, z) for x, y in oval(a, b, n)]; return mesh(V, [tuple(range(n))], m, smooth=False)

# ---------- 桌子 ----------
slab(A - .06, B - .06, 0, felt)
sweep([(-.1, -.06), (-.1, .012), (-.02, .012), (-.02, -.05)], brass)                            # 毡布压边
sweep([(-.02, -.05), (.24, -.05)], chrome)                                                     # 灯槽
curve([(x, y, .07) for x, y in oval(A + .11, B + .11, 240)], .06, neon if not BASE else tube_off, True)
sweep([(.24, -.05), (.24, .06), (.27, .09), (.3, .1)], brass)
sweep([(.3, .08)] + [(.3 + .34 * (1 - math.cos(t)), .08 + .25 * math.sin(t)) for t in np.linspace(.15, math.pi - .1, 14)] + [(1.0, -.4), (.9, -.8)], leather)
curve([(x, y, .02) for x, y in oval(A + 1.0, B + 1.0, 240)], .035, brass, True)
# 毡布上的镶嵌：细金线和四色段
curve([(x, y, .004) for x, y in oval(A * .925, B * .945 if P else B * .9, 200)], .011, brass, True)
ia, ib = A * .66, B * .62
for k, c in enumerate((BLU, RED, YEL, GRN)):
    arc = oval(ia, ib, 40, k * math.pi / 2 + .1, (k + 1) * math.pi / 2 - .1, True)
    curve([(x, y, .002) for x, y in arc], .03, mat('inl' + str(k), c, .45, Emission_Color=(*lin(c), 1), Emission_Strength=.35 if BASE else 0))
# 铜钉
for x, y in even(oval(A + .66, B + .66, 600), 72):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.034, location=(x, y, .31), segments=12, ring_count=8); add(bpy.context.object, brass)

# ---------- 地毯 ----------
FZ = -2.2
carpet = grain(mat('carpet', '#2a1f55', 1), 90, .4, .02, ('#241a4a', '#34276a') if BASE else ('#6b6780', '#7d7894'))
box((0, 2, FZ - .1), (40, 40, .2), carpet, .01)
rs = np.random.RandomState(7)
cm = [mat('cp' + str(i), c, .9, Emission_Color=(*lin(c), 1), Emission_Strength=.05 if BASE else 0) for i, c in enumerate((RED, YEL, GRN, BLU, '#e83fa0', '#25c4d8'))]
for _ in range(330):
    x, y = rs.uniform(-13, 13), rs.uniform(-13, 9); m = cm[rs.randint(6)]; k = rs.randint(4); a = rs.uniform(0, 6.28); z = FZ + .02
    if k == 0: curve([(x + .28 * math.cos(t), y + .28 * math.sin(t), z) for t in np.linspace(0, 6.28, 24)], .035, m, True)
    elif k == 1: curve([(x + (t * .9) * math.cos(a) - .13 * math.sin(t * 14) * math.sin(a), y + (t * .9) * math.sin(a) + .13 * math.sin(t * 14) * math.cos(a), z) for t in np.linspace(0, 1, 30)], .035, m)
    elif k == 2: curve([(x + .27 * math.cos(a + t), y + .27 * math.sin(a + t), z) for t in (0, 2.09, 4.19)], .035, m, True)
    else: mesh([(x + .1 * math.cos(t), y + .1 * math.sin(t), z + .01) for t in np.linspace(0, 6.28, 16, endpoint=False)], [tuple(range(16))], m)

# ---------- 卡座沙发：竖条绗缝 ----------
def booth(a, b, t0, t1, n, top, r, m, seat=False):
    pts = even(oval(a, b, 600, t0, t1, True), n)
    for i, (x, y) in enumerate(pts):
        z = np.linspace(FZ + .6, top, 14); prof = [(r * (1 - .02 * j if j < 11 else math.sqrt(max(0, 1 - ((j - 10.5) / 3.2) ** 2))), zz) for j, zz in enumerate(z)] + [(0, top + .02)]
        lathe(prof, (x, y, 0), m, 20)
bx, by = (A + 2.3, B + 1.95) if P else (A + 2.4, B + 2.0)
n = 40 if P else 54
booth(bx, by, .02, math.pi - .02, n, 1.0, .29 if P else .30, velvet)
curve([(x, y, 1.05) for x, y in oval(bx, by, 90, .02, math.pi - .02, True)], .07, brass)
V = []; k = 90                               # 坐垫
for x, y in oval(bx - .1, by - .1, k, 0, math.pi, True): V.append((x, y, -.75))
for x, y in oval(A + 1.1, B + .9, k, 0, math.pi, True): V.append((x, y, -.7))
for x, y in oval(A + 1.1, B + .9, k, 0, math.pi, True): V.append((x, y, FZ))
mesh(V, [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(k + i, k + i + 1, 2 * k + i + 1, 2 * k + i) for i in range(k - 1)], velvet2)

# ---------- 后墙：木条、灯串、霓虹牌 ----------
wy = by + 1.5
box((0, wy + .2, 3), (34, .3, 14), wall, .01)
slat = mat('slat', '#3a2350', .5, Coat_Weight=.3)
for x in np.arange(-14, 14.1, .42): box((x, wy, 2.6), (.2, .16, 9), slat, .03)
bulbm = glow('bulb', '#ffbf66', 9 if BASE else 0)
for row, (z, sag, off) in enumerate(((3.5, .5, 0), (4.6, .6, 1.3))):
    pts = [(x, wy - .5 - .3 * row, z - sag * math.sin(((x + off) / 3.2 % 1) * math.pi)) for x in np.linspace(-13, 13, 160)]
    curve(pts, .016, dark)
    for p in pts[::7]:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.075, location=(p[0], p[1], p[2] - .12), segments=12, ring_count=8); add(bpy.context.object, bulbm)
def rr(cx, cz, w, h, r, rot):               # 圆角牌轮廓
    pts = []
    for sx, sz, st in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for t in np.linspace(0, 90, 7):
            an = math.radians(st + t); pts.append((sx * (w / 2 - r) + r * math.cos(an), sz * (h / 2 - r) + r * math.sin(an)))
    c, d = math.cos(rot), math.sin(rot); return [(cx + x * c - z * d, wy - .32, cz + x * d + z * c) for x, z in pts]
sz, sc = (1.72, .72) if P else (2.35, .95)
sm = sign if not BASE else tube_off
for k in (-1, 0, 1):
    cx = k * .95 * sc; cz = sz + (0 if k else .14); curve(rr(cx, cz, .95 * sc, 1.4 * sc, .14, -k * .22), .035, sm, True)
    e = [(cx + (.33 * math.cos(t)) * sc * math.cos(-.5 - k * .22) - (.55 * math.sin(t)) * sc * math.sin(-.5 - k * .22), wy - .32, cz + (.33 * math.cos(t)) * sc * math.sin(-.5 - k * .22) + (.55 * math.sin(t)) * sc * math.cos(-.5 - k * .22)) for t in np.linspace(0, 6.28, 40, endpoint=False)]
    curve(e, .026, sm, True)
for sx in (-1, 1):                          # 两侧的长灯管
    for j in range(3):
        x0 = sx * ((2.0 if P else 4.0) + j * .5); curve([(x0, wy - .2, 1.4), (x0, wy - .2, 3.0 - j * .35), (x0 + sx * .9, wy - .2, 3.9 - j * .35)], .035, sm)

# ---------- 桌上的零食 ----------
def popcorn(x, y, k=1.0):
    seg = 32; prof = [(.30, 0), (.33, .15), (.38, .45), (.43, .78), (.45, .8), (.43, .78)]; a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    red, wht = mat('pr', '#d8202a', .5), mat('pw', '#f6efe2', .6)
    V = [(r * k * math.cos(t), r * k * math.sin(t), z * k) for r, z in prof for t in a]
    for w in (0, 1):
        F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(len(prof) - 1) for j in range(seg) if (j // 2) % 2 == w]
        mesh(V, F, (red, wht)[w], (x, y, 0))
    corn = grain(mat('corn', '#ffe9ae', .7, Subsurface_Weight=.2), 9, .5, .05, ('#ffdd8a', '#fff6dd'))
    r = np.random.RandomState(3)
    for _ in range(85):
        t, d = r.uniform(0, 6.28), .40 * math.sqrt(r.uniform()); z = .74 + .24 * (1 - (d / .42) ** 2) + r.uniform(-.04, .05)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r.uniform(.05, .08) * k, location=(x + d * k * math.cos(t), y + d * k * math.sin(t), z * k)); add(bpy.context.object, corn)
    for _ in range(5):
        t = r.uniform(0, 6.28); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.06 * k, location=(x + .62 * k * math.cos(t), y + .62 * k * math.sin(t), .05)); add(bpy.context.object, corn)
def soda(x, y, c, k=1.0):
    gl = mat('gl', '#dfe8ff', .05, Alpha=.16, Coat_Weight=1); liq = mat('lq' + c, c, .12, Coat_Weight=1, Emission_Color=(*lin(c), 1), Emission_Strength=.25 if BASE else 0)
    lathe([(0, .03), (.2 * k, .03), (.25 * k, .62 * k), (0, .62 * k)], (x, y, 0), liq); lathe([(0, 0), (.22 * k, 0), (.28 * k, .82 * k), (.265 * k, .82 * k), (.21 * k, .03)], (x, y, 0), gl)
    curve([(x - .1 * k, y, .1), (x + .16 * k, y + .03, 1.0 * k), (x + .42 * k, y + .03, 1.12 * k)], .03 * k, mat('st' + c, '#ffffff', .4))
    r = np.random.RandomState(int(abs(x) * 100))
    ice = mat('ice', '#eaf6ff', .1, Coat_Weight=1)
    for _ in range(3): box((x + r.uniform(-.1, .1) * k, y + r.uniform(-.1, .1) * k, .64 * k), (.13 * k,) * 3, ice, .02, tuple(r.uniform(0, 1, 3)))
def chips(x, y, cs):
    for i, c in enumerate(cs): lathe([(0, 0), (.17, 0), (.18, .01), (.18, .045), (.17, .055), (.12, .055), (.12, .05), (0, .05)], (x + .012 * math.sin(i * 2.1), y + .012 * math.cos(i * 1.7), i * .057), mat('ch' + c, c, .4, Coat_Weight=.5), 32)
if P:
    popcorn(1.72, 3.05, .8); soda(-1.85, 3.0, '#c22a1c', .85); soda(-1.4, 3.32, '#e59a12', .75)
    chips(-2.28, -3.0, (RED, YEL, RED)); chips(2.3, -2.95, (GRN, BLU, YEL, GRN)); chips(1.95, -3.2, (YEL,))
else:
    popcorn(3.35, 2.15, .82); soda(-3.3, 2.2, '#c22a1c', .85); soda(-2.8, 2.45, '#e59a12', .75); soda(4.15, 1.9, '#1f8f5c', .78)
    chips(-4.75, -1.75, (RED, YEL, RED)); chips(-4.4, -2.0, (BLU,)); chips(4.7, -1.75, (GRN, BLU, YEL, GRN)); chips(4.35, -2.0, (YEL, RED))

# ---------- 灯 ----------
if BASE:
    light('SPOT', (0, 1.0, 9), (0, .1, 0), 3000 if P else 4300, (1, .88, .74), .8, ang=1.0 if P else 1.25)
    light('AREA', (0, -9, 7), (0, -5, -2), 420, (.62, .60, 1), 6)
    light('AREA', (-7, 3, 5), (0, 3, 0), 260, (1, .38, .66), 3)
    light('AREA', (7, 3, 5), (0, 3, 0), 260, (.32, .62, 1), 3)
c = bpy.data.cameras.new('c'); cam = link(bpy.data.objects.new('c', c)); s.camera = cam
if P: loc, to, c.lens = (0, -7.6, 15.2), (0, -1.05, 0), 35.5
else: loc, to, c.lens = (0, -8.6, 11.6), (0, -.35, 0), 31
cam.location = loc; cam.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL' if P else 'HORIZONTAL'; c.sensor_height = 36 if P else 24
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view
pr = lambda x, y, z=0: (lambda v: (round(v.x * 100, 2), round(100 - v.y * 100, 2)))(world_to_camera_view(s, cam, Vector((x, y, z))))
ta, tb = A * .80, B * .80
print('TRACK', mode, json.dumps({'center': pr(0, 0), 'top': pr(0, B), 'bottom': pr(0, -B), 'left': pr(-A, 0), 'rim': pr(0, -B - 1), 'dots': [pr(*p) for p in oval(ta, tb, 24)]}))
s.render.filepath = out; bpy.ops.render.render(write_still=True)
