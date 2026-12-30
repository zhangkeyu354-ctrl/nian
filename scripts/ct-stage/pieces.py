"""棋子：python3 pieces.py 输出目录 [名字…]。脚下正中落在画面固定的一点（见 BOX）。"""
import sys, math, random, numpy as np
from kit import *
import tiles
from tiles import blob, rock
COLORS = {"red": ("#a01210", "#6a0b08"), "blue": ("#1550b0", "#0d2f70"), "white": ("#f6f4ee", "#2c3a56"), "orange": ("#dc5200", "#7a3204"), "green": ("#1c7a2c", "#0f4a19"), "purple": ("#7a3bb0", "#4c1f77")}
def pal(c):
    a, b = COLORS[c]; return dict(roof=mat("roof" + c, a, .55, bump=.35, scale=60, coat=.25), deep=mat("deep" + c, b, .6, coat=.2), wall=mat("wall", "#f3e4c6", .85, bump=.3), beam=mat("beam", "#6b4527", .8), stone=mat("pstone", "#b9ad99", .9, bump=.7, scale=30), win=mat("win", "#ffd98a", .4, emit=.9), door=mat("door", "#4b2f1c", .8), trim=mat("trimc" + c, a, .5, coat=.3))
def gable(x, y, z, w, d, h, roof, over=.03, th=.022, axis=0):
    """双坡屋顶，屋脊沿 axis 方向"""
    L = w if axis == 0 else d; D = d if axis == 0 else w; a = math.atan2(h, D / 2); s = math.hypot(h, D / 2) + over
    for k in (-1, 1):
        cx = k * (D / 2 + over * math.cos(a)) / 2; cz = z + h - s * math.sin(a) / 2 + th / 2
        if axis == 0: prim("box", roof, (x, y + cx, cz), (L + over * 2, s, th), (-k * a, 0, 0), bevel=.005)
        else: prim("box", roof, (x + cx, y, cz), (s, L + over * 2, th), (0, k * a, 0), bevel=.005)
        n = 5
        for i in range(1, n):   # 瓦楞
            t = i / n; oy = k * (D / 2 + over) * t; oz = z + h * (1 - t * (D / 2 + over) / (D / 2)) + th * 1.1
            if axis == 0: prim("box", roof, (x, y + oy, oz), (L + over * 2, .012, .008), (-k * a, 0, 0))
            else: prim("box", roof, (x + oy, y, oz), (.012, L + over * 2, .008), (0, k * a, 0))
def gwall(x, y, z, w, d, h, m, axis=0):
    v = [(-w / 2, -d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, 0, h), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (w / 2, 0, h)] if axis == 0 else [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (0, -d / 2, h), (-w / 2, d / 2, 0), (w / 2, d / 2, 0), (0, d / 2, h)]
    mesh("gw", [(a + x, b + y, c + z) for a, b, c in v], [(0, 1, 2), (3, 5, 4), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)], m, False)
def base(r, p): prim("cyl", p["stone"], (0, 0, .012), (r * 2, r * 1.8, .03), bevel=.01, seg=28)
def plinth(r, c, p, seed=1):
    """脚下一圈：外沿一道米白石边，里面一圈本家颜色的石板，中间是院子"""
    rng = random.Random(seed); prim("cyl", mat("kerbw", "#2c3a56", .7, bump=.3) if c == "white" else mat("kerb", "#efe3c6", .8, bump=.4), (0, 0, .008), (r * 2 + .05, (r * 2 + .05) * .94, .03), bevel=.01, seg=48)
    n = max(18, int(r * 78))
    ms = [p["roof"], mat("slab2" + c, COLORS[c][0], .6, vary=.16, bump=.4, coat=.2)] if c else [mat("raw%d" % i, h, .9, bump=.5) for i, h in enumerate(("#c9b893", "#b8a681"))]
    for i in range(n):
        a = (i + .5) / n * 2 * math.pi; w = 2 * math.pi * r / n; prim("box", ms[i % 2], (math.cos(a) * (r - .035), math.sin(a) * (r - .035) * .94, .026), (.075, w * .9, .026), (0, 0, a), bevel=.006)
    prim("cyl", mat("yard", "#a9b56a" if c else "#b99b68", .95, bump=.8, scale=50), (0, 0, .020), ((r - .075) * 2, (r - .075) * 1.88, .034), seg=40)
    for i in range(int(r * 40)):
        a = rng.uniform(-2.2, -.9); q = rng.uniform(.0, r - .09); prim("cyl", p["stone"], (math.cos(a) * q, math.sin(a) * q * .94, .036), (.045, .038, .012), (0, 0, rng.random()), bevel=.004, seg=9)
