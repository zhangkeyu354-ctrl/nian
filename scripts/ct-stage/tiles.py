"""地块：python3 tiles.py 输出目录 [名字…]。Q=.5 出小样"""
import sys, random, math, numpy as np
from kit import *
S = lambda h: np.array(srgb(h))
CLEAR = .37   # 正中留给数字片
def hole(x, y, r=CLEAR): return sm(r * .8, r * 1.35, np.hypot(x, (y + .10)))   # 数字片略靠前

def blob(m, seed, d=.18, sub=3, squash=1):
    """一团不规则的树冠或石头"""
    o = prim("ico", m, seg=sub); v = np.array([x.co[:] for x in o.data.vertices]); n = v / np.linalg.norm(v, axis=1)[:, None]
    k = 1 + d * (fbm(n[:, 0] * 2.2 + 9 + seed, n[:, 1] * 2.2 + n[:, 2] * 1.7 + 5, seed, 4) - .5) * 2; v = n * .5 * k[:, None]; v[:, 2] *= squash
    for i, x in enumerate(o.data.vertices): x.co = v[i]
    return o
def fir(seed, c1="#1d5b3b", c2="#2f7d45"):
    rng = random.Random(seed); parts = [prim("cyl", mat("bark", "#5a3b24", .9), (0, 0, .06), (.035, .035, .14), seg=8)]; H = .52; n = 5
    for i in range(n):
        t = i / (n - 1); r = .175 * (1 - t) ** .8 + .035; z = .10 + t * (H - .16); K = 22; v = [(0, 0, z + .16 * (1 - .35 * t))]; ph = rng.random() * 6
        for j in range(K):
            a = j / K * 2 * math.pi + ph; rr = r * (1 if j % 2 else .74) * (1 + rng.uniform(-.09, .09)); v.append((math.cos(a) * rr, math.sin(a) * rr, z - (.03 if j % 2 else 0) - rng.random() * .012))
        f = [(0, 1 + j, 1 + (j + 1) % K) for j in range(K)] + [tuple(range(K, 0, -1))]
        parts.append(mesh("fir", v, f, mat("fir%d" % (i > 2), c2 if i > 2 else c1, .85, bump=.5, scale=60, vary=.28), False))
    return stash(join(parts, "fir"))
def oak(seed, c="#5d9a35"):
    rng = random.Random(seed); m = mat("leaf" + c, c, .85, bump=1, scale=45, vary=.2); parts = [prim("cyl", mat("bark", "#5a3b24", .9), (0, 0, .08), (.04, .04, .18), seg=8)]
    for i in range(5): o = blob(m, seed * 7 + i, .3); o.scale = (.2, .2, .18); a = i * 1.35; o.location = (math.cos(a) * .07, math.sin(a) * .07, .22 + (.08 if i == 0 else rng.uniform(-.03, .03))); parts.append(o)
    return stash(join(parts, "oak"))
def rock(seed, c="#8f8a82", d=.45): return stash(join([blob(mat("rock" + c, c, .9, bump=1, scale=22, vary=.15), seed, d, 3, .7)], "rock"))

def grass_col(x, y, seed, a="#7fb23c", b="#5a9431", c="#a9c653"):
    n = fbm(x * 3, y * 3, seed); m = fbm(x * 14, y * 14, seed + 3); return mix(mix(S(b), S(a), sm(.35, .62, n)), S(c), sm(.55, .8, m) * .6)

