"""七座奇观。每座都按四级来造：lv(n) 以后捏的东西算第 n 级，网页里盖到第几级就出现到第几级，每一级的轮廓都不一样。
python3 wonders.py 输出目录 名字…（monument-3 是盖到第 3 级的样子）"""
import sys, os, math, random, numpy as np; from kit import *; from pieces import *; from tiles import blob, rock, fir; from mathutils import Vector
class Level:
    def __init__(s): s.n = 0; s.seen = set()
    def __call__(s, n):
        for o in bpy.context.scene.objects:
            if o.name not in s.seen: s.seen.add(o.name); o["lv"] = s.n
        s.n = n
lv = Level(); PI = math.pi
def pals():
    m = lambda n, c, r=.7, **k: mat(n, c, r, **k)
    return dict(w=m("marble", "#e9dcbd", .6, bump=.22, scale=20, coat=.18), w2=m("marble2", "#d2bd92", .7, bump=.3, scale=22), s=m("sandst", "#d3ae72", .85, bump=.6, scale=24), g=m("graystone", "#a7a095", .9, bump=.8, scale=22), g2=m("graydark", "#7d766d", .9, bump=.8, scale=22), au=m("aurum", "#f0b834", .24, metal=.8), rf=m("terra", "#b84a2a", .7, bump=.5, scale=50), bl=m("bluet", "#2f5f9a", .45, coat=.35), bl2=m("bluet2", "#4a86c8", .5, coat=.3), dk=m("wdark", "#3a2c22", .9), wd=m("vw", "#8a5a33", .85, bump=.5), wt=m("goldw", "#38a8c0", .06, spec=.9, coat=1), red=m("clothr", "#b01a16", .7), gr=m("wgrass", "#8fae4e", .95, bump=.8, scale=50), lf=m("wleaf", "#4f8a3a", .9, bump=.7, scale=40), pv=m("wpave", "#b9a27a", .85, bump=.5, scale=30), fire=m("fire", "#ff9a2e", .4, emit=6), fire2=m("fire2", "#ffd76a", .4, emit=8), br=m("bronze", "#4f8a78", .5, metal=.35, bump=.3))
def isle(p, pave=.0, trees=()):
    """圆岛底座：一圈石沿、草地、中间一片石板"""
    prim("cyl", mat("wbase", "#d9c7a0", .85, bump=.6, scale=24), (0, 0, .02), (1.04, .94, .05), bevel=.014, seg=56); prim("cyl", p["gr"], (0, 0, .035), (.97, .87, .04), seg=56); rng = random.Random(5)
    for i in range(30): a = i / 30 * 2 * PI; prim("box", p["w2"] if i % 2 else p["pv"], (math.cos(a) * .495, math.sin(a) * .447, .050), (.034, .088, .022), (0, 0, a), bevel=.004)
    if pave: prim("cyl", p["pv"], (0, -.02, .050), (pave * 2, pave * 1.8, .014), seg=40)
    for x, y, s in trees: tree(p, x, y, s)
def tree(p, x, y, s=1): prim("cyl", p["wd"], (x, y, .08), (.018 * s, .018 * s, .07), seg=8); [prim("ico", p["lf"], (x + math.cos(i * 2.1) * .016 * s, y + math.sin(i * 2.1) * .014 * s, .115 + .030 * s * i), (.080 * s - i * .014 * s,) * 3, seg=2) for i in range(3)]
def cypress(p, x, y, h=.2): prim("cyl", p["wd"], (x, y, .06), (.014, .014, .04), seg=6); o = prim("ico", p["lf"], (x, y, .07 + h / 2), (.055, .052, h), seg=3)
def steps(m, x, y, z, w, d, n, rise, run, side=1):
    for i in range(n): prim("box", m[i % len(m)], (x, y - side * i * run / 2, z + (n - 1 - i) * rise + rise / 2), (w + i * run * .6, d + i * run, rise), bevel=.003)
def pillar(p, x, y, z, h, r=.022, m=None, cap=True, flute=0):
    m = m or p["w"]; prim("cyl", m, (x, y, z + h / 2), (r * 2, r * 2, h), seg=14)
    if flute: [prim("cyl", p["w2"], (x + math.cos(i / flute * 6.283) * r * .96, y + math.sin(i / flute * 6.283) * r * .96, z + h / 2), (r * .22, r * .22, h * .94), seg=6) for i in range(flute)]
    if cap: prim("box", m, (x, y, z + h - .006), (r * 3.1, r * 3.1, .014), bevel=.003); prim("cyl", m, (x, y, z + h - .022), (r * 2.6, r * 2.6, .014), seg=14); prim("box", m, (x, y, z + .007), (r * 3.1, r * 3.1, .014), bevel=.003)
def arch(m, x, y, z, w, h, t, ow, oh, rz=0, K=10):
    """中间开一个拱门的墙"""
    pts = [(-w / 2, 0), (-ow / 2, 0)] + [(-math.cos(i / K * PI) * ow / 2, oh - ow / 2 + math.sin(i / K * PI) * ow / 2) for i in range(K + 1)] + [(ow / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]; n = len(pts); c, s = math.cos(rz), math.sin(rz); v = [(x + a * c - b * s, y + a * s + b * c, z + e) for b in (-t / 2, t / 2) for a, e in pts]
    mesh("arch", v, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], m, False)
    for i in range(K): a = (i + .5) / K * PI; q = -math.cos(a) * (ow / 2 + .010); e = oh - ow / 2 + math.sin(a) * (ow / 2 + .010); prim("box", m, (x + q * c + (t / 2 + .003) * s, y + q * s - (t / 2 + .003) * c, z + e), (.020, .010, ow * PI / 2 / K * .92), (0, a - PI / 2 + PI / 2, rz), bevel=.002)
