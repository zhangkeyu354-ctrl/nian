"""传情画意的画桌：紫色切割垫、胶带、纸飞机、墨水瓶，从正上方看（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <东西> <输出.png> [清晰度倍数] [采样数]
东西：tall-lamp tall-hush tall-gold wide-lamp wide-hush wide-gold pencil-0…pencil-11 eraser book plane ring mvp dud"""
import bpy, bmesh, math, sys, random
from mathutils import Vector, noise

what, out = sys.argv[1:3]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 40
rnd = random.Random(11)
# 12 支笔的颜色，和 packages/drawing-party 的 INKS 一致
INKS = ["#242333", "#ed5368", "#e6a52d", "#25a78c", "#4576dc", "#a658c7", "#ce6f30", "#45a9bf", "#d6408f", "#6f9a2a", "#f3c19a", "#7a4a2b"]

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def setup(px, py, alpha):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
    s.render.resolution_x = int(px * K); s.render.resolution_y = int(py * K); s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"; s.view_settings.view_transform = "Standard"
def put(o): bpy.context.collection.objects.link(o); return o
def look(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat("-Z", "Y").to_euler()
def world(c, e):
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(c), 1); b.inputs[1].default_value = e
def area(loc, to, e, c, size):
    d = bpy.data.lights.new("l", "AREA"); d.energy = e; d.color = lin(c); d.size = size; o = put(bpy.data.objects.new("l", d)); o.location = loc; look(o, to)
def spot(loc, to, e, c, deg, blend=.8, size=.4):
    d = bpy.data.lights.new("s", "SPOT"); d.energy = e; d.color = lin(c); d.spot_size = math.radians(deg); d.spot_blend = blend; d.shadow_soft_size = size; o = put(bpy.data.objects.new("s", d)); o.location = loc; look(o, to)
def cam(loc, to, scale, up=None):
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = scale; o = put(bpy.data.objects.new("c", c)); o.location = loc
    if up: o.rotation_euler = (0, 0, 0)
    else: look(o, to)
    bpy.context.scene.camera = o

mats = {}
def mat(col, rough=.6, metal=0., bump=0., scale=6., vary=.08, stretch=None):
    k = (col, rough, metal, bump, scale, stretch)
    if k in mats: return mats[k]
    m = bpy.data.materials.new(col); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; c = lin(col)
    p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    g = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 7
    if stretch: q = N.new("ShaderNodeMapping"); q.inputs["Scale"].default_value = stretch; L.new(g.outputs["Position"], q.inputs[0]); L.new(q.outputs[0], n.inputs["Vector"])
    else: L.new(g.outputs["Position"], n.inputs["Vector"])
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .3; e[0].color = (*[x * (1 - vary) for x in c], 1); e[1].position = .7; e[1].color = (*[min(1, x * (1 + vary)) for x in c], 1)
    L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
    if bump: b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .03; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    mats[k] = m; return m
def smooth(o):
    for p in o.data.polygons: p.use_smooth = True
def mesh(vs, fs, m, loc=(0, 0, 0), rot=0, flat=True):
    me = bpy.data.meshes.new("m"); me.from_pydata(vs, [], fs); o = put(bpy.data.objects.new("m", me)); o.location = loc; o.rotation_euler.z = rot; me.materials.append(m)
    if not flat: smooth(o)
    return o
def box(x, y, z, a, b, c, m, bev=.04, rot=0, axis="z"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z)); o = bpy.context.object; o.scale = (a, b, c); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    setattr(o.rotation_euler, axis, rot); d = o.modifiers.new("b", "BEVEL"); d.width = bev; d.segments = 3; o.data.materials.append(m); smooth(o); return o
def lathe(pts, loc, m, seg=48, flat=False):
    bm = bmesh.new(); vs = [bm.verts.new((r, 0, z)) for r, z in pts]
    for a, b in zip(vs, vs[1:]): bm.edges.new((a, b))
    bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], axis=(0, 0, 1), cent=(0, 0, 0), dvec=(0, 0, 0), angle=2 * math.pi, steps=seg, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("m"); bm.to_mesh(me); bm.free(); o = put(bpy.data.objects.new("m", me)); o.location = loc; me.materials.append(m)
    if not flat: smooth(o)
    return o
