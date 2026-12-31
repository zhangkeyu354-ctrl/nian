"""商人与蛮族的棋子和小图标：渔场、鱼、旧靴子、金币、交易标记、骆驼、骑手、马车、桥、震坏的路、四种货。python3 folk.py 输出目录 [名字…]"""
import sys, os, math, random
from kit import *
import pieces, tiles, lands
from pieces import COLORS, SECOND, TRIM, full
from tiles import blob, rock
from knights import stick, grab, move, turn, grow, stuff, horse, rider, helm, pennon, shield, plate
pi = math.pi; YAW = (pi / 2, pi / 6, -pi / 6, -pi / 2)
WD = lambda: mat("kwood", "#8a5a33", .7, bump=.5, scale=40); DK = lambda: mat("pwd", "#54331b", .8, bump=.5); GOLD = lambda: mat("gold", "#dfa42c", .28, metal=.8); IRON = lambda: mat("kmet", "#c3ced9", .24, metal=.85); ROPE = lambda: mat("rope2", "#cdb489", .9, bump=.6, scale=60)
def group(fn, x, y, z, s=1, yaw=0): grab(fn, grow(s), turn(yaw), move(x, y, z))
# ---------- 渔场 ----------
def fishery():
    """一圈浮标撑着的渔网，中间一个木筏（数字片放在上头），旁边停一条小船，网里鱼跃出水"""
    rng = random.Random(3); net = mat("net", "#e9dcb8", .9, bump=.4); rb = mat("buoyr", "#d8402a", .5, coat=.4); wb = mat("buoyw", "#fbf4e2", .6, coat=.3); n = 16; R = (.50, .40); P = [(math.cos(i / n * 2 * pi) * R[0], math.sin(i / n * 2 * pi) * R[1]) for i in range(n)]
    for i in range(n): a, b = P[i], P[(i + 1) % n]; prim("ball", rb if i % 2 else wb, (*a, .025), (.060, .060, .055), seg=14); stick(ROPE(), (*a, .030), (*b, .030), .006, 6)
    for k in range(-8, 9):
        u = k / 9; h = math.sqrt(max(0, 1 - u * u)); stick(net, (u * R[0], -h * R[1], .010), (u * R[0], h * R[1], .010), .0028, 4); stick(net, (-h * R[0], u * R[1], .010), (h * R[0], u * R[1], .010), .0028, 4)
    for i in range(6): prim("cyl", WD(), (0, -.155 + i * .062, .030), (.060, .060, .42 - abs(i - 2.5) * .03), (0, pi / 2, 0), seg=12)
    [prim("box", DK(), (s * .15, 0, .062), (.034, .37, .016), bevel=.003) for s in (-1, 1)]
    lands.boat(.40, .24, .012, -.5, "#2a6f9e", 1.05, True)
    fs = mat("fishs", "#8fc4dc", .2, metal=.5, coat=.6); bl = mat("fishb", "#f0f6f4", .3, coat=.5)
    for x, y, r, z in ((-.34, -.20, .5, .055), (.30, -.22, 2.4, .070), (-.30, .22, .2, .050)):
        def f(): prim("ball", fs, (0, 0, 0), (.115, .036, .052), seg=16); prim("ball", bl, (.0, -.004, -.008), (.10, .034, .036), seg=14); [prim("cone", fs, (-.064, 0, s * .014), (.018, .012, .042), (0, -pi / 2 + s * .5, 0), seg=6) for s in (-1, 1)]; prim("ball", mat("slit", "#14161c", .4), (.040, -.016, .008), (.010, .006, .010), seg=8); prim("cone", fs, (0, 0, .030), (.034, .008, .026), seg=6)
        grab(f, turn(-.6, "Y"), turn(r), move(x, y, z)); prim("torus", mat("foamw", "#f4fcfc", .6), (x, y, .006), (.13, .10, .1), r2=.06)
