"""城市发展的十五座建筑、事件骰。python3 steps.py 输出目录 [名字…]"""
import sys, math, os, random
from kit import *; import pieces, knights, props
from mathutils import Matrix, Euler, Vector
from pieces import tiled, gwall, flag, window, tower, full
from knights import arch, dome, ribs, stick
pi = math.pi
def pal(t):
    a, b, d = knights.METRO[t]; p = full("white"); p.update(wood=mat("swd", "#7a5230", .85, bump=.5, scale=24), marble=mat("mmar", "#f4ecd8", .6, bump=.2, coat=.15), wall3=mat("cwall", "#cfc3aa", .9, bump=.8, scale=22), gold=mat("mgold", "#dfa01c", .25, metal=.75), T=mat("mt%d" % t, a, .42, bump=.12, coat=.5), T2=mat("mu%d" % t, b, .45, coat=.4), T3=mat("mv%d" % t, d, .6), roof=mat("mt%d" % t, a, .42, bump=.12, coat=.5), roof2=mat("mu%d" % t, b, .45, coat=.4), deep=mat("mv%d" % t, d, .6), trim2=mat("mmar", "#f4ecd8", .6, bump=.2, coat=.15), cloth=mat("mt%d" % t, a, .42, bump=.12, coat=.5), wall2=mat("keep", "#e9dcc0", .85, bump=.5, scale=24))
    g = mat("tgr", "#86b83e", .9, bump=.6, scale=20); prim("cyl", mat("mst", "#cfc4ac", .85, bump=.5), (0, 0, .015), (.96, .90, .04), bevel=.012, seg=48); prim("cyl", g, (0, 0, .034), (.90, .84, .02), bevel=.006, seg=48)
    for i in range(9): a = i / 9 * 2 * pi + .4; (abs(math.cos(a)) > .45 or math.sin(a) > 0) and bush(math.cos(a) * .385, math.sin(a) * .355, .05 + .012 * (i % 3))
    [prim("box", mat("mst", "#cfc4ac", .85, bump=.5), (0, -.26 - i * .05, .046), (.13, .040, .012), bevel=.004) for i in range(4)]; return p
def bush(x, y, r): m = mat("bsh", "#4c8f2c", .9, bump=1, vary=.2); [prim("ball", m, (x + dx * r, y, .04 + r * .5 + dz * r), (r * 1.5, r * 1.4, r * 1.3), seg=12) for dx, dz in ((-.4, 0), (.4, .05), (0, .35))]
def B(m, x, y, z, a, b, c, rot=(0, 0, 0), bv=.004): return prim("box", m, (x, y, z), (a, b, c), rot, bevel=bv)
def cols(p, xs, y, z0, h, r=.030): [(prim("cyl", p["marble"], (x, y, z0 + h / 2), (r, r, h), seg=14), B(p["marble"], x, y, z0 + h, r * 1.6, r * 1.6, .014), B(p["marble"], x, y, z0 + .006, r * 1.6, r * 1.6, .014)) for x in xs]
def steps3(p, w, y, n=3): [B(p["marble"], 0, y - i * .035, .062 - i * .012, w + i * .03, .05, .024) for i in range(n)]
def school():
    p = pal(0); B(p["wall"], 0, .06, .15, .46, .28, .22); tiled(0, .06, .26, .46, .28, .16, p, 0, .03, 6); [window(x, -.082, .17, p, .055, .065) for x in (-.16, .16)]; arch(0, -.080, .04, .080, .15, p); B(p["marble"], 0, .06, .43, .11, .11, .12); prim("cone", p["T"], (0, .06, .535), (.17, .17, .11), seg=4, rot=(0, 0, pi / 4), smooth=False); prim("ball", p["gold"], (0, -.002, .435), (.055, .045, .060)); prim("ball", p["gold"], (0, .06, .60), (.025,) * 3)
    b = mat("bkb", "#2c5a44", .8); B(p["wood"], .25, -.24, .13, .19, .02, .13, (-.2, 0, -.2)); B(b, .247, -.252, .13, .16, .012, .10, (-.2, 0, -.2), .001); [B(p["marble"], .22 + i * .025, -.262, .135 - i * .006, .014, .006, .03, (-.2, .4, -.2), 0) for i in range(3)]
