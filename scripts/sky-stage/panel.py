"""天合小队的仪表盘：正上方看下去的金属面板、凹进去的骰位、开关和各种标记。
坐标和网页共用 apps/web/src/sky/layout.json（单位是手机上的 1 像素），所以图和按钮永远对得上。
用法：python3 scripts/sky-stage/panel.py 输出目录 [只出哪几张…]    Q=3 放大倍数  SPP=96"""
import bpy, json, math, os, sys
from mathutils import Vector
ROOT = os.path.dirname(os.path.abspath(__file__)); L = json.load(open(os.path.join(ROOT, "../../apps/web/src/sky/layout.json")))
OUT = sys.argv[1]; ONLY = sys.argv[2:]; Q = float(os.environ.get("Q", "3")); SPP = int(os.environ.get("SPP", "96")); FONT = os.environ.get("SKY_FONT", "")
def lin(h): h = h.lstrip("#"); return tuple(((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92 for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1,)
_m = {}
def mat(c, rough=.5, metal=0., emit=0., coat=0., bump=0., scale=.6, spec=.5, trans=0., grain=0., wear=None):
    k = (c, rough, metal, emit, coat, bump, scale, trans, grain, wear)
    if k in _m: return _m[k]
    m = bpy.data.materials.new("m"); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n["Principled BSDF"]; I = p.inputs
    I["Base Color"].default_value = lin(c); I["Roughness"].default_value = rough; I["Metallic"].default_value = metal; I["Specular IOR Level"].default_value = spec; I["Coat Weight"].default_value = coat; I["Coat Roughness"].default_value = .12; I["Transmission Weight"].default_value = trans
    if emit: I["Emission Color"].default_value = lin(c); I["Emission Strength"].default_value = emit
    if bump or grain or wear:
        co = n.new("ShaderNodeTexCoord"); t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale; t.inputs["Detail"].default_value = 8; l.new(co.outputs["Object"], t.inputs["Vector"])
        if bump: b = n.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = 1; l.new(t.outputs[0], b.inputs["Height"]); l.new(b.outputs[0], I["Normal"])
        if grain or wear:
            big = n.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = .018; big.inputs["Detail"].default_value = 5; l.new(co.outputs["Object"], big.inputs["Vector"]); r = n.new("ShaderNodeMapRange"); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - (grain or .08); r.inputs[4].default_value = 1 + (grain or .08); l.new(big.outputs[0], r.inputs[0])
            hs = n.new("ShaderNodeHueSaturation"); hs.inputs["Color"].default_value = lin(c); l.new(r.outputs[0], hs.inputs["Value"]); src = hs.outputs[0]
            if wear:   # 倒角边上露出来的底金属
                g = n.new("ShaderNodeNewGeometry"); wr = n.new("ShaderNodeMapRange"); wr.inputs[1].default_value = .505; wr.inputs[2].default_value = .56; l.new(g.outputs["Pointiness"], wr.inputs[0]); mu = n.new("ShaderNodeMath"); mu.operation = "MULTIPLY"; l.new(wr.outputs[0], mu.inputs[0]); th = n.new("ShaderNodeMapRange"); th.inputs[1].default_value = .42; th.inputs[2].default_value = .6; l.new(t.outputs[0], th.inputs[0]); l.new(th.outputs[0], mu.inputs[1]); mx = n.new("ShaderNodeMix"); mx.data_type = "RGBA"; l.new(mu.outputs[0], mx.inputs["Factor"]); l.new(src, mx.inputs[6]); mx.inputs[7].default_value = lin(wear); src = mx.outputs[2]
            l.new(src, I["Base Color"])
    _m[k] = m; return m
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); s = bpy.context.scene; r = s.render; r.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; r.film_transparent = True; s.view_settings.view_transform = "Standard"; s.view_settings.exposure = -.1; r.image_settings.color_mode = "RGBA"
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes["Background"]; bg.inputs[1].default_value = .5
    # 上亮下暗的天光，让倒角有明暗
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); rp = nt.nodes.new("ShaderNodeValToRGB"); nt.links.new(tc.outputs["Generated"], sep.inputs[0]); mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; nt.links.new(sep.outputs[1], mr.inputs[0]); nt.links.new(mr.outputs[0], rp.inputs[0]); rp.color_ramp.elements[0].color = (.10, .13, .18, 1); rp.color_ramp.elements[1].color = (.85, .94, 1, 1); nt.links.new(rp.outputs[0], bg.inputs[0])
    def sun(rot, e, c, a): d = bpy.data.lights.new("s", "SUN"); d.energy = e; d.color = c; d.angle = a; o = bpy.data.objects.new("s", d); o.rotation_euler = [math.radians(x) for x in rot]; s.collection.objects.link(o)
    sun((-44, 0, 22), 2.5, (1, .95, .86), .14); sun((38, 0, 10), .35, (.6, .75, 1), .8)
