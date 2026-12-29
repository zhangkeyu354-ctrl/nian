"""牌框、珐琅章、牌背、夺心魔虫、竞技场。用法同 cast.py：python table.py 输出目录 份数 第几份 [名字…]
牌框的尺寸：牌宽 3.6；小牌高 4.5，大牌高 5.0；画布左右上下各多留 .3。"""
from flesh import *
INK, COPPER, PLUM, MAG = "#1d1a2b", "#c98238", "#4a1c4d", "#c03a86"
cop = lambda: mat("cop", "#d08a42", .28, .9, .2)
def flat(w, h, samples=48, alpha=True, k=200, e=0): X, Y = int(w * k * Q), int(h * k * Q); scene(X, Y, w, (0, 0, 0), tilt=90, samples=int(os.environ.get("SAMP", samples)), alpha=alpha, exposure=-.05 + e); s = bpy.context.scene; s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("TH", 1))
def rr(w, h, r, n=9, cx=0, cz=0): return [(cx + sx * (w / 2 - r) + r * math.cos(a), cz + sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)) for a in [a0 + pi / 2 / (n - 1) * i for i in range(n)]]
def loop(rows, m):
    """rows: [(闭合轮廓, y)…] 一圈圈接起来"""
    n = len(rows[0][0]); V = [(a, y, b) for P, y in rows for a, b in P]; F = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(len(rows) - 1) for i in range(n)]; return mesh(V, F, m, True)
def slate(): return paint("#26213a", .5, .12, 5, .3)
def ring(H):
    def go():
        flat(4.2, H + .6); a = lambda d, r: rr(3.6 - d, H - d, r); loop([(a(0, .24), .05), (a(0, .24), -.05), (a(.04, .22), -.09), (a(.13, .18), -.09), (a(.17, .16), -.06)], slate()); loop([(a(.17, .16), -.05), (a(.18, .155), -.085), (a(.225, .13), -.085), (a(.24, .12), -.02)], cop())
    return go
def tentacle(P, r=.05, side=(0, -1, 0), n=12, col="#a93280", tip="#6d2166", vox=.02, lo=None, hi=None, suck=True, k=.05, sc="#f0a9cd"):
    X = np.array(P); c = Clay(lo or X[:, :3].min(0) - .4, hi or X[:, :3].max(0) + .4, vox); c.rope(P, col, k, n=10, tip=tip); c.bake(hide(.26, .12, 14, "skin", sss=.15, wet=True, mottle=.16), lump=.0)
    if suck: suckers(P, side, r, sc, n)
def plate_(H, h):
    """牌面下半截的石板：上沿一道铜边，角上缠着一条触手"""
    def go():
        flat(4.2, H + .6); z0 = -H / 2; w = 3.6 - .30; big = h > 1; P = rr(w, h - .15, .13, cx=0, cz=z0 + .15 + (h - .15) / 2); loop([(P, .1), (P, -.13), (rr(w - .04, h - .19, .12, cz=z0 + .15 + (h - .15) / 2), -.16), (rr(w - .3, h - .45, .05, cz=z0 + .15 + (h - .15) / 2), -.16)], slate()); mesh([(a, -.159, b) for a, b in rr(w - .1, h - .25, .1, cz=z0 + .15 + (h - .15) / 2)], [tuple(range(36))[::-1]], slate())
        q = rr(w - .09, h - .24, .09, cz=z0 + .15 + (h - .15) / 2); pipe([(a, -.165, b) for a, b in q], .017, cop(), 1, True)
        if big: pipe([(-w / 2 + .12, -.165, z0 + h - .47), (w / 2 - .12, -.165, z0 + h - .47)], .012, cop())
        X = w / 2; T = [(X - .25, .3, z0 + .15, .13), (X + .10, .15, z0 + .18, .14), (X + .20, -.10, z0 + .42, .125), (X + .10, -.28, z0 + .70, .10), (X - .05, -.26, z0 + .88, .07), (X - .19, -.25, z0 + .86, .05), (X - .20, -.25, z0 + .74, .03)] if big else [(X - .2, .3, z0 + .10, .10), (X + .10, .12, z0 + .12, .11), (X + .18, -.12, z0 + .30, .095), (X + .09, -.27, z0 + .50, .07), (X - .04, -.25, z0 + .60, .05), (X - .13, -.25, z0 + .52, .025)]
        tentacle(T, .03, (-.75, -.65, 0), 8 if big else 6)
    return go
