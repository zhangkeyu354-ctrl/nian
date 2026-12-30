"""航海家的地块、船和标记：python3 sea.py 输出目录 [名字…]。镜头、比例和 tiles.py、pieces.py 一样。"""
import sys, math, random, numpy as np
from kit import *
import tiles
from tiles import blob, rock, oak, fir, hole, S, CLEAR, grass_col
import pieces
from pieces import COLORS, SECOND, TRIM, pal, full, prim, flag, window, tiled, gwall, timber, plinth, tower, crenel, base

# ---------- 地块 ----------
def gold(v):
    """金矿：山涧从石台上落下来，河滩里全是金砂，边上架着淘金槽"""
    rng = random.Random(700 + v); sd = 310 + v * 29; sx = -1 if v else 1
    bank = lambda y: sx * (.30 * math.sin(y * 2.4 + .5) + .05)
    B = lambda y: sx * (.30 * np.sin(y * 2.4 + .5) + .05)
    def hh(x, y, e):
        cl = .34 * sm(.30, .46, y + .10 * np.sin(x * 5) + .10 * fbm(x * 4, y * 4, sd)); q = cl / .085; f = np.floor(q); cl = (f + sm(.5, .95, q - f)) * .085
        r = np.abs(x - B(y)); riv = np.exp(-(r / .10) ** 4); h = cl + .05 * fbm(x * 3, y * 3, sd + 1) + .012 * fbm(x * 18, y * 18, sd + 2); h = h * (1 - riv * .55) - .035 * riv * (y < .42); return h * (.35 + .65 * hole(x, y)) * sm(.04, .24, e)
    def cc(x, y, z, e):
        n = fbm(x * 7, y * 7, sd); c = grass_col(x, y, sd, "#8bb045", "#66912f", "#c0b452"); rockc = mix(S("#a88a63"), S("#8a6c4d"), n); c = mix(c, rockc, sm(.055, .12, z - TOP)); c = mix(c, S("#93b04c"), sm(.30, .36, z - TOP) * .8)
        r = np.abs(x - B(y)); c = mix(c, S("#e2b44c"), np.exp(-(r / .19) ** 4) * (z - TOP < .10)); g = sm(.60, .70, fbm(x * 26, y * 26, sd + 8)) * np.exp(-(r / .24) ** 2); return mix(c, S("#ffd24a"), g)
    H = slab(hh, cc, seed=sd, sand="#e6cb8c")
    w = mat("goldw", "#38a8c0", .06, spec=.9, coat=1); vv = []; ff = []; ys = np.linspace(-.93, .82, 90)
    for i, y in enumerate(ys):
        x = bank(y); wd = .062 + .012 * math.sin(y * 19); z = max(H(x, y), TOP - .02) + .014
        for k in (-1, -.5, 0, .5, 1): vv.append((x + k * wd, y, z + .004 * math.sin(y * 40 + k * 3)))
        if i:
            for k in range(4): q = (i - 1) * 5 + k; ff.append((q, q + 1, q + 6, q + 5))
    mesh("river", vv, ff, w)
    fo = mat("foam", "#f2fbff", .6)
    for i in range(26):                                                    # 瀑布脚下的水花
        y = .30 + rng.uniform(-.05, .02); x = bank(y) + rng.uniform(-.07, .07); g = rng.uniform(.015, .036); prim("ball", fo, (x, y, H(x, y) + .02), (g, g, g * .7), seg=10)
    au = mat("nug", "#ffc531", .22, metal=.85, bump=.5, scale=26, emit=.10); nug = [stash(blob(au, i + 3, .30, 2)) for i in range(3)]
    for x, y in scatter(rng, 34, lambda x, y: math.hypot(x, y + .1) > CLEAR and abs(x - bank(y)) < .32 and abs(x - bank(y)) > .07 and y < .34, .07): put(rng.choice(nug), x, y, H(x, y) + .008, rng.uniform(.045, .090), rng.random() * 6)
    qz = mat("quartz", "#e9e2d6", .5, bump=.5); 
    for i in range(12):                                                     # 崖壁上的金脉
        x = rng.uniform(-.55, .55); y = .34 + rng.uniform(-.03, .06); z = H(x, y - .05); put(rng.choice(nug), x, y - .05, z + .03, rng.uniform(.06, .11), rng.random() * 6)
    wd = mat("sluice", "#a06a36", .8, bump=.5, scale=40); dk = mat("sluiced", "#6f4524", .85, bump=.4); X0 = bank(-.02) + sx * .24; a = sx * .12     # 淘金槽
    for i in range(3):
        y = .10 - i * .13; x = X0 + sx * .02 * i; z = H(x, y) + .16 - i * .035
        for s in (-1, 1): prim("box", wd, (x + s * .038, y, z + .02), (.012, .15, .045), (.24, 0, a), bevel=.002)
        prim("box", dk, (x, y, z), (.076, .15, .010), (.24, 0, a)); prim("box", w, (x, y, z + .012), (.060, .15, .004), (.24, 0, a))
        for s in (-1, 1): prim("cyl", dk, (x + s * .045, y, z - .07), (.014, .014, .17), (0, s * .12, 0), seg=8)
    px, py = X0 + sx * .16, -.36; z = H(px, py); prim("cyl", dk, (px, py, z + .045), (.10, .10, .09), bevel=.006, seg=18); prim("torus", mat("hoop", "#c79a3d", .3, metal=.8), (px, py, z + .06), (.102, .102, .1), r2=.05); [put(rng.choice(nug), px + rng.uniform(-.026, .026), py + rng.uniform(-.026, .026), z + .095, .034, rng.random() * 6) for _ in range(7)]
    prim("cyl", mat("pan", "#6d7078", .35, metal=.7), (px - sx * .12, py - .08, H(px - sx * .12, py - .08) + .018), (.12, .12, .018), (.25, .1, 0), bevel=.005, seg=26); prim("cyl", au, (px - sx * .12, py - .083, H(px - sx * .12, py - .08) + .028), (.07, .06, .008), (.25, .1, 0), seg=18)
    tr = [fir(5, "#2c6a45", "#3d8c4b"), oak(6, "#7fa83a")]
    for x, y in scatter(rng, 14, lambda x, y: math.hypot(x, y + .1) > CLEAR + .04 and abs(x - bank(y)) > .19 and math.hypot(x - X0, y) > .17 and math.hypot(x - px, y - py) > .18, .17): put(tr[0] if y > .3 else rng.choice(tr), x, y, H(x, y) - .02, rng.uniform(.42, .72), rng.random() * 6)
    rk = rock(5, "#9a805e")
    for x, y in scatter(rng, 14, lambda x, y: math.hypot(x, y + .1) > CLEAR and abs(x - bank(y)) > .06, .16): put(rk, x, y, H(x, y), rng.uniform(.04, .10), rng.random() * 6)