def forest(v):
    rng = random.Random(100 + v); sd = 10 + v * 13
    H = slab(lambda x, y, e: .07 * fbm(x * 2, y * 2, sd) * hole(x, y), lambda x, y, z, e: mix(grass_col(x, y, sd, "#4e8436", "#386b2c", "#6d9a40"), S("#6b5a35"), sm(.55, .75, fbm(x * 6, y * 6, sd + 1)) * .5), seed=sd)
    firs = [fir(i, *random.Random(i).choice([("#17513a", "#2a7548"), ("#1f6038", "#3c8a45"), ("#1b5542", "#2f7f5b")])) for i in range(5)]; oaks = [oak(3, "#6fa238"), oak(4, "#4f8f33")]
    for x, y in scatter(rng, 88, lambda x, y: math.hypot(x, y + .10) > CLEAR + .06, .125):
        r = math.hypot(x, y + .1); s = rng.uniform(.72, 1.12) * (1.12 if y > .25 else .82 if y < -.3 else 1)
        if rng.random() < .13: put(rng.choice(oaks), x, y, H(x, y) - .01, s * .9, rng.random() * 6)
        else: put(rng.choice(firs), x, y, H(x, y) - .015, s, rng.random() * 6, (rng.uniform(-.05, .05), rng.uniform(-.05, .05)))
    log = mat("log", "#8a5a33", .85, bump=.6, scale=40); cut = mat("cut", "#e2b878", .8)
    lx, ly = [(-.33, -.42), (.36, -.38), (-.05, .36)][v % 3]
    for i, (dx, dz) in enumerate([(-.045, 0), (.045, 0), (0, .075)]):
        for q, (m, l, r) in enumerate([(log, .24, .08), (cut, .246, .066)]): prim("cyl", m, (lx, ly + dx, H(lx, ly) + .04 + dz), (r, r, l), (0, math.pi / 2, .35 * 0), seg=14)
def pasture(v):
    rng = random.Random(200 + v); sd = 40 + v * 11
    hh = lambda x, y, e: (.17 * sm(.35, .75, fbm(x * 1.5 + 3, y * 1.5, sd, 3)) + .02 * fbm(x * 9, y * 9, sd)) * hole(x, y) * sm(.05, .3, e)
    H = slab(hh, lambda x, y, z, e: grass_col(x, y, sd, "#7fb52f", "#5d9a28", "#a8c848"), seed=sd)
    tuft_m = mat("tuft", "#7fb53a", .9, vary=.3); vv = []; ff = []
    for i in range(9): a = i * .7; r = .012; q = len(vv); vv += [(math.cos(a) * r, math.sin(a) * r, 0), (math.cos(a + .6) * r, math.sin(a + .6) * r, 0), (math.cos(a) * .03, math.sin(a) * .03, .045)]; ff.append((q, q + 1, q + 2))
    tuft = stash(mesh("tuft", vv, ff, tuft_m, False))
    for x, y in scatter(rng, 260, lambda x, y: math.hypot(x, y + .1) > CLEAR * .95, .035): put(tuft, x, y, H(x, y) - .003, rng.uniform(.6, 1.3), rng.random() * 6)
    for c in ("#ffffff", "#f6d24b", "#e98bb0"):
        fl = stash(prim("ico", mat("fl" + c, c, .7), size=(.018, .018, .014), seg=1))
        for x, y in scatter(rng, 16, lambda x, y: math.hypot(x, y + .1) > CLEAR, .07): put(fl, x, y, H(x, y) + .02)
    wool = mat("wool", "#f7f1e4", 1, bump=1, scale=70); face = mat("face", "#3c332e", .8)
    def sheep(i):
        p = [];
        for q in range(9):
            a = q * 2.4; b = blob(wool, i * 9 + q, .22, 2); b.scale = (.075, .07, .07); b.location = (math.cos(a) * .045, math.sin(a) * .026, .085 + (q % 3) * .012); p.append(b)
        p.append(prim("ball", face, (.092, 0, .10), (.055, .04, .048), (0, .5, 0), seg=14)); p.append(prim("ball", wool, (.075, 0, .125), (.045, .045, .03), seg=10))
        for s in (-1, 1): p.append(prim("ball", face, (.08, s * .026, .112), (.014, .03, .012), seg=8))
        for X in (-.04, .045):
            for Y in (-.022, .022): p.append(prim("cyl", face, (X, Y, .03), (.013, .013, .06), seg=6))
        return stash(join(p, "sheep"))
    sh = [sheep(0), sheep(1)]
    for x, y in scatter(rng, 7, lambda x, y: CLEAR + .1 < math.hypot(x, y + .1) and edge(x, y) > .2, .27): put(rng.choice(sh), x, y, H(x, y) - .005, rng.uniform(1.1, 1.35), rng.choice([0, .5, -.6, 2.6, 3.4, 3.9]))
    wood = mat("fence", "#b98a55", .8, bump=.4); ang = [.2, 2.6, 1.2][v % 3]
    def fence(a0, a1, r):
        n = 7; ps = []
        for i in range(n): a = a0 + (a1 - a0) * i / (n - 1); ps.append((math.cos(a) * r, math.sin(a) * r))
        for i, (x, y) in enumerate(ps):
            z = H(x, y); prim("box", wood, (x, y, z + .045), (.018, .018, .10), (0, 0, a0), bevel=.003)
            if i: X, Y = ps[i - 1]; Z = H(X, Y); d = Vector((x - X, y - Y, z - Z)); [prim("box", wood, ((x + X) / 2, (y + Y) / 2, (z + Z) / 2 + h), (d.length, .01, .015), (0, -math.asin(d.z / d.length), math.atan2(d.y, d.x))) for h in (.045, .078)]
    fence(ang, ang + 1.5, .68)
    put(oak(7, "#5f9f38"), *[(-.5, .42), (.52, .38), (.1, .74)][v % 3], TOP + .05, 1.2)