def gem():
    """力量：一只眼睛形状的紫宝石，镶铜"""
    flat(1.5, 1.2, 64, k=280); L = lambda w, h: [(w * math.cos(t), h * math.sin(t) * abs(math.sin(t)) ** .35) for t in [2 * pi * i / 64 for i in range(64)]]
    loop([(L(.70, .50), .06), (L(.70, .50), -.05), (L(.66, .465), -.1), (L(.60, .42), -.09), (L(.57, .395), -.02)], cop()); g = mat("gemm", "#7a1f62", .12, .1, 1); n = 64; V = []; R = 8
    for j in range(R + 1): t = 1 - j / R; V += [(a * t, -.03 - .13 * (1 - t ** 2.4), b * t) for a, b in L(.585, .405)]
    F = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(R) for i in range(n)]; mesh(V, F, g, True); loop([(L(.43, .30), -.12), (L(.42, .29), -.165), (L(.40, .275), -.165), (L(.39, .265), -.14)], mat("gemr", "#e0609f", .2, .1, .8))
ICON = {
    "hunter": lambda w: [torus(0, -.1, 0, .20, .028, w, R90)] + [rod((math.cos(a) * .12, -.1, math.sin(a) * .12), (math.cos(a) * .33, -.1, math.sin(a) * .33), .028, w) for a in (0, pi / 2, pi, 3 * pi / 2)] + [ball(0, -.1, 0, .05, w)],
    "sneaky": lambda w: [plate(curve([(-.34, .10), (-.18, .16), (0, .09), (.18, .16), (.34, .10), (.30, -.10), (.14, -.15), (0, -.04), (-.14, -.15), (-.30, -.10)], 5), .07, w, 0, -.09, 0, .015)] + [plate(curve([(q * .06, 0), (q * .15, .065), (q * .25, .03), (q * .15, -.05)], 4), .06, lacq(PLUM), 0, -.12, .015, .004) for q in (-1, 1)],
    "frenzy": lambda w: [plate([(x - .10, .30), (x - .02, .31), (x + .035, .0), (x - .02, -.32), (x - .055, 0)], .07, w, 0, -.09, 0, .012, (0, .32, 0)) for x in (-.15, .03, .21)],
    "poisonous": lambda w: [plate(curve([(0, .34), (.10, .14), (.19, -.05), (.14, -.24), (0, -.30), (-.14, -.24), (-.19, -.05), (-.10, .14)], 5), .08, w, 0, -.09, 0, .02), ell((.055, -.15, -.12), (.035, .02, .07), lacq("#4c9a3a"), (0, .35, 0))],
    "tough": lambda w: [plate([(a * .56, b * .56) for a, b in curve(SHIELD, 4)], .08, w, 0, -.09, 0, .02), plate([(a * .30, b * .30) for a, b in curve(SHIELD, 4)], .05, lacq("#2f6f9a"), 0, -.13, 0, .01)]}
PIN = {"hunter": "#b5341f", "sneaky": "#5a3f9a", "frenzy": "#d5701a", "poisonous": "#4c9a3a", "tough": "#2f6f9a"}
def pin(k):
    def go(): flat(1.16, 1.16, 64, k=160); ycyl(0, 0, 0, .53, .12, cop(), .035, 96); ycyl(0, -.06, 0, .455, .05, lacq(PIN[k]), .012, 96); ICON[k](mat("enam", "#fff6de", .25, 0, .8))
    return go
