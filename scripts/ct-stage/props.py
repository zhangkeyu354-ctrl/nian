"""资源、骰子、港口：python3 props.py 输出目录 [名字…]"""
import sys, math, random, numpy as np
from kit import *
from tiles import blob, rock
from mathutils import Matrix, Euler
def log(r, L, loc, rot, seed=0):
    bark = mat("bark", "#6e4526", .95, bump=1.2, scale=26, vary=.18); cut = mat("cut", "#e0b277", .7, bump=.3, scale=60); ring = mat("ring", "#b98147", .8)
    o = [prim("cyl", bark, (0, 0, 0), (r * 2, r * 2, L), bevel=.008, seg=26)]
    for k in (-1, 1): o += [prim("cyl", cut, (0, 0, k * L / 2), (r * 1.72, r * 1.72, .012), seg=26), prim("torus", ring, (0, 0, k * (L / 2 + .005)), (r * 1.0, r * 1.0, .02), r2=.09), prim("torus", ring, (0, 0, k * (L / 2 + .005)), (r * .5, r * .5, .02), r2=.14)]
    j = join(o, "log"); j.rotation_euler = rot; j.location = loc; return j
def wood():
    r = .125
    for i, (x, z) in enumerate(((-.255, r), (0, r), (.255, r), (-.128, r * 2.74), (.128, r * 2.74), (0, r * 4.48))): log(r, .56 + (i % 3) * .05, (x, (i % 2) * .03, z), (math.pi / 2 + .0, 0, 0), i)
    prim("ball", mat("leafb", "#3f9a35", .8, bump=.6), (.18, -.40, .36), (.17, .05, .10), (0, .5, 0)); prim("ball", mat("leafb", "#3f9a35", .8, bump=.6), (.28, -.41, .44), (.15, .05, .08), (0, -.7, 0))
def brick():
    ms = [mat("bk%d" % i, c, .9, bump=.9, scale=22) for i, c in enumerate(("#a5361b", "#bb4722", "#8d2a16", "#c4552b"))]; rng = random.Random(3); mor = mat("mortar", "#d8c6a8", .95, bump=.5)
    def b(x, y, z, a=0): prim("box", rng.choice(ms), (x, y, z), (.33, .20, .125), (rng.uniform(-.01, .01), rng.uniform(-.01, .01), a + rng.uniform(-.05, .05)), bevel=.018)
    for z in range(3):
        for x in (-.18, .18):
            for y in (-.11, .11):
                if z == 2 and x > 0 and y < 0: continue
                b(x + (.03 if z % 2 else -.01), y, .065 + z * .135)
    b(-.10, .02, .065 + 3 * .135, .5); b(.36, -.32, .065, .7)
def wool():
    """一大团毛线，插两根棒针"""
    ms = [mat("yarn%d" % i, c, .95, bump=1.1, scale=70, sheen=1) for i, c in enumerate(("#f3e6cb", "#eadab9", "#fbf2de"))]; rng = random.Random(8); C = Vector((0, 0, .36)); prim("ball", ms[1], C, (.66, .66, .66)); s = []
    for g in range(7):   # 一束一束绕，每束几圈平行的线
        n = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(); q = n.to_track_quat("Z", "Y").to_euler()
        for k in range(-4, 5): h = k * .036; R = math.sqrt(max(.01, .345 ** 2 - h * h)) + g * .003; s.append(prim("torus", ms[(g + k) % 3], C + n * h, (R * 2, R * 2, .15), q, r2=.032 / R / 1.2))
    nd = mat("needle", "#b06a2c", .4, coat=.6)
    for sx in (-1, 1): A = C + Vector((-.44 * sx, .12, .40)); B = C + Vector((.30 * sx, -.05, -.24)); d = A - B; prim("cyl", nd, (A + B) / 2, (.034, .034, d.length), d.to_track_quat("Z", "Y").to_euler(), seg=14); prim("ball", mat("knob", "#b3231a", .3, coat=.8), A, (.085, .085, .085))
