"""树丛、木牌和岛上的东西：python3 things.py 输出目录 [只渲某几个名字]"""
import sys; from ldkit import *
out = sys.argv[1]; only = sys.argv[2:]
G = ["#2f6b2c", "#3d7f31", "#548f35", "#6fa53d", "#2a5f3a"]
def leafy(x, y, k, col, z=0):
    """宽叶丛：一圈弯下来的叶子"""
    n = rnd.randint(8, 11); m = paint(col, .55, .1, 6, .1)
    for i in range(n):
        a = i / n * 6.283 + rnd.uniform(-.15, .15); L = k * rnd.uniform(.8, 1.1); V, F = [], []; up = rnd.uniform(.5, .8)
        for j in range(7):
            t = j / 6; r = L * t; h = L * (up * math.sin(t * 2.2) - .28 * t * t); w = L * .24 * math.sin(math.pi * min(1, .12 + t * .88)); c, s = math.cos(a), math.sin(a)
            V += [(x + c * r - s * w, y + s * r + c * w, z + h - w * .35), (x + c * r, y + s * r, z + h), (x + c * r + s * w, y + s * r - c * w, z + h - w * .35)]
        for j in range(6): q = j * 3; F += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
        mesh(V, F, m, True)
def crown(x, y, z, r, col):
    """一棵树冠：一堆揉过的球"""
    m = [paint(mix(col, c, t), .85, .12, 9, .35) for c, t in (("#163f1c", .3), ("#b5cf58", .22), (col, 0))]; ball(x, y, z, r * .78, m[0], (1, 1, .8), 3, .05)
    for i in range(15): a = i * 2.4; h = 1 - i / 14; q = math.sqrt(1 - (h * .95) ** 2); ball(x + math.cos(a) * q * r * .72, y + math.sin(a) * q * r * .72, z + h * r * .62, r * rnd.uniform(.3, .4), m[1 if h > .55 else 2 if h > .2 else 0], (1, 1, .85), 2, .07)
def bush(x, y, r, col, z=0):
    """一团灌木：几个揉过的球挤在一起，个头不一"""
    for i in range(5): a = i * 2.4 + rnd.random(); q = r * (.55 if i else 0); ball(x + math.cos(a) * q, y + math.sin(a) * q, z + r * (.75 if i == 0 else .42), r * rnd.uniform(.5, .75), paint(mix(col, rnd.choice(["#a9c653", "#1d4a22"]), rnd.uniform(0, .3)), .9, .14, 12, .45), (1, 1, .85), 2, .1)
def rim(col, n=22, R=.77, k=.105):
    """贴着格子边长的灌木和草叶，看得出是六边形"""
    for i in range(n):
        t = i / n * 6; j = int(t); f = t - j; a, b = math.radians(60 * j), math.radians(60 * (j + 1)); q = R * rnd.uniform(.93, 1.03); x, y = q * (math.cos(a) * (1 - f) + math.cos(b) * f), q * (math.sin(a) * (1 - f) + math.sin(b) * f)
        if i % 4 == 2: leafy(x, y, k * 1.9, rnd.choice(["#6fa53d", "#4f9436", "#86b545"]))
        else: bush(x, y, k * rnd.uniform(.85, 1.25), rnd.choice(G))
def fill(n=13):
    for i in range(n): a = i * 2.4; r = .58 * math.sqrt((i + .5) / n); bush(math.cos(a) * r, math.sin(a) * r, rnd.uniform(.12, .17), rnd.choice(G[:3] + G[4:]))
def floor(): hexagon(.84, -.03, .05, paint("#2f5a26", .95, .2, 6, .4), .02)
def flowers(n, col):
    for _ in range(n): a, r = rnd.uniform(0, 6.283), rnd.uniform(.3, .7); x, y = math.cos(a) * r, math.sin(a) * r; [ball(x + math.cos(b) * .03, y + math.sin(b) * .03, .3, .024, paint(col, .6), (1, 1, .5), 1) for b in (0, 1.57, 3.14, 4.71)]; ball(x, y, .315, .018, paint("#f7d95a", .6), sub=1)