def shoot(name, w, h, cx=None, cy=None, zoom=1):
    s = bpy.context.scene; c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(w, h); c.clip_end = 5000; o = bpy.data.objects.new("c", c); o.location = ((w / 2 if cx is None else cx), -(h / 2 if cy is None else cy), 1000); s.collection.objects.link(o); s.camera = o
    s.render.resolution_x = round(w * Q * zoom); s.render.resolution_y = round(h * Q * zoom); s.render.filepath = os.path.join(OUT, name + ".png"); bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
def rr(w, h, r, seg=8):
    r = min(r, w / 2, h / 2); return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for i in range(seg + 1) for a in (math.radians(a0 + 90 * i / seg),)]
def solid(pts, z0, z1, m, at=(0, 0), bevel=0., seg=3, name="s"):
    n = len(pts); v = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]; f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    d = bpy.data.meshes.new(name); d.from_pydata(v, [], f); d.update(); d.validate(); o = bpy.data.objects.new(name, d); o.location = (at[0], -at[1], 0); d.materials.append(m); bpy.context.scene.collection.objects.link(o)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"; b.angle_limit = math.radians(50)
    return o
def box(x, y, w, h, r, z0, z1, m, bevel=0.): return solid(rr(w, h, r), z0, z1, m, (x, y), bevel)
def disc(x, y, r, z0, z1, m, bevel=0., seg=96): return solid([(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg)) for i in range(seg)], z0, z1, m, (x, y), bevel)
def arc(x, y, ri, ro, a0, a1, z0, z1, m, bevel=0., seg=72):
    A = [math.radians(a0 + (a1 - a0) * i / seg) for i in range(seg + 1)]; return solid([(ro * math.cos(a), ro * math.sin(a)) for a in A] + [(ri * math.cos(a), ri * math.sin(a)) for a in reversed(A)], z0, z1, m, (x, y), bevel)
def cut(o, holes, first=True):
    """按住倒角的顺序：先挖洞再倒角，洞口边缘也是圆的"""
    c = bpy.context; dg = None; bpy.ops.object.select_all(action="DESELECT")
    for h in holes: h.select_set(True)
    c.view_layer.objects.active = holes[0]
    if len(holes) > 1: bpy.ops.object.join()
    k = holes[0]; k.hide_render = True; b = o.modifiers.new("cut", "BOOLEAN"); b.object = k; b.operation = "DIFFERENCE"; b.solver = "EXACT"; b.use_self = True
    if first and len(o.modifiers) > 1: c.view_layer.objects.active = o; bpy.ops.object.modifier_move_to_index({"object": o} and "EXEC_DEFAULT", modifier="cut", index=0)
    return k
def text(t, x, y, size, z, m, depth=.4, rot=0):
    d = bpy.data.curves.new("t", "FONT"); d.body = t; d.size = size; d.extrude = depth; d.align_x = "CENTER"; d.align_y = "CENTER"
    if FONT: d.font = bpy.data.fonts.load(FONT)
    o = bpy.data.objects.new("t", d); o.location = (x, -y, z); o.rotation_euler = (0, 0, rot); d.materials.append(m); bpy.context.scene.collection.objects.link(o); return o