def fog(v):
    """迷雾：一整格翻滚的云，中间一个淡淡的漩涡"""
    rng = random.Random(800 + v); a = [mat("cl%d" % i, h, 1, vary=.03) for i, h in enumerate(("#dfe8f4", "#bccbe0", "#93a9c8"))]; big = [stash(blob(m, i, .16, 3)) for i, m in enumerate(a)]
    pts = []
    for _ in range(9000):
        x, y = rng.uniform(-.9, .9), rng.uniform(-1, 1); e = edge(x, y)
        if e < .13: continue
        r = min(.25, .06 + e * .34) * rng.uniform(.75, 1.15)
        if all((x - p) ** 2 + (y - q) ** 2 > (r * .52 + s * .30) ** 2 for p, q, s in pts): pts.append((x, y, r))
    for x, y, r in pts:
        d = math.hypot(x, y + .05); h = .10 + .13 * math.sin(d * 9 + math.atan2(y, x) * 2 + v) * .5 + .16 * min(1, edge(x, y) * 2.2); put(big[0 if h > .19 else 1 if h > .12 else 2], x, y, h, (r * 2, r * 1.8, r * 1.35), rng.random() * 6)
    for i in range(46): t = i / 46; an = i * .42 + v; r = .10 + .42 * t; x, y = math.cos(an) * r, math.sin(an) * r * .95; put(big[0], x, y, .34 - t * .06, .10 + .07 * t, rng.random() * 6)

