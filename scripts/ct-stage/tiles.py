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
    cx, cy = [(.44, -.26), (-.46, -.24), (.40, .42)][v % 3]; hut(cx, cy, H(cx, cy), 1.0); stump = [prim("cyl", mat("bark", "#5a3b24", .9), (0, 0, .025), (.075, .075, .05), seg=12), prim("cyl", mat("cut", "#e2b878", .8), (0, 0, .051), (.062, .062, .004), seg=12)]; st = stash(join(stump, "stump"))
    for i in range(5): a = i * 1.3 + v; X, Y = cx + math.cos(a) * .21, cy + math.sin(a) * .19 - .03; edge(X, Y) > .1 and math.hypot(X, Y + .1) > CLEAR and put(st, X, Y, H(X, Y), rng.uniform(.7, 1.1))
    firs = [fir(i, *random.Random(i).choice([("#17513a", "#2a7548"), ("#1f6038", "#3c8a45"), ("#1b5542", "#2f7f5b")])) for i in range(5)]; oaks = [oak(3, "#6fa238"), oak(4, "#4f8f33")]
    for x, y in scatter(rng, 96, lambda x, y: math.hypot(x, y + .10) > CLEAR + .06 and math.hypot(x - cx, y - cy + .05) > .20, .118):
        r = math.hypot(x, y + .1); s = rng.uniform(.72, 1.12) * (1.12 if y > .25 else .82 if y < -.3 else 1)
        if rng.random() < .13: put(rng.choice(oaks), x, y, H(x, y) - .01, s * .9, rng.random() * 6)
        else: put(rng.choice(firs), x, y, H(x, y) - .015, s, rng.random() * 6, (rng.uniform(-.05, .05), rng.uniform(-.05, .05)))
    log = mat("log", "#8a5a33", .85, bump=.6, scale=40); cut = mat("cut", "#e2b878", .8)
    lx, ly = [(-.33, -.42), (.36, -.38), (-.05, .36)][v % 3]
    for i, (dx, dz) in enumerate([(-.045, 0), (.045, 0), (0, .075)]):
        for q, (m, l, r) in enumerate([(log, .24, .08), (cut, .246, .066)]): prim("cyl", m, (lx, ly + dx, H(lx, ly) + .04 + dz), (r, r, l), (0, math.pi / 2, .35 * 0), seg=14)
def hut(x, y, z, s=1):
    """伐木人的木屋：原木墙、苔藓顶、锯木架"""
    w = mat("logw", "#9a673a", .85, bump=.6, scale=40, vary=.2); r = mat("moss", "#6f7f3a", .95, bump=1, scale=40); e = mat("cut", "#e2b878", .8)
    for k in range(5):
        for q in (-1, 1): prim("cyl", w, (x, y + q * .065 * s, z + (.02 + k * .028) * s), (.03 * s, .03 * s, .21 * s), (0, math.pi / 2, 0), seg=10); prim("cyl", w, (x + q * .085 * s, y, z + (.02 + k * .028) * s), (.03 * s, .03 * s, .16 * s), (math.pi / 2, 0, 0), seg=10); [prim("cyl", e, (x + q * .085 * s, y - .081 * s, z + (.02 + k * .028) * s), (.024 * s, .024 * s, .003), (math.pi / 2, 0, 0), seg=10)]
    for q in (-1, 1): prim("box", r, (x, y + q * .046 * s, z + .185 * s), (.25 * s, .125 * s, .022 * s), (-q * .75, 0, 0), bevel=.006 * s)
    prim("box", mat("doord", "#3a2415", .9), (x + .01, y - .084 * s, z + .06 * s), (.045 * s, .008, .09 * s)); prim("box", mat("win", "#ffd98a", .4, emit=.9), (x - .055 * s, y - .086 * s, z + .085 * s), (.032 * s, .006, .032 * s)); prim("box", mat("stonec", "#9d958a", .9, bump=.6), (x + .07 * s, y + .03 * s, z + .23 * s), (.04 * s, .04 * s, .12 * s), bevel=.004)