def brazier(p, x, y, z, s=1): prim("cone", p["br"], (x, y, z + .018 * s), (.030 * s, .030 * s, .04 * s), seg=10, r2=2.0); prim("cone", p["fire"], (x, y, z + .064 * s), (.050 * s, .050 * s, .075 * s), seg=9); prim("cone", p["fire2"], (x, y - .008 * s, z + .056 * s), (.030 * s, .030 * s, .05 * s), seg=8)
def pole(p, x, y, z, h, c, w=.10, d=.05):
    q = dict(p, beam=p["wd"], cloth=c); flag(x, y, z, h, q, w, d)
def angel(p, x, y, z, s=1):
    """金色的胜利女神：长袍、展开的翅膀、高举火炬"""
    a = p["au"]; P = lambda u, v, e: (x + u * s, y + v * s, z + e * s); prim("cone", a, P(0, 0, .09), (.115 * s, .10 * s, .18 * s), seg=18, r2=.46); [prim("cyl", a, P(math.cos(i * .785) * .040, math.sin(i * .785) * .034, .08), (.014 * s, .014 * s, .16 * s), (math.sin(i * .785) * .16, -math.cos(i * .785) * .16, 0), seg=6) for i in range(8)]; prim("ball", a, P(0, 0, .205), (.070 * s, .056 * s, .085 * s), seg=14); prim("ball", a, P(0, -.004, .272), (.046 * s, .046 * s, .052 * s), seg=14); prim("torus", a, P(0, 0, .292), (.050 * s, .050 * s, .05 * s), r2=.12)
    prim("cyl", a, P(.056, -.012, .27), (.018 * s, .018 * s, .13 * s), (0, .42, 0), seg=8); prim("cyl", a, P(.090, -.014, .355), (.014 * s, .014 * s, .07 * s), seg=8); prim("cyl", a, P(-.048, -.030, .20), (.017 * s, .017 * s, .10 * s), (.6, -.5, 0), seg=8); prim("torus", mat("laurel", "#7fa848", .6), P(-.070, -.062, .175), (.060 * s, .060 * s, .06 * s), (1.2, 0, 0), r2=.13); prim("ball", p["fire2"], P(.090, -.014, .408), (.036 * s, .036 * s, .054 * s), seg=10)
    for k in (-1, 1):
        for i in range(7): t = i / 6; L = .13 + .10 * math.sin((1 - t) * 2.2); an = .35 + t * 1.45; prim("box", a, P(k * (.030 + math.sin(an) * L * .55), .030 + i * .002, .215 + math.cos(an) * L * .55), (.030 * s, .008 * s, L * s), (0, k * an, 0), bevel=.003)
def lion(p, x, y, z, k, m): prim("box", p["w"], (x, y, z + .02), (.062, .13, .04), bevel=.004); prim("ball", m, (x, y + .008, z + .066), (.045, .10, .05), seg=14); prim("ball", m, (x, y - .036, z + .090), (.052, .044, .054), seg=14); prim("ball", m, (x, y - .056, z + .086), (.026, .026, .024), seg=10); [prim("cyl", m, (x + e * .014, y - .058, z + .047), (.014, .045, .014), seg=8) for e in (-1, 1)]
def para(x0, y0, x1, y1, z, p, n, m=None):
    """矮矮一排垛口，底边在 z"""
    m = m or p["w2"]; dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy); a = math.atan2(dy, dx); prim("box", m, ((x0 + x1) / 2, (y0 + y1) / 2, z + .014), (L, .026, .028), (0, 0, a), bevel=.003); [prim("box", m, (x0 + dx * (i + .5) / n, y0 + dy * (i + .5) / n, z + .040), (L / n * .56, .030, .030), (0, 0, a), bevel=.003) for i in range(n)]
def turret(p, x, y, r, z0, z1, q, wins=2):
    prim("cyl", p["g"], (x, y, z0 + .03), (r * 2.3, r * 2.3, .06), bevel=.006, seg=24); prim("cyl", p["w"], (x, y, (z0 + z1) / 2), (r * 2, r * 2, z1 - z0), seg=28); prim("cyl", p["w2"], (x, y, z1 - .010), (r * 2.42, r * 2.42, .028), bevel=.004, seg=28); [prim("box", p["w2"], (x + math.cos(i / 10 * 6.283) * r * 1.06, y + math.sin(i / 10 * 6.283) * r * 1.06, z1 - .034), (.022, .016, .026), (0, 0, i / 10 * 6.283)) for i in range(10)]; [window(x, y - r - .002, z0 + (z1 - z0) * (.40 + .30 * i), q, .030, .050, False) for i in range(wins)]
    [prim("box", p["w2"], (x + math.cos(i / 8 * 6.283) * r * 1.04, y + math.sin(i / 8 * 6.283) * r * 1.04, z1 + .018), (.026, r * .5, .034), (0, 0, i / 8 * 6.283), bevel=.003) for i in range(8)]