# ---------- 船 ----------
def sail(cx, cy, z0, h, w, yaw, m, stripe=None, belly=.075, top=.86, K=14):
    """鼓着风的方帆：yaw 是帆桁的朝向，鼓向镜头这一边。stripe 是第几列到第几列用另一种颜色"""
    sx, sy = math.cos(yaw), math.sin(yaw); nx, ny = sy, -sx; v = []; f = []; g = []
    for i in range(K + 1):
        for j in range(K + 1): a = i / K - .5; b = j / K; q = w * (1 - (1 - top) * b) * (1 - .06 * math.sin(b * math.pi)); bul = belly * math.cos(a * math.pi) ** .8 * math.sin((b * .86 + .10) * math.pi) ** .8; v.append((cx + sx * a * q + nx * bul, cy + sy * a * q + ny * bul, z0 + b * h - .02 * math.cos(a * math.pi) * (1 - b)))
    for i in range(K):
        for j in range(K): q = i * (K + 1) + j; (g if stripe and stripe(i / K, j / K) else f).append((q, q + K + 1, q + K + 2, q + 1))
    out = [mesh("sail", v, f, m)]
    if g: out.append(mesh("sail2", v, g, stripe.m))
    for o in out: s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = .007
    return lambda a, b: (cx + sx * a * w * .95 + nx * (belly * math.cos(a * math.pi) ** .8 * math.sin((b * .86 + .10) * math.pi) ** .8 + .006), cy + sy * a * w * .95 + ny * (belly * math.cos(a * math.pi) ** .8 * math.sin((b * .86 + .10) * math.pi) ** .8 + .006), z0 + b * h)
