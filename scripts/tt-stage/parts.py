"""时序谜局的钟：表壳、六片珐琅时段、行星齿轮、指针、沙影雀、皮面桌子。每个零件单独渲染、单独在网页里动。
正上方看，1 个单位是表盘半径。用法：python parts.py 输出目录 [名字…]。借用无间风云的灯和材质（gc-stage/gckit.py）。"""
import sys, os, math; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gc-stage"))
from gckit import *
out = sys.argv[1]; only = sys.argv[2:]; os.makedirs(out, exist_ok=True)
def stage(px, width, at=(0, 0, 0), py=None, samples=40, key=.62, alpha=True, exposure=0):
    scene(px, py or px, width, at, tilt=0, samples=samples, key=key, alpha=alpha, exposure=exposure)
    # 头顶一大片柔光，让黄铜有面可反射；转起来的零件也不会看出光在转
    d = bpy.data.lights.new("top", "AREA"); d.energy = 150; d.size = 5; d.shape = "DISK"; d.color = lin("#fff4e0"); o = put(bpy.data.objects.new("top", d)); o.location = Vector(at) + Vector((.6, .9, 6))
brass = lambda: mat("brass", "#d9a04a", .3, 1, .15)
pale = lambda: mat("pale", "#efc983", .34, 1, .1)
bronze = lambda: mat("bronze", "#6b4a2b", .42, 1)
dark = lambda: mat("dark", "#2a2430", .5, .7)
def enamel(name, col, coat=.0, spec=.12, rough=.34):
    m = mat(name, col, rough, 0, coat); m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = spec; return m
ivory = lambda c="#ecdcb6": enamel("ivory", c, .08)
blue = lambda: enamel("blue", "#2a62c9", .1, .2, .3)
red = lambda: enamel("red", "#c22a1a", .1, .2, .3)
def ring_poly(r0, r1, a0, a1, n=48): return [(r1 * math.cos(a0 + (a1 - a0) * i / n), r1 * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)] + [(r0 * math.cos(a1 + (a0 - a1) * i / n), r0 * math.sin(a1 + (a0 - a1) * i / n)) for i in range(n + 1)]
def flat(P, h, m, z=0, bevel=.008, seg=3):
    """平躺的一片，轮廓 P，底在 z"""
    n = len(P); V = [(x, y, z) for x, y in P] + [(x, y, z + h) for x, y in P]
    o = mesh(V, [list(range(n - 1, -1, -1)), list(range(n, 2 * n))] + [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)], m)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = seg; b.limit_method = "ANGLE"; b.angle_limit = .7
    for f in o.data.polygons: f.use_smooth = True
    w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = True; return o
def tube(r0, r1, h, m, z=0, bevel=.008, n=192):
    """圆环，四边倒角"""
    b = bevel; return lathe([(r0, z), (r0, z + h - b), (r0 + b * .3, z + h - b * .3), (r0 + b, z + h), (r1 - b, z + h), (r1 - b * .3, z + h - b * .3), (r1, z + h - b), (r1, z)], m, n=n, sub=0)