def clump(i):
    rnd.seed(40 + i); floor(); rim(G[i % 5]); fill(); g = lambda: rnd.choice(G)
    if i in (0, 4): crown(-.24, .12, .42, .4, g()); crown(.3, -.05, .36, .34, g()); crown(-.02, -.36, .24, .26, g()); leafy(.42, .4, .3, "#6fa53d")
    elif i in (1, 6): palm(-.05, .1, 1.05, .12); palm(.32, -.1, .8, .2); leafy(-.38, -.22, .4, "#4f9436"); leafy(.2, -.44, .34, "#79ab3f"); crown(-.42, .32, .2, .24, g())
    elif i in (2, 7): leafy(0, .02, .56, "#3f8a3a"); leafy(-.45, .22, .36, "#6fa53d"); leafy(.44, .2, .38, "#2f7a3c"); leafy(.22, -.42, .36, "#7fae45"); leafy(-.32, -.38, .34, "#478f38"); crown(.1, .5, .2, .22, g()); flowers(5, "#e8604a" if i == 2 else "#f3ead2")
    elif i == 3: crown(0, .08, .46, .5, "#3d7f31"); crown(-.44, -.24, .22, .25, g()); crown(.46, -.26, .24, .25, g()); leafy(0, -.46, .32, "#79ab3f")
    else: crown(.2, .2, .4, .4, g()); palm(-.3, .02, .95, -.12); leafy(.34, -.34, .4, "#5c9b38"); leafy(-.3, -.42, .34, "#3f8a3a")
def glade(tint="#b99a5e"):
    """向导看得到东西的那种格子：树丛围着一块空地"""
    hexagon(.84, -.03, .05, paint("#2f5a26", .95, .2, 6, .4), .02); hexagon(.7, 0, .03, paint(tint, .95, .14, 8, .3), .01); rim(G[1], 24, .82, .1)
def tile(edge, top="#f3e3bd"):
    hexagon(.88, 0, .13, grain(edge), .035); hexagon(.79, .1, .05, paint(top, .7, .05, 5, .12, (1, 6, 6)), .02)
    for i in range(6): a = math.radians(60 * i); ball(math.cos(a) * .83, math.sin(a) * .83, .13, .026, mat("nail", "#c9a24e", .3, 1), (1, 1, .6), 2)
# ── 东西 ──
def lid(x, y, z, w, d, m, band):
    n = 12; f = lambda r, X: [(X, y + math.cos(math.pi * i / n) * r, z + math.sin(math.pi * i / n) * r * .8) for i in range(n + 1)]; r = d / 2
    for a, b, R, mm in ((x - w / 2, x + w / 2, r, m), (x - w / 2 - .012, x - w / 2 + .08, r + .02, band), (x + w / 2 - .08, x + w / 2 + .012, r + .02, band), (x - .045, x + .045, r + .02, band)):
        A, B = f(R, a), f(R, b); k = n + 1; mesh(A + B, [list(range(k)), list(range(2 * k - 1, k - 1, -1))] + [(i, i + k, i + k + 1, i + 1) for i in range(n)], mm)
