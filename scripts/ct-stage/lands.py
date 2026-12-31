"""商人与蛮族的地块：湖、沼泽、河、绿洲、城堡、采石场、玻璃坊。python3 lands.py 输出目录 [名字…]
边的编号从东北角起顺时针：0 东北 1 东 2 东南 3 西南 4 西 5 西北；角的编号 0 是正北，也顺时针。"""
import sys, os, math, random, numpy as np
import kit, tiles, pieces
from kit import *
from tiles import S, blob, fir, oak, rock, grass_col, CLEAR
from knights import stick, grab, move, turn, grow
pi = math.pi; TH = [math.radians(60 - 60 * k) for k in range(6)]; COR = [(math.sin(pi / 3 * k), math.cos(pi / 3 * k)) for k in range(6)]
# ---------- 河 ----------
def course(a, b):
    """河的中线：从 a 边中点进、绕过数字片、从 b 边中点出；a 是 None 就从山里冒出来"""
    C = (0, -.06); R = .575; out = TH[b]
    if a is None: a0 = out - math.radians(118) if b == 2 else out - math.radians(112); a0 = {2: math.radians(-172), 0: math.radians(-62), 1: math.radians(-118)}[b]; d = out - a0
    else:
        a0 = TH[a]; d = (out - a0 + pi) % (2 * pi) - pi
        if abs(abs(d) - pi) < .01: d = pi if math.sin(a0 + pi / 2) < 0 else -pi      # 对穿的走镜头这一边，看得见
    p = []; 
    if a is not None: p += [(math.cos(a0) * APO * q, math.sin(a0) * APO * q) for q in (1.03, .96, .88)]
    n = max(3, round(abs(d) / .32)); lo, hi = (.16 if a is not None else 0), .84
    for i in range(n + 1): t = lo + (hi - lo) * i / n; g = a0 + d * t; r = R * (1 + .05 * math.sin(i * 2.3)); p.append((C[0] + math.cos(g) * r, C[1] + math.sin(g) * r))
    p += [(math.cos(out) * APO * q, math.sin(out) * APO * q) for q in (.88, .96, 1.03)]; o = []; P = [p[0]] + p + [p[-1]]
    for i in range(1, len(P) - 2):
        for j in range(14):
            t = j / 14; o.append(tuple(.5 * (2 * P[i][k] + (P[i + 1][k] - P[i - 1][k]) * t + (2 * P[i - 1][k] - 5 * P[i][k] + 4 * P[i + 1][k] - P[i + 2][k]) * t * t + (3 * P[i][k] - P[i - 1][k] - 3 * P[i + 1][k] + P[i + 2][k]) * t ** 3) for k in (0, 1)))
    return np.array(o + [p[-1]])
def away(L, x, y):
    x = np.asarray(x, float); y = np.asarray(y, float); d = np.full(x.shape, 9.0)
    for q in L[::2]: d = np.minimum(d, np.hypot(x - q[0], y - q[1]))
    return d
HALF = .100
def cutter(L):
    def f(x, y, z, c):
        w = .014 * (fbm(x * 9, y * 9, 77) - .5) * 2; d = away(L, x, y) + w; z = TOP + (z - TOP) * sm(HALF + .03, HALF + .17, d); b = 1 - sm(HALF - .012, HALF + .030, d); z = z * (1 - b) + (TOP - .075) * b
        c = mix(c, mix(S("#cdb583"), S("#9c8a66"), fbm(x * 26, y * 26, 5)), (1 - sm(HALF + .020, HALF + .052, d)) * .95); return z, mix(c, S("#2e6a66"), 1 - sm(HALF - .03, HALF + .004, d))
    return f
def water(L, head=False):
    n = len(L); v = []; f = []; c = []; K = 8
    for i in range(n):
        a, b = L[max(0, i - 1)], L[min(n - 1, i + 1)]; t = np.array(b) - np.array(a); t = t / (np.hypot(*t) + 1e-9); nx = (-t[1], t[0]); w = (HALF + .012) * (min(1, .45 + i / 14) if head else 1)
        for j in range(K + 1): u = j / K * 2 - 1; x, y = L[i][0] + nx[0] * u * w, L[i][1] + nx[1] * u * w; g = float(fbm(np.array(x * 16 + 3), np.array(y * 7), 9)); v.append((x, y, TOP - .030 + (g - .5) * .010)); foam = max(0, abs(u) - .72) / .28 * (.5 + g * .7); k = mix(mix(S("#1d7fa8"), S("#49b6cf"), min(1, g * 1.1)), S("#eefaf8"), min(.85, foam)); c.append((*k[:3], 1))
    for i in range(n - 1):
        for j in range(K): q = i * (K + 1) + j; f.append((q, q + K + 1, q + K + 2, q + 1))
    mesh("riverw", v, f, mat("riverw", None, .10, vcol=True, bump=.25, scale=40, spec=.8, coat=.8), True, c)