def tiled(x, y, z, w, d, h, p, axis=0, over=.035, rows=5):
    """一片片瓦叠出来的双坡顶，屋脊压一道浅色木梁"""
    L = (w if axis == 0 else d) + over * 2; D = d if axis == 0 else w; a = math.atan2(h, D / 2); S = math.hypot(h, D / 2) + over; rng = random.Random(int(w * 999)); n = max(4, round(L / .045))
    turn = lambda u, v, e: (x + u, y + v, e) if axis == 0 else (x + v, y + u, e)
    for k in (-1, 1):
        rot = (-k * a, 0, 0) if axis == 0 else (0, k * a, 0); c = S / 2; prim("box", p["deep"], turn(0, k * c * math.cos(a), z + h - c * math.sin(a)), (L, S, .014) if axis == 0 else (S, L, .014), rot)
        for r in range(rows):
            t = (r + .5) / rows * S; up = .016 + .004 * (1 - r / rows)
            for i in range(n + r % 2):
                u = (i + (.5 if r % 2 == 0 else 0)) / n * L - L / 2; ww = L / n * .95
                if abs(u) > L / 2 - .01: u = math.copysign(L / 2 - ww / 4, u); ww /= 2
                q = (ww, S / rows * 1.22, .013); lift = rng.uniform(-.0015, .0025); tl = .10
                prim("box", p["roof"] if rng.random() < .72 else p["roof2"], turn(u, k * (t * math.cos(a) + (up + lift) * math.sin(a)), z + h - t * math.sin(a) + (up + lift) * math.cos(a)), q if axis == 0 else (q[1], q[0], q[2]), (-k * (a - tl), 0, 0) if axis == 0 else (0, k * (a - tl), 0), bevel=.004)
    m = p["trim2"]; prim("box", m, turn(0, 0, z + h + .024), (L + .012, .03, .024) if axis == 0 else (.03, L + .012, .024), bevel=.006)
    for e in (-1, 1):   # 山墙边上两根封檐板
        for k in (-1, 1): prim("box", m, turn(e * (L / 2 + .002), k * S / 2 * math.cos(a), z + h - S / 2 * math.sin(a) + .008), (.014, S, .036) if axis == 0 else (S, .014, .036), (-k * a, 0, 0) if axis == 0 else (0, k * a, 0), bevel=.003)
def window(x, y, z, p, w=.05, h=.055, box=True):
    prim("box", p["beam"], (x, y, z), (w + .018, .014, h + .018), bevel=.003); prim("box", p["win"], (x, y - .006, z), (w, .008, h)); prim("box", p["beam"], (x, y - .011, z), (.006, .005, h)); prim("box", p["beam"], (x, y - .011, z), (w, .005, .006))
    if box: prim("box", p["deep"], (x, y - .02, z - h / 2 - .014), (w + .016, .024, .016), bevel=.003); [prim("ico", mat("blo%d" % (i % 2), ("#ffffff", "#f0c23a")[i % 2], .7), (x + (i - 1) * w * .36, y - .024, z - h / 2 - .001), (.018, .018, .016), seg=1) for i in range(3)]
