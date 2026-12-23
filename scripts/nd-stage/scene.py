"""脑洞量表的灵感实验室：灰泥墙、铜管、木架上的十支彩色试管（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <东西> <输出.png> [清晰度倍数] [采样数]
东西：tall-day tall-hush tall-glow wide-day wide-hush wide-glow bulb-on bulb-off vial-0…vial-10"""
import bpy, bmesh, math, sys, random
from mathutils import Vector, Euler

what, out = sys.argv[1:3]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 40
rnd = random.Random(7)
# 1 到 10 的颜色，和 apps/web/src/nd/parts.tsx 的 HUES 一致
HUES = ["#3d7be0", "#2fa7d8", "#25b8a0", "#63c05a", "#b5cf3c", "#f3cf3a", "#f8a934", "#f27f3b", "#e6554a", "#d0367c"]

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def setup(px, py, alpha):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 10; s.cycles.transparent_max_bounces = 12; s.cycles.transmission_bounces = 8; s.cycles.caustics_refractive = False; s.cycles.caustics_reflective = False
    s.render.resolution_x = int(px * K); s.render.resolution_y = int(py * K); s.render.film_transparent = alpha; s.cycles.film_transparent_glass = True
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"
    s.view_settings.view_transform = "Standard"
def put(o): bpy.context.collection.objects.link(o); return o
def look(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
def world(c, e):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(c), 1); b.inputs[1].default_value = e
def area(loc, to, e, c, size):
    d = bpy.data.lights.new("l", "AREA"); d.energy = e; d.color = lin(c); d.size = size; o = put(bpy.data.objects.new("l", d)); o.location = loc; look(o, to); return o
def spot(loc, to, e, c, deg, blend=.6, size=.3):
    d = bpy.data.lights.new("s", "SPOT"); d.energy = e; d.color = lin(c); d.spot_size = math.radians(deg); d.spot_blend = blend; d.shadow_soft_size = size; o = put(bpy.data.objects.new("s", d)); o.location = loc; look(o, to); return o
def camera(h, dist=34, up=1.2):
    c = bpy.data.cameras.new("c"); c.angle = 2 * math.atan(h / 2 / dist); o = put(bpy.data.objects.new("c", c)); o.location = (0, -dist, up); look(o, (0, 0, 0)); bpy.context.scene.camera = o

mats = {}
def mat(col, rough=.6, metal=0., bump=0., scale=6., vary=.12, glow=0.):
    k = (col, rough, metal, bump, glow, scale)
    if k in mats: return mats[k]
    m = bpy.data.materials.new(col); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; c = lin(col)
    p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    g = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 7; L.new(g.outputs["Position"], n.inputs["Vector"])
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .3; e[0].color = (*[x * (1 - vary) for x in c], 1); e[1].position = .7; e[1].color = (*[min(1, x * (1 + vary)) for x in c], 1)
    L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
    if bump: b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .03; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    if glow: p.inputs["Emission Color"].default_value = (*c, 1); p.inputs["Emission Strength"].default_value = glow
    mats[k] = m; return m
def wood(col):
    m = mat(col, .5, 0, .15, 3.0, .3); N, L = m.node_tree.nodes, m.node_tree.links
    if not any(n.type == "MAPPING" for n in N):
        mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.35, 4, 5); L.new(N["Geometry"].outputs["Position"], mp.inputs[0]); L.new(mp.outputs[0], N["Noise Texture"].inputs["Vector"])
    return m