# ---------- 小图标（斜着看的圆木牌） ----------
def disc(c, rim="#6b4224", r=.26, th=.06): prim("cyl", mat("drim" + rim, rim, .5, bump=.5, scale=16, coat=.4), (0, 0, th / 2), (r * 2, r * 2, th), bevel=.014, seg=60); prim("torus", GOLD(), (0, 0, th), (r * 1.72, r * 1.72, .16), r2=.024); prim("cyl", mat("dface" + c, c, .35, bump=.15, scale=14, coat=.6), (0, 0, th), (r * 1.66, r * 1.66, .012), bevel=.004, seg=60)
def fishy(k):
    disc("#1f7fa6"); wv = mat("wv", "#5fc0dc", .4, coat=.4); [prim("torus", wv, (x, y, .066), (.10, .05, .06), r2=.10) for x, y in ((-.12, .13), (.12, -.15), (.14, .10), (-.13, -.12))]
    cs = ("#ffb13d", "#f4f8fa", "#ff7a5c"); at = {1: [(0, 0, .30, 1.5)], 2: [(-.01, .072, .25, 1.12), (.01, -.078, -.12, 1.12)], 3: [(-.045, .105, .22, .92), (.055, .0, -.05, .92), (-.045, -.108, .16, .92)]}[k]
    for i, (x, y, r, s) in enumerate(at):
        m = mat("fc%d" % i, cs[i], .25, metal=.15, coat=.8); d = mat("fd%d" % i, ("#d9731c", "#8fb4c8", "#c43f28")[i], .4, coat=.5)
        def f():
            prim("ball", m, (0, 0, .030), (.200, .094, .060), seg=24); t = [(-.085, 0), (-.150, .058), (-.132, 0), (-.150, -.058)]; plate(t, d, (0, 0, .022), (0, 0, 0), .020, 1, .003); plate([(-.03, .036), (.03, .040), (-.045, .078)], d, (0, 0, .024), (0, 0, 0), .014, 1, .003); plate([(-.02, -.036), (.02, -.040), (-.04, -.070)], d, (0, 0, .024), (0, 0, 0), .014, 1, .003)
            [prim("torus", d, (-.02 - j * .028, 0, .050 - j * .003), (.036, .062, .05), r2=.09) for j in range(2)]; prim("ball", mat("eyew", "#ffffff", .2), (.058, .012, .054), (.026, .026, .018), seg=12); prim("ball", mat("slit", "#14161c", .3), (.061, .012, .063), (.013, .013, .010), seg=10)
        grab(f, grow(s), turn(r), move(x, y, .062))
def boot():
    disc("#8a6a3e", "#4a3220"); le = mat("bootl", "#6a4a2c", .75, bump=.9, scale=26); dk = mat("bootd", "#3a2617", .8, bump=.6)
    def f():
        prim("cone", le, (-.03, 0, .175), (.135, .125, .20), r2=1.12, seg=24, bevel=.006); prim("ball", le, (.000, 0, .070), (.165, .130, .110), seg=22); prim("ball", le, (.085, 0, .058), (.170, .122, .092), seg=22); prim("box", dk, (.035, 0, .012), (.255, .125, .022), bevel=.010); prim("box", dk, (-.055, 0, .000), (.080, .115, .030), bevel=.006); prim("cyl", dk, (-.03, 0, .272), (.146, .136, .014), seg=24); prim("cyl", mat("dark", "#15110e", 1), (-.03, 0, .280), (.118, .108, .004), seg=20)
        [prim("box", ROPE(), (.040 - i * .006, 0, .135 + i * .030), (.030, .070 - i * .004, .010), (0, .9, .35 * (-1) ** i), bevel=.003) for i in range(4)]; prim("box", mat("patch", "#a98350", .9, bump=.5), (.110, -.052, .070), (.050, .012, .040), (-.5, .2, 0), bevel=.003); prim("ball", mat("fishs", "#8fc4dc", .2, metal=.5, coat=.6), (-.035, 0, .315), (.036, .052, .095), (0, .3, 0), seg=14); [prim("cone", mat("fishs", "#8fc4dc", .2, metal=.5, coat=.6), (-.018 + s * .020, 0, .372), (.030, .012, .045), (0, s * .5, 0), seg=6) for s in (-1, 1)]
    grab(f, grow(1.25), turn(-.45), move(-.02, 0, .072))
