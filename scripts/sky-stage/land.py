"""窗外的风景：每座机场一片自己的地形，从远到近拍七张，网页里跟着航线一格格推近。
用法：python3 scripts/sky-stage/land.py 输出目录 机场代码… ；STAGE=0,3,6 只拍这几张；SPP=64 W=1280 H=640"""
import bpy, math, os, sys, random, numpy as np
from mathutils import Vector, noise as mn
OUT, WHO = sys.argv[1], sys.argv[2:]; SPP = int(os.environ.get("SPP", "64")); W, H = int(os.environ.get("W", "1280")), int(os.environ.get("H", "640")); STAGES = [int(x) for x in os.environ.get("STAGE", "0,1,2,3,4,5,6,7").split(",")]
RY = 104.0; RL = 26.0                                    # 跑道近端在 y=104，长 26
def lin(h): h = h.lstrip("#"); return np.array([((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92 for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))])
# ---------- 噪声 ----------
def vnoise(x, y, seed):
    r = np.random.RandomState(seed); g = r.rand(256, 256); xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi; u, v = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10); G = lambda a, b: g[a & 255, b & 255]
    return (G(xi, yi) * (1 - u) + G(xi + 1, yi) * u) * (1 - v) + (G(xi, yi + 1) * (1 - u) + G(xi + 1, yi + 1) * u) * v
def fbm(x, y, seed, o=5, ridge=False):
    t, a, n = 0, .5, 0
    for i in range(o):
        k = vnoise(x * 2 ** i + i * 17.3, y * 2 ** i - i * 9.1, seed + i); k = 1 - abs(2 * k - 1) if ridge else k; t = t + a * k; n += a; a *= .5
    return t / n
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# ---------- 材质：都带一层远处的雾 ----------
HAZE = [None, 90, 420]
def haze(m, shader):
    n, l = m.node_tree.nodes, m.node_tree.links; cd = n.new("ShaderNodeCameraData"); mr = n.new("ShaderNodeMapRange"); mr.inputs[1].default_value = HAZE[1]; mr.inputs[2].default_value = HAZE[2]; mr.inputs[4].default_value = .62; mr.interpolation_type = "SMOOTHSTEP"; l.new(cd.outputs["View Distance"], mr.inputs[0]); e = n.new("ShaderNodeEmission"); e.inputs[0].default_value = (*HAZE[0], 1); mx = n.new("ShaderNodeMixShader"); l.new(mr.outputs[0], mx.inputs[0]); l.new(shader, mx.inputs[1]); l.new(e.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], n["Material Output"].inputs[0])
def mat(color=None, rough=.85, vcol=False, metal=0, emit=0, bump=0, scale=8, vary=0):
    m = bpy.data.materials.new("m"); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n["Principled BSDF"]; p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal; p.inputs["Specular IOR Level"].default_value = .25
    if vcol: a = n.new("ShaderNodeVertexColor"); a.layer_name = "Col"; l.new(a.outputs[0], p.inputs["Base Color"])
    else: p.inputs["Base Color"].default_value = (*lin(color), 1)
    if vary: o = n.new("ShaderNodeObjectInfo"); r = n.new("ShaderNodeMapRange"); r.inputs[3].default_value = 1 - vary; r.inputs[4].default_value = 1 + vary; h = n.new("ShaderNodeHueSaturation"); h.inputs["Color"].default_value = (*lin(color), 1); l.new(o.outputs["Random"], r.inputs[0]); l.new(r.outputs[0], h.inputs["Value"]); l.new(h.outputs[0], p.inputs["Base Color"])
    if emit: p.inputs["Emission Color"].default_value = (*lin(color), 1); p.inputs["Emission Strength"].default_value = emit
    if bump: t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 5; co = n.new("ShaderNodeTexCoord"); l.new(co.outputs["Object"], t.inputs["Vector"]); b = n.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; l.new(t.outputs[0], b.inputs["Height"]); l.new(b.outputs[0], p.inputs["Normal"])
    haze(m, p.outputs[0]); return m
def water(c, rough=.12):
    m = bpy.data.materials.new("w"); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n["Principled BSDF"]; p.inputs["Base Color"].default_value = (*lin(c), 1); p.inputs["Roughness"].default_value = rough; p.inputs["Specular IOR Level"].default_value = .6; t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 1.6; t.inputs["Detail"].default_value = 8; co = n.new("ShaderNodeTexCoord"); l.new(co.outputs["Object"], t.inputs["Vector"]); b = n.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .12; l.new(t.outputs[0], b.inputs["Height"]); l.new(b.outputs[0], p.inputs["Normal"]); haze(m, p.outputs[0]); return m
def add(name, v, f, m, col=None, flat=False):
    d = bpy.data.meshes.new(name); v = np.asarray(v, np.float32); f = np.asarray(f, np.int32); d.vertices.add(len(v)); d.vertices.foreach_set("co", v.ravel()); k = f.shape[1]; d.loops.add(f.size); d.loops.foreach_set("vertex_index", f.ravel()); d.polygons.add(len(f)); d.polygons.foreach_set("loop_start", np.arange(0, f.size, k, dtype=np.int32)); d.polygons.foreach_set("use_smooth", np.full(len(f), not flat)); d.update(calc_edges=True); d.validate()
    if col is not None: a = d.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.asarray(np.c_[col, np.ones(len(col))], np.float32).ravel())
    o = bpy.data.objects.new(name, d); d.materials.append(m); bpy.context.scene.collection.objects.link(o); return o
CUBE_F = np.array([[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
class Boxes: # 很多方块拼成一个网格，出得快
    def __init__(s): s.v, s.f, s.c, s.n = [], [], [], 0
    def box(s, x, y, z, w, d, h, c, rot=0, top=1.):
        q = np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-top, -top, 1], [top, -top, 1], [top, top, 1], [-top, top, 1]], float) * [w / 2, d / 2, h]; ca, sa = math.cos(rot), math.sin(rot); q = np.c_[q[:, 0] * ca - q[:, 1] * sa + x, q[:, 0] * sa + q[:, 1] * ca + y, q[:, 2] + z]; s.v.append(q); s.f.append(CUBE_F + s.n); s.c.append(np.tile(lin(c) if isinstance(c, str) else c, (8, 1))); s.n += 8
    def roof(s, x, y, z, w, d, h, c, rot=0): s.box(x, y, z, w * 1.08, d * 1.08, h, c, rot, .12)
    def done(s, rough=.8):
        if s.n: add("b", np.vstack(s.v), np.vstack(s.f), mat(vcol=True, rough=rough), np.vstack(s.c), True)
def ball(x, y, z, r, m, sz=1, seg=16): bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg, ring_count=seg // 2, location=(x, y, z)); o = bpy.context.object; o.scale[2] = sz; o.data.materials.append(m); o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons)); return o
def rod(x, y, z, r, h, m, r2=None, seg=20, rot=(0, 0, 0)): bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r if r2 is None else r2, depth=h, vertices=seg, location=(x, y, z + h / 2), rotation=rot); o = bpy.context.object; o.data.materials.append(m); o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons)); return o
def turned(x, y, z, prof, m, seg=28): # 照轮廓转出来的塔和穹顶
    v = [(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), h) for r, h in prof for i in range(seg)]; f = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(len(prof) - 1) for i in range(seg)]; o = add("t", v, f, m); o.location = (x, y, z); return o