def flag(x, y, z, L, p, w=.13, h=.075):
    """挂在杆上、被风吹起来的旗"""
    prim("cyl", p["beam"], (x, y, z + L / 2), (.014, .014, L), seg=8); prim("ball", mat("brass", "#e8b63e", .3, metal=.7), (x, y, z + L + .006), (.026, .026, .026), seg=12); v = []; f = []; K = 10
    for i in range(K + 1):
        t = i / K
        for j in (0, 1): v.append((x + .006 + t * w, y - .022 * math.sin(t * 5.2), z + L - .012 - j * h * (1 - t * .25) - .012 * t))
    for i in range(K): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    o = mesh("flag", v, f, p["cloth"]); q = o.modifiers.new("t", "SOLIDIFY"); q.thickness = .005
def chimney(x, y, z, h, p): prim("box", p["stone"], (x, y, z + h / 2), (.058, .058, h), bevel=.006); prim("box", p["dark"], (x, y, z + h), (.074, .074, .018), bevel=.004); prim("cyl", p["dark"], (x, y, z + h + .016), (.034, .034, .026), seg=10)
def timber(x, y, z, w, h, p, m=None, brace=True):
    """正面的木骨架"""
    m = m or p["beam"]
    for u in (-w / 2, w / 2): prim("box", m, (x + u, y, z + h / 2), (.02, .016, h), bevel=.003)
    for e in (.0, h): prim("box", m, (x, y, z + e), (w + .02, .016, .018), bevel=.003)
def full(c):
    p = pal(c); a, b = COLORS[c]; p.update(roof2=mat("rooft" + c, SECOND[c], .6, bump=.35, scale=60, coat=.2), trim2=mat("ridge" + c, TRIM[c], .6), cloth=mat("cloth" + c, "#2c3a56" if c == "white" else a, .7), dark=mat("darkst", "#6e675e", .9, bump=.5)); return p
SECOND = {"red": "#bd2a1c", "blue": "#2a6bd0", "white": "#dcd8cc", "orange": "#f07a00", "green": "#2f9440", "purple": "#9355c8"}; TRIM = {"red": "#f6dfae", "blue": "#f3ead2", "white": "#26334d", "orange": "#402313", "green": "#f3e6bd", "purple": "#f3e3c6"}
def yard(p, r):
    """院子里的小东西：柴堆、木桶、篱笆"""
    lg = mat("log", "#8a5a33", .85, bump=.6, scale=40); ct = mat("cut", "#e2b878", .8)
    for i, (dx, dz) in enumerate(((0, 0), (.042, 0), (.021, .036))): prim("cyl", lg, (-r + .115 + dx, .03, .056 + dz), (.04, .04, .1), (math.pi / 2, 0, 0), seg=10); prim("cyl", ct, (-r + .115 + dx, -.021, .056 + dz), (.032, .032, .004), (math.pi / 2, 0, 0), seg=10)
