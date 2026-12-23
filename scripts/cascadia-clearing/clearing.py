"""卡斯卡迪亚林间空地：从树冠上方往下看的营地（Blender Python，pip install bpy）。
用法：python clearing.py <tall|wide> <dawn|day|dusk|night> <输出.png> [清晰度倍数] [采样数]
中间留空给玩家拼地；四边是真的立体松树、石头、溪流，影子随时辰转向。"""
import bpy, math, sys, numpy as np
from mathutils import Vector, noise as mn

shape, mood, out = sys.argv[1:4]
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
samples = int(sys.argv[5]) if len(sys.argv) > 5 else 48
R = np.random.RandomState(11)
W, H, PX = (19.2, 12.0, 1800) if shape == "wide" else (9.2, 19.6, 940)

# 日光方向（方位角、仰角）、颜色、强度；天光颜色、强度
MOOD = {
    "dawn":  dict(az=28,  el=24, sun="#ffc79a", e=5, sky="#a9bfda", s=.95),
    "day":   dict(az=62,  el=56, sun="#fff1d6", e=4.3, sky="#b9d3e6", s=.8),
    "dusk":  dict(az=158, el=20, sun="#ffb068", e=6.5, sky="#b7a6cc", s=.95),
    "night": dict(az=128, el=48, sun="#9dbdff", e=1.9, sky="#5874b4", s=.62),
}[mood]

def lin(h):
    h = h.lstrip("#"); v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; col = bpy.context.collection
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = samples; sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .04; sc.cycles.max_bounces = 3; sc.cycles.diffuse_bounces = 2
sc.render.resolution_x = int(PX * scale); sc.render.resolution_y = int(PX * scale * H / W)
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
sc.view_settings.view_transform = "AgX"; sc.view_settings.exposure = {"dawn": .35, "day": .1, "dusk": .75, "night": .7}[mood]
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
b = w.node_tree.nodes["Background"]; b.inputs[0].default_value = (*lin(MOOD["sky"]), 1); b.inputs[1].default_value = MOOD["s"]
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); CZ = 21
co.location = (0, 0, CZ); cam.sensor_fit = "HORIZONTAL"; cam.sensor_width = 36; cam.lens = 36 * CZ / W; col.objects.link(co); sc.camera = co
sun = bpy.data.lights.new("s", "SUN"); sun.energy = MOOD["e"]; sun.color = lin(MOOD["sun"]); sun.angle = math.radians(2.2)
so = bpy.data.objects.new("s", sun); az, el = math.radians(MOOD["az"]), math.radians(MOOD["el"])
so.rotation_euler = (-Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))).to_track_quat("-Z", "Y").to_euler(); col.objects.link(so)