def fields(v):
    rng = random.Random(300 + v); sd = 70 + v * 9; ang = [.35, -.5, 1.2][v % 3]; ca, sa = math.cos(ang), math.sin(ang)
    band = lambda x, y: (x * ca + y * sa)
    H = slab(lambda x, y, e: (.05 * fbm(x * 1.6, y * 1.6, sd, 3) + .012 * np.sin(band(x, y) * 62)) * hole(x, y), lambda x, y, z, e: mix(mix(S("#c98f2c"), S("#e2ad3c"), fbm(x * 8, y * 8, sd)), S("#a8c04c"), sm(.62, .7, fbm(x * 1.3, y * 1.3, sd + 6, 2)) * .0), seed=sd)
    ears = []
    for i in range(3):
        vv = []; ff = []; cc = []
        for k in range(7):
            a = k * 2.4 + i; bx, by = math.cos(a) * .012, math.sin(a) * .012; tx, ty = bx * 2.6 + .008 * i, by * 2.6; q = len(vv); h = .12 + .02 * (k % 3)
            vv += [(bx - .0025, by, 0), (bx + .0025, by, 0), (tx, ty, h)]; ff.append((q, q + 1, q + 2)); cc += [S("#c79a34")] * 3; q = len(vv); w = .0085; vv += [(tx, ty, h - .028), (tx - w, ty, h), (tx, ty - w, h), (tx + w, ty, h), (tx, ty + w, h), (tx + .006, ty, h + .04)]; ff += [(q, q + 1, q + 2), (q, q + 2, q + 3), (q, q + 3, q + 4), (q, q + 4, q + 1), (q + 5, q + 2, q + 1), (q + 5, q + 3, q + 2), (q + 5, q + 4, q + 3), (q + 5, q + 1, q + 4)]; cc += [S(["#f0bd3e", "#f7cf5a", "#e8ad33"][i])] * 6
        ears.append(stash(mesh("ear", vv, ff, mat("ear", None, .75, vcol=True, vary=.16), False, cc)))
    path = lambda x, y: abs((-x * sa + y * ca) - [.33, -.42, .36][v % 3]) < .035
    farm = [(.45, .40), (-.46, .38), (.05, .62)][v % 3]; step = .1013 / 2
    n = 0; bp = [(math.cos(a) * .47, math.sin(a) * .47 - .1) for a in ([3.5, 5.6, .2][v % 3] + k * .36 for k in range(3))]
    for i in range(-44, 45):
        for j in range(-60, 61):
            u = i * .1013 / 2; w = j * .024 + rng.uniform(-.007, .007); x = u * ca - w * sa + rng.uniform(-.008, .008); y = u * sa + w * ca
            if edge(x, y) < .105 or math.hypot(x, y + .1) < CLEAR or path(x, y) or math.hypot(x - farm[0], y - farm[1] + .05) < .2 or any(math.hypot(x - p, y - q + .03) < .1 for p, q in bp): continue
            put(rng.choice(ears), x, y, H(x, y) - .005, rng.uniform(.8, 1.05), rng.random() * 6); n += 1
    mill(farm[0], farm[1], H(*farm), 1.45) if v % 3 == 0 else barn(farm[0], farm[1], H(*farm), v)
    bale = mat("bale", "#e6bb52", .95, bump=1, scale=60)
    for k, (x, y) in enumerate(bp): prim("cyl", bale, (x, y, H(x, y) + .06), (.125, .125, .12), (math.pi / 2, 0, k * .7), bevel=.014, seg=20)