def library():
    p = pal(0); B(p["marble"], 0, .07, .17, .56, .30, .25); steps3(p, .34, -.11); cols(p, (-.20, -.07, .07, .20), -.11, .07, .20); B(p["marble"], 0, -.09, .295, .52, .10, .035); gwall(0, -.10, .31, .50, .08, .10, p["marble"], 1); tiled(0, .07, .30, .56, .30, .12, p, 0, .025, 5); arch(0, -.082, .07, .075, .14, p); prim("cyl", p["T"], (0, -.145, .35), (.06, .06, .010), (pi / 2, 0, 0), seg=20)
    pg = mat("pg", "#fff8e2", .8); [B(mat("lb%d" % i, c, .6), .27 + (i % 2) * .008, -.24, .055 + i * .030, .13, .10, .028, (0, 0, .2 * i), .005) for i, c in enumerate(("#8c2a22", "#2a5a7c", "#c8901c"))]; [B(pg, -.26 + s * .045, -.25, .075, .09, .12, .012, (0, s * -.25, 0), .002) for s in (-1, 1)]
def aqueduct():
    p = pal(0); m = p["wall3"]; w = mat("aqw", "#3fb4d8", .06, spec=.9, coat=1, emit=.25)
    for i in range(5): B(m, -.36 + i * .18, .08, .20, .055, .13, .34, bv=.006)
    for i in range(4):
        x = -.27 + i * .18; [B(m, x + math.cos(t) * .070, .08, .325 + math.sin(t) * .070, .030, .13, .040, (0, -t + pi / 2, 0), .003) for t in [pi * (k + .5) / 7 for k in range(7)]]
    B(m, 0, .08, .425, .82, .145, .035); [B(p["marble"], 0, .08 + s * .062, .465, .82, .022, .055) for s in (-1, 1)]; B(w, 0, .08, .458, .82, .10, .02, bv=0); [prim("ball", w, (.41 + k * .012, .08, .455 - k * k * .012), (.05, .095, .05), seg=12) for k in range(6)]; prim("cyl", p["marble"], (.20, -.17, .070), (.30, .26, .06), seg=36, bevel=.01); prim("cyl", w, (.20, -.17, .098), (.24, .20, .015), seg=36); prim("cyl", p["marble"], (.20, -.17, .13), (.04, .04, .09), seg=14); prim("ball", w, (.20, -.17, .20), (.07, .07, .06)); [stick(w, (.20, -.17, .20), (.20 + math.cos(a) * .07, -.17 + math.sin(a) * .06, .12), .010, 8, .7) for a in (.3, 1.6, 2.9, 4.2, 5.4)]
def theatre():
    p = pal(0); M = p["marble"]
    for r in range(4):
        for i in range(17): t = pi * (i / 16) * 1.12 - pi * .06; R = .22 + r * .055; B(M if (i + r) % 2 else p["wall3"], math.cos(t) * R, .02 + math.sin(t) * R * .92, .06 + r * .045, .060, .055, .05 + r * .085, (0, 0, t + pi / 2), .004)
    prim("cyl", mat("orch", "#e0c48c", .9, bump=.4), (0, .02, .05), (.36, .34, .02), seg=40); B(p["wood"], 0, -.20, .075, .50, .13, .05); cols(p, (-.21, -.07, .07, .21), -.24, .10, .15, .026); B(M, 0, -.24, .27, .50, .05, .030); [B(p["T"], s * .235, -.20, .18, .012, .09, .15) for s in (-1, 1)]; gwall(0, -.24, .285, .22, .045, .07, p["T2"], 1)
    for s, c in ((-1, p["gold"]), (1, p["T"])): prim("ball", c, (s * .055, -.275, .315), (.075, .03, .085)); [prim("ball", mat("ink", "#2b1c12", .5), (s * .055 + q * .016, -.290, .325), (.014, .008, .012), seg=8) for q in (-1, 1)]