# ---------- 纪念碑 ----------
def monument(p):
    isle(p, .40); [cypress(p, x, y, .17) for x, y in ((-.40, .12), (.40, .12), (-.30, .30), (.30, .30))]; lv(1)
    for i in range(4): prim("box", (p["w2"], p["w"])[i % 2], (0, .01, .062 + i * .026), (.66 - i * .055, .60 - i * .055, .026), bevel=.004)
    prim("box", p["w"], (0, .01, .185), (.44, .38, .06), bevel=.006); prim("box", p["au"], (0, .01, .212), (.452, .392, .010), bevel=.002); [prim("box", p["w2"], (0, -.30 + i * .022, .056 + i * .022), (.16, .05, .022), bevel=.002) for i in range(6)]
    for x in (-.27, .27): lion(p, x, -.235, .088, 1, p["au"])
    for i in range(7): prim("ball", p["au"], (-.17 + i * .057, -.186, .184), (.022, .010, .030), seg=10) if abs(i - 3) > .5 else prim("box", p["br"], (0, -.186, .184), (.06, .010, .034), bevel=.003)
    lv(2)
    for k in range(4): a = k * PI / 2; arch(p["w"], math.sin(a) * .135, .01 - math.cos(a) * .135, .215, .30, .235, .04, .135, .185, a)
    prim("box", p["dk"], (0, .01, .30), (.20, .20, .16)); prim("box", p["fire"], (0, .01, .24), (.09, .09, .03)); [pillar(p, sx * .165, .01 + sy * .165, .215, .235, .022, flute=8) for sx in (-1, 1) for sy in (-1, 1)]; [pillar(p, sx * .093, .01 - .172, .215, .235, .014) for sx in (-1, 1)]
    prim("box", p["w"], (0, .01, .462), (.41, .41, .028), bevel=.004); prim("box", p["w2"], (0, .01, .487), (.37, .37, .026), bevel=.004); prim("box", p["au"], (0, .01, .474), (.418, .418, .008)); [prim("box", p["w2"], (-.18 + i * .04, -.196, .444), (.018, .014, .014)) for i in range(10)]; [prim("cone", p["au"], (sx * .165, .01 + sy * .165, .535), (.040, .040, .075), seg=8) for sx in (-1, 1) for sy in (-1, 1)]
    lv(3)
    prim("box", p["w"], (0, .01, .520), (.20, .20, .045), bevel=.005); prim("torus", p["w2"], (0, .01, .552), (.165, .165, .20), r2=.12); prim("cone", p["w"], (0, .01, .75), (.148, .148, .40), seg=28, r2=.86); prim("torus", p["au"], (0, .01, .575), (.158, .158, .12), r2=.05); n = 96
    for i in range(n):   # 盘着柱子往上走的金色浮雕带
        t = i / (n - 1); a = t * 6.283 * 4.5; r = .0745 - .0105 * t; h = .575 + t * .345; prim("box", p["au"] if i % 4 else p["br"], (math.cos(a) * r, .01 + math.sin(a) * r, h), (.010, .0245, .026 if i % 4 else .040), (.06, 0, a), bevel=.002)
    prim("cone", p["w"], (0, .01, .965), (.135, .135, .035), seg=24, r2=1.45); prim("box", p["w"], (0, .01, .990), (.172, .172, .018), bevel=.004); prim("box", p["au"], (0, .01, .978), (.178, .178, .008)); [prim("ball", p["au"], (sx * .076, .01 + sy * .076, .962), (.032, .032, .040), seg=10) for sx in (-1, 1) for sy in (-1, 1)]
    lv(4)
    prim("cyl", p["w"], (0, .01, 1.012), (.12, .12, .03), seg=20); prim("ball", p["bl"], (0, .01, 1.05), (.085, .085, .070), seg=18); angel(p, 0, .01, 1.070, .92); [brazier(p, x, y, .115, 1.15) for x, y in ((-.27, .22), (.27, .22))]; [pole(p, x, -.335, .055, .36, p["red"], .11, .16) for x in (-.36, .33)]; [prim("box", p["red"], (s * .093, -.196, .37), (.032, .006, .11)) for s in (-1, 1)]