def cutgear(T, m0, r_in, h, mt, z=0, spokes=5, inside=False, hub=.03, phase=0):
    """渐开线省成梯形齿；r_in 是轮缘内径。0 号齿朝正右"""
    r = T * m0 / 2; hi, lo = (r + m0 * .9, r - m0 * 1.1) if not inside else (r - m0 * .9, r + m0 * 1.1); P = []
    for i in range(T):
        for f, q in ((-.30, lo), (-.17, hi), (.17, hi), (.30, lo)): a = 2 * pi * (i + f) / T + phase; P.append((q * math.cos(a), q * math.sin(a)))
    K = len(P); Q = [(r_in * math.cos(math.atan2(y, x)), r_in * math.sin(math.atan2(y, x))) for x, y in P]
    V = [(x, y, z) for x, y in P] + [(x, y, z + h) for x, y in P] + [(x, y, z) for x, y in Q] + [(x, y, z + h) for x, y in Q]
    F = [[i, (i + 1) % K, (i + 1) % K + K, i + K] for i in range(K)] + [[i + K, (i + 1) % K + K, (i + 1) % K + 3 * K, i + 3 * K] for i in range(K)] + [[i + 3 * K, (i + 1) % K + 3 * K, (i + 1) % K + 2 * K, i + 2 * K] for i in range(K)]
    if inside: F = [f[::-1] for f in F]
    o = mesh(V, F, mt); b = o.modifiers.new("b", "BEVEL"); b.width = m0 * .13; b.segments = 2; b.limit_method = "ANGLE"; b.angle_limit = .6
    if spokes:
        for i in range(spokes):
            a = 2 * pi * i / spokes; c, s = math.cos(a), math.sin(a); w0, w1 = hub * .62, hub * .36; L0, L1 = hub * .8, r_in + m0 * .2
            flat([(L0 * c - s * -w0, L0 * s + c * -w0), (L1 * c - s * -w1, L1 * s + c * -w1), (L1 * c - s * w1, L1 * s + c * w1), (L0 * c - s * w0, L0 * s + c * w0)], h * .7, mt, z, .004)
        cyl(0, 0, z, hub * 1.35, h * 1.15, mt, .005, n=48); cyl(0, 0, z + h, hub * .7, h * .6, red(), .006, n=32)
    return o
M0 = 1 / 70   # 84 齿太阳轮、21 齿行星轮、126 齿外圈：六个行星轮刚好都咬得上
def navy(): return enamel("navy", "#14234c")
def star(x, y, z, r, m, k=4, sh=.36, rot=0): return flat([((r if i % 2 == 0 else r * sh) * math.cos(pi * i / k + rot + pi / 2) + x, (r if i % 2 == 0 else r * sh) * math.sin(pi * i / k + rot + pi / 2) + y) for i in range(2 * k)], .006, m, z, 0)
def strip(A, B, m, z):
    """两条同样多点的闭合线之间铺一条细边"""
    n = len(A); return mesh([(x, y, z) for x, y in A] + [(x, y, z) for x, y in B], [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)], m)
def case():
    """表壳：外圈、底板、六根齿轮轴"""
    d = mat("plate", "#4a3a34", .5, 1); cyl(0, 0, -.3, .97, .04, d, .004, n=200)
    for r in (.60, .90): tube(r - .004, r + .004, .008, brass(), -.262, .002)
    for i in range(6):
        for q in (-1, 1): a = pi / 2 + i * pi / 3 + q * .30; cyl(.75 * math.cos(a), .75 * math.sin(a), -.262, .022, .014, brass(), .004, n=32); o = box(0, 0, 0, .032, .006, .02, dark(), .001); o.location = (.75 * math.cos(a), .75 * math.sin(a), -.25); o.rotation_euler = (0, 0, a * 3.1)
        a = i * pi / 3 + pi / 2; tube(.125, .134, .006, brass(), -.262, .002).location = (.75 * math.cos(a), .75 * math.sin(a), 0)
        a += pi / 6; star(.75 * math.cos(a), .75 * math.sin(a), -.262, .05, brass(), 6, .5, a)
    lathe([(.925, -.28), (.925, .02), (.932, .035), (.945, .04), (.95, .055), (.965, .075), (.99, .08), (1.015, .07), (1.03, .045), (1.035, .01), (1.05, 0), (1.055, -.02), (1.055, -.3)], brass(), n=224, sub=1)
    for i in range(60):
        a = 2 * pi * i / 60; big = i % 10 == 5
        if big: continue
        o = box(0, 0, 0, .036, .006, .012, dark(), .002); o.location = (.985 * math.cos(a + pi / 2), .985 * math.sin(a + pi / 2), .073); o.rotation_euler = (0, 0, a + pi / 2)
    for i in range(6):
        a = pi / 2 + pi / 6 + i * pi / 3; x, y = .99 * math.cos(a), .99 * math.sin(a); cyl(x, y, .055, .03, .035, pale(), .008, n=40); o = box(0, 0, 0, .042, .007, .02, dark(), .001); o.location = (x, y, .086); o.rotation_euler = (0, 0, a * 2.3)