def glass(tint="#ffffff", glow=0):
    """glow 大于 0 时整个玻璃罩泛暖光"""
    if tint in mats: return mats[tint]
    m = bpy.data.materials.new("glass"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links
    a = N.new("ShaderNodeBsdfTransparent"); a.inputs[0].default_value = (*lin(tint), 1); b = N.new("ShaderNodeBsdfGlossy"); b.inputs["Roughness"].default_value = .04
    f = N.new("ShaderNodeLayerWeight"); f.inputs[0].default_value = .5; q = N.new("ShaderNodeMath"); q.operation = "POWER"; q.inputs[1].default_value = 3.2; L.new(f.outputs["Facing"], q.inputs[0])
    h = N.new("ShaderNodeMath"); h.operation = "MULTIPLY_ADD"; h.inputs[1].default_value = .55; h.inputs[2].default_value = .05; L.new(q.outputs[0], h.inputs[0]); x = N.new("ShaderNodeMixShader"); L.new(h.outputs[0], x.inputs[0]); L.new(a.outputs[0], x.inputs[1]); L.new(b.outputs[0], x.inputs[2]); L.new(x.outputs[0], N["Material Output"].inputs[0])
    if glow:
        e = N.new("ShaderNodeEmission"); e.inputs[0].default_value = (*lin("#ffc53d"), 1); e.inputs[1].default_value = glow; y = N.new("ShaderNodeMixShader"); y.inputs[0].default_value = .3
        L.new(x.outputs[0], y.inputs[1]); L.new(e.outputs[0], y.inputs[2]); L.new(y.outputs[0], N["Material Output"].inputs[0])
    mats[tint] = m; return m
def liquid(col, glow): return mat(col, .18, 0, 0, 2.2, .1, glow)

def smooth(o):
    for p in o.data.polygons: p.use_smooth = True
def lathe(pts, loc, m, seg=48):
    bm = bmesh.new(); vs = [bm.verts.new((r, 0, z)) for r, z in pts]
    for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], axis=(0, 0, 1), cent=(0, 0, 0), dvec=(0, 0, 0), angle=2 * math.pi, steps=seg, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("m"); bm.to_mesh(me); bm.free(); o = put(bpy.data.objects.new("m", me)); o.location = loc; me.materials.append(m); smooth(o); return o
