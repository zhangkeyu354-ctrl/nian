"""探险家与海盗：议会岛、鱼群浅滩、香料村落、巢穴，港湾村、拓荒者、船员、海盗船，还有鱼、香料和各种小牌子。python3 voyage.py 输出目录 [名字…]"""
import sys, os, math, random, numpy as np
from kit import *
import pieces, tiles, lands, sea
from pieces import COLORS, SECOND, TRIM, full
from tiles import blob, rock, oak, S, grass_col, hole
from knights import stick, grab, move, turn, grow, stuff, plate, sword, dome, pennon
from folk import disc, WD, DK, GOLD, IRON, ROPE
pi = math.pi
SP = ("#d8432b", "#f0b024", "#7f9f35", "#b8602a", "#8a3f7a")   # 辣椒、姜黄、香草、肉桂、藏红
def palm(x, y, z, s, lean, seed=0):
    t = mat("palmt", "#9a6b3c", .9, bump=.8); lf = mat("palml", "#3f9138", .8, vary=.25)
    for i in range(7): prim("cyl", t, (x + lean * (i / 6) ** 2, y, z + i * .048 * s), (.036 * s, .036 * s, .055 * s), (0, lean * i / 5, 0), seg=10)
    px = x + lean; zz = z + .31 * s
    for k in range(9):
        a = k * .698 + seed; v = []; f = []
        for i in range(6): u = i / 5; L = .21 * s * u; w = .038 * s * math.sin(min(1, u * 1.1 + .12) * pi); h = .05 * s * math.sin(u * 2.6) - .09 * s * u * u; v += [(px + math.cos(a) * L - math.sin(a) * w, y + math.sin(a) * L + math.cos(a) * w, zz + h - .01), (px + math.cos(a) * L, y + math.sin(a) * L, zz + h), (px + math.cos(a) * L + math.sin(a) * w, y + math.sin(a) * L - math.cos(a) * w, zz + h - .01)]
        for i in range(5): q = i * 3; f += [(q, q + 3, q + 4, q + 1), (q + 1, q + 4, q + 5, q + 2)]
        mesh("frond", v, f, lf)
    [prim("ball", mat("coco", "#6b4021", .8), (px + math.cos(k * 2.1) * .025, y + math.sin(k * 2.1) * .025, zz - .015), (.034 * s,) * 3, seg=10) for k in range(3)]
def islet(R, H, seed, sand="#ecd7a0", grass=True, squash=.92):
    """海里一座小岛：沙滩一圈、中间高出来的草地，外面一圈浅水和白沫"""
    N = 84; K = 22; v = []; c = []; f = []
    for i in range(K + 1):
        for j in range(N):
            a = j / N * 2 * pi; w = 1 + .16 * (float(fbm(np.array(math.cos(a) * 1.7 + 9), np.array(math.sin(a) * 1.7), seed, 3)) - .5) * 2; r = R * w * i / K; t = i / K; x, y = math.cos(a) * r, math.sin(a) * r * squash; h = H * float(1 - sm(.55, .86, t)) + .045 * float(1 - sm(.80, 1.0, t)) - .02
            n = float(fbm(np.array(x * 7), np.array(y * 7), seed)); g = np.array([*grass_col(np.array(x), np.array(y), seed, "#8fc04a", "#62993a", "#b7cc5a")]).reshape(-1)[:3]; col = mix(g if grass else np.asarray(S("#cbb48a"))[:3], np.asarray(S(sand))[:3], float(sm(.52, .66, t + (n - .5) * .12))); v.append((x, y, h + (n - .5) * .014)); c.append((*np.asarray(col)[:3], 1))
    for i in range(K):
        for j in range(N): f.append((i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j))
    mesh("isle", v, f, mat("isle", None, .95, vcol=True, bump=.5, scale=40), True, c)
def ringfoam(R, seed, squash=.92):
    """贴着沙滩的白沫：里圈连成一片，外圈断断续续"""
    fo = mat("foamring", "#f3fcfb", .6); rng = random.Random(seed)
    for k, (n, skip, w, l) in enumerate(((84, .0, .030, .10), (54, .42, .020, .12))):
        for j in range(n):
            if rng.random() < skip: continue
            a = j / n * 2 * pi; r = R * (1.0 + k * .13 + .03 * math.sin(a * 5 + seed)); prim("ball", fo, (math.cos(a) * r, math.sin(a) * r * squash, .001), (l, w, .010), (0, 0, a + pi / 2), seg=10)
def bag(x, y, z, s, c, tie=True):
    sk = mat("sack", "#c9a26a", .95, bump=.9, scale=50); prim("ball", sk, (x, y, z + .062 * s), (.140 * s, .125 * s, .130 * s), seg=22); prim("torus", sk, (x, y, z + .118 * s), (.092 * s, .086 * s, .11 * s), r2=.20); prim("cone", mat("spice" + c, c, .95, bump=.7, scale=70), (x, y, z + .148 * s), (.088 * s, .082 * s, .062 * s), seg=22, r2=.12)
    if tie: prim("torus", ROPE(), (x, y, z + .098 * s), (.108 * s, .100 * s, .06 * s), r2=.12)