def well():
    """打开以后的钟心：一口夜空色的浅盘"""
    lathe([(0, -.2), (.3, -.195), (.48, -.17), (.56, -.10), (.56, -.3)], navy(), n=192, sub=1)
    for r in (.20, .33, .455): tube(r - .003, r + .003, .008, brass(), -.196 if r < .3 else -.19 if r < .4 else -.174, .002)
    random = __import__("random").Random(7)
    for i in range(72): a = 2 * pi * i / 72; o = box(0, 0, 0, .03 if i % 6 == 0 else .014, .004, .008, brass(), .001); o.location = (.478 * math.cos(a), .478 * math.sin(a), -.166); o.rotation_euler = (0, 0, a)
    for i in range(34): a, r = random.uniform(0, 2 * pi), random.choice((.26, .29, .38, .41, .425)); star(r * math.cos(a), r * math.sin(a), -.183, random.uniform(.007, .018), pale())
def seg(i, r0, r1, pad, n=40, g=.012):
    a = pi / 2 - i * pi / 3; w = pi / 6; k0, k1 = w - (g + pad) / r0, w - (g + pad) / r1
    return [(r1 * math.cos(a - k1 + 2 * k1 * j / n), r1 * math.sin(a - k1 + 2 * k1 * j / n)) for j in range(n + 1)] + [(r0 * math.cos(a + k0 - 2 * k0 * j / n), r0 * math.sin(a + k0 - 2 * k0 * j / n)) for j in range(n + 1)]
def tile(i, tone="#ecdcb6"):
    """一片时段：黄铜托，上面一层微微鼓的象牙白珐琅，边上一圈细线"""
    flat(seg(i, .588, .918, 0), .07, brass(), -.05, .012); flat(seg(i, .607, .899, .018), .028, ivory(tone), .012, .014, 4)
    strip(seg(i, .622, .884, .033), seg(i, .628, .878, .039), brass(), .0412)
def back(i):
    """时段翻过来的背面：夜空，一片一个月相，盈亏连成一圈。原地画，网页里再翻"""
    flat(seg(i, .588, .918, 0), .07, brass(), -.05, .012); flat(seg(i, .607, .899, .018), .028, navy(), .012, .014, 4)
    strip(seg(i, .622, .884, .033), seg(i, .628, .878, .039), pale(), .0412)
    a = pi / 2 - i * pi / 3; X, Y = (math.sin(a), -math.cos(a)), (math.cos(a), math.sin(a)); at = lambda u, v: (.755 * Y[0] + u * X[0] + v * Y[0], .755 * Y[1] + u * X[1] + v * Y[1])
    R = .082; T = [math.cos(pi * j / 24) for j in range(25)]; k = (1.0, .5, -.15, -1.0, -.15, .5)[i]; s = 1 if i < 4 else -1   # 满月、凸月、弦月、新月
    if i == 3: tube(R - .006, R, .008, pale(), .040, .002).location = (*at(0, 0), 0)
    else: flat([at(s * R * math.sin(pi * j / 24), -R * math.cos(pi * j / 24)) for j in range(25)] + [at(-s * k * R * math.sin(pi * (24 - j) / 24), -R * math.cos(pi * (24 - j) / 24)) for j in range(1, 24)], .010, pale(), .038, .003)
    q = __import__("random").Random(i + 3)
    for u, v, r in [(-.19, .05, .026), (.2, -.03, .03), (-.15, -.075, .014), (.145, .085, .015), (-.27, .0, .013), (.28, .075, .017), (-.255, .095, .010), (.12, -.095, .010), (.24, .03, .008), (-.13, .1, .008)]: x, y = at(u + q.uniform(-.015, .015), v + q.uniform(-.012, .012)); star(x, y, .0405, r, pale(), 4, .3, a - pi / 2)
def ring():
    """压住钟心画的一圈"""
    tube(.545, .592, .06, brass(), .0, .014); tube(.533, .55, .05, dark(), -.01, .004); torus(0, 0, .06, .568, .006, pale())
    for i in range(12): a = 2 * pi * i / 12; ball(.568 * math.cos(a), .568 * math.sin(a), .058, .011, pale(), sub=3)