def tree(kind, c):
    if kind == "pine": bpy.ops.mesh.primitive_cone_add(radius1=.34, radius2=0, depth=1.25, vertices=9, location=(0, 0, -900)); o = bpy.context.object
    elif kind == "palm":
        v, f = [], []; rs = random.Random(3)
        for k in range(9): a = k * .7; ca, sa = math.cos(a), math.sin(a); b = len(v); v += [(0, 0, .75), (ca * .35 - sa * .09, sa * .35 + ca * .09, .9), (ca * .35 + sa * .09, sa * .35 - ca * .09, .9), (ca * .62, sa * .62, .55)]; f += [(b, b + 1, b + 3, b + 2)]
        o = add("palm", v, f, mat(c, vary=.25)); o.location[2] = -900; o.data.materials.clear()
    else:
        bpy.ops.mesh.primitive_ico_sphere_add(radius=.42, subdivisions=2, location=(0, 0, -900)); o = bpy.context.object; o.data.vertices.foreach_set("co", np.array([(Vector(v.co) * (1 + .28 * mn.noise(Vector(v.co) * 4)))[:] for v in o.data.vertices], np.float32).ravel())
    o.data.materials.append(mat(c, vary=.3)); o.data.polygons.foreach_set("use_smooth", [kind != "pine"] * len(o.data.polygons)); return o