def bug(k=1, mood="wild", at=(0, 0, 0), turn=0):
    """夺心魔虫：一颗长了独眼的紫脑子，拖着一把触手"""
    p, d, l = "#b23a86", "#7a2470", "#e58bb8"; b = have(); c = Clay((-1.75, -1.4, -1.5), (1.75, 1.3, 1.6), .024); c.egg((0, .05, .42), (.82, .74, .72), p, .1)
    rn = np.random.default_rng(4)
    for q in (-1, 1):  # 脑回
        for j in range(7):
            a0 = .25 + j * .42; P = []
            for i in range(9): t = i / 8; th = .18 + t * 1.25 + .16 * math.sin(t * 9 + j * 2); ph = a0 + .20 * math.sin(t * 7 + j); P.append((q * math.sin(th) * math.sin(ph) * .80, .05 - math.sin(th) * math.cos(ph) * .72, .44 + math.cos(th) * .71, .10))
            c.rope(P, p if j % 2 else mix(p, l, .3), .045, n=3)
    c.rope([(0, -.66, .55, .03), (0, -.45, .98, .035), (0, .05, 1.18, .035), (0, .6, .9, .03)], d, .06, cut=True); c.egg((0, -.55, .26), (.52, .36, .44), p, .1); c.egg((0, -.30, -.15), (.42, .34, .24), d, .14)
    if mood == "off": T = [[(q * (.2 + i * .13), -.1 + i * .12, -.2, .15), (q * (.5 + i * .16), -.35 + i * .15, -.62, .11), (q * (.75 + i * .12), -.55 + i * .2, -.86, .08), (q * (.45 + i * .16), -.75 + i * .2, -.92, .03)] for q in (-1, 1) for i in range(3)]
    else: T = [[(q * (.2 + i * .13), -.1 + i * .1, -.2, .20), (q * (.45 + i * .26), -.35 + i * .12, -.62 + i * .16, .17), (q * (.75 + i * .28), -.55 + i * .2, -.72 + i * .42, .125), (q * (1.02 + i * .18), -.6 + i * .2, -.40 + i * .5, .085), (q * (.88 + i * .20), -.62 + i * .2, -.16 + i * .54, .04)] for q in (-1, 1) for i in range(3)] + [[(0, -.2, -.2, .15), (.05, -.45, -.7, .11), (-.08, -.6, -1.05, .07), (.1, -.65, -1.25, .025)]]
    for P in T: c.rope(P, p, .1, tip=d)
    c.bake(hide(.24, .12, 12, "skin", sss=.2, wet=True, mottle=.14))
    for P in T: suckers(P, (-.35 * (1 if P[1][0] > 0 else -1), -.8, -.35), .022, l, 8, .22, .9)
    if mood == "off": pipe([(-.34, -.86, .27), (0, -.96, .17), (.34, -.86, .27)], .035, mat("lash", "#3c1038", .5)); [pipe([(x, -.93 + abs(x) * .2, .19 + abs(x) * .2), (x * 1.15, -.97 + abs(x) * .2, .08 + abs(x) * .2)], .018, mat("lash", "#3c1038", .5)) for x in (-.24, -.08, .08, .24)]
    else: eye((0, -.62, .34), .46, "#f6b31c", (0, -1, .02), big=.68, pupil="slit", lid=p, open=.78)
    g = group(b, at, (0, 0, turn), k); return g
def bugshot(mood):
    def go(): flat(3.9, 3.3, 56, k=150, e=.05); bug(1, mood, (0, 0, .05))
    return go
def heart():
    """命：一颗鲜活的心"""
    flat(2.4, 2.4, 56, k=130); r, d = "#d0303a", "#8a1a2c"; c = Clay((-1.2, -.9, -1.2), (1.2, .9, 1.25), .02); two(lambda q: c.egg((q * .36, 0, .28), (.50, .44, .48), r, .1, (0, q * -.3, 0))); c.rope([(0, 0, .1, .58), (.06, 0, -.35, .40), (.12, 0, -.82, .10)], r, .2); c.rope([(-.1, .05, .5, .17), (-.12, .05, .9, .15), (.12, .05, 1.05, .13), (.36, .05, .92, .12)], "#e0605a", .06); c.rope([(.28, .1, .5, .14), (.44, .1, .88, .12)], "#5a6fb5", .06); c.rope([(-.38, .1, .5, .12), (-.5, .1, .82, .11)], "#5a6fb5", .06)
    for P in ([(-.55, -.36, .3), (-.2, -.52, .05), (-.05, -.5, -.35), (.1, -.3, -.7)], [(.5, -.38, .35), (.3, -.5, .0), (.32, -.38, -.3)], [(-.2, -.52, .05), (-.4, -.38, -.2)]): c.rope([(*p, .035) for p in P], d, .05)
    c.bake(hide(.2, .1, 14, "skin", sss=.2, wet=True))
def back():
    flat(3.6, 4.5, 56, False); box(0, .3, -2.6, 4, .2, 5.2, paint("#33183f", .6, .1, 4, .2), 0); d = paint("#45205a", .6, .08, 6, .2)
    for j in range(-4, 5):
        for i in range(-3, 4):
            x, z = i * .72 + (j % 2) * .36, j * .62; L = [(w * math.cos(t) * .30, w * math.sin(t) * abs(math.sin(t)) ** .35 * .2) for w in (1,) for t in [2 * pi * k / 40 for k in range(40)]]
            if abs(x) < 1.75 and abs(z) < 2.3 and (x / 1.3) ** 2 + (z / 1.3) ** 2 > 1: plate(L, .08, d, x, .18, z, .03); ycyl(x, .13, z, .09, .06, paint("#5d2c74", .5, .08, 6, .2), .02, 32)
    loop([(rr(3.6, 4.5, .24), .2), (rr(3.6, 4.5, .24), -.03), (rr(3.42, 4.32, .2), -.03), (rr(3.38, 4.28, .19), .2)], slate()); pipe([(a, .02, b) for a, b in rr(3.24, 4.14, .16)], .022, cop(), 1, True); ycyl(0, .1, 0, 1.18, .16, paint("#22102c", .5, .08, 5, .2), .03, 120); torus(0, .0, 0, 1.18, .05, cop(), R90); bug(.78, "wild", (0, -.55, .06))