def pasture(v):
    rng = random.Random(200 + v); sd = 40 + v * 11
    hh = lambda x, y, e: (.17 * sm(.35, .75, fbm(x * 1.5 + 3, y * 1.5, sd, 3)) + .02 * fbm(x * 9, y * 9, sd)) * hole(x, y) * sm(.05, .3, e)
    px, py = [(.50, -.16), (-.50, -.22), (.42, .50)][v % 3]; pond = lambda x, y: np.hypot((x - px) / 1.25, y - py) + .03 * (fbm(x * 6, y * 6, sd + 9) - .5)
    def gc(x, y, z, e): c = grass_col(x, y, sd, "#86bb35", "#609f2c", "#b4d14e"); c = mix(c, S("#c8dc6a"), (.5 + .5 * np.sign(np.sin((x * .8 + y * .5) * 24))) * .20); d = pond(x, y); return mix(mix(c, S("#c9b070"), (1 - sm(.13, .17, d))), S("#8a7a4a"), 1 - sm(.10, .13, d))
    hp = lambda x, y, e: hh(x, y, e) * sm(.12, .30, pond(x, y)) - .035 * (1 - sm(.09, .15, pond(x, y)))
    H = slab(hp, gc, seed=sd); prim("cyl", mat("pondw", "#3f9fb4", .08, spec=.9, coat=1), (px, py, TOP - .010), (.33, .265, .006), seg=40)
    for i in range(9): a = i * .71 + 1; X, Y = px + math.cos(a) * .165, py + math.sin(a) * .135; [prim("cyl", mat("reed", "#5f8f3a", .9), (X + q * .012, Y, TOP + .035), (.007, .007, .09), (0, q * .12, 0), seg=5) for q in (-1, 0, 1)]; i % 2 == 0 and prim("cyl", mat("cattail", "#6d4526", .9), (X, Y, TOP + .085), (.014, .014, .035), seg=8)
    dry = lambda x, y: math.hypot((x - px) / 1.25, y - py) > .19
    tuft_m = mat("tuft", "#7fb53a", .9, vary=.3); vv = []; ff = []
    for i in range(9): a = i * .7; r = .012; q = len(vv); vv += [(math.cos(a) * r, math.sin(a) * r, 0), (math.cos(a + .6) * r, math.sin(a + .6) * r, 0), (math.cos(a) * .03, math.sin(a) * .03, .045)]; ff.append((q, q + 1, q + 2))
    tuft = stash(mesh("tuft", vv, ff, tuft_m, False))
    for x, y in scatter(rng, 330, lambda x, y: math.hypot(x, y + .1) > CLEAR * .95 and dry(x, y), .032): put(tuft, x, y, H(x, y) - .003, rng.uniform(.6, 1.3), rng.random() * 6)
    for c in ("#ffffff", "#f6d24b", "#e98bb0"):
        fl = stash(prim("ico", mat("fl" + c, c, .7), size=(.024, .024, .018), seg=1))
        for x, y in scatter(rng, 26, lambda x, y: math.hypot(x, y + .1) > CLEAR and dry(x, y), .05): put(fl, x, y, H(x, y) + .02)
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
    for x, y in scatter(rng, 7, lambda x, y: CLEAR + .1 < math.hypot(x, y + .1) and edge(x, y) > .17 and dry(x, y), .25): put(rng.choice(sh), x, y, H(x, y) - .005, rng.uniform(1.35, 1.6), rng.choice([0, .5, -.6, 2.6, 3.4, 3.9]))
    wood = mat("fence", "#b98a55", .8, bump=.4); ang = [.2, 2.6, 1.2][v % 3]
    def fence(a0, a1, r):
        n = 7; ps = []
        for i in range(n): a = a0 + (a1 - a0) * i / (n - 1); ps.append((math.cos(a) * r, math.sin(a) * r))
        for i, (x, y) in enumerate(ps):
            z = H(x, y); prim("box", wood, (x, y, z + .045), (.018, .018, .10), (0, 0, a0), bevel=.003)
            if i: X, Y = ps[i - 1]; Z = H(X, Y); d = Vector((x - X, y - Y, z - Z)); [prim("box", wood, ((x + X) / 2, (y + Y) / 2, (z + Z) / 2 + h), (d.length, .01, .015), (0, -math.asin(d.z / d.length), math.atan2(d.y, d.x))) for h in (.045, .078)]
    fence(ang, ang + 1.5, .68)
    wx, wy = [(-.46, -.30), (.48, -.28), (-.50, -.10)][v % 3]; stn = [rock(i + 20, c) for i, c in enumerate(("#a9a294", "#8f897d", "#bdb5a4"))]
    for i in range(13): a = -2.6 + i * .13 if wx < 0 else -.6 + i * .13; X, Y = math.cos(a) * .70, math.sin(a) * .70 + .02; edge(X, Y) > .09 and dry(X, Y) and [put(rng.choice(stn), X + rng.uniform(-.01, .01), Y, H(X, Y) + .02 + k * .034, rng.uniform(.052, .066), rng.random() * 6) for k in (0, 1)]
    put(oak(7, "#5f9f38"), *[(-.5, .42), (.52, .38), (.1, .74)][v % 3], TOP + .05, 1.2)
