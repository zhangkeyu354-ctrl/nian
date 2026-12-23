"""画物语的纸雕灯：一层层剪纸围成的月夜，光从最里面透出来（Blender Python，pip install bpy numpy pillow shapely）。
用法：python scene.py <东西> <输出.png> [清晰度倍数] [采样数]
东西：tall-night tall-hush tall-gold wide-night wide-hush wide-gold moon star cloud whale balloon back"""
import bpy, math, sys, os, random, tempfile
from mathutils import Vector
from PIL import Image
from shapely.geometry import Polygon, Point, box, LineString
from shapely.affinity import translate, scale as sc, rotate
from shapely.ops import unary_union as U

what, out = sys.argv[1:3]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 48
rnd = random.Random(11)
# 从最里层到最外层的纸色；三种天色
PAPER = {"night": ["#a9bcf2", "#7c93e0", "#5268c6", "#3f50b4", "#323c9c", "#282c80", "#202066"],
         "hush": ["#8f7cc6", "#6a58a8", "#4b3f8a", "#3a3278", "#2d2964", "#232154", "#1a1a44"],
         "gold": ["#ffe09a", "#fbbd62", "#f2904f", "#dd6550", "#b84a62", "#823a72", "#512c68"]}
SKY = {"night": ("#3f5cd0", "#b9c8ff", .85), "hush": ("#37297a", "#9a7fd0", .5), "gold": ("#f58a3c", "#ffdf8e", .95)}
GLOW = {"night": "#ffc24a", "hush": "#ffb03a", "gold": "#ffe07a"}

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

def setup(px, py, alpha):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 3; s.cycles.transmission_bounces = 2
    s.render.resolution_x = int(px * K); s.render.resolution_y = int(py * K); s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    s.view_settings.view_transform = "Standard"; return s

def put(o): bpy.context.collection.objects.link(o); return o
def look(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
def world(c, e):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(c), 1); b.inputs[1].default_value = e
def area(loc, to, e, c, size):
    d = bpy.data.lights.new("l", "AREA"); d.energy = e; d.color = lin(c); d.size = size
    o = put(bpy.data.objects.new("l", d)); o.location = loc; look(o, to); return o
def camera(h, z=0):
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = h; o = put(bpy.data.objects.new("c", c))
    o.location = (0, -40, z); o.rotation_euler = (math.pi / 2, 0, 0); bpy.context.scene.camera = o

mats = {}
def paper(col, thru=.22):
    """有纤维纹理、微微透光的卡纸"""
    if (col, thru) in mats: return mats[col, thru]
    m = bpy.data.materials.new(col); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    g = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 7; n.inputs["Detail"].default_value = 8; n.inputs["Roughness"].default_value = .75
    L.new(g.outputs["Position"], n.inputs["Vector"])
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; c = lin(col)
    e[0].position = .3; e[0].color = (*[x * .84 for x in c], 1); e[1].position = .7; e[1].color = (*[min(1, x * 1.12) for x in c], 1)
    L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .92
    b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .22; b.inputs["Distance"].default_value = .02; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    t = N.new("ShaderNodeBsdfTranslucent"); L.new(r.outputs[0], t.inputs[0]); mx = N.new("ShaderNodeMixShader"); mx.inputs[0].default_value = thru
    L.new(p.outputs[0], mx.inputs[1]); L.new(t.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N["Material Output"].inputs[0])
    mats[col, thru] = m; return m
def glow(c, e):
    m = bpy.data.materials.new("glow"); m.use_nodes = True; N = m.node_tree.nodes; x = N.new("ShaderNodeEmission"); x.inputs[0].default_value = (*lin(c), 1); x.inputs[1].default_value = e
    m.node_tree.links.new(x.outputs[0], N["Material Output"].inputs[0]); return m

def cut(shape, y, m, thick=.05):
    """把一个剪纸轮廓（可以带镂空）变成一张立着的卡纸"""
    cu = bpy.data.curves.new("p", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = thick; cu.bevel_depth = .012; cu.bevel_resolution = 1
    for g in getattr(shape, "geoms", [shape]):
        if g.is_empty or g.geom_type != "Polygon": continue
        for ring in (g.exterior, *g.interiors):
            q = list(ring.coords)[:-1]; s = cu.splines.new("POLY"); s.points.add(len(q) - 1); s.use_cyclic_u = True
            for i, (a, b) in enumerate(q): s.points[i].co = (a, b, 0, 1)
    cu.materials.append(m); o = put(bpy.data.objects.new("p", cu)); o.rotation_euler = (math.pi / 2, 0, 0); o.location.y = y; return o

def path(pts, n=14):
    """过所有点的平滑闭合曲线"""
    P = [Vector((*p, 0)) for p in pts]; k = len(P); r = []
    for i in range(k):
        a, b, c, d = P[i - 1], P[i], P[(i + 1) % k], P[(i + 2) % k]
        for j in range(n):
            t = j / n; q = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); r.append((q.x, q.y))
    return Polygon(r).buffer(0)
