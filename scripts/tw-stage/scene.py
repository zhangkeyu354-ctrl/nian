"""双胞胎的毛线桌面：一整张手织毯子，加毛线球、烂苹果和一双连着的手套（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <东西> <输出.png> [清晰度倍数] [采样数]
东西：tall-day tall-lamp wide-day wide-lamp band ball0…ball4 apple basket mittens"""
import bpy, math, sys, random
from mathutils import Vector, Matrix

what, out = sys.argv[1:3]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 40
rnd = random.Random(7)
BASE, TONE, CREAM, MUSTARD, RED = "#2c6a68", "#3a7d79", "#efe2c4", "#dda33a", "#c8503a"
BALLS = ["#d9503a", "#2f78cf", "#2f9d68", "#9358c9", "#e39a24"]  # 和网页里五对的颜色一样

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

def setup(px, py, alpha):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 2
    s.render.resolution_x = int(px * K); s.render.resolution_y = int(py * K); s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    s.view_settings.view_transform = "Standard"
def put(o): bpy.context.collection.objects.link(o); return o
def look(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
def world(c, e):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(c), 1); b.inputs[1].default_value = e
def area(loc, to, e, c, size):
    d = bpy.data.lights.new("l", "AREA"); d.energy = e; d.color = lin(c); d.size = size
    o = put(bpy.data.objects.new("l", d)); o.location = loc; look(o, to)
def camera(loc, to, scale):
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = scale; c.clip_end = 500
    o = put(bpy.data.objects.new("c", c)); o.location = loc; look(o, to); bpy.context.scene.camera = o; return o

mats = {}
def wool(col):
    """毛线：深浅不匀，带细绒"""
    if col in mats: return mats[col]
    m = bpy.data.materials.new(col); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    g = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 9; n.inputs["Detail"].default_value = 6; n.inputs["Roughness"].default_value = .8
    L.new(g.outputs["Position"], n.inputs["Vector"])
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; c = lin(col)
    e[0].position = .3; e[0].color = (*[x * .72 for x in c], 1); e[1].position = .72; e[1].color = (*[min(1, x * 1.16) for x in c], 1)
    L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .95
    p.inputs["Specular IOR Level"].default_value = .15; p.inputs["Sheen Weight"].default_value = .25
    b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .5; b.inputs["Distance"].default_value = .03; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    mats[col] = m; return m
def plain(col, rough=.5):
    m = bpy.data.materials.new(col); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (*lin(col), 1); p.inputs["Roughness"].default_value = rough; return m

def tube(paths, radius, m, closed=False, res=2):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = radius; cu.bevel_resolution = res
    for pts in paths:
        s = cu.splines.new("POLY"); s.points.add(len(pts) - 1); s.use_cyclic_u = closed
        for i, q in enumerate(pts): s.points[i].co = (*q[:3], 1); s.points[i].radius = q[3] if len(q) > 3 else 1
    cu.materials.append(m); return put(bpy.data.objects.new("t", cu))

stitches = {}
def stitch_mesh(col):
    """一针：两条向下收拢的线，像字母 V"""
    if col in stitches: return stitches[col]
    P = []
    for d in (-1, 1):
        P.append([(d * (.06 + .40 * math.sin(t * math.pi / 2)), -.62 + 1.42 * t, .16 * math.sin(math.pi * t), .35 + .75 * math.sin(math.pi * min(1, t * 1.02)) ** .7) for t in [i / 9 for i in range(10)]])
    o = tube(P, .235, wool(col), res=2); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    for f in me.polygons: f.use_smooth = True
    stitches[col] = me; return me
def knit(cols, rows, color, x0=0, y0=0, keep=lambda c, r: True):
    for r in range(rows):
        for c in range(cols):
            if not keep(c, r): continue
            o = put(bpy.data.objects.new("s", stitch_mesh(color(c, r)))); o.location = (x0 + c + .5, y0 + r * .82, rnd.uniform(-.02, .02))
            o.rotation_euler = (0, 0, rnd.uniform(-.03, .03))

# 提花图案：一对牵手的小人、苹果、菱形、雪点
TWINS = ["..XX.....XX..", "..XX.....XX..", ".XXXX...XXXX.", "X.XX.X.X.XX.X", "X.XX..X..XX.X", "..XX.....XX..", ".X..X...X..X.", ".X..X...X..X."]
APPLE = ["...X..", "..X...", ".XX.XX", "XXXXXX", "XXXXXX", "XXXXXX", ".XXXX."]
def hit(M, c, r):
    r = len(M) - 1 - r; return 0 <= r < len(M) and 0 <= c < len(M[0]) and M[r][c] == "X"
