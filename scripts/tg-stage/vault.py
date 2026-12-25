"""金库门：平时当牌桌的圆门、单独的转盘，和得手时一帧帧打开的那一段。
用法：python vault.py 输出目录 份数 第几份 [名字…]。正面朝 -Y，门半径 1。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gc-stage"))
from gear import *
FR = 40
TEAL, DEEP, WALL = "#0a3b37", "#0c3431", "#123f3d"
brass = lambda: mat("brass", "#d9a648", .34, .9, .2)
def turned(name, col, rough, k=.16):
    """车床车出来的金属：一圈圈很细的刀纹，反光会拉成放射状"""
    if ("turned", name) in kit.mats: return kit.mats[("turned", name)]
    m = bpy.data.materials.new(name); m.use_nodes = True; A, L = m.node_tree.nodes, m.node_tree.links; p = A["Principled BSDF"]; p.inputs["Base Color"].default_value = (*lin(col), 1); p.inputs["Metallic"].default_value = 1
    tc, sx, r, a, c = A.new("ShaderNodeTexCoord"), A.new("ShaderNodeSeparateXYZ"), A.new("ShaderNodeVectorMath"), A.new("ShaderNodeMath"), A.new("ShaderNodeCombineXYZ"); r.operation = "LENGTH"; a.operation = "ARCTAN2"
    L.new(tc.outputs["Object"], sx.inputs[0]); L.new(tc.outputs["Object"], r.inputs[0]); L.new(sx.outputs[0], a.inputs[0]); L.new(sx.outputs[1], a.inputs[1]); L.new(r.outputs[1], c.inputs[0]); L.new(a.outputs[0], c.inputs[1])
    v, n = A.new("ShaderNodeVectorMath"), A.new("ShaderNodeTexNoise"); v.operation = "MULTIPLY"; v.inputs[1].default_value = (170, 1.6, 0); n.inputs["Scale"].default_value = 1; n.inputs["Detail"].default_value = 4; L.new(c.outputs[0], v.inputs[0]); L.new(v.outputs[0], n.inputs[0])
    b, q = A.new("ShaderNodeBump"), A.new("ShaderNodeMapRange"); b.inputs["Strength"].default_value = k; b.inputs["Distance"].default_value = .01; L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"]); q.inputs[3].default_value = rough - .08; q.inputs[4].default_value = rough + .12; L.new(n.outputs[0], q.inputs[0]); L.new(q.outputs[0], p.inputs["Roughness"])
    kit.mats[("turned", name)] = m; return m
brushed = lambda: turned("steel", "#a5aaa6", .30)
dark = lambda: mat("dk", "#2a3234", .32, .95)
def annulus(R, r, y, d, m, bevel=.012, n=128):
    """前脸在 y、往后厚 d 的圆环"""
    return lathe_y([(r, y + d), (r, y + bevel), (r + bevel, y), (R - bevel, y), (R, y + bevel), (R, y + d)], m, n)
def lathe_y(P, m, n=128):
    o = lathe(P, m, n=n, sub=0); o.rotation_euler = (-pi / 2, 0, 0)
    for v in o.data.vertices: v.co.z = v.co.z
    e = o.modifiers.new("e", "EDGE_SPLIT"); e.split_angle = .6; return o
def rivets(R, n, y, r, m, a0=0): [ball(R * math.cos(a0 + 2 * pi * i / n), y, R * math.sin(a0 + 2 * pi * i / n), r, m, (1, .55, 1), 3) for i in range(n)]
def bolts(R, n, y, r, a0=0):
    """沉头内六角螺栓：黄铜垫圈、钢头、中间六角孔"""
    for i in range(n): x, z = R * math.cos(a0 + 2 * pi * i / n), R * math.sin(a0 + 2 * pi * i / n); ycyl(x, y + .012, z, r * 1.36, .03, brass(), .006, 40); ycyl(x, y - .012, z, r, .04, mat("bolt", "#8d9594", .24, 1), .009, 40); o = ycyl(x, y - .029, z, r * .5, .012, mat("hex", "#0b1112", .6), .001, 6)
def frame():
    annulus(1.275, 1.245, -.05, .5, dark(), .012); annulus(1.245, 1.215, -.085, .4, brass(), .014); annulus(1.215, 1.045, -.06, .5, brushed(), .012); annulus(1.045, 1.012, -.09, .4, brass(), .014); bolts(1.13, 16, -.064, .034, pi / 16)
    for i in range(16): a = 2 * pi * i / 16; [ball(R * math.cos(a), -.062, R * math.sin(a), .0085, brass(), (1, .5, 1), 3) for R in (1.1, 1.13, 1.16)]
def dial():
    import etch; annulus(1.0, .855, -.055, .12, etch.inlaid("dial", "#0b1a1b", etch.dial_face(), foil="#ecca86", rough=.36, coat=.5, flip=-1), .012)
def disc(turn=True):
    import etch; ycyl(0, .1, 0, 1.0, .26, dark(), .02, 128)
    if turn: dial()
    annulus(.862, .835, -.075, .2, brass(), .012); ycyl(0, .0, 0, .84, .07, etch.inlaid("face", TEAL, etch.door_face(), "#2c8a7a", rough=.5, coat=.2), .004, 128)
def wheel(a=0):
    b = have(); m = brass(); s = brushed()
    ycyl(0, -.1, 0, .12, .16, s, .02, 64); ycyl(0, -.2, 0, .085, .08, m, .02, 64); ycyl(0, -.25, 0, .04, .03, s, .01, 48); torus(0, -.15, 0, .33, .03, m, R90)
    for i in range(5):
        t = pi / 2 + 2 * pi * i / 5; c, q = math.cos(t), math.sin(t); rod((c * .1, -.14, q * .1), (c * .4, -.15, q * .4), .022, s, 24); ball(c * .425, -.15, q * .425, .046, m, sub=4)
    return group(b, (0, 0, 0), (0, a, 0))
def hinge(): [(box(-1.18, -.12, z - .1, .34, .13, .2, brushed(), .03), vcyl(-1.06, -.19, z - .14, .055, .28, brass(), .012)) for z in (-.44, .44)]
def bar(x, y, z, r=0, k=1):
    w, d, h = .21 * k, .085 * k, .075 * k; V = [(sx * w * q, sy * d * q, sz) for sz, q in ((0, 1), (h, .78)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    o = mesh(V, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat("au", "#f2b63a", .24, .92, .3)); b = o.modifiers.new("b", "BEVEL"); b.width = .012 * k; b.segments = 3; o.location = (x, y, z); o.rotation_euler = (0, 0, r); return o
def stack(x, y, z, rows, k=1):
    for j, n in enumerate(rows):
        for i in range(n): bar(x + (i - (n - 1) / 2) * .45 * k, y + kit.rnd.uniform(-.01, .01), z + j * .078 * k, kit.rnd.uniform(-.05, .05), k)
def room():
    w = paint("#6b3a24", .7, .06, 9, .05); lathe_y([(1.0, .0), (1.0, .55), (1.7, .56)], brushed()); annulus(1.0, .97, .5, .06, brass())
    box(0, 2.5, -1.3, 5, .1, 2.8, w, 0); box(0, 1.5, -1.0, 5, 2.4, .05, paint("#4a2a1d", .6), 0); box(0, 1.5, 1.05, 5, 2.4, .05, w, 0); [box(s * 1.5, 1.5, -1.3, .05, 2.4, 2.8, w, 0) for s in (-1, 1)]
    for h in (-.42, .1, .6):
        box(0, 2.1, h - .05, 2.9, .5, .05, brushed(), .008)
        for i, x in enumerate((-1.05, -.35, .35, 1.05)): stack(x, 1.98, h, (1, 1, 1) if (i + int(h * 10)) % 3 else (1, 1), 1.3)
    [box(s * 1.42, 2.1, -1, .05, .5, 2.1, brushed(), .01) for s in (-1, 1)]; [box(s * .7, 2.1, -1, .04, .46, 2.1, brushed(), .01) for s in (-1, 0, 1)]
    box(0, 1.25, -.98, 1.5, .62, .26, lacq(DEEP), .03); stack(0, 1.2, -.72, (3, 2, 1), 1.12); stack(0, 1.0, -.72, (3, 2), 1.12)
    def area(x, y, z, sx, e, col, to):
        d = bpy.data.lights.new("r", "AREA"); d.energy = e; d.size = sx; d.color = lin(col); o = put(bpy.data.objects.new("r", d)); o.location = (x, y, z); o.rotation_euler = (Vector(to) - Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
    area(0, 1.0, .98, 1.2, 60, "#ffd48a", (0, 1.9, -.5)); area(0, .62, .6, .6, 22, "#ffe6b8", (0, 1.6, -.6))
def wall(w=4.2, h=5.2):
    """铆在一起的钢板墙，中间留门洞"""
    n = 96; m = paint(WALL, .55, .05, 5, .04); P = [(1.24 * math.cos(2 * pi * i / n + pi / 4), 1.24 * math.sin(2 * pi * i / n + pi / 4)) for i in range(n)]
    def sq(i): c, s = P[i]; k = 1.5 / max(abs(c), abs(s)); return (c * k, s * k)
    V = [(x, 0, z) for x, z in P] + [(*[sq(i)[0]], 0, sq(i)[1]) for i in range(n)]; mesh(V, [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m)
    for x, z, a, b in ((0, 2.76, 3, 2.5), (0, -2.76, 3, 2.5), (-3.01, 0, 3, 3), (3.01, 0, 3, 3), (-3.01, 2.76, 3, 2.5), (3.01, 2.76, 3, 2.5), (-3.01, -2.76, 3, 2.5), (3.01, -2.76, 3, 2.5)): box(x, .05, z - b / 2, a - .012, .1, b - .012, m, .014)
    for s in (-1, 1):
        for i in range(-9, 10): [ball(x, -.004, z, .02, brass(), (1, .5, 1), 2) for x, z in ((i * .3, s * 1.57), (s * 1.57, i * .3))]; [ball(x, -.004, z, .02, brass(), (1, .5, 1), 2) for x, z in ((i * .3, s * 1.45), (s * 1.45, i * .3)) if abs(i) < 5]
def plates():
    """没有门洞的一面墙，做整页的底：墨绿漆面镶板，凸起的一块四周压一道铜线"""
    m = paint(WALL, .42, .07, 3, .05); g = paint("#0b2b2a", .5, .05, 5, .04); box(0, .12, -5, 9, .02, 10, mat("gap", "#061514", .9), 0); W, Z = 1.55, 1.86
    for i in range(-2, 3):
        for j in range(-2, 3):
            x, z = i * W, j * Z; box(x, .06, z - Z / 2 + .004, W - .008, .1, Z - .008, g, .01); box(x, .028, z - Z / 2 + .115, W - .23, .06, Z - .23, brass(), .006); box(x, .014, z - Z / 2 + .128, W - .256, .06, Z - .256, m, .022)
            for a in (-1, 1):
                for b in (-1, 1): ball(x + a * (W / 2 - .058), .008, z + b * (Z / 2 - .058), .021, brass(), (1, .5, 1), 3)
def lens(px, py, width, dist, push=0):
    c = bpy.context.scene.camera; c.data.type = "PERSP"; c.data.sensor_fit = "HORIZONTAL"; c.data.angle = 2 * math.atan(width / 2 / dist); c.location = (0, -dist + push, 0); c.rotation_euler = (pi / 2, 0, 0)
def lamps(k=1.0):
    """正对着的场景不要太平：左上一盏大灯，右边一道冷边光"""
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    for x, y, z, sz, e, col in ((-2.6, -3.2, 3.4, 1.5, 330, "#ffe9cb"), (3.4, -2.6, -.6, 2.4, 70, "#bfe3ee"), (0, -4.5, .5, 3, 60, "#ffffff")):
        d = bpy.data.lights.new("a", "AREA"); d.energy = e * k; d.size = sz; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = (x, y, z); o.rotation_euler = (-Vector((x, y, z))).to_track_quat("-Z", "Y").to_euler()
Q = float(os.environ.get("Q", 1)); px = lambda v: int(v * Q)
def door(): scene(px(1400), px(1400), 2.58, (0, 0, 0), tilt=90, samples=56, exposure=-.5); lamps(); frame(); disc(False)
def dial_only(): scene(px(1400), px(1400), 2.58, (0, 0, 0), tilt=90, samples=56, exposure=-.5); lamps(); dial()
def wheel_only(): scene(px(520), px(520), 1.0, (0, 0, 0), tilt=90, samples=40); lamps(); wheel()
def walls(a, b, w):
    def go(): scene(px(a), px(b), w, (0, 0, 0), tilt=90, samples=32, alpha=False, exposure=-.7); lamps(1.2); plates()
    return go
ease = lambda t: t * t * (3 - 2 * t)
def opening(i):
    """开门：只渲染门在转的这一段，每张差不多转同样的角度；转盘先空转那段由网页转图片。i 为 -1 时画关着、没有转盘的门"""
    def go():
        k = max(0, i) / (FR - 1); k = .55 * k + .45 * ease(k); scene(px(640), px(800), 3, (0, 0, 0), tilt=90, samples=20, alpha=False, exposure=-.2); lamps(.8); lens(640, 800, 2.75, 5.2)
        frame(); wall(); room(); b = have(); disc(); q = .84 + .13 * ease(min(1, max(0, (k - .3) / .22)))  # 门栓先缩着，门转出来以后再弹出
        for j in range(12): a = 2 * pi * j / 12 + pi / 12; o = xcyl(0, 0, 0, .055, .3, brushed(), .012); o.rotation_euler = (0, pi / 2 - a, 0); o.location = (math.cos(a) * q, .12, math.sin(a) * q)
        g = group(b, (-1.06, -.12, 0), (0, 0, 0), 1, (-1.06, -.12, 0))
        if i >= 0: w = wheel(0); bpy.context.view_layer.update(); w.parent = g; w.matrix_parent_inverse = g.matrix_world.inverted()
        g.rotation_euler = (0, 0, -k * 1.98); hinge()
    return go
JOBS = {"door": door, "dial": dial_only, "wheel": wheel_only, "wall-p": walls(1080, 1920, 3.1), "wall-l": walls(1920, 1200, 5.0), "shut": opening(-1), **{f"open{i:02d}": opening(i) for i in range(FR)}}
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]: JOBS[k](); shoot(os.path.join(out, k + ".png"))
