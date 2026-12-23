"""Flip 7 的七道灯拱门。python stage.py <tall|wide> <base|1..7|sign> <输出.png> [缩放] [采样]
base 是没开灯的舞台；1..7 只亮第几道门（1 最深、7 最靠近观众）；sign 只亮尽头的 7 字。网页把它们按亮度加在一起。"""
import bpy, sys, math
from mathutils import Vector
kind, lit, out = sys.argv[1:4]
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
spp = int(sys.argv[5]) if len(sys.argv) > 5 else 64
TALL = kind == "tall"
W, H = (900, 1950) if TALL else (1920, 1200)
# 门洞半宽、直边高、拱的高度；相机看向的高度
HW, LEG, RISE = (1.0, 2.35, 1.0) if TALL else (2.35, 1.35, 1.35)
CAM_Z = 1.62 if TALL else 1.22
COL = ["#5fe0cf", "#a6e36a", "#ffd23f", "#ffab2e", "#ff7a2e", "#ff4440", "#ffdf9a"]

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
def mat(name, col, rough=.5, metal=0., emit=0., coat=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(col), 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .12
    if emit:                           # 镜头直接看到的灯泡压低一点，颜色才不会过曝成白的；照到别处的光不变
        t = m.node_tree; lp = t.nodes.new("ShaderNodeLightPath"); mx = t.nodes.new("ShaderNodeMix"); mx.inputs["A"].default_value = emit; mx.inputs["B"].default_value = 1.25
        t.links.new(lp.outputs["Is Camera Ray"], mx.inputs["Factor"]); t.links.new(mx.outputs["Result"], b.inputs["Emission Strength"])
        b.inputs["Emission Color"].default_value = (*lin(col), 1); b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    return m
BASE = lit == "base"
lacquer = [mat("lac%d" % i, c, .34, 0, 0, .7) for i, c in enumerate(["#0f5560", "#12404f"])]
wall = mat("wall", "#0a2a38", .7)
brass = mat("brass", "#d9a13c", .26, 1.)
glass = mat("glass", "#5a4a34", .25, 0, 0, .6)
floor_m = mat("floor", "#0c2f3b", .2, 0, 0, .6)
back_a, back_b = mat("ba", "#14606b", .55), mat("bb", "#0d3f4d", .55)
sign_off = mat("signoff", "#e8c987", .4, .2)

def arch_pts(hw, leg, rise, n=40):
    p = [(-hw, -0.02), (-hw, leg)]
    for i in range(1, n): a = math.pi - math.pi * i / n; p.append((hw * math.cos(a), leg + rise * math.sin(a)))
    return p + [(hw, leg), (hw, -0.02)]
def ring(name, a, b, y0, y1, m, bevel=.012):
    """两条拱线之间的板，从 y0 到 y1 厚"""
    v, f = [], []; n = len(a)
    for y in (y0, y1):
        v += [(x, y, z) for x, z in a] + [(x, y, z) for x, z in b]
    for i in range(n - 1):
        f += [(i, i + 1, n + i + 1, n + i), (2 * n + i, 3 * n + i, 3 * n + i + 1, 2 * n + i + 1), (i, 2 * n + i, 2 * n + i + 1, i + 1), (n + i, n + i + 1, 3 * n + i + 1, 3 * n + i)]
    f += [(0, n, 3 * n, 2 * n), (n - 1, 3 * n - 1, 4 * n - 1, 2 * n - 1)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m)
    bpy.context.view_layer.objects.active = o
    bm = o.modifiers.new("b", "BEVEL"); bm.width = bevel; bm.segments = 3; bm.limit_method = "ANGLE"
    return o
bulb_me = {}
def bulb(x, y, z, r, m):
    if m.name not in bulb_me:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1); o = bpy.context.object
        for p in o.data.polygons: p.use_smooth = True
        o.data.materials.append(m); bulb_me[m.name] = o.data; bpy.data.objects.remove(o)
    o = bpy.data.objects.new("bulb", bulb_me[m.name]); o.location = (x, y, z); o.scale = (r, r, r); sc.collection.objects.link(o)
def along(pts, step):
    d, acc = [], step * .5
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0); t = acc
        while t < L: d.append((x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L)); t += step
        acc = t - L
    return d