# ---------- 每座机场 ----------
G = {"grass": "#6f9a45", "dark": "#47722f", "rock": "#8b8378", "sand": "#e3cf9b", "snow": "#f3f7fb", "shore": "#cbb98a"}
A = {
 "YUL": dict(sky="#8fc3ec", low="#dcebf3", sun=(38, -50), hills=(7, .018), trees=("round", ["#c8682a", "#d99a2f", "#a63f24", "#6f8a35"], .55), water=("river", "#2f6f9c"), city=(-30, 150, 26, 20, 11), extra="hill", grass="#8aa04a"),
 "HND": dict(sky="#6fb4ea", low="#e6eff4", sun=(46, 40), hills=(0, .02), trees=("round", ["#3f7a3c"], .12), water=("bay", "#1d6f98"), city=(20, 158, 95, 26, 13), extra="tokyo"),
 "LHR": dict(sky="#a9bccb", low="#e3e8ea", sun=(34, -40), hills=(1.6, .02), trees=("round", ["#4c7a34", "#3e6a30"], .4), water=("river", "#53788a"), city=(-22, 158, 70, 24, 6), extra="london", fields=1, soft=.5),
 "OSL": dict(sky="#b7d2ea", low="#f3ece6", sun=(16, -58), hills=(5, .02), trees=("pine", ["#2f5a48", "#3a6650"], 1.), water=("lake", "#7fa9c4"), city=(34, 150, 20, 14, 3), extra="snow", grass="#eef3f7", dark="#dfe8ef", warm=1),
 "PRG": dict(sky="#8ec4ec", low="#f1ead9", sun=(30, 52), hills=(4, .02), trees=("round", ["#5a8a3a", "#7c9a3e"], .45), water=("river", "#4b86a0"), city=(-24, 146, 50, 24, 2), extra="prague", fields=1, roofs=1),
 "ATL": dict(sky="#7fbbea", low="#eaf0ee", sun=(44, -36), hills=(3.4, .016), trees=("round", ["#3f7a34", "#4d8638", "#35692f"], 1.05), water=None, city=(26, 158, 44, 22, 15), extra="roads"),
 "GIG": dict(sky="#58b0e8", low="#f3ead6", sun=(40, 44), hills=(9, .022), trees=("round", ["#2f7a3a", "#3c8a3c"], .8), water=("bay", "#1e86a0"), city=(-34, 150, 44, 20, 8), extra="rio"),
 "KEF": dict(sky="#8f9fc4", low="#f4cfa6", sun=(9, -64), hills=(2, .03), trees=None, water=("coast", "#2d5872"), city=(-40, 150, 18, 10, 2), extra="iceland", grass="#8c9a58", dark="#5a5d50", warm=2),
 "KUL": dict(sky="#7ebfe6", low="#f2ead2", sun=(52, 30), hills=(5, .018), trees=("palm", ["#2f7a35", "#3f8f3c"], 1.6), water=None, city=(30, 168, 40, 18, 12), extra="petronas", grass="#4f8a3a", dark="#356e30"),
 "TGU": dict(sky="#7db8e4", low="#efe6d0", sun=(36, -48), hills=(16, .026), trees=("round", ["#4a7a36", "#628a3a"], .7), water=None, city=(0, 150, 70, 34, 2.4), extra="valley", roofs=1, grass="#8b9a4c", dark="#5a7a38"),
 "PBH": dict(sky="#5fa6e2", low="#e9f0f6", sun=(42, 50), hills=(24, .022), trees=("pine", ["#2e5f3c", "#3a6d42"], .9), water=("river", "#4f9ab0"), city=(16, 128, 26, 30, 1.6), extra="bhutan", grass="#8ea64c", dark="#4b7038", snowline=20),
 "BLQ": dict(sky="#8cc2ea", low="#f4e8d0", sun=(26, -52), hills=(3, .016), trees=("round", ["#5a7f36", "#7a9440"], .4), water=None, city=(-24, 146, 56, 26, 2.2), extra="bologna", fields=1, roofs=1, grass="#a3a552"),
 "BUD": dict(sky="#8fc0e6", low="#f3e4cd", sun=(24, 56), hills=(4, .02), trees=("round", ["#5a8438", "#6d9440"], .4), water=("river", "#4a83a4"), city=(0, 152, 80, 24, 2.6), extra="budapest", roofs=1),
 "CDG": dict(sky="#9cc3e2", low="#f3e9da", sun=(28, -50), hills=(1.4, .02), trees=("round", ["#527f36", "#6d9140"], .35), water=("river", "#5a8296"), city=(-16, 156, 90, 24, 2.8), extra="paris", fields=1, grass="#a2ac5a"),
 "DUS": dict(sky="#a3bccd", low="#e6e9e6", sun=(34, 40), hills=(1.6, .02), trees=("round", ["#477536", "#5a853a"], .5), water=("river", "#4f7d92"), city=(-28, 150, 50, 22, 6), extra="rhine", fields=1, soft=.35),
 "LGA": dict(sky="#84b8e4", low="#f5e2cc", sun=(22, -56), hills=(0, .02), trees=("round", ["#4a7a38"], .15), water=("bay", "#2b6485"), city=(-26, 160, 84, 26, 20), extra="newyork"),
 "TER": dict(sky="#7ab6e0", low="#e8eef0", sun=(38, -44), hills=(9, .03), trees=("round", ["#3e7a38"], .3), water=("ocean", "#1c5f8c"), city=(26, 134, 22, 12, 1.4), extra="azores", fields=1, roofs=1, grass="#5c9a42"),
 "NZIR": dict(sky="#9ac6ec", low="#f6f1ee", sun=(12, 60), hills=(1.2, .03), trees=None, water=None, city=None, extra="ice", grass="#f3f7fb", dark="#dbe7f2", warm=1),
 "CPT": dict(sky="#64ace4", low="#f0eadc", sun=(44, -40), hills=(2, .02), trees=("round", ["#5b7f3c", "#73904a"], .3), water=("coast", "#1c729c"), city=(-20, 150, 60, 20, 4), extra="table", grass="#a3a45c"),
 "KBP": dict(sky="#8abfe8", low="#f4ead2", sun=(28, 48), hills=(1.6, .02), trees=("round", ["#4f7e36", "#648f3a"], .5), water=("river", "#4b85a6"), city=(-26, 154, 56, 22, 6), extra="kyiv", fields=2, grass="#d6b944"),
 "PEK": dict(sky="#a9bdca", low="#eee4d2", sun=(28, -46), hills=(3, .02), trees=("round", ["#5a7a3c", "#6f8a44"], .35), water=None, city=(10, 162, 90, 24, 9), extra="beijing", soft=.45, grass="#a0a060"),
 "SYD": dict(sky="#5cb0ec", low="#f0ece0", sun=(48, 42), hills=(2, .02), trees=("round", ["#4a7f3e", "#5e8d45"], .4), water=("bay", "#17749e"), city=(-24, 156, 50, 20, 13), extra="sydney"),
 "MAD": dict(sky="#69b0ea", low="#f6e6cb", sun=(50, -30), hills=(3, .016), trees=("round", ["#74803c", "#8a8a48"], .3), water=None, city=(28, 158, 60, 22, 6), extra="madrid", fields=1, grass="#cdb06a", dark="#a98f54"),
 "SXM": dict(sky="#4fb4ee", low="#f3f0e2", sun=(56, 36), hills=(10, .028), trees=("palm", ["#3a8a3e", "#4f9a44"], .6), water=("beach", "#11a3b8"), city=(22, 128, 26, 14, 1.6), extra="beach", roofs=1, grass="#6fa04c"),
 "WAW": dict(sky="#9fbdd6", low="#ece6da", sun=(26, 50), hills=(1.4, .02), trees=("round", ["#4c7a38", "#658c3e"], .5), water=("river", "#54839a"), city=(-14, 158, 56, 20, 9), extra="warsaw", fields=1),
}
def build(code):
    bpy.ops.wm.read_factory_settings(use_empty=True); a = A[code]; seed = sum(map(ord, code)) * 7; rnd = random.Random(seed); s = bpy.context.scene; r = s.render; r.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - High Contrast"; s.view_settings.exposure = .72; r.resolution_x, r.resolution_y = W, H; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.use_persistent_data = True
    soft = a.get("soft", 0); low, top = lin(a["low"]), lin(a["sky"]); HAZE[0] = tuple(low * .55 + top * .45); HAZE[1], HAZE[2] = (60, 300) if soft else (90, 400)
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]; tc = nt.nodes.new("ShaderNodeTexCoord"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); rp = nt.nodes.new("ShaderNodeValToRGB"); nt.links.new(tc.outputs["Generated"], sp.inputs[0]); nt.links.new(sp.outputs[2], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0]); e = rp.color_ramp.elements; e[0].color = (*low, 1); e[1].position = .20; e[1].color = (*(top * .62), 1); m = e.new(.05); m.color = (*(low * .35 + top * .6), 1); bg.inputs[1].default_value = .95
    el, az = a["sun"]; d = bpy.data.lights.new("s", "SUN"); d.energy = 4.6 * (1 - .55 * soft); d.angle = .02 + soft * .4; warm = a.get("warm", 0); d.color = [(1, .94, .84), (1, .84, .68), (1, .66, .42)][warm]; o = bpy.data.objects.new("s", d); o.rotation_euler = (math.radians(90 - el), 0, math.radians(az)); s.collection.objects.link(o)
    # 地形
    nx, ny = 560, 1000; X, Y = np.meshgrid(np.sign(np.linspace(-1, 1, nx)) * np.abs(np.linspace(-1, 1, nx)) ** 1.5 * 260, np.linspace(-30, 520, ny)); h0, hf = a["hills"]; ex = a["extra"]; run = np.exp(-(X / 15) ** 2) * smooth(-10, 30, Y)
    Z = (fbm(X * hf + 40, Y * hf + 40, seed) - .38) * h0 * 1.5; far = smooth(150, 330, Y); Z = Z * (1 - run * .9)
    if ex == "bhutan": Z = np.maximum(Z, 0) * .4 + smooth(13, 70, abs(X - 5 * np.sin(Y / 24))) * (18 + 30 * fbm(X * .02, Y * .02, seed + 9, 6, True)) + far * 70 * fbm(X * .012 + 5, Y * .012, seed + 20, 6, True)
    if ex == "valley": Z = np.maximum(Z, 0) * .35 + smooth(16, 60, abs(X)) * (6 + 17 * fbm(X * .022, Y * .022, seed + 9, 5, True)) + far * 26 * fbm(X * .015, Y * .015, seed + 2, 5, True)
    if ex in ("snow", "iceland", "ice", "beijing", "madrid", "beach", "azores", "rio", "petronas"): Z = Z + far * dict(snow=16, iceland=22, ice=34, beijing=30, madrid=20, beach=20, azores=26, rio=26, petronas=16)[ex] * fbm(X * .013 + 9, Y * .013, seed + 4, 6, True) ** 1.6
    if ex == "table": Z = Z + 27 * smooth(0, 1, (1 - ((X + 24) / 62) ** 6)) * smooth(196, 214, Y) * (1 - smooth(270, 300, Y)) * (.93 + .1 * fbm(X * .05, Y * .05, seed)) + far * 0
    if ex == "hill": Z = Z + 13 * np.exp(-(((X + 38) / 17) ** 2 + ((Y - 172) / 14) ** 2))
    flat = np.exp(-(np.maximum(np.abs(X) - 5, 0) / 5) ** 2) * smooth(RY - 16, RY - 6, Y) * (1 - smooth(RY + RL + 6, RY + RL + 24, Y)); Z = Z * (1 - flat) + .35 * flat; wt = a["water"]; WM = np.zeros_like(X)
    if wt:
        k = wt[0]
        if k == "river": c = 26 * np.sin(Y / 34 + seed) + 6; WM = 1 - smooth(4, 8, np.abs((Y - (66 + 13 * np.sin(X / 23 + seed)))) if ex != "bhutan" else np.abs(X - 5 * np.sin(Y / 24) - 5) * 2.4); WM = WM * (1 - smooth(142, 160, Y)) if ex == "bhutan" else WM
        if k == "bay": WM = (1 - smooth(-3, 3, np.abs(Y - 62) - 58 + 9 * (fbm(X * .03, Y * .03, seed) - .5) * 2 + smooth(20, 120, np.abs(X)) * -26))
        if k == "lake": WM = smooth(.0, .16, 1 - ((X - 24) / 17) ** 2 - ((Y - 62) / 34) ** 2 + (fbm(X * .06, Y * .06, seed) - .5))
        if k == "coast": WM = smooth(-3, 3, (X if ex != "table" else -X) + 22 - Y * .12 + 14 * (fbm(X * .03, Y * .03, seed) - .5)) * (1 if ex == "table" else 1); WM = WM if ex == "table" else 1 - smooth(-3, 3, X + 26 + 14 * (fbm(X * .03, Y * .03, seed) - .5))
        if k == "ocean": WM = 1 - smooth(-3, 3, 1 * (70 - np.hypot(X * .8, (Y - 150))) + 16 * (fbm(X * .04, Y * .04, seed) - .5))
        if k == "beach": WM = 1 - smooth(-2, 2, Y - 95 - 6 * np.sin(X / 26) + 4 * (fbm(X * .05, Y * .05, seed) - .5))
        if ex == "table": WM = smooth(-3, 3, 40 - np.abs(Y - 46) + 10 * (fbm(X * .03, Y * .03, seed) - .5) - smooth(0, 60, X) * 0)
        if k in ("bay", "beach", "ocean", "coast"): keep = np.exp(-(np.maximum(np.abs(X) - 6, 0) / 1.2) ** 2) * smooth(RY - 10, RY - 8, Y) * (1 - smooth(RY + RL + 6, RY + RL + 30, Y)); WM = WM * (1 - keep)
        k0 = smooth(.0, .5, WM); Z = Z * (1 - k0) + -1.2 * smooth(.35, .95, WM) + .12 * k0 * (1 - k0)
    g, dk, rock, snow = lin(a.get("grass", G["grass"])), lin(a.get("dark", G["dark"])), lin(G["rock"]), lin(G["snow"]); n1 = fbm(X * .05, Y * .05, seed + 30)[..., None]; C = g * (1 - smooth(.35, .65, n1)) + dk * smooth(.35, .65, n1)
    fl = a.get("fields", 0)
    if fl: # 一块一块的田
        ca, sa = math.cos(.35), math.sin(.35); U, V = X * ca + Y * sa, -X * sa + Y * ca; iu, iv = np.floor(U / 9 + np.floor(V / 6) * .37).astype(int), np.floor(V / 6).astype(int); pal = np.array([lin(x) for x in (["#dcc04a", "#c9b04a", "#8fae4c", "#6f9a45", "#e2cd6a"] if fl == 2 else ["#8fae4c", "#c9b765", "#6f9a45", "#a9b85a", "#7c8f48", "#b9a45a"])]); k = np.abs(iu * 73856093 ^ iv * 19349663) % len(pal); edge = np.minimum(np.abs((U / 9 + np.floor(V / 6) * .37) % 1 - .5), np.abs((V / 6) % 1 - .5)); F = pal[k] * (1 - .35 * smooth(.455, .495, np.maximum(np.abs((U / 9 + np.floor(V / 6) * .37) % 1 - .5), np.abs((V / 6) % 1 - .5))))[..., None]; mix = .85 * (1 - smooth(120, 260, Y))[..., None] * (1 - smooth(1.5, 4, np.abs(Z)))[..., None]; C = C * (1 - mix) + F * mix
    gy, gx = np.gradient(Z); slope = np.hypot(gx / np.gradient(X, axis=1), gy / np.gradient(Y, axis=0)); st = smooth(.45, 1.0, slope)[..., None]; C = C * (1 - st) + rock * (.8 + .4 * n1) * st
    line = a.get("snowline", 9 if ex in ("snow", "iceland") else 99)
    if ex in ("snow", "iceland", "bhutan"): sn = (smooth(line, line * 1.5 + 3, Z + 6 * (n1[..., 0] - .5)) * (1 - .75 * smooth(.9, 1.8, slope)))[..., None]; C = C * (1 - sn) + snow * sn
    if wt: sh = (smooth(.02, .3, WM) * (WM < .6))[..., None]; sand = lin(G["sand"] if wt[0] in ("beach", "bay") and ex != "newyork" else G["shore"]) if ex != "iceland" else lin("#2b2b2e"); C = C * (1 - sh) + sand * sh; deep = (WM > .6)[..., None]; C = np.where(deep, lin("#7fd8cf") if wt[0] == "beach" else lin(wt[1]) * .7, C)
    idx = np.arange(nx * ny).reshape(ny, nx); add("land", np.c_[X.ravel(), Y.ravel(), Z.ravel()], np.c_[idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()], mat(vcol=True, rough=.95, bump=.25, scale=2.2), C.reshape(-1, 3))
    if wt: add("sea", [(-700, -60, -.12), (700, -60, -.12), (700, 900, -.12), (-700, 900, -.12)], [(0, 1, 2, 3)], water(wt[1]))
    def ground(x, y): i = min(ny - 1, max(0, int((y + 30) / 550 * (ny - 1)))); j = int(np.searchsorted(X[0], x)); j = min(nx - 1, j); return float(Z[i, j]), float(WM[i, j])
    B = Boxes(); airport(B, a, ex); clear = lambda x, y: abs(x) < 9 and RY - 22 < y < RY + RL + 14 or abs(x) < 3.5 and y < RY
    # 城
    if a["city"]:
        cx, cy, wd, dp, tall = a["city"]; roofs = a.get("roofs"); walls = ["#efe3cd", "#e8d6b8", "#f3ece0", "#dcc7a4"] if roofs else ["#c9d3da", "#aebcc6", "#8fa3b3", "#dfe3e2", "#c6b8a4", "#7f95a8"]; red = ["#b5502c", "#c5623a", "#a8452a"]
        for i in range(int(wd * dp * (.75 if roofs else .5))):
            x, y = rnd.gauss(cx, wd / 3.2), rnd.gauss(cy, dp / 2.6); z, wm = ground(x, y)
            if wm > .3 or clear(x, y): continue
            f = math.exp(-((x - cx) / wd * 2.4) ** 2 - ((y - cy) / dp * 2) ** 2); hh = (.5 + rnd.random() * .5) if roofs else .5 + (rnd.random() ** 2.2) * tall * f; ww = rnd.uniform(.7, 1.5) * (1 if hh < 4 else 1.1); rt = rnd.choice((0, .3, .3, .8)); c = lin(rnd.choice(walls)) * rnd.uniform(.85, 1.1); B.box(x, y, z - .5, ww, ww * rnd.uniform(.7, 1.2), hh + .5, c, rt)
            if roofs: B.roof(x, y, z + hh, ww, ww, .5, rnd.choice(red), rt)
            elif hh > 5 and rnd.random() < .5: B.box(x, y, z + hh, ww * .55, ww * .55, hh * .16, c * .9, rt)
    # 散落的小房子
    for i in range(170 if ex not in ("ice", "iceland") else 0):
        x, y = rnd.uniform(-70, 70), rnd.uniform(20, 140); z, wm = ground(x, y)
        if wm > .02 or clear(x, y) or z > 7: continue
        q = rnd.uniform(.5, .85); rt = rnd.uniform(0, 3); B.box(x, y, z - .2, q, q * 1.3, .55, rnd.choice(["#efe8da", "#e3d6c0", "#d8dcda"]), rt); B.roof(x, y, z + .35, q, q * 1.3, .34, rnd.choice(["#a5492c", "#7a4636", "#5b6670"] if not a.get("roofs") else ["#b5502c", "#c5623a"]), rt)
    LAND.get(ex, lambda *_: None)(B, rnd, ground); B.done()
    if a["trees"]:
        kind, cs, den = a["trees"]; ms = [tree(kind, c) for c in cs]; f = np.random.RandomState(seed); N = int(9000 * den); xs, ys = f.uniform(-1, 1, N) * 1, 12 + f.rand(N) ** .8 * 200; xs = xs * (18 + ys * .75); keep = fbm(xs * .06, ys * .06, seed + 50) * (ys < (192 if a["extra"] == "table" else 999))
        for x, y, k in zip(xs, ys, keep):
            if kind != "palm" and k < .5 - .12 * min(den, 1.2): continue
            z, wm = ground(x, y)
            if wm > .02 or clear(x, y) or ex == "bhutan" and z > 17 or fl and k < .56: continue
            if kind == "palm" and ex == "petronas": x, y = round(x / 1.3) * 1.3 + rnd.uniform(-.1, .1), round(y / 1.3) * 1.3
            o = bpy.data.objects.new("t", rnd.choice(ms).data); q = rnd.uniform(.7, 1.35) * (1.15 if kind == "pine" else 1); o.scale = (q, q, q * rnd.uniform(.85, 1.2)); o.location = (x, y, z + (.55 if kind == "pine" else 0 if kind == "palm" else .25) * q); o.rotation_euler[2] = rnd.uniform(0, 6); s.collection.objects.link(o)
    clouds(rnd, soft, warm)