# ---------- 城堡 ----------
def castle(p):
    q = full("blue"); q.update(raw=p["wd"], wall2=p["w"], wall3=p["w2"], roof=p["bl"], roof2=p["bl2"], stone=p["g"], trim2=p["au"]); isle(p, 0, ((-.42, -.12, .9), (.43, .02, .8), (.41, -.16, .7))); prim("cyl", p["wt"], (0, .0, .052), (.80, .70, .012), seg=48); prim("cyl", p["g2"], (0, .015, .06), (.68, .58, .05), bevel=.01, seg=40); lv(1)
    prim("box", p["g"], (0, .02, .13), (.56, .46, .14), bevel=.012); [prim("box", p["w2"], (0, .02, .205), (.575, .475, .016), bevel=.003)]; para(-.27, -.205, .27, -.205, .213, p, 11); para(-.275, -.21, -.275, .24, .213, p, 9); para(.275, -.21, .275, .24, .213, p, 9)
    prim("box", p["w2"], (0, -.225, .165), (.17, .06, .22), bevel=.006); prim("box", p["dk"], (0, -.257, .135), (.10, .010, .14)); [prim("box", p["wd"], (-.036 + i * .018, -.263, .13), (.006, .006, .13)) for i in range(5)]; [prim("box", p["wd"], (0, -.263, .09 + i * .03), (.09, .006, .006)) for i in range(4)]; prim("box", p["wd"], (0, -.335, .068), (.11, .16, .014), (.06, 0, 0), bevel=.003); [prim("cyl", p["dk"], (s * .052, -.31, .13), (.006, .006, .17), (.95, 0, 0), seg=6) for s in (-1, 1)]; para(-.08, -.243, .08, -.243, .275, p, 4)
    lv(2); S = ((-.28, -.19, .30, .20), (.28, -.19, .30, .20), (-.28, .22, .40, .21), (.28, .22, .40, .21))
    for x, y, h, c in S: turret(p, x, y, .074, .06, .07 + h, q)
    lv(3)
    prim("box", p["w"], (0, .07, .36), (.34, .30, .34), bevel=.008); [prim("box", p["w2"], (sx * .165, .07 + sy * .145, .36), (.034, .034, .35), bevel=.004) for sx in (-1, 1) for sy in (-1, 1)]; [window(x, -.082, z, q, .042, .070, False) for x in (-.10, 0, .10) for z in (.30, .42)]; prim("box", p["w2"], (0, .07, .535), (.37, .33, .022), bevel=.004); para(-.17, -.080, .17, -.080, .546, p, 8); para(-.172, -.08, -.172, .22, .546, p, 7); para(.172, -.08, .172, .22, .546, p, 7); turret(p, 0, .10, .100, .54, .84, q, 2); prim("ball", p["au"], (0, -.092, .505), (.055, .014, .055), seg=16)
    lv(4)
    def spire(x, y, r, z, h):
        n = 7
        for i in range(n): t = i / n; R = r * (1 - t) * 1.0; prim("cone", p["bl"] if i % 2 else p["bl2"], (x, y, z + t * h + h / n / 2), (R * 2 + .012, R * 2 + .012, h / n * 1.12), seg=22, r2=(1 - (i + 1) / n) / (1 - t) if i < n - 1 else 0)
        prim("cyl", p["au"], (x, y, z + h + .015), (.008, .008, .05), seg=6); prim("ball", p["au"], (x, y, z + h + .006), (.022,) * 3, seg=10)
    for x, y, h, c in S: spire(x, y, .092, .085 + h, c + .04); pole(p, x, y, .10 + h + c, .11, p["red"], .075, .038)
    spire(0, .10, .122, .855, .30); pole(p, 0, .10, 1.13, .16, p["red"], .12, .06); [prim("box", p["red"], (x, -.257, .24), (.036, .006, .10)) for x in (-.066, .066)]; [brazier(p, s * .11, -.30, .085, .7) for s in (-1, 1)]
# ---------- 大桥 ----------
def bridge(p):
    isle(p); prim("cyl", p["wt"], (0, 0, .056), (.94, .84, .02), seg=56); [prim("torus", mat("foamw", "#e6fbfb", .4), (x, 0, .066), (.20, .32, .10), r2=.035) for x in (-.19, .19)]; [put(rock(i % 3, "#8a857c"), math.cos(a) * .44, math.sin(a) * .39, .05, .10, i) for i, a in enumerate((.9, 1.2, 2.1, 2.3, 4.0, 4.2, 5.2))]; lv(1)
    for x in (-.19, .19): prim("box", p["g"], (x, 0, .13), (.12, .28, .17), bevel=.014); prim("cone", p["g"], (x, -.165, .12), (.12, .10, .14), (0, 0, PI / 4), seg=4, r2=.85, smooth=False); prim("box", p["w2"], (x, 0, .222), (.135, .30, .020), bevel=.004)
    for s in (-1, 1): prim("box", p["g"], (s * .455, 0, .14), (.09, .26, .20), bevel=.012); [prim("box", p["w2"], (s * .455, y, .255), (.10, .035, .05), bevel=.004) for y in (-.115, .115)]
    lv(2)
    for x in (-.19, .19):
        for y in (-.10, .10): prim("box", p["w"], (x, y, .50), (.060, .052, .56), bevel=.006); [prim("box", p["w2"], (x, y, z), (.074, .066, .016), bevel=.003) for z in (.36, .52, .66, .775)]; [prim("box", p["dk"], (x, y - .027, z), (.018, .006, .05)) for z in (.44, .59, .72)]
        arch(p["w"], x, 0, .60, .16, .12, .042, .105, .085, PI / 2); prim("box", p["w2"], (x, 0, .73), (.055, .20, .018), bevel=.003)
    lv(3); D = lambda x: .285 + .045 * math.cos(x / .5 * PI / 2)
    for i in range(20): x = -.475 + i * .05; prim("box", (p["w2"], p["pv"])[i % 2], (x, 0, D(x)), (.052, .185, .030), (0, math.atan((D(x + .01) - D(x - .01)) / -.02), 0), bevel=.002); [prim("box", p["s"], (x, y, D(x) + .030), (.050, .016, .034), bevel=.002) for y in (-.090, .090)]; i % 3 == 0 and [prim("box", p["w"], (x, y, D(x) + .045), (.022, .024, .055), bevel=.003) for y in (-.090, .090)]
    for k in (-1, 0, 1): arch(p["g"], k * .30 if k else 0, 0, .06, .26 if k else .30, D(k * .3) - .075, .15, .18 if k else .22, D(k * .3) - .11)
    lv(4)
    for y in (-.10, .10):
        for a, b, za, zb in ((-.19, .19, .78, .78), (-.49, -.19, .33, .78), (.19, .49, .78, .33)):
            P = [Vector((a + (b - a) * t, y, za + (zb - za) * t - math.sin(t * PI) * (.33 if za == zb else .06))) for t in np.linspace(0, 1, 15)]
            for i in range(14): d = P[i + 1] - P[i]; prim("cyl", p["au"], (P[i] + P[i + 1]) / 2, (.016, .016, d.length * 1.05), d.to_track_quat("Z", "Y").to_euler(), seg=8); e = D(P[i].x) + .03; P[i].z > e + .02 and prim("cyl", p["au"], (P[i].x, y, (P[i].z + e) / 2), (.0065, .0065, P[i].z - e), seg=5)
        for x in (-.19, .19): prim("cone", p["bl"], (x, y, .835), (.092, .084, .11), (0, 0, PI / 4), seg=4, smooth=False); prim("ball", p["au"], (x, y, .895), (.026,) * 3, seg=10); pole(p, x, y, .89, .13, p["red"], .085, .045)
    for x in (-.32, 0, .32): [(prim("cyl", p["dk"], (x, y, D(x) + .085), (.008, .008, .08), seg=6), prim("ball", mat("lampw", "#ffd98a", .3, emit=4), (x, y, D(x) + .130), (.026,) * 3, seg=10)) for y in (-.090, .090)]
    sail_boat(p, .02, -.31, .7)