def gcoin():
    g = GOLD(); d = mat("goldd", "#b87f16", .35, metal=.8); rng = random.Random(4)
    def c(x, y, z, r=.13, tilt=(0, 0)):
        def f(): prim("cyl", g, (0, 0, 0), (r * 2, r * 2, .036), bevel=.008, seg=40); prim("torus", g, (0, 0, .018), (r * 1.66, r * 1.66, .1), r2=.028); prim("cyl", d, (0, 0, .0185), (r * 1.5, r * 1.5, .002), seg=36); prim("cyl", g, (0, 0, .020), (r * .82, r * .82, .008), seg=6, bevel=.003)   # 面上一个六边形，和地块呼应
        grab(f, turn(tilt[0], "X"), turn(tilt[1], "Y"), turn(rng.random() * 6), move(x, y, z))
    for i in range(5): c(-.10 + rng.uniform(-.008, .008), .08, .020 + i * .037)
    for i in range(3): c(.15 + rng.uniform(-.008, .008), .05, .020 + i * .037)
    c(.02, -.13, .020); c(.05, -.135, .130, .13, (.95, 0))
def tmark():
    disc("#7a3f86", "#3f2446"); g = mat("tmg", "#ffe39a", .3, metal=.35, coat=.5)
    for s in (-1, 1):   # 两只来回换的箭头
        def f(): plate([(-.13, -.022), (.04, -.022), (.04, -.060), (.135, 0), (.04, .060), (.04, .022), (-.13, .022)], g, (0, 0, 0), (0, 0, 0), .022, 1.15, .004)
        grab(f, turn(0 if s > 0 else pi), move(0, s * .078, .062))
def good(k):
    rng = random.Random(k + 5)
    if k == 0:
        ms = [mat("marb%d" % i, c, .3, bump=.1, coat=.4) for i, c in enumerate(("#e9e4db", "#d6cfc4", "#f0ebe2"))]; v = mat("vein", "#8d97a3", .5)
        for x, y, z, a, b, h, r in ((-.09, .05, 0, .20, .17, .15, .1), (.12, .06, 0, .18, .16, .15, -.15), (.02, -.10, 0, .21, .15, .13, .05), (.01, .04, .15, .19, .16, .13, .35)): prim("box", ms[rng.randrange(3)], (x, y, z + h / 2), (a, b, h), (0, 0, r), bevel=.012); q = (math.cos(r), math.sin(r)); [prim("box", v, (x + q[1] * b * .505, y - q[0] * b * .505, z + h * u), (a * w, .003, .007), (0, t, r)) for u, w, t in ((.40 + .2 * rng.random(), .75, rng.choice((-.4, .3, .5))),)]
    if k == 1:
        for i, (x, y, s, c) in enumerate(((-.11, .06, 1.7, "#4fc3d8"), (.12, .07, 1.5, "#58c98a"), (.01, -.06, 1.95, "#e88a3a"))):
            m = mat("gl" + c, c, .05, spec=1, coat=1, emit=.35); prim("ball", m, (x, y, .062 * s), (.115 * s, .115 * s, .115 * s), seg=26); prim("cyl", m, (x, y, .135 * s), (.036 * s, .036 * s, .07 * s), seg=16); prim("torus", m, (x, y, .170 * s), (.052 * s,) * 3, r2=.22); prim("ball", mat("hi", "#ffffff", .1, emit=1.5), (x - .028 * s, y - .042 * s, .085 * s), (.018 * s, .008 * s, .026 * s), seg=10)
    if k == 2:
        prim("box", WD(), (0, .03, .06), (.36, .18, .11), bevel=.010); prim("box", DK(), (0, .03, .118), (.33, .15, .008)); [prim("box", IRON(), (s * .14, -.063, .06), (.026, .010, .115), bevel=.003) for s in (-1, 1)]; stick(WD(), (-.12, .04, .10), (-.02, .06, .36), .016, 10); prim("box", IRON(), (-.015, .061, .365), (.15, .055, .060), (0, .38, 0), bevel=.010); stick(WD(), (.12, .05, .10), (.07, .07, .30), .014, 10); prim("cone", IRON(), (.055, .075, .35), (.10, .022, .13), (0, -.24, 0), seg=4, r2=.75)
        for q in range(9): a = q / 9 * 2 * pi; prim("box", mat("cop", "#c0703a", .3, metal=.8), (.13 + math.cos(a) * .062, -.14, .072 + math.sin(a) * .062), (.030, .030, .022), (0, -a, 0), bevel=.003)
        prim("torus", mat("cop", "#c0703a", .3, metal=.8), (.13, -.14, .072), (.10, .10, .28), (pi / 2, 0, 0), r2=.16)
    if k == 3:
        sd = mat("sandp", "#f0cf8a", .95, bump=.5, scale=60); sk = mat("sack", "#b08a56", .95, bump=.9, scale=50)
        for x, y, s in ((-.10, .05, 1.0), (.11, .06, .92)): prim("ball", sk, (x, y, .095 * s), (.21 * s, .18 * s, .20 * s), seg=22); prim("torus", sk, (x, y, .185 * s), (.13 * s, .12 * s, .14 * s), r2=.16); prim("ball", sd, (x, y, .190 * s), (.12 * s, .11 * s, .07 * s), seg=18)
        prim("cone", sd, (0, -.11, .045), (.27, .20, .10), r2=.12, seg=30); stick(WD(), (.05, -.10, .08), (.17, -.13, .26), .012, 8); prim("box", IRON(), (.030, -.095, .060), (.060, .014, .070), (0, .5, 0), bevel=.004)