def chest(col, wood, z=0, mark=None, shut=False):
    """宝箱；shut 是还没打开的样子"""
    w = grain(wood); b = mat("band", col, .3, 1 if mark is None else 0, .5); d = .46
    box(0, 0, z, .74, d, .3, w, .03)
    for s in (-.35, 0, .35): box(s, 0, z - .003, .09 if s else .09, d + .035, .31, b, .012)
    box(0, 0, z + .25, .78, d + .03, .05, b, .012)
    o0 = set(bpy.data.objects); lid(0, 0, z + .3, .74, d, w, b); L = [o for o in bpy.data.objects if o not in o0]
    piv = Vector((0, d / 2, z + .3)); M = __import__("mathutils").Matrix; R = M.Translation(piv) @ M.Rotation(math.radians(0 if shut else -62), 4, "X") @ M.Translation(-piv)
    for o in L: o.matrix_world = R @ o.matrix_world
    g = mat("coin", "#f2b93b", .22, 1); box(0, 0, z + .28, .64, d - .08, .02, paint("#3a2114"), 0)
    for _ in range(0 if shut else 60): X, Y = rnd.uniform(-.29, .29), rnd.uniform(-.17, .17); cyl(X, Y, z + .29 + .11 * (1 - (X / .33) ** 2) * (1 - (Y / .24) ** 2), .055, .016, g, .004, (rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), 0), 16)
    for X, Y, c in () if shut else ((-.14, -.05, "#d8324a"), (.12, .03, "#2fa38a"), (.2, -.1, "#4a78d0")): ball(X, Y, z + .42, .05, mat("gem", c, .08, 0, 1), (1, 1, .9), 1)
    f = -d / 2 - .03; box(0, f, z + .14, .15, .03, .16, mat("lock", "#f0c75a", .25, 1), .02); ball(0, f - .018, z + .225, .022, paint("#2a1a10"), sub=2)
    if mark == "leaf":
        for s in (-1, 1): o = ball(s * .22, f + .005, z + .16, .075, paint("#f4efdc", .5), (.55, .16, 1.1), 3, rot=(0, .5, 0))
    if mark == "wave":
        for s in (-1, 1):
            for j in (0, 1): P = [(s * .22 - .08 + i * .02, f + .008, z + .11 + j * .075 + .022 * math.sin(i * 1.57)) for i in range(9)]; [rod(a, b_, .013, paint("#f4efdc", .5), 6) for a, b_ in zip(P, P[1:])]
def spring():
    for i in range(13): a = i / 13 * 6.283; ball(math.cos(a) * .46, math.sin(a) * .42, .06, rnd.uniform(.1, .135), paint(rnd.choice(["#b9b3a4", "#a29c8e", "#cbc4b2"]), .9, .12, 9, .4), (1.1, 1, .8), 2, .1)
    cyl(0, 0, .02, .43, .07, mat("pool", "#2fb4cf", .05, 0, 1), 0, n=48).scale = (1, .92, 1)
    for r in (.13, .25, .36): bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.009, location=(0, 0, .092), major_segments=48, minor_segments=8); o = bpy.context.object; o.scale = (1, .92, .6); done(o, mat("ring", "#dff7f7", .2), 0, True)
    for t in range(6): ball(0, 0, .12 + t * .055, .075 - t * .009, mat("jet", "#bff0f6", .08, 0, 1), sub=3)
    for i in range(7): a = i / 7 * 6.283; ball(math.cos(a) * .15, math.sin(a) * .15, .24 + .05 * (i % 2), .028, mat("jet", "#bff0f6", .08, 0, 1), sub=2)
    leafy(-.44, .3, .24, "#4f9436"); leafy(.47, .24, .2, "#6fa53d")
def trap():
    cyl(0, 0, -.0, .47, .03, paint("#1f130c", 1), 0, n=40).scale = (1, .92, 1)
    for i in range(22): a = i / 22 * 6.283; ball(math.cos(a) * .5, math.sin(a) * .46, .04, rnd.uniform(.05, .09), paint(rnd.choice(["#7a5433", "#8d6540", "#5d3d24"]), .95, .2, 9, .4), (1.2, 1, .7), 2, .14)
    m = grain("#d9b27a")
    for X, Y, h in ((-.24, .06, .4), (0, .2, .44), (.25, .08, .4), (-.12, -.16, .36), (.14, -.18, .38), (0, 0, .5)): cyl(X, Y, .02, .062, h, m, 0, n=10, r2=.004); cyl(X, Y, .02 + h * .8, .0135, h * .2, paint("#b2402c", .6), 0, n=10, r2=.004)