def screw(x, y, z=6, r=3.4, a=.5):
    disc(x, y, r + 1.1, z - .3, z + .15, mat("#31404a", .6), 0, 28); disc(x, y, r, z - .5, z + 1, mat("#c9ced0", .28, .9), .7, 28); o = box(x, y, r * 1.7, .9, .1, z + .6, z + 1.25, mat("#2b343a", .6)); o.rotation_euler[2] = a

METAL, PLATE, DARK, YEL = "#7f979c", "#9db1b4", "#1d2730", "#f0b51f"
BLUE, ORANGE = "#14378f", "#a8430d"
def lamp(x, y, s, kind, z=1.2):
    """骰位底下透光的塑料片：蓝、橙，或者左蓝右橙"""
    i = s - 3
    if kind == "both":
        for dx, c in ((-1, BLUE), (1, ORANGE)): box(x + dx * i / 4, y, i / 2 - .3, i, 1, 0, z, mat(c, .35, 0, .22, .6))
    else: box(x, y, i, i, 5, 0, z, mat({"blue": BLUE, "orange": ORANGE, "dark": "#26323b", "green": "#3c8a3a"}[kind], .35, 0, .22 if kind != "dark" else 0, .6))
KIND = lambda k: "blue" if k in ("radio0", "axis0", "engine0", "train0") or k.startswith(("gear", "brake", "iceA")) else "both" if k.startswith(("focus", "iceB", "fuel")) else "orange"
def frame(x, y, s, z): # 骰位外面一圈深色胶边
    o = box(x, y, s + 5, s + 5, 9, z - 2, z + 1.3, mat("#202a32", .55, bump=.05), .9); cut(o, [box(x, y, s - 1, s - 1, 6, -20, 40, mat("#000000"))]); return o
def slot(x, y, z): # 开关槽：左边是绿灯
    o = box(x, y, 40, 14, 5, z - 2, z + 1, mat("#1b242b", .5), .8); return o
def plate(w, h, parts, holes):
    base = box(w / 2, h / 2, w - 1, h - 1, 13, -6, 4, mat(METAL, .52, .35, bump=.010, scale=.55, grain=.05, wear="#dfe7e6"), 2.2); tops = [base]
    for p in parts: tops.append(box(*p, 3, 6.6, mat(PLATE, .5, .3, bump=.007, scale=.6, grain=.04, wear="#eef3f1"), 1.3))
    hs = lambda: [f() for f in holes]
    for o in tops: cut(o, hs())
    box(w / 2, h / 2, w - 8, h - 8, 10, -14, -4.5, mat(DARK, .8))