SAILS = None   # 风车叶片的角度；不画叶片时是 None，叶片另外出一串图
def mill(x, y, z, s=1):
    wall = mat("plaster", "#f1e6cf", .9, bump=.4); roof = mat("thatch", "#a34a32", .85, bump=.6); wood = mat("wood", "#7a5230", .85); sail = mat("sail", "#fbf4e2", .9)
    prim("cone", wall, (x, y, z + .15 * s), (.2 * s, .2 * s, .32 * s), r2=.66, seg=20); prim("cone", roof, (x, y, z + .36 * s), (.17 * s, .17 * s, .13 * s), seg=20); prim("box", wood, (x, y - .095 * s, z + .05 * s), (.045 * s, .02 * s, .09 * s))
    if SAILS is None: return
    for k in range(4):
        a = SAILS + k * math.pi / 2; c, q = math.cos(a), math.sin(a); L = .23 * s
        prim("box", wood, (x + c * L / 2, y - .11 * s, z + .31 * s + q * L / 2), (L, .012, .012), (0, -a, 0)); prim("box", sail, (x + c * L * .62 - q * .028 * s, y - .105 * s, z + .31 * s + q * L * .62 + c * .028 * s), (L * .7, .006, .05 * s), (0, -a, 0))
def barn(x, y, z, v=0):
    n0 = len(bpy.data.objects)
    wall = mat("barnw", "#b5452f", .85, bump=.4); roof = mat("barnr", "#6d4a35", .85, bump=.5); tr = mat("trim", "#f4e9d3", .8)
    prim("box", wall, (x, y, z + .075), (.24, .17, .15), bevel=.004)
    v3 = [(-.13, -.1, .145), (.13, -.1, .145), (.13, .1, .145), (-.13, .1, .145), (-.13, 0, .25), (.13, 0, .25)]; mesh("roof", [(a + x, b + y, c + z) for a, b, c in v3], [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)], roof, False)
    prim("box", tr, (x, y - .086, z + .05), (.075, .006, .1)); prim("box", wall, (x, y - .089, z + .048), (.06, .006, .085))
def hills(v):
    rng = random.Random(400 + v); sd = 120 + v * 17; pit = [(-.38, .30), (.36, .34), (.0, .48)][v % 3]
    def hh(x, y, e):
        h = .34 * sm(.30, .8, fbm(x * 1.7 + 5, y * 1.7, sd, 4)) + .24 * np.exp(-((x - pit[0]) ** 2 + (y - pit[1]) ** 2) / .06); h = h * hole(x, y) * sm(.06, .34, e); st = .055; q = h / st; f = np.floor(q); return (f + sm(.62, .98, q - f)) * st + .008 * fbm(x * 20, y * 20, sd)
    def cc(x, y, z, e):
        h = z - TOP; lay = noise(h * 38, x * 1.3, sd); c = mix(S("#a8441b"), S("#cb6a2c"), lay); c = mix(c, S("#7c2f14"), sm(.55, .8, fbm(x * 9, y * 9, sd))); g = sm(.52, .66, fbm(x * 2.2 + 9, y * 2.2, sd + 4)) * (1 - sm(.10, .2, h)); return mix(c, S("#8fae45"), g * .8)
    H = slab(hh, cc, seed=sd)
    br = [mat("brick%d" % i, c, .85, vary=.12) for i, c in enumerate(["#a5341a", "#c04a24", "#8c2a17"])]
    def stack(x, y, a):
        z = H(x, y); c, s = math.cos(a), math.sin(a)
        for k in range(4):
            for i in range(3 if k < 3 else 2):
                for j in range(2): u, w = (i - 1) * .072 + (.036 if k % 2 else 0), (j - .5) * .049; prim("box", rng.choice(br), (x + u * c - w * s, y + u * s + w * c, z + .018 + k * .033), (.066, .044, .03), (0, 0, a), bevel=.004)
    for x, y, a in [[(.40, -.32, .3), (-.42, -.36, -.4)], [(-.40, -.34, .3), (.42, -.30, .9)], [(.44, -.24, -.5), (-.46, -.22, .5)]][v % 3]: stack(x, y, a)
    kx, ky = [(.50, .22), (-.52, .20), (.52, .1)][v % 3]; z = H(kx, ky); k = mat("kiln", "#b0522d", .9, bump=.8, scale=40); prim("ball", k, (kx, ky, z + .03), (.24, .24, .27)); prim("cyl", k, (kx, ky, z + .19), (.07, .07, .12), seg=14); prim("ball", mat("hot", "#2a1510", 1), (kx, ky - .105, z + .05), (.08, .05, .09))
    rk = rock(5, "#b5613a")
    for x, y in scatter(rng, 14, lambda x, y: math.hypot(x, y + .1) > CLEAR, .2): put(rk, x, y, H(x, y), rng.uniform(.05, .11), rng.random() * 6)
    bush = oak(9, "#7f9b3c")
    for x, y in scatter(rng, 7, lambda x, y: math.hypot(x, y + .1) > CLEAR + .05, .3): put(bush, x, y, H(x, y) - .07, .5, rng.random() * 6)