def tube(pts, r, m):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 6; s = cu.splines.new("POLY"); s.points.add(len(pts) - 1)
    for i, p in enumerate(pts): s.points[i].co = (*p, 1)
    cu.materials.append(m); cu.use_fill_caps = True; return put(bpy.data.objects.new("t", cu))

WOOD, METAL, GOLD = ("#e2b98a", .6, 0, .1, 14), ("#c9c6d6", .25, 1), ("#f0b93c", .22, 1)
def pencil(col, L=5.2, r=.3, gold=False, cut=None):
    """竖着的六棱铅笔，笔尖朝上，笔尾在原点；cut 之上的部分不画"""
    body = mat(*GOLD) if gold else mat(col, .28, 0, 0, 3, .03); P = []; top = L - 1.05
    lo = lathe([(0, 0), (r * .9, 0), (r, .06), (r, cut or top)] + ([(0, cut)] if cut else []), (0, 0, 0), body, 6, True); P.append(lo)
    P.append(lathe([(r * 1.03, .34), (r * 1.06, .36), (r * 1.06, .52), (r * 1.03, .54)], (0, 0, 0), mat("#fff3d6", .4), 6, True))
    if not cut:
        P.append(lathe([(r * 1.0, top), (r * .3, L - .32)], (0, 0, 0), mat(*(GOLD if gold else WOOD)), 24)); P.append(lathe([(r * .305, L - .325), (r * .06, L), (0, L + .01)], (0, 0, 0), body, 24))
    return P
def group(P, loc, rot, s=1):
    e = put(bpy.data.objects.new("e", None))
    for o in P: o.parent = e
    e.location = loc; e.rotation_euler = rot; e.scale = (s, s, s); return e
def lying(col, x, y, a, s=.8):
    group(pencil(col, 5.2), (x, y, .26 * s), (math.radians(90), 0, a), s)
def tape(x, y, r, c, h=.42):
    lathe([(r * .62, 0), (r, 0), (r, h), (r * .62, h), (r * .62, 0)], (x, y, 0), mat(c, .5, 0, 0, 3, .04)); lathe([(r * .56, 0), (r * .64, 0), (r * .64, h + .015), (r * .56, h + .015), (r * .56, 0)], (x, y, 0), mat("#e7cfa6", .8))
    for q in (.72, .82, .92): lathe([(r * q, h + .004), (r * (q + .012), h + .004)], (x, y, 0), mat("#ffffff", .6))
def ball(x, y, r):
    """揉成一团的废稿"""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=r, location=(x, y, r * .8)); o = bpy.context.object; o.data.materials.append(mat("#f4eee2", .85))
    for v in o.data.vertices: d = v.co.normalized(); n = d * 2.2 + Vector((x, y, 0)); v.co += d * r * (.42 * abs(noise.noise(n)) - .5 * abs(noise.noise(n * 2.1)))
def plane(m1, m2):
    """纸飞机，机头朝 +y"""
    return [mesh([(0, 1.5, .1), (-1.05, -1.1, .34), (-.1, -1.0, .2), (0, -1.0, -.3)], [(0, 1, 2), (0, 2, 3)], m1), mesh([(0, 1.5, .1), (1.05, -1.1, .34), (.1, -1.0, .2), (0, -1.0, -.3)], [(0, 2, 1), (0, 3, 2)], m2)]
def note(x, y, a, c, s=1.0, z=.03):
    n = 8; vs = [(s * (i / n - .5), s * (j / n - .5), z + .16 * max(0, i / n - .5) ** 2 * (1 - j / n) * 4) for j in range(n + 1) for i in range(n + 1)]
    mesh(vs, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)], mat(c, .8), (x, y, 0), a, False)