def mat(name, stops, sc_=6, rough=.9, vary=0.0, bump=.3, spec=.15, coat=0):
    """程序材质：噪声取色 + 凹凸；vary 让每个实例的明暗略有不同"""
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    p.inputs["Roughness"].default_value = rough; p.inputs["Specular IOR Level"].default_value = spec; p.inputs["Coat Weight"].default_value = coat
    g = N.new("ShaderNodeNewGeometry"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = sc_; n.inputs["Detail"].default_value = 8; n.inputs["Roughness"].default_value = .68
    L.new(g.outputs["Position"], n.inputs["Vector"])
    r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for i, (pos, c) in enumerate(stops): e[i].position = pos; e[i].color = (*lin(c), 1)
    L.new(n.outputs[0], r.inputs[0]); last = r.outputs[0]
    if vary:
        o = N.new("ShaderNodeObjectInfo"); h = N.new("ShaderNodeHueSaturation"); mp = N.new("ShaderNodeMapRange")
        mp.inputs["To Min"].default_value = 1 - vary; mp.inputs["To Max"].default_value = 1 + vary
        L.new(o.outputs["Random"], mp.inputs["Value"]); L.new(mp.outputs[0], h.inputs["Value"]); L.new(last, h.inputs["Color"]); last = h.outputs[0]
    L.new(last, p.inputs["Base Color"])
    if bump:
        f = N.new("ShaderNodeTexNoise"); f.inputs["Scale"].default_value = sc_ * 6; f.inputs["Detail"].default_value = 6; L.new(g.outputs["Position"], f.inputs["Vector"])
        q = N.new("ShaderNodeBump"); q.inputs["Strength"].default_value = bump; q.inputs["Distance"].default_value = .05; L.new(f.outputs[0], q.inputs["Height"]); L.new(q.outputs[0], p.inputs["Normal"])
    return m

M_GROUND = mat("ground", [(.28, "#46502f"), (.45, "#5d6540"), (.6, "#737650"), (.78, "#8a855c")], .7, .95, 0, .5)
M_PINE = mat("pine", [(.3, "#1d4030"), (.55, "#2f5c40"), (.8, "#4a7a4c")], 3, .85, .28, .5)
M_TRUNK = mat("trunk", [(.3, "#4a3323"), (.7, "#7a573a")], 8)
M_ROCK = mat("rock", [(.3, "#5d6264"), (.55, "#83878400"[:7]), (.75, "#a3a598")], 2.2, .85, .15, .6)
M_MOSS = mat("moss", [(.3, "#3c5429"), (.6, "#62773a"), (.8, "#8b944c")], 4, .95, .25, .6)
M_WATER = mat("water", [(.3, "#173f48"), (.6, "#2f6669"), (.85, "#7fa9a0")], 1.3, .12, 0, .12, .6)
M_SAND = mat("sand", [(.3, "#8a7d60"), (.7, "#b8a883")], 5, .95)

def mesh(name, v, f, m, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, x)) for x in v], [], f); me.materials.append(m)
    if smooth: me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return me
def put(me, x, y, z=0, s=1, rz=0, rx=0, ry=0):
    o = bpy.data.objects.new(me.name, me); o.location = (x, y, z); o.scale = (s, s, s) if np.isscalar(s) else s; o.rotation_euler = (rx, ry, rz); col.objects.link(o); return o

def pine(seed):
    r = np.random.RandomState(seed); v, f = [], []; tiers = 9; n = 26
    for t in range(tiers):
        k = t / (tiers - 1); z = .32 + 2.25 * k ** .93; rad = .92 * (1 - k) ** .82 + .07; top = z + .5 * (1 - k * .5)
        base = len(v); v.append((0, 0, top)); rot = r.uniform(0, 6.28)
        for i in range(n):
            a = rot + i / n * 2 * math.pi + r.uniform(-.05, .05); q = rad * (1.0 if i % 2 == 0 else .56) * r.uniform(.84, 1.1)
            v.append((q * math.cos(a), q * math.sin(a), z - (.13 if i % 2 == 0 else -.02) + r.uniform(-.03, .03)))
        for i in range(n): f.append((base, base + 1 + i, base + 1 + (i + 1) % n))
    return mesh("pine", v, f, M_PINE)
PINES = [pine(i) for i in range(5)]

def rock(seed, m):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); off = Vector((seed * 7.3, seed * 3.1, 0))
    for p in bm.verts: p.co *= 1 + .38 * mn.noise(p.co * 1.1 + off) + .1 * mn.noise(p.co * 3.2 + off)
    for p in bm.verts: p.co.z *= .62
    me = bpy.data.meshes.new("rock"); bm.to_mesh(me); bm.free(); me.materials.append(m); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); return me
ROCKS = [rock(i, M_ROCK) for i in range(5)]; MOSSY = [rock(i + 9, M_MOSS) for i in range(4)]

def tuft(seed, m, n=16, L=.34):
    r = np.random.RandomState(seed); v, f = [], []
    for _ in range(n):
        a = r.uniform(0, 6.28); l = L * r.uniform(.5, 1); c, s = math.cos(a), math.sin(a); wd = .02; b = len(v)
        v += [(-s * wd, c * wd, 0), (s * wd, -c * wd, 0), (c * l * .5 + s * wd * .7, s * l * .5 - c * wd * .7, l * .75), (c * l * .5 - s * wd * .7, s * l * .5 + c * wd * .7, l * .75), (c * l, s * l, l * .8)]
        f += [(b, b + 1, b + 2, b + 3), (b + 3, b + 2, b + 4)]
    return mesh("tuft", v, f, m)