def basket(x, y, z, s, c): b = mat("bask", "#a9773c", .95, bump=1, scale=70); prim("cone", b, (x, y, z + .028 * s), (.115 * s, .115 * s, .056 * s), r2=1.25, seg=22); prim("torus", b, (x, y, z + .056 * s), (.140 * s, .140 * s, .09 * s), r2=.12); prim("cone", mat("spice" + c, c, .95, bump=.7, scale=70), (x, y, z + .078 * s), (.118 * s, .118 * s, .052 * s), seg=22, r2=.10)
def pier(x0, y0, x1, y1, z, w=.11):
    """木栈桥，走到头"""
    n = max(3, int(math.hypot(x1 - x0, y1 - y0) / .042)); a = math.atan2(y1 - y0, x1 - x0); px, py = -math.sin(a), math.cos(a)
    for i in range(n + 1): t = i / n; prim("box", WD(), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z), (.036, w, .014), (0, 0, a + .04 * math.sin(i * 2.7)), bevel=.003)
    for i in range(0, n + 1, 3): t = i / n; [prim("cyl", DK(), (x0 + (x1 - x0) * t + px * q * w * .48, y0 + (y1 - y0) * t + py * q * w * .48, z - .01), (.022, .022, .10), seg=8) for q in (-1, 1)]
def anchor(x, y, z, s, m, yaw=0):
    def f():
        prim("torus", m, (0, 0, .215), (.060, .060, .3), (pi / 2, 0, 0), r2=.16); prim("cyl", m, (0, 0, .105), (.026, .026, .20), seg=14); prim("cyl", m, (0, 0, .168), (.022, .022, .13), (0, pi / 2, 0), seg=12); P = [(math.cos(a) * .100, .105 + math.sin(a) * .100) for a in np.linspace(pi + .25, 2 * pi - .25, 12)]
        for a, b in zip(P, P[1:]): stick(m, (a[0], 0, a[1]), (b[0], 0, b[1]), .014, 10)
        [prim("cone", m, (q * .100, 0, .088), (.052, .030, .058), (0, q * .3, 0), seg=4) for q in (-1, 1)]
    grab(f, grow(s), turn(yaw), move(x, y, z))
# ---------- 议会岛 ----------
def council():
    """白石圆厅、金顶、一圈彩旗；正北、正南各伸出一座码头，船锚立在头上"""
    islet(.66, .13, 21); ringfoam(.66, 5); w = mat("cw", "#f6ecd6", .7, bump=.35, scale=40); w2 = mat("cw2", "#d9c9a8", .85, bump=.5); rf = mat("croof", "#b5442d", .55, bump=.35, scale=60, coat=.25); g = GOLD(); win = mat("win", "#ffd98a", .4, emit=.9); rng = random.Random(3)
    def hall():
        prim("cyl", w2, (0, .06, .125), (.66, .58, .05), bevel=.012, seg=48); prim("cyl", w, (0, .06, .165), (.58, .50, .04), bevel=.010, seg=48); prim("cyl", w, (0, .08, .26), (.38, .34, .18), seg=40)
        for i in range(14):
            a = i / 14 * 2 * pi; x, y = math.cos(a) * .235, .08 + math.sin(a) * .210
            prim("cyl", w, (x, y, .270), (.034, .034, .185), seg=14); prim("cyl", w2, (x, y, .186), (.050, .050, .018), seg=14); prim("cyl", w2, (x, y, .362), (.048, .048, .016), seg=14)
        for a in (-2.2, -1.57, -.94): prim("box", win if a != -1.57 else mat("door", "#4b2f1c", .8), (math.cos(a) * .188, .08 + math.sin(a) * .168, .255), (.052, .014, .11), (0, 0, a + pi / 2), bevel=.004)
        prim("cyl", w2, (0, .08, .385), (.54, .485, .032), bevel=.008, seg=48); prim("cyl", w, (0, .08, .415), (.40, .36, .04), seg=40); prim("cyl", w, (0, .08, .455), (.30, .27, .07), seg=36); [prim("box", win, (math.cos(a) * .150, .08 + math.sin(a) * .135, .455), (.026, .012, .040), (0, 0, a + pi / 2)) for a in np.linspace(-2.6, -.5, 6)]
        dome(rf, 0, .08, .485, .172, .165); [stick(g, (math.cos(a) * .172, .08 + math.sin(a) * .172, .490), (math.cos(a) * .05, .08 + math.sin(a) * .05, .642), .006, 6) for a in np.linspace(0, 2 * pi, 13)[:-1]]; prim("cyl", g, (0, .08, .655), (.09, .09, .02), seg=20); prim("ball", g, (0, .08, .690), (.065,) * 3, seg=16); prim("cone", g, (0, .08, .745), (.022, .022, .09), seg=10)
        for i, c in enumerate(("red", "blue", "white", "orange", "green", "purple")): a = -pi / 2 + (i - 2.5) * .46; x, y = math.cos(a) * .43, .06 + math.sin(a) * .385; p = full(c); prim("cyl", p["beam"], (x, y, .27), (.012, .012, .32), seg=8); prim("ball", g, (x, y, .435), (.022,) * 3, seg=8); plate([(0, .0), (.105, -.014), (.072, -.040), (.105, -.068), (0, -.078)], p["roof"] if c != "white" else mat("fw", "#fbf7ec", .7), (x + .006, y, .425), (pi / 2, 0, 0), .006, 1, .001)
        for q in range(4): prim("box", w2, (0, -.235 - q * .030, .148 - q * .022), (.20 + q * .02, .034, .024), bevel=.003)
    grab(hall, move(0, -.06, -.10), grow(1.22), move(0, .05, .10))
    pier(0, -.52, 0, -.88, .055, .15); pier(0, .50, 0, .84, .055, .15); [anchor(0, y, .075, .82, g) for y in (-.80, .80)]
    lf = [oak(3, "#5fa03c"), oak(5, "#79b044")]
    for x, y, s in ((-.44, .16, .26), (.45, .18, .28), (-.36, .34, .22), (.33, .37, .20), (-.47, -.06, .16), (.48, -.04, .15)): put(rng.choice(lf), x, y, .09, s, rng.random() * 6)