def disc(x, z, r): return Point(x, z).buffer(r, 40)
def oval(x, z, a, b, turn=0): return translate(rotate(sc(disc(0, 0, 1), a, b), turn), x, z)
def star(x, z, r, n=5, inner=.45, turn=0): return Polygon([(x + (r if i % 2 == 0 else r * inner) * math.sin(math.pi * i / n + turn), z + (r if i % 2 == 0 else r * inner) * math.cos(math.pi * i / n + turn)) for i in range(2 * n)]).buffer(r * .06).buffer(-r * .02)
def moon(x, z, r, bite=.62): return disc(x, z, r).difference(disc(x + r * bite, z + r * .22, r * .86)).buffer(-.02).buffer(.02)
def cloud(x, z, w, seed=0):
    q = random.Random(seed); n = 6; L = [box(x - w / 2, z, x + w / 2, z + w * .13)]
    for i in range(n): t = i / (n - 1); L.append(disc(x + (t - .5) * w * .92, z + w * .1 + math.sin(math.pi * t) * w * .1, w * (.09 + .1 * math.sin(math.pi * t) + q.uniform(0, .04))))
    return U(L).intersection(box(x - w, z, x + w, z + w))

def pine(x, z, h):
    w = h * .42; return U([Polygon([(x - w / 2 * (1 - i * .22), z + h * (.14 + i * .22)), (x + w / 2 * (1 - i * .22), z + h * (.14 + i * .22)), (x, z + h * (.5 + i * .25))]) for i in range(3)] + [box(x - h * .04, z - .6, x + h * .04, z + h * .2)]).buffer(.02)
def tree(x, z, h, seed=0):
    q = random.Random(seed); L = [Polygon([(x - h * .05, z - .5), (x + h * .05, z - .5), (x + h * .025, z + h * .6), (x - h * .025, z + h * .6)])]
    for i in range(7): a = i / 7 * 6.283; L.append(disc(x + math.cos(a) * h * .17, z + h * .68 + math.sin(a) * h * .16, h * q.uniform(.12, .17)))
    return U(L + [disc(x, z + h * .68, h * .2)])
def house(x, z, w, h, side=1):
    """返回 (轮廓, 窗)"""
    b = U([box(x - w / 2, z - 1, x + w / 2, z + h), Polygon([(x - w * .64, z + h * .96), (x + w * .64, z + h * .96), (x + w * .1 * side, z + h * 1.75)]), box(x + side * w * .26 - w * .07, z + h, x + side * w * .26 + w * .07, z + h * 1.7)])
    v = [box(x - w * .3, z + h * .45, x - w * .06, z + h * .78), box(x + w * .08, z + h * .45, x + w * .32, z + h * .78)] if w > .9 else [box(x - w * .16, z + h * .4, x + w * .16, z + h * .75)]
    return b.difference(U(v)), v
def tower(x, z, w, h):
    b = U([box(x - w / 2, z - 1, x + w / 2, z + h), box(x - w * .66, z + h * .84, x + w * .66, z + h), Polygon([(x - w * .8, z + h), (x + w * .8, z + h), (x, z + h + w * 2.1)]), box(x - .02, z + h + w * 2, x + .02, z + h + w * 2.7), Polygon([(x, z + h + w * 2.7), (x + w * .6, z + h + w * 2.5), (x, z + h + w * 2.3)])])
    v = [U([box(x - w * .16, z + h * k, x + w * .16, z + h * k + w * .4), disc(x, z + h * k + w * .4, w * .16)]) for k in (.18, .52)]
    return b.difference(U(v)), v
def cat(x, z, s, d=1):
    return U([path([(x - .34 * s, z), (x + .34 * s, z), (x + .3 * s, z + .5 * s), (x + .1 * s, z + .82 * s), (x - .12 * s, z + .8 * s), (x - .33 * s, z + .4 * s)]), disc(x, z + .98 * s, .25 * s),
              Polygon([(x - .24 * s, z + 1.05 * s), (x - .2 * s, z + 1.42 * s), (x - .02 * s, z + 1.18 * s)]), Polygon([(x + .24 * s, z + 1.05 * s), (x + .2 * s, z + 1.42 * s), (x + .02 * s, z + 1.18 * s)]),
              LineString([(x + d * .25 * s, z + .1 * s), (x + d * .62 * s, z + .12 * s), (x + d * .72 * s, z + .42 * s), (x + d * .56 * s, z + .62 * s)]).buffer(.07 * s)])