def center(o):
    if o.type != "MESH" or not len(o.data.vertices): return None
    b = [o.matrix_world @ Vector(q) for q in o.bound_box]; lo = [min(q[k] for q in b) for k in range(3)]; hi = [max(q[k] for q in b) for k in range(3)]; return (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, max(hi[0] - lo[0], hi[1] - lo[1]) / 2, lo[2]
def dress(L, seed, H=None, reeds=True, head=False):
    """两岸的石头、水草，河面上几块露头的石头"""
    rng = random.Random(seed); rk = [rock(i + 60, c) for i, c in enumerate(("#a59c8c", "#8a8378", "#c2b8a4"))]; gm = mat("reedr", "#6f9a3c", .9, vary=.3); ct = mat("cattail", "#6d4526", .9); fl = [mat("bankf%d" % i, c, .7) for i, c in enumerate(("#ffffff", "#f3cf4a", "#b48be0"))]
    n = len(L)
    for i in range(3, n - 3, 2):
        t = L[min(n - 1, i + 1)] - L[i - 1]; t = t / (np.hypot(*t) + 1e-9); nx = np.array((-t[1], t[0]))
        for s in (-1, 1):
            if rng.random() < .62: q = L[i] + nx * s * (HALF + rng.uniform(-.004, .026)); g = rng.uniform(.028, .062); edge(*q) > .05 and put(rng.choice(rk), q[0], q[1], TOP - .012, g, rng.random() * 6)
            if reeds and rng.random() < .26 and edge(*(L[i])) > .13:
                q = L[i] + nx * s * (HALF + .012)
                for k in range(4): x, y = q[0] + rng.uniform(-.02, .02), q[1] + rng.uniform(-.015, .015); h = rng.uniform(.07, .12); prim("cone", gm, (x, y, TOP + h / 2 - .02), (.011, .011, h), (rng.uniform(-.25, .25), rng.uniform(-.25, .25), 0), seg=5); k == 0 and prim("cyl", ct, (x, y, TOP + h - .01), (.014, .014, .034), seg=8)
            if rng.random() < .22 and edge(*(L[i])) > .13: q = L[i] + nx * s * (HALF + .045); [prim("ico", rng.choice(fl), (q[0] + rng.uniform(-.025, .025), q[1] + rng.uniform(-.02, .02), TOP + .018), (.020, .020, .015), seg=1) for _ in range(4)]
    for i in range(12, n - 8, 17): q = L[i] + np.array((rng.uniform(-.03, .03), rng.uniform(-.03, .03))); put(rng.choice(rk), q[0], q[1], TOP - .030, rng.uniform(.030, .045), rng.random() * 6)
    if head:   # 泉眼：几块大石头围着的小潭
        x, y = L[0]; prim("cyl", mat("springw", "#57c3da", .08, spec=.9, coat=1, emit=.10), (x, y, TOP - .026), (.25, .22, .010), seg=32)
        for k in range(9): a = k * .7; q = (x + math.cos(a) * .135, y + math.sin(a) * .115); away(L[10:], *q) > .10 and put(rng.choice(rk), q[0], q[1], TOP + .01 + (.02 if q[1] > y else 0), rng.uniform(.07, .13) * (1.2 if q[1] > y else .8), rng.random() * 6)
        fm = mat("foamw", "#f4fcfc", .6); [prim("ball", fm, (x + rng.gauss(0, .045), y + .04 + rng.gauss(0, .03), TOP - .016), (.035, .03, .016), seg=8) for _ in range(9)]
def river(t, a, b):
    L = course(a, b); fn, v = {"M": (tiles.mountain, {2: 2, 0: 1, 1: 2}), "H": (tiles.hills, {(5, 2): 0, (3, 0): 1}), "P": (tiles.pasture, {(5, 2): 2, (4, 1): 0, (4, 0): 1}), "B": (swamp, {})}[t]; v = v.get(b if a is None else (a, b), 0)
    kit.CUT = cutter(L); fn(v); kit.CUT = None; bpy.context.view_layer.update()
    for o in list(bpy.context.scene.objects):
        if o.name.split(".")[0] in ("land", "side"): continue
        q = center(o)
        if not q or q[3] < -100: continue
        if q[2] < .45 and float(away(L, q[0], q[1])) < HALF + .035 + min(.10, q[2] * .55): bpy.data.objects.remove(o)
    water(L, a is None); dress(L, hash((t, b)) % 97 if False else ord(t) + b * 7, reeds=t != "M", head=a is None)
# ---------- 湖 ----------
def boat(x, y, z, yaw, c="#b5452f", s=1.0, man=True):
    wd = mat("bwd", "#8a5a33", .7, bump=.5); dk = mat("bdk", "#5a3a20", .8); pt = mat("bpt" + c, c, .6, coat=.3); sk = mat("skin", "#e0ac80", .6); st = mat("strawh", "#e2b85a", .9, bump=.6)
    def f():
        n = 12; v = []; fs = []; hw = lambda t: .062 * max(0, 1 - abs(t) ** 2.4) ** .6 + .003
        for i in range(n + 1):
            t = i / n * 2 - 1; up = .035 * abs(t) ** 3
            for a, h in ((1.0, .062), (.86, .018), (0, .002), (-.86, .018), (-1.0, .062)): v.append((t * .17, a * hw(t), h + up))
        for i in range(n): [fs.append((i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5)) for j in range(4)]
        mesh("rowb", v, fs, wd).modifiers.new("t", "SOLIDIFY").thickness = .010; [stick(pt, v[i * 5 + k], v[i * 5 + 5 + k], .008, 6) for i in range(n) for k in (0, 4)]; [prim("box", dk, (u, 0, .045), (.022, .10, .008)) for u in (-.07, .06)]
        for q in (-1, 1): stick(dk, (.0, q * .05, .07), (-.05, q * .16, .012), .005, 6)
        if man: prim("cone", mat("bcoat" + c, c, .8, bump=.3), (-.02, 0, .085), (.075, .075, .085), r2=.6, seg=16); prim("ball", sk, (-.02, 0, .150), (.052,) * 3, seg=14); prim("cone", st, (-.02, 0, .180), (.105, .105, .040), seg=20); stick(dk, (.0, .02, .10), (.17, .05, .21), .004, 6); stick(mat("line", "#f4f0e2", .8), (.17, .05, .21), (.20, .05, .0), .0016, 4)
    grab(f, grow(s), turn(yaw), move(x, y, z))
def lilies(rng, x, y, n, r=.09):
    pad = mat("pad", "#4f9a45", .7, vary=.2); pk = mat("lotus", "#f29ac0", .6)
    for i in range(n): X, Y = x + rng.gauss(0, r), y + rng.gauss(0, r * .7); prim("cyl", pad, (X, Y, TOP - .012 + i * .0011), (.06, .055, .004), (0, 0, rng.random() * 6), seg=14); i % 3 == 0 and [prim("cone", pk, (X + math.cos(a) * .011, Y + math.sin(a) * .011, TOP + .006), (.016, .010, .030), (math.sin(a) * -.7, math.cos(a) * .7, 0), seg=6) for a in (0, 1.05, 2.1, 3.14, 4.2, 5.2)]
def lake(v=0):
    rng = random.Random(61 + v); sd = 330 + v * 9; sh = lambda x, y, e: e + .05 * (fbm(x * 3.4, y * 3.4, sd) - .5) * 2
    H = slab(lambda x, y, e: -.10 * sm(.13, .30, sh(x, y, e)), lambda x, y, z, e: mix(mix(grass_col(x, y, sd, "#8fbd44", "#6fa836"), S("#dcc184"), sm(.10, .14, sh(x, y, e))), S("#2b7f8e"), sm(.17, .24, sh(x, y, e))), seed=sd)
    vv = []; cc = []; ff = []; R = 26; N = 84
    for i in range(R + 1):
        for j in range(N):
            a = j / N * 2 * pi; r = APO / max(math.cos((a % (pi / 3)) - pi / 6 if False else ((a + pi / 6) % (pi / 3)) - pi / 6), .5) * .86 * i / R; x, y = math.cos(a) * r, math.sin(a) * r; e = float(edge(x, y)); g = float(fbm(np.array(x * 7), np.array(y * 11), 21)); k = mix(mix(S("#1a6d9c"), S("#2f9cc0"), g), S("#7fd3d2"), float(1 - sm(.16, .34, e)) * .8); vv.append((x, y, TOP - .018 + (g - .5) * .010)); cc.append((*k[:3], 1))
    for i in range(R):
        for j in range(N): ff.append((i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j))
    mesh("lakew", vv, ff, mat("lakew", None, .07, vcol=True, bump=.22, scale=26, spec=.9, coat=1), True, cc)
    boat(.02, -.02, TOP - .012, .35 if v == 0 else 2.7, "#c0392b", 1.5); boat(-.46 if v == 0 else .46, .05, TOP - .012, 2.2, "#2a6f9e", 1.05, False)
    wd = mat("fence", "#b98a55", .8, bump=.4); dk = mat("wood", "#7a5230", .85)   # 木码头和小屋
    s = 1 if v == 0 else -1
    for i in range(8): prim("box", wd, (s * (.60 - i * .040), .30, TOP + .035), (.034, .115, .012), (0, 0, rng.uniform(-.04, .04)), bevel=.002)
    for i in (1, 4, 7): [prim("cyl", dk, (s * (.60 - i * .040), .30 + q * .056, TOP + .02), (.018, .018, .14), seg=8) for q in (-1, 1)]
    tiles.hut(s * .62, .42, TOP + .0, .95)
    lilies(rng, -.18 * s, .58, 9); lilies(rng, .12 * s, -.66, 8); lilies(rng, -.62 * s, -.22, 6, .05); rd = mat("reed", "#5f8f3a", .9); ct = mat("cattail", "#6d4526", .9); rk = [rock(i + 60, c) for i, c in enumerate(("#a59c8c", "#8a8378", "#c2b8a4"))]
    for i in range(110):
        k = rng.randrange(6); t = rng.random(); q = 1 - rng.uniform(.155, .215); A, B = COR[k], COR[(k + 1) % 6]; x, y = (A[0] * (1 - t) + B[0] * t) * q, (A[1] * (1 - t) + B[1] * t) * q
        if math.hypot(x - s * .5, y - .33) < .22: continue
        if i % 4 == 0: put(rng.choice(rk), x, y, TOP - .01, rng.uniform(.03, .075), rng.random() * 6)
        else:
            h = rng.uniform(.07, .15); prim("cone", rd, (x, y, TOP + h / 2 - .03), (.012, .012, h), (rng.uniform(-.2, .2), rng.uniform(-.2, .2), 0), seg=5); i % 5 == 0 and prim("cyl", ct, (x, y, TOP + h - .02), (.015, .015, .038), seg=8)
    dw = mat("duck", "#f6f2e8", .8); bk = mat("bill", "#e8912a", .6)
    for x, y, r in ((.30 * s, -.52, .4), (.38 * s, -.50, .5), (-.42 * s, .36, 2.5)): prim("ball", dw, (x, y, TOP), (.060, .036, .034), (0, 0, r), seg=12); X, Y = x + math.cos(r) * .028, y + math.sin(r) * .028; prim("ball", mat("duckh", "#2f7a4a", .6), (X, Y, TOP + .030), (.026,) * 3, seg=10); prim("cone", bk, (X + math.cos(r) * .018, Y + math.sin(r) * .018, TOP + .028), (.010, .010, .020), (0, pi / 2, r), seg=6)
# ---------- 沼泽 ----------
def swamp(v=0):
    rng = random.Random(71 + v); sd = 410 + v * 9; pool = lambda x, y: fbm(x * 2.7 + 3, y * 2.7, sd, 3) - .30 * (1 - sm(.12, .34, edge(x, y) + .10 * (fbm(x * 5, y * 5, sd + 3) - .5)))  # 靠边慢慢收成草岸，不切出直边
    H = slab(lambda x, y, e: .02 * fbm(x * 7, y * 7, sd) - .080 * sm(.54, .60, pool(x, y)) * sm(.10, .16, e), lambda x, y, z, e: mix(mix(mix(S("#4a5a2c"), S("#6b7a38"), fbm(x * 5, y * 5, sd)), S("#4d3f2a"), sm(.44, .53, pool(x, y))), S("#23382f"), sm(.55, .60, pool(x, y))), seed=sd, turf="#5f7338")
    prim("cyl", mat("bogw", "#3f6a58", .06, spec=.9, coat=1), (0, 0, TOP - .038), (1.80, 1.80, .004), seg=6, smooth=False); bark = mat("deadb", "#5b4a3c", .95, bump=1, scale=40); mo = mat("mossd", "#7f8f3f", .95, bump=1)
    def dead(x, y, s, lean):
        z = H(x, y) - .02; top = (x + lean * .12, y, z + .36 * s); stick(bark, (x, y, z), top, .030 * s, 10, .55); [stick(bark, (x, y, z + .02), (x + math.cos(a) * .07 * s, y + math.sin(a) * .06 * s, z - .005), .014 * s, 6, .4) for a in (.3, 1.7, 3.0, 4.4, 5.5)]
        for i, (h, a, L) in enumerate(((.55, .4, .17), (.68, 2.6, .19), (.85, -.5, .14), (.95, 3.6, .13), (1, 1.4, .12))): b = Vector((x + lean * .12 * h, y, z + .36 * s * h)); e = b + Vector((math.cos(a) * L * s, math.sin(a) * L * .5 * s, L * .75 * s)); stick(bark, b, e, .014 * s, 7, .45); stick(bark, b.lerp(e, .6), b.lerp(e, .6) + Vector((math.cos(a + 1) * .06 * s, 0, .07 * s)), .007 * s, 5, .4)
        [prim("ball", mo, (x + lean * .12 * h + .02, y - .02, z + .36 * s * h), (.05 * s, .035 * s, .03 * s), seg=8) for h in (.3, .62)]
    dead(-.52, .34, 1.35, .4); dead(.40, .50, 1.15, -.5); dead(.56, -.12, .95, .3); dead(-.10, .66, .9, .2); gm = mat("reedr", "#7a9440", .9, vary=.35); ct = mat("cattail", "#5d3a20", .9)
    for i in range(150):
        x, y = rng.uniform(-.8, .8), rng.uniform(-.9, .9)
        if edge(x, y) < .10 or not .47 < float(pool(np.array(x), np.array(y))) < .60: continue
        h = rng.uniform(.07, .16); [prim("cone", gm, (x + rng.uniform(-.02, .02), y + rng.uniform(-.015, .015), H(x, y) + h / 2), (.011, .011, h), (rng.uniform(-.25, .25), rng.uniform(-.25, .25), 0), seg=5) for _ in range(3)]; i % 2 == 0 and prim("cyl", ct, (x, y, H(x, y) + h), (.015, .015, .036), seg=8)
    pad = mat("pad2", "#6f9a4a", .7, vary=.2)
    for i in range(170):
        x, y = rng.uniform(-.75, .75), rng.uniform(-.8, .8)
        if edge(x, y) > .16 and pool(np.array(x), np.array(y)) > .60: prim("cyl", pad, (x, y, TOP - .033 + i * .0001), (.05, .046, .004), (0, 0, rng.random() * 6), seg=12)
    for x, y, c in ((-.30, -.42, "#d8d0a4"), (.18, -.50, "#d8d0a4"), (-.56, -.06, "#c98a4a")):   # 蘑菇和萤火
        for k in range(4): X, Y = x + rng.uniform(-.05, .05), y + rng.uniform(-.04, .04); h = rng.uniform(.02, .045); prim("cyl", mat("stem", "#efe6cf", .8), (X, Y, H(X, Y) + h / 2), (.010, .010, h), seg=8); prim("ball", mat("cap" + c, c, .7), (X, Y, H(X, Y) + h), (.038, .038, .024), seg=12)
    [prim("ball", mat("firefly", "#e6ff8a", .4, emit=5), (rng.uniform(-.55, .55), rng.uniform(-.4, .6), TOP + rng.uniform(.10, .30)), (.010,) * 3, seg=6) for _ in range(16)]
# ---------- 绿洲 ----------
def oasis(v=0):
    rng = random.Random(81); sd = 505; P = lambda x, y: np.hypot(x / 1.22, y) + .05 * (fbm(x * 4, y * 4, sd) - .5) * 2; way = lambda x, y: min(abs(x * COR[c][1] - y * COR[c][0]) if x * COR[c][0] + y * COR[c][1] > .1 else 9 for c in (1, 3, 5))
    vway = np.vectorize(way, otypes=[float])
    H = slab(lambda x, y, e: (.035 * np.sin((x + y * .6) * 16 + 4 * fbm(x * 2, y * 2, sd)) * sm(.5, .62, P(x, y)) * .5 + .05 * fbm(x * 2, y * 2, sd)) * sm(.05, .12, vway(x, y)) * sm(.30, .5, P(x, y)) - .07 * (1 - sm(.24, .34, P(x, y))), lambda x, y, z, e: mix(mix(mix(mix(S("#efcf8d"), S("#dcae66"), fbm(x * 6, y * 6, sd)), S("#a8763f"), (1 - sm(.040, .062, vway(x, y))) * .85), grass_col(x, y, sd, "#7fb23c", "#5a9431"), 1 - sm(.42, .52, P(x, y))), S("#2f8a96"), 1 - sm(.27, .33, P(x, y))), seed=sd, turf=None)
    prim("cyl", mat("oasisw", "#2fa9c0", .06, spec=.9, coat=1, emit=.04), (0, 0, TOP - .020), (.80, .66, .006), seg=48); lilies(rng, .16, .08, 6, .05); lilies(rng, -.18, -.10, 5, .05); tr = mat("palmt", "#8d6238", .9, bump=.8, scale=40); lf = [mat("palml%d" % i, c, .75, vary=.15) for i, c in enumerate(("#3f8f3a", "#5aa845"))]
    def palm(x, y, s, lean):
        z = H(x, y); prev = Vector((x, y, z)); n = 7
        for i in range(1, n + 1): t = i / n; q = Vector((x + lean * .22 * t * t * s, y, z + .42 * s * t)); stick(tr, prev, q, (.026 - .009 * t) * s, 9); prim("torus", tr, q, (.05 * s * (1 - .3 * t),) * 2 + (.05,), r2=.12); prev = q
        for k in range(10):
            a = k * 2 * pi / 10 + x * 9; L = .27 * s; v = []; f = []; m = 7
            for i in range(m + 1): t = i / m; r = L * t; w = .036 * s * math.sin(pi * min(1, t * .92 + .08)) ** .7; h = .07 * s * math.sin(t * 2.6) - .13 * s * t * t; cx, cy = prev.x + math.cos(a) * r, prev.y + math.sin(a) * r; [v.append((cx - math.sin(a) * w * e, cy + math.cos(a) * w * e, prev.z + h - abs(e) * .018 * s)) for e in (-1, 0, 1)]
            for i in range(m): b = i * 3; f += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4)]
            mesh("frond", v, f, lf[k % 2])
        [prim("ball", mat("coco", "#6b4021", .8), (prev.x + math.cos(k * 2.1) * .028, prev.y + math.sin(k * 2.1) * .026, prev.z - .018), (.036 * s,) * 3, seg=10) for k in range(3)]
    palm(-.40, .22, 1.15, -.6); palm(-.30, .34, 1.4, .4); palm(.42, .18, 1.25, .7); palm(.34, .32, 1.05, -.5); palm(.62, .02, .8, .6)
    def tent(x, y, s, c, yaw):
        cl = mat("tent" + c, c, .85, bump=.25, scale=50); cr = mat("tentc", "#fbf0d2", .85, bump=.2); wd = mat("wood", "#7a5230", .85); z = H(x, y)
        def f():
            K = 12; pts = [(math.cos(i / K * 2 * pi) * .17, math.sin(i / K * 2 * pi) * .14) for i in range(K)]
            for i in range(K): a, b = pts[i], pts[(i + 1) % K]; m = cl if i % 2 else cr; mesh("tent", [(*a, .10), (*b, .10), (0, 0, .27)], [(0, 1, 2)], m, False); (i not in (8, 9)) and mesh("tentw", [(*a, .0), (*b, .0), (*b, .10), (*a, .10)], [(0, 1, 2, 3)], cr if i % 2 else cl, False); mesh("tentv", [(*a, .10), (*b, .10), ((a[0] + b[0]) / 2 * 1.06, (a[1] + b[1]) / 2 * 1.06, .070)], [(0, 1, 2)], m, False)
            prim("cyl", wd, (0, 0, .20), (.012, .012, .24), seg=8); prim("ball", mat("brass", "#e8b63e", .3, metal=.7), (0, 0, .325), (.028,) * 3, seg=12); prim("box", mat("dark", "#2a1a14", 1), (-.03, -.07, .05), (.08, .02, .10))
        grab(f, grow(s), turn(yaw), move(x, y, z))
    tent(.03, .64, 1.2, "#7a3bb0", .1); tent(-.44, -.36, 1.12, "#c0392b", .3); tent(.44, -.40, 1.12, "#2a6f9e", -.3); rug = mat("rug", "#a8322a", .9, bump=.4, scale=60); prim("box", rug, (.20, .52, H(.20, .52) + .008), (.15, .10, .008), (0, 0, .2)); jar = mat("jar", "#b5653a", .8, bump=.3); [prim("ball", jar, (x, y, H(x, y) + .025), (s, s, s * 1.15), seg=14) for x, y, s in ((-.20, .52, .06), (-.26, .50, .045), (.68, -.22, .05), (.24, -.52, .055), (.20, -.55, .04))]
    fire = mat("hot", "#ff9a32", 1, emit=3.2); x, y = -.17, -.60; [prim("ico", mat("rock#8f8a82", "#8f8a82", .9), (x + math.cos(a) * .05, y + math.sin(a) * .04, H(x, y) + .01), (.026,) * 3, seg=1) for a in np.arange(0, 6.2, .8)]; prim("cone", fire, (x, y, H(x, y) + .04), (.05, .05, .08), seg=8)
    for i in range(130): x, y = rng.uniform(-.55, .55), rng.uniform(-.48, .48); r = float(P(np.array(x), np.array(y))); .33 < r < .50 and [prim("cone", mat("reed", "#5f8f3a", .9), (x + rng.uniform(-.015, .015), y, H(x, y) + .03), (.010, .010, rng.uniform(.05, .10)), (rng.uniform(-.3, .3), rng.uniform(-.3, .3), 0), seg=5) for _ in range(3)]
