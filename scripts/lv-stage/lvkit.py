"""拉斯维加斯的模型：真赌桌上摆的六座小赌场、亚克力骰子、筹码。借用农场主那套基础件（ag-stage/kit.py）。
所有东西同一盏灯：左上方一盏暖灯，右边一点冷的补光，桌面接影子。"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ag-stage"))
import bpy
from mathutils import Vector
import kit
from kit import box, cyl, ball, rod, mesh, paint, lin, put, done, shoot, mix
def catcher(size):
    """只接影子，不把自己的白色反到东西上"""
    o = kit.catcher(size); o.visible_glossy = o.visible_diffuse = o.visible_transmission = False; return o

def scene(px, py, width, tilt=62, at=(0, 0, 0), samples=64, key=1.0, alpha=True):
    kit.stage(px, py, width, at, alpha, samples)
    s = bpy.context.scene; s.cycles.max_bounces = 8; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 4; s.cycles.transmission_bounces = 8
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - High Contrast"; s.view_settings.exposure = .12
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    c = s.camera; t = math.radians(tilt); c.rotation_euler = (t, 0, 0); c.location = Vector(at) + Vector((0, -math.sin(t), math.cos(t))) * 60
    w = s.world.node_tree.nodes["Background"]; w.inputs[0].default_value = (*lin("#cfd6e6"), 1); w.inputs[1].default_value = .38
    def area(x, y, z, size, e, col):
        d = bpy.data.lights.new("a", "AREA"); d.energy = e * key; d.size = size; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = (x, y, z); o.rotation_euler = (Vector(at) - Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
    area(-3.4, -3.2, 5.2, 1.5, 620, "#ffe3b8"); area(4.5, -4, 3, 4, 150, "#d8e2ff"); area(1, 5, 3.5, 2, 190, "#ffc98a")

def mat(name, col, rough=.4, metal=0, coat=0, trans=0, ior=1.45, sheen=0):
    k = ("m", name, col)
    if k in kit.mats: return kit.mats[k]
    m = bpy.data.materials.new(name + col); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (*lin(col), 1); p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal; p.inputs["Coat Weight"].default_value = coat; p.inputs["Coat Roughness"].default_value = .06; p.inputs["Transmission Weight"].default_value = trans; p.inputs["IOR"].default_value = ior
    kit.mats[k] = m; return m
gold = lambda: mat("gold", "#d9a441", .24, 1)
brass = lambda: mat("brass", "#b98a3c", .34, 1)
glass = lambda: mat("glass", "#20374a", .08, .1, 1)
warm = lambda: mat("warm", "#f3cf86", .35)
enamel = lambda c: mat("enamel", c, .32, 0, .6)
plaster = lambda c: paint(c, .75, .05, 9, .08)
stone = lambda c: paint(c, .85, .1, 12, .25)

def arch(x, y, z, w, h, d, m, n=10):
    """拱门形的薄片，朝着我们"""
    r = w / 2; P = [(-r, 0), (r, 0), (r, h - r)] + [(math.cos(a) * r, h - r + math.sin(a) * r) for a in [math.pi * i / n for i in range(1, n)]] + [(-r, h - r)]
    k = len(P); return mesh([(x + a, y - d / 2, z + b) for a, b in P] + [(x + a, y + d / 2, z + b) for a, b in P], [list(range(k)), list(range(2 * k - 1, k - 1, -1))] + [[(i + 1) % k, i, i + k, (i + 1) % k + k] for i in range(k)], m)
def windows(x, y, z, w, h, cols, rows, frame, lit=3, d=.02):
    cw, ch = w / cols, h / rows
    for i in range(cols):
        for j in range(rows):
            X, Z = x - w / 2 + (i + .5) * cw, z + (j + .5) * ch
            box(X, y, Z - ch * .34, cw * .66, d, ch * .68, warm() if (i * 7 + j * 5) % lit == 0 else glass(), .002); box(X, y - .004, Z - ch * .42, cw * .8, d * 1.4, ch * .07, frame, .002)
def palm(x, y, k=1, lean=.1):
    p = [Vector((x + lean * k * t * t, y, .62 * k * t)) for t in [i / 7 for i in range(8)]]
    for a, b, i in zip(p, p[1:], range(8)): rod(a, b, (.026 - i * .0016) * k, paint("#8a6a48", .9, .2, 20, .4), 9)
    T = p[-1]
    for i in range(11):
        a = i / 11 * 6.283 + .2; L = (.3 + .05 * (i % 3)) * k; g = paint(["#3f7a3a", "#5a9444", "#2f6433"][i % 3], .6, .1); V, F = [], []
        for j in range(8):
            t = j / 7; r = L * t; h = .1 * k * math.sin(t * 2.4) - .16 * k * t * t; w = .042 * k * math.sin(math.pi * min(1, t * .9 + .1)); c, s = math.cos(a), math.sin(a)
            V += [(T.x + c * r - s * w, T.y + s * r + c * w, T.z + h - .012 * k), (T.x + c * r, T.y + s * r, T.z + h + .012 * k), (T.x + c * r + s * w, T.y + s * r - c * w, T.z + h - .012 * k)]
        for j in range(7): n = j * 3; F += [(n, n + 1, n + 4, n + 3), (n + 1, n + 2, n + 5, n + 4)]
        mesh(V, F, g, True)
    for a in (0, 2, 4): ball(T.x + math.cos(a) * .03 * k, T.y + math.sin(a) * .03 * k, T.z - .03 * k, .024 * k, paint("#6d4526"), sub=2)
def base(w=3.1, d=1.05, top="#d9c7a0", h=.09):
    """每座赌场都立在一块上过漆的木底座上，正面嵌铜条"""
    box(0, 0, -h, w, d, h, kit.grain("#5a2f1c"), .025); box(0, 0, -.012, w - .09, d - .09, .02, stone(top), .006); box(0, -d / 2 - .001, -h * .62, w - .2, .012, h * .22, brass(), .003)
def bulbs(P, r=.017):
    for a, b, c in P: ball(a, b, c, r, mat("bulb", "#fff0c4", .2, 0, 1), sub=2)

def miracle():
    """一号：马戏帐篷和魔术师的大礼帽"""
    base(top="#cdb0a0"); red, cream = enamel("#a3283a"), plaster("#f3e4c4"); pur = plaster("#6a3a78")
    for s in (-1, 1):
        X = s * .98; box(X, .1, 0, .84, .6, .52, pur, .02); windows(X, -.2, .1, .74, .38, 6, 3, gold()); box(X, .1, .52, .9, .66, .05, brass(), .01); box(X, .1, .565, .84, .6, .012, plaster('#4a2856'), .002)
        for i in range(5): box(X - .36 + i * .18, .1 - .3, .57, .07, .05, .06, cream, .008)
        n = 12; V = []; 
        for i in range(n): a = i / n * 6.283; a2 = (i + 1) / n * 6.283; R = .27; mesh([(X + math.cos(a) * R, .12 + math.sin(a) * R, .57), (X + math.cos(a2) * R, .12 + math.sin(a2) * R, .57), (X + math.cos(a2) * R * .8, .12 + math.sin(a2) * R * .8, .72), (X, .12, 1.02), (X + math.cos(a) * R * .8, .12 + math.sin(a) * R * .8, .72)], [(0, 1, 2, 3, 4)], red if i % 2 else cream)
        rod((X, .12, 1), (X, .12, 1.14), .008, gold()); mesh([(X, .12, 1.14), (X + .15, .12, 1.1), (X, .12, 1.06)], [(0, 1, 2)], red)
    black = mat("silk", "#17141c", .3, 0, .4); cyl(0, -.02, 0, .52, .16, cream, .02, n=48); cyl(0, -.02, .16, .56, .05, black, .02, n=56); cyl(0, -.02, .2, .33, .62, black, .02, n=56, r2=.39); cyl(0, -.02, .24, .345, .13, red, .008, n=56, r2=.355); cyl(0, -.02, .815, .36, .012, mat("in", "#3a1620", .8), 0, n=56)
    for i in range(7): a = math.pi * (1.13 + i * .124); arch(math.cos(a) * .52, -.02 + math.sin(a) * .52, .0, .1, .14, .03, glass()).rotation_euler
    ball(-.1, -.06, .92, .1, plaster("#f7f2ea"), (1, .9, 1.05), 4)
    for s in (-1, 1): ball(-.1 + s * .05, -.03, 1.09, .036, plaster("#f7f2ea"), (.8, .5, 2.7), 3, rot=(0, s * .16, 0)); ball(-.1 + s * .05, -.05, 1.09, .02, plaster("#e79aa0"), (.7, .4, 3.2), 2, rot=(0, s * .16, 0)); ball(-.1 + s * .038, -.143, .945, .012, mat("eye", "#1a1010", .1, 0, 1), sub=2)
    ball(-.1, -.156, .915, .012, plaster("#e07f88"), sub=2)
    rod((.12, -.1, .8), (.34, -.2, 1.1), .014, mat("wand", "#121015", .3)); rod((.3, -.182, 1.046), (.34, -.2, 1.1), .0155, cream)
def emperor():
    """二号：帝王宫，廊柱、三角楣、金顶"""
    base(top="#d8cbb0"); w, t = plaster("#f2e6cf"), plaster("#a3402f")
    for s in (-1, 1):
        X = s * 1.02; box(X, .14, 0, .8, .5, .56, w, .012); windows(X, -.11, .1, .7, .38, 5, 3, w); box(X, .14, .56, .88, .58, .04, w, .008)
        for i in range(9): box(X - .4 + i * .1, .14 - .27, .6, .055, .05, .055, w, .006)
        box(X, .16, .6, .56, .34, .14, w, .01); kit.gable(X, .16, .74, .56, .34, .13, .04, t, .03); tiles(X, .16, .74, .56, .34, .13, .04, '#a3402f')
    box(0, .1, 0, 1.12, .7, .08, w, .01); box(0, .02, .08, 1.04, .62, .04, w, .008); box(0, .2, .12, .94, .4, .44, w, .01)
    for i in range(6):
        X = -.45 + i * .18; cyl(X, -.2, .12, .043, .43, w, .004, n=20, r2=.036); box(X, -.2, .115, .11, .11, .03, w, .005); box(X, -.2, .53, .11, .11, .03, w, .005)
    for i in range(5): arch(-.36 + i * .18, -.005, .13, .1, .3, .02, glass() if i % 2 else warm())
    box(0, -.02, .56, 1.06, .62, .07, w, .008); box(0, -.336, .58, .98, .01, .03, gold(), .002)
    mesh([(-.56, -.34, .63), (.56, -.34, .63), (0, -.34, .86), (-.56, .3, .63), (.56, .3, .63), (0, .3, .86)], [(0, 1, 2), (5, 4, 3), (1, 4, 5, 2), (3, 0, 2, 5)], w); mesh([(-.42, -.346, .655), (.42, -.346, .655), (0, -.346, .825)], [(0, 1, 2)], t); cyl(0, -.34, .7, .045, .02, gold(), .004, (math.pi / 2, 0, 0), 24)
    cyl(0, .14, .74, .27, .16, w, .008, n=40)
    for i in range(12): a = math.pi * (1 + i / 11); cyl(math.cos(a) * .27, .14 + math.sin(a) * .27, .76, .014, .13, w, 0, n=8)
    ball(0, .14, .9, .265, gold(), (1, 1, .82), 5); cyl(0, .14, 1.1, .04, .07, gold(), .006, n=20); ball(0, .14, 1.19, .03, gold())
    for s in (-1, 1):
        for k in (0, 1): cyl(s * (.68 + k * .66), -.4, 0, .035, .035, w, .004, n=14); cyl(s * (.68 + k * .66), -.4, .03, .05, .22, paint("#3f6a35", .9, .2, 30, .6), .02, r2=.012, n=14)
def beach():
    """三号：海滨，弧形白楼、泳池、棕榈、帆"""
    base(top="#e8cf9a"); w, b = plaster("#f4f0e4"), enamel("#1f8a8a")
    for k in range(6):
        n = 26; R = 1.15; V = []; z = .02 + k * .125
        def ring(r, z): return [(math.sin(a) * r, .95 - math.cos(a) * r * .78, z) for a in [(-.92 + 1.84 * i / n) for i in range(n + 1)]]
        for (r0, r1, z0, z1, m) in ((R, R - .34, z + .085, z + .125, w), (R - .035, R - .34, z, z + .085, glass())):
            A, B, C, D = ring(r0, z0), ring(r1, z0), ring(r0, z1), ring(r1, z1); N = n + 1; V = A + B + C + D; F = []
            for i in range(n): F += [(i, i + 1, 2 * N + i + 1, 2 * N + i), (2 * N + i, 2 * N + i + 1, 3 * N + i + 1, 3 * N + i)]
            F += [(0, 2 * N, 3 * N, N), (n, N + n, 3 * N + n, 2 * N + n)]; mesh(V, F, m)
        for i in range(0, n + 1, 2): a = -.92 + 1.84 * i / n; box(math.sin(a) * (R - .012), .95 - math.cos(a) * (R - .012) * .78, z, .016, .03, .09, w, 0)
    box(0, .32, .77, .5, .26, .08, w, .01); cyl(0, .3, .85, .022, .24, w, 0); mesh([(.02, .3, .86), (.3, .3, .9), (.02, .3, 1.16)], [(0, 1, 2)], b); mesh([(-.03, .3, .87), (-.2, .3, .9), (-.03, .3, 1.08)], [(0, 1, 2)], enamel("#e8743a"))
    ball(0, -.31, -.012, 1, stone("#f1e7d2"), (.72, .19, .03), 5); ball(0, -.31, .0, 1, mat("pool", "#2aa7b8", .06, 0, 1), (.64, .15, .024), 5)
    for s in (-1, 1): palm(s * .98, -.28, 1.05, s * .1); palm(s * 1.3, -.1, 1.25, s * .08); palm(s * 1.24, -.4, .7, -s * .1)
    for i, c in enumerate(["#d8432f", "#f1b434", "#1f8a8a", "#d8432f"]):
        X = [-.8, -.62, .62, .82][i]; Y = [-.44, -.2, -.46, -.18][i]; rod((X, Y, 0), (X, Y, .17), .006, w); cyl(X, Y, .14, .09, .05, enamel(c), 0, n=10, r2=.004)
def plaza():
    """四号：喷泉广场，钟楼和拱廊"""
    base(top="#cdb48c"); w, r, o = plaster("#e9c48c"), paint("#b5522c", .7, .14, 16, .3), plaster("#f5e5c5")
    for s in (-1, 1):
        X = s * .9; box(X, .2, 0, 1.06, .44, .6, w, .01); windows(X, -.025, .3, .96, .26, 7, 1, o); box(X, .18, .27, 1.1, .5, .03, o, .006); box(X, .2, .6, 1.12, .52, .03, o, .006); kit.gable(X, .2, .62, 1.06, .44, .16, .05, r, .035); tiles(X, .2, .62, 1.06, .44, .16, .05, '#b5522c')
        for i in range(6): arch(X - .42 + i * .168, -.022, .01, .12, .23, .02, glass() if (i + s) % 3 else warm()); arch(X - .42 + i * .168, -.012, .0, .15, .25, .02, o)
    box(0, .26, 0, .34, .34, .9, w, .01); box(0, .26, .9, .42, .42, .04, o, .008)
    for z in (.32, .58): arch(0, .085, z, .11, .2, .02, glass())
    cyl(0, .086, .81, .075, .02, plaster("#fff7e2"), .004, (math.pi / 2, 0, 0), 32); rod((0, .07, .82), (0, .07, .872), .005, mat("k", "#231a14")); rod((0, .07, .82), (.036, .07, .83), .005, mat("k", "#231a14"))
    for a in (-.13, .13):
        for b in (-.13, .13): box(a, .26 + b, .94, .05, .05, .12, o, .004)
    cyl(0, .26, 1.06, .28, .2, r, .01, n=4, r2=.01, rot=(0, 0, math.pi / 4)); ball(0, .26, 1.27, .02, gold())
    wt = mat("jet", "#dff3f7", .12, 0, .6); cyl(0, -.24, 0, .52, .05, o, .012, n=56).scale = (1, .5, 1); cyl(0, -.24, .045, .47, .012, mat("pool", "#2f97ac", .06, 0, 1), 0, n=56).scale = (1, .5, 1); cyl(0, -.24, .05, .05, .13, o, .008, n=20); cyl(0, -.24, .17, .04, .035, o, .006, n=28, r2=.14)
    for i in range(12):
        a = i / 12 * 6.283; q = None
        for t in [j / 8 for j in range(9)]:
            p = Vector((math.cos(a) * .36 * t, -.24 + math.sin(a) * .18 * t, .2 + .62 * t * (1 - t) - .15 * t)); 
            if q: rod(q, p, .0105, wt, 7)
            q = p
    for t in range(5): ball(0, -.24, .24 + t * .05, .024 - t * .003, wt, (1, 1, 1.5), 2)
    for s in (-1, 1):
        for k in (.72, 1.36): cyl(s * k, -.36, 0, .05, .07, o, .008, n=18, r2=.065); ball(s * k, -.36, .13, .085, paint("#4c7a36", .9, .2, 24, .6), sub=3, rough=.06)
def cleo():
    """五号：金字塔、方尖碑、狮身人面"""
    base(top="#dcb878"); s1, s2 = stone("#dcae62"), stone("#c89850")
    for X, Y, W, n, h in ((.1, .2, 1.24, 13, .073), (-.88, .28, .74, 9, .066), (1.05, .3, .66, 8, .066)):
        for i in range(n): q = W * (1 - i / n); box(X, Y, i * h, q, q * .62, h, s1 if i % 2 else s2, .008)
        cyl(X, Y, n * h - .01, W / n * .75, .1, gold(), .002, n=4, r2=.002, rot=(0, 0, math.pi / 4))
    box(.1, -.2, 0, .3, .12, .3, s1, .01); box(.1, -.262, 0, .14, .01, .22, mat("dark", "#2a1b12", .8), 0); box(.1, -.22, .3, .38, .16, .05, gold(), .006)
    for s in (-1, 1): X = .1 + s * .34; cyl(X, -.3, 0, .06, .5, plaster("#ead6a6"), .004, n=4, r2=.036, rot=(0, 0, math.pi / 4)); cyl(X, -.3, .5, .037, .07, gold(), 0, n=4, r2=.001, rot=(0, 0, math.pi / 4))
    m = stone("#e2b768"); X, Y = -.86, -.3; box(X + .12, Y, 0, .62, .2, .1, s2, .008); ball(X + .2, Y, .16, .11, m, (2.1, .9, .95), 4)
    for q in (-1, 1): box(X - .14, Y + q * .06, .1, .3, .055, .05, m, .02)
    blue = enamel("#1f5f86"); H = X - .02
    for i in range(7): f = i / 6; box(H + .03, Y, .17 + i * .042, .15, .27 - .05 * f * f, .04, gold() if i % 2 else blue, .012)
    ball(H + .03, Y, .45, .1, gold(), (.85, 1.15, .62), 4); ball(H - .045, Y - .01, .35, .078, m, (.72, .95, 1.2), 4); cyl(H - .08, Y - .01, .24, .017, .06, blue, .004)
    for q in (-1, 1): ball(H - .098, Y + q * .03 - .01, .37, .011, mat("eye", "#1a1010", .1, 0, 1), sub=2)
    ball(H - .1, Y - .01, .345, .014, m, (1, .8, 1.3), 2)
    palm(1.36, -.24, .95, .06); palm(.92, -.34, .72, -.08); palm(-1.4, -.1, .8, -.05)
def sunset():
    """六号：公路汽车旅馆，落日大招牌"""
    base(top="#c9a285"); w, r, t = plaster("#f3dcc0"), enamel("#b23a55"), enamel("#1d6f73")
    for s in (-1, 1):
        X = s * .98; box(X, .16, 0, .96, .5, .27, w, .01); box(X, .16, .3, .96, .5, .26, w, .01); box(X, .08, .27, 1.02, .68, .035, t, .008); box(X, .08, .56, 1.06, .72, .045, plaster("#a83a50"), .01); [box(X - .5 + i * .1, .08, .6, .014, .7, .012, plaster("#c65a68"), .003) for i in range(11)]
        for f in (0, 1):
            for i in range(4): D = X - .36 + i * .24; box(D - .045, -.096, .02 + f * .3, .075, .014, .19, [t, r][f], .003); box(D + .055, -.096, .09 + f * .3, .09, .014, .1, warm() if (i + f) % 3 == 0 else glass(), .003)
        for i in range(5): rod((X - .48 + i * .24, -.23, 0), (X - .48 + i * .24, -.23, .57), .009, brass())
        rod((X - .48, -.235, .37), (X + .48, -.235, .37), .006, brass()); rod((X - .48, -.235, .43), (X + .48, -.235, .43), .008, brass())
    box(0, .1, 0, .98, .52, .1, plaster("#5b2f3d"), .01)
    for s in (-1, 1): box(s * .3, .06, .1, .07, .07, .36, t, .008)
    cols = ["#f6c445", "#f2a238", "#ea7a34", "#d9513a", "#b23a55"]; R = .47; Z = .5
    n = 40; P = [(math.cos(math.pi * i / n) * R, math.sin(math.pi * i / n) * R) for i in range(n + 1)]; k = len(P)
    def half(R, y0, y1, m, z0=0): 
        P = [(math.cos(math.pi * i / n) * R, math.sin(math.pi * i / n) * R + z0) for i in range(n + 1)]; k = len(P); return mesh([(a, y0, Z + b) for a, b in P] + [(a, y1, Z + b) for a, b in P], [list(range(k)), list(range(2 * k - 1, k - 1, -1))] + [[(i + 1) % k, i, i + k, (i + 1) % k + k] for i in range(k)], m)
    half(R + .055, .0, .13, gold())
    for i, c in enumerate(cols): half(R * (1 - i * .19), -.012 - i * .012, .02, plaster(c))
    for i in range(15): a = math.pi * i / 14; L = .6 + (.1 if i % 2 == 0 else .03); rod((math.cos(a) * .55, .06, Z + math.sin(a) * .55), (math.cos(a) * L, .06, Z + math.sin(a) * L), .012, gold(), 8)
    bulbs([(math.cos(math.pi * i / 22) * (R + .028), -.004, Z + math.sin(math.pi * i / 22) * (R + .028)) for i in range(23)], .013); box(0, .05, Z - .075, 1.16, .16, .08, t, .012); bulbs([(-.54 + i * .09, -.034, Z - .035) for i in range(13)], .012)
    for x, c in ((-.3, "#2f8f8a"), (.32, "#e0c15a")):
        box(x, -.36, .035, .36, .15, .06, enamel(c), .025); box(x + .01, -.36, .09, .18, .13, .055, glass(), .02); box(x, -.436, .055, .37, .008, .012, mat("cr", "#e6e6e6", .1, 1), 0)
        for d in (-.11, .11): cyl(x + d, -.43, .012, .035, .02, mat("ty", "#151515", .6), .004, (math.pi / 2, 0, 0), 18); cyl(x + d, -.442, .012, .018, .02, mat("cr", "#e6e6e6", .1, 1), .002, (math.pi / 2, 0, 0), 14)
    palm(-1.42, -.32, 1.1, -.04); palm(1.42, -.32, 1.0, .04)
def tiles(x, y, z, w, d, h, over, col):
    """坡屋顶上的筒瓦，只铺朝我们的一面"""
    D = d / 2 + over; a = math.atan2(h, D); n = int((w + over * 2) / .062)
    for i in range(n):
        X = x - w / 2 - over + (i + .5) * (w + over * 2) / n
        for r in range(4):
            t0, t1 = r / 4, (r + 1) / 4 + .03; p = lambda t: (X, y - D * (1 - t), z + h * t + .05 - (t - t0) * .02); rod(p(t0), p(min(1, t1)), .024, paint([col, mix(col, '#7a2f1a', .22), mix(col, '#f0a070', .16)][(i * 5 + r * 3) % 3], .7, .1), 8)
    rod((x - w / 2 - over, y, z + h + .05), (x + w / 2 + over, y, z + h + .05), .03, paint(mix(col, '#7a2f1a', .2), .7), 10)
HOUSES = [miracle, emperor, beach, plaza, cleo, sunset]