def sail_boat(p, x, y, s): o = prim("ball", p["wd"], (x, y, .070), (.16 * s, .062 * s, .05 * s), seg=16); prim("cyl", p["wd"], (x, y, .13 * s + .06), (.008, .008, .20 * s), seg=6); mesh("sail", [(x + .006, y, .09), (x + .085 * s, y - .02, .095), (x + .006, y, .06 + .22 * s)], [(0, 1, 2)], p["w"]); mesh("sail", [(x - .006, y, .09), (x - .055 * s, y - .02, .095), (x - .006, y, .06 + .19 * s)], [(0, 1, 2)], p["red"])
# ---------- 长城 ----------
def wall(p):
    isle(p); q = full("red"); q.update(roof=p["rf"], roof2=mat("terra2", "#cf6236", .7), trim2=p["s"], stone=p["g"]); m = mat("hillg", "#86a748", .95, bump=.8, scale=40)
    hz = lambda x, y: .05 + .24 * math.exp(-((x + .20) ** 2 / .035 + (y - .17) ** 2 / .040)) + .32 * math.exp(-((x - .16) ** 2 / .040 + (y - .15) ** 2 / .045)) + .05 * fbm(x * 5 + 3, y * 5 + 9, 3)
    N = 46; V = []; F = []; ok = {}
    for i in range(N + 1):
        for j in range(N + 1):
            x = (i / N - .5) * .94; y = (j / N - .5) * .84; e = sm(1.0, .72, math.hypot(x / .47, y / .42)); ok[i, j] = len(V); V.append((x, y, .045 + (hz(x, y) - .045) * float(e)))
    for i in range(N):
        for j in range(N):
            if math.hypot(((i + .5) / N - .5) * .94 / .47, ((j + .5) / N - .5) * .84 / .42) < 1: F.append((ok[i, j], ok[i + 1, j], ok[i + 1, j + 1], ok[i, j + 1]))
    mesh("hill", V, F, m); G = lambda x, y: .045 + (hz(x, y) - .045) * float(sm(1.0, .72, math.hypot(x / .47, y / .42)))
    [put(fir(i % 3), x, y, G(x, y) - .01, .26, i) for i, (x, y) in enumerate(((-.38, .12), (-.33, .24), (.0, .32), (.36, .18), (.40, .02), (.06, -.06), (-.05, -.14), (.30, -.10)))]; [put(rock(i % 3, "#9a948a"), x, y, G(x, y), .09, i) for i, (x, y) in enumerate(((-.12, .30), (.30, .28), (-.42, .0), (.24, .0), (-.20, -.30), (.16, -.33)))]
    C = [Vector(c) for c in ((-.42, -.14), (-.36, .02), (-.20, .14), (-.05, .06), (.04, .10), (.17, .14), (.24, .0), (.12, -.12), (.18, -.24), (.32, -.26))]
    def at(t): t = max(0, min(.9999, t)) * (len(C) - 1); i = int(t); u = t - i; a, b, c, d = C[max(0, i - 1)], C[i], C[i + 1], C[min(len(C) - 1, i + 2)]; return .5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
    def seg(t0, t1, n):
        for j in range(n):
            a, b = at(t0 + (t1 - t0) * j / n), at(t0 + (t1 - t0) * (j + 1) / n); c = (a + b) / 2; d = b - a; an = math.atan2(d.y, d.x); z = G(c.x, c.y) + .135; prim("box", p["s"], (c.x, c.y, z - .13), (d.length * 1.14, .078, .26), (0, 0, an), bevel=.003); prim("box", p["pv"], (c.x, c.y, z + .003), (d.length * 1.12, .058, .010), (0, 0, an)); [prim("box", p["w2"], (c.x - math.sin(an) * s * .035, c.y + math.cos(an) * s * .035, z + .016), (d.length * .62, .014, .032), (0, 0, an), bevel=.002) for s in (-1, 1)]
    def fort(t, w, h):
        c = at(t); g = G(c.x, c.y); prim("box", p["g"], (c.x, c.y, g + h / 2 - .03), (w, w, h + .06), bevel=.008); prim("box", p["w2"], (c.x, c.y, g + h), (w + .022, w + .022, .018), bevel=.003); [prim("box", p["s"], (c.x + sx * (w / 2 - .005), c.y + sy * (w / 2 - .005), g + h + .026), (.030, .030, .036), bevel=.003) for sx in (-1, 0, 1) for sy in (-1, 0, 1) if sx or sy]; [prim("box", p["dk"], (c.x + x, c.y - w / 2 - .003, g + h * .62), (.020, .008, .042)) for x in (-w * .24, w * .24)]; return c.x, c.y, g + h
    lv(1); T = [fort(0, .125, .23), fort(1, .125, .23)]; seg(.02, .24, 6)
    lv(2); seg(.24, .50, 7); T += [fort(.235, .14, .25)]
    lv(3); seg(.50, .98, 13); T += [fort(.555, .16, .29), fort(.78, .125, .24)]
    lv(4)
    for i, (x, y, z) in enumerate(T):
        w = .09 if i < 2 or i == 4 else .11; prim("box", p["w"], (x, y, z + .045), (w, w, .08), bevel=.004); prim("box", p["dk"], (x, y - w / 2 - .002, z + .042), (.026, .006, .05)); tiled(x, y, z + .085, w, w, .085, q, 0, rows=4, over=.026)
        if i in (3, 2): pole(p, x + .03, y, z + .16, .17, p["red"], .11, .06)
    for t in (.12, .40, .66, .90): c = at(t); brazier(p, c.x, c.y, G(c.x, c.y) + .135, .75)