HEAD = (-math.pi / 2 + .22, math.pi / 6 + math.pi, -math.pi / 6)        # 船头都朝着镜头这边
def ship(c, k, war=False, black=False, size=1.0):
    """船：木壳、本家颜色的船帮和大帆。war 是战船（船头撞角、舷边盾牌）；black 是海盗船"""
    A = HEAD[k]; ca, sa = math.cos(A), math.sin(A); Z = size; p = None if black else full(c)
    W = lambda u, w, z: (Z * (u * ca - w * sa), Z * (u * sa + w * ca), Z * z)
    wood = mat("hullb", "#40302a", .75, bump=.5, scale=40) if black else mat("hulln", "#9a6233", .6, bump=.4, scale=40, coat=.2); low = mat("hulll", "#2a1f1e" if black else "#6b3f20", .8, bump=.5, scale=40); band = mat("bk", "#1c1a20", .5, coat=.3) if black else p["roof"]; trim = mat("bkt", "#b08a3a", .3, metal=.8) if black else mat("shiptrim" + c, TRIM[c], .5, coat=.3); deck = mat("deckb", "#6b5240", .8, bump=.4) if black else mat("deck", "#d2a46a", .75, bump=.4, scale=50); spar = mat("spar", "#5b3a20", .7, bump=.3); cloth = mat("sailb", "#24222a", .8, bump=.25) if black else mat("sail" + c, COLORS[c][0], .72, bump=.18, scale=50); cl2 = mat("sailb2", "#7c1a18", .8) if black else mat("sail2" + c, SECOND[c] if c != "white" else "#2c3a56", .72); cream = mat("sailc", "#f7ecd2", .75, bump=.15)
    n = 26; L = .33; hw = lambda t: .074 * max(0, 1 - (abs(t) ** (2.2 if t > 0 else 4.5))) ** (.72 if t > 0 else .55) + .004; rise = lambda t: .085 * max(0, t) ** 2.2 + .055 * max(0, -t) ** 2.5
    prof = [(1.03, .152), (1.0, .118), (.97, .080), (.72, .030), (.25, .004)]; prof = prof + [(-a, z) for a, z in reversed(prof)]; J = len(prof); v = []; fs = {0: [], 1: [], 2: []}
    for i in range(n + 1):
        t = i / n * 2 - 1; u = t * L * (1 + .10 * max(0, t))
        for a, z in prof: v.append(W(u + (z - .07) * .35 * max(0, t), a * hw(t), z + rise(t) * (.35 + .65 * z / .152)))
    for i in range(n):
        for j in range(J - 1): g = min(j, J - 2 - j); fs[0 if g == 0 else 1 if g == 1 else 2].append((i * J + j, i * J + j + 1, (i + 1) * J + j + 1, (i + 1) * J + j))
    fs[2] += [tuple(range(J)), tuple(range(n * J, n * J + J))[::-1]]
    for q, m in ((0, band), (1, wood), (2, low)): o = mesh("hull%d" % q, v, fs[q], m); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = .010 * Z
    dv = [W((i / n * 2 - 1) * L * .97, s * hw(i / n * 2 - 1) * .95, .116 + rise(i / n * 2 - 1) * .8) for i in range(n + 1) for s in (-1, 1)]; mesh("deck", dv, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n)], deck, False)
    box = lambda m, u, w, z, su, sw, sz, b=.004, tilt=0: prim("box", m, W(u, w, z), (su * Z, sw * Z, sz * Z), (0, tilt, A), bevel=b * Z)
    # 船舷的金边、尾楼、船头的斜桅
    for s in (-1, 1):
        for i in range(n): t0, t1 = i / n * 2 - 1, (i + 1) / n * 2 - 1; a, b = Vector(W(t0 * L * (1 + .10 * max(0, t0)) + .03 * max(0, t0), s * hw(t0) * 1.04, .154 + rise(t0))), Vector(W(t1 * L * (1 + .10 * max(0, t1)) + .03 * max(0, t1), s * hw(t1) * 1.04, .154 + rise(t1))); d = b - a; prim("cyl", trim, (a + b) / 2, (.012 * Z, .012 * Z, d.length * 1.1), d.to_track_quat("Z", "Y").to_euler(), seg=8)
    box(wood, -.245, 0, .185, .13, .125, .085); box(deck, -.245, 0, .232, .15, .145, .012); box(band, -.313, 0, .195, .012, .13, .06); [prim("ball", mat("lan", "#8dffb0" if black else "#ffd777", .3, emit=5 if black else 2.4), W(-.32, s * .05, .285), (.026 * Z,) * 3, seg=12) for s in (-1, 1)]; [prim("cyl", spar, W(-.32, s * .05, .255), (.007 * Z, .007 * Z, .05 * Z), seg=6) for s in (-1, 1)]
    for s in (-1, 0, 1): prim("cyl", trim, W(-.245 + s * .055, -.066, .258), (.008 * Z, .008 * Z, .045 * Z), seg=6); prim("cyl", trim, W(-.245 + s * .055, .066, .258), (.008 * Z, .008 * Z, .045 * Z), seg=6)
    bow = Vector((ca * math.cos(.5), sa * math.cos(.5), math.sin(.5))); prim("cyl", spar, Vector(W(.40, 0, .285)), (.014 * Z, .014 * Z, .17 * Z), bow.to_track_quat("Z", "Y").to_euler(), seg=8)
    # 桅杆、帆桁、帆。帆的朝向不跟着船身走，总有大半张脸对着镜头
    yaw = (.10, .16, -.16)[k]; mh = .60; prim("cyl", spar, W(.0, 0, mh / 2 + .1), (.020 * Z, .020 * Z, mh * Z), seg=10); M = W(.0, 0, 0); q = (math.cos(yaw), math.sin(yaw))
    for z, w in ((.235, .37), (.565, .31)): prim("cyl", spar, (M[0], M[1], z * Z), (.014 * Z, .014 * Z, w * Z), (0, math.pi / 2, yaw), seg=8)
    st = (lambda a, b: .36 < a < .64) if not black else (lambda a, b: b < .13); st2 = type("st", (), {"__call__": lambda self, a, b: st(a, b), "m": cl2 if black or c == "white" else cream})()
    on = sail(M[0] + q[1] * .012 * Z, M[1] - q[0] * .012 * Z, .245 * Z, .315 * Z, .345 * Z, yaw, cream if c == "white" and not black else cloth, st2, .072 * Z)
    e = (math.pi / 2, 0, yaw)
    if black:   # 骷髅旗
        bo = mat("bone2", "#f1e9d6", .6); X, Y, zz = on(0, .60); prim("ball", bo, (X, Y, zz), (.115 * Z, .03 * Z, .105 * Z), (0, 0, yaw), seg=20); X, Y, zz = on(0, .43); prim("box", bo, (X, Y, zz), (.062 * Z, .026 * Z, .045 * Z), (0, 0, yaw), bevel=.008)
        for s in (-1, 1): X, Y, zz = on(s * .075, .60); prim("ball", mat("sock", "#100f14", 1), (X + q[1] * .013, Y - q[0] * .013, zz), (.034 * Z, .016 * Z, .036 * Z), (0, 0, yaw), seg=12); X, Y, zz = on(0, .30); prim("cyl", bo, (X, Y, zz), (.020 * Z, .020 * Z, .24 * Z), (0, s * 1.12, yaw), seg=8)
    else:       # 帆上一枚本家的圆章
        X, Y, zz = on(0, .56); prim("cyl", trim if c != "orange" else cream, (X, Y, zz), (.115 * Z, .115 * Z, .012 * Z), e, seg=30); prim("cyl", cloth if c != "white" else cl2, (X + q[1] * .006, Y - q[0] * .006, zz), (.085 * Z, .085 * Z, .012 * Z), e, seg=30); prim("cone", trim if c != "orange" else cream, (X + q[1] * .012, Y - q[0] * .012, zz), (.054 * Z, .054 * Z, .008 * Z), e, seg=4, r2=.6)
    prim("cyl", spar, (M[0], M[1], .605 * Z), (.055 * Z, .055 * Z, .035 * Z), bevel=.004, seg=14); L2 = .13 * Z; pen = [(M[0], M[1], .715 * Z), (M[0], M[1], .635 * Z), (M[0] + L2, M[1] - .02, .665 * Z), (M[0] + L2, M[1] - .02, .695 * Z)]; o = mesh("pen", pen, [(0, 1, 2, 3)], cl2 if black else cloth if c != "white" else cl2, False); o.modifiers.new("t", "SOLIDIFY").thickness = .006; prim("cyl", spar, (M[0], M[1], .67 * Z), (.010 * Z, .010 * Z, .12 * Z), seg=8)
    rope = mat("rope2", "#cdb489", .9)
    for u in (.36, -.30):
        a, b = Vector(W(u, 0, .22)), Vector((M[0], M[1], .60 * Z)); d = b - a; prim("cyl", rope, (a + b) / 2, (.005 * Z, .005 * Z, d.length), d.to_track_quat("Z", "Y").to_euler(), seg=5)
    if war or black:
        met = mat("ram", "#c9ccd4", .25, metal=.85) if not black else mat("ramb", "#8e7a3c", .3, metal=.8); d = Vector((ca, sa, -.12)); prim("cone", met, Vector(W(.415, 0, .115)), (.075 * Z, .075 * Z, .15 * Z), d.to_track_quat("Z", "Y").to_euler(), seg=16)
        sh = [band if not black else cl2, met]
        for i in range(5):
            for s in (-1, 1): u = -.15 + i * .085; X = W(u, s * (hw(u / L) + .012), .148 + rise(u / L)); prim("cyl", sh[0], X, (.078 * Z, .078 * Z, .014 * Z), (math.pi / 2, 0, A), bevel=.004, seg=18); X = W(u, s * (hw(u / L) + .020), .148 + rise(u / L)); prim("ball", sh[1], X, (.030 * Z, .030 * Z, .030 * Z), seg=10)
        for i in range(3): X = W(-.06 + i * .07, 0, .30); prim("cyl", spar, W(.10 + i * .045, .03 * (i - 1), .20), (.008 * Z, .008 * Z, .17 * Z), (.1 * (i - 1), .12, 0), seg=6); prim("cone", met, W(.10 + i * .045 + .010, .03 * (i - 1), .30), (.020 * Z, .020 * Z, .045 * Z), (.1 * (i - 1), .12, 0), seg=8)