def cube(x, y, z, a, b, c, m, bev=.05, rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.object; o.scale = (a, b, c); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.rotation_euler.y = rot
    d = o.modifiers.new("b", "BEVEL"); d.width = bev; d.segments = 3; o.data.materials.append(m); smooth(o); return o
def tube(pts, r, m, res=6):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = res; s = cu.splines.new("POLY"); s.points.add(len(pts) - 1)
    for i, p in enumerate(pts): s.points[i].co = (*p, 1)
    cu.materials.append(m); cu.use_fill_caps = True; return put(bpy.data.objects.new("t", cu))
def bend(pts, r=.45, n=8):
    """把折线的角磨圆，水管拐弯用"""
    P = [Vector(p) for p in pts]; o = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, w = b + (a - b).normalized() * r, b + (c - b).normalized() * r
        o += [(u * (1 - t) ** 2 + b * 2 * t * (1 - t) + w * t * t) for t in [i / n for i in range(n + 1)]]
    return [tuple(p) for p in o + [P[-1]]]
def ring(x, y, z, r, w, m, face=True):
    bpy.ops.mesh.primitive_torus_add(location=(x, y, z), major_radius=r, minor_radius=w, major_segments=48, minor_segments=12); o = bpy.context.object; o.rotation_euler.x = math.pi / 2 if face else 0; o.data.materials.append(m); smooth(o); return o

BRASS, COPPER, INK = ("#d9a441", .28, 1), ("#c8703f", .3, 1), ("#3a2a2c", .5)
def flange(x, y, z, r, vert):
    o = lathe([(0, -.1), (r, -.1), (r + .02, -.06), (r + .02, .06), (r, .1), (0, .1)], (x, y, z), mat(*BRASS), 32)
    if not vert: o.rotation_euler.y = math.pi / 2
def vial(x, y, z, n, r=.3, h=2.1, glow=.12, foot=True):
    """一支试管，液面高 n/10"""
    t = .05; lathe(soft([(0, 0), (r * .3, .012), (r * .62, .08), (r * .9, .22), (r, .4)]) + [(r, h), (r + .07, h + .03), (r + .07, h + .1), (r - t, h + .1), (r - t, .42), (r * .6, .16), (0, .06)], (x, y, z), glass())
    if n:
        q = r - t - .015; top = .44 + (h - .74) * n / 10; c = HUES[n - 1]
        lathe(soft([(0, .07), (r * .3, .085), (r * .58, .15), (q * .92, .28), (q, .42)]) + [(q, top), (q - .02, top + .03), (0, top + .02)], (x, y, z), liquid(c, glow))
        for i in range(3 + n // 3):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=rnd.uniform(.025, .055), location=(x + rnd.uniform(-q, q) * .6, y - q * .98, z + .4 + (top - .45) * rnd.random())); o = bpy.context.object; o.data.materials.append(mat("#ffffff", .1, 0, 0, 6, .0, .5)); smooth(o)
    if foot:
        for k in (.34, .82): ring(x, y, z + h * k, r + .03, .035, mat(*BRASS), False)
def soft(L, n=7):
    """过所有点的平滑曲线，让玻璃外形没有棱"""
    r = []
    for i in range(len(L) - 1):
        a, b, c, d = L[max(0, i - 1)], L[i], L[i + 1], L[min(len(L) - 1, i + 2)]
        for j in range(n):
            t = j / n; r.append(tuple(max(0, .5 * (2 * q + (w - p) * t + (2 * p - 5 * q + 4 * w - v) * t * t + (3 * q - p - 3 * w + v) * t ** 3)) if k == 0 else .5 * (2 * q + (w - p) * t + (2 * p - 5 * q + 4 * w - v) * t * t + (3 * q - p - 3 * w + v) * t ** 3) for k, (p, q, w, v) in enumerate(zip(a, b, c, d))))
    return r + [L[-1]]
def bulb(x, y, z, s, on):
    """朝下的灯泡，z 是灯头顶端"""
    g = [(.17, -.42), (.19, -.6), (.3, -.85), (.42, -1.1), (.45, -1.34), (.4, -1.58), (.24, -1.77), (.1, -1.84), (0, -1.855)]
    P = lambda L: [(a * s, b * s) for a, b in L]
    lathe(P(soft(g)), (x, y, z), glass("#fff0c0", 1.5) if on else glass("#aab0ba"))
    lathe(P([(0, 0), (.1, 0), (.12, -.08), (.2, -.1), (.2, -.46), (.17, -.5), (0, -.5)]), (x, y, z), mat(*BRASS) if on else mat("#8d8078", .4, 1))
    for k in (.18, .27, .36): ring(x, y, z - k * s, .2 * s, .022 * s, mat("#a87420", .3, 1) if on else mat("#6f655f", .4, 1), False)
    f = mat("#ffd15c", .4, 0, 0, 6, .02, 9) if on else mat("#5a5350", .5, .6)
    tube([(x - .07 * s, y, z - .48 * s), (x - .16 * s, y, z - 1.05 * s)], .012 * s, mat("#8a8a90", .3, 1)); tube([(x + .07 * s, y, z - .48 * s), (x + .16 * s, y, z - 1.05 * s)], .012 * s, mat("#8a8a90", .3, 1))
    if on: tube([(x + (-.16 + .32 * i / 40) * s, y + .05 * s * math.cos(i * .9), z + (-1.05 - .22 * math.sin(math.pi * i / 40) + .05 * math.sin(i * .9)) * s) for i in range(41)], .02 * s, f)
    else:
        tube([(x - .16 * s, y, z - 1.05 * s), (x - .08 * s, y, z - 1.17 * s)], .018 * s, f); tube([(x + .16 * s, y, z - 1.05 * s), (x + .12 * s, y, z - 1.2 * s)], .018 * s, f)

def book(x, y, z, w, h, c): cube(x, y, z + h / 2, w, .9, h, mat(c, .7, 0, .1), .03); [cube(x, y - .455, z + h * k, w * .96, .02, .05, mat(*BRASS), .005) for k in (.16, .84)]
def flask(x, y, z, s, c, glow):
    P = lambda L: [(a * s, b * s) for a, b in L]
    lathe(P([(0, 0), (.5, 0), (.6, .06), (.6, .16), (.2, .95), (.18, 1.3), (.24, 1.34), (.24, 1.4), (.15, 1.4), (.15, .95), (.54, .17), (.5, .06), (0, .05)]), (x, y, z), glass())
    lathe(P([(0, .07), (.5, .07), (.52, .17), (.33, .56), (0, .56)]), (x, y, z), liquid(c, glow))
def round_flask(x, y, z, s, c, glow):
    n = 16; o = [(.62 * math.sin(math.pi * i / n * .93), .62 - .62 * math.cos(math.pi * i / n * .93)) for i in range(n + 1)]
    P = lambda L: [(a * s, b * s) for a, b in L]
    lathe(P(o + [(.13, 1.7), (.19, 1.74), (.19, 1.8)]), (x, y, z), glass()); m = 11
    q = [(.57 * math.sin(math.pi * i / n * .93), .62 - .57 * math.cos(math.pi * i / n * .93)) for i in range(m)]; lathe(P(q + [(0, q[-1][1])]), (x, y, z), liquid(c, glow)); ring(x, y, z + .02, .3 * s, .05 * s, mat("#7a4a2c", .7), False)
def plant(x, y, z, s):
    lathe([(0, 0), (.34 * s, 0), (.44 * s, .62 * s), (.48 * s, .64 * s), (.48 * s, .74 * s), (.4 * s, .74 * s), (.38 * s, .66 * s), (0, .64 * s)], (x, y, z), mat("#c9684a", .8, 0, .15))
    for i in range(16):
        a = i * 2.4; l = s * rnd.uniform(.7, 1.35); bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=20, ring_count=10); o = bpy.context.object; t = rnd.uniform(.25, .95)
        d = Vector((math.cos(a) * t, math.sin(a) * t, 1.05)).normalized(); o.scale = (.13 * s, .035 * s, l * .5); o.location = Vector((x, y, z + .66 * s)) + d * l * .5; o.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); o.data.materials.append(mat(["#3f8f5c", "#58a868", "#2f7a55"][i % 3], .5, 0, .05)); smooth(o)