# ---------- 鱼群 ----------
def shoal(v=0):
    """浅滩：几块礁石、水草，一圈鱼影和两条跃出水的鱼；中间空着放点数"""
    rng = random.Random(40 + v); rk = [rock(i + 3, h) for i, h in enumerate(("#8a8278", "#a59a86", "#6f7d74"))]; bed = []; N = 60; K = 8; f = []; cc = []
    for i in range(K + 1):
        for j in range(N): a = j / N * 2 * pi; r = .74 * i / K * (1 + .10 * math.sin(a * 3 + v) + .05 * math.sin(a * 7)); bed.append((math.cos(a) * r, math.sin(a) * r * .9, .002)); t = i / K; cc.append((*np.asarray(mix(S("#8fe0d4"), S("#2f9fb4"), t))[:3], float(1 - sm(.55, 1, t)) * .62))
    for i in range(K):
        for j in range(N): f.append((i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j))
    fo = mat("foamring", "#f3fcfb", .6)
    for i in range(11):
        a = i / 11 * 2 * pi + rng.uniform(-.2, .2)
        if -2.2 < a - 2 * pi < -.9 and i % 2: continue
        r = rng.uniform(.52, .64); s = rng.uniform(.13, .25); x, y = math.cos(a) * r, math.sin(a) * r * .9; put(rng.choice(rk), x, y, -.01, s, rng.random() * 6); [prim("ball", fo, (x + math.cos(b) * s * .72, y + math.sin(b) * s * .60, .003), (.070, .022, .010), (0, 0, b + pi / 2), seg=8) for b in np.linspace(0, 6, 7) if rng.random() < .75]
    wd = mat("weed", "#4f8f4a", .9, vary=.3)
    for i in range(16): a = rng.random() * 6.28; r = rng.uniform(.46, .66); x, y = math.cos(a) * r, math.sin(a) * r * .9; [stick(wd, (x, y, 0), (x + rng.uniform(-.03, .03), y, rng.uniform(.05, .11)), .006, 5, .2) for _ in range(3)]
    fs = mat("fishs", "#8fc4dc", .2, metal=.5, coat=.6); bl = mat("fishb", "#f0f6f4", .3, coat=.5); sh = mat("fshade", "#1c5f7d", .6)
    for i in range(12):
        a = i / 12 * 2 * pi + .2; x, y = math.cos(a) * .40, math.sin(a) * .35
        def g(): prim("ball", sh, (0, 0, .001), (.150, .054, .004), seg=14); prim("cone", sh, (-.088, 0, .001), (.064, .004, .056), (0, -pi / 2, 0), seg=3)
        grab(g, turn(a + pi / 2), move(x, y, 0))
    for x, y, r, t in ((-.36, -.34, .4, -.7), (.40, .30, 2.6, -.6), (.36, -.38, 2.0, -.5)):
        def f2(): prim("ball", fs, (0, 0, 0), (.200, .064, .092), seg=18); prim("ball", bl, (0, -.004, -.010), (.17, .060, .062), seg=14); [prim("cone", fs, (-.112, 0, q * .024), (.034, .018, .074), (0, -pi / 2 + q * .5, 0), seg=6) for q in (-1, 1)]; prim("ball", mat("slit", "#14161c", .4), (.068, -.028, .012), (.013, .008, .013), seg=8); prim("cone", fs, (0, 0, .040), (.044, .010, .034), seg=6)
        grab(f2, turn(t, "Y"), turn(r), move(x, y, .075)); prim("torus", fo, (x, y, .005), (.17, .13, .1), r2=.06)