def ink(x, y, c):
    box(x, y, .45, 1.25, 1.25, .9, mat(c, .12, 0, 0, 2, .1), .16, .3); lathe([(0, .9), (.4, .9), (.42, 1.25), (.36, 1.32), (0, 1.32)], (x, y, 0), mat(*GOLD))
def palette(x, y, a, s):
    pts = [(1.7 * math.cos(t) * (1 - .1 * math.sin(2 * t)), 1.2 * math.sin(t) * (1 + .12 * math.cos(t))) for t in [i / 60 * 2 * math.pi for i in range(60)]]
    e = [mesh([(p, q, .14) for p, q in pts] + [(p, q, 0) for p, q in pts], [tuple(range(60))] + [(i, i + 60, (i + 1) % 60 + 60, (i + 1) % 60) for i in range(60)], mat("#fbf4e6", .45))]
    for i, c in enumerate([1, 2, 9, 3, 7, 4, 5]):
        t = .5 + i * .72; bpy.ops.mesh.primitive_uv_sphere_add(radius=.27, segments=28, ring_count=14, location=(1.18 * math.cos(t), .78 * math.sin(t), .16)); o = bpy.context.object; o.scale = (1, .85 + .2 * rnd.random(), .42); o.rotation_euler.z = i; o.data.materials.append(mat(INKS[c], .16, 0, 0, 3, .02)); smooth(o); e.append(o)
    group(e, (x, y, 0), (0, 0, a), s)
def star(x, y, r, c, a):
    v = [(0, 0, r * .42)] + [(math.cos(t) * q, math.sin(t) * q, 0) for t, q in [(a + i * math.pi / 5, r if i % 2 == 0 else r * .52) for i in range(10)]]
    o = mesh(v, [(0, i + 1, (i + 1) % 10 + 1) for i in range(10)], mat(c, .45), (x, y, .02)); d = o.modifiers.new("b", "BEVEL"); d.width = .03; d.segments = 2
def shaving(x, y, c, a):
    vs = []; fs = []; n = 26
    for i in range(n + 1): t = a + i / n * 4.6; r = .3 + .012 * i; vs += [(r * math.cos(t), r * math.sin(t), .1 + .01 * i), (r * 1.5 * math.cos(t), r * 1.5 * math.sin(t), .02)]
    fs = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]; mesh(vs, fs, mat(*WOOD), (x, y, 0), 0, False)
    tube([(x + v[0], y + v[1], v[2]) for v in vs[1::2]], .025, mat(c, .4))