# ---------- 标记 ----------
def village():
    """织布的小村：两间圆顶小屋、晾布架、一卷卷布"""
    prim("cyl", mat("kerb", "#efe3c6", .8, bump=.4), (0, 0, .008), (.52, .48, .03), bevel=.01, seg=40); prim("cyl", mat("vyard", "#b7b06a", .95, bump=.8, scale=50), (0, 0, .020), (.47, .43, .03), seg=40)
    clay = mat("clay", "#ecd9b4", .9, bump=.6, scale=30); th = mat("thatch", "#c9963f", .95, bump=1, scale=80); dk = mat("door", "#4b2f1c", .8); wd = mat("vw", "#8a5a33", .85, bump=.5)
    for x, y, s in ((-.10, .08, 1), (.10, .10, .78)):
        prim("cyl", clay, (x, y, .03 + .065 * s), (.19 * s, .19 * s, .13 * s), seg=26, bevel=.01); [prim("cone", th, (x, y, .03 + (.155 + i * .042) * s), ((.27 - i * .075) * s, (.27 - i * .075) * s, .075 * s), seg=20, r2=.42) for i in range(3)]; prim("ball", th, (x, y, .03 + .285 * s), (.04 * s,) * 3, seg=10); prim("box", dk, (x + .01, y - .094 * s, .03 + .045 * s), (.055 * s, .016, .09 * s), bevel=.004)
    for x in (-.17, .17): prim("cyl", wd, (x, -.10, .13), (.016, .016, .22), seg=8)
    prim("cyl", wd, (0, -.10, .235), (.013, .013, .37), (0, math.pi / 2, 0), seg=8); cs = ("#c8372d", "#f0b429", "#2f7fb8", "#f6ead0")
    for i, c in enumerate(cs):
        K = 6; x0 = -.150 + i * .078; v = [(x0 + (a / K) * .068, -.105 + .012 * math.sin(a / K * 9 + i), .235 - b / 5 * (.13 + .02 * (i % 2)) ) for a in range(K + 1) for b in range(6)]; f = [(a * 6 + b, a * 6 + b + 1, a * 6 + b + 7, a * 6 + b + 6) for a in range(K) for b in range(5)]; mesh("clo", v, f, mat("vc%d" % i, c, .85, bump=.3)).modifiers.new("t", "SOLIDIFY").thickness = .006