def cottage(p, roof=True, walls=True, dx=0, dy=0):
    x, y = dx, dy + .02; prim("box", p["stone"], (x - .02, y, .06), (.27, .23, .07), bevel=.008)
    if walls:
        prim("box", p["wall"], (x - .02, y, .15), (.25, .21, .13), bevel=.003); gwall(x - .02, y, .21, .25, .21, .16, p["wall"], 1); prim("box", p["wall"], (x + .145, y + .01, .115), (.12, .16, .10), bevel=.003)
        yy = y - .108; timber(x - .02, yy, .10, .25, .115, p); prim("box", p["beam"], (x - .02, yy, .30), (.016, .014, .10)); prim("box", p["beam"], (x - .02, yy, .285), (.13, .014, .014))
        prim("box", p["stone"], (x - .075, yy - .028, .05), (.09, .05, .03), bevel=.004); prim("box", p["beam"], (x - .075, yy - .002, .125), (.084, .018, .125), bevel=.003); prim("box", p["door"], (x - .075, yy - .010, .118), (.062, .012, .105)); prim("ball", mat("brass", "#e8b63e", .3, metal=.7), (x - .056, yy - .018, .118), (.01, .01, .01), seg=8)
        window(x + .048, yy, .155, p); window(x - .02, yy + .001, .248, p, .038, .036, False); window(x + .15, y - .068, .12, p, .04, .04, False)
    else:
        for u in (-.145, .105):
            for v in (-.105, .105): prim("box", p["raw"], (x + u, y + v, .165), (.024, .024, .16), bevel=.003)
        for v in (-.105, .105): prim("box", p["raw"], (x - .02, y + v, .24), (.29, .02, .02), bevel=.003); [prim("box", p["raw"], (x - .02 + k * .065, y + v, .315), (.21, .018, .018), (0, -k * -.91 if 0 else k * .91, 0), bevel=.003) for k in (-1, 1)]
        for u in (-.145, .105): prim("box", p["raw"], (x + u, y, .24), (.02, .23, .02), bevel=.003)
        prim("box", p["raw"], (x - .02, y, .395), (.024, .25, .024), bevel=.003)
    if roof:
        chimney(x - .10, y + .065, .30, .15, p); prim("box", p["deep"], (x + .155, y - .0, .183), (.155, .215, .016), (0, .32, 0), bevel=.004)
        for i in range(5): prim("box", p["roof"] if i % 2 else p["roof2"], (x + .16, y - .082 + i * .041, .196), (.15, .038, .012), (0, .32, 0), bevel=.004)
        tiled(x - .02, y, .215, .25, .21, .165, p, 1); prim("box", p["roof"], (x - .075, y - .142, .205), (.11, .06, .012), (.35, 0, 0), bevel=.003)
def settlement(c):
    p = full(c); plinth(.235, c, p); cottage(p); yard(p, .235); flag(.165, -.105, .03, .30, p, .115, .07)
def rawpal():
    p = pal("white"); p.update(raw=mat("rawwood", "#d3a25f", .8, bump=.4, scale=50), dark=mat("darkst", "#6e675e", .9)); return p
def frame(): p = rawpal(); plinth(.235, None, p); cottage(p, False, False); [prim("box", p["raw"], (.17, -.10 + i * .02, .045 + i * .016), (.13, .03, .014), (0, 0, .1 * i), bevel=.002) for i in range(3)]
def tower(x, y, r, h, p, cone, flagL=.12, wins=2):
    prim("cyl", p["stone"], (x, y, .07), (r * 2.25, r * 2.25, .12), bevel=.01, seg=24); prim("cyl", p["wall2"], (x, y, h / 2 + .05), (r * 2, r * 2, h), seg=28); prim("cyl", p["stone"], (x, y, h + .035), (r * 2.4, r * 2.4, .03), bevel=.006, seg=28)
    for i in range(9): a = i / 9 * 6.283; prim("box", p["beam"], (x + math.cos(a) * r * 1.1, y + math.sin(a) * r * 1.1, h + .012), (.03, .014, .026), (0, 0, a))
    if not cone: prim("cyl", mat("board", "#e0b878", .8, bump=.4), (x, y, h + .06), (r * 1.9, r * 1.9, .025), seg=20); [prim("box", p["raw"], (x + math.cos(a) * r * .9, y + math.sin(a) * r * .9, h + .12), (.018, .018, .15), bevel=.002) for a in (.6, 2.2, 3.8, 5.4)]
    if cone:
        n = 6; R = r * 1.42; z0 = h + .05
        for i in range(n):
            t = i / n; t2 = (i + 1.25) / n; o = prim("cone", p["roof"] if i % 2 == 0 else p["roof2"], (x, y, z0 + cone * (t + t2) / 2), (R * 2 * (1 - t) + .012, R * 2 * (1 - t) + .012, cone * (t2 - t)), r2=max(.02, 1 - min(t2, 1)) / max(.05, 1 - t), seg=20)
        if flagL: flag(x, y, z0 + cone - .02, flagL, p, .15, .085)
    for i in range(wins): window(x + (0 if i % 2 == 0 else .0), y - r - .002, h * .82 - i * .12 + .03, p, .034, .05, False)