def fields(v):
    rng = random.Random(300 + v); sd = 70 + v * 9; ang = [.35, -.5, 1.2][v % 3]; ca, sa = math.cos(ang), math.sin(ang)
    band = lambda x, y: (x * ca + y * sa)
    H = slab(lambda x, y, e: (.05 * fbm(x * 1.6, y * 1.6, sd, 3) + .012 * np.sin(band(x, y) * 62)) * hole(x, y), lambda x, y, z, e: mix(mix(S("#c98f2c"), S("#e2ad3c"), fbm(x * 8, y * 8, sd)), S("#a8c04c"), sm(.62, .7, fbm(x * 1.3, y * 1.3, sd + 6, 2)) * .0), seed=sd)
    ears = []
    for i in range(5):
        vv = []; ff = []; cc = []
        for k in range(7):
            a = k * 2.4 + i; bx, by = math.cos(a) * .012, math.sin(a) * .012; tx, ty = bx * 2.6 + .008 * i, by * 2.6; q = len(vv); h = .12 + .02 * (k % 3)
            vv += [(bx - .0025, by, 0), (bx + .0025, by, 0), (tx, ty, h)]; ff.append((q, q + 1, q + 2)); cc += [S("#c79a34")] * 3; q = len(vv); w = .0085; vv += [(tx, ty, h - .028), (tx - w, ty, h), (tx, ty - w, h), (tx + w, ty, h), (tx, ty + w, h), (tx + .006, ty, h + .04)]; ff += [(q, q + 1, q + 2), (q, q + 2, q + 3), (q, q + 3, q + 4), (q, q + 4, q + 1), (q + 5, q + 2, q + 1), (q + 5, q + 3, q + 2), (q + 5, q + 4, q + 3), (q + 5, q + 1, q + 4)]; cc += [S(["#f5c23a", "#fbd968", "#eab02e", "#c9c95a", "#dcd06a"][i])] * 6
        ears.append(stash(mesh("ear", vv, ff, mat("ear", None, .75, vcol=True, vary=.16), False, cc)))
    path = lambda x, y: abs((-x * sa + y * ca) - [.33, -.42, .36][v % 3]) < .035
    farm = [(.45, .40), (-.46, .38), (.05, .62)][v % 3]; step = .1013 / 2
    n = 0; bp = [(math.cos(a) * .47, math.sin(a) * .47 - .1) for a in ([3.5, 5.6, .2][v % 3] + k * .36 for k in range(3))]
    for i in range(-44, 45):
        for j in range(-60, 61):
            u = i * .1013 / 2; w = j * .024 + rng.uniform(-.007, .007); x = u * ca - w * sa + rng.uniform(-.008, .008); y = u * sa + w * ca
            if edge(x, y) < .105 or math.hypot(x, y + .1) < CLEAR or path(x, y) or math.hypot(x - farm[0], y - farm[1] + .05) < .2 or any(math.hypot(x - p, y - q + .03) < .1 for p, q in bp): continue
            young = (math.floor(u / .19) % 2 == 0); put(rng.choice(ears[3:] if young else ears[:3]), x, y, H(x, y) - .005, rng.uniform(.62, .8) if young else rng.uniform(.95, 1.2), rng.random() * 6); n += 1
    sx, sy = [(-.52, .30), (.50, -.14), (-.52, .12)][v % 3]; sz = H(sx, sy) + .06; wd = mat("wood", "#7a5230", .85); prim("cyl", wd, (sx, sy, sz + .08), (.016, .016, .26), seg=8); prim("cyl", wd, (sx, sy, sz + .15), (.013, .013, .20), (0, math.pi / 2, 0), seg=8); prim("box", mat("coat", "#3f6e9e", .9, bump=.5), (sx, sy, sz + .115), (.10, .035, .10), bevel=.012); prim("ball", mat("sackh", "#e6cf9a", .9), (sx, sy, sz + .20), (.06, .055, .06)); prim("cone", mat("hatst", "#b8782e", .9), (sx, sy, sz + .245), (.115, .11, .05), seg=18)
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
        h = z - TOP; lay = noise(h * 38, x * 1.3, sd); c = mix(S("#9a4630"), S("#c4785a"), lay); c = mix(c, S("#6a2f26"), sm(.55, .8, fbm(x * 9, y * 9, sd))); g = sm(.52, .66, fbm(x * 2.2 + 9, y * 2.2, sd + 4)) * (1 - sm(.10, .2, h)); return mix(c, S("#8fae45"), np.maximum(g * .85, (1 - sm(.02, .06, h)) * sm(.50, .62, fbm(x * 3.2, y * 3.2, sd + 12)) * .8))
    H = slab(hh, cc, seed=sd)
    br = [mat("brick%d" % i, c, .85, vary=.12) for i, c in enumerate(["#a83a22", "#c75a38", "#8c2f1e"])]
    def stack(x, y, a):
        z = H(x, y); c, s = math.cos(a), math.sin(a)
        for k in range(4):
            for i in range(3 if k < 3 else 2):
                for j in range(2): u, w = (i - 1) * .087 + (.043 if k % 2 else 0), (j - .5) * .060; prim("box", rng.choice(br), (x + u * c - w * s, y + u * s + w * c, z + .020 + k * .039), (.080, .054, .036), (0, 0, a), bevel=.004)
    for x, y, a in [[(.40, -.32, .3), (-.42, -.36, -.4)], [(-.40, -.34, .3), (.42, -.30, .9)], [(.44, -.24, -.5), (-.46, -.22, .5)]][v % 3]: stack(x, y, a)
    kx, ky = [(.50, .22), (-.52, .20), (.52, .1)][v % 3]; z = H(kx, ky); k = mat("kiln", "#c08a68", .9, bump=.8, scale=40); prim("ball", k, (kx, ky, z + .04), (.30, .29, .34)); prim("cyl", k, (kx, ky, z + .25), (.085, .085, .16), seg=14); prim("cyl", mat("arch", "#7c4a34", .9, bump=.6), (kx, ky - .125, z + .065), (.14, .14, .05), (math.pi / 2, 0, 0), seg=20); prim("cyl", mat("hot", "#ff9a32", 1, emit=3.2), (kx, ky - .142, z + .06), (.09, .09, .03), (math.pi / 2, 0, 0), seg=20)
    rk = rock(5, "#a5604a")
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
        c = mix(c, S("#7d9a4a"), (1 - sm(.03, .13, h)) * sm(.52, .68, fbm(x * 4, y * 4, sd + 5)) * .6); return mix(c, S("#f7fafd"), sm(.40, .50, h + (n - .5) * .22))
    H = slab(hh, cc, seed=sd, n=300, m=mat("stone", None, .9, vcol=True, bump=.9, scale=34))
    rk = [rock(i, c) for i, c in enumerate(["#83868e", "#9b978f", "#6c7079"])]
    for x, y in scatter(rng, 40, lambda x, y: math.hypot(x, y + .1) > CLEAR * .98 and y < .3, .1): put(rng.choice(rk), x, y, H(x, y) + .005, rng.uniform(.05, .15), rng.random() * 6)
    fr = fir(3)
    for x, y in scatter(rng, 9, lambda x, y: math.hypot(x, y + .1) > CLEAR + .04 and H(x, y) < TOP + .2, .16): put(fr, x, y, H(x, y) - .01, rng.uniform(.4, .62), rng.random() * 6)
    mx, my = [(.42, -.28), (-.44, -.26), (.46, -.22)][v % 3]; z = H(mx, my); w = mat("beam", "#7d5432", .85, bump=.4); ore = mat("ore", "#5e7390", .35, metal=.55, bump=.6, scale=20)
    for s in (-1, 1): prim("box", w, (mx + s * .07, my, z + .07), (.028, .05, .16), bevel=.004)
    prim("box", w, (mx, my, z + .16), (.2, .06, .032), bevel=.004); prim("box", mat("dark", "#15131a", 1), (mx, my + .03, z + .07), (.12, .03, .15)); prim("ball", mat("rock#83868e", "#83868e", .9, bump=1, scale=22, vary=.15), (mx, my + .12, z + .06), (.34, .2, .34))
    cart = [prim("box", mat("cart", "#5b4636", .7), (0, 0, .05), (.11, .075, .055), bevel=.006)] + [prim("cyl", mat("wheel", "#2f2d31", .5), (a, b, .02), (.036, .036, .014), (math.pi / 2, 0, 0), seg=14) for a in (-.035, .035) for b in (-.042, .042)] + [blobat(ore, i, ((i - 1.5) * .024, (i % 2) * .02 - .01, .09), .045) for i in range(4)]
    cry = mat("crys", "#58a0dc", .12, spec=.9, metal=.2, coat=1, emit=.35)
    for x, y in scatter(rng, 9, lambda x, y: math.hypot(x, y + .1) > CLEAR + .05 and y < .45 and math.hypot(x - mx, y - my) > .14, .24):
        for k in range(4): L = rng.uniform(.07, .13); d = Vector((rng.uniform(-.5, .5), rng.uniform(-.6, .1), 1)).normalized(); e = d.to_track_quat("Z", "Y").to_euler(); C = Vector((x + rng.uniform(-.03, .03), y + rng.uniform(-.02, .02), H(x, y) + L * .3)); prim("cyl", cry, C, (L * .34, L * .34, L), e, seg=6, smooth=False); prim("cone", cry, C + d * L * .62, (L * .34, L * .34, L * .24), e, seg=6, smooth=False)
    c = join(cart, "cart"); c.location = (mx - .02, my - .13, H(mx, my - .13)); c.rotation_euler = (0, 0, .5)
