"""秒懂的画室：背景、白板、马克笔、骰子等（Blender Python，pip install bpy numpy pillow）。
用法：python studio.py <东西> <输出.png> [清晰度倍数] [采样数]
东西：room-tall-day room-tall-lamp room-wide-day room-wide-lamp board back pens eraser die-blank die-stop trophy rail"""
import bpy, math, sys, os, json, tempfile, random
from mathutils import Vector, Matrix
from PIL import Image, ImageDraw

what, out = sys.argv[1:3]
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 48
here = os.path.dirname(os.path.abspath(__file__)); repo = os.path.join(here, "../..")
INK = ["#1d1b1a", "#e0453a", "#f2921d", "#f2c82e", "#3ba55c", "#2f7fd8", "#8a55c9", "#8b5a2b"]
tmp = tempfile.mkdtemp(); rnd = random.Random(5)
pics = json.load(open(os.path.join(repo, "packages/doodle-dash/src/doodles.json")))["kinds"]

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

def scene(px, py, alpha):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 3
    s.render.resolution_x = int(px * scale); s.render.resolution_y = int(py * scale); s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    s.view_settings.view_transform = "Standard"
    return s

def world(col, e):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(col), 1); b.inputs[1].default_value = e

def put(o): bpy.context.collection.objects.link(o); return o
def look(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
def area(loc, to, e, col, size):
    d = bpy.data.lights.new("l", "AREA"); d.energy = e; d.color = lin(col); d.size = size
    o = put(bpy.data.objects.new("l", d)); o.location = loc; look(o, to); return o
def ortho(loc, to, size):
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = size; o = put(bpy.data.objects.new("c", c)); o.location = loc; look(o, to); bpy.context.scene.camera = o

mats = {}
def mat(col, rough=.5, metal=0, coat=0, grain=0, image=None, glow=0):
    k = (col, rough, metal, coat, grain, image, glow)
    if k in mats: return mats[k]
    m = bpy.data.materials.new(str(len(mats))); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*lin(col), 1); p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal; p.inputs["Coat Weight"].default_value = coat
    if grain:
        co = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = grain; n.inputs["Detail"].default_value = 5
        L.new(co.outputs["Position"], n.inputs["Vector"]); b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .16; b.inputs["Distance"].default_value = .03
        L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    if image:
        t = N.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(image); L.new(t.outputs[0], p.inputs["Base Color"])
    if glow: p.inputs["Emission Color"].default_value = (*lin(col), 1); p.inputs["Emission Strength"].default_value = glow
    mats[k] = m; return m

def wood():
    """浅色桦木桌面：沿 x 方向的长木纹"""
    m = bpy.data.materials.new("wood"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    g = N.new("ShaderNodeNewGeometry"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.16, 1.7, 1.7)
    n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 2.1; n.inputs["Detail"].default_value = 9; n.inputs["Distortion"].default_value = .8
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .32; e[0].color = (*lin("#c98744"), 1); e[1].position = .68; e[1].color = (*lin("#efbd78"), 1)
    L.new(g.outputs["Position"], mp.inputs[0]); L.new(mp.outputs[0], n.inputs["Vector"]); L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = .42; p.inputs["Coat Weight"].default_value = .25; p.inputs["Coat Roughness"].default_value = .3
    return m

def slab(w, h, d, r, m, bevel=.04, seg=8):
    """圆角板：xz 平面上 w×h，厚 d（往 +y），正面在 y=0"""
    v = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); v.append((cx + r * math.cos(a), 0, cz + r * math.sin(a)))
    me = bpy.data.meshes.new("s"); n = len(v); me.from_pydata(v, [], [list(range(n))]); uv = me.uv_layers.new()
    for l in me.loops: x, _, z = v[l.vertex_index]; uv.data[l.index].uv = (x / w + .5, z / h + .5)
    o = put(bpy.data.objects.new("s", me)); me.materials.append(m)
    s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = d; s.offset = -1 if me.polygons[0].normal.y < 0 else 1
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; b.limit_method = "ANGLE"
    return o

def lathe(profile, m, n=48):
    """把 (半径, 高度) 的轮廓绕 z 转一圈"""
    v = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for r, z in profile for k in range(n)]
    f = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(profile) - 1) for k in range(n)]
    me = bpy.data.meshes.new("l"); me.from_pydata(v, [], f); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    o = put(bpy.data.objects.new("l", me)); return o