def university():
    p = pal(0); M = p["marble"]; B(p["wall"], 0, .10, .16, .66, .22, .24); tiled(0, .10, .28, .66, .22, .12, p, 0, .025, 4); [B(p["wall"], s * .27, -.03, .15, .15, .22, .22) for s in (-1, 1)]; [tiled(s * .27, -.03, .26, .15, .22, .10, p, 1, .02, 4) for s in (-1, 1)]; [window(s * .27, -.142, .16, p, .05, .06) for s in (-1, 1)]; [window(x, -.012, .18, p, .035, .06) for x in (-.13, .13)]
    B(M, 0, .02, .20, .17, .17, .32); prim("cyl", M, (0, .02, .40), (.20, .20, .09), seg=30); [B(p["win"], math.sin(t) * .099, .02 - math.cos(t) * .099, .40, .022, .010, .05, (0, 0, t), 0) for t in (-1, -.5, 0, .5, 1)]; dome(p["T"], 0, .02, .445, .105, .125); ribs(p["gold"], 0, .02, .445, .107, .127, 10); prim("ball", p["gold"], (0, .02, .59), (.035,) * 3); stick(p["gold"], (0, .02, .59), (0, .02, .65), .005, 6); arch(0, -.068, .045, .080, .17, p); [flag(s * .20, -.16, .04, .24, p, .10, .06) for s in (-1, 1)]; prim("cyl", p["gold"], (0, -.072, .30), (.075, .075, .012), (pi / 2, 0, 0), seg=24)
def awning(p, x, y, z, w, d, n=7): [B(p["T"] if i % 2 else p["marble"], x - w / 2 + (i + .5) * w / n, y, z, w / n - .002, d, .012, (.38, 0, 0), .002) for i in range(n)]; [stick(p["wood"], (x + s * w * .46, y - d * .42, .04), (x + s * w * .46, y - d * .42, z - .03), .009, 8) for s in (-1, 1)]
def fruit(x, y, z, c, n=6): B(mat("crate", "#a8733f", .85, bump=.6), x, y, z, .12, .09, .05); r = random.Random(int(x * 99)); [prim("ball", mat("fr" + c, c, .5, coat=.3), (x + r.uniform(-.04, .04), y + r.uniform(-.025, .025), z + .035), (.034,) * 3, seg=10) for _ in range(n)]
def market():
    p = pal(1)
    for x, y, w in ((-.22, .07, .30), (.20, .12, .30), (.02, -.16, .32)): B(p["wood"], x, y, .10, w * .86, .13, .11); awning(p, x, y - .02, .27, w, .20)
    fruit(-.27, -.005, .17, "#d6402a"); fruit(-.15, -.005, .17, "#7ab02c"); fruit(.14, .045, .17, "#f0a01c"); fruit(.27, .045, .17, "#8a4ab8"); fruit(-.05, -.235, .17, "#f0c01c"); fruit(.08, -.235, .17, "#d6402a"); [prim("cyl", p["wood"], (x, y, .075), (.09, .09, .09), bevel=.012, seg=18) for x, y in ((.33, -.10), (.36, -.01), (-.34, -.14))]
def tradehouse():
    p = pal(1); B(p["wall"], 0, .08, .16, .46, .30, .24); pieces.timber(0, -.072, .045, .46, .235, p); tiled(0, .08, .28, .46, .30, .19, p, 0, .035, 6); arch(0, -.076, .04, .10, .15, p); [window(x, -.074, .20, p, .055, .06) for x in (-.155, .155)]; stick(p["wood"], (.235, -.06, .30), (.235, -.20, .30), .010, 8); prim("cyl", p["gold"], (.235, -.17, .245), (.075, .075, .014), (0, pi / 2, 0), seg=24)
    for x, y, z in ((-.28, -.18, .075), (-.19, -.22, .075), (-.235, -.195, .15)): B(mat("crate", "#a8733f", .85, bump=.6), x, y, z, .075, .07, .07); B(p["wood"], x, y - .036, z, .078, .006, .014, (0, .7, 0), 0)
    [prim("cyl", p["wood"], (.24 + i * .09, -.22, .080), (.085, .085, .10), bevel=.014, seg=20) for i in range(2)]
def guildhall():
    p = pal(1); M = p["marble"]
    for i, (x, w, h) in enumerate(((-.24, .22, .27), (0, .25, .34), (.24, .22, .27))):
        B(p["wall"] if i != 1 else M, x, .07, .04 + h / 2, w, .28, h); s = 5
        for k in range(s): B(p["T"] if k % 2 == 0 else p["T2"], x, .07, .04 + h + .018 + k * .034, w * (1 - k / s) + .015, .285, .035, bv=.002)
        prim("ball", p["gold"], (x, .07, .04 + h + .20), (.03,) * 3); [window(x + q * w * .24, -.072, .24, p, .042, .055, False) for q in (-1, 1)]; prim("cyl", M, (x, -.076, .04 + h + .05), (.055, .055, .010), (pi / 2, 0, 0), seg=20)
    [arch(x, -.072, .04, .070, .12, p) for x in (-.24, .24)]; arch(0, -.072, .04, .095, .15, p); awning(p, -.24, -.11, .185, .20, .09, 5); awning(p, .24, -.11, .185, .20, .09, 5); [flag(s * .125, -.09, .34, .16, p, .09, .06) for s in (-1, 1)]
