"""农场主的木头小农场：所有东西共用一台斜着往下看的正交相机，一格地就是 1 个单位。
俯角固定，地面前后方向缩成 0.79，网页里的格子也按这个比例排，贴上去才对得齐。"""
import bpy, math, random
import numpy as np
from mathutils import Vector

TILT = math.radians(38)
SQUASH = math.cos(TILT)
SEATS = {"red": "#c23a2c", "blue": "#2f6fb4", "green": "#4c8c36", "yellow": "#e2a91f", "white": "#efe6d2", "purple": "#7d4a94", "black": "#3c3a3a", "natural": "#b98149", "orange": "#dd7428"}
rnd = random.Random(5)

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def mix(a, b, t):
    p, q = [[int(c.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)] for c in (a, b)]
    return "#" + "".join(f"{round(x + (y - x) * t):02x}" for x, y in zip(p, q))
def put(o): bpy.context.collection.objects.link(o); return o

def stage(px, py, width, at=(0, 0, 0), alpha=True, samples=28, light="day", low=False):
    """width 是画面横着能看到几格"""
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); ZONES.clear(); s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 2; s.cycles.transparent_max_bounces = 4
    s.render.resolution_x, s.render.resolution_y = px, py; s.render.film_transparent = alpha
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"; s.view_settings.view_transform = "Standard"
    c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = width * max(1, py / px); c.clip_end = 200
    o = put(bpy.data.objects.new("c", c)); t = math.radians(58) if low else TILT; o.rotation_euler = (t, 0, 0); o.location = Vector(at) + Vector((0, -math.sin(t), math.cos(t))) * 60; s.camera = o
    sky, se, sun, e = {"day": ("#cfe0f2", .62, "#fff0cf", 3.5), "gold": ("#dfe0e2", .55, "#ffd9a0", 3.6), "snow": ("#d3e0f0", .85, "#fff4e2", 2.7)}[light]
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(sky), 1); b.inputs[1].default_value = se
    d = bpy.data.lights.new("sun", "SUN"); d.energy = e; d.color = lin(sun); d.angle = .12; l = put(bpy.data.objects.new("sun", d)); l.rotation_euler = Vector((.55, -.38, -1)).to_track_quat("-Z", "Y").to_euler()
    if light == "gold": l.rotation_euler = Vector((.95, -.45, -1)).to_track_quat("-Z", "Y").to_euler()
def catcher(size=6):
    """只接影子的地面，做透明底的小东西用"""
    bpy.ops.mesh.primitive_plane_add(size=size); o = bpy.context.object; o.is_shadow_catcher = True; return o
def shoot(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)

mats = {}
def paint(col, rough=.62, var=.1, scale=7, bump=.12, stretch=(1, 1, 1)):
    """上了漆的木头：颜色微微不匀"""
    key = (col, rough, var, scale, bump, stretch)
    if key in mats: return mats[key]
    m = bpy.data.materials.new(str(key)); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; p.inputs["Roughness"].default_value = rough; p.inputs["Specular IOR Level"].default_value = .3
    g, q, n, r = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeVectorMath"), N.new("ShaderNodeTexNoise"), N.new("ShaderNodeValToRGB")
    q.operation = "MULTIPLY"; q.inputs[1].default_value = stretch; n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 5; e = r.color_ramp.elements; c = lin(col)
    e[0].position = .3; e[0].color = (*[x * (1 - var * 2) for x in c], 1); e[1].position = .7; e[1].color = (*[min(1, x * (1 + var)) for x in c], 1)
    L.new(g.outputs["Position"], q.inputs[0]); L.new(q.outputs[0], n.inputs["Vector"]); L.new(n.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs["Base Color"])
    b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .02; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
    mats[key] = m; return m
def grain(col): return paint(col, .7, .2, 5, .3, (1, 9, 9))
def water(col="#3f8fb5"): return paint(col, .12, .12, 5, .5)

def done(o, m, bevel=0, smooth=False, seg=3):
    o.data.materials.append(m)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"
    if smooth or bevel:
        for f in o.data.polygons: f.use_smooth = True
        if bevel and not smooth:
            w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = True
    return o