def crenel(x0, y0, x1, y1, h, p, n):
    d = Vector((x1 - x0, y1 - y0, 0)); L = d.length; a = math.atan2(d.y, d.x); prim("box", p["wall3"], ((x0 + x1) / 2, (y0 + y1) / 2, h / 2 + .02), (L, .045, h), (0, 0, a), bevel=.004); prim("box", p["stone"], ((x0 + x1) / 2, (y0 + y1) / 2, h + .018), (L, .06, .014), (0, 0, a), bevel=.003)
    for i in range(n): t = (i + .5) / n; prim("box", p["wall3"], (x0 + d.x * t, y0 + d.y * t, h + .043), (L / n * .56, .05, .04), (0, 0, a), bevel=.004)
def city(c, stage=9):
    """带城墙、双塔和大厅的小城。stage 小于 9 时是还没封顶的样子"""
    p = full(c) if c else dict(rawpal(), roof2=None); p.update(wall2=mat("keep", "#e9dcc0", .85, bump=.5, scale=24), wall3=mat("cwall", "#cfc3aa", .9, bump=.8, scale=22)); plinth(.36, c, p, 3); done = stage == 9
    prim("box", p["stone"], (.09, .06, .07), (.33, .27, .1), bevel=.008); prim("box", p["wall"], (.09, .06, .20), (.31, .25, .20 if done else .14), bevel=.003); tower(-.155, .055, .088, .47 if done else .30, p, .27 if done else 0, .13, 3 if done else 1)
    if done:
        gwall(.09, .06, .295, .31, .25, .185, p["wall"], 1); y = -.068; timber(.09, y, .15, .31, .145, p); prim("box", p["beam"], (.09, y, .222), (.31, .014, .014)); [prim("box", p["beam"], (.09 + k * .05, y, .37), (.014, .014, .13), (0, k * .45, 0)) for k in (-1, 1)]
        window(.02, y, .255, p, .046, .045, False); window(.09, y, .255, p, .046, .045, False); window(.16, y, .255, p, .046, .045, False); window(.09, y, .365, p, .05, .05); tiled(.09, .06, .30, .31, .25, .19, p, 1, rows=6); chimney(.19, .10, .36, .17, p)
        tower(.27, -.07, .052, .25, p, .17, 0, 1)
    else:
        for u in (-.06, .24): prim("box", p["raw"], (.09 + u - .09, -.05, .33), (.022, .022, .2)); 
        prim("box", p["raw"], (.09, -.05, .42), (.33, .02, .02)); tower(.27, -.07, .052, .15, p, 0, 0, 0)
    h = .115 if done else .07; crenel(-.285, -.10, -.12, -.235, h, p, 4); crenel(.0, -.25, .20, -.20, h, p, 4)
    for x in (-.115, .005): prim("cyl", p["wall3"], (x, -.243, .085), (.062, .062, .17 if done else .1), seg=16); done and prim("cone", p["roof"], (x, -.243, .20), (.085, .085, .08), seg=16)
    if done: prim("box", p["wall3"], (-.055, -.243, .125), (.09, .045, .05), bevel=.003); prim("box", p["door"], (-.055, -.262, .068), (.075, .014, .085)); prim("box", p["cloth"], (-.055, -.27, .135), (.045, .006, .055), bevel=.002)