def panel():
    S, z = L["size"], 6.6; so = L["sockets"]; g = L["gauge"]; D = L["disc"]; B = L["brakes"]
    parts = [(32, 53, 54, 98, 9), (32, 220, 54, 208, 9), (358, 53, 54, 98, 9), (358, 250, 54, 268, 9), (195, 279, 192, 88, 10), (163, 361, 312 - 8, 56, 10)]
    parts = [(32, 53, 54, 100, 9), (32, 218, 54, 212, 9), (358, 53, 54, 100, 9), (358, 250, 54, 276, 9), (195, 280, 200, 90, 10), (165.5, 361, 321, 58, 10)]
    holes = [(lambda k=k: box(*so[k], S, S, 7, -4.4, 40, mat("#0f151a"))) for k in so]
    holes += [lambda: disc(D[0], D[1], D[2] + 9, -4.4, 40, mat("#0f151a")), lambda: arc(*g["at"], g["in"], g["out"], 180 + (180 - g["from"]) + 0, 360 - g["to"], -2, 40, mat("#0f151a")), lambda: box(B["x"] + B["w"] / 2, B["y"], B["w"], B["h"], 6, 0, 40, mat("#0f151a")), lambda: box(195, 208, 96, 32, 7, -1, 40, mat("#0f151a"))]
    holes += [lambda c=c: disc(c[0], c[1], 15.5, 1.5, 40, mat("#6d8488")) for c in L["cups"]] + [lambda: disc(L["rerolls"][0], L["rerolls"][1], 20, 1.5, 40, mat("#6d8488"))]
    plate(L["w"], L["h"], parts, holes)
    for k, (x, y) in so.items(): lamp(x, y, S, KIND(k), -1.5); frame(x, y, S, 4 if k.startswith(("axis", "engine")) else z)
    for x, y in L["switches"].values(): slot(x, y, z)
    # 地平仪外圈：两层圆环、刻度和红叉的底
    ring = disc(D[0], D[1], D[2] + 13, 3, 9, mat("#27333c", .42, .5, bump=.04), 1.6); cut(ring, [disc(D[0], D[1], D[2] + 1.5, -20, 60, mat("#000000"))]); ring = disc(D[0], D[1], D[2] + 4, 3, 7, mat("#4a5a63", .35, .7), 1.2); cut(ring, [disc(D[0], D[1], D[2] - .5, -20, 60, mat("#000000"))]); disc(D[0], D[1], D[2] + 6, -5, -3, mat("#141c22", .7))
    for a in (45, 135, 225, 315): screw(D[0] + (D[2] + 8.7) * math.cos(math.radians(a)), D[1] - (D[2] + 8.7) * math.sin(math.radians(a)), 9, 2, a)
    arc(*g["at"], g["in"] - 1, g["out"] + 1, 180 + (180 - g["from"]) - 1, 360 - g["to"] + 1, -3, -1.6, mat("#12191f", .5)); rim = arc(*g["at"], g["in"] - 3, g["out"] + 3, 180 + (180 - g["from"]) - 3, 360 - g["to"] + 3, 2, 5.6, mat("#33424b", .5, .3), 1); cut(rim, [arc(*g["at"], g["in"], g["out"], 180 + (180 - g["from"]), 360 - g["to"], -20, 40, mat("#000000"))])
    for i in range(12): # 速度格之间的小隔条
        a = math.radians(180 + (180 - g["from"]) + (360 - g["to"] - 180 - (180 - g["from"])) * i / 11); r = (g["in"] + g["out"]) / 2; o = box(g["at"][0] + r * math.cos(a), g["at"][1] - r * math.sin(a), g["out"] - g["in"], 1, .3, -1.6, 1, mat("#3a4a54", .5)); o.rotation_euler[2] = a
    box(B["x"] + B["w"] / 2, B["y"], B["w"], B["h"], 6, -1, .6, mat("#12191f", .5)); box(195, 208, 96, 32, 7, -2, -.6, mat("#0a1218", .18, coat=.6)); fr = box(195, 208, 101, 37, 9, 3, 5.6, mat("#33424b", .5, .3), 1); cut(fr, [box(195, 208, 95, 31, 6, -20, 40, mat("#000000"))])
    for c in L["cups"]: disc(c[0], c[1], 16.5, .5, 1.6, mat("#5d7377", .7))
    disc(L["rerolls"][0], L["rerolls"][1], 21, .5, 1.6, mat("#5d7377", .7))
    for y0, y1, x in ((116, 322, 4.2), (116, 384, 385.8)): box(x, (y0 + y1) / 2, 3, y1 - y0, 1.4, 3, 5, mat(YEL, .5, bump=.05), .5)
    for x, y in ((66, 12), (324, 12), (66, 326), (324, 326), (64, 106), (326, 106)): screw(x, y, 4, 3, x * .7 + y)
    # 引擎中间的连线
    for x in (133, 257): box(x, 208, 12, 2.4, .6, 3, 4.8, mat("#33424b", .5))
    shoot("panel", L["w"], L["h"])