def desk(wide, mood):
    W, H = (17.6, 11) if wide else (9, 18); setup(1760 if wide else 900, 1100 if wide else 1800, False); X, Y = W / 2, H / 2; cam((0, 0, 30), (0, 0, 0), max(W, H), True)
    # 木桌露一圈边，中间是切割垫
    for i in range(12): box(0, -Y - 1 + (i + .5) * (H + 2) / 12, -.3, W + 4, (H + 2) / 12 - .03, .4, mat(["#6d3f33", "#7a4838", "#643a30"][i % 3], .45, 0, .2, 2.2, .3, (.5, 5, 5)), .02)
    e = .42; box(0, 0, -.07, W - 2 * e, H - 2 * e, .14, mat("#6243b4", .62, 0, .12, 40, .05), .3); f = .85
    ln = mat("#a48be6", .7); a, b = X - e - f + .3, Y - e - f + .3
    for i in range(-20, 21):
        w = .028 if i % 4 == 0 else .01
        if abs(i * .5) < a: box(i * .5, 0, .002, w, 2 * b, .006, ln, .001)
        if abs(i * .5) < b: box(0, i * .5, .002, 2 * a, w, .006, ln, .001)
    for s in (-1, 1): box(s * a, 0, .002, .045, 2 * b, .006, ln, .001); box(0, s * b, .002, 2 * a, .045, .006, ln, .001)
    pl = lambda x, y, r, s: group(plane(mat("#fffaf0", .8), mat("#e9e0f7", .8)), (x, y, .5), (0, .16, r), s)
    if wide:
        tape(-7.6, 4.2, .85, INKS[3]); tape(-6.35, 4.75, .6, INKS[2]); note(-7.7, 1.9, .16, "#ffd95e", 1.25, .3); note(-7.9, 1.5, -.1, "#ff9fb4", 1.15); palette(-7.3, -3.9, .5, .95); lying(INKS[1], -7.9, -1.9, 2.75, .62); star(-6.0, -4.8, .3, INKS[2], .3)
        ink(7.75, 4.4, "#2b2070"); pl(6.2, 4.3, -.9, .85); ball(7.9, 1.6, .58); ball(7.55, .55, .4); lying(INKS[4], 6.5, -4.6, 1.2, .62); lying(INKS[2], 6.1, -4.95, 1.05, .62); shaving(7.7, -2.7, INKS[4], 1); shaving(8.1, -1.7, INKS[1], 3); star(7.3, 2.75, .26, INKS[1], 1); star(-8.1, .1, .26, INKS[7], 1)
    else:
        tape(-3.5, 8.0, .8, INKS[3]); tape(-2.35, 8.45, .52, INKS[2]); pl(3.2, 7.9, -.75, .8); star(1.75, 8.5, .24, INKS[1], .4); note(3.85, 5.3, .2, "#ffd95e", 1.15); note(-3.95, 5.0, -.15, "#ff9fb4", 1.1); ink(-3.75, -8.05, "#2b2070"); palette(2.9, -7.9, .3, .85)
        ball(3.9, 2.2, .5); ball(-3.95, -1.6, .46); shaving(3.85, -2.6, INKS[4], 1); shaving(-3.8, 2.0, INKS[1], 3); star(-3.7, -5.0, .27, INKS[2], .2); star(3.9, -5.2, .24, INKS[7], 1.2); lying(INKS[5], -1.9, -8.45, 1.45, .6)
    c = (0, 0, 0)
    if mood == "lamp": world("#a99cf0", .55); area((-7, 9, 11), c, 1500, "#ffe2b8", 3.5); spot((-3, 5, 16), (0, .5, 0), 3600, "#fff0d6", 50 if wide else 56, 1, 1)
    elif mood == "hush": world("#6a5fd0", .3); spot((0, 2, 18), (0, .6 if wide else 1.6, 0), 6500, "#ffe9c4", 28 if wide else 26, .85, 1.2); area((9, -9, 9), c, 420, "#8a7cff", 5)
    else: world("#ffdca0", .62); area((-6, 8, 11), c, 2100, "#ffd58a", 5); area((8, -6, 10), c, 700, "#ff9ec0", 5)

def shot(px, py, scale, frm=(0, -20, 0), to=(0, 0, 0)):
    setup(px, py, True); cam(frm, to, scale); world("#ffffff", .55); area((-5, -7, 6), to, 620, "#ffffff", 3); area((6, -4, 1), to, 160, "#ffe6c0", 3)
def base(m1, plate):
    lathe([(0, -.9), (1.05, -.9), (1.08, -.84), (1.08, -.62), (1.0, -.55), (.82, -.5), (.78, -.1), (.72, 0), (0, 0)], (0, 0, 0), mat(m1, .35, 0, .05, 3, .2)); box(0, -1.08, -.73, .9, .1, .17, mat(*plate), .02)
def tilt(P, a, z=0): return group(P, (0, 0, z), (0, a, 0))