def scaffold(w, d, h, back=False):
    """脚手架：两根根杆子、跳板和梯子；只画前面这一排，盖在房子前头"""
    r = rawpal()["raw"]; y = d / 2 if back else -d / 2; n = 4; rng = random.Random(5)
    for i in range(n): u = (i / (n - 1) - .5) * w; prim("cyl", r, (u, y + rng.uniform(-.008, .008), h / 2), (.017, .017, h + rng.uniform(-.01, .05)), (0, rng.uniform(-.03, .03), 0), seg=8)
    for q in range(1, int(h / .15) + 1): prim("box", mat("board", "#e0b878", .8, bump=.4), (0, y + .02, q * .15), (w + .06, .055, .012), (0, rng.uniform(-.02, .02), 0), bevel=.002); prim("cyl", r, (0, y - .012, q * .15 + .045), (.011, .011, w + .04), (0, math.pi / 2, 0), seg=6)
    for k in range(n - 1): a = (k / (n - 1) - .5) * w; e = w / (n - 1); k % 2 == 0 and prim("cyl", r, (a + e / 2, y - .014, .15), (.011, .011, math.hypot(e, .24)), (0, math.atan2(e, .24), 0), seg=6)
    for s in (-1, 1): prim("cyl", r, (w * .33 + s * .02, y - .05, h * .42), (.01, .01, h * .84), (-.12, 0, 0), seg=6)
    for q in range(int(h / .05)): prim("cyl", r, (w * .33, y - .05 - .0 * q + (q * .05 - h * .42) * .12, .03 + q * .05), (.008, .008, .045), (0, math.pi / 2, 0), seg=6)
def road(c, ang=0):
    """石子铺的路：两道浅色路缘，中间一颗颗本家颜色的石子，两头各一盏灯"""
    p = full(c); L = .72; rng = random.Random(4); ca, sa = math.cos(ang), math.sin(ang); R = lambda u, w, z: (u * ca - w * sa, u * sa + w * ca, z); kerb = mat("kerb", "#efe3c6", .8, bump=.4); edge2 = mat("trk" + c, "#2c3850" if c == "white" else "#efe3c6", .75, bump=.3)
    prim("box", p["deep"], R(0, 0, .012), (L, .165, .036), (0, 0, ang), bevel=.012); n = 11; rows = 3
    for j in range(rows):
        for i in range(n + j % 2):
            u = (i + (.5 if j % 2 == 0 else 0)) / n * L - L / 2; w = (j - 1) * .040; ww = L / n * .9
            if abs(u) > L / 2 - .01: u = math.copysign(L / 2 - ww / 4, u); ww /= 2
            prim("box", (p["roof"], p["roof"], p["roof2"])[rng.randrange(3)], R(u, w + rng.uniform(-.002, .002), .034 + rng.uniform(-.003, .004)), (ww, .0365, .022), (rng.uniform(-.05, .05), rng.uniform(-.05, .05), ang + rng.uniform(-.06, .06)), bevel=.008)
    for k in (-1, 1):
        for i in range(8): prim("box", edge2, R((i + .5) / 8 * L - L / 2, k * .073, .036 + rng.uniform(-.002, .002)), (L / 8 * .92, .024, .034), (0, 0, ang + rng.uniform(-.02, .02)), bevel=.006)
def ship(c, ang=0):
    p = pal(c); ca, sa = math.cos(ang), math.sin(ang); hull = mat("hull", "#8a5630", .7, bump=.4, scale=40); sail = p["roof"]; objs = []
    # 船身
    n = 14; v = []; f = []
    for i in range(n + 1):
        t = i / n * 2 - 1; w = .10 * (1 - abs(t) ** 2.6) ** .7 + .004; lift = .05 * abs(t) ** 2.4; u = t * .27
        for a, z in ((1, .13), (.92, .06), (.45, .0), (-.45, .0), (-.92, .06), (-1, .13)): v.append((u, a * w, z + lift))
    for i in range(n):
        for j in range(5): f.append((i * 6 + j, (i + 1) * 6 + j, (i + 1) * 6 + j + 1, i * 6 + j + 1))
    for i in range(n): f.append((i * 6 + 5, (i + 1) * 6 + 5, (i + 1) * 6, i * 6))
    objs.append(mesh("hull", v, f, hull)); objs.append(prim("box", p["deep"], (0, 0, .128), (.44, .15, .012), bevel=.004)); objs.append(prim("cyl", p["beam"], (0, 0, .33), (.018, .018, .44), seg=10))
    K = 10; v = []; f = []
    for i in range(K + 1):
        for j in range(K + 1): a = i / K - .5; b = j / K; v.append((.03 + .075 * math.cos(a * math.pi) * math.sin(b * math.pi) ** .7, a * .30 * (.8 + .2 * (1 - b)), .20 + b * .28))
    for i in range(K):
        for j in range(K): q = i * (K + 1) + j; f.append((q, q + 1, q + K + 2, q + K + 1))
    s = mesh("sail", v, f, sail); q = s.modifiers.new("t", "SOLIDIFY"); q.thickness = .008; objs.append(s); objs.append(mesh("pen", [(0, 0, .56), (0, 0, .50), (-.10, .0, .53)], [(0, 1, 2)], p["deep"], False))
    o = join(objs, "ship"); o.rotation_euler = (0, 0, ang)