def airport(B, a, ex):
    ice = ex == "ice"; tar = "#d7e3ec" if ice else "#4b5157"; B.box(0, RY + RL / 2, .36, 3.8, RL, .06, tar); white = "#3a4a58" if ice else "#f4f2ea"
    for i in range(6): B.box(-1.25 + i * .5, RY + 1.1, .42, .24, 1.3, .02, white)
    for i in range(9): B.box(0, RY + 4 + i * 2.4, .42, .16, 1.3, .02, white)
    for sx in (-1, 1): B.box(sx * 1.55, RY + RL / 2, .42, .08, RL - .6, .02, white); B.box(sx * .8, RY + 6.2, .42, .42, 1.5, .02, white)
    if ice: # 旗子和小屋
        for i in range(14):
            for sx in (-1, 1): B.box(sx * 2.4, RY + i * 2, .3, .1, .1, .7, "#e2542a"); B.box(sx * 2.4 + .2, RY + i * 2, .8, .36, .05, .22, "#e2542a")
        for i, c in enumerate(["#c8402c", "#c8402c", "#e8b23a", "#3d6f9a"]): B.box(7 + i * 2.2, RY + 9, .3, 1.7, 2.6, .9, c); B.roof(7 + i * 2.2, RY + 9, 1.2, 1.7, 2.6, .3, "#f0f3f5")
        return
    B.box(5.2, RY + RL / 2, .34, 1.1, RL * .9, .05, "#646a6e"); [B.box(3.4, RY + 3 + i * 6.6, .325, 3.2, .8, .05, "#646a6e") for i in range(4)]; B.box(9.4, RY + 12, .355, 6.4, 13, .05, "#8a8f91"); B.box(12.4, RY + 12, .35, 2.4, 11, .95, "#e8ebea"); B.box(12.4, RY + 12, 1.3, 2.9, 11.6, .16, "#7f99ab"); B.box(12.2, RY + 18.8, .3, .7, .7, 3, "#e9ebe8"); B.box(12.2, RY + 18.8, 3.3, 1.25, 1.25, .55, "#36505f", 0, 1.15); B.box(12.2, RY + 18.8, 3.85, 1.4, 1.4, .14, "#e9ebe8")
    for i in range(4): x, y = 9.6, RY + 8 + i * 2.7; B.box(x, y, .55, 1.9, .34, .32, "#f5f6f4"); B.box(x + .1, y, .62, .42, 1.9, .06, "#e6eaea"); B.box(x - .85, y, .8, .3, .06, .5, ["#c8402c", "#2f68b8", "#e8a42a", "#3a8a58"][i])
    for i in range(7): # 进近灯：一排排小灯，不是白板子
        for k in range(-2, 3): B.box(k * (.42 - i * .02), RY - 2.2 - i * 1.7, .1 if ex != "tokyo" else -.1, .05, .05, .34 + (.1 if ex == "tokyo" else 0), "#c9cfce"); B.box(k * (.42 - i * .02), RY - 2.2 - i * 1.7, .44, .13, .13, .09, "#fff3c4")