def blobat(m, s, loc, size): o = blob(m, s, .5, 2); o.scale = (size,) * 3; o.location = loc; return o
def desert(v):
    rng = random.Random(600 + v); sd = 260 + v * 7
    def hh(x, y, e): q = (y * 1.0 + x * .35 + .25 * fbm(x * 1.4, y * 1.4, sd, 3)) * 4.2; t = q - np.floor(q); d = np.where(t < .72, t / .72, (1 - t) / .28); return (.085 * sm(0, 1, d) * (.5 + fbm(x * 2, y * 2, sd)) + .003 * np.sin(q * 34)) * hole(x, y, .3) * sm(.05, .25, e)
    ox, oy = .28, -.42; po = lambda x, y: np.hypot((x - ox) / 1.5, y - oy); h0 = hh; hh = lambda x, y, e: h0(x, y, e) * sm(.12, .34, po(x, y)) - .03 * (1 - sm(.10, .15, po(x, y)))
    dc = lambda x, y, z, e: mix(mix(mix(S("#dca65a"), S("#f0cb84"), fbm(x * 4, y * 4, sd)), S("#c98a45"), sm(.6, .85, fbm(x * 11, y * 11, sd)) * .5), S("#7fa63e"), (1 - sm(.15, .24, po(x, y) + .05 * fbm(x * 9, y * 9, 3))) * .95)
    H = slab(hh, dc, seed=sd, sand="#ecd3a0", turf=None); prim("cyl", mat("pondw", "#2f9db0", .08, spec=.9, coat=1), (ox, oy, TOP - .008), (.42, .28, .006), seg=40)
    def palm(x, y, s, lean):
        z = H(x, y); t = mat("palmt", "#9a6b3c", .9, bump=.8); lf = mat("palml", "#4f9a3a", .8, vary=.2); px = x
        for i in range(7): prim("cyl", t, (x + lean * (i / 6) ** 2, y, z + i * .048 * s), (.036 * s, .036 * s, .055 * s), (0, lean * i / 5, 0), seg=10)
        px += lean; zz = z + .31 * s
        for k in range(9):
            a = k * .698; v = []; f = []
            for i in range(6): u = i / 5; L = .20 * s * u; w = .036 * s * math.sin(min(1, u * 1.1 + .12) * math.pi); hh_ = .05 * s * math.sin(u * 2.6) - .09 * s * u * u; v += [(px + math.cos(a) * L - math.sin(a) * w, y + math.sin(a) * L + math.cos(a) * w, zz + hh_ - .01), (px + math.cos(a) * L, y + math.sin(a) * L, zz + hh_), (px + math.cos(a) * L + math.sin(a) * w, y + math.sin(a) * L - math.cos(a) * w, zz + hh_ - .01)]
            for i in range(5): q = i * 3; f += [(q, q + 3, q + 4, q + 1), (q + 1, q + 4, q + 5, q + 2)]
            mesh("frond", v, f, lf)
        for k in range(3): prim("ball", mat("coco", "#6b4021", .8), (px + math.cos(k * 2.1) * .025, y + math.sin(k * 2.1) * .025, zz - .015), (.034 * s,) * 3, seg=10)
    palm(.02, -.40, 1.15, -.06); palm(.55, -.30, 1.0, .07); palm(.46, -.20, 1.3, -.05)
    ms = mat("ruin", "#e8d3a6", .9, bump=.8, scale=18)
    for x, y, hgt in ((-.50, -.22, .30), (-.36, -.34, .16), (-.62, -.02, .22)): z = H(x, y); prim("cyl", ms, (x, y, z + hgt / 2), (.09, .09, hgt), bevel=.006, seg=14); prim("box", ms, (x, y, z + .01), (.13, .13, .04), bevel=.006); hgt > .25 and prim("box", ms, (x, y, z + hgt), (.13, .13, .035), (0, .08, 0), bevel=.006)
    prim("cyl", ms, (-.22, -.52, H(-.22, -.52) + .04), (.085, .085, .2), (math.pi / 2, 0, 1.1), bevel=.006, seg=14)
    g = mat("cactus", "#4f8a4b", .8, bump=.8, scale=60)
    def cactus(x, y, s):
        z = H(x, y); prim("cyl", g, (x, y, z + .13 * s), (.07 * s, .07 * s, .28 * s), bevel=.03 * s, seg=16); prim("ball", g, (x, y, z + .27 * s), (.07 * s, .07 * s, .07 * s))
        for k, h in ((-1, .13), (1, .17)): prim("cyl", g, (x + k * .055 * s, y, z + h * s), (.042 * s, .042 * s, .07 * s), (0, math.pi / 2, 0), seg=12); prim("cyl", g, (x + k * .09 * s, y, z + (h + .045) * s), (.042 * s, .042 * s, .1 * s), seg=12); prim("ball", g, (x + k * .09 * s, y, z + (h + .095) * s), (.042 * s,) * 3); prim("ball", g, (x + k * .09 * s, y, z + h * s), (.042 * s,) * 3)
    cactus(-.48, .30, 1.35); cactus(.60, .16, 1.0); cactus(.34, .56, 1.15)
    m = mat("mesa", "#bf7440", .9, bump=.9, scale=20, vary=.1)
    for i, (x, y, s, h) in enumerate([(.05, .62, .30, .34), (-.2, .66, .2, .2), (-.6, -.2, .12, .1)]): o = blob(m, i + 3, .35); o.scale = (s, s * .8, h * 1.6); o.location = (x, y, H(x, y))
    bone = mat("bone", "#f5ead3", .7); x, y = -.02, .40; z = H(x, y); prim("ball", bone, (x, y, z + .03), (.085, .06, .055)); [prim("cyl", bone, (x + s * .05, y, z + .055), (.012, .012, .08), (0, s * .9, 0), seg=8) for s in (-1, 1)]