# ---------- 香料村落 ----------
def spice(v=0):
    """雨林里的香料村：圆顶高脚屋、晒香料的席子、一篮篮红的黄的"""
    rng = random.Random(90 + v); sd = 520 + v * 17; mx = -1 if v else 1
    yard = lambda x, y: np.hypot((x - mx * .02) / .60, (y + .16) / .44)
    H = slab(lambda x, y, e: (.05 * fbm(x * 3, y * 3, sd) + .10 * sm(.95, 1.5, yard(x, y))) * sm(.04, .24, e), lambda x, y, z, e: mix(S("#d9b579"), grass_col(x, y, sd, "#4f9a3f", "#2f7a35", "#8fb84a"), sm(.82, 1.02, yard(x, y) + .18 * (fbm(x * 6, y * 6, sd) - .5))), seed=sd)
    clay = mat("clay2", "#d98f5c", .9, bump=.6, scale=30); band = mat("clayb", "#f3dfb4", .85); th = mat("thatch", "#c9963f", .95, bump=1, scale=80); dk = mat("door", "#4b2f1c", .8); wd = WD()
    def hut(x, y, s, c):
        z = H(x, y); [prim("cyl", wd, (x + math.cos(a) * .10 * s, y + math.sin(a) * .09 * s, z + .03), (.020, .020, .09), seg=8) for a in np.linspace(.4, 6.7, 7)]; prim("cyl", wd, (x, y, z + .075), (.29 * s, .27 * s, .022), seg=26, bevel=.004); prim("cyl", clay, (x, y, z + .085 + .075 * s), (.22 * s, .21 * s, .15 * s), seg=28, bevel=.012); prim("cyl", band, (x, y, z + .085 + .118 * s), (.226 * s, .216 * s, .022 * s), seg=28)
        for i in range(12): a = i / 12 * 2 * pi; prim("ball", mat("spice" + c, c, .9), (x + math.cos(a) * .114 * s, y + math.sin(a) * .109 * s, z + .085 + .118 * s), (.020 * s,) * 3, seg=8)
        [prim("cone", th, (x, y, z + .085 + (.180 + i * .050) * s), ((.33 - i * .085) * s, (.32 - i * .085) * s, .088 * s), seg=22, r2=.42) for i in range(3)]; prim("ball", mat("spice" + c, c, .7), (x, y, z + .085 + .345 * s), (.042 * s,) * 3, seg=12); prim("box", dk, (x + .01, y - .104 * s, z + .085 + .055 * s), (.064 * s, .018, .105 * s), bevel=.006); [prim("box", wd, (x + .01, y - (.150 + i * .032) * s, z + .062 - i * .022), (.07 * s, .030, .012), bevel=.002) for i in range(3)]
    hut(mx * -.42, .16, 1.15, SP[0]); hut(mx * .06, .42, .98, SP[1]); hut(mx * .48, .13, 1.05, SP[4])
    for i, (x, y) in enumerate(((-.50, -.24), (-.36, -.42), (.50, -.26), (.37, -.44), (.0, -.62), (-.16, -.56), (.17, -.57))): (basket if i % 2 else bag)(mx * x, y, H(mx * x, y), 1.02 if i % 2 else .92, SP[i % 5])
    for x, y, c in ((-.63, -.03, SP[1]), (.66, -.04, SP[0])): x *= mx; z = H(x, y); prim("box", mat("matt", "#e3cd95", .95, bump=.8, scale=70), (x, y, z + .008), (.20, .13, .012), (0, 0, .15), bevel=.003); [prim("ball", mat("spice" + c, c, .95), (x + rng.uniform(-.075, .075), y + rng.uniform(-.042, .042), z + .016), (.024, .024, .014), seg=8) for _ in range(26)]
    for x, y, s, l in ((-.72, .30, 1.35, -.07), (.76, .32, 1.30, .06), (.34, .66, 1.45, .05), (-.26, .70, 1.35, -.05), (-.06, .78, 1.1, .04), (.60, .52, 1.1, .05), (-.52, .56, 1.2, -.06)): palm(x, y, H(x, y), s, l, x * 7)
    bs = [oak(11, "#3f8a3a"), oak(12, "#57a043"), oak(13, "#2f7440")]
    for x, y in scatter(rng, 26, lambda x, y: yard(np.array(x), np.array(y)) > 1.06 and float(edge(x, y)) > .10, .11): put(rng.choice(bs), x, y, H(x, y) - .02, rng.uniform(.16, .28), rng.random() * 6)