# ---------- 商队 ----------
def camel(yaw):
    """披着花毯、驮着货的骆驼"""
    fur = mat("camel", "#c98f4e", .9, bump=.7, scale=60); dk = mat("cameld", "#8a5a2c", .9, bump=.7, scale=60); rd = mat("saddler", "#b3261e", .8, bump=.3, scale=60); ye = mat("saddley", "#f0b429", .7); tq = mat("saddlet", "#1f8a86", .8, bump=.2)
    def f():
        for x, y in ((.095, .042), (.105, -.042), (-.100, .042), (-.090, -.042)): stick(fur, (x, y, .17), (x + .008, y, .085), .022, 12, .75); stick(fur, (x + .008, y, .09), (x, y, .015), .014, 10); prim("ball", dk, (x + .006, y, .012), (.046, .040, .026), seg=12)
        prim("ball", fur, (0, 0, .200), (.300, .140, .150), seg=26); [prim("ball", fur, (x, 0, .285), (.105, .090, .130), seg=20) for x in (-.070, .060)]; [prim("ball", dk, (x, 0, .345), (.050, .044, .036), seg=12) for x in (-.070, .060)]
        pts = [(.125, .205), (.185, .190), (.215, .245), (.215, .320), (.225, .365)]; [stick(fur, (a[0], 0, a[1]), (b[0], 0, b[1]), .036 - i * .003, 14) for i, (a, b) in enumerate(zip(pts, pts[1:]))]; [prim("ball", fur, (x, 0, z), (.070 - i * .005,) * 3, seg=14) for i, (x, z) in enumerate(pts)]; prim("ball", dk, (.19, 0, .172), (.060, .044, .050), seg=12)
        prim("ball", fur, (.250, 0, .372), (.088, .064, .062), seg=16); prim("ball", fur, (.290, 0, .358), (.056, .050, .044), seg=14); prim("ball", dk, (.312, 0, .350), (.018, .034, .016), seg=8); [prim("cone", fur, (.222, s * .030, .405), (.022, .016, .032), (s * -.4, 0, 0), seg=8) for s in (-1, 1)]; [prim("ball", mat("slit", "#14161c", .4), (.262, s * .031, .386), (.013, .008, .013), seg=8) for s in (-1, 1)]; stick(dk, (-.145, 0, .215), (-.175, 0, .120), .008, 6); prim("ball", dk, (-.176, 0, .112), (.024, .022, .036), seg=8)
        prim("box", rd, (-.005, 0, .262), (.115, .150, .016), bevel=.004)
        for s in (-1, 1): prim("box", rd, (-.005, s * .076, .200), (.130, .012, .120), (s * -.10, 0, 0), bevel=.004); prim("box", ye, (-.005, s * .083, .152), (.130, .008, .014), (s * -.10, 0, 0)); prim("box", tq, (-.005, s * .081, .215), (.060, .008, .060), (s * -.10, pi / 4, 0), bevel=.002); [prim("ball", ye, (-.060 + i * .028, s * .090, .134), (.015, .012, .022), seg=8) for i in range(5)]; prim("ball", mat("sack", "#b08a56", .95, bump=.9, scale=50), (-.108, s * .078, .235), (.085, .062, .095), seg=14); prim("cyl", tq, (.020, s * .092, .270), (.052, .052, .130), (0, pi / 2, 0), seg=14)
        prim("torus", rd, (.247, 0, .372), (.062, .072, .072), (0, pi / 2, 0), r2=.09); stick(ROPE(), (.285, 0, .350), (.355, 0, .240), .005, 6); prim("ball", GOLD(), (.205, 0, .270), (.030,) * 3, seg=10)
    grab(f, grow(1.18), turn(yaw))