def ice():
    I = L["ice"]; s = I["size"]; x, y, w, h = I["x"], I["y"], I["w"], I["h"]; cx, cy = x + w / 2, y + h / 2; hl = [(c, r) for r in I["rows"] for c in I["cols"]]
    o = box(cx, cy, w, h, 9, 3, 11, mat("#b7c9cf", .42, .4, bump=.06, scale=1.4, grain=.06, wear="#ffffff"), 1.6); cut(o, [box(c, r, s, s, 6, -20, 60, mat("#0f151a")) for c, r in hl] + [box(cx, I["track"], w - 24, 11, 4, 8, 60, mat("#0f151a"))]); box(cx, cy, w - 6, h - 6, 6, 1, 3.4, mat(DARK, .8)); box(cx, I["track"], w - 24, 11, 4, 7, 8.4, mat("#12191f", .5))
    for i, (c, r) in enumerate(hl): lamp(c, r, s, "blue" if i < 4 else "both", 4.6)
    for sx in (x + 7, x + w - 7):
        for sy in (y + 7, y + h - 7): screw(sx, sy, 11, 2.4, sx + sy)
    shoot("ice", w + 12, h + 12, cx, cy)
def bay(kind):
    w, h = L["w"], L["bay"]["h"]; b = L["bay"]; c = h / 2; H = []; lamps = []
    if kind == "fuel": lamps = [(b["socket"], "both")]; f0, f1 = b["fuel"]; H.append(lambda: box((f0 + f1) / 2, c, f1 - f0 + 12, 24, 7, -2, 40, mat("#0f151a")))
    if kind == "intern": lamps = [(b["train"][0], "blue"), (b["train"][1], "orange")]; H += [lambda x=x: box(x, c, 36, 40, 6, .5, 40, mat("#6d8488")) for x in b["interns"]]
    if kind == "alarm": H += [lambda x=x: box(x, c, 46, 42, 8, -2, 40, mat("#0f151a")) for x in b["alarms"]]
    H += [lambda x=x: box(x, c, L["size"], L["size"], 7, -4.4, 40, mat("#0f151a")) for x, _ in lamps]
    plate(w, h, [], H)
    for x, k in lamps: lamp(x, c, L["size"], k, -1.5); frame(x, c, L["size"], 4)
    if kind == "fuel": box((f0 + f1) / 2, c, f1 - f0 + 12, 24, 7, -3, -1.4, mat("#0c141a", .2, coat=.5))
    if kind == "intern":
        for x in b["interns"]: box(x, c, 37, 41, 6, -.6, .6, mat("#5d7377", .7))
    if kind == "alarm":
        for x in b["alarms"]: box(x, c, 47, 43, 8, -3, -1.4, mat("#10181e", .4))
    for x in (6, w - 6): screw(x, 7, 4, 2.2, x); screw(x, h - 7, 4, 2.2, x + 1)
    shoot("bay-" + kind, w, h)

def cube(c, face, v, side=36, ink="#ffffff", glow=0):
    z = side * .82; o = box(0, 0, side, side, side * .17, 0, z, mat(c, .24, coat=.55, bump=.012, scale=.25), side * .13); o.modifiers["b"].segments = 6
    if v: text(str(v), 0, -.2, side * .74, z - .25, mat(ink, .4), .5)