def rabbit(x, z, s, d=1):
    """捧着一本书的兔子"""
    r = [path([(x - .4 * s, z), (x + .38 * s, z), (x + .36 * s, z + .45 * s), (x + .14 * s, z + .85 * s), (x - .16 * s, z + .85 * s), (x - .42 * s, z + .42 * s)]), oval(x + d * .04 * s, z + 1.04 * s, .27 * s, .24 * s),
         oval(x - .1 * s, z + 1.5 * s, .085 * s, .36 * s, 8), oval(x + .12 * s, z + 1.48 * s, .085 * s, .36 * s, -14), disc(x - d * .42 * s, z + .16 * s, .13 * s)]
    bk = Polygon([(x + d * .3 * s, z + .42 * s), (x + d * .62 * s, z + .5 * s), (x + d * .92 * s, z + .4 * s), (x + d * .9 * s, z + .72 * s), (x + d * .62 * s, z + .82 * s), (x + d * .32 * s, z + .74 * s)])
    return U([*r, bk])
def grass(x0, x1, z, h, seed):
    q = random.Random(seed); L = [box(x0, z - 2, x1, z)]; x = x0
    while x < x1:
        g = h * q.uniform(.45, 1); t = q.uniform(-.4, .4) * g; w = .07 + g * .05
        L.append(path([(x - w, z - .1), (x + w, z - .1), (x + w * .6 + t * .4, z + g * .55), (x + t, z + g), (x - w * .3 + t * .4, z + g * .5)], 5)); x += q.uniform(.12, .26)
    return U(L)
def flower(x, z, h, r, n=6):
    return U([LineString([(x, z - .4), (x + .06 * h, z + h * .5), (x, z + h)]).buffer(.035), *[oval(x + math.cos(a) * r * .62, z + h + math.sin(a) * r * .62, r * .5, r * .3, math.degrees(a)) for a in [6.283 * i / n for i in range(n)]]]).difference(disc(x, z + h, r * .2))
def hill(W, z, amp, seed):
    q = random.Random(seed); a = [q.uniform(0, 6.3) for _ in range(3)]
    f = lambda x: z + amp * (.6 * math.sin(x * .45 + a[0]) + .3 * math.sin(x * 1.05 + a[1]) + .1 * math.sin(x * 2.3 + a[2]))
    n = 90; return Polygon([(-W, -30), *[(-W + 2 * W * i / n, f(-W + 2 * W * i / n)) for i in range(n + 1)], (W, -30)]), f