# ---------- 蛮族来袭的骑手、运货的马车 ----------
def cavalry(c):
    p = stuff(c, True); p["cloth"] = p["cloth"]; prim("cyl", p["tab2"], (0, 0, .010), (.36, .30, .026), bevel=.006, seg=44); prim("cyl", p["roof"], (0, 0, .024), (.33, .27, .024), bevel=.006, seg=44); prim("cyl", mat("lawn", "#9fb765", .95, bump=.8, scale=50), (0, 0, .034), (.27, .215, .012), seg=36); yaw = -.42
    def m(): horse(p, True); rider(p, True); helm(p, 0, 2, True, 0, 1.0) if False else None
    grab(m, grow(1.06), turn(yaw), move(-.02, 0, .036)); H = Vector((math.cos(yaw), math.sin(yaw), 0)); C = Vector((-.02, 0, .036)) + H * (-.021) + Vector((0, 0, .505)); grab(lambda: helm(p, 0, 3, True, 0, 1.0), turn(.30), move(*C)); sh = C + Vector((0, 0, -.115)); h = sh + Vector((.095, -.080, .000)); stick(p["met"], sh + Vector((.05, -.05, 0)), h, .024, 12); prim("ball", p["met2"], h, (.05,) * 3, seg=14); a, b = h + Vector((-.03, .01, -.20)), h + Vector((.045, -.01, .31)); stick(p["tab2"], a, b, .012, 10); d = (b - a).normalized(); prim("cone", p["met"], b + d * .03, (.034, .034, .075), d.to_track_quat("Z", "Y").to_euler(), seg=8); pennon(p, tuple(b - d * .015), .160, .085); shield(p, 3, tuple(sh + Vector((-.095, -.085, -.045))), (pi / 2, 0, -.30))