# ---------- 海盗巢穴 ----------
def den():
    """放在金矿地中间的海盗营寨：尖木桩围墙、骷髅大门、黑旗；中间留着三个给船员站的位置"""
    prim("cyl", mat("denr", "#4a4038", .9, bump=.8, scale=30), (0, 0, .012), (.72, .62, .03), bevel=.01, seg=44); prim("cyl", mat("deng", "#a5814f", .95, bump=.8, scale=50), (0, 0, .024), (.64, .54, .02), seg=44); tk = mat("stake", "#7a5230", .85, bump=.6, scale=40); bo = mat("bone2", "#f1e9d6", .6); rng = random.Random(6); bk = mat("bkflag", "#24222a", .8, bump=.25)
    for i in range(34):
        a = i / 34 * 2 * pi
        if -2.02 < (a if a < pi else a - 2 * pi) < -1.12: continue
        h = rng.uniform(.15, .20) * (1.25 if math.sin(a) > .2 else .72); x, y = math.cos(a) * .335, math.sin(a) * .285; prim("cyl", tk, (x, y, .02 + h / 2), (.046, .046, h), (rng.uniform(-.06, .06), rng.uniform(-.06, .06), 0), seg=10); prim("cone", tk, (x, y, .02 + h + .025), (.046, .046, .05), seg=10)
    for q in (-1, 1): prim("cyl", tk, (q * .125, -.265, .15), (.050, .050, .28), seg=12); prim("ball", bo, (q * .125, -.265, .305), (.062, .060, .058), seg=14); [prim("ball", mat("sock", "#100f14", 1), (q * .125 + j * .014, -.292, .308), (.017, .012, .018), seg=8) for j in (-1, 1)]
    prim("cyl", tk, (0, -.265, .255), (.036, .036, .34), (0, pi / 2, 0), seg=12); prim("box", bk, (0, -.285, .205), (.13, .008, .09), bevel=.002); prim("ball", bo, (0, -.291, .213), (.052, .012, .046), seg=14); [stick(bo, (-q * .034, -.292, .180), (q * .034, -.292, .160), .006, 6) for q in (-1, 1)]
    prim("cyl", tk, (.0, .20, .26), (.024, .024, .50), seg=10); plate([(0, .0), (.21, -.02), (.17, -.075), (.21, -.135), (0, -.15)], bk, (.012, .20, .50), (pi / 2, 0, 0), .008, 1, .001); prim("ball", bo, (.085, .190, .432), (.070, .012, .062), seg=16); [prim("ball", mat("sock", "#100f14", 1), (.085 + j * .015, .183, .436), (.016, .008, .018), seg=8) for j in (-1, 1)]; [stick(bo, (.085 - q * .044, .186, .392), (.085 + q * .044, .186, .366), .007, 6) for q in (-1, 1)]
    prim("cone", mat("tent", "#7b2f2a", .85, bump=.3), (-.17, .12, .13), (.19, .19, .22), seg=8, r2=.05); prim("box", DK(), (.18, .10, .06), (.12, .08, .07), bevel=.006); prim("cyl", GOLD(), (.18, .10, .100), (.10, .065, .02), seg=20); [prim("cyl", GOLD(), (.13 + rng.uniform(-.05, .09), .02 + rng.uniform(-.03, .03), .038), (.030, .030, .008), seg=12) for _ in range(7)]
# ---------- 棋子 ----------
def harbor(c):
    """港湾村：一栋大屋连着石码头，吊臂正把货箱吊上岸，门口点着灯塔"""
    p = full(c); sw = mat("hw", "#4fb3cf", .12, spec=.8, coat=1); prim("cyl", p["trim2"], (0, 0, .010), (.66, .60, .030), bevel=.008, seg=48); prim("cyl", p["roof"], (0, 0, .028), (.62, .56, .034), bevel=.008, seg=48); prim("cyl", mat("hyard", "#b9b08a", .95, bump=.8, scale=50), (0, .02, .044), (.55, .48, .022), seg=44); prim("cyl", sw, (.10, -.17, .052), (.32, .19, .010), seg=36)
    grab(lambda: pieces.cottage(p), grow(1.08), move(-.10, .08, .030))
    st = mat("hstone", "#cfc2a6", .9, bump=.6, scale=30); prim("cyl", st, (.19, .09, .14), (.115, .115, .20), seg=20, r2=.8); prim("cyl", st, (.19, .09, .245), (.125, .125, .022), seg=20); prim("cyl", mat("win", "#ffd98a", .4, emit=1.6), (.19, .09, .285), (.070, .070, .062), seg=16); [prim("cyl", p["beam"], (.19 + math.cos(a) * .040, .09 + math.sin(a) * .040, .285), (.009, .009, .065), seg=6) for a in np.linspace(0, 5.2, 6)]; prim("cone", p["roof"], (.19, .09, .350), (.135, .135, .085), seg=20); prim("ball", GOLD(), (.19, .09, .400), (.026,) * 3, seg=10); prim("cyl", p["roof"], (.19, .09, .165), (.112, .112, .035), seg=20)
    for i in range(6): prim("box", WD(), (-.07 + i * .036, -.165, .072), (.030, .10, .012), (0, 0, .03 * (-1) ** i), bevel=.002)
    stick(DK(), (-.09, -.10, .06), (-.09, -.10, .27), .013, 10); stick(DK(), (-.09, -.10, .20), (.07, -.17, .33), .011, 10); stick(ROPE(), (.07, -.17, .33), (.07, -.17, .20), .004, 6); prim("box", mat("crate", "#c98f4a", .8, bump=.5), (.07, -.17, .165), (.068, .060, .060), (0, 0, .3), bevel=.005)
    for x, y, r in ((-.20, -.12, .2), (-.155, -.155, .5)): prim("cyl", WD(), (x, y, .085), (.052, .052, .068), bevel=.008, seg=14); prim("torus", IRON(), (x, y, .085), (.056, .056, .06), r2=.12)
    pieces.flag(-.235, .02, .04, .36, p, .13, .08)
