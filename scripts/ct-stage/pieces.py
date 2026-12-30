"""棋子：python3 pieces.py 输出目录 [名字…]。脚下正中落在画面固定的一点（见 BOX）。"""
import sys, math, random, numpy as np
from kit import *
import tiles
from tiles import blob, rock
COLORS = {"red": ("#a01210", "#6a0b08"), "blue": ("#1550b0", "#0d2f70"), "white": ("#f1ede2", "#b9b2a1"), "orange": ("#e06a00", "#963f02"), "green": ("#1c7a2c", "#0f4a19"), "purple": ("#7a3bb0", "#4c1f77")}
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
def settlement(c):
    p = pal(c); base(.2, p); prim("box", p["stone"], (0, .01, .045), (.27, .22, .06), bevel=.006); prim("box", p["wall"], (0, .01, .12), (.25, .2, .12), bevel=.004)
    gwall(0, .01, .18, .25, .2, .13, p["wall"], 1); gable(0, .01, .18, .25, .2, .13, p["roof"], axis=1)
    for x in (-.118, .118): prim("box", p["beam"], (x, -.092, .125), (.02, .012, .13))
    prim("box", p["beam"], (0, -.092, .184), (.25, .012, .016)); prim("box", p["door"], (-.045, -.094, .10), (.058, .012, .09)); prim("box", p["win"], (.055, -.093, .125), (.05, .01, .045)); prim("box", p["win"], (0, -.093, .225), (.035, .01, .035))
    prim("box", p["stone"], (.075, .06, .31), (.05, .05, .13), bevel=.005)
def city(c):
    p = pal(c); base(.31, p); prim("box", p["stone"], (0, .01, .06), (.48, .32, .09), bevel=.008)
    prim("box", p["wall"], (.10, .0, .17), (.25, .23, .16), bevel=.004); gwall(.10, 0, .25, .25, .23, .13, p["wall"], 0); gable(.10, 0, .25, .25, .23, .13, p["roof"], axis=0)
    prim("box", p["wall"], (-.13, .02, .23), (.18, .19, .28), bevel=.004); prim("box", p["stone"], (-.13, .02, .375), (.21, .22, .03), bevel=.004)
    o = prim("cone", p["roof"], (-.13, .02, .50), (.30, .30, .23), (0, 0, math.pi / 4), seg=4, smooth=False); prim("cyl", p["beam"], (-.13, .02, .67), (.012, .012, .14), seg=8)
    mesh("flag", [(-.13, .02, .735), (-.13, .02, .665), (-.02, .01, .70)], [(0, 1, 2)], p["deep"], False)
    for x, z in ((-.17, .26), (-.09, .26), (-.17, .18), (-.09, .18), (.05, .19), (.15, .19)): prim("box", p["win"], (x, -.078 if x < 0 else -.118, z), (.035, .012, .05))
    prim("box", p["door"], (.10, -.155, .055), (.07, .012, .07)); [prim("box", p["stone"], (x, -.14, .115), (.035, .03, .035), bevel=.003) for x in (-.21, -.14, -.07, 0, .07, .14, .21)]
def road(c, ang=0):
    p = pal(c); L = .70; rng = random.Random(4); ca, sa = math.cos(ang), math.sin(ang); R = lambda u, w, z: (u * ca - w * sa, u * sa + w * ca, z)
    prim("box", p["deep"], R(0, 0, .02), (L, .135, .04), (0, 0, ang), bevel=.012)
    n = 9
    for i in range(n): prim("box", p["roof"], R((i - (n - 1) / 2) * L / n * .985, 0, .048 + rng.uniform(-.002, .002)), (L / n * .86, .115 + rng.uniform(-.006, .006), .024), (0, 0, ang + rng.uniform(-.03, .03)), bevel=.006)
    for k in (-1, 1): prim("box", p["deep"], R(0, k * .058, .066), (L * .98, .02, .022), (0, 0, ang), bevel=.005)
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
    red = n in (6, 8); d = mat("disc", "#f3dca6", .55, bump=.12, scale=18, coat=.35); r = mat("discr", "#b88d4f", .5, bump=.3)
    prim("cyl", r, (0, 0, .025), (.60, .60, .05), bevel=.014, seg=64); prim("cyl", d, (0, 0, .046), (.535, .535, .03), bevel=.008, seg=64)
    ink = mat("inkr", "#b3140c", .5) if red else mat("ink", "#2b2019", .5); f = bpy.data.fonts.load(FONT)
    def text(t, x, y, s):
        c = bpy.data.curves.new("t", "FONT"); c.body = t; c.font = f; c.size = s; c.align_x = "CENTER"; c.align_y = "CENTER"; c.extrude = .003; o = bpy.data.objects.new("t", c); o.location = (x, y, .064); o.scale = (1, 1.12, 1); o.data.materials.append(ink); bpy.context.scene.collection.objects.link(o)
    text(str(n), 0, .045, .36 if red else .325); k = 6 - abs(7 - n)
    for i in range(k): prim("cyl", ink, ((i - (k - 1) / 2) * .052, -.165, .063), (.036, .036, .008), seg=16)
FONT = os.environ.get("CT_FONT", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf")
# 名字: (画法, 画面宽, 高, 中心抬多少)
BOX = {"settlement": (.72, .72, .13), "city": (1.0, .98, .27), "road": (.92, .82, .03), "ship": (.86, .92, .25), "robber": (.76, .84, .22), "pirate": (.86, .92, .25), "token": (.70, .62, .0)}
def jobs():
    for c in COLORS:
        yield f"settlement-{c}", "settlement", lambda c=c: settlement(c)
        yield f"city-{c}", "city", lambda c=c: city(c)
        for i, a in enumerate((math.pi / 2, math.pi / 6, -math.pi / 6)): yield f"road{i}-{c}", "road", lambda c=c, a=a: road(c, a)
        for i, a in enumerate((math.pi / 2 - .25, math.pi / 6, -math.pi / 6)): yield f"ship{i}-{c}", "ship", lambda c=c, a=a: ship(c, a)
    yield "robber", "robber", robber; yield "pirate", "pirate", pirate
    for n in (2, 3, 4, 5, 6, 8, 9, 10, 11, 12): yield f"token-{n}", "token", lambda n=n: token(n)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        reset(); f(); catcher(); w, h, up = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * 1.25); print("ok", nm, flush=True)