def scenery(wide, mood):
    W, H = (17.6, 11) if wide else (9, 18)
    s = setup(1760 if wide else 900, 1100 if wide else 1800, False); camera(max(W, H)); P = PAPER[mood]; top, low, e = SKY[mood]
    # 最里面的灯箱：天光从地平线往上淡
    im = Image.new("RGB", (8, 256)); a, b = [tuple(int(c.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)) for c in (top, low)]
    for y in range(256):
        t = max(0, min(1, (y / 255 - .15) / .6)); [im.putpixel((x, y), tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))) for x in range(8)]
    f = os.path.join(tempfile.mkdtemp(), "sky.png"); im.save(f)
    m = glow("#ffffff", e); t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f); m.node_tree.links.new(t.outputs[0], m.node_tree.nodes["Emission"].inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.scale = (W * 1.5, H * 1.1, 1); o.rotation_euler = (math.pi / 2, 0, 0); o.location.y = 1.2; o.data.materials.append(m)
    n = 7; lamp = glow(GLOW[mood], 3.2 if mood != "gold" else 2.4)
    for k in range(n):
        t = k / (n - 1); y = -k * .85
        # 云边开口：越往外越大
        ax, bz = ((4.6 + 4.1 * t, 3.3 + 1.75 * t) if wide else (2.5 + 1.95 * t, 5.6 + 2.95 * t)); cz = (.3 if wide else .5) + .15 * t
        N = int(17 + 5 * t) if wide else int(19 + 4 * t); q = random.Random(40 + k); L = [oval(0, cz, ax * .97, bz * .97), box(-ax * .97, -H, ax * .97, cz)]
        for i in range(6 if wide else 9): L += [disc(d * ax * .95, cz - (i + q.uniform(-.2, .2)) * .95, (.6 if wide else .52) * q.uniform(.75, 1.3)) for d in (-1, 1)]
        for i in range(N):
            g = 6.283 * (i + q.uniform(-.25, .25)) / N; r = (.62 if wide else .55) * q.uniform(.75, 1.35); L.append(disc(math.cos(g) * ax * .95, cz + math.sin(g) * bz * .95, r))
        sheet = box(-W, -H, W, H).difference(U(L))
        base = -H / 2 + (3.7 - 3.35 * t if wide else 5.0 - 4.1 * t); hl, f = hill(W, base, .42 - .1 * t, 70 + k); parts = [sheet, hl]; wins = []
        put_ = lambda r: (parts.append(r[0]), wins.extend(r[1]))
        X = W / 2
        if k == 1:
            for x in ([-5.6, -5.1, 4.7, 5.3] if wide else [-2.3, 1.7, 2.3]): parts.append(pine(x, f(x) - .1, 1.0 + (x * 7 % 1) * .5))
            put_(tower(2.9 if wide else 1.0, f(2.9 if wide else 1.0) - .1, .5, 1.7))
        if k == 2:
            for i, x in enumerate([-3.9, -2.9, -6.6] if wide else [-1.7, -.75]): put_(house(x, f(x) - .15, .95 + .15 * i, .7 + .16 * i, -1 if i else 1))
            for x in ([6.2, 6.8, -5.2] if wide else [2.6]): parts.append(tree(x, f(x) - .1, 1.6, int(x * 3)))
        if k == 3:
            put_(house(5.0 if wide else 2.2, f(5.0 if wide else 2.2) - .15, 1.35, .95)); cx = 5.0 if wide else 2.2; parts.append(cat(cx - .62, f(cx) + .72, .42))
            for x in ([-7.2, -6.5, 3.4] if wide else [-3.1, -2.5]): parts.append(pine(x, f(x) - .1, 1.7 + (x * 5 % 1) * .7))
        if k == 4:
            for x, h in ([(-7.9, 2.7), (7.4, 3.0)] if wide else [(-3.5, 2.6)]): parts.append(tree(x, f(x) - .1, h, int(x * 9)))
            x = -5.3 if wide else -.9; parts.append(rabbit(x, f(x) - .1, 1.0, 1))
        if k == 5:
            for x in ([-8.3, -7.6, 8.1] if wide else [-3.9, 3.8]): parts.append(pine(x, f(x) - .2, 2.6 + (x * 3 % 1)))
        if k == 6:
            parts.append(grass(-W * .6, W * .6, base + .1, .75, 5))
            for x, h, r in ([(-7.6, 1.5, .34), (-6.9, 1.05, .26), (7.0, 1.35, .32), (7.8, 1.75, .36)] if wide else [(-3.75, 1.5, .34), (-3.2, 1.0, .25), (3.5, 1.4, .34), (2.95, .95, .24)]): parts.append(flower(x, base, h, r))
            # 近处的叶子从两边探进来
            for d in (-1, 1):
                for i in range(5):
                    z = -H / 2 + H * (.2 + .1 * i) ; parts.append(oval(d * (X + .05), z, .75 - .06 * i, .2, d * (-38 + 6 * i)))
        cut(U(parts).buffer(-.015).buffer(.015), y, paper(P[k]))
        if wins: cut(U([w.buffer(.06) for w in wins]), y + .22, lamp, .01)
    world({"night": "#8fa6ff", "hush": "#8d78d8", "gold": "#ffb27a"}[mood], {"night": .62, "hush": .34, "gold": .72}[mood])
    area((-9, -16, 13), (0, 0, 0), {"night": 2600, "hush": 1100, "gold": 3000}[mood], {"night": "#cfdcff", "hush": "#b9a7ff", "gold": "#ffe2b0"}[mood], 3.5)

def toy(shapes, size, light=1):
    """单件剪纸：(轮廓, 前后, 颜色)"""
    s = setup(size[0], size[1], True); camera(size[2]); world("#c9d4ff", .55); area((-5, -9, 8), (0, 0, 0), 620 * light, "#fff2da", 2); area((6, -4, -5), (0, 0, 0), 90, "#8ea3ff", 4)
    for sh, y, col in shapes: cut(sh, y, paper(col, .05), .06)

if "-" in what: a, b = what.split("-"); scenery(a == "wide", b)
elif what == "moon":
    r = 3; c = disc(0, 0, r); crater = [(-1.1, .9, .62), (1.0, -.5, .8), (-.5, -1.5, .45), (1.3, 1.4, .36), (-1.9, -.5, .34), (.2, .5, .26)]
    toy([(c, 0, "#f7b928"), (disc(-.12, .12, r * .93).difference(U([disc(*k) for k in crater])), -.32, "#ffd766"), (disc(-.2, .2, r * .8).difference(U([disc(x, z, q * 1.35) for x, z, q in crater])), -.62, "#ffe79c")], (640, 640, 6.4), 1.9)
elif what == "star": toy([(star(0, 0, 1.5), 0, "#f0a91c"), (star(0, 0, 1.12), -.25, "#ffd35c")], (240, 240, 3.4), 1.7)
elif what == "cloud": toy([(cloud(0, -.6, 6, 3), 0, "#8ea6ea"), (cloud(.5, -.72, 4.6, 8), -.4, "#c3d0f8"), (cloud(-.7, -.8, 3, 5), -.8, "#eef2ff")], (640, 300, 6.4))
elif what == "whale":
    b = path([(-2.7, .1), (-2.2, .85), (-1, 1.15), (.4, .8), (1.5, .2), (2.15, .25), (2.7, 1.1), (3.0, .95), (2.75, .1), (3.1, -.35), (2.7, -.5), (2.0, -.2), (1.0, -.65), (-.6, -.95), (-2.1, -.7)])
    belly = path([(-2.62, -.02), (-1.2, -.18), (.5, -.3), (1.0, -.6), (-.6, -.9), (-2.05, -.66)])
    toy([(b.difference(disc(-1.75, .28, .1)), 0, "#5b78dd"), (belly, -.2, "#e9eeff"), (path([(-.9, -.35), (-.2, -.5), (.1, -1.25), (-.3, -1.2)]), -.4, "#3d56b8"), (U([star(-.5, .55, .17), star(.4, .3, .12), star(-1.15, .72, .1)]), -.12, "#ffd35c")], (640, 320, 6.8))
elif what == "balloon":
    e = path([(0, 2.9), (1.45, 2.4), (1.85, 1.2), (1.2, .1), (.4, -.75), (-.4, -.75), (-1.2, .1), (-1.85, 1.2), (-1.45, 2.4)]); st = path([(0, 2.86), (.62, 2.2), (.8, 1.1), (.5, .1), (.2, -.72), (-.2, -.72), (-.5, .1), (-.8, 1.1), (-.62, 2.2)])
    toy([(U([LineString([(-.36, -.7), (-.36, -1.7)]).buffer(.03), LineString([(.36, -.7), (.36, -1.7)]).buffer(.03)]), .1, "#f6e6c2"), (e, 0, "#d8431f"), (st, -.25, "#f7c23c"), (Polygon([(-.5, -1.65), (.5, -1.65), (.4, -2.35), (-.4, -2.35)]).buffer(.05), -.1, "#a8662c")], (300, 420, 5.6), 1.5)
elif what == "back":
    # 卡背：封面上那扇月下的门
    s = setup(400, 600, False); camera(9); world("#c9d4ff", .5); area((-6, -12, 9), (0, 0, 0), 1100, "#fff2da", 2)
    f = box(-3.2, -4.8, 3.2, 4.8); cut(f, 0, paper("#f6e6c2", 0))
    fr = lambda i, r: box(-3 + i, -4.5 + i, 3 - i, 4.5 - i).buffer(-r).buffer(r)
    cut(fr(.05, .3), -.12, paper("#1b1b5e", 0)); arch = lambda a, h, z: U([box(-a, z, a, z + h), disc(0, z + h, a)])
    cut(fr(.3, .3).difference(fr(.42, .3)), -.2, paper("#f3ae1b", 0), .02)
    cut(fr(.75, .3).difference(arch(1.75, 2.6, -3.3)), -.42, paper("#26308a", 0)); cut(U([hill(1.7, -2.4, .3, 4)[0].intersection(arch(1.75, 2.6, -3.3)), pine(-.95, -2.3, 1.3), pine(1.05, -2.35, .95)]), -.22, paper("#3a4bb0", 0), .02)
    cut(moon(0, .75, .95), -.62, paper("#f7bd2f", 0)); d = arch(.42, .62, -3.3); cut(d, -.5, paper("#f6e6c2", 0)); cut(disc(.2, -2.75, .07), -.62, paper("#d8431f", 0), .02)
    cut(U([star(x, z, r) for x, z, r in ((-1.75, 3.0, .24), (1.75, 3.0, .24), (0, 3.25, .34), (-1.1, 1.7, .13), (1.2, 1.9, .16), (1.0, -.2, .1), (-1.15, .1, .12))]), -.66, paper("#ffd35c", 0), .03)
bpy.context.scene.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
