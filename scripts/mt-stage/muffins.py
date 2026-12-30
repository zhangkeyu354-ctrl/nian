"""松饼小人：每位玩家一只，手牌越多胀得越高，到十张就爆开。五档：0 刚倒进纸杯，4 吸爆。
用法：python muffins.py 输出目录 份数 第几份 [名字…]。Q=0.4 出小样。正面朝 -Y。"""
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gc-stage"))
from gear import *; from mathutils import noise; import random
Q = float(os.environ.get("Q", 1)); px = lambda v: int(v * Q)
# 纸杯色、饼身、焦边、配料
KIND = [
    ("#d8432f", "#e9b566", "#a8622a", "berry"), ("#2f6fb0", "#6b4029", "#3b2116", "choc"), ("#2f8a5b", "#a9b765", "#6d7a35", "almond"), ("#f1e6cf", "#e2938c", "#b0544f", "straw"),
    ("#7a4f8f", "#d9a05a", "#8f5426", "raisin"), ("#e2892b", "#f0cf7c", "#b98434", "lemon"), ("#3a3f4a", "#8f2f2c", "#561a1c", "velvet"), ("#58a5ab", "#e6bd7d", "#a4642f", "candy")]
def crumb(base, crust):
    """烤出来的饼身：顶上颜色深，裂口里浅，表面有细孔"""
    k = ("crumb", base)
    if k in kit.mats: return kit.mats[k]
    m = bpy.data.materials.new("crumb" + base); m.use_nodes = True; A, L = m.node_tree.nodes, m.node_tree.links; p = A["Principled BSDF"]
    tc, n1, n2, ramp, at, mx, b = A.new("ShaderNodeTexCoord"), A.new("ShaderNodeTexNoise"), A.new("ShaderNodeTexVoronoi"), A.new("ShaderNodeValToRGB"), A.new("ShaderNodeAttribute"), A.new("ShaderNodeMath"), A.new("ShaderNodeBump")
    at.attribute_name = "bake"; n1.inputs["Scale"].default_value = 5; n1.inputs["Detail"].default_value = 6; n2.inputs["Scale"].default_value = 26
    for n in (n1, n2): L.new(tc.outputs["Object"], n.inputs["Vector"])
    mx.operation = "MULTIPLY_ADD"; mx.inputs[1].default_value = .32; L.new(n1.outputs[0], mx.inputs[0]); L.new(at.outputs["Fac"], mx.inputs[2]); L.new(mx.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = .12; e[0].color = (*lin(mix(base, "#fff2cf", .45)), 1); e[1].position = 1.08 if False else 1.0; e[1].color = (*lin(crust), 1); q = e.new(.5); q.color = (*lin(base), 1)
    b.inputs["Strength"].default_value = .32; b.inputs["Distance"].default_value = .03; L.new(n2.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"]); L.new(ramp.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .62; p.inputs["Subsurface Weight"].default_value = .12; p.inputs["Subsurface Radius"].default_value = (.1, .05, .02); p.inputs["Coat Weight"].default_value = .16; p.inputs["Coat Roughness"].default_value = .35
    kit.mats[k] = m; return m
def cup(col):
    """压了褶的纸杯，杯口一圈微微外翻"""
    n, N = 28, 28 * 8; V, F = [], []; P = [(.40, 0), (.41, .02), (.50, .30), (.585, .58), (.605, .64)]
    for r, h in P:
        for i in range(N): a = 2 * pi * i / N; w = 1 + .035 * (abs(((i / 8) % 1) * 2 - 1) - .5) * (h > .01); V.append((math.sin(a) * r * w, -math.cos(a) * r * w, h))
    for k in range(len(P) - 1): F += [(k * N + i, k * N + (i + 1) % N, (k + 1) * N + (i + 1) % N, (k + 1) * N + i) for i in range(N)]
    F.append(tuple(range(N))[::-1]); m = paint(col, .72, .04, 30, .05); o = mesh(V, F, m, True); t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = .016; e = o.modifiers.new("e", "EDGE_SPLIT"); e.split_angle = .75; return o
R0 = [.55, .66, .78, .90, 1.02]; H = [.16, .42, .66, .92, 1.16]
def top(g, base, crust, seed):
    """蘑菇顶。g 是档位；返回一个函数：给出方向，得到表面上的点和法线"""
    R, h, z0 = R0[g], H[g], .60; n, k = 120, 60; noise.seed_set(seed + 1); V, F, B = [], [], []
    def at(a, t):
        """t 0 在杯口边，1 在头顶"""
        p = t * pi / 2; over = .13 * g / 4 * math.sin(min(1, t * 3.2) * pi); r = R * math.cos(p) ** (.62 if g > 1 else .8); z = z0 + h * math.sin(p) ** .92 - over * .9 * (1 - t)
        if t < .16: r = .57 + (r - .57) * math.sin(t / .16 * pi / 2) if g else r * (1 - .0)
        q = Vector((math.sin(a) * r, -math.cos(a) * r, z)); d = Vector((q.x, q.y, (z - z0) * .8)).normalized() if q.length else Vector((0, 0, 1))
        w = noise.noise(q * 2.1 + Vector((seed * 3, 0, 0))) * .10 + noise.noise(q * 5.2) * .035; w *= .3 + .7 * g / 4; ck = max(0, 1 - abs(noise.noise(q * 1.7 + Vector((0, seed * 5, 2)))) * 9) * (g >= 2) * min(1, t * 3) ; return q + d * (w - ck * .03), ck, d
    for j in range(k + 1):
        for i in range(n): a = 2 * pi * i / n; q, c, _ = at(a, j / k * .999); V.append(q); B.append(max(0, min(1, .26 + .1 * g + .26 * math.sin(j / k * pi / 2) - c * .34)))
    for j in range(k): F += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    F.append(tuple(k * n + i for i in range(n))); o = mesh(V, F, crumb(base, crust), True); at_ = o.data.attributes.new("bake", "FLOAT", "POINT"); [setattr(at_.data[i], "value", x) for i, x in enumerate(B)]; smooth(o, 1); return at
def bits(kind, at, g, rnd):
    """配料：避开脸的位置撒，用法线摆正"""
    spots = []; want = {"berry": 9, "choc": 20, "almond": 13, "straw": 7, "raisin": 14, "lemon": 5, "velvet": 1, "candy": 34}[kind]
    want = int(want * (.5 + g * .14)) if kind != "velvet" else 1; tries = 0
    while len(spots) < want and tries < 900:
        tries += 1; a = rnd.uniform(-pi, pi); t = rnd.uniform(.30, .97) ** .8; q, _, d = at(a, t)
        if abs(a) < .62 and t < .66: continue
        if any((q - s[0]).length < {"choc": .15, "candy": .11, "almond": .2, "raisin": .17}.get(kind, .27) for s in spots): continue
        spots.append((q, d))
    for i, (q, d) in enumerate(spots):
        b = have(); s = rnd.uniform(.85, 1.15)
        if kind == "berry": m = mat("bb", "#33406f", .38, 0, .25); ball(0, 0, .03, .105 * s, m, (1, 1, .9), 4); torus(0, 0, .118 * s, .035, .012, mat("bb2", "#1f2850", .5))
        elif kind == "choc": lathe([(0, 0), (.062, 0), (.066, .02), (.045, .06), (.014, .1), (0, .104)], mat("ch", "#2a140d", .3, 0, .35), n=24)
        elif kind == "almond": o = ball(0, 0, .015, .1, paint("#f0dcb0", .6, .08, 20, .05), (1, .62, .16), 4)
        elif kind == "straw":
            m = mat("st", "#c8242c", .28, 0, .4); lathe([(0, -.02), (.10, .0), (.115, .05), (.08, .13), (.03, .19), (0, .2)], m, n=32); [ball(math.cos(x * 2.4) * (.108 - x * .008), math.sin(x * 2.4) * (.108 - x * .008), .03 + x * .017, .009, mat("sd", "#f2cf6a", .5), (1, 1, 1.5), 2) for x in range(9)]
        elif kind == "raisin": ball(0, 0, .02, .075 * s, mat("rs", "#3a1c22", .45, 0, .2), (1.25, .8, .7), 3)
        elif kind == "lemon": lathe([(0, 0), (.125, 0), (.13, .012), (.125, .028), (0, .028)], lacq("#f0b81f"), n=40); lathe([(0, .028), (.108, .028), (.108, .033), (0, .033)], mat("lm", "#fae08a", .3, 0, .3), n=40); [rod((0, 0, .036), (math.cos(x) * .1, math.sin(x) * .1, .036), .006, mat("lw", "#fff6da", .5)) for x in [j * pi / 3 for j in range(6)]]
        elif kind == "candy": rod((-.04, 0, .012), (.04, 0, .012), .016, lacq(["#d8432f", "#2f6fb0", "#f3c233", "#f7f1e4", "#2f8a5b"][i % 5]))
        else: pass
        if kind != "velvet":
            e = group(b, q, (0, 0, 0)); e.rotation_mode = "QUATERNION"; e.rotation_quaternion = d.to_track_quat("Z", "Y") @ __import__("mathutils").Euler((0, 0, rnd.uniform(0, 6))).to_quaternion()
    if kind == "velvet":  # 红丝绒：顶上一坨奶油
        q, _, _ = at(0, .999); w = mat("cream", "#fbf1df", .42, 0, .2); k = .5 + g * .13; c = have(); P = []
        for i in range(0, 120): u = i / 119; a = u * 2 * pi * 3.1; r = .34 * (1 - u) ** .8; P.append((math.cos(a) * r, math.sin(a) * r, u * .42))
        pipe(P, .115, w, 3); ball(0, 0, .06, .3, w, (1, 1, .5), 4); ball(0, 0, .46, .1, lacq("#c8242c"), sub=4); group(c, q + Vector((0, 0, -.07)), (0, 0, 0), k)
def face(at, g, mood):
    """两只黑眼睛一张嘴，贴在饼身正面。爆开那档张大嘴"""
    k = mat("eye", "#1d1512", .16, 0, .8); w = mat("glint", "#ffffff", .3); t = [.55, .42, .36, .32, .30][g]; s = [.8, .95, 1.05, 1.15, 1.25][g]; sp = [.17, .19, .21, .22, .23][g]
    R = R0[g]
    for q in (-1, 1):
        p, _, d = at(q * sp / R * 1.05, t); ball(p.x, p.y - .012, p.z, .058 * s, k, (.86, .6, 1.18 if mood != "wow" else 1.35), 4); ball(p.x - .018 * s, p.y - .046 * s, p.z + .026 * s, .015 * s, w, sub=3)
        c, _, _ = at(q * sp / R * 1.95, t - .09); ball(c.x, c.y + .028, c.z, .062 * s, mat("cheek", "#e0705a", .7), (1, .6, .68), 3)
    p, _, d = at(0, t - (.1 if g else .16)); y = p.y - .012
    if mood == "wow": ball(p.x, y + .01, p.z - .04, .10 * s, mat("mth", "#4a1613", .5), (.95, .5, 1.1), 4); ball(p.x, y - .022, p.z - .09, .055 * s, mat("tng", "#d9574c", .4), (1.05, .5, .6), 3)
    elif mood == "flat": pipe([(-.045 * s, y, p.z), (.045 * s, y, p.z)], .012 * s, k)
    else: a = .06 * s; pipe([(-a, y + .004, p.z + .022), (0, y - .008, p.z - .02 * s), (a, y + .004, p.z + .022)], .013 * s, k)
def muffin(i, g):
    c, base, crust, kind = KIND[i]; rnd = random.Random(i * 31 + 5); cup(c); at = top(g, base, crust, i + 1); bits(kind, at, g, rnd); face(at, g, ["flat", "smile", "smile", "smile", "wow"][g])
def job(i, g):
    def go(): scene(px(420), px(480), 2.24, (0, 0, .92), tilt=76, samples=40, exposure=-.25, key=.92); muffin(i, g)
    return go
JOBS = {f"m{i}{g}": job(i, g) for i in range(8) for g in range(5)}
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]: JOBS[k](); shoot(os.path.join(out, k + ".png"))