def stone(x, y, w, d, i, col): rn = np.random.default_rng(i); o = box(x, y, -.3 + rn.uniform(-.015, .015), w - .04, d - .04, .3, paint(mix(col, "#7d8f78" if rn.random() < .5 else "#26393a", rn.uniform(0, .25)), .8, .16, 2.2, .9), .035); o.rotation_euler = (rn.uniform(-.006, .006), rn.uniform(-.006, .006), rn.uniform(-.008, .008)); return o
def arena(w, d, y0, R=1.55):
    """林间一小片草地：正中一块旧石盘，刻着一只眼；草是一根根种的"""
    cy = y0 - d / 2; ground("#3a5a34", y1=y0 + 8, y0=y0 - d - 4, bump=.6, scale=3, z=-.05); rn = np.random.default_rng(3); A_ = (w + 5) * (d + 4)
    def field(n, L, r, col, tip, seed):
        g = np.random.default_rng(seed); n = int(n * A_ * max(.4, Q)); p = np.stack([g.uniform(-w / 2 - 2.5, w / 2 + 2.5, n), g.uniform(y0 - d - 2, y0 + 2, n), np.full(n, -.06)], 1); k = np.hypot(p[:, 0], p[:, 1] - cy) > R + .06; p = p[k]; n = len(p); t = fbm(p * A(1, 1, 0) + 5, .5, 3); d_ = np.stack([g.normal(0, .45, n) + t * .3, g.normal(0, .4, n), np.ones(n)], 1); l = (L * g.uniform(.5, 1.2, n) * (1 + .5 * t))[:, None]; pts = np.zeros((n, 4, 3), np.float32)
        for j in range(4): u = j / 3; pts[:, j] = p + d_ * l * u + np.stack([d_[:, 0], d_[:, 1], -np.abs(d_[:, 0])], 1) * l * u * u * .7
        cu = bpy.data.hair_curves.new("g"); cu.add_curves([4] * n); cu.points.foreach_set("position", pts.ravel()); at = cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT"); at.data.foreach_set("value", np.tile(np.array([1, .9, .6, .08], np.float32) * r, n)); m_ = np.clip(.4 + t * .9 + g.normal(0, .18, n), 0, 1)[:, None]; c = np.clip((C(col) + (C(tip) - C(col)) * m_) * g.uniform(.8, 1.15, (n, 1)), 0, 1); q = cu.attributes.new("tone", "FLOAT_COLOR", "CURVE"); q.data.foreach_set("color", np.hstack([c, np.ones((n, 1))]).astype(np.float32).ravel()); put(bpy.data.objects.new("g", cu)); cu.materials.append(furmat(.6, .25))
    field(1500, .17, .013, "#2f6a45", "#7fa852", 1)
    for i in range(int(A_ * .5)):
        x, y = rn.uniform(-w / 2, w / 2), rn.uniform(y0 - d, y0)
        if math.hypot(x, y - cy) > R + .3: col = ["#f4ead0", "#e9b84a", "#d98ab0"][i % 3]; [ball(x + math.cos(t) * .035, y + math.sin(t) * .035, .13, .022, lacq(col), (1, 1, .5), 2) for t in (0, 1.26, 2.5, 3.8, 5)]; ball(x, y, .14, .017, lacq("#e9a21f"), sub=2)
    st = lambda k: paint(mix("#a3a08c", "#6f8078", k), .85, .14, 3, .9); n = 14
    for ring_, (a, b, m) in enumerate(((R * .70, R, 14), (0, R * .67, 1))):
        for i in range(m):
            if m == 1: cyl(0, cy, -.14, b, .24, st(.3), .035, n=96)
            else:
                t0, t1 = 2 * pi * i / m + .018, 2 * pi * (i + 1) / m - .018; T = np.linspace(t0, t1, 9); P = [(math.cos(t) * b, math.sin(t) * b) for t in T] + [(math.cos(t) * a, math.sin(t) * a) for t in T[::-1]]; o = plate(P, .22, st(rn.uniform(0, .6)), 0, cy, .0 + rn.uniform(-.025, .02), .03, (-pi / 2, 0, 0)); o.scale = (1, 1, -1) if 0 else (1, 1, 1)
    c = paint("#4b5a52", .9, .1, 4, .4); L = [(.82 * R * .67 * math.cos(t), .52 * R * .67 * math.sin(t) * abs(math.sin(t)) ** .35) for t in [2 * pi * q / 72 for q in range(72)]]; gd = mat("inlay", "#c98d3f", .35, .8, .2); pipe([(a, cy + b, .10) for a, b in L], .028, gd, 1, True); torus(0, cy, .10, R * .19, .028, gd, s=(1, 1, .6)); ell((0, cy, .10), (.07, .13, .02), gd); torus(0, cy, .10, R * .62, .02, gd, s=(1, 1, .6)); [rod((math.cos(t) * R * .76, cy + math.sin(t) * R * .76, .115), (math.cos(t) * R * .93, cy + math.sin(t) * R * .93, .115), .018, gd) for t in [2 * pi * (i + .5) / 14 for i in range(14)]]