def cart(c):
    """一匹马拉着的四轮货车：本家颜色的棚子，车上堆着箱子和桶"""
    p = stuff(c, True); hide = mat("hidec", "#a8713f", .75, bump=.2); mane = mat("mane", "#4a2e1c", .9, bump=.8, scale=60); hoof = mat("hoof", "#3a2a20", .6); w = WD(); dk = DK(); cr = mat("tentc", "#fbf0d2", .85, bump=.2)
    def nag():
        for x, y in ((.080, .034), (.092, -.034), (-.085, .034), (-.072, -.034)): stick(hide, (x, y, .13), (x + .004, y, .025), .017, 12); prim("cyl", hoof, (x + .005, y, .014), (.040, .038, .028), seg=12)
        prim("ball", hide, (0, 0, .175), (.255, .118, .130), seg=24); n = (.170, 0, .275); stick(hide, (.085, 0, .195), n, .048, 16, .7); prim("ball", hide, n, (.070, .062, .070), seg=16); s = (.236, 0, .238); stick(hide, n, s, .028, 12, .8); prim("ball", hide, s, (.044, .040, .038), seg=12); [prim("cone", hide, (.160, q * .019, .318), (.020, .016, .036), seg=8) for q in (-1, 1)]; [prim("ball", hoof, (.192, q * .028, .280), (.012, .008, .013), seg=8) for q in (-1, 1)]; [prim("ball", mane, (.070 + .015 * i, 0, .235 + .015 * i), (.040, .020, .046), seg=8) for i in range(6)]; [prim("ball", mane, (-.125 - .02 * i, 0, .205 - .035 * i), (.036, .030, .052), seg=8) for i in range(4)]
        prim("torus", p["roof"], (.098, 0, .200), (.120, .132, .17), (0, 1.15, 0), r2=.12); prim("box", p["roof"], (-.02, 0, .235), (.095, .118, .012), bevel=.004); [prim("box", p["tab2"], (-.02, q * .060, .205), (.095, .008, .055), bevel=.003) for q in (-1, 1)]; prim("ball", GOLD(), (.150, 0, .170), (.028,) * 3, seg=10); [stick(dk, (.06, q * .066, .165), (-.24, q * .066, .125), .007, 8) for q in (-1, 1)]
    def van():
        prim("box", w, (0, 0, .120), (.270, .165, .050), bevel=.005); [prim("box", w, (0, q * .084, .160), (.270, .012, .050), bevel=.003) for q in (-1, 1)]; [prim("box", p["roof"], (0, q * .092, .162), (.250, .005, .022), bevel=.001) for q in (-1, 1)]
        for x in (-.090, .090):
            for q in (-1, 1): prim("torus", dk, (x, q * .102, .072), (.118, .118, .15), (pi / 2, 0, 0), r2=.09); [stick(w, (x + math.cos(a) * .054, q * .102, .072 + math.sin(a) * .054), (x - math.cos(a) * .054, q * .102, .072 - math.sin(a) * .054), .0055, 6) for a in (0, pi / 4, pi / 2, 3 * pi / 4)]; prim("cyl", GOLD(), (x, q * .108, .072), (.030, .030, .016), (pi / 2, 0, 0), seg=12)
        n = 7; L = .20; x0 = -.130
        for i in range(n): t0, t1 = i / n, (i + 1) / n; v = [(x0 + L * t, math.cos(a) * .092, .185 + math.sin(a) * .130) for t in (t0, t1) for a in [j / 12 * pi for j in range(13)]]; mesh("awn", v, [(j, j + 1, j + 14, j + 13) for j in range(12)], p["roof"] if i % 2 == 0 else cr).modifiers.new("t", "SOLIDIFY").thickness = .008
        prim("ball", mat("dark", "#2a1c14", 1), (.066, 0, .230), (.010, .150, .150), seg=18); prim("box", w, (.100, 0, .185), (.050, .150, .014)); coat = p["roof2"]; prim("cone", coat, (.100, 0, .235), (.090, .085, .100), r2=.6, seg=16); prim("ball", p["skin"], (.100, 0, .308), (.062,) * 3, seg=14); prim("cone", mat("hatst", "#d9a441", .9, bump=.4), (.100, 0, .342), (.125, .125, .040), seg=22); prim("cyl", mat("hatst", "#d9a441", .9, bump=.4), (.100, 0, .350), (.060, .060, .034), seg=16); stick(dk, (.13, -.03, .24), (.24, -.02, .225), .004, 5)
        prim("cyl", w, (-.150, -.02, .215), (.070, .070, .085), seg=16, bevel=.008); prim("box", mat("pwl", "#cf9d62", .75, bump=.4, scale=30), (-.150, .045, .195), (.060, .055, .055), bevel=.004)
    yaw = -.34
    def all2(): grab(nag, move(.200, 0, 0)); grab(van, move(-.115, 0, 0))
    grab(all2, grow(1.02), turn(yaw), move(-.01, .01, .002))
# ---------- 桥和震坏的路 ----------
def bridge(c, ang):
    p = full(c); L = .80; ca, sa = math.cos(ang), math.sin(ang); st = [mat("bst%d" % i, h, .85, bump=.6, vary=.1) for i, h in enumerate(("#d6cbb4", "#bdb099", "#e6dcc8"))]; rng = random.Random(7); up = lambda u: .040 + .115 * math.cos(u / L * pi) ** .8 if abs(u) < L / 2 else .040
    def f():
        n = 15
        for i in range(n):
            u = (i + .5) / n * L - L / 2; h = up(u); s = (up(u + .02) - up(u - .02)) / .04
            for j in range(3): prim("box", (p["roof"], p["roof2"])[rng.randrange(2)], (u, (j - 1) * .044, h + .016), (L / n * .94, .041, .024), (0, -math.atan(s), 0), bevel=.006)
            for q in (-1, 1): prim("box", rng.choice(st), (u, q * .088, h + .028), (L / n * .96, .036, .072), (0, -math.atan(s), 0), bevel=.007); abs(u) > .15 and prim("box", rng.choice(st), (u, q * .080, h / 2 - .02), (L / n * .98, .044, h + .05), bevel=.005)
        for q in (-1, 1):
            for i in range(9): a = (i + .5) / 9 * pi; prim("box", rng.choice(st), (math.cos(a) * .165, q * .086, -.020 + math.sin(a) * .125), (.036, .050, .058), (0, pi / 2 - a, 0), bevel=.005)
            for s in (-1, 1): prim("box", st[0], (s * .375, q * .090, .075), (.062, .062, .150), bevel=.008); prim("cone", p["roof"], (s * .375, q * .090, .170), (.085, .085, .050), (0, 0, pi / 4), seg=4, smooth=False); prim("ball", mat("lampg", "#ffd27a", .3, emit=3), (s * .375, q * .090, .203), (.030,) * 3, seg=10)
    grab(f, turn(ang))