def cloth():
    """一卷布：图标和飞来飞去的布匹"""
    a = mat("bolt", "#c8372d", .8, bump=.35, scale=70); b = mat("bolt2", "#f2c14a", .8); c = mat("boltc", "#f6ead0", .8); w = mat("core", "#a87442", .8)
    for x, y, z, m in ((-.09, .05, .075, a), (.09, .05, .075, mat("bolt3", "#2f7fb8", .8, bump=.35, scale=70)), (0, -.02, .19, b)):
        prim("cyl", m, (x, y, z), (.15, .15, .34), (math.pi / 2, 0, 0), bevel=.012, seg=30); prim("cyl", c, (x, y - .171, z), (.115, .115, .008), (math.pi / 2, 0, 0), seg=26); prim("cyl", m, (x, y - .175, z), (.075, .075, .008), (math.pi / 2, 0, 0), seg=22); prim("cyl", w, (x, y - .179, z), (.035, .035, .012), (math.pi / 2, 0, 0), seg=14)
        for q in (-.08, .08): prim("cyl", c, (x, y + q, z), (.154, .154, .022), (math.pi / 2, 0, 0), seg=30)
def fort(c):
    """海盗堡垒：礁石上一座黑旗石堡，底下压着这家颜色的旗子"""
    p = full(c); st = mat("fst", "#7d776f", .9, bump=.9, scale=20); d2 = mat("fdk", "#4d4844", .9, bump=.8, scale=20); bl = mat("fbl", "#211f26", .7, bump=.3); rk = [rock(i, h) for i, h in enumerate(("#6e6861", "#8a8278"))]; rng = random.Random(4)
    p.update(wall2=st, wall3=d2, stone=d2, roof=bl, roof2=mat("fbl2", "#3a3640", .7), cloth=bl, raw=mat("rawwood", "#8a6a44", .8, bump=.4, scale=50))
    for i in range(16): a = i / 16 * 6.283; put(rng.choice(rk), math.cos(a) * .27, math.sin(a) * .25, .03, rng.uniform(.10, .17), rng.random() * 6)
    prim("cyl", d2, (0, 0, .05), (.52, .48, .10), bevel=.02, seg=20); tower(-.12, .06, .095, .36, p, .20, .13, 2); tower(.15, .05, .07, .26, p, 0, 0, 1); prim("box", st, (.02, .05, .16), (.24, .17, .20), bevel=.01); crenel(-.10, -.05, .13, -.05, .24, p, 5); crenel(-.23, -.14, .22, -.16, .13, p, 6)
    prim("box", mat("gate", "#2a1b12", .9, bump=.6), (0, -.186, .085), (.085, .014, .10)); bo = mat("bone2", "#f1e9d6", .6); prim("ball", bo, (.02, -.078, .235), (.075, .03, .07), seg=16); [prim("ball", mat("sock", "#100f14", 1), (.02 + s * .017, -.093, .240), (.020, .010, .022), seg=8) for s in (-1, 1)]; prim("box", bo, (.02, -.080, .198), (.04, .024, .026), bevel=.005)
    for s in (-1, 1): prim("box", mat("sail" + c, COLORS[c][0], .72), (s * .125, -.190, .095), (.062, .010, .11), bevel=.002); prim("box", mat("shiptrim" + c, TRIM[c], .5), (s * .125, -.196, .055), (.062, .006, .014))
    [prim("ball", mat("lan", "#8dffb0", .3, emit=5), (x, -.17, .20), (.024,) * 3, seg=10) for x in (-.055, .055)]