def curse():
    st = paint("#6d5b86", .8, .16, 8, .4); bone = paint("#efe6cf", .7, .08, 9, .2); dk = paint("#1d1226", .8)
    cyl(0, 0, 0, .36, .1, st, .02, n=8, r2=.32); cyl(0, 0, .1, .25, .12, st, .015, n=8)
    ball(0, 0, .44, .25, bone, (1, .95, .92), 4); box(0, -.1, .2, .24, .22, .13, bone, .04)
    for s in (-1, 1): ball(s * .1, -.205, .43, .068, dk, (1, .5, 1.05), 3); ball(s * .1, -.232, .43, .02, mat("eye", "#c64be0", .3), sub=2)
    ball(0, -.235, .33, .028, dk, (.9, .5, 1.3), 2)
    for i in range(4): box(-.075 + i * .05, -.212, .205, .012, .012, .08, dk, 0)
    for s in (-1, 1): P = [(s * .2, 0, .55), (s * .33, 0, .63), (s * .37, 0, .77), (s * .3, 0, .88)]; [rod(a, b, .052 - i * .014, paint("#4a3560", .5), 10) for i, (a, b) in enumerate(zip(P, P[1:]))]
    for i in range(3): ball(-.27 + i * .27, -.31, .06, .035, paint("#8e4fb0", .4), sub=2)
def amulet():
    st = paint("#c6b48e", .85, .14, 9, .35); cyl(0, .02, 0, .36, .09, st, .02, n=8); cyl(0, .02, .09, .27, .08, st, .015, n=8)
    g, j = mat("agold", "#e9b646", .22, 1), mat("jade", "#2fb27c", .12, 0, 1); rx = (math.radians(66), 0, 0)
    def ring(R, r, m, z): bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=(0, 0, z), rotation=rx, major_segments=48); done(bpy.context.object, m, 0, True)
    ring(.24, .05, g, .46); cyl(0, 0, .43, .21, .05, j, .015, rx, 40); ring(.1, .025, g, .475); ball(0, -.03, .475, .062, mat("ruby", "#e0483a", .08, 0, 1), sub=3)
    for i in range(8): a = i / 8 * 6.283; ball(math.cos(a) * .24, -math.sin(a) * .1 - .045, .46 + math.sin(a) * .22, .024, j, sub=2)
    for s in (-1, 1): P = [(s * .08, .08, .69), (s * .2, .16, .6), (s * .3, .16, .4), (s * .33, .06, .2)]; [rod(a, b, .016, paint("#a8392b", .8), 8) for a, b in zip(P, P[1:])]
def boat(sea=True):
    """sea：船底下那一小片水；结算时开走的船不要"""
    w, w2 = grain("#a8673a"), grain("#7d4726"); n = 14; V = []; L = .62
    prof = lambda t: .27 * (1 - abs(t) ** 2.6)
    for z, k in ((.05, .62), (.27, 1)):
        for s in (1, -1): V += [(L * (-1 + 2 * i / n) * (1 if z > .1 else .86), s * prof(-1 + 2 * i / n) * k - .1, z + (.1 * abs(-1 + 2 * i / n) ** 3 if z > .1 else 0)) for i in range(n + 1)]
    k = n + 1; F = [(i, i + 1, 2 * k + i + 1, 2 * k + i) for i in range(n)] + [(k + i + 1, k + i, 3 * k + i, 3 * k + i + 1) for i in range(n)] + [(i + 1, i, k + i, k + i + 1) for i in range(n)]
    if sea: cyl(0, -.08, -.0, .8, .03, mat("sea", "#2b9fb0", .08, 0, 1), 0, n=56).scale = (1, .62, 1)
    o = mesh(V, F, w, True); q = o.modifiers.new("s", "SOLIDIFY"); q.thickness = .035
    top = V[2 * k:3 * k], V[3 * k:]
    for P in top: [rod(a, b, .024, w2, 8) for a, b in zip(P, P[1:])]
    for X in (-.28, .28): box(X, -.1, .2, .1, .42 - abs(X) * .3, .03, w2, .008)
    rod((0, -.1, .06), (0, -.1, 1.12), .026, w2); rod((-.02, -.1, .4), (.5, -.12, .42), .018, w2)
    sail = paint("#fbf1da", .8, .04, 4, .1); red = paint("#d9482e", .75, .05)
    def cloth(a, b, c, m, bulge=.1, N=8):
        V, F = [], []; a, b, c = Vector(a), Vector(b), Vector(c)
        for i in range(N + 1):
            for j in range(N + 1 - i): u, v = i / N, j / N; p = a * (1 - u - v) + b * u + c * v; p.y -= bulge * 9 * u * v * (1 - u - v) * 1.5 + bulge * .5 * u * (1 - u); V.append(p)
        ix = lambda i, j: sum(N + 1 - t for t in range(i)) + j
        for i in range(N):
            for j in range(N - i):
                F.append((ix(i, j), ix(i + 1, j), ix(i, j + 1)))
                if j < N - i - 1: F.append((ix(i + 1, j), ix(i + 1, j + 1), ix(i, j + 1)))
        mesh(V, F, m, True)
    cloth((.035, -.1, .45), (.5, -.12, .45), (.035, -.1, 1.08), sail); cloth((-.035, -.1, 1.02), (-.52, -.1, .42), (-.035, -.1, .42), red, .08); mesh([(0, -.1, 1.12), (.2, -.12, 1.17), (0, -.1, 1.23)], [(0, 1, 2)], red)