def fern(x, y, r, k=1, n=7, col="#2f7a45"):
    """一丛蕨：几枝弯下去的羽状叶"""
    m1, m2 = mat("fern", col, .8, 0, 0), mat("fern", mix(col, "#a9cf5a", .35), .8, 0, 0)
    for i in range(n):
        a = r + (i - (n - 1) / 2) * .42; L = k * (1.5 - .12 * abs(i - (n - 1) / 2)); P = spline([(x, y, 0), (x + math.cos(a) * L * .4, y + math.sin(a) * L * .4, L * .42), (x + math.cos(a) * L * .8, y + math.sin(a) * L * .8, L * .40), (x + math.cos(a) * L * 1.05, y + math.sin(a) * L * 1.05, L * .15)], 7); pipe([tuple(p) for p in P[::4]], .018 * k, m1, 6); V, F = [], []; N_ = len(P)
        for j in range(2, N_ - 1):
            t = P[j + 1] - P[j]; t /= np.linalg.norm(t); s_ = np.cross(t, A(0, 0, 1)); s_ /= np.linalg.norm(s_); w = .34 * k * math.sin((j / N_) ** .8 * pi) ** .8 + .03
            for q in (-1, 1): o = len(V); e = P[j] + s_ * q * w + t * w * .55 - A(0, 0, w * .25); V += [P[j] - t * .028 * k, P[j] + s_ * q * w * .5 + t * w * .12, e, P[j] + s_ * q * w * .45 + t * w * .5, P[j] + t * .035 * k]; F.append((o, o + 1, o + 2, o + 3, o + 4))
        ob = mesh(V, F, m2 if i % 2 else m1, False); sm = ob.modifiers.new("t", "SOLIDIFY"); sm.thickness = .006
def shade(L):
    """头顶树叶漏下来的光斑"""
    m = mat("gb", "#222222", 1)
    for i, (x, y, r) in enumerate(L): o = leaf((x, y, 5.2), r, r * .22, "#223322", (-pi / 2, 0, i * 1.9)); [setattr(k, "visible_camera", False) for k in o.children]
def edge(P):
    for k, a in P:
        if k == "fern": fern(*a)
        elif k == "leaf": x, y, r, L, col = a; g = leaf((x, y, .0), L, L * .19, col, (-1.0, 0, r), .35, .35)
        elif k == "rock": rock((a[0], a[1], 0), a[2], "#5f7068", int(a[0] * 10 + 40))
        elif k == "tent": tentacle(a, .035, (0, -.35, .9), 12, "#8f2f7a", "#5a1c5c", .035)
        elif k == "shroom": x, y, s = a; b = have(); lathe([(.12, 0), (.09, .3), (.07, .5)], paint("#e8dcc0", .7), n=24); lathe([(0, .82), (.26, .74), (.42, .52), (.40, .45), (0, .5)], lacq("#c2582e"), n=40); [ell((math.cos(t) * .24, math.sin(t) * .24, .72), (.05, .05, .02), white(), (0, 0, 0)) for t in (0, 1.6, 2.9, 4.3)]; group(b, (x, y, 0), (.1, .1, 0), s)