def group(objs, loc=(0, 0, 0), rot=(0, 0, 0), s=1):
    e = put(bpy.data.objects.new("g", None))
    for o in objs: o.parent = e
    e.location = loc; e.rotation_euler = [math.radians(a) for a in rot]; e.scale = (s, s, s); return e

def marker(col, cap=False):
    """马克笔，立着，底在 z=0，高约 4"""
    white = mat("#fbf7ee", .32, coat=.5); c = mat(col, .3, coat=.6)
    a = [lathe([(0, 0), (.4, 0), (.46, .06), (.46, .5), (.44, .56)], c), lathe([(.44, .56), (.46, .6), (.46, 2.75), (.43, 2.82)], white), lathe([(.465, 1.0), (.47, 1.02), (.47, 1.5), (.465, 1.52)], c)]
    if cap: a.append(lathe([(.45, 2.7), (.5, 2.74), (.5, 3.9), (.44, 4.02), (0, 4.04)], c))
    else: a += [lathe([(.43, 2.82), (.36, 3.05), (.24, 3.2), (.24, 3.3)], mat("#2b2927", .4)), lathe([(.2, 3.3), (.2, 3.62), (.1, 3.86), (0, 3.9)], mat(col, .7))]
    return a

def strokes(im, kind, i, box, col, w):
    g = ImageDraw.Draw(im); x0, y0, s = box; L = pics[kind]
    for st in L[i % len(L)]:
        q = [(x0 + st[k] / 255 * s, y0 + st[k + 1] / 255 * s) for k in range(0, len(st), 2)]
        g.line(q, fill=col, width=w, joint="curve")
        for x, y in q: g.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=col)

def doodle_tex(kind, i, col):
    im = Image.new("RGB", (512, 512), "#fffdf6"); strokes(im, kind, i, (90, 90, 332), col, 15)
    f = os.path.join(tmp, f"{kind}{i}.png".replace(" ", "")); im.save(f); return f

def pattern_tex(bg, fg, kinds, cell, n, w):
    """满版淡淡的线稿花纹"""
    S = cell * n; im = Image.new("RGB", (S, S), bg)
    for r in range(n):
        for c in range(n):
            k = kinds[(r * 5 + c * 3) % len(kinds)]
            strokes(im, k, r + c, (c * cell + cell * .18 + rnd.uniform(-.1, .1) * cell, r * cell + cell * .18 + rnd.uniform(-.1, .1) * cell, cell * .6), fg, w)
    f = os.path.join(tmp, "pat" + bg.strip("#") + ".png"); im.save(f); return f

def whiteboard(s, face, corner="#24211f"):
    """白板：边长 s，正面朝 -y。黑色橡胶护角，奶油色边框"""
    fr = slab(s, s, .34 * s / 10, .07 * s, mat("#f3e7cc", .38, coat=.4), .008 * s, 12)
    pan = slab(s * .94, s * .94, .1 * s / 10, .045 * s, face, .003 * s, 12); pan.location.y = -.012 * s
    cs = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            # 护角：一块四分之一圆弧的 L 形
            R, t, L = .085 * s, .05 * s, .17 * s; h = s / 2 + .008 * s; v = []
            v += [(h - L, h), (h - R, h)] + [(h - R + R * math.sin(a), h - R + R * math.cos(a)) for a in [math.pi / 2 * i / 10 for i in range(1, 10)]] + [(h, h - R), (h, h - L)]
            ir = R - t * .72; v += [(h - t, h - L), (h - t, h - t - ir)] + [(h - t - ir + ir * math.cos(a), h - t - ir + ir * math.sin(a)) for a in [math.pi / 2 * i / 8 for i in range(1, 8)]] + [(h - t - ir, h - t), (h - L, h - t)]
            me = bpy.data.meshes.new("k"); me.from_pydata([(x * sx, 0, z * sz) for x, z in v], [], [list(range(len(v)))]); me.materials.append(mat(corner, .55, grain=30 / s * 10))
            o = put(bpy.data.objects.new("k", me)); o.location.y = -.024 * s
            m = o.modifiers.new("t", "SOLIDIFY"); m.thickness = .06 * s; m.offset = -1 if me.polygons[0].normal.y < 0 else 1
            b = o.modifiers.new("b", "BEVEL"); b.width = .008 * s; b.segments = 3; b.limit_method = "ANGLE"; cs.append(o)
    return [fr, pan, *cs]