def dial(x, y, z, r, turn):
    """小气压表"""
    o = lathe([(0, 0), (r, 0), (r, .16), (r * .86, .2), (r * .84, .12), (0, .12)], (x, y, z), mat(*BRASS)); o.rotation_euler.x = math.pi / 2
    f = lathe([(0, 0), (r * .85, 0)], (x, y - .13, z), mat("#fff6e0", .6)); f.rotation_euler.x = math.pi / 2
    for i in range(9): a = math.radians(-120 + 30 * i); cube(x + math.sin(a) * r * .66, y - .15, z + math.cos(a) * r * .66, .03, .02, r * .16, mat(*INK), .004, a)
    cube(x + math.sin(turn) * r * .24, y - .18, z + math.cos(turn) * r * .24, .045, .02, r * .66, mat("#d0367c", .4), .01, turn); s = lathe([(0, 0), (.08, 0), (.08, .06), (0, .06)], (x, y - .15, z), mat(*INK)); s.rotation_euler.x = math.pi / 2

def lab(wide, mood):
    W, H = (17.6, 11) if wide else (9, 18); setup(1760 if wide else 900, 1100 if wide else 1800, False); camera(max(W, H)); X, Z = W / 2, H / 2
    g = {"day": .12, "hush": .3, "glow": 1.1}[mood]
    wall = {"day": "#f3dcc0", "hush": "#e5cdb8", "glow": "#f8d9ae"}[mood]
    cube(0, 1.6, 0, W * 1.6, .3, H * 1.6, mat(wall, .9, 0, .35, 1.4, .05), .01)
    base = -Z + (2.0 if wide else 3.2)
    # 护墙板和木架
    for i in range(int(W * 1.5 / 1.1)):
        x = -W * .75 + i * 1.1; cube(x, 1.38, base - 2.4, 1.02, .16, 4.6, mat("#4fa39a", .55, 0, .06, 5, .06), .04)
    cube(0, 1.32, base - .02, W * 1.6, .34, .2, mat("#3d8a83", .5), .05)
    sy = -.1; sz = -Z + (.75 if wide else 1.35)
    cube(0, sy, sz - .14, W * 1.6, 2.3, .28, wood("#a8683c"), .05); cube(0, sy - 1.0, sz - .5, W * 1.6, .16, .5, wood("#8a5230"), .04)
    # 十支试管排在正中
    gap = .78 if wide else .74; r = .27 if wide else .25
    for n in range(1, 11): vial((n - 5.5) * gap, sy - .2, sz, n, r, 1.75, g)
    L = 10 * gap + .3; cube(0, sy - .2, sz + .62, L, .74, .1, wood("#7a4527"), .03); [cube(d * L / 2, sy - .2, sz + .5, .14, .8, 1.0, wood("#7a4527"), .03) for d in (-1, 1)]
    if wide:
        round_flask(-6.1, sy, sz, 1.0, HUES[1], g); flask(-5.0, sy - .3, sz, .85, HUES[8], g); [book(-8.55 + i * .36, sy + .2, sz, .3, h, c) for i, (h, c) in enumerate([(1.9, "#3d7be0"), (1.6, "#d0367c"), (2.05, "#2d6f6a"), (1.75, "#f0a030")])]
        plant(8.0, sy, sz, 1.25); flask(5.25, sy, sz, 1.1, HUES[5], g); round_flask(6.45, sy - .1, sz, .82, HUES[2], g)
    # 墙边的铜管
    c = mat(*COPPER); p = lambda pts, r=.16, m=c: tube(bend(pts), r, m)
    for d in (-1, 1):
        e = d * (X - (.5 if wide else .3))
        p([(e, .9, -Z - 2), (e, .9, Z - 1.3), (d * (X - 3.2 if wide else 2.2), .9, Z - 1.3), (d * (X - 3.2 if wide else 2.2), .9, Z + 2)]); [flange(e, .9, z, .27, True) for z in (base + .8, 0, Z - 3.2)]
        if wide: p([(d * (X - 1.15), 1.0, base + .1), (d * (X - 1.15), 1.0, Z - 2.6), (d * (X + 2), 1.0, Z - 2.6)], .1, mat(*BRASS))
    p([(-X - 2, 1.05, Z - .55), (X + 2, 1.05, Z - .55)], .12); [flange(x, 1.05, Z - .55, .21, False) for x in (-X * .55, X * .55)]
    dial(-(X - .5) if wide else -(X - .72), .55, 1.6 if wide else 5.4, .62 if wide else .5, -.5); dial(X - .5 if wide else X - .72, .55, 2.4 if wide else 3.0, .5 if wide else .42, .9)
    # 阀门手轮
    for x, z in ([(X - .5, -1.4)] if wide else [(-(X - .55), -.6)]):
        ring(x, .42, z, .42, .07, mat("#d0367c", .4)); [tube([(x - .4 * math.cos(a), .42, z - .4 * math.sin(a)), (x + .4 * math.cos(a), .42, z + .4 * math.sin(a))], .045, mat("#d0367c", .4)) for a in (.3, 1.35, 2.4)]
    if mood == "day":
        world("#fff2e4", .72); area((-9, -14, 12), (0, 0, 0), 2300, "#fff0d8", 5)
        # 斜射进来的窗光
        s = spot((-13, -15, 12), (.5, 1.4, .4), 9500, "#ffd9a0", 26 if wide else 30, .08, .06)
        for i in (-1, 0, 1): v = Vector((-13, -15, 12)); t = v.lerp(Vector((.5, 1.4, .4)), .5); [setattr(o, "visible_camera", False) for o in (cube(t.x + i * 1.7, t.y, t.z, .16, .16, 9, mat("#111111"), .01, .1), cube(t.x, t.y, t.z + i * 1.9, 9, .16, .16, mat("#111111"), .01))]
    elif mood == "hush":
        world("#3c4a8c", .12); area((8, -12, 10), (0, 0, 0), 160, "#6c86ff", 5); spot((0, -13, Z + 3), (0, 1.4, .2), 3600 if wide else 5200, "#ffdf9e", 34 if wide else 30, .9, .8)
    else:
        world("#ffdca8", .5); area((0, -14, 12), (0, 0, 0), 2100, "#fff0c8", 6)
        for i, x in enumerate((-X * .7, -X * .25, X * .25, X * .7)): spot((x * .8, -3, -Z + 2.5), (x, 1.4, Z * .7), 900, [HUES[1], HUES[3], HUES[6], HUES[9]][i], 58, 1, .5)

if "-" in what and what.split("-")[0] in ("tall", "wide"): a, b = what.split("-"); lab(a == "wide", b)
elif what.startswith("bulb"):
    setup(300, 560, True); camera(2.4 * 560 / 560, 14, 0); world("#ffffff", .55); area((-3, -4, 3), (0, 0, 0), 190, "#ffffff", 2); area((3, -3, -2), (0, 0, 0), 60, "#ffe0b0", 2); bulb(0, 0, 1.0, 1.05, what.endswith("on"))
else:
    n = int(what.split("-")[1]); setup(200, 520, True); camera(2.55, 14, .6); world("#ffffff", .6); area((-3, -4, 3), (0, 0, 0), 230, "#ffffff", 2); area((3, -3, 1), (0, 0, 0), 60, "#fff0d0", 1.5); vial(0, 0, -1.1, n, .36, 2.05, .22)
bpy.context.scene.render.filepath = out; bpy.ops.render.render(write_still=True)