def wheat():
    st = mat("straw", "#dca33a", .8, bump=.5, scale=60, vary=.15); gr = mat("grain", "#f0b83c", .7, vary=.18, bump=.4); rb = mat("rib", "#a4271b", .7, bump=.3); rng = random.Random(2); s = []; g = []
    for i in range(120):
        a = rng.uniform(0, 6.283); q = math.sqrt(rng.random()); bx, by = math.cos(a) * q, math.sin(a) * q; top = Vector((bx * .36, by * .26, .80 - q * .12 + rng.uniform(-.05, .05))); mid = Vector((bx * .10, by * .09, .34)); bot = Vector((bx * .21, by * .18, .015))
        for A, B in ((bot, mid), (mid, top)):
            d = B - A; o = prim("cyl", st, (A + B) / 2, (.014, .014, d.length), d.to_track_quat("Z", "Y").to_euler(), seg=6); s.append(o)
        d = (top - mid).normalized(); up = d.to_track_quat("Z", "Y").to_euler(); x = d.orthogonal().normalized(); y = d.cross(x)
        for k in range(9): c = top + d * (k * .022 - .03) + (x * math.cos(k * 2.1) + y * math.sin(k * 2.1)) * .017; g.append(prim("ball", gr, c, (.028, .028, .046), up, seg=8))
    join(s, "s"); join(g, "g"); prim("torus", rb, (0, 0, .34), (.28, .25, .22), r2=.17); prim("ball", rb, (.05, -.13, .35), (.09, .05, .07), (0, .5, 0)); prim("ball", rb, (-.05, -.13, .35), (.09, .05, .07), (0, -.5, 0))
def ore():
    ms = [mat("ore%d" % i, c, .55, bump=1.0, scale=14, spec=.5) for i, c in enumerate(("#6f7b8c", "#566172", "#8894a4"))]; cr = mat("crys", "#5b8fc4", .18, spec=.8, metal=.25, coat=1); rng = random.Random(6)
    for i, (x, y, z, s) in enumerate(((-.17, .06, .17, .42), (.17, .08, .16, .40), (0, -.16, .13, .34), (.0, .08, .37, .36), (-.32, -.17, .07, .18), (.33, -.15, .08, .2))): o = blob(ms[i % 3], i + 3, .45, 3, .7); o.scale = (s, s * .9, s * .85); o.location = (x, y, z); o.rotation_euler = (rng.random() * 3, rng.random() * 3, 0)
    for (x, y, z, a, t, L) in ((-.07, -.24, .34, -2.0, 1.0, .40), (.06, -.23, .38, -1.0, 1.1, .50), (.0, -.29, .24, -1.5, .75, .30), (.19, -.18, .30, -.5, .95, .32), (-.20, -.18, .28, -2.6, .95, .30), (-.02, .0, .55, -1.7, 1.2, .30), (.10, .02, .53, -.7, 1.0, .24)): d = Vector((math.cos(a) * math.cos(t), math.sin(a) * math.cos(t), math.sin(t))); c = Vector((x, y, z)); e = d.to_track_quat("Z", "Y").to_euler(); w = L * .34; prim("cyl", cr, c, (w, w, L), e, seg=6, smooth=False); prim("cone", cr, c + d * (L / 2 + w * .35), (w, w, w * .7), e, seg=6, smooth=False)
# ---------- 骰子 ----------
FACE = {1: (0, 0, 0), 2: (-math.pi / 2, 0, 0), 3: (0, math.pi / 2, 0), 4: (0, -math.pi / 2, 0), 5: (math.pi / 2, 0, 0), 6: (math.pi, 0, 0)}   # 转到哪面朝上
PIPS = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, 1), (-1, 1), (1, -1)], 5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], 6: [(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)]}
def die(kind):
    body, pip = {"a": ("#f1e2bd", "#7c120c"), "b": ("#8c0f0a", "#f6e8c6")}[kind]; b = mat("die" + kind, body, .42, spec=.35, coat=.22, bump=.06, scale=8); p = mat("pip" + kind, pip, .5); o = [prim("box", b, (0, 0, 0), (.5, .5, .5), bevel=.07)]
    for n, r in FACE.items():
        R = Euler(r).to_matrix().inverted()
        for x, y in PIPS[n]: o.append(prim("cyl", p, R @ Vector((x * .125, y * .125, .2505)), (.125 if n == 1 else .098, .125 if n == 1 else .098, .006), R.to_euler(), seg=24))
    return join(o, "die")