# ---------- 城堡 ----------
def royal():
    """城堡用的石墙和深青屋顶，不和哪一家的颜色撞"""
    p = pieces.full("white"); p.update(roof=mat("royr", "#1f6f78", .5, bump=.35, scale=60, coat=.3), roof2=mat("royr2", "#2b8791", .55, bump=.35, scale=60, coat=.25), deep=mat("royd", "#134a52", .6), trim2=mat("royt", "#f0d79a", .6), cloth=mat("royc", "#c8202c", .7), wall=mat("royw", "#efe5cf", .85, bump=.4), wall2=mat("royk", "#e2d8c4", .85, bump=.6, scale=24), wall3=mat("roya", "#cdc3b1", .9, bump=.8, scale=22), stone=mat("roys", "#a9a091", .9, bump=.8, scale=26), raw=mat("rawwood", "#d3a25f", .8, bump=.4, scale=50)); return p
def keep(s=1.0, small=False):
    p = royal(); T = pieces.tower; T(-.23, .17, .078, .44, p, .24, .13, 3); T(.23, .17, .078, .44, p, .24, .13, 3); prim("box", p["wall2"], (0, .15, .23), (.36, .26, .40), bevel=.005); pieces.tiled(0, .15, .43, .36, .26, .20, p, 0, rows=6); y = .015; [pieces.window(x, y, z, p, .044, .07, False) for x in (-.10, 0, .10) for z in (.20, .33)]
    prim("cyl", p["win"], (0, y - .002, .335), (.0, .0, .0)); T(0, .22, .092, .66, p, .30, .16, 0); pieces.window(0, .125, .60, p, .04, .07, False)
    if small: return
    pieces.crenel(-.42, -.02, -.42, -.26, .15, p, 5); pieces.crenel(.42, -.02, .42, -.26, .15, p, 5); pieces.crenel(-.40, -.27, -.09, -.33, .15, p, 6); pieces.crenel(.09, -.33, .40, -.27, .15, p, 6); pieces.crenel(-.42, -.02, -.28, .14, .15, p, 4); pieces.crenel(.28, .14, .42, -.02, .15, p, 4)
    T(-.42, -.27, .058, .24, p, .16, .10, 1); T(.42, -.27, .058, .24, p, .16, .10, 1); T(-.43, -.01, .048, .22, p, .14, 0, 0); T(.43, -.01, .048, .22, p, .14, 0, 0)
    for x in (-.085, .085): prim("cyl", p["wall3"], (x, -.335, .15), (.085, .085, .30), seg=18); prim("cone", p["roof"], (x, -.335, .345), (.115, .115, .11), seg=18)
    prim("box", p["wall3"], (0, -.335, .22), (.13, .07, .09), bevel=.004); prim("box", mat("dark", "#1c1410", 1), (0, -.352, .085), (.105, .05, .17)); [prim("box", mat("ironb", "#4c515a", .5, metal=.6), (x, -.382, .10), (.008, .008, .14)) for x in (-.036, -.012, .012, .036)]; prim("box", p["cloth"], (0, -.376, .225), (.06, .006, .08), bevel=.002); prim("box", mat("brass2", "#e2ac3c", .28, metal=.75), (0, -.381, .228), (.022, .005, .034), (0, .78, 0))
    [prim("box", p["cloth"], (s2 * .185, .004, .30), (.034, .006, .16), bevel=.002) for s2 in (-1, 1)]; prim("cyl", mat("yardc", "#c9b48c", .95, bump=.6), (0, -.14, .022), (.74, .34, .02), seg=40); prim("cyl", p["stone"], (-.20, -.13, .05), (.09, .09, .06), seg=20); prim("cyl", mat("wellw", "#3f9fb4", .1), (-.20, -.13, .082), (.06, .06, .004), seg=16); [prim("cone", mat("hay", "#e6bb52", .95, bump=1), (x, y2, .05), (.09, .09, .08), seg=12) for x, y2 in ((.24, -.10), (.30, -.16))]