def coast(k, v):
    """海岸：贴着地块第 k 条边往外铺的一段沙滩，带礁石、水草、贝壳；外沿化进水里"""
    rng = random.Random(900 + k * 7 + v); A = math.radians(60 * k); W = .36; vv = []; ff = []; cc = []; nr, na = 26, 90
    for i in range(na + 1):
        a = A + (i / na - .5) * math.radians(66); u = math.cos((a - A)); r0 = APO / u * .985; X, Y = math.cos(a), math.sin(a)
        for j in range(nr + 1):
            t = j / nr; wob = .75 + .5 * float(fbm(np.array(X * 3 + 9), np.array(Y * 3 + 9), 71 + v)); r = r0 + t * W * wob; x, y = X * r, Y * r; n = float(fbm(np.array(x * 14), np.array(y * 14), 5)); z = TOP - .045 - .17 * t ** 1.25 + (n - .5) * .02 * (1 - t); side = min(i, na - i) / na; vv.append((x, y, z))
            c = mix(mix(S("#ecd6a2"), S("#d9ba7c"), n), S("#b8955e"), float(sm(.42, .72, t)) * .8); cc.append((*c[:3], float((1 - sm(.62, .98, t + (n - .5) * .25)) * sm(0, .05, side))))
    for i in range(na):
        for j in range(nr): q = i * (nr + 1) + j; ff.append((q, q + 1, q + nr + 2, q + nr + 1))
    m = mat("beach", None, .9, vcol=True, bump=.35, scale=60); nt = m.node_tree; at = [n for n in nt.nodes if n.type == "VERTEX_COLOR"][0]; nt.links.new(at.outputs["Alpha"], nt.nodes["Principled BSDF"].inputs["Alpha"]); mesh("beach", vv, ff, m, True, cc)
    P = lambda r, w: (math.cos(A) * r - math.sin(A) * w, math.sin(A) * r + math.cos(A) * w); rk = [rock(i + 40, c) for i, c in enumerate(("#8d8478", "#a69a88", "#6f6a66"))]; hz = lambda r: TOP - .045 - .17 * max(0, (r - APO) / W) ** 1.25
    for q in range(3 if v == 0 else 2):
        w0 = rng.uniform(-.40, .40); r0 = rng.uniform(1.00, 1.10)
        for i in range(rng.randrange(3, 6)): r, w = r0 + rng.uniform(-.05, .05), w0 + rng.uniform(-.07, .07); x, y = P(r, w); s = rng.uniform(.045, .13); put(rng.choice(rk), x, y, hz(r) + s * .12, s, rng.random() * 6)
    gm = mat("beachg", "#8fa94a", .9, vary=.3)
    for q in range(5): r, w = rng.uniform(.885, .95), rng.uniform(-.44, .44); x, y = P(r, w); [prim("cone", gm, (x + rng.uniform(-.02, .02), y + rng.uniform(-.015, .015), hz(r) + .025), (.012, .012, .08), (rng.uniform(-.5, .5), rng.uniform(-.5, .5), 0), seg=5) for _ in range(6)]
    for q in range(6): r, w = rng.uniform(.92, 1.06), rng.uniform(-.44, .44); x, y = P(r, w); prim("ico", mat("shell%d" % (q % 3), ("#fff2e0", "#f2b7a0", "#e8dccb")[q % 3], .6), (x, y, hz(r) + .005), (.024, .018, .014), (0, 0, q), seg=1)
    if v == 1: x, y = P(1.0, rng.uniform(-.2, .2)); d = mat("drift", "#b79a78", .95, bump=.8); prim("cyl", d, (x, y, hz(1.0) + .02), (.035, .035, .24), (math.pi / 2, 0, A + .4), seg=9); prim("cyl", d, (x + .03, y, hz(1.0) + .05), (.02, .02, .10), (.6, .4, 0), seg=7)