def hand_tex():
    S = 512; im = Image.new("RGB", (S, S), "#fbf9f4"); g = ImageDraw.Draw(im); c = S / 2; R = 214
    o = [(c + R * math.cos(math.radians(22.5 + 45 * i)), c + R * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]; g.polygon(o, fill="#dd2c26")
    def bar(a, b, w): g.line([a, b], fill="#fff", width=w); [g.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill="#fff") for x, y in (a, b)]
    for x, t in ((-58, -84), (-20, -112), (18, -104), (54, -74)): bar((c + x, c + t), (c + x * .92, c + 30), 32)
    g.rounded_rectangle((c - 72, c + 4, c + 66, c + 116), 46, fill="#fff"); bar((c - 104, c + 4), (c - 54, c + 70), 32)
    f = os.path.join(tmp, "hand.png"); im.save(f); return f

def die(stop_on_top):
    s = 2.0; bpy.ops.mesh.primitive_cube_add(size=s); o = bpy.context.object; me = o.data
    me.materials.append(mat("#fbf9f4", .3, coat=.5)); me.materials.append(mat("#ffffff", .3, coat=.5, image=hand_tex()))
    for p in me.polygons:
        p.use_smooth = True
        if p.normal.z > .9 if stop_on_top else p.normal.z < -.9:
            p.material_index = 1
            for li in p.loop_indices:
                v = me.vertices[me.loops[li].vertex_index].co; me.uv_layers[0].data[li].uv = (v.x / s * 1.12 + .5, v.y / s * 1.12 + .5)
    b = o.modifiers.new("b", "BEVEL"); b.width = .34; b.segments = 8; return o

def mug(col, pens):
    a = [lathe([(0, .1), (1.0, .1), (1.08, .2), (1.12, 2.5), (1.06, 2.56), (.98, 2.5), (.94, .3), (0, .3)], mat(col, .35, coat=.5))]
    for i, c in enumerate(pens):
        t = 360 / len(pens) * i + 20
        a.append(group(marker(c, i % 2 == 0), (.5 * math.cos(math.radians(t)), .5 * math.sin(math.radians(t)), .4), (-13 * math.sin(math.radians(t)), 13 * math.cos(math.radians(t)), 0), .82))
    return a

def eraser():
    a = [slab(3.4, 1.0, 1.5, .22, mat("#ef7d1a", .4, coat=.4), .06), slab(3.3, .62, 1.42, .1, mat("#3a3532", .95, grain=18), .04)]
    a[1].location = (0, .04, -.72); return a

def cylinder(): return lathe([(0, 0), (.92, 0), (1, .08), (1, .82), (.92, .9), (.84, .91), (0, .91)], mat("#f0a51c", .24, metal=.95), 64)

