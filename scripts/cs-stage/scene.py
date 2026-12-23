"""犯罪现场的侦探室：雨夜的办公桌，前面是百叶窗。四种灯光分开渲染，网页里叠加（Blender Python，pip install bpy pillow）。
用法：python scene.py <东西> <输出.png> [清晰度倍数] [采样数]
东西：tall-lamp tall-moon tall-red tall-dawn，wide- 同样四种，badge marker"""
import bpy, math, sys, random
from mathutils import Vector

what, out = sys.argv[1:3]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 48
rnd = random.Random(7)

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
def setup(px, py, alpha=False):
    S.render.engine = "CYCLES"; S.cycles.device = "CPU"; S.cycles.samples = samples; S.cycles.use_denoising = True
    S.cycles.max_bounces = 4; S.cycles.diffuse_bounces = 2; S.cycles.glossy_bounces = 2; S.cycles.caustics_reflective = S.cycles.caustics_refractive = False
    S.render.resolution_x = int(px * K); S.render.resolution_y = int(py * K); S.render.film_transparent = alpha
    S.render.image_settings.file_format = "PNG"; S.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    S.view_settings.view_transform = "Standard"
def world(c, e):
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(c), 1); b.inputs[1].default_value = e
def put(o): S.collection.objects.link(o); return o
def look(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
def light(kind, loc, to, e, c, size=1, **k):
    d = bpy.data.lights.new("l", kind); d.energy = e; d.color = lin(c)
    if kind == "AREA": d.size = size
    elif kind == "SUN": d.angle = size
    else: d.shadow_soft_size = size
    for a, b in k.items(): setattr(d, a, b)
    o = put(bpy.data.objects.new("l", d)); o.location = loc; look(o, to); return o

def mat(col, rough=.6, metal=0, noise=0, scale=(4, 4, 4), bump=.1, coat=0):
    m = bpy.data.materials.new(col); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal; p.inputs["Coat Weight"].default_value = coat
    c = lin(col); p.inputs["Base Color"].default_value = (*c, 1)
    if noise:
        g = N.new("ShaderNodeNewGeometry"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = scale; n = N.new("ShaderNodeTexNoise"); n.inputs["Detail"].default_value = 9; n.inputs["Roughness"].default_value = .7; n.inputs["Scale"].default_value = 1
        L.new(g.outputs["Position"], mp.inputs[0]); L.new(mp.outputs[0], n.inputs["Vector"])
        r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .32; e[1].position = .68
        e[0].color = (*[x * (1 - noise) for x in c], 1); e[1].color = (*[min(1, x * (1 + noise)) for x in c], 1)
        L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
        b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .03; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    return m
def glow(c, e):
    m = bpy.data.materials.new("glow"); m.use_nodes = True; N = m.node_tree.nodes; x = N.new("ShaderNodeEmission"); x.inputs[0].default_value = (*lin(c), 1); x.inputs[1].default_value = e
    m.node_tree.links.new(x.outputs[0], N["Material Output"].inputs[0]); return m
def fin(o, m, bevel=0, seg=3, smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg
    if smooth:
        for f in o.data.polygons: f.use_smooth = True
        if bevel: o.modifiers.new("w", "WEIGHTED_NORMAL")
    return o
def cube(loc, size, m, bevel=.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False); return fin(o, m, bevel)
def cyl(loc, r, h, m, bevel=.02, rot=(0, 0, 0), r2=None, v=64):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, location=loc, rotation=rot, vertices=v); return fin(bpy.context.object, m, bevel)
def lathe(profile, loc, m, rot=(0, 0, 0)):
    """把 [(半径, 高度)] 转一圈"""
    n = 72; vs, fs = [], []
    for r, z in profile: vs += [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    for j in range(len(profile) - 1): fs += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    me = bpy.data.meshes.new("l"); me.from_pydata(vs, [], fs); o = put(bpy.data.objects.new("l", me)); o.location = loc; o.rotation_euler = rot
    fin(o, m); return o
def tube(pts, r, m, cyc=False):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 5; s = cu.splines.new("NURBS"); s.points.add(len(pts) - 1); s.use_cyclic_u = cyc; s.use_endpoint_u = not cyc; s.order_u = 3
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    cu.materials.append(m); return put(bpy.data.objects.new("t", cu))
def shape(pts, h, m, bevel=.03, loc=(0, 0, 0)):
    cu = bpy.data.curves.new("s", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = h; cu.bevel_depth = bevel; cu.bevel_resolution = 4; s = cu.splines.new("POLY"); s.points.add(len(pts) - 1); s.use_cyclic_u = True
    for p, q in zip(s.points, pts): p.co = (*q, 0, 1)
    cu.materials.append(m); o = put(bpy.data.objects.new("s", cu)); o.location = loc; return o

if what in ("badge", "marker"):
    setup(520, 600, True) if what == "badge" else setup(240, 400, True)
    world("#8a7a66", .55); c = bpy.data.cameras.new("c"); c.type = "ORTHO"; o = put(bpy.data.objects.new("c", c)); o.location = (0, 0, 10); S.camera = o
    light("AREA", (-4, 4, 6), (0, 0, 0), 520, "#fff0d0", 2.5); light("AREA", (5, -2, 4), (0, 0, 0), 160, "#ffb060", 3); light("AREA", (0, 6, 2), (0, 0, 0), 200, "#bcd4ff", 1.5)
    brass = mat("#c8923a", .26, 1, .12, (9, 9, 9), .05); dark = mat("#3a2412", .5, .7)
    if what == "badge":
        c.ortho_scale = 5
        # 上缘三个尖、下面收成一点的盾
        top = [(-1.62, 1.5), (-1.05, 1.82), (-.55, 1.62), (0, 2.12), (.55, 1.62), (1.05, 1.82), (1.62, 1.5)]
        side = [(1.62 + .12 * math.sin(t * math.pi), 1.5 - t * 1.6) for t in [i / 12 for i in range(1, 13)]]
        low = [(1.62 * math.cos(t * math.pi / 2) ** .8, -.1 - 1.95 * math.sin(t * math.pi / 2) ** 1.25) for t in [i / 16 for i in range(1, 17)]]
        half = side + low; full = top + half + [(-x, y) for x, y in reversed(half[:-1])]
        shape(full, .1, brass, .1); shape([(x * .86, y * .86) for x, y in full], .1, dark, .02, (0, 0, .12)); shape([(x * .8, y * .8) for x, y in full], .1, brass, .06, (0, 0, .14))
        for k in range(24):
            a = k / 24 * 2 * math.pi; cube((math.cos(a) * .82, math.sin(a) * .82 + .02, .3), (.5, .035, .05), brass, .01, (0, 0, a))
        cyl((0, .02, .34), .66, .16, dark, .02); lathe([(.62, 0), (.7, .1), (.78, .1), (.82, 0)], (0, .02, .34), brass)
        star = [((.52 if i % 2 == 0 else .22) * math.sin(i * math.pi / 5), (.52 if i % 2 == 0 else .22) * math.cos(i * math.pi / 5)) for i in range(10)]
        shape(star, .06, brass, .05, (0, .02, .46))
        for x, y in ((-1.02, 1.18), (1.02, 1.18), (0, -1.28)): bpy.ops.mesh.primitive_uv_sphere_add(radius=.1, location=(x, y, .28)); fin(bpy.context.object, brass)
    else:
        c.ortho_scale = 4
        lathe([(0, -1.55), (.62, -1.55), (.66, -1.5), (.66, -1.36), (.56, -1.3), (.56, -1.2), (.62, -1.1), (.6, .55), (.5, .72), (.5, .9), (.47, .9)], (0, 0, 0), brass, (math.radians(-90), 0, 0))
        lathe([(.47, .9), (.45, 1.15), (.34, 1.45), (.18, 1.62), (0, 1.66)], (0, 0, 0), mat("#a85f3c", .3, 1, .1, (8, 8, 8), .04), (math.radians(-90), 0, 0))
else:
    size, mood = what.split("-"); tall = size == "tall"
    setup(840, 1720) if tall else setup(1720, 1080)
    W = 7.2 if tall else 15.5  # 桌宽
    wood = mat("#4a2a18", .38, 0, .5, (1.1, 14, 14), .12, .35); trim = mat("#38200f", .4, 0, .4, (12, 1, 12), .1, .3)
    leather = mat("#16342a", .55, 0, .25, (22, 22, 22), .35); gold = mat("#b98a3c", .3, 1); paper = mat("#d9c8a4", .85, 0, .12, (5, 5, 5), .15); folder = mat("#b88a4c", .8, 0, .15, (7, 7, 7), .15)
    steel = mat("#aab0b4", .25, 1); black = mat("#131313", .35, 0, 0, coat=.5); wall = mat("#23342e", .8, 0, .2, (3, 3, 3), .1); slat = mat("#8b7458", .5, 0, .2, (1, 20, 20), .05)
    # 桌面：从 y=0（近）到 y=FAR（窗边），垫一块皮面
    FAR = 13 if tall else 8.4
    cube((0, FAR / 2 - 3, -.25), (W + 6, FAR + 6, .5), wood, .06)
    pw, y0, y1 = (W * .5 + .1, -2.6, FAR - 2.6) if tall else (W * .42, -2.6, FAR - 1.9)
    cube((0, (y0 + y1) / 2, .02), (pw * 2, y1 - y0, .06), leather, .05)
    for s in (-1, 1): cube((s * (pw - .16), (y0 + y1) / 2, .055), (.03, y1 - y0 - .3, .012), gold, 0); cube((0, (y0 + y1) / 2 + s * ((y1 - y0) / 2 - .16), .055), (pw * 2 - .3, .03, .012), gold, 0)
    # 后墙、窗、百叶
    wy = FAR + .5; ww, wz0, wz1 = (2.9, 1.0, 5.6) if tall else (4.6, .9, 5.6)
    cube((0, wy + .3, wz0 / 2 - .2), (40, .5, wz0 + .4), wall, 0); cube((0, wy + .3, wz1 + 3), (40, .5, 6), wall, 0)
    for s in (-1, 1): cube((s * (ww + 10), wy + .3, 3), (20, .5, 8), wall, 0); cube((s * (ww + .08), wy, (wz0 + wz1) / 2), (.22, .3, wz1 - wz0 + .4), trim, .03)
    cube((0, wy - .1, wz0 - .06), (ww * 2 + .7, .6, .14), trim, .04); cube((0, wy, wz1 + .08), (ww * 2 + .6, .34, .26), trim, .03)
    n = 19
    for i in range(n): cube((0, wy - .05, wz0 + .14 + i * (wz1 - wz0 - .2) / (n - 1)), (ww * 2 - .1, .2, .02), slat, 0, (math.radians(16), 0, 0))
    for x in (-.62, .62): tube([(x * ww, wy - .2, wz0 + .1), (x * ww, wy - .2, wz1)], .014, slat)
    # 窗外：雨夜的远楼和虚光
    back = {"lamp": ("#0d1a26", .5), "moon": ("#24486c", 1.3), "red": ("#5c100c", 1.5), "dawn": ("#ffbe72", 2.6)}[mood]
    bd = cube((0, wy + 7, 5), (40, .1, 22), glow(*back), 0); bd.visible_shadow = bd.visible_diffuse = False
    if mood != "dawn":
        for _ in range(46):
            x, z = rnd.uniform(-7, 7), rnd.uniform(.2, 5.2); r = rnd.uniform(.05, .2); c = rnd.choice(["#ffb45a", "#ffd9a0", "#e2603a", "#7fb4e8"]) if mood != "red" else rnd.choice(["#ff4a30", "#ff8a50"])
            bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, wy + 6, z)); fin(bpy.context.object, glow(c, 2.4 if mood == "lamp" else 1.6)).visible_shadow = False
    # 桌上的东西，都靠边
    ex = W / 2 - .55 if tall else W / 2 - 1.5; ty = FAR - 1.5
    # 台灯：左后角
    lx, ly = -ex + .1, ty + .2; H = 2.35
    cyl((lx, ly, .12), .62, .18, gold, .05); lathe([(.3, .2), (.12, .35), (.07, .6), (.07, H)], (lx, ly, 0), gold); tube([(lx, ly, H - .05), (lx + .1, ly - .05, H + .35), (lx + .55, ly - .3, H + .42), (lx + .85, ly - .5, H + .1)], .06, gold)
    shade = mat("#14513e", .2, 0, 0, coat=1); lathe([(.12, .42), (.3, .4), (.62, .1), (.8, -.2), (.77, -.2), (.6, .07), (.28, .35), (.1, .38)], (lx + .85, ly - .5, H - .1), shade)
    bulb = Vector((lx + .85, ly - .5, H - .12))
    # 右后角：档案堆和帽子一样的圆碟、咖啡
    for i in range(5): cube((ex - .1 + rnd.uniform(-.07, .07), ty + .15, .1 + i * .15), (1.9, 1.35, .13), folder if i % 2 else paper, .02, (0, 0, rnd.uniform(-.13, .13)))
    cyl((ex - .2, ty + .1, .9), .5, .04, black, .015); lathe([(0, .02), (.24, .02), (.3, .1), (.36, .62), (.33, .62), (.27, .12), (0, .1)], (ex - .2, ty + .1, .9), mat("#e6ddca", .3, coat=1)); cyl((ex - .2, ty + .1, 1.36), .32, .01, mat("#2a1206", .1, coat=1), 0)
    # 放大镜、钢笔、回形针、散落照片
    mx, my = (ex + .25, FAR * .42) if tall else (ex - .1, FAR * .35)
    tube([(mx + .62 * math.cos(a), my + .62 * math.sin(a), .14) for a in [i * math.pi / 8 for i in range(16)]], .07, gold, True); cube((mx - .1, my - 1.35, .14), (.2, 1.3, .2), black, .08, (0, 0, .08))
    px_, py_ = (-ex - .25, FAR * .3) if tall else (-ex + .1, FAR * .32)
    cyl((px_, py_, .13), .085, 1.7, black, .03, (math.radians(90), 0, .16)); cyl((px_ - .16, py_ + .98, .13), .08, .3, gold, .02, (math.radians(-90), 0, .16), .015)
    for i in range(3 if tall else 5):
        a = rnd.uniform(-.5, .5); x = (-ex - .2 if i % 2 else ex + .3) if tall else (-ex - .3 + i * .15 if i % 2 else ex + .3); y = FAR * (.12 + .2 * i)
        if i: cube((x, y, .08 + i * .01), (1.0, 1.2, .015), paper, .003, (0, 0, a)); cube((x, y + .08, .092 + i * .01), (.84, .84, .01), black, 0, (0, 0, a))
    for i in range(7): x, y = rnd.uniform(-ex, ex), rnd.uniform(-2, .6); a = rnd.uniform(0, 3); tube([(x + r * math.cos(a) - s * math.sin(a), y + r * math.sin(a) + s * math.cos(a), .09) for r, s in ((0, 0), (.3, 0), (.36, .05), (.3, .1), (.05, .1), (0, .06), (.05, .025), (.25, .025))], .012, steel)
    # 灯光
    world("#1a2430", {"lamp": .10, "moon": .10, "red": .03, "dawn": .5}[mood])
    aim = (0, FAR * .3, 0)
    if mood == "lamp":
        light("SPOT", bulb, (bulb.x + (1.5 if tall else 3.4), bulb.y - FAR * .36, 0), 2300 if tall else 2900, "#ffb869", .5, spot_size=math.radians(150), spot_blend=.9); light("POINT", bulb - Vector((0, 0, .1)), aim, 60, "#ffcf90", .12)
        light("AREA", (0, -4, 9), (0, FAR * .4, 0), 900 if tall else 1200, "#e8a868", 7)
    elif mood == "moon": light("SUN", (2.6, wy + 9, 8), (0, FAR * .4, 0), 9, "#86b4ff", .006); light("AREA", (0, -3, 9), aim, 190, "#5b8fd0", 7)
    elif mood == "red": light("SUN", (-3.4, wy + 9, 8), (0, FAR * .4, 0), 9, "#ff2a16", .008); light("AREA", (0, -3, 9), aim, 160, "#ff3a20", 7)
    else: light("SUN", (4, wy + 9, 8.4), (0, FAR * .4, 0), 12, "#ffc27a", .008); light("AREA", (0, -4, 9), aim, 420, "#ffd8a8", 8)
    c = bpy.data.cameras.new("c"); c.lens = 50; c.sensor_fit = "VERTICAL"; o = put(bpy.data.objects.new("c", c)); S.camera = o
    c.dof.use_dof = True; c.dof.focus_distance = 12; c.dof.aperture_fstop = .12
    if tall: o.location = (0, -4.2, 13.2); look(o, (0, 5.2, .2)); c.sensor_height = 36; c.angle = math.radians(54)
    else: o.location = (0, -5.4, 9.2); look(o, (0, 3.9, .3)); c.angle = math.radians(47)
S.render.filepath = out; bpy.ops.render.render(write_still=True)