def band(r, c, at):
    """at 是带子最下面一行；返回颜色或 None"""
    q = r - at
    if q in (0, 17): return CREAM
    if q in (1, 16): return CREAM if c % 2 else MUSTARD
    if q in (2, 15): return MUSTARD
    if 4 <= q <= 11 + 1 and hit(TWINS, c % 16 - 1, q - 5): return CREAM if (c // 16) % 2 == 0 else MUSTARD
    if q == 3 or q == 14: return RED if c % 4 == 0 else None
    return None
def tonal(c, r, cols, rows):
    """整张毯子只用深一点浅一点的同色花纹，不抢照片：上下边各一排牵手的小人，中间菱形"""
    for at in (4, rows - 14):
        q = r - at
        if q in (-2, 10): return TONE if c % 2 else None
        if 0 <= q < 8: return TONE if hit(TWINS, (c - (cols - 13) // 2) % 16, q) else None
        if -2 < q < 10: return None
    d = abs((c - cols // 2) % 14 - 7) + abs(r % 16 - 8)
    return TONE if d in (6, 1, 0) else None

def ground(cols, rows):
    f = put(bpy.data.objects.new("back", bpy.data.meshes.new("b"))); f.data.from_pydata([(-9, -9, -.1), (cols + 9, -9, -.1), (cols + 9, rows + 9, -.1), (-9, rows + 9, -.1)], [], [(0, 1, 2, 3)]); f.data.materials.append(wool("#173f3e"))

def scene(tall, lamp):
    px, py = (780, 1690) if tall else (1920, 1200)
    cols = 37 if tall else 109; h = cols * py / px; rows = int(h / .82) + 1
    setup(px, py, False)
    knit(cols + 2, rows + 3, lambda c, r: tonal(c - 1, r - 1, cols, rows) or BASE, -1, -.82); ground(cols, rows)
    S = max(cols, h); camera((cols / 2, h / 2, 60), (cols / 2, h / 2, 0), S)
    if not lamp:
        world("#dfe9f2", .7); area((-S * .5, h + S * .35, S * .7), (cols / 2, h / 2, 0), S * S * 4.2, "#fff0d2", S * .22)
    else:
        world("#7078d0", .34); area((cols / 2, h * .62, S * .34), (cols / 2, h * .58, 0), S * S * .75, "#ffd6a6", S * .06)

def strip():
    """可以左右接起来的彩色花边：32 针一循环"""
    setup(960, 444, False); cols, rows = 32, 18
    knit(cols + 4, rows + 2, lambda c, r: band(r - 1, (c - 2) % 32, 0) or BASE, -2, -.82); ground(cols, rows)
    camera((cols / 2, 7.4, 60), (cols / 2, 7.4, 0), cols); world("#dfe9f2", .7); area((-20, 30, 26), (16, 7, 0), 4600, "#fff0d2", 60)

def product(size=300, scale=2.7, top=1.7):
    setup(size, size, True); camera((0, -6, 6 * top), (0, 0, 0), scale); world("#e6ecf5", .7)
    area((-4, -2, 7), (0, 0, 0), 420, "#fff1d8", 2.2); area((5, -3, 3), (0, 0, 0), 90, "#cfe0ff", 3)
def ball(col):
    product(); m = wool(col)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.93, segments=48, ring_count=24); bpy.context.object.data.materials.append(wool(col))
    for k in range(20):
        rot = Matrix.Rotation(rnd.uniform(0, 6.28), 3, "Z") @ Matrix.Rotation(rnd.uniform(0, 3.14), 3, "X") @ Matrix.Rotation(rnd.uniform(0, 6.28), 3, "Y"); R = .97 + k * .0045; P = []; mid = rnd.uniform(-.2, .2)
        for j in range(7):
            z = mid + (j - 3) * .1; q = math.sqrt(max(.01, R * R - z * z)); P.append([tuple(rot @ Vector((q * math.cos(a), q * math.sin(a), z))) for a in [i / 56 * 6.2832 for i in range(56)]])
        tube(P, .052, m, True)
    tube([[(.55 + t * .75, -.62 - .18 * math.sin(t * 5), -.72 + .02 * math.sin(t * 9)) for t in [i / 24 for i in range(25)]]], .052, m)
def lathe(prof, m, n=64):
    V, F = [], []
    for r, z in prof: V += [(r * math.cos(6.2832 * i / n), r * math.sin(6.2832 * i / n), z) for i in range(n)]
    for j in range(len(prof) - 1): F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    me = bpy.data.meshes.new("l"); me.from_pydata(V, [], F); me.materials.append(m)
    for f in me.polygons: f.use_smooth = True
    return put(bpy.data.objects.new("l", me))
def the_apple(z=0, s=1.0):
    m = plain("#cf3d2b", .32); N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    # 一块烂掉的褐色斑，边上一圈浅褐
    g = N.new("ShaderNodeTexCoord"); d = N.new("ShaderNodeVectorMath"); d.operation = "DISTANCE"; d.inputs[1].default_value = (.42, -.78, .34); L.new(g.outputs["Object"], d.inputs[0])
    n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 5; L.new(g.outputs["Object"], n.inputs["Vector"]); a = N.new("ShaderNodeMath"); a.operation = "MULTIPLY_ADD"; a.inputs[1].default_value = .22; L.new(n.outputs[0], a.inputs[0]); L.new(d.outputs["Value"], a.inputs[2])
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .38; e[0].color = (*lin("#5d3a1e"), 1); e[1].position = .58; e[1].color = (*lin("#cf3d2b"), 1); q = e.new(.47); q.color = (*lin("#a9692f"), 1)
    L.new(a.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
    P = [(0.001, .52), (.1, .56), (.24, .7), (.45, .78), (.7, .7), (.9, .45), (.96, .12), (.9, -.25), (.72, -.6), (.48, -.8), (.3, -.84), (.12, -.76), (.001, -.72)]
    Q = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
        for t in [j / 6 for j in range(6)]: Q.append(tuple(.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3) for k in (0, 1)))
    L_ = [lathe([(max(.001, r), z) for r, z in Q + [P[-1]]], m)]
    L_.append(tube([[(.02 + .16 * t * t, .02 * t, .5 + .62 * t, 1 - .2 * t) for t in [i / 8 for i in range(9)]]], .045, plain("#5a3b20", .8)))
    leaf = bpy.data.meshes.new("leaf"); V = [(0, 0, 0)]; 
    for i in range(1, 9): t = i / 9; w = .17 * math.sin(math.pi * t); V += [(t * .72, -w, .12 * math.sin(t * 3)), (t * .72, w, .12 * math.sin(t * 3) + .05)]
    V.append((.72, 0, .02)); F = [(0, 1, 2)] + [(2 * i - 1, 2 * i + 1, 2 * i + 2, 2 * i) for i in range(1, 8)] + [(15, 17, 16)]
    leaf.from_pydata(V, [], F); leaf.materials.append(plain("#7a8f3a", .6)); o = put(bpy.data.objects.new("leaf", leaf)); o.location = (.1, 0, .86); o.rotation_euler = (0, -.3, .5); L_.append(o)
    for o in L_: o.location = Vector(o.location) * s + Vector((0, 0, z)); o.scale = (s, s, s)
def basket():
    """空篮子：一圈圈钩出来的绳篮"""
    product(300, 2.9); cols = ["#d9b98a", "#cfa973"]
    for i in range(8):
        R = .82 + i * .045; tube([[((R + .02 * math.sin(k * 24 / 96 * 6.2832 + i * math.pi)) * math.cos(k / 96 * 6.2832), (R + .02 * math.sin(k * 24 / 96 * 6.2832 + i * math.pi)) * math.sin(k / 96 * 6.2832), -.5 + i * .13) for k in range(96)]], .075, wool("#c8503a" if i == 6 else cols[i % 2]), True)
    for i in range(10): R = .08 + i * .085; tube([[(R * math.cos(k / 60 * 6.2832), R * math.sin(k / 60 * 6.2832), -.52) for k in range(60)]], .06, wool("#b08a58"), True)
def mittens():
    setup(720, 420, True); cols, rows = 62, 44; W, H = cols, rows * .82
    camera((W / 2, H / 2, 60), (W / 2, H / 2, 0), W * 1.02); world("#e6ecf5", .6); area((-30, H + 30, 60), (W / 2, H / 2, 0), 16000, "#fff0d2", 16)
    def inside(c, r, s):
        x = c - (18 if s < 0 else 43); x *= -s  # 大拇指朝里
        if r < 9: return abs(x) <= 7
        if r < 34: 
            if abs(x) <= 9: return True
        t = (r - 34) / 9
        if r >= 34 and abs(x) <= 9 * math.sqrt(max(0, 1 - t * t)): return True
        return 13 <= r <= 27 and -15 <= x < -8 and (r - 13) >= (-9 - x) * .8 and not (r > 24 and (x < -14 or x > -11 and r > 26))
    def color(c, r):
        s = -1 if c < 31 else 1; a, b = (BALLS[0], CREAM) if s < 0 else (BALLS[1], CREAM)
        if r < 9: return CREAM if r % 4 < 2 else a
        u = c - (18 if s < 0 else 43)
        if hit([".X...X.", "XXX.XXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."], u + 3, r - 19): return b
        if r in (12, 31): return b if c % 2 else a
        return a
    knit(cols, rows, color, 0, 0, lambda c, r: inside(c, r, -1) or inside(c, r, 1))
    P = [(22 + 18 * t + 2.6 * math.sin(t * 12.566), 2.4 + 5 * math.sin(t * math.pi) + 1.6 * math.sin(t * 12.566 + 1.2), 1 + .5 * math.sin(t * 6.283)) for t in [i / 90 for i in range(91)]]
    tube([P], .42, wool(MUSTARD), res=4)

if what == "band": strip()
elif "-" in what: scene(what.startswith("tall"), what.endswith("lamp"))
elif what.startswith("ball"): ball(BALLS[int(what[4])])
elif what == "apple": product(300, 2.5); the_apple()
elif what == "basket": basket()
else: mittens()
bpy.context.scene.render.filepath = out; bpy.ops.render.render(write_still=True)