def robber(c=None):
    k = mat("rob", "#3b3a42", .55, bump=.3, coat=.25); cl = mat("cloak", "#26262e", .8, bump=.5); r = mat("scarf", "#a8231c", .7); g = mat("sack", "#a98350", .95, bump=.9, scale=50)
    base(.17, dict(stone=mat("rb", "#5a5560", .8, bump=.5)))
    prof = [(.15, .02), (.155, .06), (.12, .18), (.095, .27), (.075, .31)]; K = 28; v = [(math.cos(i / K * 6.2832) * a * (1 + .05 * math.sin(i * 1.4)), math.sin(i / K * 6.2832) * a * .85, z) for a, z in prof for i in range(K)]
    f = [(q * K + i, q * K + (i + 1) % K, (q + 1) * K + (i + 1) % K, (q + 1) * K + i) for q in range(len(prof) - 1) for i in range(K)]; mesh("cloak", v, f, cl)
    prim("torus", r, (0, 0, .315), (.16, .15, .13), r2=.17); prim("ball", mat("skin", "#d9a47a", .6), (0, -.012, .385), (.125, .12, .125)); prim("box", mat("mask", "#17171c", .5), (0, -.062, .392), (.118, .035, .032), bevel=.008)
    for s in (-1, 1): prim("ball", mat("eye", "#ffffff", .3), (s * .028, -.08, .396), (.03, .014, .026), seg=12)
    prim("cyl", k, (0, .028, .452), (.235, .215, .016), (-.38, 0, 0), seg=32, bevel=.005); prim("cone", k, (0, .05, .497), (.145, .14, .10), (-.38, 0, 0), r2=.72, seg=28)
    o = blob(g, 3, .25); o.scale = (.15, .13, .16); o.location = (.13, -.03, .16); prim("cyl", g, (.125, -.03, .25), (.05, .05, .05), seg=12)
def pirate(c=None):
    ship("red", .35)
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH":
            for i, m in enumerate(o.data.materials):
                if m.name.startswith("roof"): o.data.materials[i] = mat("black", "#25242c", .8, bump=.4)
                elif m.name.startswith("deep"): o.data.materials[i] = mat("black2", "#121116", .8)
                elif m.name.startswith("hull"): o.data.materials[i] = mat("hull2", "#4a3324", .8, bump=.5)
def token(n):
    """数字片：胡桃木托、黄铜圈、象牙面；6 和 8 换成红漆托，远看也跳出来"""
    red = n in (6, 8); wood = mat("tokr", "#8c1610", .35, coat=.8) if red else mat("tokw", "#6b4224", .55, bump=.5, scale=14, coat=.4); brass = mat("brass2", "#e2ac3c", .28, metal=.75); d = mat("disc", "#fbeecb", .5, bump=.10, scale=16, coat=.3)
    prim("cyl", wood, (0, 0, .026), (.62, .62, .052), bevel=.016, seg=72); prim("torus", brass, (0, 0, .053), (.535, .535, .16), r2=.022); prim("cyl", d, (0, 0, .050), (.515, .515, .022), bevel=.006, seg=72)
    for i in range(12): a = i / 12 * 6.283 + .26; prim("ball", brass, (math.cos(a) * .287, math.sin(a) * .287, .052), (.017, .017, .012), seg=10)
    ink = mat("inkr", "#b8120a", .45) if red else mat("ink", "#2b1c12", .5); f = bpy.data.fonts.load(FONT)
    def text(t, x, y, s):
        c = bpy.data.curves.new("t", "FONT"); c.body = t; c.font = f; c.size = s; c.align_x = "CENTER"; c.align_y = "CENTER"; c.extrude = .004; c.bevel_depth = .0015; o = bpy.data.objects.new("t", c); o.location = (x, y, .062); o.scale = (1, 1.2, 1); o.data.materials.append(ink); bpy.context.scene.collection.objects.link(o)
    text(str(n), 0, .05, .40 if red else .36); k = 6 - abs(7 - n)
    for i in range(k): prim("cyl", ink, ((i - (k - 1) / 2) * .066, -.158, .062), (.048, .054, .008), seg=18)
