"""卡坦岛的小镜头和小工具：斜俯视、同一盏太阳，所有地块和棋子都从这里出图。
地面单位：六边形边长 1，尖角朝上；x 向右，y 向远处，z 向上。"""
import bpy, math, os, random, numpy as np
from mathutils import Vector
R3 = math.sqrt(3); ELEV = math.radians(52)          # 镜头俯角
PPU = 512 / R3                                      # 一格地画出来宽 512 像素
Q = float(os.environ.get("Q", "1")); SPP = int(os.environ.get("SPP", "96"))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _m.clear(); s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = SPP
    s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.cycles.transparent_max_bounces = 8
    s.render.film_transparent = True; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - High Contrast"
    s.view_settings.exposure = .28; s.render.image_settings.color_mode = "RGBA"; s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("T", "4"))
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.60, .74, 1, 1); bg.inputs[1].default_value = .50
    def sun(rot, power, color, angle):
        l = bpy.data.lights.new("s", "SUN"); l.energy = power; l.color = color; l.angle = angle; o = bpy.data.objects.new("s", l); o.rotation_euler = rot; s.collection.objects.link(o)
    sun((math.radians(48), math.radians(-28), math.radians(-18)), 5.0, (1, .87, .66), .05)   # 左上后方来的暖太阳
    sun((math.radians(-50), math.radians(30), 0), .7, (.62, .76, 1), .6)
    return s

def shoot(path, w, h, cy=0.0, cz=0.0, cx=0.0, ppu=PPU):
    """w,h 是画面有多宽多高（地面单位，按屏幕量）；(cx,cy,cz) 落在画面正中。"""
    s = bpy.context.scene; c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(w, h); c.clip_end = 100
    o = bpy.data.objects.new("c", c); s.collection.objects.link(o); d = Vector((0, -math.cos(ELEV), math.sin(ELEV)))
    o.location = Vector((cx, cy, cz)) + d * 30; o.rotation_euler = (math.pi / 2 - ELEV, 0, 0); s.camera = o
    s.render.resolution_x = round(w * ppu * Q); s.render.resolution_y = round(h * ppu * Q); s.render.filepath = path; bpy.ops.render.render(write_still=True)

# ---------- 材质 ----------
_m = {}
def srgb(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]; return tuple(((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92 for c in v) + (1,)
def mat(name, color=None, rough=.75, vcol=False, bump=0, scale=30, spec=.3, metal=0, vary=0, emit=0, sheen=0, coat=0):
    key = (name, color, rough, vcol, bump, scale, metal, vary, emit, coat)
    if key in _m and _m[key].name in bpy.data.materials: return _m[key]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; p = n["Principled BSDF"]
    p.inputs["Roughness"].default_value = rough; p.inputs["Specular IOR Level"].default_value = spec; p.inputs["Metallic"].default_value = metal
    if coat: p.inputs["Coat Weight"].default_value = coat; p.inputs["Coat Roughness"].default_value = .18
    src = None
    if vcol: a = n.new("ShaderNodeVertexColor"); a.layer_name = "Col"; src = a.outputs[0]
    elif color:
        p.inputs["Base Color"].default_value = srgb(color); rgb = n.new("ShaderNodeRGB"); rgb.outputs[0].default_value = srgb(color); src = rgb.outputs[0]
    if vary and src:
        o = n.new("ShaderNodeObjectInfo"); hs = n.new("ShaderNodeHueSaturation"); mr = n.new("ShaderNodeMapRange"); mr.inputs[3].default_value = 1 - vary; mr.inputs[4].default_value = 1 + vary
        l.new(o.outputs["Random"], mr.inputs[0]); l.new(mr.outputs[0], hs.inputs["Value"]); l.new(src, hs.inputs["Color"]); src = hs.outputs[0]
    if src: l.new(src, p.inputs["Base Color"])
    if emit and color: p.inputs["Emission Color"].default_value = srgb(color); p.inputs["Emission Strength"].default_value = emit
    if bump:
        t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 6; b = n.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .02
        co = n.new("ShaderNodeTexCoord"); l.new(co.outputs["Object"], t.inputs["Vector"]); l.new(t.outputs[0], b.inputs["Height"]); l.new(b.outputs[0], p.inputs["Normal"])
    _m[key] = m; return m

# ---------- 网格 ----------
def link(o, m=None, smooth=True):
    bpy.context.scene.collection.objects.link(o)
    if m: o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    return o
def mesh(name, v, f, m=None, smooth=True, col=None):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f]); d.update()
    if col is not None:
        a = d.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.asarray(col, np.float32).ravel())
    return link(bpy.data.objects.new(name, d), m, smooth)
def put(src, x, y, z, s=1, rot=0, tilt=(0, 0)):
    o = bpy.data.objects.new(src.name, src.data); o.location = (x, y, z); o.scale = s if isinstance(s, tuple) else (s, s, s); o.rotation_euler = (tilt[0], tilt[1], rot); bpy.context.scene.collection.objects.link(o); return o