def rubble():
    rng = random.Random(9); rk = [rock(i + 60, c) for i, c in enumerate(("#a59c8c", "#6f675c", "#c2b8a4"))]; dk = mat("crack", "#1c130e", 1)
    pt = [(-.20, .10), (-.13, .03), (-.05, .06), (.02, -.02), (.10, .01), (.20, -.10)]; [prim("box", dk, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, .040), (math.dist(a, b) + .02, .040 - abs(i - 2) * .008, .016), (0, 0, math.atan2(b[1] - a[1], b[0] - a[0]))) for i, (a, b) in enumerate(zip(pt, pt[1:]))]; [prim("box", dk, (x, y, .040), (.12, .014, .014), (0, 0, r)) for x, y, r in ((-.09, -.04, 1.1), (.07, .07, 1.3), (.0, -.09, 2.0))]
    for i in range(26): x, y = rng.gauss(0, .13), rng.gauss(0, .09); put(rng.choice(rk), x, y, .045, rng.uniform(.025, .085), rng.random() * 6)
    [prim("box", WD(), (x, y, .085), (.20, .030, .022), (.1, .35 * s, r), bevel=.003) for x, y, r, s in ((-.05, -.03, .7, 1), (.07, .05, -.5, -1))]; [prim("box", mat("warn", "#f0b429", .6), (.0, -.13, .10 + 0 * i), (.22, .012, .036), (0, 0, 0), bevel=.003) for i in range(1)]; [prim("box", mat("warnk", "#2a1c14", .7), (-.075 + i * .075, -.137, .10), (.030, .004, .038), (0, .5, 0)) for i in range(3)]; [prim("cyl", DK(), (s * .09, -.128, .055), (.016, .016, .11), seg=8) for s in (-1, 1)]
BOX = {"fishery": (1.24, 1.06, .05, 1.5), "token2": (.64, .60, .06, 1.9), "camel": (.84, 1.00, .26, 1.7), "cavalry": (.70, .90, .30, 2.0), "cart": (1.02, .86, .16, 1.8), "bridge": (1.04, 1.00, .07, 1.5), "rubble": (.70, .58, .05, 1.5), "load": (.60, .60, .14, 1.9)}
def jobs():
    yield "fishery", "fishery", fishery
    for k in (1, 2, 3): yield f"fish{k}", "token2", lambda k=k: fishy(k)
    yield "boot", "load", boot; yield "gcoin", "load", gcoin; yield "tmark", "token2", tmark
    for k in range(4): yield f"load{k}", "load", lambda k=k: good(k)
    for i, a in enumerate(YAW): yield f"camel{i}", "camel", lambda a=a: camel(a)
    for c in COLORS:
        yield f"rider-{c}", "cavalry", lambda c=c: cavalry(c); yield f"cart-{c}", "cart", lambda c=c: cart(c)
        for i, a in enumerate(YAW[:3]): yield f"bridge{i}-{c}", "bridge", lambda c=c, a=a: bridge(c, a)
    yield "rubble", "rubble", rubble
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        try: reset(); f(); k in ("fishery", "load", "token2") or catcher(); w, h, up, q = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * q); print("ok", nm, flush=True)
        except Exception: import traceback; traceback.print_exc(); print("坏了", nm, flush=True)