def beach(c):
    """登陆点：沙滩上插一面本家的旗，围一圈石子"""
    p = full(c); rng = random.Random(3); prim("cyl", mat("bsand", "#ecd6a2", .95, bump=.6, scale=40), (0, 0, .010), (.40, .37, .025), bevel=.008, seg=36); m = [mat("roof" + c, COLORS[c][0], .55, bump=.35, scale=60, coat=.25), mat("bstone", "#d8ccb2", .9, bump=.6)]
    for i in range(16): a = i / 16 * 6.283; prim("ico", m[i % 2], (math.cos(a) * .185, math.sin(a) * .172, .030), (.058, .050, .040), (0, 0, a), seg=2)
    for s in (-1, 1): prim("box", mat("planks", "#a8713c", .8, bump=.5), (0, -.02, .028), (.22, .042, .018), (0, 0, s * .8), bevel=.004)
    flag(0, .0, .03, .34, p, .20, .13)
def medal(kind):
    """立在边上的圆章：分数、长城、大桥、灯塔、不能落脚的叉"""
    a = math.pi / 2 - ELEV; q = Vector((0, -math.cos(ELEV), math.sin(ELEV))); C = Vector((0, 0, .20)); up = Vector((0, math.sin(ELEV), math.cos(ELEV))); X = Vector((1, 0, 0)); brass = mat("brass2", "#e2ac3c", .28, metal=.75); face = {"vp": "#b3221a", "wall": "#6f8f4a", "bridge": "#3f86a8", "light": "#35507c", "x": "#8d1912"}[kind]; r = .30 if kind != "x" else .20
    prim("cyl", brass, C, (r * 1.18, r * 1.18, .05), (a, 0, 0), bevel=.012, seg=60); prim("cyl", mat("md" + kind, face, .4, coat=.6), C + q * .024, (r, r, .02), (a, 0, 0), bevel=.005, seg=60); P = lambda x, y, z=.040: C + X * x + up * y + q * z; iv = mat("ivory", "#fff3d6", .45, coat=.3); B = lambda m, x, y, w, h, rz=0, z=.042: prim("box", m, P(x, y, z), (w, .016, h), (a - math.pi / 2, 0, 0) if not rz else (Vector((0, 0, 1)), 0)[1] or (a - math.pi / 2, rz, 0), bevel=.003)
    if kind == "vp":     # 两枝月桂抱着一颗星
        au = mat("laurel", "#ffd65a", .25, metal=.8)
        for s in (-1, 1):
            for i in range(7): t = -1.25 + i * .36; x, y = s * math.cos(t) * .108, math.sin(t) * .108; prim("ball", au, P(x, y), (.050, .016, .024), (a - math.pi / 2, -s * (t + 1.57 + .5) if s > 0 else (t + 1.57 + .5), 0), seg=12)
        for i in range(5): t = math.pi / 2 + i * 2 * math.pi / 5; prim("ball", au, P(math.cos(t) * .026, math.sin(t) * .026), (.052, .018, .024), (a - math.pi / 2, -t, 0), seg=12)
    elif kind == "wall": [B(iv, 0, -.03, .22, .075), [B(iv, x, .022, .034, .035) for x in (-.09, -.03, .03, .09)], [B(mat("dkm", "#40542b", .6), x, -.03, .006, .07, z=.050) for x in (-.05, .0, .05)]]
    elif kind == "bridge": [B(iv, 0, -.035, .25, .024), [B(iv, x, .0, .022, .15) for x in (-.065, .065)], [B(iv, x, -.018 + (abs(abs(x) - .065) / .065) ** 1.0 * -.0 + .072 * ((abs(x) / .065 if abs(x) < .065 else max(0, 1 - (abs(x) - .065) / .05)) ** 1.6), .017, .012) for x in np.linspace(-.112, .112, 17)]]
    elif kind == "light": [B(iv, 0, -.02, .05, .14), B(iv, 0, .065, .075, .018), prim("ball", mat("lamp", "#ffe07a", .3, emit=3), P(0, .092), (.05, .03, .045), seg=14), [B(mat("beamy", "#ffd65a", .4, emit=1), s * .085, .092, .06, .014) for s in (-1, 1)]]
    else: [prim("box", iv, P(0, 0), (.035, .016, .165), (a - math.pi / 2, s * math.pi / 4, 0), bevel=.004) for s in (-1, 1)]
