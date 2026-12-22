"""卡波夜海小岛：立体纸雕场景（Blender Python，pip install bpy）。
用法：python island.py <sea-tall|sea-wide|beach-tall|beach-wide|leaf|wave|pool> <night|dawn> <输出.png> [清晰度倍数] [采样数]
每一层都是一张真有厚度的纸，按前后叠起来打光，影子和纸边都是算出来的。"""
import bpy, math, sys, numpy as np

what, mood, out = sys.argv[1:4]
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
samples = int(sys.argv[5]) if len(sys.argv) > 5 else 64
night = mood == "night"
R = np.random.RandomState(7)

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

def setup(W, H, px, alpha):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 4; s.cycles.diffuse_bounces = 3
    s.render.resolution_x = int(px * scale); s.render.resolution_y = int(px * scale * H / W)
    s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    s.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]
    b.inputs[0].default_value = (*lin("#7f9cff" if night else "#ffc9b8"), 1); b.inputs[1].default_value = .42 if night else .55
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); o.location = (0, -H / 2, 40)
    c.type = "ORTHO"; c.ortho_scale = max(W, H); bpy.context.collection.objects.link(o); s.camera = o
    # 主光：夜里是左上的月光，天亮后是右上的朝阳
    area((-W * .55, 5, 11) if night else (W * .6, 4, 9), (0, -H * .45, 0), (14 if night else 12) * W * H, "#dfe6ff" if night else "#ffd9a8", 3.2)

def area(loc, to, e, col, size):
    from mathutils import Vector
    d = bpy.data.lights.new("l", "AREA"); d.energy = e; d.color = lin(col); d.size = size
    o = bpy.data.objects.new("l", d); o.location = loc
    o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); bpy.context.collection.objects.link(o)

def point(loc, e, col, size=.2):
    d = bpy.data.lights.new("p", "POINT"); d.energy = e; d.color = lin(col); d.shadow_soft_size = size
    o = bpy.data.objects.new("p", d); o.location = loc; bpy.context.collection.objects.link(o)

mats = {}
def paper(col, glow=0):
    k = (col, glow)
    if k in mats: return mats[k]
    m = bpy.data.materials.new(col); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; p = N["Principled BSDF"]
    c = lin(col)
    p.inputs["Roughness"].default_value = .92; p.inputs["Specular IOR Level"].default_value = .15
    co = N.new("ShaderNodeNewGeometry")
    # 纸纤维：细颗粒凹凸 + 一点点深浅
    n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 22; n.inputs["Detail"].default_value = 6; n.inputs["Roughness"].default_value = .75
    L.new(co.outputs["Position"], n.inputs["Vector"])
    b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .22; b.inputs["Distance"].default_value = .02
    L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    r = N.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .7
    r.color_ramp.elements[0].color = (*[x * .9 for x in c], 1); r.color_ramp.elements[1].color = (*[min(1, x * 1.07) for x in c], 1)
    L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
    if glow: p.inputs["Emission Color"].default_value = (*c, 1); p.inputs["Emission Strength"].default_value = glow
    mats[k] = m; return m