def stash(o): o.location = (0, 0, -500); return o
def prim(kind, m, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), bevel=0, seg=24, smooth=None, r2=None):
    ops = bpy.ops.mesh
    if kind == "box": ops.primitive_cube_add(size=1)
    elif kind == "cyl": ops.primitive_cylinder_add(radius=.5, depth=1, vertices=seg)
    elif kind == "cone": ops.primitive_cone_add(radius1=.5, radius2=(r2 or 0) * .5, depth=1, vertices=seg)
    elif kind == "ball": ops.primitive_uv_sphere_add(radius=.5, segments=seg, ring_count=seg // 2)
    elif kind == "ico": ops.primitive_ico_sphere_add(radius=.5, subdivisions=seg if seg < 6 else 3)
    elif kind == "torus": ops.primitive_torus_add(major_radius=.5, minor_radius=r2 or .1, major_segments=36, minor_segments=12)
    o = bpy.context.object; o.location = loc; o.scale = size; o.rotation_euler = rot; o.data.materials.append(m)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; b.limit_method = "ANGLE"
    if smooth if smooth is not None else kind not in ("box",): o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    elif bevel: o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    if bevel or kind in ("cyl", "cone"): 
        try: o.data.set_sharp_from_angle(angle=.6)
        except Exception: pass
    return o
def join(objs, name="j"):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
def prism(pts, z0, z1, m, bevel=0):
    n = len(pts); v = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]; f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = mesh("prism", v, f, m, False)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3
    return o

# ---------- 噪声 ----------
def _h(ix, iy, seed):
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.0
def noise(x, y, seed=0):
    x = np.asarray(x, float); y = np.asarray(y, float); ix = np.floor(x).astype(np.int64); iy = np.floor(y).astype(np.int64); fx = x - ix; fy = y - iy; u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    a, b, c, d = _h(ix, iy, seed), _h(ix + 1, iy, seed), _h(ix, iy + 1, seed), _h(ix + 1, iy + 1, seed); return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
def fbm(x, y, seed=0, o=5, g=.5):
    t = 0; a = 1; s = 0
    for i in range(o): t = t + a * noise(x * 2 ** i + 17 * i, y * 2 ** i - 9 * i, seed + i); s += a; a *= g
    return t / s
def ridge(x, y, seed=0, o=6, g=.52):
    t = 0; a = 1; s = 0
    for i in range(o): t = t + a * (1 - abs(2 * noise(x * 2 ** i + 7 * i, y * 2 ** i, seed + i) - 1)) ** 2; s += a; a *= g
    return t / s
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): t = np.asarray(t)[..., None]; return np.asarray(a) * (1 - t) + np.asarray(b) * t

# ---------- 地块底座 ----------
APO = R3 / 2
def edge(x, y):
    """离六边形边有多远（中心是 .866，边上是 0）"""
    return APO - np.maximum.reduce([abs(x), abs(x * .5 + y * APO), abs(x * .5 - y * APO)])