def bank():
    p = pal(1); M = p["marble"]; B(M, 0, .08, .19, .52, .30, .29); steps3(p, .44, -.12); cols(p, (-.20, -.10, .10, .20), -.115, .07, .23, .036); B(M, 0, -.09, .33, .54, .12, .045); B(M, 0, .08, .345, .55, .33, .03); prim("cyl", M, (0, .06, .39), (.26, .26, .07), seg=36); dome(p["T"], 0, .06, .42, .125, .11); ribs(p["gold"], 0, .06, .42, .127, .112, 10); prim("ball", p["gold"], (0, .06, .55), (.035,) * 3); prim("cyl", p["gold"], (0, -.075, .19), (.15, .15, .03), (pi / 2, 0, 0), seg=36, bevel=.006); prim("cyl", p["T3"], (0, -.092, .19), (.05, .05, .02), (pi / 2, 0, 0), seg=16); [stick(p["gold"], (0, -.094, .19), (math.cos(a) * .055, -.094, .19 + math.sin(a) * .055), .006, 6) for a in (.5, 2.6, 4.7)]
    [prim("cyl", p["gold"], (x, y, .052 + i * .014), (.060, .060, .012), seg=20, bevel=.002) for x, y, n in ((.31, -.20, 7), (.25, -.25, 4), (.36, -.13, 3), (-.31, -.21, 5)) for i in range(n)]
def exchange():
    p = pal(1); M = p["marble"]; B(M, 0, .08, .17, .66, .32, .25); [arch(x, -.082, .05, .070, .14, p) for x in (-.26, -.155, .155, .26)]; steps3(p, .22, -.13); cols(p, (-.085, .085), -.13, .07, .22, .036); B(M, 0, -.105, .315, .26, .12, .035); gwall(0, -.11, .33, .24, .10, .085, M, 1); B(M, 0, .08, .305, .69, .35, .03); [B(p["gold"], 0, .08, .327, .66, .32, .012)]; [tiled(s * .22, .08, .33, .22, .32, .09, p, 1, .02, 4) for s in (-1, 1)]; prim("cyl", M, (0, .08, .39), (.27, .27, .11), seg=36); [B(p["win"], math.sin(t) * .134, .08 - math.cos(t) * .134, .39, .026, .010, .055, (0, 0, t), 0) for t in (-1.1, -.55, 0, .55, 1.1)]; dome(p["T"], 0, .08, .445, .135, .14); ribs(p["gold"], 0, .08, .445, .137, .142, 12); prim("cyl", M, (0, .08, .60), (.055, .055, .05), seg=16); dome(p["gold"], 0, .08, .625, .03, .035); arch(0, -.085, .06, .085, .17, p); [flag(s * .30, -.07, .32, .20, p, .10, .065) for s in (-1, 1)]; prim("cyl", p["gold"], (0, -.165, .375), (.05, .05, .012), (pi / 2, 0, 0), seg=20)
def townhall():
    p = pal(2); B(p["wall"], 0, .08, .16, .46, .28, .24); tiled(0, .08, .28, .46, .28, .16, p, 0, .03, 6); B(p["marble"], 0, -.03, .24, .14, .14, .40); prim("cone", p["T"], (0, -.03, .51), (.23, .23, .16), seg=4, rot=(0, 0, pi / 4), smooth=False); prim("cyl", mat("dial", "#fff6dd", .5), (0, -.104, .37), (.09, .09, .012), (pi / 2, 0, 0), seg=30); ink = mat("ink", "#2b1c12", .5); stick(ink, (0, -.112, .37), (0, -.112, .403), .004, 6); stick(ink, (0, -.112, .37), (.022, -.112, .36), .004, 6); arch(0, -.102, .04, .075, .13, p); [window(x, -.062, .18, p, .055, .065) for x in (-.155, .155)]; flag(0, -.03, .57, .13, p, .11, .065)