def lair():
    """海盗巢穴的圆片：叠在堡垒底下，打掉一层少一片"""
    prim("cyl", mat("lr", "#2b2730", .5, coat=.5), (0, 0, .03), (.46, .46, .06), bevel=.014, seg=60); prim("torus", mat("brass2", "#e2ac3c", .28, metal=.75), (0, 0, .062), (.38, .38, .14), r2=.022); bo = mat("bone2", "#f1e9d6", .6); prim("ball", bo, (0, .03, .062), (.17, .15, .03), seg=24); prim("box", bo, (0, -.055, .062), (.085, .07, .024), bevel=.01); [prim("ball", mat("sock", "#100f14", 1), (s * .037, .022, .075), (.044, .046, .014), seg=12) for s in (-1, 1)]; [prim("cyl", bo, (0, -.02, .058), (.026, .026, .32), (math.pi / 2, 0, s * 1.05), seg=10) for s in (-1, 1)]

# 名字: (画面宽, 高, 中心抬多少, 每单位像素)
BOX = {"ship": (.98, 1.06, .28, 1.45), "pirate": (1.30, 1.42, .36, 1.35), "village": (.76, .80, .16, 1.6), "cloth": (.60, .60, .12, 1.4), "fort": (.80, .92, .22, 1.7), "beach": (.60, .72, .18, 1.6), "medal": (.42, .42, .20, 1.7), "lair": (.56, .46, .03, 1.5)}
def jobs():
    for v in range(2): yield f"gold-{v}", "tile", lambda v=v: gold(v)
    for v in range(2): yield f"fog-{v}", "tile", lambda v=v: fog(v)
    yield "pirate", "pirate", lambda: ship("red", 1, True, True, 1.32); yield "pirate2", "pirate", lambda: ship("red", 2, True, True, 1.32)
    yield "village", "village", village; yield "cloth", "cloth", cloth; yield "lair", "lair", lair
    for k in ("vp", "wall", "bridge", "light", "x"): yield "mark-" + k, "medal", lambda k=k: medal(k)
    for c in COLORS:
        yield "fort-" + c, "fort", lambda c=c: fort(c); yield "beach-" + c, "beach", lambda c=c: beach(c)
        for k in range(3): yield f"ship{k}-{c}", "ship", lambda c=c, k=k: ship(c, k); yield f"war{k}-{c}", "ship", lambda c=c, k=k: ship(c, k, True)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        reset(); f()
        if k == "tile": shoot(os.path.join(out, nm + ".png"), 2.0, 2.2, 0, .30, ppu=PPU * 1.25)
        else:
            if k not in ("medal", "ship", "pirate"): catcher()
            w, h, up, q = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * q)
        print("ok", nm, flush=True)
