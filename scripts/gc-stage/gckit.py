"""无间风云的模型底子：上了漆的桌游小人和证物。借用农场主的基础件（ag-stage/kit.py）。
同一台相机、同一组灯：左上一盏暖灯，右边一点冷补光，不发光、不加辉光。"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ag-stage"))
import bpy
from mathutils import Vector
import kit
from kit import box, cyl, ball, rod, mesh, paint, lin, put, done, shoot, mix, slab, curve
pi = math.pi

def scene(px, py, width, at=(0, 0, 0), tilt=78, turn=0, samples=48, key=1.0, alpha=True, floor=None, fill="#cfdcf2", exposure=-.12):
    kit.stage(px, py, width, at, alpha, samples)
    s = bpy.context.scene; s.cycles.max_bounces = 6; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 3; s.cycles.transmission_bounces = 6
    s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - High Contrast"; s.view_settings.exposure = exposure
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    c = s.camera; t, a = math.radians(tilt), math.radians(turn); c.rotation_euler = (t, 0, a)
    c.location = Vector(at) + Vector((math.sin(t) * math.sin(a), -math.sin(t) * math.cos(a), math.cos(t))) * 60
    w = s.world.node_tree.nodes["Background"]; w.inputs[0].default_value = (*lin("#d6dbe6"), 1); w.inputs[1].default_value = .42
    def area(x, y, z, size, e, col):
        d = bpy.data.lights.new("a", "AREA"); d.energy = e * key; d.size = size; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = Vector(at) + Vector((x, y, z)); o.rotation_euler = (-Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
    area(-3.2, -4.0, 4.6, 1.3, 620, "#ffe9cb"); area(4.4, -3, 1.6, 3, 150, fill); area(1.6, 4.2, 3.4, 1.6, 300, "#fff3df")
    if floor is not None:
        o = kit.catcher(12); o.location.z = floor; o.visible_glossy = o.visible_diffuse = o.visible_transmission = False

def mat(name, col, rough=.4, metal=0, coat=0, trans=0, ior=1.45, sheen=0, alpha=1):
    k = ("m", name, col, rough)
    if k in kit.mats: return kit.mats[k]
    m = bpy.data.materials.new(name + col); m.use_nodes = True; p = m.node_tree.nodes["Principled BSDF"]
    for key, v in (("Base Color", (*lin(col), 1)), ("Roughness", rough), ("Metallic", metal), ("Coat Weight", coat), ("Coat Roughness", .08), ("Transmission Weight", trans), ("IOR", ior), ("Sheen Weight", sheen), ("Alpha", alpha)): p.inputs[key].default_value = v
    kit.mats[k] = m; return m
gold = lambda: mat("gold", "#efb84a", .32, .82, .3)
steel = lambda: mat("steel", "#c3c9cf", .26, 1)
iron = lambda: mat("iron", "#565c66", .36, 1)
gun = lambda: mat("gun", "#2b2f37", .34, .6, .2)
rubber = lambda c="#23252b": paint(c, .62, .06, 9, .06)
lacq = lambda c: mat("lacq", c, .3, 0, .55)
cloth = lambda c: paint(c, .88, .07, 26, .1)
skin = lambda c: mat("skin", c, .5, 0, .12)
paper = lambda c="#f2ead8": paint(c, .85, .03, 18, .04)
glass = lambda c="#dff0f2": mat("glass", c, .04, 0, .3, .9, 1.35)
wood = lambda c="#8a5a34": kit.grain(c)
black = lambda: mat("blk", "#15161b", .3, 0, .5)
white = lambda: mat("wht", "#f7f3ea", .35, 0, .4)

def smooth(o, lv=2):
    s = o.modifiers.new("s", "SUBSURF"); s.levels = s.render_levels = lv; return o
def torus(x, y, z, R, r, m, rot=(0, 0, 0), s=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=(x, y, z), rotation=rot, major_segments=48, minor_segments=14); o = bpy.context.object; o.scale = s; return done(o, m, 0, True)
def pipe(P, r, m, n=12, closed=False, ends=True):
    """一根顺着 P 弯过去的管子"""
    c = bpy.data.curves.new("p", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 4; c.resolution_u = n; c.use_fill_caps = True
    s = c.splines.new("BEZIER"); s.bezier_points.add(len(P) - 1); s.use_cyclic_u = closed
    for b, q in zip(s.bezier_points, P): b.co = q; b.handle_left_type = b.handle_right_type = "AUTO"
    o = put(bpy.data.objects.new("p", c)); c.materials.append(m)
    if ends and not closed:
        for q in (P[0], P[-1]): ball(*q, r, m, sub=2)
    return o
def lathe(P, m, x=0, y=0, z=0, sx=1, sy=1, n=48, sub=1, thick=0):
    """P：[(半径, 高)]，绕一圈"""
    V = [(math.cos(2 * pi * i / n) * r * sx, math.sin(2 * pi * i / n) * r * sy, h) for r, h in P for i in range(n)]
    F = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(P) - 1) for i in range(n)]
    o = mesh(V, F, m, True); o.location = (x, y, z)
    if thick: t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = thick
    if sub: smooth(o, sub)
    return o
def chin(p, e=2.55):
    """头的下半截比球方一点：返回该极角处的横向半径"""
    return math.sin(p) if p < pi / 2 else (1 - abs(math.cos(p)) ** e) ** (1 / e)
def shell(c, r, s, lo, hi, m, a0=-pi, a1=pi, thick=.05, n=56, k=18, wave=0):
    """球面上剪下来的一片壳：头发、帽子、面罩、胡子。角度 0 朝脸前；lo/hi 是从头顶往下的极角，可以是 角度->极角 的函数。"""
    f = lambda q, a: q(a) if callable(q) else q; V, F = [], []; full = a1 - a0 > 2 * pi - .01; N = n if full else n + 1
    for j in range(k + 1):
        for i in range(N):
            a = a0 + (a1 - a0) * i / n; p = f(lo, a) + (f(hi, a) - f(lo, a)) * j / k; R = r * (1 + wave * math.sin(a * 9 + p * 5))
            V.append((c[0] + R * s[0] * chin(p) * math.sin(a), c[1] - R * s[1] * chin(p) * math.cos(a), c[2] + R * s[2] * math.cos(p)))
    for j in range(k):
        for i in range(n): q = (i + 1) % N; F.append((j * N + i, (j + 1) * N + i, (j + 1) * N + q, j * N + q))
    o = mesh(V, F, m, True); t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = thick; t.offset = 1; b = o.modifiers.new("b", "BEVEL"); b.width = thick * .4; b.segments = 2; b.limit_method = "ANGLE"; b.angle_limit = 1; return o
def plate(P, d, m, x=0, y=0, z=0, bevel=.012, rot=(0, 0, 0)):
    o = slab(P, d, m, bevel=bevel); o.location = (x, y, z); o.rotation_euler = rot; return o
def star(n=5, R=.1, r=.045, a=pi / 2): return [(math.cos(a + i * pi / n) * (r if i % 2 else R), math.sin(a + i * pi / n) * (r if i % 2 else R)) for i in range(2 * n)]
SHIELD = [(0, .62), (.17, .52), (.42, .56), (.5, .42), (.44, .2), (.46, -.06), (.34, -.36), (0, -.62), (-.34, -.36), (-.46, -.06), (-.44, .2), (-.5, .42), (-.42, .56), (-.17, .52)]
def badge(x, y, z, k=1, m=None, rot=(0, 0, 0), pip=None):
    m = m or gold(); P = curve(SHIELD, 4); o = plate([(a * k, b * k) for a, b in P], .07 * k, m, x, y, z, .022 * k, rot); o2 = plate([(a * k * .74, b * k * .74) for a, b in P], .05 * k, pip or mat("pip", "#2c4a80", .3, 0, .6), x, y - .03 * k, z, .015 * k, rot); o3 = plate(star(5, .25 * k, .11 * k), .06 * k, m, x, y - .06 * k, z + .02 * k, .012 * k, rot); return [o, o2, o3]
def group(before, at=(0, 0, 0), rot=(0, 0, 0), k=1, pivot=(0, 0, 0)):
    """把 before 之后新造的东西整个挪动、转动"""
    e = put(bpy.data.objects.new("g", None)); e.location = pivot
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o not in before and o is not e and o.parent is None and o.type in ("MESH", "CURVE"): o.parent = e; o.matrix_parent_inverse = e.matrix_world.inverted()
    e.location = at; e.rotation_euler = rot; e.scale = (k, k, k); return e
have = lambda: set(bpy.data.objects)