def clouds(rnd, soft, warm):
    m = bpy.data.materials.new("cl"); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (1, 1, 1, 1) if not warm else (1, .93, .88, 1); p.inputs["Roughness"].default_value = 1; p.inputs["Emission Color"].default_value = (*HAZE[0], 1); p.inputs["Emission Strength"].default_value = .7; haze(m, p.outputs[0]); bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=24, ring_count=14, location=(0, 0, -900)); src = bpy.context.object; src.data.materials.append(m); src.data.polygons.foreach_set("use_smooth", [True] * len(src.data.polygons))
    for i in range(int(22 + soft * 26)):
        y = rnd.uniform(150, 420); x = rnd.uniform(-1, 1) * y * .9; z = 24 + y * rnd.uniform(.06, .24) * (1 - soft * .3); q = rnd.uniform(3, 7) * (y / 190)
        for k in range(rnd.randint(5, 9)): o = bpy.data.objects.new("c", src.data); t = rnd.uniform(-1, 1); r = q * (1 - abs(t) * .55) * rnd.uniform(.55, .95); o.scale = (r * 1.15, r, r * .72); o.location = (x + t * q * 2.3, y + rnd.uniform(-1, 1) * q * .5, z + r * .3); bpy.context.scene.collection.objects.link(o)
# ---------- 地标 ----------
def peak(x, y, z, foot, rim, high, low, c): # 山坡往里凹的火山，雪顶下沿一道一道往下淌
    fr = lambda h: rim + (foot - rim) * max(0, 1 - h / high) ** 2.1; turned(x, y, z, [(fr(high * i / 16), high * i / 16) for i in range(17)] + [(0, high - 1)], mat(c), 60); n = 60; v, f = [], []
    for k in range(9):
        for i in range(n): lo = low + high * (.08 * abs(math.sin(i * .52)) + .045 * math.sin(i * 1.7)); h = high - (high - lo) * k / 8; q = fr(h) + .011 * high; v.append((q * math.cos(2 * math.pi * i / n), q * math.sin(2 * math.pi * i / n), h))
    for k in range(8):
        for i in range(n): a, b = k * n + i, k * n + (i + 1) % n; f.append((a, a + n, b + n, b))
    add("snow", v, f, mat("#ffffff")).location = (x, y, z + .4); rod(x, y, z + high, rim * 1.04, .4, mat("#ffffff"))
def tokyo(B, r, g):
    m, w = mat("#e0482a"), mat("#f4f2ec"); x, y = 24, 150; [rod(x, y, .3 + h, a, d, (m if i % 2 == 0 else w), b, 4, (0, 0, .78)) for i, (h, d, a, b) in enumerate(((0, 4.5, 2.1, 1.1), (4.5, 3.5, 1.1, .75), (8, 3, .7, .45), (11, 3.5, .4, .2), (14.5, 3, .16, .05)))]; B.box(x, y, 7.4, 1.9, 1.9, .8, "#f4f2ec", .78)
    peak(-70, 400, -2, 125, 13, 64, 40, "#7f9fc0")
    for i in range(5): # 跨海的桥
        B.box(-46 + i * 9, 116, .2, .8, .8, 2.2, "#d9dedf")
    B.box(-28, 116, 2.2, 46, 1.1, .3, "#e6e9e8"); [B.box(x, 116, 0, .7, .9, 7.5, "#e6e9e8") for x in (-37, -19)]