def mountain(v):
    rng = random.Random(500 + v); sd = 200 + v * 23; pk = [[(-.30, .42, 1.0), (.38, .30, .72), (-.58, -.05, .42)], [(.30, .44, 1.0), (-.38, .32, .78), (.58, -.02, .42)], [(.02, .56, 1.05), (-.52, .22, .6), (.55, .2, .64)]][v % 3]
    def hh(x, y, e):
        h = 0
        for a, b, s in pk: h = np.maximum(h, s * .82 * np.clip(1 - np.hypot(x - a, y - b) / (.34 + .22 * s), 0, 1) ** 1.12)
        r = ridge(x * 1.9 + 4, y * 1.9, sd); return (h * (.62 + .62 * r) + .10 * r) * hole(x, y) * sm(.03, .28, e) + .02 * ridge(x * 7, y * 7, sd)
    def cc(x, y, z, e):
        h = z - TOP; n = fbm(x * 7, y * 7, sd); c = mix(mix(S("#6f737c"), S("#9a9ba0"), n), S("#565a66"), sm(.5, .8, ridge(x * 5, y * 5, sd + 2)) * .55); c = mix(c, S("#8a7b68"), sm(.6, .75, fbm(x * 3, y * 3, sd + 8)) * .6)
        c = mix(c, S("#7d9a4a"), (1 - sm(.03, .13, h)) * sm(.45, .6, fbm(x * 4, y * 4, sd + 5)) * .8); return mix(c, S("#f7fafd"), sm(.40, .50, h + (n - .5) * .22))
    H = slab(hh, cc, seed=sd, n=300, m=mat("stone", None, .9, vcol=True, bump=.9, scale=34))
    rk = [rock(i, c) for i, c in enumerate(["#83868e", "#9b978f", "#6c7079"])]
    for x, y in scatter(rng, 40, lambda x, y: math.hypot(x, y + .1) > CLEAR * .98 and y < .3, .1): put(rng.choice(rk), x, y, H(x, y) + .005, rng.uniform(.05, .15), rng.random() * 6)
    fr = fir(3)
    for x, y in scatter(rng, 9, lambda x, y: math.hypot(x, y + .1) > CLEAR + .04 and H(x, y) < TOP + .2, .16): put(fr, x, y, H(x, y) - .01, rng.uniform(.4, .62), rng.random() * 6)
    mx, my = [(.42, -.28), (-.44, -.26), (.46, -.22)][v % 3]; z = H(mx, my); w = mat("beam", "#7d5432", .85, bump=.4); ore = mat("ore", "#5e7390", .35, metal=.55, bump=.6, scale=20)
    for s in (-1, 1): prim("box", w, (mx + s * .07, my, z + .07), (.028, .05, .16), bevel=.004)
    prim("box", w, (mx, my, z + .16), (.2, .06, .032), bevel=.004); prim("box", mat("dark", "#15131a", 1), (mx, my + .03, z + .07), (.12, .03, .15)); prim("ball", mat("rock#83868e", "#83868e", .9, bump=1, scale=22, vary=.15), (mx, my + .12, z + .06), (.34, .2, .34))
    cart = [prim("box", mat("cart", "#5b4636", .7), (0, 0, .05), (.11, .075, .055), bevel=.006)] + [prim("cyl", mat("wheel", "#2f2d31", .5), (a, b, .02), (.036, .036, .014), (math.pi / 2, 0, 0), seg=14) for a in (-.035, .035) for b in (-.042, .042)] + [blobat(ore, i, ((i - 1.5) * .024, (i % 2) * .02 - .01, .09), .045) for i in range(4)]
    c = join(cart, "cart"); c.location = (mx - .02, my - .13, H(mx, my - .13)); c.rotation_euler = (0, 0, .5)