def bits():
    P = 52
    for name, c, ink, l in (("die-b", "#1748c9", "#ffffff", range(0, 7)), ("die-o", "#ee6510", "#ffffff", range(0, 7)), ("die-k", "#23272b", "#ffffff", range(0, 7))):
        for v in l: reset(); cube(c, 0, v, 38, ink); shoot(f"{name}{v}", P, P, 0, 0)
    for on in (0, 1): # 拨片开关：滑到右边露出左边的绿灯
        reset(); box(-9.5, 0, 17, 10.5, 3.5, 0, 1.2, mat("#42d13c" if on else "#1f3b22", .3, 0, 1.6 if on else 0, .6)); box(9.5, 0, 17, 10.5, 3.5, 0, 1.2, mat("#1f3b22" if on else "#10181d", .4)); x = 9.5 if on else -9.5; box(x, 0, 17, 11, 3, .8, 5.5, mat("#e4e8e6", .45, coat=.2), 1)
        for i in range(3):
            for j in range(3): disc(x + (i - 1) * 3.6, (j - 1) * 2.9, .85, 5, 6.1, mat("#7f8b8c", .5), .2, 14)
        shoot(f"switch{on}", 42, 16, 0, 0)
    reset(); cup(); shoot("coffee", 34, 34, 0, 0)
    reset(); globe(); shoot("reroll", 44, 44, 0, 0)
    reset(); plane("#f4f6f5"); shoot("plane", 40, 40, 0, 0)
    reset(); penguin(); shoot("penguin", 40, 40, 0, 0)
    for n, c in (("blue", "#2a7de0"), ("orange", "#ff8a14"), ("red", "#e0262b"), ("fuel", "#eceeea")):
        reset(); solid([(-6, -7), (4, -7), (8, 0), (4, 7), (-6, 7)], 0, 5, mat(c, .4, coat=.4), (0, 0), 1.2); [box(-2 + i * 2.6, 0, 1, 8, .4, 4.6, 5.8, mat("#ffffff" if n != "fuel" else "#8a9596", .5)) for i in range(2)]; shoot("mark-" + n, 20, 18, 0, 0)
    for v in range(0, 7): reset(); badge(v); shoot(f"intern{v}", 40, 44, 0, 0)
    reset(); horizon(); shoot("horizon", 124, 124, 0, 0)
def cup(): # 杯身照轮廓转一圈，不挖洞，免得杯底破面
    m = mat("#f7f5ef", .3, coat=.5); prof = [(9.6, 0), (10.6, .6), (11, 2), (11, 8.2), (10.6, 9), (9.8, 9), (9.3, 8.2), (9.2, 3)]; n = 72
    v = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for r, z in prof for k in range(n)]; me = bpy.data.meshes.new("cup"); me.from_pydata(v, [], [(a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k) for a in range(len(prof) - 1) for k in range(n)]); me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new("cup", me))
    disc(0, 0, 9.25, 5, 6.6, mat("#5a2c14", .45, coat=.3)); disc(0, 0, 8.2, 6.5, 6.7, mat("#7a4120", .5)); disc(-2.6, 2.8, 2.4, 6.6, 6.8, mat("#c08a56", .5)); arc(12.4, 0, 2.7, 5, -115, 115, 1.4, 6, m, 1, 30)
def globe():
    disc(0, 0, 19, 0, 4, mat("#e5ebeb", .35, .2, coat=.4), 1.2); disc(0, 0, 15.5, 3, 4.6, mat("#1b2b36", .4), .3)
    for k in range(3): # 三片弯箭头转成一圈
        a = 120 * k; arc(0, 0, 6, 11.4, a + 12, a + 92, 4.2, 6.2, mat("#f4f7f6", .35), .5, 18); t = math.radians(a + 92); r = 8.7; p = Vector((r * math.cos(t), r * math.sin(t))); d = Vector((-math.sin(t), math.cos(t))); q = Vector((math.cos(t), math.sin(t))); solid([tuple(p + q * 5.4), tuple(p + d * 7), tuple(p - q * 5.4)], 4.2, 6.2, mat("#f4f7f6", .35), (0, 0), .4)
    disc(0, 0, 3, 4.2, 6, mat(YEL, .4), .5, 30)
def plane(c):
    m = mat(c, .38, coat=.35); d = bpy.ops.mesh
    def ell(x, y, z, sx, sy, sz): d.primitive_uv_sphere_add(radius=1, segments=32, ring_count=20, location=(x, y, z)); o = bpy.context.object; o.scale = (sx, sy, sz); o.data.materials.append(m); o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons)); return o
    ell(0, 0, 5, 2.7, 16.5, 2.7)
    for s in (-1, 1):
        solid([(s * 1.5, 5), (s * 17, -3.6), (s * 17, -6), (s * 1.5, -2)][:: s], 4, 5.4, m, (0, 0), .4); solid([(s * 1, -11), (s * 6.4, -14.6), (s * 6.4, -16.2), (s * 1, -14.6)][:: s], 5, 6, m, (0, 0), .3); ell(s * 6.6, 3, 3.6, 1.25, 2.9, 1.25)
    solid([(-.5, -10), (.5, -10), (.5, -16), (-.5, -16)], 6, 10.5, m, (0, 0), .2); box(0, -12.6, 3.2, 1.5, .5, 6.9, 7.7, mat("#203748", .15, coat=1))