def box(x, y, z, sx, sy, sz, m, bevel=.012, rot=(0, 0, 0)):
    """z 是底面"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=rot); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return done(o, m, bevel)
def cyl(x, y, z, r, h, m, bevel=.01, rot=(0, 0, 0), n=20, r2=None):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, vertices=n, location=(x, y, z + h / 2), rotation=rot); return done(bpy.context.object, m, bevel)
def ball(x, y, z, r, m, s=(1, 1, 1), sub=3, rough=0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=r, subdivisions=sub, location=(x, y, z), rotation=rot); o = bpy.context.object; o.scale = s
    if rough:
        for v in o.data.vertices: v.co *= 1 + rnd.uniform(-rough, rough)
    return done(o, m, 0, sub > 1)
def rod(a, b, r, m, n=10):
    a, b = Vector(a), Vector(b); d = b - a; bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, vertices=n, location=(a + b) / 2, rotation=d.to_track_quat("Z", "Y").to_euler()); return done(bpy.context.object, m, r * .3)
def mesh(V, F, m, smooth=False):
    me = bpy.data.meshes.new("m"); me.from_pydata([tuple(v) for v in V], [], F); o = put(bpy.data.objects.new("m", me)); return done(o, m, 0, smooth)
def slab(P, depth, m, x=0, y=0, z=0, k=1, bevel=.03, lean=0):
    """正面剪影 P（横，高）拉出厚度，立在地上，朝着我们"""
    n = len(P); V = [(px * k, -depth / 2, pz * k) for px, pz in P] + [(px * k, depth / 2, pz * k) for px, pz in P]
    o = mesh(V, [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[(i + 1) % n, i, i + n, (i + 1) % n + n] for i in range(n)], m); o.location = (x, y, z); o.rotation_euler = (lean, 0, 0)
    b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; b.limit_method = "ANGLE"; b.angle_limit = 1.0
    for f in o.data.polygons: f.use_smooth = True
    w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = True; return o
def curve(P, n=6):
    """闭合折线磨圆"""
    out = []; L = len(P)
    for i in range(L):
        a, b, c, d = [Vector(P[(i + j) % L]) for j in (-1, 0, 1, 2)]
        for t in [j / n for j in range(n)]: out.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out

# ── 地面 ──
SEASON = {"spring": ("#628f3b", "#93b750", ["#fff6e0", "#f3c93f"]), "summer": ("#5c8836", "#8aae48", ["#f3c93f", "#d8563c"]), "autumn": ("#86853a", "#bba04a", ["#c4702c", "#dba03a"]), "winter": ("#b9c3b4", "#eef1ea", [])}
ZONES = []
def clear(x, y): return any((abs(x - a) < w and abs(y - b) < d) if sq else ((x - a) / w) ** 2 + ((y - b) / d) ** 2 < 1 for a, b, w, d, sq in ZONES)
def turf(x0, y0, x1, y1, season="spring", dens=520, check=True, size=1.0, bare=lambda x, y: False, z=0, flowers=5):
    """一片草：底色加几千根草叶。相邻两格一深一浅，像割过的草坪"""
    dark, lite, dots = SEASON[season]; tone = lambda i: mix(dark, lite, .34 if i else .72)
    X, Y = int(np.floor(x0)), int(np.floor(y0))
    groups = {}
    for i in range(X, int(np.ceil(x1))):
        for j in range(Y, int(np.ceil(y1))):
            a, b, c, d = max(i, x0), max(j, y0), min(i + 1, x1), min(j + 1, y1)
            if c <= a or d <= b: continue
            t = (i + j) % 2 if check else 0; mesh([(a, b, z), (c, b, z), (c, d, z), (a, d, z)], [(0, 1, 2, 3)], paint(tone(t), .95, .16, 5, .2)); groups.setdefault(t, []).append((a, b, c, d))
    r = np.random.default_rng(3)
    for t, cells in groups.items():
        for shade in range(3):
            V, F = [], []
            for a, b, c, d in cells:
                for _ in range(int(dens * (c - a) * (d - b) / 3)):
                    x, y = r.uniform(a, c), r.uniform(b, d)
                    if bare(x, y) or clear(x, y): continue
                    h, w, an, le = r.uniform(.012, .03) * size, r.uniform(.007, .014) * size, r.uniform(-.7, .7), r.uniform(.04, .085) * size; i = len(V); ca, sa = math.cos(an) * w, math.sin(an) * w
                    V += [(x - ca, y - sa, z), (x + ca, y + sa, z), (x - math.sin(an) * le, y + math.cos(an) * le, z + h)]; F.append((i, i + 1, i + 2))
            if V: mesh(V, F, paint(mix(tone(t), [dark, lite, lite][shade], [.18, .3, .6][shade]), .9, .05, 3, 0))
    if dots:
        for _ in range(int(flowers * (x1 - x0) * (y1 - y0))):
            x, y = r.uniform(x0, x1), r.uniform(y0, y1)
            if not bare(x, y) and not clear(x, y): ball(x, y, z + .035 * size, .014 * size, paint(dots[int(r.integers(len(dots)))], .8), sub=1)
def soil(x, y, w=.94, d=.94, wet=False, rows=5):
    """犁过的地：一垄一垄"""
    ZONES.append((x, y, w / 2, d / 2, True))
    c = "#5a3823" if wet else "#7a4d2e"; r = np.random.default_rng(int(x * 7 + y * 13 + 40)); nx, ny = 60, 60; V, F = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny; edge = min(1, min(u, 1 - u, v, 1 - v) * 14); h = (.5 - .5 * math.cos(v * rows * 2 * math.pi)) * .085 + .02 + r.uniform(-.012, .012); V.append((x + (u - .5) * w + r.uniform(-.004, .004), y + (v - .5) * d, h * edge))
    for j in range(ny):
        for i in range(nx): k = j * (nx + 1) + i; F.append((k, k + 1, k + nx + 2, k + nx + 1))
    mesh(V, F, paint(c, .95, .28, 16, .5), True)
    for _ in range(16): ball(x + rnd.uniform(-.44, .44) * w, y + rnd.uniform(-.44, .44) * d, .06, rnd.uniform(.008, .02), paint("#9a6b45", .9), sub=1, rough=.2)
def lane(P, w, col="#c3a274"):
    """土路：边上不齐"""
    A, B = [], []
    for (a, b), (c, d) in zip(P, P[1:]):
        for t in [i / 24 for i in range(25)]: x, y = a + (c - a) * t, b + (d - b) * t; A.append((x - w / 2 + rnd.uniform(-.015, .015), y, .006)); B.append((x + w / 2 + rnd.uniform(-.015, .015), y, .006))
    mesh(A + B[::-1], [list(range(len(A) * 2))], paint(col, .95, .16, 12, .3))
    for _ in range(40): q = rnd.choice(A); ball(q[0] + rnd.uniform(0, w), q[1], .012, rnd.uniform(.008, .018), paint("#a08a66", .9), (1.2, 1, .6), 1, .15)

def pit(x, y, w, d, col):
    ZONES.append((x, y, w, d, False)); ball(x, y, -.004, 1, paint(col, .95, .2, 6), (w, d, .012), 4)
def flat(x, y, w, d, m, z=-.02):
    ZONES.append((x, y, w / 2, d / 2, True)); box(x, y, z, w, d, .035, m, .01)

# ── 庄稼和货 ──
def ear(x, y, z=0, k=1, col="#e8b83a"):
    lean = rnd.uniform(-.12, .12); h = .26 * k; m = paint(col, .7, .12); rod((x, y, z), (x + lean * h, y, z + h), .006 * k, paint("#cfa23a", .8), 5); ball(x + lean * h, y, z + h + .035 * k, .034 * k, m, (1, 1, 2.1), 2)
def wheat(x, y, n=1):
    """n 份谷物，从左到右长成几片"""
    s = {1: [0], 2: [-.2, .2], 3: [-.28, 0, .28], 4: [-.32, -.11, .11, .32]}[n]; w = {1: .16, 2: .13, 3: .11, 4: .09}[n]
    for c in s:
        for r in range(7):
            for i in range(5 if n < 3 else 4): ear(x + c + (i - (2 if n < 3 else 1.5)) * w * .52 + rnd.uniform(-.02, .02), y - .38 + r * .125 + rnd.uniform(-.02, .02), .05, 1.05)
def pumpkin(x, y, z=0, r=.13, col="#e2781f"):
    m = paint(col, .5, .1)
    for i in range(9): a = i / 9 * 6.2832; ball(x + math.cos(a) * r * .5, y + math.sin(a) * r * .5, z + r * .7, r * .62, m, (1, 1, 1.12), 3)
    rod((x, y, z + r * 1.25), (x + r * .16, y, z + r * 1.75), r * .13, paint("#5f7a2c", .8), 6)
def leaf(x, y, z, k=.1, col="#4f8a2f"):
    ball(x, y, z, k, paint(col, .8), (1, .7, .25), 2, rot=(rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), rnd.uniform(0, 3)))
def patch(x, y, n=1):
    s = {1: [(0, 0)], 2: [(-.2, .08), (.2, -.08)], 3: [(-.24, .16), (.22, .14), (0, -.2)], 4: [(-.22, .2), (.22, .18), (-.2, -.2), (.22, -.2)]}[n]
    for a, b in s:
        for j in range(6): t = j / 6 * 6.28 + rnd.random(); leaf(x + a + math.cos(t) * .16, y + b + math.sin(t) * .13, .07, .075)
        pumpkin(x + a, y + b, .06, .135 if n < 3 else .115)
def log(x, y, z, L=.5, r=.07, rot=0):
    o = cyl(x, y, z - L / 2 + r, r, L, grain("#8a5a34"), .012, (math.pi / 2, 0, math.pi / 2 + rot), 14)
    for s in (-1, 1): cyl(x + s * math.cos(rot) * L / 2, y + s * math.sin(rot) * L / 2, z + r - .004, r * .86, .008, paint("#e3b77a", .8, .2, 30), 0, (math.pi / 2, 0, math.pi / 2 + rot), 14)
    return o
def woods(x, y, z=0, k=1, n=3, rot=-1.0):
    """一垛原木，锯口朝着我们"""
    for b, c in [(-.1, 0), (.1, 0), (0, .165)][:n]: log(x - b * k * math.sin(rot), y + b * k * math.cos(rot), z + c * k, .5 * k, .096 * k, rot + rnd.uniform(-.05, .05))
def bricks(x, y, z=0, k=1, n=3):
    m = lambda: paint(rnd.choice(["#c8693a", "#d27a45", "#bd5c33"]), .8, .12, 12)
    for a, b, c, r in [(-.13, 0, 0, .1), (.13, .02, 0, -.12), (0, 0, .125, .25)][:n]: box(x + a * k, y + b * k, z + c * k, .24 * k, .15 * k, .12 * k, m(), .02 * k, (0, 0, r))
def reeds(x, y, z=0, k=1):
    for i in range(22): a, r = rnd.uniform(0, 6.28), rnd.uniform(0, .075) * k; X, Y = x + math.cos(a) * r, y + math.sin(a) * r; s = 1.9; rod((X, Y, z), (x + (X - x) * s, y + (Y - y) * s, z + rnd.uniform(.4, .5) * k), .011 * k, paint(rnd.choice(["#d9c98a", "#c9b46b", "#a9b060"]), .8), 5)
    cyl(x, y, z + .17 * k, .098 * k, .06 * k, paint("#8a5a34", .8), .01)
def rocks(x, y, z=0, k=1, n=3):
    for a, b, c, r in [(-.11, 0, .09, .125), (.12, .02, .08, .115), (.01, -.1, .06, .085), (.02, .04, .2, .095)][:n]: ball(x + a * k, y + b * k, z + c * k, r * k, paint(rnd.choice(["#8f9396", "#a3a6a6", "#7d8286"]), .85, .12, 9, .4), (1.05, 1, .85), 1, .12)
def sheaf(x, y, z=0, k=1):
    for i in range(46):
        a, r = rnd.uniform(0, 6.28), math.sqrt(rnd.random()) * .07 * k; X, Y = math.cos(a) * r, math.sin(a) * r; h = rnd.uniform(.32, .4) * k; q = 2.3; rod((x + X * 1.5, y + Y * 1.5, z), (x + X * q, y + Y * q, z + h), .008 * k, paint("#dcae3e", .8), 5); ball(x + X * q * 1.05, y + Y * q * 1.05, z + h + .02 * k, .023 * k, paint("#efc04a", .7), (1, 1, 2), 2)
    cyl(x, y, z + .13 * k, .125 * k, .035 * k, paint("#a8392b", .8), .01)
def bowl(x, y, z=0, k=1):
    m = grain("#a9713c"); cyl(x, y, z, .1 * k, .13 * k, m, .02 * k, r2=.2 * k, n=32); cyl(x, y, z + .118 * k, .175 * k, .02 * k, paint("#e0892f", .3), 0, n=32)
    for a, b in ((-.06, .03), (.05, -.05), (.03, .07)): ball(x + a * k, y + b * k, z + .135 * k, .034 * k, paint("#f3d27a", .6), sub=2)
    rod((x + .06 * k, y, z + .14 * k), (x + .27 * k, y + .06 * k, z + .3 * k), .016 * k, grain("#d9b07a"))
def loaf(x, y, z=0, k=1):
    ball(x, y, z + .08 * k, .17 * k, paint("#c98237", .7, .14, 8), (1.25, .8, .62), 3)
    for i in (-1, 0, 1): rod((x + (i * .1 - .03) * k, y - .07 * k, z + .17 * k), (x + (i * .1 + .03) * k, y + .06 * k, z + .175 * k), .014 * k, paint("#f0cf94", .8))
def peat(x, y, z=0, k=1):
    for a, b, c, r in [(-.12, 0, 0, .1), (.13, .02, 0, -.12), (0, 0, .115, .25)]: box(x + a * k, y + b * k, z + c * k, .24 * k, .16 * k, .11 * k, paint("#3d2d22", .95, .2, 14, .5), .02 * k, (0, 0, r))
def apple(x, y, z=0, r=.13):
    ball(x, y, z + r * .92, r, paint("#c9302a", .35, .12, 4), (1, 1, .93), 3); rod((x, y, z + r * 1.7), (x + r * .15, y, z + r * 2.2), r * .08, paint("#5a3a22")); leaf(x + r * .4, y, z + r * 2, r * .42)
def jug(x, y, z=0, k=1):
    m = paint("#b5793f", .35); ball(x, y, z + .13 * k, .15 * k, m, (1, 1, .95)); cyl(x, y, z + .22 * k, .07 * k, .11 * k, m, .01); cyl(x, y, z + .32 * k, .05 * k, .05 * k, paint("#e7cf9f", .8), .01)
    bpy.ops.mesh.primitive_torus_add(major_radius=.07 * k, minor_radius=.02 * k, location=(x + .13 * k, y, z + .23 * k), rotation=(math.pi / 2, 0, 0)); done(bpy.context.object, m, 0, True)

# ── 木头小人和牲口 ──
MEEPLE = [(-.17, 0), (-.045, 0), (0, .1), (.045, 0), (.17, 0), (.13, .2), (.115, .27), (.235, .22), (.255, .31), (.09, .42), (.1, .53), (0, .605), (-.1, .53), (-.09, .42), (-.255, .31), (-.235, .22), (-.115, .27), (-.13, .2)]
def farmer(x, y, z=0, col="#c23a2c", k=1): slab(curve(MEEPLE, 5), .17 * k, paint(col, .42, .06, 4, .05), x, y, z, 1.12 * k, .028 * k)
def eyes(x, y, z, r, d=.05):
    for s in (-1, 1): ball(x + s * d, y, z, r, paint("#1d1712", .3), sub=2)
def legs(x, y, z, a, b, h, r, m, turn=0):
    c, s = math.cos(turn), math.sin(turn)
    for i in (-1, 1):
        for j in (-1, 1): u, v = i * a, j * b; cyl(x + u * c - v * s, y + u * s + v * c, z, r, h * 1.75, m, .008, n=12)
def sheep(x, y, z=0, k=1, turn=-.5):
    w, d = paint("#f4ecd8", .95, .06, 20, .5), paint("#3a2f2a", .6); c, s = math.cos(turn), math.sin(turn); at = lambda u, v, h: (x + (u * c - v * s) * k, y + (u * s + v * c) * k, z + h * k)
    legs(x, y, z, .11 * k, .06 * k, .12 * k, .022 * k, d, turn); ball(*at(0, 0, .22), .15 * k, w, (1.3, .95, .9), 3, rot=(0, 0, turn))
    for _ in range(40): a, b = rnd.uniform(0, 6.28), rnd.uniform(-.5, 1.5); ball(*at(math.cos(a) * math.cos(b) * .19, math.sin(a) * math.cos(b) * .13, .22 + math.sin(b) * .125), .043 * k, w, sub=2)
    ball(*at(.24, 0, .25), .07 * k, d, (1.25, .85, 1), 3, rot=(0, .35, turn)); ball(*at(.19, 0, .325), .055 * k, w, sub=2)
    for q in (-1, 1): ball(*at(.2, q * .075, .27), .03 * k, d, (.7, 1.4, .5), 2, rot=(0, 0, turn)); ball(*at(.285, q * .045, .275), .012 * k, paint("#ffffff", .3), sub=2)
def boar(x, y, z=0, k=1, turn=-.5):
    b, d = paint("#5c4a40", .8, .16, 14, .4), paint("#2e2521", .7); c, s = math.cos(turn), math.sin(turn); at = lambda u, v, h: (x + (u * c - v * s) * k, y + (u * s + v * c) * k, z + h * k)
    legs(x, y, z, .12 * k, .06 * k, .1 * k, .024 * k, d, turn); ball(*at(0, 0, .19), .145 * k, b, (1.4, .88, .92), 3, rot=(0, 0, turn)); ball(*at(.2, 0, .19), .095 * k, b, (1.2, .9, .95), 3, rot=(0, 0, turn)); cyl(*at(.31, 0, .125), .042 * k, .07 * k, paint("#c08c7a", .6), .008, (0, math.pi / 2, turn), 14)
    for i in range(9): u = -.16 + i * .042; ball(*at(u, 0, .32 - abs(u + .0) * .18), .03 * k, d, (1, .5, 1.3), 2, rot=(0, 0, turn))
    for q in (-1, 1): ball(*at(.17, q * .07, .285), .035 * k, d, (.7, .6, 1.2), 2); rod(at(.29, q * .05, .15), at(.31, q * .075, .215), .011 * k, paint("#fff6df", .4)); ball(*at(.27, q * .06, .235), .012 * k, paint("#ffffff", .3), sub=2)
def cow(x, y, z=0, k=1, turn=-.5):
    b, w, d = paint("#9a5a30", .7, .1, 6), paint("#f3e8d3", .7), paint("#2e2521", .6); c, s = math.cos(turn), math.sin(turn); at = lambda u, v, h: (x + (u * c - v * s) * k, y + (u * s + v * c) * k, z + h * k)
    legs(x, y, z, .14 * k, .07 * k, .16 * k, .027 * k, w, turn); ball(*at(0, 0, .28), .155 * k, b, (1.45, .9, .9), 3, rot=(0, 0, turn)); ball(*at(-.06, -.05, .32), .1 * k, w, (1.1, .95, .9), 3); ball(*at(.1, .06, .33), .075 * k, w, (1, .9, .9), 3)
    ball(*at(.26, 0, .35), .085 * k, b, (1.15, .9, 1), 3, rot=(0, .3, turn)); ball(*at(.33, 0, .315), .058 * k, paint("#e5b59d", .6), (1, 1.05, .85), 3)
    for q in (-1, 1): rod(at(.23, q * .06, .41), at(.25, q * .13, .47), .016 * k, paint("#fff6df", .4)); ball(*at(.22, q * .105, .37), .035 * k, b, (.6, 1.3, .6), 2, rot=(0, 0, turn)); ball(*at(.325, q * .05, .375), .013 * k, d, sub=2)
def horse(x, y, z=0, k=1, turn=-.5):
    b, d = paint("#7a4526", .6, .1, 6), paint("#2e211a", .7); c, s = math.cos(turn), math.sin(turn); at = lambda u, v, h: (x + (u * c - v * s) * k, y + (u * s + v * c) * k, z + h * k)
    legs(x, y, z, .14 * k, .06 * k, .2 * k, .024 * k, b, turn); ball(*at(0, 0, .3), .14 * k, b, (1.45, .85, .9), 3, rot=(0, 0, turn)); rod(at(.15, 0, .32), at(.25, 0, .5), .065 * k, b); ball(*at(.3, 0, .5), .065 * k, b, (1.6, .85, .9), 3, rot=(0, .4, turn))
    for i in range(6): ball(*at(.1 + i * .026, 0, .4 + i * .034), .035 * k, d, sub=2)
    rod(at(-.19, 0, .34), at(-.26, 0, .16), .028 * k, d)
    for q in (-1, 1): ball(*at(.25, q * .035, .57), .022 * k, b, (.6, .6, 1.6), 2); ball(*at(.33, q * .05, .525), .011 * k, d, sub=2)

# ── 房子和木工 ──
def gable(x, y, z, w, d, h, over, m, thick=.05):
    """屋脊左右走，两面坡；前面那面朝着我们"""
    W, D = w / 2 + over, d / 2 + over; L = math.hypot(D, h); a = math.atan2(h, D)
    for s in (-1, 1): o = box(0, 0, 0, W * 2, L + .02, thick, m, .018); o.rotation_euler = (s * -a, 0, 0); o.location = (x, y + s * D / 2, z + h / 2 + .02)
def shingles(x, y, z, w, d, h, over, cols, n=5):
    W, D = w / 2 + over, d / 2 + over; a = math.atan2(h, D); L = math.hypot(D, h); k = max(4, round(W * 2 / .115)); s = W * 2 / k
    for r in range(n):
        t = (r + .5) / n
        for i in range(k): o = box(0, 0, 0, s * .97, L / n * 1.25, .026, paint(rnd.choice(cols), .8, .12, 9), .008); o.rotation_euler = (a + .07, 0, 0); o.location = (x - W + (i + .5) * s, y - D + D * t, z + h * t + .055)
def thatch(x, y, z, w, d, h, over, col="#d8b45c"):
    W, D = w / 2 + over, d / 2 + over
    for r in range(4):
        t = r / 4
        for i in range(int(W * 2 / .018)): X = x - W + i * .018 + rnd.uniform(-.006, .006); y0, z0 = y - D * (1 - t) - .012, z + h * t + .07 - rnd.uniform(0, .02); rod((X, y0, z0), (X, y0 + D * .34, z0 + h * .34 + .012), .013, paint(rnd.choice([col, mix(col, "#8a6a2c", .35), mix(col, "#fff0c0", .3)]), .9), 5)
    for i in range(int(W * 2 / .05)): cyl(x - W + i * .05 + .02, y, z + h + .015, .035, .055, paint(mix(col, "#8a6a2c", .3), .9), .01, (0, math.pi / 2, 0), 10)
def cabin(x, y, kind="wood", door=True, w=.9, d=.66, smoke=True):
    """一间房：木屋茅草顶，砖屋红瓦，石屋青石板"""
    H = .3; y += .06
    wall = {"wood": grain("#a3713f"), "clay": paint("#d58e5a", .9, .1, 9), "stone": paint("#b9b6aa", .9, .12, 8, .3)}[kind]; trim = grain({"wood": "#6d4526", "clay": "#7a4a2a", "stone": "#5b4632"}[kind])
    if kind == "wood":
        for i in range(4): box(x, y, i * .077, w, d, .074, wall, .022)
    else: box(x, y, 0, w, d, H, wall, .015)
    f = y - d / 2
    if kind == "clay":
        for r in range(4):
            for i in range(8):
                if (i + r) % 3 == 0: box(x - w / 2 + .07 + i * .105 + (r % 2) * .04, f, .02 + r * .07, .085, .012, .045, paint("#bf7142", .9), .006)
    if kind == "stone":
        for _ in range(16): ball(x + rnd.uniform(-.42, .42) * w, f, rnd.uniform(.03, .27), rnd.uniform(.03, .05), paint(rnd.choice(["#8f9194", "#a5a59c", "#7f8286"]), .9), (1.3, .3, .9), 2)
    gable(x, y, H, w, d, .3, .055, {"wood": paint("#a8843c", .9), "clay": paint("#8a3a24", .9), "stone": paint("#434d58", .9)}[kind])
    if kind == "wood": thatch(x, y, H, w, d, .3, .055)
    else: shingles(x, y, H, w, d, .3, .055, ["#b8472c", "#c4553a", "#a53d26"] if kind == "clay" else ["#5b6875", "#6a7784", "#4d5965"])
    for s in (-1, 1): mesh([(x + s * w / 2, y - d / 2, H), (x + s * w / 2, y + d / 2, H), (x + s * w / 2, y, H + .28)], [(0, 1, 2)], wall)
    if door: box(x - .2, f - .008, 0, .17, .03, .24, trim, .01); ball(x - .145, f - .03, .12, .012, paint("#e2b23a", .3), sub=2)
    for q in ([.17] if door else [-.2, .2]):
        box(x + q, f - .008, .1, .17, .03, .14, trim, .01); box(x + q, f - .022, .118, .125, .014, .104, paint("#ffe09a", .4), .004); box(x + q, f - .03, .118, .014, .014, .104, trim, 0); box(x + q, f - .03, .165, .125, .014, .012, trim, 0)
    if smoke: box(x + .28, y + .1, H + .12, .12, .12, .3, paint({"wood": "#8d8f8f", "clay": "#a5492f", "stone": "#8f9194"}[kind], .9, .15, 12), .015)
def barn(x, y, col="#c23a2c", k=1):
    """畜栏：小木棚，山墙朝着我们，屋顶是自家颜色"""
    w, d, H, R = .4 * k, .36 * k, .24 * k, .17 * k; m = grain("#cfa46a"); f = y - d / 2; V = [(x - w / 2, 0), (x + w / 2, 0), (x + w / 2, H), (x, H + R), (x - w / 2, H)]; n = 5
    mesh([(a, f, b) for a, b in V] + [(a, f + d, b) for a, b in V], [list(range(n)), list(range(2 * n - 1, n - 1, -1))] + [[(i + 1) % n, i, i + n, (i + 1) % n + n] for i in range(n)], m)
    L = math.hypot(w / 2, R) + .05 * k; a = math.atan2(R, w / 2)
    for s in (-1, 1): o = box(0, 0, 0, L, d + .09 * k, .045 * k, paint(col, .55, .08), .012); o.rotation_euler = (0, s * a, 0); o.location = (x + s * L / 2 * math.cos(a), y, H + R - L / 2 * math.sin(a) + .025 * k)
    box(x, f - .004, .0, .2 * k, .016, .2 * k, grain("#5b3a20"), .004)
    for s in (-1, 1): rod((x - s * .09 * k, f - .016, .015), (x + s * .09 * k, f - .016, .185 * k), .011 * k, paint("#f3e8d3", .7), 6)
    box(x, f - .006, .25 * k, .07 * k, .014, .07 * k, paint("#4c3420"), .003)
def post(x, y, h=.26, m=None, r=.036): cyl(x, y, 0, r, h, m, .012, n=12); ball(x, y, h, r * .95, m, (1, 1, .7), 2)
def rail(a, b, col):
    m = paint(col, .5, .07, 5)
    for z in (.09, .185): rod((*a, z), (*b, z), .021, m, 8)
    post(*a, m=m); post(*b, m=m)
def tree(x, y, k=1, fruit=0, col="#4f8a30", trunk=True):
    if trunk: cyl(x, y, 0, .05 * k, .3 * k, grain("#7a5230"), .01, r2=.034 * k, n=10)
    m = [paint(mix(col, c, t), .9, .14, 8, .4) for c, t in (("#2f5a1c", .25), ("#a8c850", .2), (col, 0))]
    for a, b, h, r in [(0, 0, .5, .21), (-.13, -.02, .4, .15), (.13, .02, .42, .15), (.02, -.1, .38, .15), (-.03, .08, .56, .15)]: ball(x + a * k, y + b * k, h * k, r * k, rnd.choice(m), (1, 1, .9), 2, .07)
    for i in range(fruit * 3): a, b = rnd.uniform(3.4, 6), rnd.uniform(-.2, .9); ball(x + math.cos(a) * math.cos(b) * .24 * k, y + math.sin(a) * math.cos(b) * .23 * k, (.44 + math.sin(b) * .2) * k, .035 * k, paint("#d2342a", .4), sub=2)
def pine(x, y, k=1, col="#3c7233"):
    cyl(x, y, 0, .035 * k, .12 * k, grain("#6b4426"), 0, n=8)
    for i in range(4): cyl(x, y, (.09 + i * .13) * k, (.19 - i * .038) * k, .2 * k, paint(mix(col, "#8ab04a", i * .1), .9, .12, 9, .4), .012, r2=.02 * k, n=9)
def bush(x, y, k=1, col="#5a8f35"):
    for a, b, r in ((-.07, 0, .075), (.06, .02, .085), (0, -.04, .07)): ball(x + a * k, y + b * k, r * .75 * k, r * k, paint(mix(col, "#a8c850", rnd.random() * .3), .9, .14, 9, .4), (1, 1, .85), 2, .08)
def cart(x, y, k=1):
    m = grain("#a8713f"); box(x, y, .13 * k, .42 * k, .26 * k, .03 * k, m)
    for s in (-1, 1): box(x, y + s * .12 * k, .15 * k, .42 * k, .025 * k, .09 * k, m, .008)
    for s in (-1, 1):
        cyl(x - .02 * k, y + s * .16 * k, .105 * k - .015 * k, .105 * k, .03 * k, grain("#6d4526"), .008, (math.pi / 2, 0, 0), 18); cyl(x - .02 * k, y + s * .18 * k, .09 * k, .03 * k, .03 * k, paint("#d9a34a"), 0, (math.pi / 2, 0, 0), 10)
        rod((x + .2 * k, y + s * .1 * k, .16 * k), (x + .45 * k, y + s * .06 * k, .06 * k), .014 * k, m)
def crate(x, y, z=0, k=1):
    m = grain("#c08f56"); box(x, y, z, .24 * k, .2 * k, .02, m)
    for i in range(3):
        for s in (-1, 1): box(x, y + s * .1 * k, z + (.02 + i * .05) * k, .25 * k, .014, .04 * k, m, .005); box(x + s * .12 * k, y, z + (.02 + i * .05) * k, .014, .2 * k, .04 * k, m, .005)
def oven(x, y, k=1):
    m = paint("#b9785a", .9, .14, 10, .3); box(x, y, 0, .42 * k, .36 * k, .1 * k, paint("#8f9194", .9, .15, 9), .02); ball(x, y, .1 * k, .19 * k, m, (1.05, .92, .95), 3); cyl(x, y - .145 * k, .1 * k, .085 * k, .07 * k, paint("#241610", .9), .01, (math.pi / 2, 0, 0)); ball(x, y - .165 * k, .125 * k, .045 * k, paint("#ff9a2e", .5), (1.2, .4, .9), 2); cyl(x + .05 * k, y + .05 * k, .24 * k, .045 * k, .13 * k, m, .01)
def table(x, y, k=1):
    m = grain("#b98149"); box(x, y, .15 * k, .46 * k, .28 * k, .03 * k, m)
    for a in (-1, 1):
        for b in (-1, 1): box(x + a * .19 * k, y + b * .1 * k, 0, .035 * k, .035 * k, .15 * k, m, .005)
def mill(x, y, k=1, wheel=True):
    box(x + .05 * k, y + .05 * k, 0, .5 * k, .5 * k, .26 * k, paint("#b9b6aa", .9, .14, 8, .3), .015); box(x + .05 * k, y + .05 * k, .26 * k, .5 * k, .5 * k, .2 * k, grain("#b07a45"), .012); gable(x + .05 * k, y + .05 * k, .46 * k, .5 * k, .5 * k, .24 * k, .05 * k, paint("#8a3a24", .9)); shingles(x + .05 * k, y + .05 * k, .46 * k, .5 * k, .5 * k, .24 * k, .05 * k, ["#b8472c", "#c4553a", "#a53d26"], 4)
    box(x + .12 * k, y - .205 * k, 0, .13 * k, .03 * k, .2 * k, grain("#6d4526"), .01); box(x - .02 * k, y - .205 * k, .3 * k, .1 * k, .02 * k, .1 * k, paint("#ffe09a", .5), .004)
    if wheel:
        X = x - .27 * k; m = grain("#7a5230")
        for r in (.2, .1): bpy.ops.mesh.primitive_torus_add(major_radius=r * k, minor_radius=.016 * k, location=(X, y - .1 * k, .19 * k), rotation=(0, math.pi / 2 - .5, 0), major_segments=28); done(bpy.context.object, m, 0, True)
        for i in range(10): a = i / 10 * 6.283; q = Vector((math.sin(.5) * math.sin(a), math.cos(a), math.cos(.5) * math.sin(a))) * .2 * k; c = Vector((X, y - .1 * k, .19 * k)); rod(c, c + q, .01 * k, m, 6); o = box(0, 0, 0, .1 * k, .014, .06 * k, m, 0); o.location = c + q
def bench(x, y, k=1, w=.4):
    m = grain("#b98149"); box(x, y, .09 * k, w * k, .1 * k, .025 * k, m)
    for s in (-1, 1): box(x + s * w * .4 * k, y, 0, .03 * k, .08 * k, .09 * k, m, 0)
def scaffold(x, y, k=1):
    m = grain("#d0a066")
    for a in (-1, 1):
        for b in (-1, 1): box(x + a * .26 * k, y + b * .2 * k, 0, .04 * k, .04 * k, .42 * k, m, .006)
        rod((x + a * .26 * k, y - .22 * k, .42 * k), (x + a * .26 * k, y, .64 * k), .02 * k, m); rod((x + a * .26 * k, y + .22 * k, .42 * k), (x + a * .26 * k, y, .64 * k), .02 * k, m)
    for b in (-1, 1): box(x, y + b * .2 * k, .4 * k, .58 * k, .04 * k, .04 * k, m, .006)
    rod((x - .28 * k, y, .64 * k), (x + .28 * k, y, .64 * k), .02 * k, m)
def pond(x, y, w, d, col="#4a9bbd", bank="#b89a63"):
    ZONES.append((x, y, w * 1.13, d * 1.15, False))
    ball(x, y, -.005, 1, paint(bank, .95, .15, 9), (w * 1.13, d * 1.15, .012), 4); ball(x, y, .003, 1, water(col), (w, d, .012), 4)
    for _ in range(5): X, Y = x + rnd.uniform(-.6, .6) * w, y + rnd.uniform(-.6, .6) * d; rod((X - .05, Y, .016), (X + .05, Y, .016), .005, paint("#d8f0f5", .3), 5)
def cattail(x, y, k=1):
    h = rnd.uniform(.28, .42) * k; q = rnd.uniform(-.05, .05); rod((x, y, 0), (x + q, y, h), .008, paint("#8fa04a", .8), 5); rod((x + q, y, h), (x + q * 1.1, y, h + .08), .018, paint("#7a4a28", .9), 7)
def fish(x, y, z, k=1, col="#d98a4a", turn=.4):
    ball(x, y, z, .07 * k, paint(col, .3), (1.7, .5, .8), 3, rot=(0, 0, turn)); mesh([(x - math.cos(turn) * .1 * k, y - math.sin(turn) * .1 * k, z), (x - math.cos(turn) * .18 * k, y - math.sin(turn) * .18 * k, z + .05 * k), (x - math.cos(turn) * .18 * k, y - math.sin(turn) * .18 * k, z - .05 * k)], [(0, 1, 2)], paint(col, .4)); ball(x + math.cos(turn) * .08 * k, y - .03 * k, z + .02 * k, .011 * k, paint("#1d1712"), sub=2)