if "-" in what and what.split("-")[0] in ("tall", "wide"): a, b = what.split("-"); desk(a == "wide", b)
elif what.startswith("pencil"): shot(120, 640, 5.7, (0, -20, 2.6), (0, 0, 2.6)); group(pencil(INKS[int(what.split("-")[1])]), (0, 0, 0), (0, 0, .26))
elif what == "eraser":
    shot(200, 420, 3.4, (0, -20, 1.4), (0, 0, 1.4)); box(0, 0, 1.1, 1.3, .6, 2.2, mat("#4a63d6", .4), .05); box(0, 0, 2.3, 1.22, .54, .9, mat("#ff9fb4", .75, 0, .1, 9), .2); box(0, -.01, 1.55, 1.31, .6, .22, mat("#ffffff", .5), .01)
elif what == "ring": shot(60, 100, 1.15, (0, -.5, 20), (0, 0, 0)); bpy.context.scene.camera.rotation_euler = (0, 0, 0); bpy.context.scene.camera.location = (0, 0, 20); tube([(.02, .42 * math.cos(t), .3 * math.sin(t)) for t in [i / 24 * math.pi for i in range(25)]], .085, mat(*METAL))
elif what == "plane":
    shot(420, 320, 3.4, (-9, -12, 11), (0, 0, 0)); group(plane(mat("#ffffff", .8), mat("#d9cdf6", .8)), (0, 0, 0), (.25, -.25, -1.35))
elif what == "book":
    setup(560, 440, True); cam((0, 0, 20), (0, 0, 0), 5.6, True); world("#ffffff", .6); area((-5, 6, 8), (0, 0, 0), 520, "#fff4e0", 3)
    box(.05, -.05, .1, 4.9, 3.7, .2, mat("#fdf8ee", .8), .08); box(0, 0, .24, 5.0, 3.8, .1, mat("#e9e4f2", .55, 0, .15, 30, .02), .12); box(0, -.1, .3, 2.9, 1.5, .02, mat("#fffaf0", .8), .06)
    for i in range(12): tube([(-2.2 + i * .4, 1.9 + .26 * math.cos(t), .2 + .24 * math.sin(t)) for t in [k / 16 * math.pi for k in range(17)]], .05, mat(*METAL))
elif what == "mvp":
    shot(320, 560, 5.6, (0, -20, 2.4), (0, 0, 1.85)); base("#5b2f8f", GOLD); tilt(pencil("", 4.3, .42, True), 0, 0)
    for d in (-1, 1): tube([(d * (.42 + .75 * math.sin(t)), 0, 1.0 + 1.5 * (t / math.pi)) for t in [i / 24 * math.pi for i in range(25)]], .1, mat(*GOLD))
    v = [(math.cos(math.pi / 2 + i * math.pi / 5) * (.42 if i % 2 == 0 else .19), math.sin(math.pi / 2 + i * math.pi / 5) * (.42 if i % 2 == 0 else .19)) for i in range(10)]
    mesh([(0, -.62, 1.9)] + [(p, -.48, 1.9 + q) for p, q in v], [(0, i + 1, (i + 1) % 10 + 1) for i in range(10)], mat("#fff3c4", .3, .4))
elif what == "dud":
    shot(320, 560, 5.6, (0, -20, 2.4), (0, 0, 1.85)); base("#8b5a3a", ("#9a94a8", .4, .8)); c = "#8d86a8"; tilt(pencil(c, 4.3, .42, False, 2.05), .05)
    top = pencil(c, 4.3, .42); [bpy.data.objects.remove(o) for o in top[:2]]; group(top[2:], (-1.55, .1, -.15), (0, math.radians(50), 0), .95); lathe([(0, 0), (.3, .02), (.36, .12), (.2, .22), (.3, .34), (0, .3)], (.1, 0, 2.02), mat(*WOOD), 7, True)
    for s in (-1, 1): box(.05, -.44, 1.15, .95, .05, .26, mat("#f0c39a", .7), .1, s * .7, "y")
    box(.05, -.48, 1.15, .28, .04, .28, mat("#fbe6cd", .8), .04)
bpy.context.scene.render.filepath = out; bpy.ops.render.render(write_still=True)