def castle(v=0):
    rng = random.Random(91); sd = 610; hill = lambda x, y: np.hypot(x, (y + .02) * 1.05); H = slab(lambda x, y, e: .15 * (1 - sm(.44, .72, hill(x, y) + .05 * (fbm(x * 3, y * 3, sd) - .5))) + .03 * fbm(x * 3, y * 3, sd), lambda x, y, z, e: mix(mix(grass_col(x, y, sd, "#8cbf45", "#649f38"), S("#a59a86"), sm(.44, .50, hill(x, y)) * (1 - sm(.60, .72, hill(x, y))) * sm(.45, .60, fbm(x * 8, y * 8, sd)) * .8), S("#d5bd8a"), (1 - sm(.045, .07, abs(x - .05 * np.sin(y * 9)))) * sm(.25, .32, -y)), seed=sd)
    grab(lambda: keep(), grow(1.12), move(0, -.04, TOP + .155)); rk = [rock(i + 60, c) for i, c in enumerate(("#a59c8c", "#8a8378", "#c2b8a4"))]; ff = [fir(i) for i in range(2)]; ok = [oak(3, "#6fa238"), oak(4, "#4f8f33")]
    for i in range(46): a = rng.uniform(0, 2 * pi); r = rng.uniform(.56, .68); x, y = math.cos(a) * r, math.sin(a) * r * .95; (abs(x) > .10 or y > 0) and edge(x, y) > .09 and put(rng.choice(rk), x, y, H(x, y), rng.uniform(.04, .10), rng.random() * 6)
    for x, y in scatter(rng, 30, lambda x, y: math.hypot(x, y) > .72 and (abs(x) > .12 or y > 0), .12): put(rng.choice(ff if y > 0 else ok), x, y, H(x, y) - .01, rng.uniform(.5, .8), rng.random() * 6)