def room(wide, lamp):
    W, H, z0 = (17.6, 11, -3.4) if wide else (9, 17, -4.4)
    s = scene(1760 if wide else 900, 1100 if wide else 1700, False)
    c = bpy.data.cameras.new("c"); o = put(bpy.data.objects.new("c", c)); D = 19; cz = 4.2
    o.location = (0, 4 - D, cz); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o
    big = max(W, H); c.sensor_width = 36; c.lens = 36 * D / big; c.shift_y = (z0 + H / 2 - cz) / big
    # 墙：上半黄漆印着线稿，下半一条深色墙裙
    pat = pattern_tex("#ffc526", "#f4a90c", ["bicycle", "umbrella", "sailboat", "airplane", "cat", "flower", "snail", "hot air balloon", "star", "fish", "guitar", "teapot"], 256, 8, 7)
    m = mat("#ffc526", .75, grain=9, image=pat); wall = slab(26, 26, .2, .01, m, 0); wall.location = (0, 4, 8)
    for z, h, col, y in ((.45, .9, "#f7e3b8", 3.8), (.98, .16, "#fff1cf", 3.68)): b = slab(26, h, .4, .02, mat(col, .5, coat=.2), .03); b.location = (0, y, z)
    d = slab(30, 12, .5, .02, wood(), .05); d.rotation_euler = (-math.pi / 2, 0, 0); d.location = (0, -2, 0)
    # 墙上挂的画
    hang = [("giraffe", 3, 0), ("hot air balloon", 1, 1), ("umbrella", 3, 5), ("snail", 0, 4), ("cat", 3, 0), ("sailboat", 2, 5), ("rabbit", 2, 6), ("cactus", 3, 4), ("octopus", 3, 1), ("castle", 0, 7)]
    spots = [(-7.1, 4.8, 2.4, -5), (-4.6, 5.3, 1.7, 4), (7.0, 4.9, 2.4, 6), (4.6, 5.3, 1.7, -4), (-7.3, 2.35, 1.7, 4), (7.35, 2.4, 1.7, -5)] if wide else [(-3.25, 9.5, 1.9, -6), (3.2, 9.7, 1.9, 6), (-3.5, 6.7, 1.7, 5), (3.5, 6.9, 1.7, -4), (-3.4, 4.0, 1.6, -4), (3.45, 4.1, 1.6, 5), (0, 10.6, 1.9, 2)]
    for i, (x, z, w, r) in enumerate(spots):
        k, n, ci = hang[i]; group(whiteboard(w, mat("#fffdf6", .3, coat=.4, image=doodle_tex(k, n, INK[ci]))), (x, 3.84, z), (0, r, 0))
    # 彩旗
    top = 7.75 if wide else 12.5; span = 18 if wide else 10; n = 17 if wide else 9
    for i in range(n):
        t = i / (n - 1); x = (t - .5) * span; z = top - (.55 if wide else .9) * (1 - (2 * t - 1) ** 2)
        me = bpy.data.meshes.new("f"); me.from_pydata([(-.42, 0, 0), (.42, 0, 0), (0, 0, -.95)], [], [(0, 1, 2)]); me.materials.append(mat(["#e0453a", "#fffdf6", "#2f7fd8", "#fffdf6", "#3ba55c", "#fffdf6"][i % 6], .8))
        f = put(bpy.data.objects.new("f", me)); f.location = (x, 3.6, z); f.rotation_euler = (math.radians(-6), (.5 - t) * -.5, 0); f.modifiers.new("t", "SOLIDIFY").thickness = .03
    # 桌上的东西
    X = 5.6 if wide else 2.9; k = 1 if wide else .8
    group(mug("#2f7fd8", [INK[1], INK[4], INK[3], INK[6], INK[2]]), (-X - .3 * k, 2.5, 0), (0, 0, 10), .85 * k)
    group([cylinder()], (X - 1.1 * k, 2.0, 0), (0, 0, 0), .8 * k); dd = die(True); dd.location = (X + .25, 2.6, .66 * k); dd.scale = (.66 * k,) * 3; dd.rotation_euler = (0, 0, math.radians(28))
    e = group(eraser(), (X - .6, -.6, .42 * k), (0, 0, -24), .52 * k)
    for x, y, r, col in [(-X + .2, .2, 62, INK[1]), (-X + 1.5 * k, -1.3, 100, INK[5])] + ([(X - 2.0, .9, 75, INK[4]), (-X + 2.6, 1.3, 85, INK[6]), (2.4, 2.6, 95, INK[2])] if wide else []):
        group(marker(col, True), (x, y, .3), (90, 0, r), .62 * k)
    if lamp:
        world("#5a52c8", .30)
        d = bpy.data.lights.new("s", "SPOT"); d.energy = 5200 if wide else 6400; d.color = lin("#ffe2a6"); d.spot_size = math.radians(74 if wide else 58); d.spot_blend = .75; d.shadow_soft_size = .5
        o = put(bpy.data.objects.new("s", d)); o.location = (0, -4.5, 13 if wide else 15.5); look(o, (0, 3.2, 1.8 if wide else 3.6))
    else:
        world("#fff0d6", .62); area((-9, -8, 13), (0, 2, 3), 1100, "#fff3dc", 7)
        # 上午的太阳从左边窗户照进来，墙上落下窗格的影子
        d = bpy.data.lights.new("sun", "SUN"); d.energy = 3.0; d.color = lin("#ffe9c0"); d.angle = .012
        o = put(bpy.data.objects.new("sun", d)); v = Vector((.75, 1, -.62)).normalized(); o.rotation_euler = v.to_track_quat("-Z", "Y").to_euler()
        c0 = Vector((.6 if wide else .3, 4, 3.6 if wide else 5.6)) - v * 22; bw, bh = (3.6, 5.2) if wide else (2.6, 6.4)
        def bar(x, z, w, h):
            q = slab(w, h, .05, .01, mat("#000000"), 0); q.location = c0 + Vector((x, 0, z)); q.visible_camera = False; q.visible_diffuse = False; q.visible_glossy = False
        for sx in (-1, 1): bar(sx * (bw + 15), 0, 30, 60); bar(0, sx * (bh + 30), 60, 60)
        bar(0, 0, .3, 60); bar(0, bh * .33, 60, .3); bar(0, -bh * .33, 60, .3)