M_GRASS = mat("grass", [(.3, "#5b6a3c"), (.7, "#8a8c57")], .8, .9, .16, 0)
M_FERN = mat("fern", [(.3, "#3b5a35"), (.7, "#64804a")], 3, .9, .22, 0)
TUFTS = [tuft(i, M_GRASS) for i in range(4)]; FERNS = [tuft(20 + i, M_FERN, 46, .3) for i in range(3)]
def turf(spots):
    """贴地的短草，密密铺满空地；合成一整张网格，比几千个互相重叠的小块渲染快得多"""
    n = 170; sp = np.repeat(np.array(spots), n, 0); k = len(sp); sz = sp[:, 3]
    a, l = R.uniform(0, 6.28, k), R.uniform(.05, .12, k) * sz; x, y = sp[:, 0] + R.normal(0, .3, k) * sz, sp[:, 1] + R.normal(0, .3, k) * sz; c, s_ = np.cos(a), np.sin(a); w_ = .009 * sz
    v = np.stack([np.stack([x - s_ * w_, y + c * w_, sp[:, 2]], 1), np.stack([x + s_ * w_, y - c * w_, sp[:, 2]], 1), np.stack([x + c * l, y + s_ * l, sp[:, 2] + l * .9], 1)], 1).reshape(-1, 3).astype(np.float32)
    me = bpy.data.meshes.new("turf"); me.vertices.add(k * 3); me.vertices.foreach_set("co", v.ravel()); me.loops.add(k * 3); me.loops.foreach_set("vertex_index", np.arange(k * 3, dtype=np.int32))
    me.polygons.add(k); me.polygons.foreach_set("loop_start", np.arange(0, k * 3, 3, dtype=np.int32)); me.update(); me.validate(); me.materials.append(M_GRASS); return me

# 溪流：斜着穿过一个角
def stream(x):  # 返回溪流中线 y
    if shape == "wide": return -H / 2 + 1.0 + .34 * (x - 3.2) ** 1.0 * .62 + .32 * math.sin(x * .9)
    return H / 2 - 3.5 + .75 * (x + 1) + .3 * math.sin(x * 1.5)
def dstream(x, y):
    if shape == "wide" and x < 2.0: return 9
    if shape == "tall" and x > 9: return 9
    return abs(y - stream(x)) * .86
SW = .78 if shape == "wide" else .6
def edge(x, y):
    """离画面边缘多近：0 在中间空地，1 在最外圈"""
    ax, ay = abs(x) / (W / 2), abs(y) / (H / 2); p = 5
    return (ax ** p + ay ** p) ** (1 / p) + .05 * mn.noise(Vector((x * .7, y * .7, 3)))

# 地面
G = 260; gx, gy = np.linspace(-W * .75, W * .75, G), np.linspace(-H * .75, H * .75, G); v, f = [], []
for y in gy:
    for x in gx:
        e = edge(x, y); z = .1 * mn.noise(Vector((x * .5, y * .5, 0))) + .03 * mn.noise(Vector((x * 2.6, y * 2.6, 5))) + max(0, e - .8) * .9
        d = dstream(x, y); z -= .55 * math.exp(-(d / (SW * .75)) ** 2)
        v.append((x, y, z))
for j in range(G - 1):
    for i in range(G - 1): a = j * G + i; f.append((a, a + 1, a + G + 1, a + G))
put(mesh("ground", v, f, M_GROUND, True), 0, 0)
put(mesh("water", [(-W, -H, -.2), (W, -H, -.2), (W, H, -.2), (-W, H, -.2)], [(0, 1, 2, 3)], M_WATER), 0, 0)

def zat(x, y): return max(0, edge(x, y) - .8) * .9 + .1 * mn.noise(Vector((x * .5, y * .5, 0)))
# 营火占一个角
camp = (-W / 2 + 2.5, -H / 2 + 1.95) if shape == "wide" else (W / 2 - 1.0, -H / 2 + 8.5)
def near_camp(x, y, r): return math.hypot(x - camp[0], y - camp[1]) < r