def hub(): stage(700, 1.3); ring()
def dial():
    """合着的整面钟，平时摆在桌上的就是它"""
    stage(1200, 2.16, samples=56); case(); ring(); [tile(i) for i in range(6)]
def orb(kind):
    if kind == "sun":
        stage(420, .56, samples=56); m = brass()
        for i in range(24): a = 2 * pi * i / 24; L = .25 if i % 2 == 0 else .19; w = .026; c, s = math.cos(a), math.sin(a); o = mesh([(.1 * c + s * w, .1 * s - c * w, .0), (.1 * c - s * w, .1 * s + c * w, .0), (L * c, L * s, .0), (.1 * c, .1 * s, .035)], [(0, 2, 3), (2, 1, 3)], m if i % 2 == 0 else pale())
        ball(0, 0, .03, .128, mat("gold", "#e8a93c", .22, 1, .5), (1, 1, .7), 5); torus(0, 0, .05, .128, .008, pale())
    if kind == "moon": stage(220, .22, samples=56); ball(0, 0, 0, .095, mat("silver", "#d9dde6", .3, .85, .3), (1, 1, .9), 5); [cyl(x, y, .073 * (1 - (x * x + y * y) * 40), r, .012, mat("sil2", "#aab2c4", .42, .85), .004, n=32) for x, y, r in ((.03, .03, .02), (-.035, .01, .014), (.005, -.04, .017))]
    if kind == "earth": stage(180, .16, samples=56); ball(0, 0, 0, .066, mat("enam", "#1f7f74", .2, 0, .9), sub=5); torus(0, 0, 0, .066, .005, brass())
def hoop(r):
    """浑天仪的一圈，边上刻着度数"""
    stage(700, 1.08); tube(r - .019, r, .016, brass(), 0, .004)
    for i in range(72): a = 2 * pi * i / 72; o = box(0, 0, 0, .012, .0028, .004, dark(), 0); o.location = ((r - .0095) * math.cos(a), (r - .0095) * math.sin(a), .0165); o.rotation_euler = (0, 0, a)
def sun(): stage(760, 1.36); cutgear(84, M0, .545, .05, brass(), 0, 0)
def planet(): stage(260, .36); cutgear(21, M0, .105, .05, pale(), 0, 5, hub=.026)
def outer(): stage(1000, 1.94); cutgear(126, M0, .945, .05, brass(), 0, 0, inside=True)
def hand(kind):
    """指针朝上，转轴在原点"""
    stage(240, .36, (0, .24, 0), 880, samples=48)
    if kind == "main":
        m = brass(); flat(curve([(-.013, .05), (-.016, .2), (-.03, .3), (-.052, .345), (-.03, .372), (-.012, .40), (-.017, .47), (0, .61), (.017, .47), (.012, .40), (.03, .372), (.052, .345), (.03, .3), (.016, .2), (.013, .05)], 5), .02, m, .06, .006)
        torus(0, .345, .075, .036, .0085, pale()); ball(0, .345, .07, .013, red(), sub=3); flat(curve([(-.012, -.04), (-.03, -.1), (-.034, -.14), (0, -.165), (.034, -.14), (.03, -.1), (.012, -.04)], 5), .018, m, .06, .006)
        cyl(0, 0, .05, .062, .03, m, .01, n=64); torus(0, 0, .082, .046, .005, pale()); cyl(0, 0, .08, .03, .03, blue(), .012, n=48)
    elif kind == "second":
        m = blue(); flat(curve([(-.008, .03), (-.009, .3), (-.022, .44), (0, .60), (.022, .44), (.009, .3), (.008, .03)], 5), .014, m, .035, .005); torus(0, -.09, .042, .03, .008, m); flat([(-.007, -.06), (.007, -.06), (.007, 0), (-.007, 0)], .014, m, .035, .003); cyl(0, 0, .03, .04, .02, m, .008, n=48); ball(0, .40, .045, .010, pale(), sub=3)
