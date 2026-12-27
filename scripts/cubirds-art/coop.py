"""方鸟的摄影棚：相机、灯光、材质、短绒毛，和几种捏形状的办法。用 bpy 5.3 + numpy。
坐标：X 向右、Z 向上，镜头从 -Y 看过来。鸟的身体是边长 2 的圆角方块，中心在原点。"""
import bpy, math, os, sys
import numpy as np
from mathutils import Vector, Matrix, Euler
pi = math.pi
mats = {}

def lin(c):
    c = c.lstrip("#"); f = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in f)
def mix(a, b, t):
    p, q = ([int(c.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)] for c in (a, b))
    return "#" + "".join(f"{round(x + (y - x) * t):02x}" for x, y in zip(p, q))

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear()

def studio(px, py, width, at=(0, 0, 0), tilt=6, samples=64, alpha=False, key=.88, world="#dfe6f2", amb=.72, exposure=0.0, soft=False):
    """正交相机，左上一盏暖的大柔光，右边冷补光，背后一条轮廓光"""
    s = bpy.context.scene; s.render.engine = "CYCLES"; c = s.cycles
    c.device = "CPU"; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .03; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
    c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transmission_bounces = 4; c.transparent_max_bounces = 6; c.caustics_reflective = c.caustics_refractive = False
    s.cycles_curves.shape = "RIBBONS"; s.render.threads_mode = "AUTO"; s.render.resolution_x, s.render.resolution_y = px, py; s.render.film_transparent = alpha
    s.view_settings.view_transform = "Khronos PBR Neutral"; s.view_settings.look = "None"; s.view_settings.exposure = exposure
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = max(width, width * py / px); cam.clip_end = 200; o = link(bpy.data.objects.new("c", cam)); s.camera = o
    t = math.radians(90 - tilt); o.rotation_euler = (t, 0, 0); o.location = Vector(at) + Vector((0, -math.sin(t), math.cos(t))) * 40
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (*lin(world), 1); bg.inputs[1].default_value = amb
    def area(x, y, z, size, e, col):
        d = bpy.data.lights.new("a", "AREA"); d.energy = e * key; d.size = size; d.shape = "DISK" if soft else "SQUARE"; d.color = lin(col); q = link(bpy.data.objects.new("a", d)); q.location = Vector(at) + Vector((x, y, z)); q.rotation_euler = (-Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
    area(-4.5, -6, 6.5, 3.2, 1500, "#fff0d8"); area(6, -5, 1.5, 5, 420, "#dbe6ff"); area(2.5, 5, 6, 3, 760, "#fff6e6")
    return s

def link(o): bpy.context.scene.collection.objects.link(o); return o
def mat(col, rough=.45, metal=0, coat=0, sss=0, trans=0, emit=0, alpha=1):
    k = (col, rough, metal, coat, sss, trans, emit, alpha)
    if k in mats: return mats[k]
    m = bpy.data.materials.new("m" + col); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]
    for n, v in (("Base Color", (*lin(col), 1)), ("Roughness", rough), ("Metallic", metal), ("Coat Weight", coat), ("Coat Roughness", .06), ("Transmission Weight", trans), ("Alpha", alpha), ("Subsurface Weight", sss), ("Subsurface Radius", (.08, .05, .04)), ("Emission Color", (*lin(col), 1)), ("Emission Strength", emit)): p.inputs[n].default_value = v
    mats[k] = m; return m