def flask(kind):
    """水壶：满、空、摔坏"""
    m = {"full": mat("fl", "#2f7f92", .3, 0, .6), "empty": mat("fe", "#8f9a92", .6), "gone": paint("#5a5148", .9)}[kind]; belt = paint("#b8763f" if kind == "full" else "#7b6a58", .7); rx = (math.radians(58), 0, 0)
    o = cyl(0, 0, .3, .52, .3, m, .1, rx, 48); bpy.ops.mesh.primitive_torus_add(major_radius=.52, minor_radius=.055, location=(0, 0, .45), rotation=rx, major_segments=56); done(bpy.context.object, belt, 0, True)
    f = Vector((0, -math.sin(rx[0]), math.cos(rx[0]))); u = Vector((0, math.cos(rx[0]), math.sin(rx[0]))); c = Vector((0, 0, .45)); rod(c + u * .5, c + u * .68, .12, m, 20); rod(c + u * .66, c + u * .8, .15, belt, 20)
    if kind == "full":
        P = [(0, .27), (.09, .1), (.15, -.04), (.13, -.16), (0, -.22), (-.13, -.16), (-.15, -.04), (-.09, .1)]; C = kit.curve(P, 5); q = c + f * .165; mesh([q + Vector((a * 1.35, 0, 0)) + u * b * 1.35 for a, b in C], [list(range(len(C)))], paint("#e9fbfa", .4))
    if kind == "gone":
        for a, b in (((-.28, .28), (.28, -.28)), ((-.28, -.28), (.28, .28))): q = c + f * .17; rod(q + Vector((a[0], 0, 0)) + u * a[1], q + Vector((b[0], 0, 0)) + u * b[1], .055, paint("#d9482e", .6), 12)
def leafbit(col): leafy(0, 0, .0, col); 
T = {**{f"clump{i}": (lambda i=i: clump(i)) for i in range(8)}, "glade": glade, "bad": lambda: glade("#8a5a48"),
     "tile": lambda: tile("#8a5a34"), "tile-start": lambda: tile("#5d6b70", "#e4e6da"), "tile-0": lambda: tile("#3f8a3a", "#f3ead0"), "tile-1": lambda: tile("#2f6fae", "#f0ead6"),
     "gold": lambda: chest("#e2ab3c", "#8f3b26"), "green": lambda: chest("#2f8f45", "#7a5230", 0, "leaf"), "blue": lambda: chest("#2d6fc0", "#7a5230", 0, "wave"),
     "gold-shut": lambda: chest("#e2ab3c", "#8f3b26", shut=True), "green-shut": lambda: chest("#2f8f45", "#7a5230", 0, "leaf", True), "blue-shut": lambda: chest("#2d6fc0", "#7a5230", 0, "wave", True), "ship": lambda: boat(False),
     "water": spring, "trap": trap, "curse": curse, "amulet": amulet, "exit": boat, **{f"flask-{k}": (lambda k=k: flask(k)) for k in ("full", "empty", "gone")}}
if __name__ == "__main__":
    for n, f in T.items():
        if only and n not in only: continue
        rnd.seed(7); sprite(264, 40, w=CELL if n.startswith(("clump", "glade", "bad", "tile")) else 1.9 if n in ("exit", "ship") else 1.6, down=.62 if n.startswith(("clump", "glade", "bad", "tile")) else .64 if n in ("water", "trap") else .72); f(); shoot(f"{out}/{n}.png")