def cam(X, Y, pos, look, fov, samples=36):
    scene(int(X * Q), int(Y * Q), 6, (0, 0, 0), samples=int(os.environ.get("SAMP", samples)), alpha=False, exposure=-.28); s = bpy.context.scene; s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("TH", 1)); c = s.camera; c.data.type = "PERSP"; c.data.sensor_fit = "VERTICAL" if Y > X else "HORIZONTAL"; c.data.angle = fov; c.location = pos; c.rotation_euler = (Vector(look) - Vector(pos)).to_track_quat("-Z", "Y").to_euler(); w = s.world.node_tree.nodes["Background"]; w.inputs[0].default_value = (*lin("#a9c4c9"), 1); w.inputs[1].default_value = .55
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    for p, to, z, e, col in (((-5, 3.5, 8), (0, 0, 0), 1.0, 2300, "#ffe9bd"), ((6, -5, 5), (0, 0, 0), 4, 260, "#a8c8ea")): d = bpy.data.lights.new("a", "AREA"); d.energy = e; d.size = z; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = p; o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
def portrait():
    cam(1080, 2340, (0, -4.6, 15.5), (0, -.15, 0), .60); arena(5.0, 10.4, 5.2)
    edge([("fern", (-2.75, 5.3, -.6, .95)), ("fern", (2.75, 5.2, -2.5, 1.0)), ("fern", (-2.95, 2.6, 0, .8, 5, "#3f8a4a")), ("fern", (2.95, -2.7, pi, .85, 5)), ("fern", (-2.8, -5.0, .7, .95)), ("fern", (2.8, -5.1, 2.4, .9, 7, "#3f8a4a")), ("rock", (-2.45, 3.6, .28)), ("rock", (2.5, -3.7, .3)), ("rock", (2.35, 3.9, .22)), ("shroom", (-2.3, -3.2, .7)), ("shroom", (-2.12, -3.55, .45)), ("tent", [(3.5, 1.7, -.3, .36), (2.85, 1.2, .2, .28), (2.42, .55, .25, .2), (2.5, -.15, .25, .13), (2.25, -.5, .25, .05)]), ("tent", [(-3.5, -.7, -.3, .32), (-2.85, -.35, .2, .25), (-2.45, .3, .25, .18), (-2.55, .9, .25, .11), (-2.3, 1.2, .25, .04)])]); shade([(-2.2, 2.6, 1.6), (-1.2, 4.2, 1.3), (1.2, -.8, 1.4), (-2.6, -1.6, 1.5), (.6, 2.2, 1.1)])
def land():
    cam(1920, 1080, (0, -4.9, 12.0), (0, -.25, 0), .82); arena(9.0, 6.8, 3.4, 1.5)
    edge([("fern", (-4.7, 2.3, -.4, 1.1)), ("fern", (-2.7, 3.1, -1.3, .9, 7, "#3f8a4a")), ("fern", (3.5, 2.5, -2.5, 1.1)), ("fern", (1.7, 3.2, -1.8, .8, 7, "#3f8a4a")), ("fern", (-4.7, -.5, .1, .85, 5)), ("fern", (3.5, -1.3, pi, .9, 5, "#3f8a4a")), ("fern", (-4.4, -3.6, .8, 1.1, 7, "#3f8a4a")), ("fern", (3.3, -3.6, 2.3, 1.1)), ("rock", (2.75, 1.0, .26)), ("rock", (2.85, -2.3, .32)), ("shroom", (-3.7, -.75, .6)), ("shroom", (-3.5, -1.1, .4)), ("tent", [(4.2, .9, -.3, .36), (3.3, .7, .2, .28), (2.75, .2, .25, .2), (2.85, -.4, .25, .12), (2.6, -.75, .25, .04)])]); shade([(-3.4, 1.6, 1.5), (-1.5, 2.6, 1.3), (1.6, -1, 1.5), (-3.2, -1.5, 1.4), (2.2, 2.0, 1.2)])
JOBS = {"ring-s": ring(4.5), "ring-b": ring(5.0), "plate-s": plate_(4.5, .78), "plate-b": plate_(5.0, 2.02), "gem": gem, "bug": bugshot("wild"), "bug-off": bugshot("off"), "heart": heart, "back": back, "arena-p": portrait, "arena-l": land, **{"pin-" + k: pin(k) for k in PIN}}
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]: JOBS[k](); bpy.context.scene.render.filepath = os.path.join(out, k + ".png"); bpy.ops.render.render(write_still=True); print("ok", k, flush=True)