def person(c, kind):
    """站在底座上的人：拓荒者背着行李拿着锄头，船员扎头巾挎弯刀"""
    p = stuff(c, True); crew = kind == "crew"; r = .150; prim("cyl", p["tab2"], (0, 0, .012), (r * 2 + .034, (r * 2 + .034) * .95, .034), bevel=.008, seg=44); prim("cyl", p["roof"], (0, 0, .036), (r * 2, r * 1.9, .044), bevel=.010, seg=44); prim("cyl", mat("deckp" if crew else "lawn", "#c79a62" if crew else "#9fb765", .9, bump=.7, scale=40), (0, 0, .058), (r * 1.62, r * 1.54, .012), seg=40)
    z = .062; lea = p["lea"]; sk = p["skin"]; sh = mat("shirt" + c, COLORS[c][0], .75, bump=.25, scale=60); wt = mat("linen", "#f4ead2", .85, bump=.3, scale=60); tr = mat("trous", "#5a4a3c" if crew else "#8a6a44", .85, bump=.4)
    for q in (-1, 1): prim("cyl", tr, (q * .036, 0, z + .055), (.058, .060, .085), seg=16); prim("ball", lea, (q * .038, -.016, z + .014), (.062, .095, .046), seg=16)
    prim("cone", sh, (0, 0, z + .165), (.165, .135, .150), r2=.78, seg=26, bevel=.004); prim("ball", sh, (0, 0, z + .225), (.150, .122, .080), seg=22); prim("torus", lea, (0, 0, z + .112), (.158, .130, .12), r2=.12); prim("box", p["brass"], (0, -.066, z + .112), (.030, .014, .028), bevel=.004)
    if crew: [prim("torus", wt, (0, 0, z + .140 + i * .032), (.152 - i * .012, .125 - i * .010, .08), r2=.085) for i in range(3)]
    else: prim("box", wt, (0, -.060, z + .165), (.075, .020, .130), bevel=.006)
    R = (.130, -.045, z + .165) if crew else (.125, -.050, z + .180); L = (-.120, -.040, z + .120); [stick(sh, (q * .070, 0, z + .222), tuple((a + b) / 2 for a, b in zip((q * .080, 0, z + .222), e)), .026, 12) for q, e in ((1, R), (-1, L))]; [stick(sk, tuple((a + b) / 2 for a, b in zip((q * .080, 0, z + .222), e)), e, .020, 12) for q, e in ((1, R), (-1, L))]; [prim("ball", sk, e, (.042,) * 3, seg=12) for e in (R, L)]
    hz = z + .315; prim("cyl", sk, (0, 0, z + .262), (.048, .048, .05), seg=12); prim("ball", sk, (0, 0, hz), (.125, .120, .125), seg=24); prim("ball", sk, (0, -.062, hz - .004), (.024, .026, .022), seg=10); [prim("ball", mat("slit", "#14161c", .4), (q * .026, -.054, hz + .006), (.017, .012, .022), seg=8) for q in (-1, 1)]
    if crew:
        prim("ball", sh, (0, .022, hz + .040), (.138, .126, .088), (-.30, 0, 0), seg=24); prim("torus", mat("shiptrim" + c, TRIM[c], .6), (0, .014, hz + .030), (.130, .126, .12), (-.34, 0, 0), r2=.10); [prim("cone", sh, (.060 + i * .018, .045, hz + .000 - i * .03), (.034, .014, .070), (0, .9 + i * .5, .3), seg=8) for i in range(2)]; prim("ball", mat("beard", "#6b3f1f", .95, bump=.8), (0, -.034, hz - .044), (.098, .078, .058), seg=16)
        P = [(.130 + math.sin(t) * .06, -.055, z + .175 + t * .125) for t in np.linspace(0, 1.7, 7)]; [stick(p["met"], a, b, .013 - i * .001, 8) for i, (a, b) in enumerate(zip(P, P[1:]))]; prim("ball", p["brass"], (.130, -.055, z + .180), (.050, .044, .026), seg=12); prim("cyl", mat("rum", "#7a4b28", .7, bump=.5), (-.125, -.05, z + .085), (.050, .050, .064), seg=14); prim("torus", p["brass"], (-.125, -.05, z + .085), (.054, .054, .07), r2=.12)
    else:
        st = mat("straw", "#e8bf62", .95, bump=.9, scale=80); prim("cyl", st, (0, .026, hz + .038), (.205, .205, .013), (-.42, 0, 0), bevel=.004, seg=36); prim("ball", st, (0, .030, hz + .054), (.122, .116, .088), (-.42, 0, 0), seg=22); prim("torus", sh, (0, .028, hz + .046), (.124, .120, .12), (-.42, 0, 0), r2=.10); [prim("ball", mat("hair", "#7a4a22", .9, bump=.8), (q * .050, .010, hz - .020), (.035, .060, .070), seg=12) for q in (-1, 1)]
        stick(p["wood"], (.125, -.050, z + .005), (.135, -.045, z + .400), .011, 10); prim("box", p["met"], (.100, -.045, z + .400), (.085, .020, .018), (0, -.25, 0), bevel=.003); prim("cone", p["met"], (.052, -.045, z + .388), (.030, .050, .040), (0, -1.8, 0), seg=4)
        prim("ball", lea, (0, .100, z + .195), (.165, .100, .170), seg=20); prim("cyl", wt, (0, .105, z + .295), (.056, .056, .20), (0, pi / 2, 0), seg=16); [prim("torus", lea, (q * .055, .105, z + .295), (.060, .060, .12), (0, pi / 2, 0), r2=.12) for q in (-1, 1)]