def studio_light(e=1):
    world("#fff6e8", .75); area((-7, -9, 9), (0, 0, 0), 900 * e, "#fff4e0", 5); area((8, -7, 2), (0, 0, 0), 180 * e, "#ffe0b0", 5)

if what.startswith("room"):
    _, shape, mood = what.split("-"); room(shape == "wide", mood == "lamp")
elif what in ("board", "back"):
    scene(1000, 1000, True); studio_light()
    if what == "board": whiteboard(10, mat("#fffdf6", .35, coat=.15))
    else: whiteboard(10, mat("#ffb81c", .5, image=pattern_tex("#ffb914", "#f39a06", ["bicycle", "cat", "airplane", "umbrella", "snail", "flower", "fish", "star"], 256, 5, 8)))
    ortho((0, -20, 0), (0, 0, 0), 10.3)
elif what == "pens":
    s = scene(1120, 480, True); studio_light(.8)
    for i, c in enumerate(INK): group(marker(c), ((i - 3.5) * 1.25, 0, 0))
    ortho((0, -20, 5), (0, 0, 2.0), 10)
elif what == "eraser":
    scene(640, 460, True); studio_light(.5); group(eraser(), (0, 0, 0), (0, 0, -16)); ortho((0, -14, 9), (0, .7, -.25), 4.9)
elif what.startswith("die"):
    N = 14; s = scene(260, 260, True); world("#fff6e8", .8); area((-6, -4, 9), (0, 0, 0), 520, "#fff4e0", 4); o = die(what == "die-stop")
    ortho((-7, -7, 13), (0, 0, 0), 4.0); o.rotation_mode = "QUATERNION"; ax = Vector((1, -.55, .35)).normalized(); fr = []
    for k in range(N):
        t = 1 - k / (N - 1); o.rotation_quaternion = Matrix.Rotation(-math.radians(660) * t ** 1.35, 4, ax).to_quaternion()
        s.render.filepath = os.path.join(tmp, f"d{k}.png"); bpy.ops.render.render(write_still=True); fr.append(Image.open(s.render.filepath))
    sh = Image.new("RGBA", (fr[0].width * N, fr[0].height)); [sh.paste(f, (i * f.width, 0)) for i, f in enumerate(fr)]; sh.save(out); sys.exit()
elif what == "trophy":
    scene(700, 760, True); studio_light(1.1); gold = mat("#f2ab22", .22, metal=.92)
    a = [lathe([(0, 0), (1.5, 0), (1.55, .1), (1.5, .7), (0, .7)], mat("#2b2724", .35, coat=.5)), lathe([(0, .7), (.95, .7), (.9, .85), (.35, 1.1), (.28, 1.9), (.5, 2.2), (1.25, 2.7), (1.62, 3.6), (1.75, 5.0), (1.85, 5.1), (1.7, 5.14), (1.6, 5.0), (1.45, 3.7), (0, 2.7)], gold, 80)]
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=.82, minor_radius=.15, location=(sx * 1.95, 0, 4.0), rotation=(math.pi / 2, 0, 0), major_segments=48); o = bpy.context.object; o.data.materials.append(gold); [setattr(p, "use_smooth", True) for p in o.data.polygons]
    for x, r, c in ((-.7, -15, INK[1]), (.05, 2, INK[5]), (.75, 17, INK[4])): group(marker(c), (x, .1 * x, 3.0), (0, r, 0), 1.0)
    ortho((0, -20, 8), (0, 0, 3.55), 8.0)
bpy.context.scene.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