def bar():
    """两头都指的秒针"""
    stage(200, .30, (0, 0, 0), 880, samples=48); m = red()
    for s in (1, -1): flat([(x, y * s) for x, y in curve([(-.010, .02), (-.013, .40), (-.045, .455), (-.04, .50), (0, .60), (.04, .50), (.045, .455), (.013, .40), (.010, .02)], 4)][::s], .018, m, .03, .006); cyl(0, .49 * s, .046, .016, .012, pale(), .004, n=32)
    cyl(0, 0, .03, .046, .026, m, .01, n=48); cyl(0, 0, .055, .02, .012, pale(), .004, n=32)
def bird():
    """沙影雀：漆成青绿的小木雀，头朝上，翅膀和尾巴一根根羽毛叠着"""
    stage(420, 1.3, samples=56); t, t2, l, y = mat("teal", "#0f6b61", .26, 0, .8), mat("teal2", "#1d8a7b", .28, 0, .8), mat("lite", "#a9dcbf", .3, 0, .6), mat("beak", "#e6a93a", .3, .3, .5)
    def feather(x, y0, ang, L, w, z, m, tip=None):
        c, s = math.cos(ang), math.sin(ang); f = lambda u, v: (x + u * c - v * s, y0 + u * s + v * c)
        P = curve([(0, -w * .5), (L * .55, -w), (L * .92, -w * .55), (L, 0), (L * .92, w * .55), (L * .55, w), (0, w * .5)], 5); flat([f(u, v) for u, v in P], .035, m, z, .012)
        pipe([(*f(L * .12, 0), z + .037), (*f(L * .5, 0), z + .039), (*f(L * .8, 0), z + .037)], .0055, l)
    for s in (1, -1):
        A = (lambda d: math.radians(d)) if s > 0 else (lambda d: pi - math.radians(d))
        for k, (d, L) in enumerate(((26, .56), (12, .54), (-3, .48), (-19, .40), (-37, .31))): feather(.07 * s, .10 - k * .022, A(d), L, .052, .02 + (4 - k) * .012, t if k % 2 == 0 else t2)
        for k, (d, L) in enumerate(((24, .30), (2, .27), (-22, .21))): feather(.05 * s, .10 - k * .03, A(d), L, .046, .10 + (2 - k) * .012, t2 if k % 2 == 0 else t)
        feather(.02 * s, -.18, A(-68), .30, .045, .03, t); feather(.01 * s, -.18, A(-80), .22, .04, .05, t2)
    ball(0, .0, .10, .115, t, (.86, 1.85, .8), 4); ball(0, .235, .13, .092, t2, (1, 1.05, .9), 4)
    flat([(-.03, .30), (0, .41), (.03, .30)], .04, y, .10, .008); pipe([(0, -.12, .185), (0, -.02, .195), (0, .10, .19)], .010, l)
    for s in (1, -1): ball(.05 * s, .27, .19, .018, mat("eye", "#fbf3df", .2, 0, 1), sub=3); ball(.052 * s, .275, .204, .009, black(), sub=2)
def one(px, w, f, *a): stage(px, w); f(*a)
JOBS = {"dial": dial, "case": lambda: one(1100, 2.16, case), "well": lambda: one(620, 1.12, well), "hub": hub, "sun": sun, "planet": planet, "outer": outer, "hand": lambda: hand("main"), "second": lambda: hand("second"), "bar": bar, "bird": bird,
        "orb-sun": lambda: orb("sun"), "orb-moon": lambda: orb("moon"), "orb-earth": lambda: orb("earth"), "hoop1": lambda: hoop(.52), "hoop2": lambda: hoop(.44), "hoop3": lambda: hoop(.36),
        **{f"tile{i}": (lambda i=i: one(900, 2.16, tile, i)) for i in range(6)}, **{f"back{i}": (lambda i=i: one(900, 2.16, back, i)) for i in range(6)}}
if __name__ == "__main__":
    for k in only or JOBS: JOBS[k](); shoot(os.path.join(out, k + ".png")); print("done", k, flush=True)