TILES = {"forest": (forest, 3), "pasture": (pasture, 3), "fields": (fields, 3), "hills": (hills, 3), "mountain": (mountain, 3), "desert": (desert, 1)}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for k, (f, n) in TILES.items():
        for v in range(n):
            nm = f"{k}-{v}"
            if want and nm not in want and k not in want: continue
            if k == "fields" and not v and not os.environ.get("NOSAIL"):   # 会转的叶片：只留叶片，别的都藏起来
                for i in range(12):
                    reset(); SAILS = .45 + i * math.pi / 24; f(v); SAILS = None; bpy.context.scene.cycles.samples = 24
                    for o in bpy.context.scene.objects:
                        if o.type == "MESH" and not (o.data.materials and o.data.materials[0].name.startswith(("sail", "wood")) and o.location.z > .3): o.hide_render = True
                    shoot(os.path.join(out, f"sail-{i:02d}.png"), 1.0, 1.0, .4, .56, .45)
            reset(); f(v); shoot(os.path.join(out, nm + ".png"), 2.0, 2.2, 0, .30, ppu=PPU * 1.25); print("ok", nm, flush=True)
    for k in range(6):
        for v in range(2):
            nm = f"coast{k}-{v}"
            if want and nm not in want and "coast" not in want: continue
            reset(); coast(k, v); shoot(os.path.join(out, nm + ".png"), 2.9, 2.5, 0, 0, ppu=PPU * .8); print("ok", nm, flush=True)