T = .8 if shape == "wide" else .62  # 树的大小
pts = []
def far(x, y, r): return all(math.hypot(x - a, y - b_) > (r + c) * .74 for a, b_, c in pts)
IN = .87 if shape == "wide" else .9
for _ in range(9000):
    x, y = R.uniform(-W * .62, W * .62), R.uniform(-H * .6, H * .6); e = edge(x, y)
    if e < IN or dstream(x, y) < SW * 1.25 or near_camp(x, y, 1.5 if shape == "wide" else 1.05): continue
    s = T * R.uniform(.7, 1.0) * (1 + min(.45, (e - IN) * 1.8)); 
    if not far(x, y, s * .92): continue
    pts.append((x, y, s * .92)); put(PINES[R.randint(5)], x, y, zat(x, y) - .1, s, R.uniform(0, 6.28), R.uniform(-.05, .05), R.uniform(-.05, .05))
for _ in range(1700):
    x, y = R.uniform(-W * .55, W * .55), R.uniform(-H * .55, H * .55); e = edge(x, y); d = dstream(x, y)
    if d < SW * 1.15 and d > SW * .5 and R.rand() < .8: put(ROCKS[R.randint(5)], x, y, -.12, R.uniform(.06, .24), R.uniform(0, 6)); continue
    if d < SW or near_camp(x, y, .8): continue
    if e > .76 and R.rand() < .1: put((ROCKS + MOSSY)[R.randint(9)], x, y, zat(x, y), R.uniform(.1, .34), R.uniform(0, 6))
    elif e > .8: put(FERNS[R.randint(3)], x, y, zat(x, y), R.uniform(.6, 1.25), R.uniform(0, 6))
    elif e > .5 and R.rand() < .3: put(TUFTS[R.randint(4)], x, y, zat(x, y), R.uniform(.25, .5), R.uniform(0, 6))
lawn = []
for _ in range(5200):
    x, y = R.uniform(-W * .55, W * .55), R.uniform(-H * .55, H * .55)
    if dstream(x, y) > SW * 1.1 and not near_camp(x, y, .7): lawn.append((x, y, zat(x, y), R.uniform(.7, 1.15)))
put(turf(lawn), 0, 0)

# 营火：一圈石头、几根柴，夜里点着；旁边两截当凳子的原木
TS = .8 if shape == "wide" else .56
fx, fy = camp[0], camp[1]
for i in range(10):
    a = i / 10 * 6.283; put(ROCKS[i % 5], fx + .36 * TS * math.cos(a), fy + .36 * TS * math.sin(a), .05, .1 * TS * 1.15, a)
import bmesh
def log(x, y, L, r, rz, z=.08):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=r, radius2=r * .9, depth=L); me = bpy.data.meshes.new("log"); bm.to_mesh(me); bm.free(); me.materials.append(M_TRUNK)
    put(me, x, y, z, 1, rz, math.pi / 2)
for i in range(4): log(fx, fy, .5 * TS, .045 * TS, i * .8, .1)
log(fx + .1 * TS, fy - .85 * TS, 1.1 * TS, .11 * TS, 1.5); log(fx + .85 * TS, fy + .1 * TS, .95 * TS, .11 * TS, .15)
lit = {"night": 1, "dusk": .55, "dawn": .2, "day": 0}[mood]
if lit:
    d = bpy.data.lights.new("fire", "POINT"); d.energy = 150 * lit * TS; d.color = lin("#ff8a35"); d.shadow_soft_size = .14
    o = bpy.data.objects.new("fire", d); o.location = (fx, fy, .42); col.objects.link(o)
    m = bpy.data.materials.new("ember"); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Emission Color"].default_value = (*lin("#ff9a3c"), 1); p.inputs["Emission Strength"].default_value = 9 * lit
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=.11 * TS); me = bpy.data.meshes.new("ember"); bm.to_mesh(me); bm.free(); me.materials.append(m); put(me, fx, fy, .14)
print("fire", (fx / W + .5), (.5 - fy / H), "trees", len(pts))
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