GAP = .92; N = 7; T = .2 if TALL else .26
for k in range(1, N + 1):          # 7 最近
    y = (N - k) * GAP
    a, b = arch_pts(HW, LEG, RISE), arch_pts(HW + T, LEG, RISE + T)
    far = arch_pts(HW + 1.6, LEG, RISE + 1.8)
    ring("face", a, b, y, y + .16, lacquer[k % 2])
    ring("wing", b, far, y + .05, y + .1, wall if k == N else lacquer[(k + 1) % 2])
    for off, w in ((-.012, .026), (T - .02, .03)):
        ring("trim", arch_pts(HW + off, LEG, RISE + off), arch_pts(HW + off + w, LEG, RISE + off + w), y - .035, y + .03, brass, .006)
    on = lit == str(k)
    bm = mat("bulb%d" % k, COL[k - 1] if on else "#8a6a3c", .2, 0, 24. if on else 0, .6)
    for x, z in along(arch_pts(HW + T / 2, LEG, RISE + T / 2, 80), .15 if TALL else .2): bulb(x, y - .02, z, .036 if TALL else .05, bm)
# 地面和尽头的放射光板、7 字
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0)); bpy.context.object.data.materials.append(floor_m)
yb = N * GAP + .5
cz = CAM_Z + .12
rays = 28
for i in range(rays):
    a0, a1 = 2 * math.pi * i / rays, 2 * math.pi * (i + 1) / rays
    me = bpy.data.meshes.new("ray"); me.from_pydata([(0, yb, cz), (9 * math.cos(a0), yb, cz + 9 * math.sin(a0)), (9 * math.cos(a1), yb, cz + 9 * math.sin(a1))], [], [(0, 1, 2)])
    o = bpy.data.objects.new("ray", me); me.materials.append((back_a, back_b)[i % 2]); sc.collection.objects.link(o)
# 粗体 7：一笔折线挤出来
s = .62 if TALL else .8
seven = [(-.62, .8), (.62, .8), (.62, .42), (.1, -.85), (-.38, -.85), (.1, .36), (-.62, .36)]
me = bpy.data.meshes.new("7"); n = len(seven)
v = [(x * s, yb - .3, cz + z * s) for x, z in seven] + [(x * s, yb - .12, cz + z * s) for x, z in seven]
me.from_pydata(v, [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]); me.update()
o = bpy.data.objects.new("7", me); sc.collection.objects.link(o)
me.materials.append(mat("signon", "#ffcf4a", .4, 0, 8.) if lit == "sign" else sign_off)
o.modifiers.new("b", "BEVEL").width = .02
bpy.ops.object.select_all(action="DESELECT")
if BASE:
    def area(loc, target, size, power, col):
        l = bpy.data.lights.new("a", "AREA"); l.size = size; l.energy = power; l.color = lin(col); o = bpy.data.objects.new("a", l); o.location = loc; o.visible_glossy = False
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(o)
    area((-3, -4.5, 5), (0, 1, 1.5), 3, 190, "#bfe6ff"); area((3.4, -4, 3), (0, 1.5, 1), 2.5, 110, "#ffcf9a")
    for k in range(6): area((0, k * GAP + .5, LEG + RISE - .1), (0, k * GAP + .5, 0), 1.2, 34, "#8fd8e6")
    area((0, yb - 1.1, .3), (0, yb, cz), 1.4, 26, "#ffd9a0")
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (*lin("#0b3444"), 1); w.node_tree.nodes["Background"].inputs[1].default_value = .35 if BASE else 0

cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
dist = 3.5 if TALL else 4.3
co.location = (0, -dist, CAM_Z); co.rotation_euler = (math.pi / 2, 0, 0)
cam.sensor_fit = "HORIZONTAL"; cam.sensor_width = 36
view_w = 2 * (HW + T + .05)            # 最近一道门刚好贴着画面两边
cam.lens = 36 * dist / view_w
cam.shift_y = (-.09 if TALL else -.03) * H / W
r = sc.render; r.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.cycles.sample_clamp_indirect = 4
r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, int(scale * 100)
sc.view_settings.view_transform = "Standard"; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGB"; r.filepath = out
bpy.ops.render.render(write_still=True)