TOP = .13
CUT = None   # 河道：给一个 (x,y,z,c)->(z,c) 的函数，地块就在那儿挖下去
def slab(height, color, n=230, rim=.072, sand="#ddc088", seed=0, m=None, turf="#7f9f45"):
    """带沙边的地块：height(x,y,e)->z，color(x,y,z,e)->(…,4)。返回取高度的函数。"""
    # 极坐标式六边形网格：每圈都贴着六边形，边缘整齐
    rings = n // 2; pts = [(0., 0.)]; idx = [[0]]
    cor = [(math.sin(math.pi / 3 * k), math.cos(math.pi / 3 * k)) for k in range(6)]
    for r in range(1, rings + 1):
        row = []
        for k in range(6):
            a, b = cor[k], cor[(k + 1) % 6]
            for j in range(r): t = j / r; q = r / rings; row.append(len(pts)); pts.append(((a[0] * (1 - t) + b[0] * t) * q, (a[1] * (1 - t) + b[1] * t) * q))
        idx.append(row)
    f = []
    for r in range(1, rings + 1):
        A, B = idx[r - 1], idx[r]
        for k in range(6):
            for j in range(r):
                b0 = B[k * r + j]; b1 = B[(k * r + j + 1) % len(B)]
                a0 = A[(k * (r - 1) + j) % len(A)] if r > 1 else 0
                f.append((a0, b1, b0))
                if j < r - 1: f.append((a0, A[(k * (r - 1) + j + 1) % len(A)], b1))
    P = np.array(pts) * .992; x, y = P[:, 0], P[:, 1]; e = edge(x / .992, y / .992)
    wob = rim + .022 * (fbm(x * 5, y * 5, seed + 90) - .5) * 2
    k = sm(wob * .82, wob * 1.35, e); base = TOP - .05 * (1 - sm(0, .05, e)) ** 2 + .006 * fbm(x * 30, y * 30, seed + 5)
    z = base * (1 - k) + (TOP + height(x, y, e)) * k
    c = np.asarray(color(x, y, z, e), float)
    if c.shape[-1] == 3: c = np.concatenate([c, np.ones(c.shape[:-1] + (1,))], -1)
    s = np.array(srgb(sand)); s2 = np.array(srgb("#c9a468")); sc = mix(s, s2, fbm(x * 22, y * 22, seed + 7) * .7)
    rut = np.exp(-((e - .030) / .010) ** 2); sc = mix(sc, np.array(srgb("#a98550")), rut * .55)      # 边上是走出来的土路，带车辙
    if turf: sc = mix(sc, np.array(srgb(turf)), sm(.52, .66, fbm(x * 9, y * 9, seed + 41)) * sm(.02, .05, e) * .9)
    c = mix(sc, c, sm(.35, .75, k)); c = mix(c, c * np.array([.45, .40, .42, 1]), np.exp(-((k - .30) / .22) ** 2) * .45); c[:, 3] = 1
    if CUT: z, c = CUT(x, y, z, c)
    ob = mesh("land", np.stack([x, y, z], 1), f, m or mat("land", None, .92, vcol=True, bump=.35, scale=70), col=c)
    # 侧面：上层土、下层石
    h = [(math.sin(math.pi / 3 * i) * .992, math.cos(math.pi / 3 * i) * .992) for i in range(6)]; N = 40; ring = []
    for i in range(6):
        a, b = h[i], h[(i + 1) % 6]; ring += [(a[0] + (b[0] - a[0]) * j / N, a[1] + (b[1] - a[1]) * j / N) for j in range(N)]
    lv = [TOP - .042, TOP - .09, .02, -.06, -.16]; v = []; col = []
    dip = CUT(np.array([q[0] for q in ring]), np.array([q[1] for q in ring]), np.full(len(ring), TOP - .042), np.zeros((len(ring), 4)))[0] if CUT else None
    for q, zz in enumerate(lv):
        for w, (X, Y) in enumerate(ring):
            nn = float(fbm(np.array(X * 6 + q), np.array(Y * 6), seed + 33)); g = 1 + (nn - .5) * .02 * q; v.append((X * g, Y * g, dip[w] + .004 if q == 0 and CUT else zz)); cc = np.array(srgb(["#e0c284", "#cfa765", "#a97c4b", "#8a6644", "#6b5644"][q])) * (.8 + .4 * nn); cc[3] = 1; col.append(cc)
    L = len(ring); fs = [(q * L + i, q * L + (i + 1) % L, (q + 1) * L + (i + 1) % L, (q + 1) * L + i) for q in range(len(lv) - 1) for i in range(L)]
    mesh("side", v, fs, mat("side", None, .95, vcol=True, bump=.6, scale=26), col=col)
    from scipy.spatial import cKDTree
    T = cKDTree(P); rng = random.Random(seed + 5); peb = [mat("peb%d" % i, h, .9, bump=.6) for i, h in enumerate(("#cfc4ae", "#a59a88", "#e6dcc4"))]   # 路边碎石和草簇
    for i in range(70):
        kk = rng.randrange(6); t = rng.random(); q = 1 - rng.uniform(.012, .075); a, b2 = cor[kk], cor[(kk + 1) % 6]; X, Y = (a[0] * (1 - t) + b2[0] * t) * q, (a[1] * (1 - t) + b2[1] * t) * q; zz = float(z[T.query((X, Y))[1]])
        if turf and i % 3 == 0: [prim("cone", mat("rimtuft", turf, .9, vary=.3), (X + rng.uniform(-.012, .012), Y + rng.uniform(-.01, .01), zz + .014), (.012, .012, .045), (rng.uniform(-.5, .5), rng.uniform(-.5, .5), 0), seg=5) for _ in range(4)]
        else: g = rng.uniform(.012, .030); prim("ico", rng.choice(peb), (X, Y, zz + g * .2), (g, g * .8, g * .6), (0, 0, rng.random() * 6), seg=1)
    return lambda X, Y: float(z[T.query((X, Y))[1]])
def scatter(rng, n, ok, gap, tries=6000):
    """在地块里撒点：ok(x,y) 决定能不能放，gap 是最小间距（可以是函数）"""
    out = []
    for _ in range(tries):
        x, y = rng.uniform(-.86, .86), rng.uniform(-1, 1)
        if edge(x, y) < .11 or not ok(x, y): continue
        g = gap(x, y) if callable(gap) else gap
        if all((x - a) ** 2 + (y - b) ** 2 > g * g for a, b in out): out.append((x, y))
        if len(out) >= n: break
    return sorted(out, key=lambda p: -p[1])

def catcher(size=3):
    """接影子的透明地面：棋子放在哪儿，影子就落在哪儿"""
    o = prim("box", mat("catch", "#808080", 1), (0, 0, -.001), (size, size, .001)); o.is_shadow_catcher = True; return o