def blobat(m, s, loc, size): o = blob(m, s, .5, 2); o.scale = (size,) * 3; o.location = loc; return o
def desert(v):
    rng = random.Random(600 + v); sd = 260 + v * 7
    def hh(x, y, e): q = (y * 1.0 + x * .35 + .25 * fbm(x * 1.4, y * 1.4, sd, 3)) * 4.2; t = q - np.floor(q); d = np.where(t < .72, t / .72, (1 - t) / .28); return (.085 * sm(0, 1, d) * (.5 + fbm(x * 2, y * 2, sd)) + .003 * np.sin(q * 34)) * hole(x, y, .3) * sm(.05, .25, e)
    H = slab(hh, lambda x, y, z, e: mix(mix(S("#dca65a"), S("#f0cb84"), fbm(x * 4, y * 4, sd)), S("#c98a45"), sm(.6, .85, fbm(x * 11, y * 11, sd)) * .5), seed=sd, sand="#ecd3a0")
    g = mat("cactus", "#4f8a4b", .8, bump=.8, scale=60)
    def cactus(x, y, s):
        z = H(x, y); prim("cyl", g, (x, y, z + .13 * s), (.07 * s, .07 * s, .28 * s), bevel=.03 * s, seg=16); prim("ball", g, (x, y, z + .27 * s), (.07 * s, .07 * s, .07 * s))
        for k, h in ((-1, .13), (1, .17)): prim("cyl", g, (x + k * .055 * s, y, z + h * s), (.042 * s, .042 * s, .07 * s), (0, math.pi / 2, 0), seg=12); prim("cyl", g, (x + k * .09 * s, y, z + (h + .045) * s), (.042 * s, .042 * s, .1 * s), seg=12); prim("ball", g, (x + k * .09 * s, y, z + (h + .095) * s), (.042 * s,) * 3); prim("ball", g, (x + k * .09 * s, y, z + h * s), (.042 * s,) * 3)
    cactus(-.48, .25, 1.15); cactus(.55, -.05, .85); cactus(.32, .56, .95)
    m = mat("mesa", "#bf7440", .9, bump=.9, scale=20, vary=.1)
    for i, (x, y, s, h) in enumerate([(.05, .62, .30, .34), (-.2, .66, .2, .2), (-.6, -.2, .12, .1)]): o = blob(m, i + 3, .35); o.scale = (s, s * .8, h * 1.6); o.location = (x, y, H(x, y))
    bone = mat("bone", "#f5ead3", .7); x, y = -.32, -.48; z = H(x, y); prim("ball", bone, (x, y, z + .03), (.085, .06, .055)); [prim("cyl", bone, (x + s * .05, y, z + .055), (.012, .012, .08), (0, s * .9, 0), seg=8) for s in (-1, 1)]
TILES = {"forest": (forest, 3), "pasture": (pasture, 3), "fields": (fields, 3), "hills": (hills, 3), "mountain": (mountain, 3), "desert": (desert, 1)}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for k, (f, n) in TILES.items():
        for v in range(n):
            nm = f"{k}-{v}"
            if want and nm not in want and k not in want: continue
            if k == "fields" and not v:   # 会转的叶片：只留叶片，别的都藏起来
                for i in range(12):
                    reset(); SAILS = .45 + i * math.pi / 24; f(v); SAILS = None; bpy.context.scene.cycles.samples = 24
                    for o in bpy.context.scene.objects:
                        if o.type == "MESH" and not (o.data.materials and o.data.materials[0].name.startswith(("sail", "wood")) and o.location.z > .3): o.hide_render = True
                    shoot(os.path.join(out, f"sail-{i:02d}.png"), 1.0, 1.0, .4, .56, .45)
            reset(); f(v); shoot(os.path.join(out, nm + ".png"), 2.0, 2.2, 0, .30); print("ok", nm, flush=True)