# ---------- 采石场、城堡、玻璃坊：正中是石板广场，几条石子路通到角上 ----------
SHUT = {"Q0": ("Q", (5, 0, 1)), "Q1": ("Q", (4, 5, 0)), "Q2": ("Q", ()), "K0": ("K", (3, 4, 5)), "K2": ("K", ()), "Z0": ("Z", (1, 2, 3)), "Z2": ("Z", ())}
def depot(nm):
    k, bar = SHUT[nm]; rng = random.Random(ord(k) + len(bar) * 5); sd = 700 + ord(k); gone = [c for c in range(6) if c in bar and (c + 5) % 6 in bar]; sp = [c for c in range(6) if c not in gone]; A = [np.array(COR[c]) for c in sp]
    def road(x, y): return np.minimum.reduce([np.where(x * a[0] + y * a[1] > 0, abs(x * a[1] - y * a[0]), 9.) for a in A])
    way = lambda x, y: np.minimum(road(x, y), np.maximum(0, np.hypot(x, y) - .21)); base = {"Q": ("#a89d88", "#bcb19b", "#857b6a"), "K": ("#8cbf45", "#649f38", "#a5b85a"), "Z": ("#e6c98e", "#d3ac68", "#f3dfae")}[k]
    wall = lambda x, y: np.maximum.reduce([np.zeros_like(x)] + [sm(.62, .74, x * math.cos(TH[b]) + y * math.sin(TH[b])) for b in bar]); up = {"Q": .20, "K": .06, "Z": .15}[k]
    H = slab(lambda x, y, e: (up * wall(x, y) * (.6 + .8 * ridge(x * 2.4, y * 2.4, sd)) + .035 * fbm(x * 4, y * 4, sd)) * sm(.07, .14, way(x, y)) * sm(.02, .12, e), lambda x, y, z, e: mix(mix(mix(mix(S(base[0]), S(base[1]), sm(.35, .65, fbm(x * 4, y * 4, sd))), S(base[2]), sm(.55, .8, fbm(x * 11, y * 11, sd + 2)) * .6), S("#d8d1c3"), (sm(.05, .16, z - TOP) if k == "Q" else 0 * x)), S("#a99a80"), 1 - sm(.065, .085, way(x, y))), seed=sd, turf="#7f9f45" if k == "K" else None)
    cob = [mat("cobb%d" % i, c, .85, bump=.5, vary=.12) for i, c in enumerate(("#cfc4ad", "#b8ab92", "#dfd6c2"))]; dk = mat("cobk", "#7d705c", .9)
    for r, n in ((.0, 1), (.055, 6), (.108, 12), (.160, 18), (.212, 24)):   # 广场
        for i in range(n): a = i / n * 2 * pi + r * 9; prim("cyl" if r == 0 else "box", rng.choice(cob), (math.cos(a) * r, math.sin(a) * r, TOP + .012), (.07, .07, .022) if r == 0 else (.048, .050, .022), (0, 0, a), bevel=.006, seg=12)
    prim("torus", dk, (0, 0, TOP + .010), (.485, .485, .16), r2=.018)
    for a in A:
        t = math.atan2(a[1], a[0]); s = .25
        while s < .945:
            for j in (-1, 0, 1): w = j * .042 + rng.uniform(-.003, .003); q = s + (.016 if j == 0 else 0); prim("box", rng.choice(cob), (a[0] * q - a[1] * w, a[1] * q + a[0] * w, TOP + .008), (.036, .038, .020), (0, 0, t + rng.uniform(-.06, .06)), bevel=.006)
            s += .040
    mid = lambda b, r=.55, w=0: (math.cos(TH[b]) * r - math.sin(TH[b]) * w, math.sin(TH[b]) * r + math.cos(TH[b]) * w); wood = mat("wood", "#7a5230", .85); wl = mat("fence", "#b98a55", .8, bump=.4); rope = mat("rope2", "#cdb489", .9); back = [b for b in (bar or (5, 0))]; front = [b for b in range(6) if b not in back]
    if k == "Q":
        mb = [mat("marb%d" % i, c, .45, bump=.12, coat=.25) for i, c in enumerate(("#cfc7ba", "#bbb2a3", "#dbd3c6"))]; vein = mat("vein", "#8d97a3", .6)
        def cube(x, y, z, a, b, c, r): prim("box", rng.choice(mb), (x, y, z + c / 2), (a, b, c), (0, 0, r), bevel=.008); q = (math.cos(r), math.sin(r)); prim("box", vein, (x + q[1] * b * .505, y - q[0] * b * .505, z + c * .55), (a * .8, .002, .006), (0, .3, r)); prim("box", vein, (x + q[1] * b * .505, y - q[0] * b * .505, z + c * .35), (a * .4, .002, .005), (0, -.4, r))
        for b in back:   # 开出来的台阶面
            for q, (r0, h) in enumerate(((.74, .30), (.64, .20), (.54, .10))):
                n = 5 - q // 2 if len(back) > 2 else 4
                for i in range(n): w = (i - (n - 1) / 2) * .150; x, y = mid(b, r0, w); min(float(road(np.array(x), np.array(y))), 9) > .13 and edge(x, y) > .05 and cube(x, y, TOP, .142, .110, h + rng.uniform(-.02, .03), TH[b] + pi / 2 + rng.uniform(-.03, .03))
        def crane():
            stick(wood, (0, 0, 0), (0, 0, .46), .018, 10); [stick(wood, (0, 0, .30), (math.cos(a) * .10, math.sin(a) * .10, 0), .010, 8) for a in (.6, 2.6, 4.6)]; stick(wood, (-.10, 0, .36), (.24, 0, .56), .015, 10); stick(rope, (.23, 0, .55), (.23, 0, .26), .005, 6); prim("box", mb[0], (.23, 0, .21), (.10, .08, .08), (0, 0, .3), bevel=.006); [stick(rope, (.23, 0, .30), (.23 + s * .045, 0, .25), .003, 5) for s in (-1, 1)]; prim("torus", wood, (-.02, -.03, .16), (.16, .16, .3), (pi / 2, 0, 0), r2=.09)
        cb = front[len(front) // 2] if bar else 1; x, y = mid(cb if bar else 1, .56); grab(crane, grow(1.05), turn(2.7), move(x, y, H(x, y)))
        for b in [q for q in front if q != cb]:
            x, y = mid(b, .57, -.06); cube(x, y, H(x, y), .13, .10, .09, TH[b] + 1.3); x, y = mid(b, .60, .10); cube(x, y, H(x, y), .11, .10, .09, TH[b] + 1.9); x, y = mid(b, .58, .02); rng.random() < .7 and cube(x, y, H(x, y) + .09, .11, .09, .08, TH[b] + 1.5)
        chip = [rock(i + 60, c) for i, c in enumerate(("#f3efe6", "#dcd6ca", "#c9c2b4"))]
        for x, y in scatter(rng, 60, lambda x, y: way(np.array(x), np.array(y)) > .09, .055): put(rng.choice(chip), x, y, H(x, y), rng.uniform(.018, .045), rng.random() * 6)
    if k == "K":
        if bar: C = np.mean([mid(b, .60) for b in bar], 0); grab(lambda: keep(1, True), grow(.95), move(C[0] * 1.02, C[1] - .10, TOP + .02)); p = royal(); 
        else: C = np.array(mid(5, .56)) * .9 + np.array(mid(0, .56)) * 0; grab(lambda: keep(1, True), grow(.62), move(-.33, .44, TOP + .02)); p = royal(); 
        for b in bar:
            a0, a1 = np.array(COR[b]) * .87, np.array(COR[(b + 1) % 6]) * .87; pieces.crenel(a0[0], a0[1], a1[0], a1[1], .17, p, 12) if False else grab(lambda a0=a0, a1=a1: pieces.crenel(*a0, *a1, .13, p, 11), move(0, 0, TOP - .01)); 
        for c in ([c for c in range(6) if c in bar or (c + 5) % 6 in bar] if bar else []): q = np.array(COR[c]) * (.87 if c in gone else .84); w = 0 if c in gone else .0; c in gone and grab(lambda q=q: pieces.tower(q[0], q[1], .05, .20, p, .15, .09, 1), move(0, 0, TOP - .01))
        for b in front:   # 小集市
            if not bar and b == 5: continue
            x, y = mid(b, .57); z = H(x, y); c = ("#c0392b", "#d98c04", "#2a6f9e", "#7a3bb0", "#2f8a5a")[b % 5]; cl = mat("awn" + c, c, .8, bump=.2); cr = mat("tentc", "#fbf0d2", .85, bump=.2)
            def stall(cl=cl):
                prim("box", wl, (0, 0, .05), (.17, .09, .07), bevel=.004); [prim("cyl", wood, (sx * .08, sy * .045, .10), (.010, .010, .20), seg=6) for sx in (-1, 1) for sy in (-1, 1)]; [prim("box", cl if i % 2 else cr, (-.085 + i * .034, -.01, .205), (.034, .15, .010), (.32, 0, 0), bevel=.002) for i in range(6)]
                [prim("ball", mat("fr%d" % (i % 3), ("#d8482f", "#f0b429", "#6fa238")[i % 3], .6), (-.065 + i * .026, -.02, .095), (.026,) * 3, seg=8) for i in range(6)]
            grab(stall, grow(1.15), turn(.12 * (1 if x < 0 else -1)), move(x, y, z))
        ok = [oak(3, "#6fa238"), oak(4, "#4f8f33")]
        for x, y in scatter(rng, 16, lambda x, y: way(np.array(x), np.array(y)) > .14 and all(math.hypot(x - mid(b)[0], y - mid(b)[1]) > .17 for b in front) and (not bar or min(math.hypot(x - mid(b, .5)[0], y - mid(b, .5)[1]) for b in bar) > .34) and (bar or math.hypot(x + .33, y - .44) > .30), .12): put(rng.choice(ok), x, y, H(x, y) - .01, rng.uniform(.45, .65), rng.random() * 6)
    if k == "Z":
        br = mat("furn", "#b5653a", .9, bump=.9, scale=30); hot = mat("hot", "#ff9a32", 1, emit=3.6); gl = [mat("glz%d" % i, c, .05, spec=1, coat=1, emit=.30) for i, c in enumerate(("#4fc3d8", "#58c98a", "#e88a3a", "#a07ae0", "#e8607a"))]
        def furnace():
            prim("cyl", mat("stonec", "#9d958a", .9, bump=.6), (0, 0, .03), (.34, .32, .06), bevel=.008, seg=32); prim("ball", br, (0, 0, .07), (.30, .28, .32), seg=28); prim("cone", br, (0, .02, .30), (.13, .13, .26), r2=.62, seg=20); prim("cyl", mat("darkst", "#6e675e", .9), (0, .02, .435), (.095, .095, .025), seg=18)
            for a in (-.5, .5): prim("cyl", mat("arch", "#7c4a34", .9, bump=.6), (math.sin(a) * .125, -math.cos(a) * .120, .085), (.095, .095, .04), (pi / 2, 0, a), seg=18); prim("cyl", hot, (math.sin(a) * .138, -math.cos(a) * .134, .083), (.062, .062, .03), (pi / 2, 0, a), seg=18)
        def shed():
            p = royal(); prim("box", wl, (0, 0, .09), (.24, .17, .18), bevel=.004); pieces.gwall(0, 0, .18, .24, .17, .09, wl, 0); ro = dict(p, roof=mat("shr", "#8c3f2a", .7, bump=.5), roof2=mat("shr2", "#a34d33", .7, bump=.5), deep=mat("shd", "#5a2618", .8)); pieces.tiled(0, 0, .18, .24, .17, .10, ro, 0, rows=4); pieces.window(-.05, -.087, .10, p, .05, .06, False); prim("box", wood, (.06, -.088, .06), (.055, .008, .12))
        def bottle(x, y, z, s, m): prim("ball", m, (x, y, z + .035 * s), (.07 * s, .07 * s, .07 * s), seg=16); prim("cyl", m, (x, y, z + .080 * s), (.022 * s, .022 * s, .05 * s), seg=12); prim("torus", m, (x, y, z + .105 * s), (.03 * s,) * 3, r2=.2)
        fb = bar[0] if bar else 0; x, y = mid(fb, .55); grab(furnace, grow(1.12), move(x, y, H(x, y))); sb = bar[1] if bar else 5; x, y = mid(sb, .56); grab(shed, grow(1.12), move(x, y, H(x, y)))
        rest = [b for b in range(6) if b not in (fb, sb)]; sand = mat("sandp", "#f0d49a", .95, bump=.5, scale=60)
        for q, b in enumerate(rest):
            x, y = mid(b, .57); z = H(x, y)
            if q % 2 == 0: prim("cone", sand, (x, y, z + .05), (.26, .22, .12), r2=.15, seg=28); prim("cone", sand, (x + .10, y - .05, z + .03), (.16, .14, .07), r2=.15, seg=24); stick(wood, (x - .03, y - .04, z + .08), (x - .11, y - .06, z + .20), .008, 6); prim("box", mat("steelh", "#a9b6c4", .3, metal=.8), (x - .02, y - .035, z + .07), (.045, .012, .05), (0, .6, 0))
            else:
                prim("box", wl, (x, y, z + .045), (.26, .11, .016), bevel=.003); [prim("cyl", wood, (x + sx * .11, y + sy * .04, z + .02), (.014, .014, .05), seg=6) for sx in (-1, 1) for sy in (-1, 1)]; [bottle(x - .10 + i * .05, y + (.015 if i % 2 else -.015), z + .053, .72 + .25 * (i % 2), gl[(i + q) % 5]) for i in range(5)]
        pn = [oak(7, "#7f9b3c")]; bl = [rock(i + 70, c) for i, c in enumerate(("#c98f56", "#b27a45", "#d9a468"))]
        for b in bar:
            for i in range(11): w = (i - 5) * .083; x, y = mid(b, .775 + rng.uniform(-.02, .02), w); g = rng.uniform(.10, .17); put(rng.choice(bl), x, y, TOP + g * .25, g, rng.random() * 6)
        for x, y in scatter(rng, 12, lambda x, y: way(np.array(x), np.array(y)) > .12 and all(math.hypot(x - mid(b)[0], y - mid(b)[1]) > .21 for b in range(6)), .10): put(pn[0], x, y, H(x, y) - .03, rng.uniform(.3, .45), rng.random() * 6)
RIVERS = [("M", None, 2), ("M", None, 0), ("M", None, 1), ("H", 5, 2), ("H", 3, 0), ("P", 5, 2), ("P", 4, 1), ("P", 4, 0), ("B", 5, 3), ("B", 5, 1), ("B", 3, 5)]
def jobs():
    for t, a, b in RIVERS: yield f"river-{t}{'' if a is None else a}{b}", lambda t=t, a=a, b=b: river(t, a, b)
    yield "lake-0", lambda: lake(0); yield "lake-1", lambda: lake(1); yield "swamp-0", swamp; yield "oasis-0", oasis; yield "castle-0", castle
    for nm in SHUT: yield "depot-" + nm, lambda nm=nm: depot(nm)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    if want == ["path"]: import json; print(json.dumps({f"{t}{'' if a is None else a}{b}": [[round(float(q[0]), 3), round(float(q[1]), 3)] for q in course(a, b)[::6]] for t, a, b in RIVERS})); sys.exit()
    for nm, f in jobs():
        if want and nm not in want: continue
        try: reset(); f(); shoot(os.path.join(out, nm + ".png"), 2.0, 2.2, 0, .30, ppu=PPU * 1.25); print("ok", nm, flush=True)
        except Exception: import traceback; traceback.print_exc(); print("坏了", nm, flush=True)