def embassy():
    p = pal(2); M = p["marble"]; B(p["wall"], 0, .08, .20, .44, .28, .32); B(M, 0, .08, .37, .47, .31, .025); prim("cone", p["T"], (0, .08, .44), (.62, .42, .12), seg=4, rot=(0, 0, pi / 4), smooth=False, r2=.45) if False else tiled(0, .08, .38, .44, .28, .12, p, 0, .03, 5); [window(x, -.062, z, p, .050, .060, z < .2) for x in (-.15, .15) for z in (.14, .28)]; B(M, 0, -.09, .215, .20, .09, .016); [stick(M, (x, -.13, .22), (x, -.13, .265), .006, 8) for x in (-.09, -.045, 0, .045, .09)]; B(M, 0, -.13, .27, .20, .014, .012); arch(0, -.062, .04, .08, .14, p); window(0, -.062, .28, p, .055, .075, False)
    for i, c in enumerate(("#c22a1e", "#efe6d2", "#2f8f3f", "#e87a12")): x = (-.33, -.25, .25, .33)[i]; flag(x, -.14 + (i % 3 == 0) * .05, .04, .32, dict(p, cloth=mat("fg%d" % i, c, .8)), .10, .07)
def fortress():
    p = pal(2); q = dict(p, stone=p["wall3"], wall2=p["wall3"]); [tower(s * .24, -.09, .075, .28, q, .17, .10, 0) for s in (-1, 1)]; [tower(s * .24, .18, .07, .30, q, .16, 0, 0) for s in (-1, 1)]; B(p["wall3"], 0, -.09, .14, .36, .09, .20); [B(p["wall3"], -.13 + i * .065, -.12, .26, .036, .03, .04) for i in range(5)]; B(p["wall3"], 0, .16, .15, .36, .09, .22); [B(p["wall3"], s * .24, .04, .14, .08, .22, .20) for s in (-1, 1)]; B(p["wall3"], 0, .06, .25, .20, .18, .42); [B(p["wall3"], -.08 + i * .053, -.025, .48, .030, .025, .035) for i in range(4)]; arch(0, -.138, .04, .095, .15, dict(p, win=mat("door", "#4b2f1c", .8))); prim("cyl", p["T"], (0, -.145, .235), (.06, .06, .012), (pi / 2, 0, 0), seg=20); flag(0, .06, .46, .20, p, .14, .085); [window(x, -.032, .36, p, .030, .055, False) for x in (-.045, .045)]
def courthouse():
    p = pal(2); M = p["marble"]; B(M, 0, .09, .18, .56, .28, .27); steps3(p, .46, -.11, 4); cols(p, (-.21, -.126, -.042, .042, .126, .21), -.11, .07, .22, .030); B(M, 0, -.085, .315, .54, .13, .035); gwall(0, -.09, .33, .54, .11, .13, M, 1); tiled(0, .09, .32, .56, .28, .135, p, 1, .02, 5); g = p["gold"]; y = -.152; stick(g, (0, y, .345), (0, y, .425), .005, 6); stick(g, (-.055, y, .415), (.055, y, .415), .004, 6); [prim("ball", g, (s * .055, y, .378), (.045, .02, .018), seg=12) for s in (-1, 1)]; [stick(g, (s * .055, y, .415), (s * .055 + q * .018, y, .38), .002, 4) for s in (-1, 1) for q in (-1, 1)]; arch(0, -.052, .07, .085, .16, p); [prim("ball", mat("lion", "#d9cba8", .8, bump=.4), (s * .29, -.20, z), sz, seg=14) for s in (-1, 1) for z, sz in ((.085, (.07, .11, .07)), (.135, (.06, .06, .065)))]
def council():
    p = pal(2); M = p["marble"]; B(M, 0, .08, .17, .70, .30, .25); tiled(0, .08, .295, .70, .30, .11, p, 0, .025, 4); [tower(s * .32, -.07, .062, .34, dict(p, wall2=M, stone=M), .20, .09, 0) for s in (-1, 1)]; [window(x, -.072, .18, p, .040, .075, False) for x in (-.22, -.15, .15, .22)]; B(M, 0, .0, .27, .20, .20, .46); prim("cyl", M, (0, .0, .53), (.20, .20, .07), seg=30); dome(p["T"], 0, 0, .565, .10, .11); ribs(p["gold"], 0, 0, .565, .102, .112, 10); prim("cyl", p["gold"], (0, 0, .685), (.03, .03, .04), seg=12); flag(0, 0, .70, .13, p, .13, .08); steps3(p, .24, -.15); cols(p, (-.085, .085), -.145, .07, .20, .032); B(M, 0, -.125, .29, .24, .09, .03); gwall(0, -.13, .305, .24, .07, .075, p["T"], 1); arch(0, -.105, .06, .09, .16, p); [window(x, -.102, .42, p, .034, .070, False) for x in (-.045, .045)]