SIGN = ("#a9c97e", "#d98a68", "#cfe59b", "#f2cf62", "#a9bccd", "#f7e6bd")
def sign(i):
    """港口的圆牌：木框、黄铜钉、上色的面；正对着看"""
    a = math.pi / 2 - ELEV; q = Vector((0, -math.cos(ELEV), math.sin(ELEV))); w = mat("sgw", "#7a4a26", .6, bump=.6, scale=16, coat=.3); C = Vector((0, 0, .36)); post = mat("sgp", "#5a3820", .8, bump=.5)
    prim("cyl", post, (0, .03, .1), (.05, .05, .36), seg=12); prim("cyl", w, C, (.62, .62, .06), (a, 0, 0), bevel=.014, seg=64); prim("torus", mat("rope", "#e3c48b", .9, bump=1, scale=60), C + q * .032, (.55, .55, .2), (a, 0, 0), r2=.028); prim("cyl", mat("sg%d" % i, SIGN[i], .6, bump=.12, scale=12), C + q * .022, (.53, .53, .03), (a, 0, 0), bevel=.006, seg=64)
    up = Vector((0, math.sin(ELEV), math.cos(ELEV)))
    for k in range(4): t = k * math.pi / 2 + math.pi / 4; prim("ball", mat("brass2", "#e2ac3c", .28, metal=.75), C + q * .034 + Vector((1, 0, 0)) * math.cos(t) * .29 + up * math.sin(t) * .29, (.03, .03, .03), seg=12)
FONT = os.environ.get("CT_FONT", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf")
# 名字: (画法, 画面宽, 高, 中心抬多少)
BOX = {"settlement": (.80, .86, .20), "city": (1.12, 1.24, .36), "road": (.92, .82, .03), "ship": (.86, .92, .25), "robber": (.76, .84, .22), "pirate": (.86, .92, .25), "token": (.70, .62, .0), "sign": (.76, .80, .34)}
SCALE = {"settlement": 1.7, "city": 1.7, "road": 1.45, "token": 1.45}
def jobs():
    for c in COLORS:
        yield f"settlement-{c}", "settlement", lambda c=c: settlement(c)
        yield f"city-{c}", "city", lambda c=c: city(c)
        for i, a in enumerate((math.pi / 2, math.pi / 6, -math.pi / 6)): yield f"road{i}-{c}", "road", lambda c=c, a=a: road(c, a)
        for i, a in enumerate((math.pi / 2 - .25, math.pi / 6, -math.pi / 6)): yield f"ship{i}-{c}", "ship", lambda c=c, a=a: ship(c, a)
    yield "frame", "settlement", frame; yield "shell", "city", lambda: city(None, 1); yield "scaf-a", "settlement", lambda: scaffold(.42, .44, .42); yield "scaf-b", "city", lambda: scaffold(.66, .60, .72)
    for i in range(6): yield f"sign-{i}", "sign", lambda i=i: sign(i)
    yield "robber", "robber", robber; yield "pirate", "pirate", pirate
    for n in (2, 3, 4, 5, 6, 8, 9, 10, 11, 12): yield f"token-{n}", "token", lambda n=n: token(n)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        reset(); f(); k in ("sign",) or nm.startswith("scaf") or catcher(); w, h, up = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * SCALE.get(k, 1.25)); print("ok", nm, flush=True)