def london(B, r, g):
    x, y = -14, 142; B.box(x, y, 0, 1.3, 1.3, 7, "#d6bb84"); B.box(x, y, 7, 1.55, 1.55, 1.5, "#e6d6ae"); B.roof(x, y, 8.5, 1.4, 1.4, 2.2, "#4b5a58"); B.box(x - 6, y + .6, 0, 10, 2, 2.6, "#d6bb84"); [B.roof(x - 11 + i * 2, y + .6, 2.6, .5, .5, 1.1, "#c8ab74") for i in range(6)]
    bpy.ops.mesh.primitive_torus_add(major_radius=4.2, minor_radius=.16, major_segments=60, minor_segments=8, location=(x + 11, y + 2, 5), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(mat("#f2f4f4")); [rod(x + 11, y + 2, 5 - 4.1, .045, 8.2, mat("#dfe5e8"), None, 6, (0, k * math.pi / 8, 0)) and None for k in range(0)]; [B.box(x + 11 + 4.2 * math.cos(t), y + 2, 4.8 + 4.2 * math.sin(t), .5, .5, .5, "#cfe0ea") for t in [k * math.pi / 10 for k in range(20)]]; B.box(x + 9.6, y + 2, 0, .25, .25, 5.2, "#e9ecec"); B.box(x + 12.4, y + 2, 0, .25, .25, 5.2, "#e9ecec")
def snow(B, r, g):
    for i in range(6): x, y = 24 + r.uniform(-7, 7), 92 + r.uniform(-6, 6); z, w = g(x, y); (w < .02) and (B.box(x, y, z, 1.4, 1.9, .9, "#a53a2a", i), B.roof(x, y, z + .9, 1.5, 2, .7, "#f4f7fa", i))
def prague(B, r, g):
    x, y = -20, 134; z, _ = g(x, y); B.box(x, y, z, 12, 3, 2.2, "#efe1c2"); B.roof(x, y, z + 2.2, 12, 3, 1, "#b5502c"); [(B.box(x + dx, y, z + 2, 1.1, 1.1, h, "#5b5348"), B.roof(x + dx, y, z + 2 + h, 1.1, 1.1, 2.4, "#33403c")) for dx, h in ((-1.4, 4.4), (.6, 4.4), (4, 3))]; [B.box(-34 + i * 3.4, 72, -.6, 1, 1.4, 1.5, "#c9b48c") for i in range(11)]; B.box(-17, 72, .9, 38, 1.3, .4, "#d9c69e")
def roads(B, r, g):
    v, f = [], [] # 一条弯弯的高速路，压在地面上
    for i in range(121): x = -60 + i; y = 60 + 6 * math.sin(x / 15.3); t = math.atan(6 / 15.3 * math.cos(x / 15.3)); [v.append((x - math.sin(t) * w, y + math.cos(t) * w, .42 + max(0, *(g(x + dx, y + dy)[0] for dx in (-1, 0, 1) for dy in (-1, 0, 1))))) for w in (-.8, .8)]
    for i in range(120): f.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
    add("road", v, f, mat("#a9adac"))
    x, y = 24, 158; B.box(x, y, 0, 3, 3, 17, "#8a5a48"); B.roof(x, y, 17, 3, 3, 4, "#c98a4a"); B.box(x, y, 20.6, .2, .2, 3, "#e0c088"); B.box(x + 8, y - 2, 0, 3.2, 3.2, 14, "#5c7f9c"); turned(x - 8, y, 0, [(1.7, 0), (1.7, 16), (0, 16.2)], mat("#7fa2bc", .25))
def rio(B, r, g):
    turned(-26, 134, -1, [(7, 0), (6.6, 4), (5.4, 9), (3.4, 13), (1.4, 15), (0, 15.4)], mat("#6d6a58", bump=.8, scale=.6)); turned(-13, 130, -1, [(5, 0), (4.4, 3), (2.6, 5.6), (0, 6.4)], mat("#5a7a46", bump=.8, scale=.6)); x, y = 34, 172; turned(x, y, -1, [(17, 0), (12, 7), (6, 15), (2.4, 21), (0, 22)], mat("#4c7a3e", bump=.8, scale=.5)); B.box(x, y, 20.6, .9, .7, 1, "#e6e6e0"); B.box(x, y, 21.6, .55, .45, 2.3, "#f2f2ec"); B.box(x, y, 23, 3, .4, .42, "#f2f2ec"); B.box(x, y, 23.8, .36, .36, .5, "#f2f2ec")
def iceland(B, r, g):
    peak(46, 230, -2, 62, 8, 32, 17, "#5e6475"); [turned(16 + r.uniform(-3, 8), 74 + r.uniform(-10, 14), 0, [(r.uniform(.4, .9), .1), (.2, .8), (0, .9)], mat("#8fd0d8", emit=.1)) for _ in range(5)]
    x, y = -20, 126; B.box(x, y, 0, .6, .6, 2.6, "#f0d23c"); B.box(x, y, 2.6, .75, .75, .4, "#d0402c")
def petronas(B, r, g):
    m = mat("#b9c9d2", .25, metal=.5)
    for x in (22, 28): turned(x, 160, 0, [(1.9, 0), (1.9, 11), (1.6, 11), (1.6, 15), (1.25, 15), (1.25, 18), (.8, 18), (.8, 20), (.35, 20.6), (.1, 24.5), (0, 24.6)], m, 16)
    B.box(25, 160, 8.6, 5, .7, .8, "#dfe6e8"); turned(12, 166, 0, [(.45, 0), (.35, 15), (1.5, 15.6), (1.5, 17), (.3, 18), (.05, 23)], mat("#e3e5e2"))
def valley(B, r, g): turned(-34, 150, 6, [(3, 0), (1.2, 1), (1, 6), (0, 6.2)], mat("#f0ede4"))
def bhutan(B, r, g):
    x, y = -21, 118; z, _ = g(x, y); z = max(z, 1); B.box(x, y, z - 2, 6.4, 4, 5, "#f6f1e6", .2, .93); B.box(x, y, z + 2.2, 6.1, 3.8, .5, "#8c3a24", .2); B.box(x, y, z + 3, 7.4, 5, .3, "#c9922e", .2); B.box(x, y, z + 3.3, 2.6, 2.2, 2, "#f6f1e6", .2, .94); B.box(x, y, z + 5.3, 3.9, 3.4, .28, "#c9922e", .2); B.roof(x, y, z + 5.6, 1.3, 1.2, 1.3, "#e6bc46", .2)
    for i in range(14): px, py = r.uniform(-14, 14), r.uniform(56, 98); q, w = g(px, py); (w < .02 and abs(px) > 4) and (B.box(px, py, q, 1.2, 1.5, .9, "#f4eedd", i), B.roof(px, py, q + .9, 1.7, 2, .5, "#7d4a30", i))
def bologna(B, r, g): B.box(-17, 134, 0, 1.5, 1.5, 13, "#b06a42", .1); B.box(-17, 134, 13, 1.7, 1.7, .6, "#c98a5a", .1); B.box(-14.4, 135, 0, 1.7, 1.7, 7, "#a8623c", -.1); turned(-27, 140, 0, [(3.4, 0), (3.4, 4), (3, 4.6), (1.7, 6.6), (0, 7.4)], mat("#c06a40"))
def budapest(B, r, g):
    x, y = -20, 82; B.box(x, y, 0, 15, 3.4, 2.6, "#efe6d2"); [B.roof(x - 7 + i * 1, y - 1.6, 2.6, .45, .45, 1.7, "#e6dabf") for i in range(15)]; B.box(x, y, 2.6, 13, 2.4, .7, "#8c4a34"); turned(x, y, 2.4, [(2, 0), (2, 2), (1.9, 2.6), (1.2, 4), (.3, 4.9), (.1, 7.4), (0, 7.5)], mat("#9a4a34")); [B.box(26 + dx, 67, -.5, 1.4, 1.4, 5, "#d6c8a8") for dx in (-6, 6)]; B.box(26, 67, 1.2, 26, 1.1, .3, "#b9bab2")
def paris(B, r, g):
    m = mat("#8a6a4c"); x, y = -17, 138; [rod(x + sx * 1.9, y + sy * 1.9, 0, .5, 4.6, m, .34, 4, (sy * .3, -sx * .3, 0)) for sx in (-1, 1) for sy in (-1, 1)]; B.box(x, y, 3.6, 3.9, 3.9, .4, "#9a7a58"); rod(x, y, 3.8, 1.75, 5.4, m, .8, 4, (0, 0, .785)); B.box(x, y, 8.4, 1.9, 1.9, .36, "#9a7a58"); rod(x, y, 8.6, .72, 9, m, .12, 4, (0, 0, .785)); B.box(4, 152, 0, 3.4, 2, 1.4, "#eadfca"); B.box(4, 152, 2.4, 3.4, 2, 1.5, "#eadfca"); turned(20, 160, 2, [(3, 0), (2.8, 2), (1.9, 4), (0, 5.2)], mat("#f4f0e6"))
def rhine(B, r, g): turned(-20, 136, 0, [(.8, 0), (.5, 12), (.5, 12.2), (2, 13.4), (2, 14.4), (.5, 15.2), (.35, 17), (.05, 21)], mat("#e4e6e4")); [B.box(24 + dx, 68, -.5, .7, 1, 9, "#d9dedd") for dx in (-7, 7)]; B.box(24, 68, 1.4, 34, 1.2, .35, "#c9cecc")
def newyork(B, r, g):
    x, y = -22, 156; B.box(x, y, 0, 4.4, 3.6, 13, "#cfc3ae"); B.box(x, y, 13, 3.2, 2.8, 6, "#d8cdb8"); B.box(x, y, 19, 1.8, 1.8, 3, "#e0d6c2"); rod(x, y, 22, .3, 6, mat("#cfd4d4"), .05, 8); x += 13; B.box(x, y + 3, 0, 3, 3, 15, "#b9b9b4"); turned(x, y + 3, 15, [(1.5, 0), (1.2, 2), (.7, 4), (.15, 6), (.03, 9)], mat("#dfe5e8", .2, metal=.6)); B.box(-52, y - 2, 0, 3.6, 3.6, 25, "#6f94b0", .4, .55); rod(-52, y - 2, 25, .2, 5, mat("#dfe5e8"), .03, 8); [B.box(x, 116, -.5, 1.2, 1.4, 8.5, "#a5937c") for x in (24, 44)]; B.box(34, 116, 2.6, 44, 1.4, .4, "#8a8f91")
def azores(B, r, g): turned(-46, 210, -1, [(40, 0), (24, 12), (12, 22), (7, 26), (6, 24)], mat("#4d8a44", bump=.8, scale=.3)); [turned(-12 + i * 5, 88 - abs(i - 2) * 2, -.6, [(1.2, 0), (.9, 1.6), (0, 2.4)], mat("#565450")) for i in range(5)]
def icy(B, r, g):
    turned(-54, 330, -2, [(90, 0), (58, 18), (30, 36), (12, 47), (8, 47)], mat("#eef4fa")); m = mat("#a9d0e8", .3)
    for i in range(26): x, y = r.choice((-1, 1)) * r.uniform(14, 60), r.uniform(26, 130); q = r.uniform(.7, 2.6); B.box(x, y, -.2, q, q * r.uniform(.6, 1.4), q * r.uniform(.4, 1), "#d3e6f4", r.uniform(0, 3), .6)
def table(B, r, g): turned(34, 196, -1, [(18, 0), (11, 9), (5, 17), (3, 21), (0, 22)], mat("#7a7f58", bump=.8, scale=.4)); turned(-34, 118, 0, [(3.6, 0), (4, 1.4), (3.4, 2), (2.6, 2.1)], mat("#f2f4f4"))
def kyiv(B, r, g):
    x, y = -17, 128; z = 1; B.box(x, y, 0, 5, 5, 3.6, "#f6f4ec"); gold = mat("#e3b338", .25, metal=.7)
    for dx, dy, q in ((0, 0, 1.5), (-1.9, -1.9, .9), (1.9, -1.9, .9), (-1.9, 1.9, .9), (1.9, 1.9, .9)): turned(x + dx, y + dy, 3.6, [(q * .7, 0), (q * .7, q * 1.2)], mat("#f6f4ec")); turned(x + dx, y + dy, 3.6 + q * 1.2, [(q * .75, 0), (q, q * .5), (q * .8, q * 1.1), (q * .2, q * 1.7), (.05, q * 2.5), (0, q * 2.5)], gold)
    B.box(x + 7, y + 2, 0, 1.4, 1.4, 8, "#f6f4ec"); turned(x + 7, y + 2, 8, [(.9, 0), (1, .6), (.2, 1.8), (0, 2.4)], gold)
def beijing(B, r, g):
    for i in range(60): # 山脊上的长城
        x = -80 + i * 2.6; y = 150 + 10 * math.sin(i / 5.5); z = g(x, y)[0]; B.box(x, y, z - 1, 2.8, 1, 2.2, "#c2a878", math.cos(i / 5.5) * .5); (i % 6 == 0) and B.box(x, y, z - 1, 1.7, 1.7, 3.8, "#cbb284")
    x, y = 26, 150; B.box(x - 2.4, y, 0, 2.6, 3, 13, "#6d8496", 0, .85); B.box(x + 2.8, y, 0, 2.6, 3, 11, "#6d8496", 0, .85); B.box(x + .2, y, 11, 8, 3, 2.8, "#6d8496"); turned(10, 154, 0, [(3.2, 0), (3.2, .5), (2.2, .5), (2.1, 2), (3, 2.1), (1.6, 3.2), (1.6, 3.9), (2.2, 4), (1, 5.2), (0, 6)], mat("#2f5f9c"))
def sydney(B, r, g):
    m = mat("#f6f3ea", .4); x, y = -21, 116; B.box(x, y, -.4, 9, 6, 1.4, "#c8a888")
    for i, q in enumerate((3, 2.4, 1.7)):
        for sx in (-1.5, 1.5): o = turned(x - 2.6 + i * 2.4, y + sx, .8, [(0, q * 1.5), (q * .35, q * 1.1), (q * .55, q * .6), (q * .6, 0)], m); o.scale = (1, .55, 1); o.rotation_euler[1] = -.35
    m2 = mat("#5e6a70"); bx, by = 26, 118; n = 30
    for k in range(n): t = -1 + 2 * k / (n - 1); B.box(bx + t * 12, by, 6.4 * (1 - t * t) + 1.2, 1.1, 1, .6, "#5e6a70"); B.box(bx + t * 12, by, 2.4, .14, .14, max(.1, 6.4 * (1 - t * t) - 1.2), "#5e6a70")
    B.box(bx, by, 2, 40, 1.3, .35, "#6d787c"); [B.box(bx + dx, by, -.5, 1.8, 2, 5.6, "#d6c8a6") for dx in (-13, 13)]; turned(-30, 158, 0, [(.7, 0), (.5, 15), (2, 16), (2, 17.6), (.5, 18.4), (.1, 22)], mat("#d8b455"))
def madrid(B, r, g): [B.box(26 + i * 4.4, 162, 0, 2.6, 2.6, h, c) for i, (h, c) in enumerate(((17, "#9fb4c2"), (18, "#7f97a8"), (16, "#b9c4c8"), (17.4, "#8fa8b8")))]
def beach(B, r, g):
    for i in range(60): x, y = r.uniform(-46, 46), 96 + r.uniform(0, 4) + 6 * math.sin(0); (abs(x) > 3) and B.box(x, y + 6 * math.sin(x / 26), .4, .7, .7, .1, r.choice(["#e2542a", "#f0c23a", "#f4f2ea", "#2f86b8"]), r.uniform(0, 3), .3)
    for i in range(7): x, y = r.uniform(-34, 34), r.uniform(48, 84); B.box(x, y, -.1, .7, 1.8, .3, "#f6f5f0", r.uniform(-.5, .5)); B.box(x, y, .2, .06, .9, 1.9, "#f6f5f0", r.uniform(-.5, .5), .2)
def warsaw(B, r, g): x, y = -14, 146; B.box(x, y, 0, 7, 5, 4, "#cdb58e"); B.box(x, y, 4, 3.6, 3.6, 9, "#d6c09a"); B.box(x, y, 13, 2.6, 2.6, 2.6, "#d6c09a"); B.roof(x, y, 15.6, 1.8, 1.8, 2, "#b59c74"); rod(x, y, 17, .25, 5, mat("#8a7a5c"), .03, 8); [B.roof(x + sx * 3, y + sy * 2, 4, .8, .8, 1.4, "#b59c74") for sx in (-1, 1) for sy in (-1, 1)]
LAND = dict(tokyo=tokyo, london=london, snow=snow, prague=prague, roads=roads, rio=rio, iceland=iceland, petronas=petronas, valley=valley, bhutan=bhutan, bologna=bologna, budapest=budapest, paris=paris, rhine=rhine, newyork=newyork, azores=azores, ice=icy, table=table, kyiv=kyiv, beijing=beijing, sydney=sydney, madrid=madrid, beach=beach, warsaw=warsaw)
def jet(x, y, z, q, turn, gear=True):
    """自己画的双发客机：白机身，尾翼半蓝半橙，正好是机长和副机长的颜色"""
    e = bpy.data.objects.new("jet", None); bpy.context.scene.collection.objects.link(e); w = mat("#f7f6f1", .28); blue, org, dark, grey, eng = mat("#1f4bc4", .35), mat("#ee6a1a", .35), mat("#1c2a33", .2), mat("#c3cacc", .4), mat("#2b55cc", .3)
    def put(o): o.parent = e; return o
    def lathe(prof, m, cx=0, cz=0, seg=40):
        v = [(cx + r * math.cos(2 * math.pi * k / seg), py, cz + r * math.sin(2 * math.pi * k / seg) * (1 if py < 3 else 1)) for py, r in prof for k in range(seg)]; f = [(a * seg + k, a * seg + (k + 1) % seg, (a + 1) * seg + (k + 1) % seg, (a + 1) * seg + k) for a in range(len(prof) - 1) for k in range(seg)]; return put(add("b", v, f, m))
    def slab(pts, t, m): # 一片翼：四个角（x, y, z），厚 t，方向 up
        n = len(pts); v = [(px, py, pz - t / 2) for px, py, pz in pts] + [(px, py, pz + t / 2) for px, py, pz in pts]; f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]; o = put(add("w", v, f, m, flat=True)); return o
    lathe([(-7.6, 0), (-7.5, .22), (-7.2, .48), (-6.7, .74), (-6, .94), (-5, 1.05), (4, 1.05), (5.4, .92), (6.8, .6), (8, .28), (8.4, .12), (8.45, 0)], w)
    hull = [(-7.6, 0), (-7.5, .22), (-7.2, .48), (-6.7, .74), (-6, .94), (-5, 1.05), (4, 1.05), (5.4, .92), (6.8, .6), (8, .28), (8.4, .12)]
    def wide(py): return next(r0 + (r1 - r0) * (py - y0) / (y1 - y0) for (y0, r0), (y1, r1) in zip(hull, hull[1:]) if y0 <= py <= y1)
    def skin(side, y0, y1, a0, a1, m, k=1.01, ny=2, lean=0): # 贴着机身的一块漆：前后从 y0 到 y1；角度 0 在正侧面，往上为正；lean 让上沿往后斜
        na = 8; v = []; f = []
        for i in range(ny + 1):
            for t in range(na + 1): u = t / na; yy = y0 + (y1 - y0) * i / ny + lean * u; a = a0 + (a1 - a0) * u; r = wide(yy) * k; v.append((side * r * math.cos(a), yy, r * math.sin(a)))
        for i in range(ny):
            for t in range(na): c = i * (na + 1) + t; q4 = (c, c + na + 1, c + na + 2, c + 1); f.append(q4 if side > 0 else q4[::-1])
        return put(add("s", v, f, m))
    for s0 in (-1, 1):
        slab([(s0 * .8, -1.6, -.45), (s0 * 7.6, 2.6, .35), (s0 * 7.6, 3.5, .35), (s0 * .8, 1.6, -.45)][:: s0], .2, w); slab([(s0 * 7.6, 2.6, .35), (s0 * 8, 3.3, 1.3), (s0 * 8, 3.9, 1.3), (s0 * 7.6, 3.5, .35)][:: s0], .12, blue if s0 > 0 else org); slab([(s0 * .3, 6.2, .3), (s0 * 2.9, 7.7, .5), (s0 * 2.9, 8.3, .5), (s0 * .3, 7.8, .3)][:: s0], .13, w)
        lathe([(-1.7, .5), (-1.75, .56), (-1.4, .62), (-.4, .6), (.6, .42), (.7, 0)], eng if s0 > 0 else org, s0 * 2.7, -1.02, 28); lathe([(-1.5, 0), (-1.5, .5)], dark, s0 * 2.7, -1.02, 28); lathe([(-1.9, 0), (-1.55, .14), (-1.5, .16)], grey, s0 * 2.7, -1.02, 16); slab([(s0 * 2.62, -1, -.42), (s0 * 2.78, -1, -.42), (s0 * 2.78, .9, -.1), (s0 * 2.62, .9, -.1)][:: s0], .4, w)
        own = blue if s0 > 0 else org
        for i in range(17): yy = -4.7 + i * .52; skin(s0, yy, yy + .23, .13, .45, dark)
        for yy in (-5.75, 4.4): skin(s0, yy, yy + .5, -.4, .62, grey, 1.004); skin(s0, yy + .045, yy + .455, -.35, .57, w, 1.008) # 舱门
        for t in range(3): skin(s0, 4.95 + t * .62, 5.25 + t * .62 + (.5 if t == 2 else 0), -1.5, 1.5, own, 1.03, 10, .9) # 机尾斜色带，接到尾翼
        skin(s0, -6.2, 3.6, -.40, -.32, own, 1.006, 40)
        skin(s0, -7.02, -6.62, .93, 1.5, dark, 1.012, 6, .16); skin(s0, -6.86, -6.34, .44, .86, dark, 1.012, 6, .16) # 驾驶舱风挡
        if gear: [lathe([(-.05 + dy, 0), (-.05 + dy, .36), (.2 + dy, .36), (.2 + dy, 0)], dark, s0 * 1.15, -1.75, 20) for dy in (1,)]; slab([(s0 * 1.1, 1, -1.35), (s0 * 1.2, 1, -1.35), (s0 * 1.2, 1.15, -1.35), (s0 * 1.1, 1.15, -1.35)][:: s0], 1, grey)
        v = [(s0 * .0, 5.2, .85), (0, 7.5, 3.6), (0, 8.5, 3.6), (0, 7.9, .5)]; o = put(add("t", [(vx + s0 * .11 * (1 if k in (0, 3) else .6), vy, vz) for k, (vx, vy, vz) in enumerate(v)], [(0, 1, 2, 3) if s0 > 0 else (3, 2, 1, 0)], blue if s0 > 0 else org, flat=True))
    put(add("t2", [(-.11, 5.2, .85), (.11, 5.2, .85), (.066, 7.5, 3.6), (-.066, 7.5, 3.6), (-.066, 8.5, 3.6), (.066, 8.5, 3.6), (.11, 7.9, .5), (-.11, 7.9, .5)], [(0, 1, 2, 3), (3, 2, 5, 4), (4, 5, 6, 7)], w, flat=True))
    if gear: slab([(-.05, -5.3, -1.3), (.05, -5.3, -1.3), (.05, -5.2, -1.3), (-.05, -5.2, -1.3)], .9, grey); [lathe([(-5.4, 0), (-5.4, .28), (-5.22, .28), (-5.22, 0)], dark, sx, -1.8, 18) for sx in (-.14, .14)]
    e.location = (x, y, z); e.scale = (q, q, q); e.rotation_euler = (0, 0, turn); return e