STEPS = [[school, library, aqueduct, theatre, university], [market, tradehouse, guildhall, bank, exchange], [townhall, embassy, fortress, courthouse, council]]
# ---------- 事件骰：三面黑船，绿、黄、蓝城门各一面 ----------
def evdie():
    b = mat("diee", "#efe0bb", .42, spec=.35, coat=.22, bump=.06, scale=8); o = [prim("box", b, (0, 0, 0), (.5, .5, .5), bevel=.07)]; blk = mat("pipe", "#1d1a20", .5); up = {0: 3, 1: 3, 2: 3}
    def on(n, fn): R = Euler(props.FACE[n]).to_matrix().inverted(); fn(lambda m, pts, z=.0: o.append(flat2(m, pts, R, .2505 + z)))
    ship = lambda f: (f(blk, [(-.17, -.04), (.17, -.04), (.13, -.12), (-.12, -.12)]), f(blk, [(-.17, -.04), (-.21, .06), (-.15, .0)]), f(blk, [(.17, -.04), (.21, .06), (.15, .0)]), f(blk, [(-.012, -.05), (.012, -.05), (.012, .17), (-.012, .17)]), f(mat("evs", "#a01210", .5), [(-.12, .0), (.12, .0), (.10, .13), (-.10, .13)], .001))
    def gate(c):
        m = mat("evg" + c, c, .45, coat=.3); k = mat("evd", "#efe0bb", .42)
        return lambda f: (f(m, [(-.17, -.15), (.17, -.15), (.17, .08), (.17, .15), (.09, .15), (.09, .09), (.04, .09), (.04, .15), (-.04, .15), (-.04, .09), (-.09, .09), (-.09, .15), (-.17, .15)]), f(k, [(-.06, -.151), (.06, -.151)] + [(math.cos(t) * .06, -.03 + math.sin(t) * .06) for t in [pi * i / 10 for i in range(11)]], .002))
    for n in (1, 3, 5): on(n, ship)
    for n, c in ((2, "#1f8a4c"), (4, "#e09a0c"), (6, "#2a5fc4")): on(n, gate(c))
    return join(o, "diee")
def flat2(m, pts, R, z): o = prism(pts, 0, .003, m); o.data.transform(Matrix.Translation((0, 0, z))); o.data.transform(R.to_4x4()); return o
def roll(k, out):
    """k：0 船 1 绿 2 黄 3 蓝"""
    n = (1, 2, 4, 6)[k]; reset(); o = evdie(); o.rotation_mode = "QUATERNION"; E = Matrix.Rotation((.10, -.16, .14, -.08)[k], 3, "Z") @ Euler(props.FACE[n]).to_matrix(); ax = Vector((.1, 1, 0)).normalized()
    for f in range(18): t = f / 17; a = -((1 - t) ** 1.35) * pi * 3; M = Matrix.Rotation(a, 3, ax) @ Matrix.Rotation(a * .35, 3, "Z") @ E; o.rotation_quaternion = M.to_quaternion(); z = max(abs((M @ Vector((x, y, w)))[2]) for x in (-.22, .22) for y in (-.22, .22) for w in (-.22, .22)) + .03; o.location = (0, 0, z); shoot(os.path.join(out, f"diee{k + 1}-{f:02d}.png"), 1, 1, 0, .25, ppu=170)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for t in range(3):
        for i, f in enumerate(STEPS[t]):
            nm = f"step{t}-{i + 1}"
            if want and nm not in want: continue
            reset(); f(); catcher(); shoot(os.path.join(out, nm + ".png"), 1.08, 1.08, 0, .24, ppu=360); print("ok", nm, flush=True)
    for k in range(4):
        if not want or f"diee{k}" in want: roll(k, out); print("ok diee", k, flush=True)