ROLL = 18
def dice(kind, n, out):
    """骰子滚停的一串画面：最后一张停稳。转法和前端走的路线对得上。"""
    reset(); o = die(kind); o.rotation_mode = "QUATERNION"; yaw = (-.42 if kind == "a" else .33) + (n % 3 - 1) * .1; E = Matrix.Rotation(yaw, 3, "Z") @ Euler(FACE[n]).to_matrix(); ax = Vector((-.25, 1, 0) if kind == "a" else (.3, 1, 0)).normalized()
    for f in range(ROLL):
        t = f / (ROLL - 1); a = -((1 - t) ** 1.35) * math.pi * 3; M = Matrix.Rotation(a, 3, ax) @ Matrix.Rotation(a * .35, 3, "Z") @ E; o.rotation_quaternion = M.to_quaternion(); z = max(abs((M @ Vector((x, y, w)))[2]) for x in (-.22, .22) for y in (-.22, .22) for w in (-.22, .22)) + .03; o.location = (0, 0, z)
        shoot(os.path.join(out, f"die{kind}{n}-{f:02d}.png"), 1, 1, 0, .25, ppu=170)
# ---------- 港口：从两个顶点伸出去的木栈桥，尽头一个平台 ----------
def pier(k):
    a = math.radians(60 * k); ca, sa = math.cos(a), math.sin(a); W = lambda u, w, z=0: Vector((u * ca - w * sa, u * sa + w * ca, z)); rng = random.Random(k); pl = [mat("pl%d" % i, c, .85, bump=.7, scale=30) for i, c in enumerate(("#a8733f", "#94602f", "#b98450"))]; po = mat("post", "#5f3d22", .9, bump=.6)
    for s in (-1, 1):   # 顶点在 (0, ±.5)，平台在 (.52, 0)
        A, B = W(.04, s * .5), W(.42, s * .16); d = B - A; L = d.length; r = math.atan2(d.y, d.x); n = 9
        for i in range(n): c = A + d * ((i + .5) / n); prim("box", rng.choice(pl), (c.x, c.y, .055 + rng.uniform(-.003, .003)), (L / n * .84, .13 + rng.uniform(-.01, .01), .018), (0, 0, r + rng.uniform(-.05, .05)), bevel=.003)
        for i in (.12, .5, .88):
            for q in (-1, 1): c = A + d * i + Vector((-d.y, d.x, 0)).normalized() * q * .06; prim("cyl", po, (c.x, c.y, .02), (.026, .026, .14), seg=10, bevel=.003)
    for i in range(6): c = W(.55 + (i - 2.5) * .066, 0); prim("box", rng.choice(pl), (c.x, c.y, .062), (.058, .44, .02), (0, 0, a + rng.uniform(-.02, .02)), bevel=.003)
    for u in (.38, .72):
        for w in (-.2, .2): c = W(u, w); prim("cyl", po, (c.x, c.y, .04), (.034, .034, .2), seg=10, bevel=.004)
JOBS = {"wood": wood, "brick": brick, "wool": wool, "wheat": wheat, "ore": ore}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, f in JOBS.items():
        if want and nm not in want: continue
        reset(); f(); shoot(os.path.join(out, nm + ".png"), 1.12, 1.12, 0, .38 if nm != "wood" else .36, ppu=300 if nm != "wood" else 255); print("ok", nm, flush=True)
    for k in range(6):
        if want and f"pier{k}" not in want: continue
        reset(); pier(k); a = math.radians(60 * k); shoot(os.path.join(out, f"pier{k}.png"), 2, 2, 0, 0); print("ok pier", k, flush=True)
    for kind in "ab":
        for n in range(1, 7):
            if want and f"die{kind}{n}" not in want: continue
            dice(kind, n, out); print("ok die", kind, n, flush=True)