def arrived(path, side=-1): # 落地以后，站在跑道边看自己的飞机
    s = bpy.context.scene; e = jet(0, RY + 9.4, .42 + 2.06 * .42, .42, .62 * -side); c = bpy.data.cameras.new("c"); c.lens_unit = "FOV"; c.angle = math.radians(46); c.clip_end = 2000; o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = (4.4 * -side, RY - 3.2, 2.7); o.rotation_euler = (math.pi / 2 + .05, 0, .36 * -side); s.camera = o; s.render.resolution_x, s.render.resolution_y = round(W * .75), round(W * .75); s.render.filepath = path; bpy.ops.render.render(write_still=True); s.render.resolution_x, s.render.resolution_y = W, H; bpy.data.objects.remove(o); [bpy.data.objects.remove(x) for x in list(e.children) + [e]]
def shoot(path, k, side=-1):
    if k == 7: return arrived(path, side)
    s = bpy.context.scene; t = k / 6; y = -14 + 103 * (t ** .92); z = 17 * (1 - t) ** 1.12 + 1.35; c = bpy.data.cameras.new("c"); c.lens_unit = "FOV"; c.angle = math.radians(62); c.clip_end = 2000; o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = (0, y, z); dist = RY + 8 - y; pitch = math.atan2(z - .4, dist); o.rotation_euler = (math.pi / 2 - pitch * .62 - .015, 0, 0); s.camera = o; s.render.filepath = path; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
os.makedirs(OUT, exist_ok=True)
for code in WHO or A:
    build(code)
    for k in STAGES: shoot(os.path.join(OUT, f"{code.lower()}-{k}.png"), k, 1 if code in ("CPT", "MAD") else -1)
    print("ok", code, flush=True)