def corsair(c):
    """各家的海盗船：黑船身，本家颜色的大帆和旗"""
    p = full(c); sea.ship("red", 1, True, True, 1.30)
    m = mat("sailc" + c, COLORS[c][0], .75, bump=.25)
    for o in list(bpy.data.objects):
        for sl in o.material_slots:
            if sl.material and (sl.material.name.startswith("sailb2") or sl.material.name.startswith("bk") and not sl.material.name.startswith("bkt")): sl.material = m   # 船舷一圈漆成本家颜色
    pieces.flag(-.30, .04, .16, .62, p, .24, .16)
# ---------- 货和小牌子 ----------
def haul():
    """一网兜满的鱼"""
    net = mat("net", "#e9dcb8", .9, bump=.4); rng = random.Random(9); cs = ("#8fc4dc", "#ffb13d", "#ff7a5c", "#b9d8e4", "#7fb0d8"); prim("cone", mat("bask", "#a9773c", .95, bump=1, scale=70), (0, 0, .062), (.32, .30, .125), r2=1.22, seg=30); prim("torus", mat("bask", "#a9773c", .95, bump=1, scale=70), (0, 0, .125), (.40, .375, .10), r2=.10)
    for i in range(17):
        a = i * 2.4; r = .125 * math.sqrt(i / 17); z = .135 + .085 * (1 - i / 17) + rng.uniform(0, .02); m = mat("hf%d" % (i % 5), cs[i % 5], .22, metal=.35, coat=.7)
        def f(): prim("ball", m, (0, 0, 0), (.185, .062, .070), seg=16); prim("ball", mat("fishb", "#f0f6f4", .3, coat=.5), (0, -.003, -.012), (.16, .056, .048), seg=12); [prim("cone", m, (-.102, 0, q * .020), (.030, .014, .062), (0, -pi / 2 + q * .55, 0), seg=6) for q in (-1, 1)]; [prim("ball", mat("eyew", "#ffffff", .2), (.062, q * .024, .012), (.018, .012, .018), seg=8) for q in (-1, 1)]; [prim("ball", mat("slit", "#14161c", .4), (.064, q * .029, .012), (.010, .008, .010), seg=6) for q in (-1, 1)]
        grab(f, turn(rng.uniform(-.5, .5), "Y"), turn(rng.random() * 6), move(math.cos(a) * r, math.sin(a) * r * .9, z))
def sack():
    bag(0, .03, 0, 2.15, SP[0]); bag(-.155, -.09, 0, 1.25, SP[1]); bag(.150, -.10, 0, 1.15, SP[4])
def lead(k):
    """任务第一名的 1 分牌"""
    disc({"lair": "#7b2f2a", "fish": "#1f7fa6", "spice": "#4f7a34"}[k], "#caa04a"); bo = mat("bone2", "#f1e9d6", .5, coat=.3)
    if k == "lair":
        for q in (-1, 1): grab(lambda q=q: (plate([(-.017, -.150), (.017, -.150), (.021, .135), (0, .185), (-.021, .135)], IRON(), (0, 0, 0), (0, 0, 0), .014, 1, .003), prim("box", GOLD(), (0, -.105, .008), (.090, .022, .022), bevel=.004)), turn(q * .75), move(0, 0, .066))
        prim("ball", bo, (0, .030, .086), (.120, .105, .060), seg=22); prim("box", bo, (0, -.040, .082), (.070, .055, .040), bevel=.008); [prim("ball", mat("sock", "#100f14", 1), (q * .030, .022, .110), (.036, .036, .016), seg=12) for q in (-1, 1)]
    if k == "fish": grab(lambda: fishy1(), grow(1.15), turn(.25), move(-.02, 0, .066))
    if k == "spice": bag(0, .0, .060, 1.35, SP[1])