def penguin():
    d = bpy.ops.mesh
    def ell(x, y, z, sx, sy, sz, c, r=.5): d.primitive_uv_sphere_add(radius=1, segments=32, ring_count=20, location=(x, y, z)); o = bpy.context.object; o.scale = (sx, sy, sz); o.data.materials.append(mat(c, r, coat=.2)); o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons)); return o
    ell(0, -3, 5, 8.4, 11, 5, "#232b33"); ell(0, -4.2, 7.2, 6, 8.4, 4, "#f6f5ef"); ell(0, 9, 6, 6.4, 6.2, 5, "#232b33"); [ell(s * 2.6, 8.2, 9, 2.6, 3, 2, "#f6f5ef") for s in (-1, 1)]; [ell(s * 2.4, 8.8, 10.8, .8, .9, .6, "#14181c", .2) for s in (-1, 1)]; ell(0, 6.6, 10.8, 1.7, 1.2, 1.6, "#f29a1c"); [ell(s * 9, -1.6, 5, 2.1, 7, 1.8, "#232b33") for s in (-1, 1)]; [ell(s * 3.6, -14, 5, 3, 1.8, 1.8, "#f29a1c") for s in (-1, 1)]
def badge(v):
    box(0, 2, 31, 34, 5, 0, 3, mat("#6cc04a", .4, coat=.4), .9); box(0, 4, 24.5, 25, 3.4, 2.6, 3.6, mat("#f7f8f4", .5), .3); box(0, -15.6, 10, 5, 2, 1, 4.4, mat("#d9dedc", .3, .8), .8); box(0, -10.6, 8, 1.8, .8, 2.8, 3.3, mat("#2f6e22", .5))
    if v: text(str(v), 0, 4, 23, 3.6, mat("#1d2f3a", .5), .3)
    else: [box(x, y, 14, 2.2, 1, 3.4, 4, mat("#a9b4b2", .5)) for x, y in ((0, 0), (0, 5), (0, 10))]
def horizon():
    r = 58; seg = 90
    def half(a0, a1, c, z): return solid([(r * math.cos(math.radians(a0 + (a1 - a0) * i / seg)), r * math.sin(math.radians(a0 + (a1 - a0) * i / seg))) for i in range(seg + 1)], 0, z, mat(c, .5, bump=.02, scale=.2, coat=.25))
    half(0, 180, "#3f9fe0", 3); half(180, 360, "#8a5a34", 3); box(0, 0, r * 2 - 2, 1.8, .4, 2.6, 3.5, mat("#f6f4ec", .5))
    for i, w in ((1, 18), (2, 30), (3, 18)):
        for s in (-1, 1): box(0, s * i * 11, w, 1.3, .4, 2.6, 3.4, mat("#f6f4ec", .5))
    # 指着地平线刻度的白箭头
    solid([(-5, 41), (5, 41), (0, 54)], 2.6, 4, mat("#f6f4ec", .4), (0, 0), .4)
JOBS = {"panel": panel, "ice": ice, "bay-fuel": lambda: bay("fuel"), "bay-intern": lambda: bay("intern"), "bay-alarm": lambda: bay("alarm")}
os.makedirs(OUT, exist_ok=True)
for k, f in JOBS.items():
    if not ONLY or k in ONLY: reset(); f(); print("ok", k, flush=True)
if not ONLY or "bits" in ONLY: bits()
if ONLY and "cup" in ONLY: reset(); cup(); shoot("coffee", 34, 34, 0, 0)