# ---------- 剧院 ----------
def theater(p):
    isle(p, 0, ((-.41, -.24, .8), (.42, -.22, .8))); lv(1)
    prim("cyl", p["g"], (0, .0, .065), (.88, .78, .035), bevel=.006, seg=48); prim("cyl", mat("orch", "#e7c27a", .8, bump=.3), (0, -.08, .090), (.27, .25, .014), seg=36); [prim("torus", p["rf"], (0, -.08, .098), (r, r * .93, .04), r2=.018) for r in (.11, .20)]; prim("box", p["w2"], (0, -.275, .105), (.60, .16, .06), bevel=.005); prim("box", p["wd"], (0, -.265, .137), (.52, .12, .008)); [prim("box", p["w2"], (0, -.365 - i * .022, .10 - i * .016), (.20, .03, .02)) for i in range(3)]
    lv(2); n = 7
    for i in range(n):
        R = .405 - i * .040; z = .335 - i * .034; v = []; f = []; K = 34
        for j in range(K + 1): a = j / K * PI * 1.10 - .05 * PI; v += [(math.cos(a) * R, math.sin(a) * R * .92 - .08, z), (math.cos(a) * (R - .043), math.sin(a) * (R - .043) * .92 - .08, z), (math.cos(a) * R, math.sin(a) * R * .92 - .08, .07), (math.cos(a) * (R - .043), math.sin(a) * (R - .043) * .92 - .08, .07)]
        for j in range(K): q = j * 4; f += [(q, q + 1, q + 5, q + 4), (q + 1, q + 3, q + 7, q + 5), (q, q + 4, q + 6, q + 2)]
        f += [(0, 2, 3, 1), (K * 4, K * 4 + 1, K * 4 + 3, K * 4 + 2)]; mesh("seat", v, f, p["w"] if i % 2 == 0 else p["s"], False)
    for a in (.55, 1.12, PI / 2, PI - 1.12, PI - .55): [prim("box", p["pv"], (math.cos(a) * (.385 - i * .040), math.sin(a) * (.385 - i * .040) * .92 - .08, .345 - i * .034), (.044, .030, .012), (0, 0, a)) for i in range(n)]
    lv(3); M = 15
    for i in range(M):
        a = i / (M - 1) * PI * 1.06 - .03 * PI; x, y = math.cos(a) * .435, math.sin(a) * .40 - .08; rz = a - PI / 2; arch(p["w"], x, y, .075, .104, .215, .036, .060, .165, rz); prim("box", p["w2"], (x, y, .300), (.110, .052, .020), (0, 0, rz), bevel=.003); arch(p["w"], x, y, .310, .104, .150, .034, .058, .115, rz); prim("box", p["w2"], (x, y, .468), (.112, .056, .020), (0, 0, rz), bevel=.003); b = a + PI * 1.06 / (M - 1) / 2; i < M - 1 and [prim("cyl", p["w"], (math.cos(b) * .460, math.sin(b) * .424 - .08, z), (.022, .022, h), seg=10) for z, h in ((.185, .21), (.385, .14))]
    lv(4)
    prim("box", p["w2"], (0, -.300, .22), (.54, .050, .17), bevel=.004); [prim("box", p["red"], (x, -.270, .20), (.070, .010, .13)) for x in (-.17, 0, .17)]; [pillar(p, x, -.262, .140, .165, .015) for x in np.linspace(-.25, .25, 7)]; prim("box", p["w"], (0, -.285, .318), (.58, .095, .024), bevel=.003); [pillar(p, x, -.275, .330, .110, .012) for x in np.linspace(-.17, .17, 5)]; prim("box", p["w"], (0, -.290, .450), (.42, .080, .020), bevel=.003); gwall(0, -.290, .458, .42, .080, .075, p["w"], 1); prim("ball", p["au"], (0, -.334, .485), (.05, .012, .05), seg=14); [prim("ball", p["au"], (x, -.285, .355), (.045,) * 3, seg=12) for x in (-.255, .255)]
    for i in range(0, M, 2): a = i / (M - 1) * PI * 1.06 - .03 * PI; pole(p, math.cos(a) * .435, math.sin(a) * .40 - .08, .475, .14, (p["red"], p["bl2"], p["au"])[i // 2 % 3], .075, .045)
    prim("box", p["s"], (0, -.330, .215), (.56, .016, .19), bevel=.003); [arch(p["w"], x, -.342, .118, .135, .175, .020, .080, .150) for x in (-.21, -.07, .07, .21)]; [prim("box", p["red"], (x, -.340, .195), (.078, .006, .150)) for x in (-.21, .21)]; [prim("box", p["dk"], (x, -.341, .185), (.078, .006, .13)) for x in (-.07, .07)]; [pillar(p, x, -.362, .116, .185, .015, flute=6) for x in (-.28, -.14, 0, .14, .28)]; prim("box", p["au"], (0, -.342, .300), (.585, .034, .008))
# ---------- 大灯塔 ----------
def light(p):
    isle(p); q = full("blue"); q.update(wall2=p["w"], wall3=p["w2"], stone=p["g"])
    for i in range(16): a = i / 16 * 2 * PI + .1; abs(a - 4.71) > .35 and put(rock(i % 3, ("#7f7a74", "#938d85")[i % 2]), math.cos(a) * .39, math.sin(a) * .345, .04, .13 + .05 * (i * .618 % 1), i)
    lv(1)
    prim("box", p["g"], (0, .02, .13), (.50, .44, .17), bevel=.014); prim("box", p["w2"], (0, .02, .220), (.525, .465, .020), bevel=.004); para(-.245, -.198, .245, -.198, .228, p, 10); para(-.247, -.20, -.247, .24, .228, p, 9); para(.247, -.20, .247, .24, .228, p, 9); arch(p["w2"], 0, -.212, .055, .14, .155, .040, .075, .12); prim("box", p["dk"], (0, -.200, .11), (.075, .02, .11)); [prim("box", p["w2"], (0, -.265 - i * .028, .070 - i * .012), (.14 + i * .02, .035, .02), bevel=.002) for i in range(3)]; [prim("box", p["dk"], (x, -.203, .14), (.028, .008, .040)) for x in (-.16, .16)]; [brazier(p, x, -.255, .055, .8) for x in (-.12, .12)]
    lv(2)
    prim("cone", p["s"], (0, .02, .41), (.42, .42, .37), (0, 0, PI / 4), seg=4, r2=.86, smooth=False); [prim("box", p["w2"], (sx * .137, .02 + sy * .137, .41), (.030, .030, .38), bevel=.004) for sx in (-1, 1) for sy in (-1, 1)]; [prim("box", p["w2"], (0, .02, z), (w, w, .016), bevel=.003) for z, w in ((.33, .305), (.46, .29))]; [prim("box", p["dk"], (x, -.127 + (z - .28) * .055, z), (.032, .016, .058)) for z in (.275, .395, .53) for x in (-.055, .055)]; prim("box", p["w"], (0, .02, .605), (.32, .32, .024), bevel=.004); para(-.145, -.128, .145, -.128, .615, p, 7); para(-.148, -.12, -.148, .16, .615, p, 7); para(.148, -.12, .148, .16, .615, p, 7); [prim("cone", p["br"], (sx * .145, .02 + sy * .145, .665), (.028, .028, .09), seg=8) for sx in (-1, 1) for sy in (-1, 1)]
    lv(3)
    prim("cone", p["w"], (0, .02, .745), (.235, .235, .26), (0, 0, PI / 8), seg=8, r2=.84, smooth=False); [prim("box", p["w2"], (math.cos(i * PI / 4 + PI / 8) * .108, .02 + math.sin(i * PI / 4 + PI / 8) * .108, .745), (.018, .018, .26), (0, 0, i * PI / 4 + PI / 8), bevel=.002) for i in range(8)]; [prim("box", p["dk"], (math.cos(a) * .101, .02 + math.sin(a) * .101, .76), (.010, .030, .075), (0, 0, a)) for a in (-PI / 2, -PI / 4, -PI * .75)]; prim("cyl", p["w2"], (0, .02, .882), (.29, .29, .022), seg=32); [prim("cyl", p["au"], (math.cos(i / 20 * 6.283) * .136, .02 + math.sin(i / 20 * 6.283) * .136, .912), (.008, .008, .045), seg=6) for i in range(20)]; prim("torus", p["au"], (0, .02, .934), (.272, .272, .10), r2=.018)
    lv(4)
    [pillar(p, math.cos(a) * .088, .02 + math.sin(a) * .088, .893, .135, .012) for a in np.linspace(0, 2 * PI, 9)[:-1]]; prim("ball", mat("lamp", "#ffcf5a", .3, emit=7), (0, .02, .965), (.112,) * 3, seg=18); prim("cyl", p["w"], (0, .02, 1.038), (.225, .225, .022), seg=28); prim("ball", p["bl"], (0, .02, 1.050), (.200, .200, .160), seg=28); [prim("torus", p["au"], (0, .02, 1.050), (.201, .201, .161), (PI / 2, 0, i * PI / 4), r2=.012) for i in range(4)]; prim("ball", p["au"], (0, .02, 1.135), (.034,) * 3, seg=12); prim("cone", p["au"], (0, .02, 1.175), (.022, .022, .07), seg=8); [pole(p, x, .02 - .17, .225, .24, p["red"], .09, .05) for x in (-.235, .235)]; sail_boat(p, .40, -.15, .5)
# ---------- 大图书馆 ----------
def book(p, x, y, z, s):
    """摊开的大石书"""
    prim("box", p["w2"], (x, y, z + .02 * s), (.20 * s, .11 * s, .045 * s), bevel=.004)
    for k in (-1, 1): prim("box", p["br"], (x + k * .050 * s, y - .005, z + .070 * s), (.105 * s, .10 * s, .012 * s), (.35, -k * .20, 0), bevel=.002); prim("box", p["w"], (x + k * .048 * s, y - .009, z + .082 * s), (.092 * s, .088 * s, .014 * s), (.35, -k * .20, 0), bevel=.003); [prim("box", p["au"], (x + k * .048 * s, y - .018 + (i - 1.5) * .017 * s, z + (.092 + (i - 1.5) * .0062) * s), (.066 * s, .005 * s, .004 * s), (.35, -k * .20, 0)) for i in range(4)]
def library(p):
    isle(p, 0, ((-.43, .10, .8), (.44, .10, .8))); [cypress(p, x, y, .19) for x, y in ((-.44, -.08), (.44, -.08), (-.33, .33), (.33, .33))]; lv(1)
    for i in range(4): prim("box", (p["w2"], p["w"])[i % 2], (0, -.005 - i * .006, .068 + (3 - i) * .024), (.70 + i * .045, .50 + i * .050, .024), bevel=.003)
    [prim("box", p["w2"], (s * .30, -.275, .125), (.10, .085, .10), bevel=.004) for s in (-1, 1)]; [lion(p, s * .30, -.275, .172, 1, p["au"]) for s in (-1, 1)]; book(p, 0, -.355, .055, .85)
    lv(2)
    prim("box", p["s"], (0, .06, .31), (.58, .32, .31), bevel=.006); [pillar(p, x, -.185, .150, .315, .023, flute=8) for x in np.linspace(-.29, .29, 7)]; [pillar(p, s * .325, y, .150, .315, .020) for s in (-1, 1) for y in (-.08, .03, .14, .23)]; prim("box", p["dk"], (0, -.103, .265), (.11, .012, .23)); prim("box", p["au"], (0, -.106, .385), (.13, .012, .012)); [prim("box", mat("winw", "#ffd98a", .4, emit=1.2), (x, -.102, .33), (.045, .010, .10)) for x in (-.20, -.105, .105, .20)]
    lv(3)
    prim("box", p["w"], (0, .03, .480), (.72, .49, .032), bevel=.004); prim("box", p["au"], (0, -.217, .480), (.70, .006, .010)); gwall(0, .03, .496, .70, .47, .125, p["w"], 1); prim("box", p["w2"], (0, -.206, .545), (.40, .010, .050)); [prim("ball", p["au"], (x, -.214, .535 + .030 * (1 - abs(x) / .2)), (.036, .014, .060 - abs(x) * .12), seg=10) for x in (-.16, -.10, -.045, .045, .10, .16)]; prim("ball", p["au"], (0, -.214, .560), (.060, .016, .075), seg=14)
    for k in (-1, 1): a = math.atan2(.125, .35); S = math.hypot(.125, .35); [prim("box", p["rf"], (k * (S * (r + .5) / 7) * math.cos(a), .03 - .225 + c * .0375, .496 + .125 - S * (r + .5) / 7 * math.sin(a) + .010), (S / 7 * 1.15, .034, .012), (0, k * (a - .08), 0), bevel=.003) for r in range(7) for c in range(13)]
    prim("box", p["w2"], (0, .03, .628), (.03, .49, .022), bevel=.004); [prim("cone", p["au"], (x, -.205, z), (.034, .034, .06), seg=8) for x, z in ((0, .665), (-.35, .515), (.35, .515))]
    lv(4)
    prim("cyl", p["w2"], (0, .07, .62), (.36, .36, .08), seg=32); prim("cyl", p["s"], (0, .07, .70), (.29, .29, .14), seg=32); [pillar(p, math.cos(a) * .160, .07 + math.sin(a) * .160, .655, .135, .012) for a in np.linspace(0, 2 * PI, 15)[:-1]]; prim("cyl", p["w"], (0, .07, .798), (.375, .375, .022), seg=36); prim("ball", p["bl"], (0, .07, .805), (.330, .330, .320), seg=36); [prim("torus", p["au"], (0, .07, .805), (.331, .331, .321), (PI / 2, 0, i * PI / 6), r2=.009) for i in range(6)]; prim("cyl", p["w"], (0, .07, .975), (.072, .072, .045), seg=14); prim("ball", p["au"], (0, .07, 1.005), (.070, .070, .055), seg=16); angel(p, 0, .07, 1.020, .40); [pole(p, x, -.21, .50, .20, p["bl2"], .10, .055) for x in (-.33, .30)]; [brazier(p, s * .20, -.300, .080, .9) for s in (-1, 1)]
WONDERS = dict(castle=castle, monument=monument, bridge=bridge, wall=wall, theater=theater, light=light, library=library)
def wonder(k, upto=4):
    lv.n = 0; lv.seen = set(); WONDERS[k](pals()); lv(0)
    if upto < 4: [bpy.data.objects.remove(o) for o in list(bpy.context.scene.objects) if o.type == "MESH" and o.get("lv", 0) > upto]
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:] or [f"{k}-{i}" for k in WONDERS for i in range(1, 5)]:
        k, i = n.split("-"); reset(); wonder(k, int(i)); catcher(); shoot(os.path.join(out, f"wonder-{k}-{i}.png"), 1.24, 1.70, 0, .52, ppu=PPU * 1.45); print("ok", n, flush=True)