def tinted(rough=.5, coat=0, sheen=0, name="col"):
    """颜色从模型自己的 col 属性里读"""
    k = ("tint", rough, coat, sheen)
    if k in mats: return mats[k]
    m = bpy.data.materials.new("tint"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; a = N.new("ShaderNodeAttribute"); a.attribute_name = name
    L.new(a.outputs["Color"], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = rough; p.inputs["Coat Weight"].default_value = coat; p.inputs["Sheen Weight"].default_value = sheen; p.inputs["Sheen Roughness"].default_value = .4
    mats[k] = m; return m

def mesh(V, F, m, smooth=True):
    me = bpy.data.meshes.new("x"); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.update(); me.materials.append(m)
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return link(bpy.data.objects.new("x", me))
def grid(P, closed=True):
    """把 (k, n, 3) 的点阵缝成面"""
    k, n = P.shape[:2]; F = []
    for j in range(k - 1):
        for i in range(n if closed else n - 1): q = (i + 1) % n; F.append((j * n + i, j * n + q, (j + 1) * n + q, (j + 1) * n + i))
    return P.reshape(-1, 3), F
def ball(p, r, m, s=(1, 1, 1), rot=(0, 0, 0), n=40):
    t = np.linspace(0, pi, n // 2 + 1)[:, None]; a = np.linspace(0, 2 * pi, n, endpoint=False)[None]
    P = np.stack([np.sin(t) * np.cos(a), np.sin(t) * np.sin(a), np.cos(t) * np.ones_like(a)], -1) * r * np.array(s)
    o = mesh(*grid(P), m); o.location = p; o.rotation_euler = rot; return o
def box(p, s, m, r=.03, rot=(0, 0, 0)):
    x, y, z = np.array(s) / 2; V = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    o = mesh(V, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, False)
    if r: b = o.modifiers.new("b", "BEVEL"); b.width = r; b.segments = 4; b.harden_normals = False
    o.location = p; o.rotation_euler = rot; o.data.polygons.foreach_set("use_smooth", [True] * 6); return o
def tube(P, r, m, res=10, closed=False):
    """顺着 P 弯过去的管子；r 可以是一串粗细"""
    c = bpy.data.curves.new("t", "CURVE"); c.dimensions = "3D"; c.bevel_depth = 1; c.bevel_resolution = 5; c.resolution_u = res; c.use_fill_caps = True
    s = c.splines.new("BEZIER"); s.bezier_points.add(len(P) - 1); s.use_cyclic_u = closed; R = r if isinstance(r, (list, tuple)) else [r] * len(P)
    for b, q, w in zip(s.bezier_points, P, R): b.co = q; b.radius = w; b.handle_left_type = b.handle_right_type = "AUTO"
    c.materials.append(m); return link(bpy.data.objects.new("t", c))
def ring(p, R, r, m, rot=(0, 0, 0), s=(1, 1, 1)):
    a = np.linspace(0, 2 * pi, 64, endpoint=False); b = np.linspace(0, 2 * pi, 17)
    P = np.stack([(R + r * np.cos(b))[:, None] * np.cos(a), (R + r * np.cos(b))[:, None] * np.sin(a), (r * np.sin(b))[:, None] * np.ones_like(a)], -1) * np.array(s)
    o = mesh(*grid(P), m); o.location = p; o.rotation_euler = rot; return o
def lathe(P, m, at=(0, 0, 0), rot=(0, 0, 0), n=64, s=(1, 1, 1)):
    """P：[(半径, 高)]，绕一圈"""
    a = np.linspace(0, 2 * pi, n, endpoint=False); Q = np.array(P, float); G = np.stack([Q[:, :1] * np.cos(a), Q[:, :1] * np.sin(a), Q[:, 1:] * np.ones_like(a)], -1) * np.array(s)
    o = mesh(*grid(G), m); o.location = at; o.rotation_euler = rot; e = o.modifiers.new("e", "EDGE_SPLIT"); e.split_angle = .7; return o
def loft(S, m, n=40, sq=2.0, paint=None):
    """一节节椭圆串起来：S 每项 (x, y, z, 半宽, 半高, 前后倾角)。sq 大于 2 时截面变方。paint(t, a) 给颜色"""
    a = np.linspace(0, 2 * pi, n, endpoint=False); f = lambda v: np.sign(v) * np.abs(v) ** (2 / sq); G = []
    S = [tuple(x) + (0,) * (6 - len(x)) for x in S]; T = np.linspace(0, 1, len(S)); u = np.linspace(0, 1, max(24, len(S) * 6)); Q = np.array(S, float)
    from scipy.interpolate import PchipInterpolator as I; Q = I(T, Q)(u)
    for x, y, z, w, h, t in Q: G.append(np.stack([x + w * f(np.cos(a)), y - h * f(np.sin(a)) * math.sin(t), z + h * f(np.sin(a)) * math.cos(t)], -1))
    G = np.array(G); V, F = grid(G); k = len(V); V = np.vstack([V, Q[0, :3], Q[-1, :3]]); F += [(i, k, (i + 1) % n) for i in range(n)] + [((len(u) - 1) * n + i, (len(u) - 1) * n + (i + 1) % n, k + 1) for i in range(n)]
    o = mesh(V, F, m)
    if paint:
        C = [(*lin(paint(t, b)), 1) for t in u for b in a] + [(*lin(paint(0, 0)), 1), (*lin(paint(1, 0)), 1)]
        q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); q.data.foreach_set("color", np.array(C, np.float32).ravel())
    return o
def slab(P, d, m, at=(0, 0, 0), rot=(0, 0, 0), r=.02):
    """XZ 平面里的一圈点，往 Y 推出厚度 d"""
    n = len(P); V = [(x, -d / 2, z) for x, z in P] + [(x, d / 2, z) for x, z in P]; F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = mesh(V, F, m, False); o.location = at; o.rotation_euler = rot
    if r: b = o.modifiers.new("b", "BEVEL"); b.width = r; b.segments = 3; b.limit_method = "ANGLE"; b.angle_limit = .6
    return o
def curve(P, k=6):
    """闭合的圆滑曲线"""
    Q = []; n = len(P)
    for i in range(n):
        a, b, c, d = (np.array(P[(i + j) % n], float) for j in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, k, endpoint=False): Q.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return Q

def cube(s=(1, 1, 1), n=5.0, k=56):
    """圆角方块（超椭球）。返回点和面"""
    L = np.tan(np.linspace(-pi / 4, pi / 4, k)); V, F = [], []
    for ax in range(3):
        for sg in (-1, 1):
            u, v = np.meshgrid(L, L, indexing="ij"); D = [None] * 3; D[ax] = np.full_like(u, sg); D[(ax + 1) % 3] = u * sg; D[(ax + 2) % 3] = v; D = np.stack(D, -1)
            b = sum(len(x) for x in V); V.append((D / (np.abs(D) ** n).sum(-1, keepdims=True) ** (1 / n)).reshape(-1, 3)); i = np.arange(k * k).reshape(k, k) + b
            F += np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4).tolist()
    return np.vstack(V) * np.array(s), F
def put(o, at=(0, 0, 0), rot=(0, 0, 0)): o.location = at; o.rotation_euler = rot; return o

def fur(V, F, paint, seed=0, length=.05, count=70000, comb=(0, 0, -.55), r=.0052, at=(0, 0, 0), rot=(0, 0, 0), curl=.35, bald=None):
    """给一块面铺底色再种一层短绒。paint(点阵) -> 颜色阵（线性）。comb 是梳毛方向"""
    rng = np.random.default_rng(seed); V = np.asarray(V, float); T = np.array([(f[0], f[1], f[2]) for f in F] + [(f[0], f[2], f[3]) for f in F if len(f) == 4])
    o = mesh(V, F, tinted(.85, 0, .3)); q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); C = paint(V); q.data.foreach_set("color", np.c_[C * .8, np.ones(len(V))].astype(np.float32).ravel()); put(o, at, rot)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; N = np.cross(b - a, c - a); A = np.linalg.norm(N, axis=1); N /= A[:, None] + 1e-12; ok = A > 1e-9; A = A * ok; out = np.sign((N * (a - V.mean(0))).sum(1)); N *= np.where(out == 0, 1, out)[:, None]
    i = rng.choice(len(T), count, p=A / A.sum()); u, v = rng.random((2, count)); w = u + v > 1; u[w], v[w] = 1 - u[w], 1 - v[w]; P = a[i] + (b[i] - a[i]) * u[:, None] + (c[i] - a[i]) * v[:, None]; M = N[i]
    if bald is not None: keep = ~bald(P); P, M = P[keep], M[keep]
    n = len(P); g = np.array(comb) * 1.0; g = g - M * (M @ g)[:, None]; # 低频的乱向，让毛一撮一撮的
    clump = np.stack([np.sin(P @ np.array(k) + p) for k, p in (((7.1, 3.3, 5.9), 1), ((4.7, 8.3, -6.1), 2), ((-5.3, 6.7, 8.9), 3))], -1) * curl; clump -= M * (M * clump).sum(1)[:, None]
    J = rng.normal(0, .22, (n, 3)); ln = length * rng.uniform(.65, 1.15, n)[:, None]; D = M + (g + clump) * .9 + J; D /= np.linalg.norm(D, axis=1)[:, None]; E = D + g * .8 + clump * .5 - M * .25; E /= np.linalg.norm(E, axis=1)[:, None]
    X = np.stack([P - M * .004, P + D * ln * .5, P + D * ln * .5 + E * ln * .5], 1)
    h = bpy.data.hair_curves.new("fur"); h.add_curves([3] * n); h.position_data.foreach_set("vector", X.astype(np.float32).ravel())
    R = h.attributes.new("radius", "FLOAT", "POINT"); R.data.foreach_set("value", np.tile(np.array([r, r * .8, r * .2], np.float32), n))
    K = paint(P) * rng.uniform(.8, 1.18, n)[:, None]; q = h.attributes.new("col", "FLOAT_COLOR", "CURVE"); q.data.foreach_set("color", np.c_[np.clip(K, 0, 1), np.ones(n)].astype(np.float32).ravel())
    h.materials.append(tinted(.62, 0, .25)); return o, put(link(bpy.data.objects.new("fur", h)), at, rot)

def group(before, at=(0, 0, 0), rot=(0, 0, 0), k=1, pivot=(0, 0, 0)):
    """把 before 之后新造的东西整个挪动、转动、缩放"""
    s = (k, k, k) if isinstance(k, (int, float)) else k; T = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1)) @ Matrix.Translation(-Vector(pivot)); bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o not in before and o.type not in ("LIGHT", "CAMERA"): o.matrix_world = T @ o.matrix_world
have = lambda: set(bpy.data.objects)
def shoot(path):
    s = bpy.context.scene; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA" if s.render.film_transparent else "RGB"; s.render.filepath = os.path.abspath(path)
    q = os.dup(1); n = os.open(os.devnull, os.O_WRONLY); os.dup2(n, 1)
    try: bpy.ops.render.render(write_still=True)
    finally: os.dup2(q, 1); os.close(n); os.close(q)
