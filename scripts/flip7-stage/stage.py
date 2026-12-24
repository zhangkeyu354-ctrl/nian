"""Flip 7 的七道灯拱门。python stage.py <tall|wide> <base|1..7|sign> <输出.png> [缩放] [采样]
环境变量 THEME=vengeance 渲染复仇版：猪血红漆、歪着的拱门、长角带尾巴的 7。
base 是没开灯的舞台；1..7 只亮第几道门（1 最深、7 最靠近观众）；sign 只亮尽头的 7 字。网页把它们按亮度加在一起。"""
import bpy, sys, math, os
from mathutils import Vector
kind, lit, out = sys.argv[1:4]
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
spp = int(sys.argv[5]) if len(sys.argv) > 5 else 64
TALL = kind == "tall"
EVIL = os.environ.get("THEME") == "vengeance"
W, H = (900, 1950) if TALL else (1920, 1200)
# 门洞半宽、直边高、拱的高度；相机看向的高度
HW, LEG, RISE = (1.0, 2.35, 1.0) if TALL else (2.35, 1.35, 1.35)
CAM_Z = 1.62 if TALL else 1.22
COL = ["#5fe0cf", "#a6e36a", "#ffd23f", "#ffab2e", "#ff7a2e", "#ff4440", "#ffdf9a"]
if EVIL: COL = ["#8fe05a", "#d3e04a", "#ffc93c", "#ff962e", "#ff5a2a", "#ff2c48", "#ffb0c8"]
# 复仇版的拱门一道道歪着，单位是度
LEAN = [0, 2.6, -2.2, 3.0, -2.6, 2.0, -1.4, 0] if EVIL else [0] * 8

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
lacquer = [mat("lac%d" % i, c, .34, 0, 0, .7) for i, c in enumerate(["#6b1526", "#33132c"] if EVIL else ["#0f5560", "#12404f"])]
wall = mat("wall", "#240c1c" if EVIL else "#0a2a38", .7)
brass = mat("brass", "#d08a4c" if EVIL else "#d9a13c", .26, 1.)
glass = mat("glass", "#5a4a34", .25, 0, 0, .6)
floor_m = mat("floor", "#2a0c18" if EVIL else "#0c2f3b", .2, 0, 0, .6)
back_a, back_b = mat("ba", "#8c2030" if EVIL else "#14606b", .55), mat("bb", "#4a1226" if EVIL else "#0d3f4d", .55)
sign_off = mat("signoff", "#e8c987", .4, .2)

def arch_pts(hw, leg, rise, n=40):
    p = [(-hw, -0.02), (-hw, leg)]
    for i in range(1, n): a = math.pi - math.pi * i / n; p.append((hw * math.cos(a), leg + rise * math.sin(a)))
    return p + [(hw, leg), (hw, -0.02)]
def lean(p, k):
    """第 k 道门绕着自己的中心歪一点；门脚往地下多伸一截，歪了也不悬空"""
    a = math.radians(LEAN[k]); c, s = math.cos(a), math.sin(a)
    if not a: return p
    p = [(x, -.35 if z < 0 else z) for x, z in p]
    return [(x * c - (z - LEG) * s, LEG + x * s + (z - LEG) * c) for x, z in p]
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
    a, b = lean(arch_pts(HW, LEG, RISE), k), lean(arch_pts(HW + T, LEG, RISE + T), k)
    far = lean(arch_pts(HW + (3 if EVIL else 1.6), LEG, RISE + (3.2 if EVIL else 1.8)), k)
    ring("face", a, b, y, y + .16, lacquer[k % 2])
    ring("wing", b, far, y + .05, y + .1, wall if k == N else lacquer[(k + 1) % 2])
    for off, w in ((-.012, .026), (T - .02, .03)):
        ring("trim", lean(arch_pts(HW + off, LEG, RISE + off), k), lean(arch_pts(HW + off + w, LEG, RISE + off + w), k), y - .035, y + .03, brass, .006)
    on = lit == str(k)
    bm = mat("bulb%d" % k, COL[k - 1] if on else "#8a6a3c", .2, 0, 24. if on else 0, .6)
    for x, z in along(lean(arch_pts(HW + T / 2, LEG, RISE + T / 2, 80), k), .15 if TALL else .2): bulb(x, y - .02, z, .036 if TALL else .05, bm)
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
sign_m = mat("signon", "#ff4a3a" if EVIL else "#ffcf4a", .4, 0, 8.) if lit == "sign" else sign_off
TILT = math.radians(-7) if EVIL else 0
def slab(pts, front, back):
    """平面图形挤成一块厚板，跟着 7 一起歪"""
    c, sn = math.cos(TILT), math.sin(TILT); n = len(pts); pts = [(x * c - z * sn, x * sn + z * c) for x, z in pts]
    v = [(x * s, yb - front, cz + z * s) for x, z in pts] + [(x * s, yb - back, cz + z * s) for x, z in pts]
    me = bpy.data.meshes.new("7"); me.from_pydata(v, [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]); me.update()
    o = bpy.data.objects.new("7", me); sc.collection.objects.link(o); me.materials.append(sign_m); o.modifiers.new("b", "BEVEL").width = .02
slab(seven, .3, .12)
if EVIL:
    def curve(p0, p1, p2, n=12): return [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for a, b, c in zip(p0, p1, p2)) for t in (i / n for i in range(n + 1))]
    for m in (1, -1):                    # 两只往外弯的角
        slab([(m * x, z) for x, z in curve((.24, .74), (.5, 1.0), (.5, 1.42)) + curve((.5, 1.42), (.82, 1.08), (.58, .74))[1:]][::m], .28, .14)
    # 尾巴：一条越来越细的弯带子，末端一个箭头
    mid = curve((-.2, -.82), (.35, -1.2), (.62, -.62), 16); w = lambda i: .075 - .035 * i / 16
    nx = [(mid[min(i + 1, 16)][0] - mid[max(i - 1, 0)][0], mid[min(i + 1, 16)][1] - mid[max(i - 1, 0)][1]) for i in range(17)]
    nx = [(-b / math.hypot(a, b), a / math.hypot(a, b)) for a, b in nx]
    slab([(x + n[0] * w(i), z + n[1] * w(i)) for i, ((x, z), n) in enumerate(zip(mid, nx))] + [(.5, -.6), (.69, -.3), (.8, -.66)] + [(x - n[0] * w(i), z - n[1] * w(i)) for i, ((x, z), n) in reversed(list(enumerate(zip(mid, nx))))], .27, .15)
bpy.ops.object.select_all(action="DESELECT")
if BASE:
    def area(loc, target, size, power, col):
        l = bpy.data.lights.new("a", "AREA"); l.size = size; l.energy = power; l.color = lin(col); o = bpy.data.objects.new("a", l); o.location = loc; o.visible_glossy = False
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(o)
    area((-3, -4.5, 5), (0, 1, 1.5), 3, 190, "#ffc2b4" if EVIL else "#bfe6ff"); area((3.4, -4, 3), (0, 1.5, 1), 2.5, 110, "#ffcf9a")
    for k in range(6): area((0, k * GAP + .5, LEG + RISE - .1), (0, k * GAP + .5, 0), 1.2, 34, "#ff9a8a" if EVIL else "#8fd8e6")
    area((0, yb - 1.1, .3), (0, yb, cz), 1.4, 26, "#ffd9a0")
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (*lin("#3a0f24" if EVIL else "#0b3444"), 1); w.node_tree.nodes["Background"].inputs[1].default_value = .35 if BASE else 0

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