def fishy1():
    m = mat("fc0", "#ffb13d", .25, metal=.15, coat=.8); d = mat("fd0", "#d9731c", .4, coat=.5); prim("ball", m, (0, 0, .030), (.200, .094, .060), seg=24); plate([(-.085, 0), (-.150, .058), (-.132, 0), (-.150, -.058)], d, (0, 0, .022), (0, 0, 0), .020, 1, .003); plate([(-.03, .036), (.03, .040), (-.045, .078)], d, (0, 0, .024), (0, 0, 0), .014, 1, .003); prim("ball", mat("eyew", "#ffffff", .2), (.058, .012, .054), (.026, .026, .018), seg=12); prim("ball", mat("slit", "#14161c", .3), (.061, .012, .063), (.013, .013, .010), seg=10)
def skill(k):
    """香料村落教的本领：快航（帆船）、赶海盗（炮）、换金币（金币）"""
    disc({"swift": "#2f86b0", "guard": "#a8392b", "gold": "#5a8a3a"}[k], "#6b4224"); w = mat("ivory", "#fbf3df", .5, coat=.3)
    if k == "swift": plate([(-.13, -.055), (.13, -.055), (.085, -.105), (-.085, -.105)], WD(), (0, 0, .064), (0, 0, 0), .026, 1, .004); prim("box", DK(), (.0, .03, .078), (.014, .17, .016)); plate([(.014, -.035), (.115, -.035), (.014, .115)], w, (0, 0, .070), (0, 0, 0), .020, 1, .003); plate([(-.014, -.035), (-.085, -.035), (-.014, .090)], w, (0, 0, .070), (0, 0, 0), .020, 1, .003)
    if k == "guard":
        def f(): prim("cone", mat("gunm", "#4a4f5a", .35, metal=.7), (0, .02, .055), (.085, .085, .21), (-pi / 2, 0, 0), r2=.70, seg=22); prim("torus", GOLD(), (0, .115, .055), (.076, .076, .2), (pi / 2, 0, 0), r2=.14); [prim("cyl", WD(), (q * .058, -.030, .038), (.075, .075, .024), (0, pi / 2, 0), seg=16) for q in (-1, 1)]
        grab(f, turn(-.6), move(0, -.01, .055)); [prim("ball", mat("gunm", "#4a4f5a", .35, metal=.7), (-.09 + i * .04, -.115 + (i % 2) * .02, .078), (.040,) * 3, seg=12) for i in range(3)]
    if k == "gold": [(prim("cyl", GOLD(), (x, y, .068 + i * .024), (.125, .125, .022), bevel=.005, seg=30), prim("torus", GOLD(), (x, y, .080 + i * .024), (.105, .105, .1), r2=.05)) for x, y, n in ((-.055, .045, 3), (.075, .02, 2), (-.01, -.085, 1)) for i in range(n)]
def peg(c):
    """任务轨上的小棋子"""
    p = full(c); prim("cyl", p["trim2"], (0, 0, .012), (.25, .24, .03), bevel=.006, seg=30); prim("cone", p["roof"], (0, 0, .11), (.21, .20, .18), r2=.42, seg=28, bevel=.004); prim("ball", p["roof"], (0, 0, .235), (.135, .135, .135), seg=22); prim("torus", p["trim2"], (0, 0, .185), (.10, .10, .2), r2=.14)
BOX = {"isle": (2.0, 2.2, .20, 1.25), "den": (1.0, 1.06, .20, 1.5), "harbor": (.86, .92, .20, 1.9), "person": (.52, .66, .21, 2.1), "corsair": (1.42, 1.50, .38, 1.35), "load": (.60, .58, .12, 1.6), "token2": (.60, .54, .06, 1.6), "peg": (.36, .42, .12, 2.0)}
def jobs():
    yield "council-0", "isle", council; yield "shoal-0", "isle", lambda: shoal(0); yield "shoal-1", "isle", lambda: shoal(1); yield "spice-0", "tile", lambda: spice(0); yield "spice-1", "tile", lambda: spice(1); yield "den", "den", den; yield "haul", "load", haul; yield "sack", "load", sack
    for k in ("lair", "fish", "spice"): yield "lead-" + k, "token2", lambda k=k: lead(k)
    for k in ("swift", "guard", "gold"): yield "skill-" + k, "token2", lambda k=k: skill(k)
    for c in COLORS: yield "harbor-" + c, "harbor", lambda c=c: harbor(c); yield "settler-" + c, "person", lambda c=c: person(c, "settler"); yield "crew-" + c, "person", lambda c=c: person(c, "crew"); yield "corsair-" + c, "corsair", lambda c=c: corsair(c); yield "peg-" + c, "peg", lambda c=c: peg(c)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        try:
            reset(); f()
            if k == "tile": shoot(os.path.join(out, nm + ".png"), 2.0, 2.2, 0, .30, ppu=PPU * 1.25)
            else: k in ("load", "token2", "corsair") or catcher(); w, h, up, q = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * q)
            print("ok", nm, flush=True)
        except Exception: import traceback; traceback.print_exc(); print("坏了", nm, flush=True)