def sheet(pts, z, col, thick=.045, glow=0, holes=()):
    cu = bpy.data.curves.new("s", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"
    cu.extrude = thick / 2; cu.bevel_depth = .008; cu.bevel_resolution = 1
    for poly in (pts, *holes):
        sp = cu.splines.new("POLY"); sp.points.add(len(poly) - 1); sp.use_cyclic_u = True
        a = np.ones((len(poly), 4)); a[:, 2] = 0; a[:, :2] = np.asarray(poly); sp.points.foreach_set("co", a.ravel())
    o = bpy.data.objects.new("s", cu); o.location.z = z; cu.materials.append(paper(col, glow)); bpy.context.collection.objects.link(o); return o

def catcher(W, H):
    me = bpy.data.meshes.new("c"); me.from_pydata([(-W, H, 0), (W, H, 0), (W, -2 * H, 0), (-W, -2 * H, 0)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("c", me); bpy.context.collection.objects.link(o); o.is_shadow_catcher = True

def ell(cx, cy, rx, ry=None, n=64, rot=0):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); x, y = rx * np.cos(a), (ry or rx) * np.sin(a)
    return np.stack([cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot)], 1)

def blob(cx, cy, rx, ry, seed, wob=.05, n=240, power=2.0):
    """不规则的圆角块：水潭、沙洲、石头都用它"""
    r = np.random.RandomState(seed); a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    k = (np.abs(np.cos(a)) ** power + np.abs(np.sin(a)) ** power) ** (-1 / power)
    for f in (2, 3, 5, 7): k = k * (1 + wob / math.sqrt(f) * np.sin(f * a + r.uniform(0, 6.28)))
    return np.stack([cx + rx * k * np.cos(a), cy + ry * k * np.sin(a)], 1)

def strip(W, f, bottom, n=500):
    x = np.linspace(-W / 2 - .6, W / 2 + .6, n); return np.concatenate([np.stack([x, f(x)], 1), [[W / 2 + .6, bottom], [-W / 2 - .6, bottom]]])

def crest(y, amp, wl, ph):
    """纸雕海浪：一边缓一边陡，浪尖微微卷"""
    def f(x):
        u = 2 * np.pi * x / wl + ph
        return y + amp * (np.sin(u + .55 * np.sin(u)) + .28 * np.sin(2.1 * u + 1) * .6)
    return f

def leafpoly(L, w, n=60, bend=0.0):
    t = np.linspace(0, 1, n); half = w * np.sin(np.pi * t ** .8) ** .9
    x = L * t; mid = bend * L * t ** 2
    return np.concatenate([np.stack([x, mid + half], 1), np.stack([x, mid - half], 1)[::-1]])

def place(p, x, y, rot, s=1, flip=False):
    p = np.asarray(p) * s
    if flip: p = p * [1, -1]
    c, d = math.cos(rot), math.sin(rot); return np.stack([x + p[:, 0] * c - p[:, 1] * d, y + p[:, 0] * d + p[:, 1] * c], 1)

def frond(x, y, rot, L, col, vein, z, n=9):
    """羽状叶：一片片小叶插在叶脉两侧"""
    sheet(place(np.array([[0, -.03], [L, -.01], [L, .01], [0, .03]]), x, y, rot), z + .05, vein, .03)
    for i in range(n):
        t = .14 + .84 * i / n; l = L * (.46 * math.sin(math.pi * (.18 + .8 * t)) + .06)
        for sgn in (1, -1):
            px, py = x + math.cos(rot) * L * t, y + math.sin(rot) * L * t
            sheet(place(leafpoly(l, l * .15, bend=-.12 * sgn), px, py, rot + sgn * (.95 - .35 * t)), z + .012 * i, col, .02)

def monstera(x, y, rot, s, col, vein, z):
    a = np.linspace(-np.pi, np.pi, 420, endpoint=False)
    r = 1.0 * (1 + .18 * np.cos(a)) * (1 - .55 * np.exp(-((np.abs(np.abs(a) - np.pi)) / .22) ** 2))
    for c in (.62, 1.12, 1.62, 2.12):
        for sg in (1, -1): r = r * (1 - .52 * np.exp(-((a - sg * c) / .075) ** 2))
    p = np.stack([r * np.cos(a) + .75, r * np.sin(a) * .86], 1)
    sheet(place(p, x, y, rot, s), z, col, .03)
    sheet(place([[-.7, -.03], [1.75, -.006], [1.75, .006], [-.7, .03]], x, y, rot, s), z + .03, vein, .02)
    for c in (.87, 1.37, 1.87):
        for sg in (1, -1):
            sheet(place([[0, -.014], [.82, 0], [0, .014]], x + s * .55 * math.cos(rot) * (1.5 - c * .55), y + s * .55 * math.sin(rot) * (1.5 - c * .55), rot + sg * c * .8, s), z + .03, vein, .015)

def flower(x, y, s, z, rot=0):
    for i in range(5):
        a = rot + i * 2 * math.pi / 5
        sheet(ell(x + s * .55 * math.cos(a), y + s * .55 * math.sin(a), s * .52, s * .4, rot=a), z + .012 * (i % 3), "#fff4df", .02)
    sheet(ell(x, y, s * .2), z + .07, "#f3874a", .03)
    for i in range(3): sheet(ell(x + s * (.3 + .08 * i) * math.cos(rot + .4 + i * .4), y + s * (.3 + .08 * i) * math.sin(rot + .4 + i * .4), s * .07), z + .09, "#f3c24f", .02)

def star(x, y, s, z, col, rot=.3):
    a = np.linspace(0, 2 * np.pi, 200, endpoint=False); r = s * (.62 + .38 * np.cos(5 * a)) 
    sheet(place(np.stack([r * np.cos(a), r * np.sin(a)], 1), x, y, rot), z, col, .07)
    for k in range(5):
        for q in (.25, .5, .72): sheet(ell(x + s * q * math.cos(rot + k * 2 * math.pi / 5), y + s * q * math.sin(rot + k * 2 * math.pi / 5), s * .045), z + .05, "#ffd9a0", .02)

def shell(x, y, s, z, col, rib, rot):
    a = np.linspace(-1.15, 1.15, 90); r = s * (1 + .05 * np.abs(np.sin(a * 6)))
    p = np.concatenate([np.stack([r * np.cos(a), r * np.sin(a)], 1), [[-.1 * s, .2 * s], [-.18 * s, 0], [-.1 * s, -.2 * s]]])
    sheet(place(p, x, y, rot), z, col, .06)
    for k in (-.8, -.4, 0, .4, .8): sheet(place([[0, -.012], [.86, -.022], [.86, .022], [0, .012]], x, y, rot + k, s), z + .045, rib, .02)

def rock(x, y, rx, ry, z, seed, cols=("#4d6f86", "#34526d", "#6c8fa1")):
    r = np.random.RandomState(seed); a = np.sort(np.linspace(0, 2 * np.pi, 9, endpoint=False) + r.uniform(-.22, .22, 9))
    p = np.stack([x + rx * np.cos(a), y + ry * np.sin(a) * np.where(np.sin(a) < 0, .75, 1)], 1); sheet(p, z, cols[0], .1)
    top = np.stack([x - .08 * rx + rx * .62 * np.cos(a), y + .22 * ry + ry * .6 * np.sin(a)], 1); sheet(top, z + .07, cols[2], .05)
    sheet(np.array([[x + rx * .1, y + ry * .6], [x + rx * .82, y + ry * .1], [x + rx * .75, y - ry * .5], [x + rx * .15, y - ry * .6]]), z + .055, cols[1], .03)

PAL = dict(
    sky=["#101a5e", "#15247a", "#1b3196", "#2443b2", "#3158c9"], hill=["#1f5c86", "#1c7a7c"],
    sea=["#2466a8", "#1f5b9f", "#1b4f94", "#174589", "#143b7d", "#123472", "#123a74", "#14477a", "#175880", "#1b6b86"],
    cloud="#3a5cc9", edge=["#5b96d6", "#3a74bd", "#3f93a8"], foam="#d9ecf2", wet="#d9a660", sand=["#f8c878", "#ffd387", "#ffdc96"],
) if night else dict(
    sky=["#c95d86", "#e27a7c", "#f39a72", "#f9bb76", "#ffdc92"], hill=["#a7688f", "#7f7a9c"],
    sea=["#f0a58c", "#dd8f92", "#c07f9b", "#a077a4", "#8474ab", "#7078b0", "#6284b5", "#5895b9", "#52a6ba", "#55b6ba"],
    cloud="#fff0d6", edge=["#ffd9b0", "#eab5b4", "#bfe3d6"], foam="#fffaf0", wet="#e0b98a", sand=["#f3d3a0", "#f8deb0", "#fdeac6"],
)
LEAF = [("#1f7a62", "#175c50"), ("#2f9c78", "#1d7460"), ("#9cc84a", "#5f9a3c")]

def lighthouse(x, top, z, h):
    """塔顶 top 在画面最上方；灯室中心 = top-.62"""
    base = top - h
    tw = lambda y: .30 + .24 * (top - 1.05 - y) / max(.1, h - 1.05)
    body = [[x - tw(top - 1.05), top - 1.05], [x + tw(top - 1.05), top - 1.05], [x + tw(base), base], [x - tw(base), base]]
    sheet(np.array(body), z, "#f2b544", .16)
    sheet(np.array([[x + .02, top - 1.05], [x + tw(top - 1.05), top - 1.05], [x + tw(base), base], [x + .1, base]]), z + .1, "#dd9834", .03)
    for k in (0, 1):
        a, b = top - 1.6 - k * (h - 1.6) * .42, top - 1.6 - k * (h - 1.6) * .42 - (h - 1.6) * .17
        sheet(np.array([[x - tw(a), a], [x + tw(a), a], [x + tw(b), b], [x - tw(b), b]]), z + .13, "#e8683f", .03)
    sheet(np.array([[x - .3, top - .42], [x + .3, top - .42], [x + .3, top - .9], [x - .3, top - .9]]), z + .02, "#fff2c4", .1, glow=2.2 if night else .5)
    for dx in (-.3, -.1, .1, .3): sheet(np.array([[x + dx - .022, top - .4], [x + dx + .022, top - .4], [x + dx + .022, top - .92], [x + dx - .022, top - .92]]), z + .12, "#b8472a", .02)
    sheet(np.array([[x - .5, top - .88], [x + .5, top - .88], [x + .44, top - 1.08], [x - .44, top - 1.08]]), z + .15, "#e8683f", .08)
    sheet(np.array([[x, top + .08], [x + .48, top - .42], [x - .48, top - .42]]), z + .15, "#ef7a45", .08)
    sheet(np.array([[x + .02, top + .05], [x + .48, top - .42], [x + .06, top - .42]]), z + .21, "#d2592f", .02)
    sheet(ell(x, top + .1, .07), z + .2, "#f3c24f", .06)

def sea(W, H, px, wide):
    setup(W, H, px, False)
    top = -.3; hor = -2.75 if not wide else -2.5; cy = top - .66
    # 夜空：一圈圈从灯塔散开的剪纸光晕，越靠近灯越亮
    radii = [30, 6.4, 4.4, 2.75, 1.45] if not wide else [40, 9.5, 6.2, 3.8, 1.9]
    big = np.array([[-W, 3], [W, 3], [W, -H - 3], [-W, -H - 3]]) 
    sheet(big, 0, PAL["sky"][0], .05)
    for i, r in enumerate(radii[1:], 1):
        a = np.linspace(0, 2 * np.pi, 360, endpoint=False); k = 1 + .035 * np.sin(9 * a + i) + .02 * np.sin(5 * a + 2 * i)
        sheet(np.stack([r * k * np.cos(a), cy + r * k * np.sin(a)], 1), .1 * i, PAL["sky"][i], .05)
    if night:
        for _ in range(26 if not wide else 60):
            x, y = R.uniform(-W / 2, W / 2), R.uniform(hor + .4, -.1)
            if abs(x) < 1.1: continue
            s = R.uniform(.025, .06); a = np.linspace(0, 2 * np.pi, 8, endpoint=False); r = np.where(np.arange(8) % 2, .35, 1) * s * 1.6
            sheet(np.stack([x + r * np.cos(a), y + r * np.sin(a)], 1), .56, "#fff1c9", .02, glow=.9)
    if wide:
        sheet(ell(-W * .33, -1.35, .52), .5, "#fff3d6", .08, glow=.55 if night else .3)
    for (cx, y, s) in ([(-3.6, -1.75, .8), (3.7, -1.15, .95), (2.6, -2.2, .6)] if not wide else [(-5.2, -1.7, 1), (5.3, -1.1, 1.2), (8.4, -1.9, .9), (-8.8, -1.0, .8)]):
        c = [ell(cx + dx * s, y + dy * s, rr * s) for dx, dy, rr in ((-.9, 0, .32), (-.4, .18, .45), (.2, .1, .5), (.8, 0, .34))]
        for j, p in enumerate(c): sheet(p, .6 + .02 * (j % 2 * 2 + j // 2), PAL["cloud"], .015)
        sheet(np.concatenate([ell(cx - 1.05 * s, y - .14 * s, .19 * s)[16:48], ell(cx + .98 * s, y - .14 * s, .19 * s)[[*range(48, 64), *range(0, 17)]]]), .7, PAL["cloud"], .015)
    # 远山
    bumps = lambda c: (lambda x: hor - .12 + sum(h * np.exp(-((x - m) / w) ** 2) for m, h, w in c))
    q = W / 9
    sheet(strip(W, bumps([(-3.6 * q, .95, 1.2 * q), (-1.9 * q, .55, .8 * q), (3.1 * q, .8, 1.0 * q), (4.6 * q, 1.05, .9 * q)]), -H), .72, PAL["hill"][0])
    sheet(strip(W, bumps([(-4.4 * q, .7, .9 * q), (-2.7 * q, .42, .8 * q), (2.2 * q, .38, .6 * q), (3.9 * q, .6, .8 * q)]), -H), .84, PAL["hill"][1])
    # 海：十层纸浪，越近越靠前
    n = len(PAL["sea"]); span = (H - 1) + hor
    for i, c in enumerate(PAL["sea"]):
        t = i / (n - 1); y = hor - .1 - span * t ** 1.25
        f = crest(y, .07 + .13 * t, 1.5 + 2.1 * t, i * 2.4)
        # 每层浪后面衬一张浅色纸，露出一线浪花
        sheet(strip(W, lambda x: f(x) + .02 + .05 * t + .03 * np.sin(x * 2.3 + i), -H - 2), .9 + .13 * i, PAL["edge"][min(2, i // 4)], .03)
        sheet(strip(W, f, -H - 2), .95 + .13 * i, c, .05)
    # 灯塔和礁石，立在第三、四层浪之间
    zt = .95 + .13 * 2 + .03; h = 4.0 if not wide else 3.6
    lighthouse(0, top, zt, h)
    b = top - h
    for x, y, rx, ry, s in ((-.75, b + .02, .62, .4, 3), (.7, b - .02, .72, .46, 5), (0, b - .12, .85, .42, 8)): rock(x, y, rx, ry, zt + .12 + s * .004, s)
    for x, s in ((-1.25, .2), (-.95, .26), (-.55, .2), (-.1, .24), (.4, .22), (.85, .27), (1.25, .18)): sheet(ell(x, b - .42, s, s * .6), zt + .3 + .1 * abs(x) * .3 + (.03 if x > 0 else 0), PAL["foam"], .012)
    # 水面上的几道反光
    for _ in range(18 if not wide else 34):
        j = R.randint(2, n - 1); t = j / (n - 1); t2 = (j + 1) / (n - 1)
        y = hor - .1 - span * (t ** 1.25 * .45 + t2 ** 1.25 * .55); x = R.uniform(-W / 2, W / 2); w = R.uniform(.25, .6)
        if abs(x) < 1.8 and y > b - .7: continue
        for dx, dy, k in ((0, 0, 1), (.35, -.12, .55)): sheet(ell(x + dx, y + dy, w * k, .03), .985 + .13 * j + .001 * (_ * 2 + (dx > 0)), PAL["edge"][min(2, j // 4)], .01)
    if night: point((0, cy, zt + 1.5), 260, "#ffd27a", .3)
    else: area((0, 3, 5), (0, -6, 0), 260, "#ffb58a", 3)

def beach(W, H, px, wide):
    setup(W, H, px, True); catcher(W, H)
    s = PAL["sand"]
    sheet(strip(W, crest(-.55, .13, 3.4, 1), -H - 2), .12, PAL["foam"], .05)
    sheet(strip(W, crest(-.78, .12, 4.4, 2.1), -H - 2), .24, PAL["sea"][-1], .05)
    sheet(strip(W, crest(-.95, .13, 3.9, .3), -H - 2), .36, PAL["foam"], .05)
    sheet(strip(W, crest(-1.2, .1, 4.8, 1.2), -H - 2), .48, PAL["wet"], .05)
    sheet(strip(W, crest(-1.5, .1, 5.6, .2), -H - 2), .6, s[0], .05)
    sheet(strip(W, crest(-2.3, .14, 7.2, 2), -H - 2), .7, s[1], .05)
    sheet(strip(W, crest(-3.6, .16, 8.2, .6), -H - 2), .8, s[2], .05)
    e = W / 2
    star(-e + .55, -1.75, .3, .78, "#ee6f4c"); shell(e - .55, -1.8, .34, .78, "#f6c5a8", "#e79a80", 1.9)
    if wide:
        rock(-e + 3.4, -2.0, .6, .42, .82, 11); star(e - 3.6, -2.5, .32, .85, "#f3a64a", .8); shell(-e + 5.2, -2.6, .3, .85, "#cfe3e6", "#8fb8c4", 1.2)

def leaf(W, H, px):
    """左下角的一丛叶子，右边由网页镜像"""
    setup(W, H, px, True); catcher(W, H)
    x = -W / 2
    frond(x - .2, -H + .5, 1.12, 2.5, *LEAF[0], .15); frond(x - .2, -H + .2, .3, 3.1, *LEAF[1], .35)
    monstera(x + .1, -H + .15, .78, 1.0, *LEAF[2], .65)
    flower(x + 1.05, -H + .55, .34, .95, .4)

def wave(W, H, px):
    """喊 Cabo 时从下往上扑过全桌的大浪"""
    setup(W, H, px, True)
    def curl(y, amp, wl, ph):  # 尖浪头
        return lambda x: y + amp * (1 - 2 * np.abs(np.sin(np.pi * x / wl + ph)) ** .75) + .12 * np.sin(3 * x + ph)
    for i, (c, y) in enumerate((("#f4fbf7", -1.0), ("#2f78c4", -1.32), ("#f4fbf7", -1.95), ("#2a5fb4", -2.2), ("#dff2ee", -3.0), ("#1f4aa0", -3.2), ("#1b3f90", -4.3))):
        sheet(strip(W, curl(y, .62 - .04 * i, 2.9 - .15 * i, i * .8), -H - 2), .1 + .22 * i, c, .06)
    for _ in range(26):
        x, y, q = R.uniform(-W / 2, W / 2), R.uniform(-1.1, -.15), R.uniform(.05, .15); sheet(ell(x, y, q), .2 + R.uniform(0, .3), "#f4fbf7", .06)

def pool(W, H, px):
    setup(W, H, px, True); catcher(W, H)
    cx, cy = 0, -H / 2; s = PAL["sand"]
    a, b = W / 2 - .42, H / 2 - .42
    sheet(blob(cx, cy, a + .2, b + .2, 2, .02, power=5), .08, PAL["foam"], .05)
    sheet(blob(cx, cy, a + .06, b + .06, 4, .018, power=5), .2, PAL["wet"], .06)
    cols = (["#ffca74", "#3fb5a6", "#2f9c9b", "#25858f", "#1d7083"] if night else ["#fbe3b6", "#5cc0ae", "#45aca8", "#36989f", "#2b8494"])
    # 从外到里一层层挖下去：每层是带洞的纸，最里面最深
    inset = [.0, .3, .5, .72, .98]
    for i, c in enumerate(cols):
        o = blob(cx, cy, a - .06, b - .06, 5, .015, power=5); z = .85 - .13 * i
        if i == len(cols) - 1: sheet(o, z, c, .05)
        else: sheet(o, z, c, .05, holes=[blob(cx, cy, a - inset[i + 1], b - inset[i + 1], 6 + i, .02, power=5)[::-1]])
    star(-a + .2, b + cy - .22, .24, .95, "#ee6f4c", .5); shell(a - .22, cy - b + .24, .25, .95, "#f6c5a8", "#e79a80", 2.3)
    for x, y, r in ((a - .5, cy + b - .1, .07), (a - .3, cy + b - .2, .05), (-a + .45, cy - b + .1, .07), (-a + .62, cy - b + .06, .045)): sheet(ell(x, y, r, r * .8), .93, "#8fa3a8", .05)

if what == "sea-tall": sea(9, 19.5, 900, False)
elif what == "sea-wide": sea(19.2, 12, 1920, True)
elif what == "beach-tall": beach(9, 9, 900, False)
elif what == "beach-wide": beach(19.2, 7.2, 1920, True)
elif what == "leaf": leaf(5.4, 3.6, 540)
elif what == "wave": wave(10, 6, 1000)
elif what == "pool": pool(9, 4.7, 900)
bpy.context.scene.render.filepath = out
bpy.ops.render.render(write_still=True)
