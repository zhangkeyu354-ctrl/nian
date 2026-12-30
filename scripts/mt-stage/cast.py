"""牌面小剧场的底子：有手有脚、会做表情的松饼，和一间纯色摄影棚。
坐标：地面 z=0，正面朝 -Y，画面大约左右 -2~2、上下 -0.6~3.9，顶上 20% 要留给牌名。"""
from muffins import *
from contextlib import contextmanager
from mathutils import Euler, Matrix
SET = {"a": ("#1767b8", "#0f4f94"), "t": ("#bd2115", "#8c170e"), "c": ("#15844c", "#0d6438")}
@contextmanager
def G(at=(0, 0, 0), rot=(0, 0, 0), k=1):
    """里面造的东西当成一整件来摆，可以一层套一层"""
    b = have(); yield; e = put(bpy.data.objects.new("g", None)); bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o not in b and o is not e and o.parent is None: o.parent = e
    e.location = at; e.rotation_euler = rot; e.scale = k if isinstance(k, tuple) else (k, k, k)

# ── 摄影棚 ──
def studio(kind, w=3.4, z=1.22, rays=False, sun=(0, 1.5, 1.42), pos=None, look=None, fov=.42, samples=30, wall=None, floor=None):
    """一整张弯下来的背景纸；rays 是背景上一圈放射的浮雕"""
    a, b = SET[kind]; a, b = wall or a, floor or b; X, Y = px(600), px(668); scene(X, Y, 5, (0, 0, 1.4), samples=int(os.environ.get("SAMP", samples)), alpha=False, exposure=-.30)
    c = bpy.context.scene.camera; H = w * Y / X; d = H / 2 / math.tan(fov / 2); c.data.type = "PERSP"; c.data.sensor_fit = "VERTICAL"; c.data.angle = fov
    p, q = Vector(pos or (0, -d, z + .13 * d)), Vector(look or (0, 0, z)); c.location = p; c.rotation_euler = (q - p).to_track_quat("-Z", "Y").to_euler()
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    def area(p, s, e, col): d = bpy.data.lights.new("a", "AREA"); d.energy = e; d.size = s; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = p; o.rotation_euler = (Vector((0, 0, 1)) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    area((-3.6, -5.2, 6.4), 1.5, 900, "#fff0da"); area((5, -5, 2.4), 4, 190, "#dbe7fa"); area((2.6, 1.5, 5.6), 1.6, 330, "#fff6e4"); area((0, -2.5, 6.5), 5, 110, "#ffffff")
    m, n = paint(a, .8, .03, 2.2, .03), 26; V, F = [], []; P = [(-9, 0), (.9, 0)] + [(1.0 + .9 * math.sin(t * pi / 2 / 8), .9 - .9 * math.cos(t * pi / 2 / 8)) for t in range(9)] + [(1.9, 9)]
    for y, h in P: V += [(-12, y, h), (12, y, h)]
    F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(P) - 1)]; mesh(V, F, m, True)
    if rays:
        r = paint(mix(a, "#ffffff", .14), .8, .02, 2, .02)
        for i in range(n // 2): t = 2 * pi * i / (n // 2); s = pi / n * .98; o = mesh([(0, 1.86, 1.5), (math.sin(t - s) * 9, 1.86, 1.5 + math.cos(t - s) * 9), (math.sin(t + s) * 9, 1.86, 1.5 + math.cos(t + s) * 9)], [(0, 1, 2)], r); x = o.modifiers.new("s", "SOLIDIFY"); x.thickness = .05
        disc(0, .0, 1.5, b)
    elif sun: cyl(sun[0], 1.86, sun[1] - .05, sun[2], .1, paint(mix(a, "#ffffff", .13), .8, .02, 2, .02), .03, (pi / 2, 0, 0), n=96)
def disc(x, y, r, col, h=.07): cyl(x, y, 0, r, h, paint(col, .6, .03, 5, .03), .025, n=72)

# ── 手和脚 ──
HOSE, GLOVE = "#2b1c17", "#fbf4e4"
def hand(p, d, pose="open", k=1, s=1, col=GLOVE, up=None):
    """卡通白手套。p 手腕，d 手指朝向，s 拇指在哪边"""
    m = mat("glove", col, .45, 0, .15); d = Vector(d).normalized()
    with G(p, (0, 0, 0), k):
        with G():
            torus(0, 0, .0, .085, .032, m); ball(0, 0, .12, .125, m, (1.02, .66, 1.05), 4)
            if pose == "open": [pipe([(x, 0, .17), (x * 1.5, -.012, .28), (x * 1.9, 0, .37 - abs(x) * .3)], .042, m) for x in (-.085, 0, .085)]; pipe([(s * .08, -.02, .08), (s * .18, -.03, .13), (s * .22, -.02, .2)], .040, m)
            elif pose == "fist": ball(0, -.02, .15, .135, m, (1, .82, .95), 4); [pipe([(x, -.1, .2), (x, -.135, .14), (x, -.1, .09)], .035, m, 6) for x in (-.075, 0, .075)]; pipe([(s * .11, -.06, .08), (s * .05, -.15, .1), (-s * .03, -.155, .11)], .034, m)
            elif pose == "point": pipe([(-s * .05, -.01, .18), (-s * .055, -.01, .3), (-s * .05, -.01, .42)], .043, m); ball(0, -.03, .15, .12, m, (1, .85, .9), 4); [pipe([(s * x, -.1, .2), (s * x, -.13, .13), (s * x, -.09, .09)], .034, m, 6) for x in (.025, .09)]; pipe([(s * .1, -.06, .07), (s * .0, -.15, .13)], .036, m)
            elif pose == "thumb": ball(0, -.02, .15, .135, m, (1, .82, .95), 4); pipe([(s * .06, -.02, .14), (s * .17, -.02, .2), (s * .2, -.02, .32)], .046, m); [pipe([(x, -.1, .2), (x, -.135, .14), (x, -.1, .09)], .035, m, 6) for x in (-.075, 0, .075)]
            else: [pipe([(x, -.03, .17), (x * 1.1, -.12, .22), (x, -.17, .15)], .040, m, 6) for x in (-.085, 0, .085)]; pipe([(s * .09, -.02, .08), (s * .13, -.12, .1), (s * .06, -.17, .12)], .038, m)
        e = bpy.data.objects[-1]; e = [o for o in bpy.data.objects if o.type == "EMPTY" and o.parent is None][-1]; e.rotation_mode = "QUATERNION"
        z = d; f = Vector(up or (0, -1, 0)); y = -(f - z * f.dot(z)); y = y.normalized() if y.length > .05 else Vector((1, 0, 0)); x = y.cross(z); e.rotation_quaternion = Matrix((x, y, z)).transposed().to_quaternion()
def limb(P, r=.05, col=HOSE): pipe(P, r, mat("hose", col, .4, 0, .3))
def shoe(x, y, z, turn=0, col="#fbf4e4", lift=0):
    with G((x, y, z), (lift, 0, turn)): ball(0, -.07, .07, .13, lacq(col), (.92, 1.5, .72), 4); box(0, -.07, 0, .2, .36, .05, lacq("#2b1c17"), .024)

# ── 脸：都贴着饼身的弧度长 ──
class Skin:
    def __init__(s, at, g): s.at, s.g = at, g
    def p(s, u, z, out=0):
        lo, hi = .05, .97
        for _ in range(16):
            t = (lo + hi) / 2; q, _, _ = s.at(0, t)
            if q.z < z: lo = t
            else: hi = t
        q, _, d = s.at(0, lo); r = max(.12, math.hypot(q.x, q.y)); a = u / r; q, _, d = s.at(a, lo); return q + d * out
    def line(s, P, r, m, out=.004): pipe([s.p(u, z, out) for u, z in P], r, m, 8)
    def fill(s, P, m, out=.012):
        cu, cz = sum(a for a, _ in P) / len(P), sum(b for _, b in P) / len(P); n = len(P); V = [s.p(cu, cz, out)]
        for k in range(1, 6): V += [s.p(cu + (a - cu) * k / 5, cz + (b - cz) * k / 5, out * (1 - (k == 5) * .9)) for a, b in P]
        F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + k * n + i, 1 + (k + 1) * n + i, 1 + (k + 1) * n + (i + 1) % n, 1 + k * n + (i + 1) % n) for k in range(4) for i in range(n)]; mesh(V, F, m, True)
def oval(cu, cz, a, b, n=28, lo=0, hi=2 * pi): return [(cu + math.cos(lo + (hi - lo) * i / n) * a, cz + math.sin(lo + (hi - lo) * i / n) * b) for i in range(n)]
def mug(at, g, eyes="dot", mouth="smile", look=(0, 0), brow=None, tear=False, blush=True, k=1.25):
    S = Skin(at, g); ink, w = mat("eye", "#1d1512", .16, 0, .8), mat("sclera", "#fffaf0", .3, 0, .5); z0 = .60 + H[g] * [.6, .62, .58, .52, .46][g]; dark = getattr(at, 'skin', ('', ''))[0] in ('#6b4029', '#8f2f2c'); pale = mat('chalk', '#fff3dc', .4, 0, .3) if dark else ink; e = [.075, .085, .095, .11, .125][g] * k; sp = [.16, .19, .22, .25, .28][g] * (.6 + .4 * k); ez = z0 + e * .35
    for q in (-1, 1):
        x = q * sp
        if eyes in ("dot", "side"): p = S.p(x + look[0] * e, ez + look[1] * e); ball(p.x, p.y, p.z, e * .74, ink, (.9, .55, 1.22), 4); ball(p.x - e * .24, p.y - e * .40, p.z + e * .36, e * .2, mat("glint", "#ffffff", .3), sub=3); ball(p.x + e * .2, p.y - e * .40, p.z - e * .3, e * .1, mat("glint", "#ffffff", .3), sub=2)
        elif eyes == "wide": p = S.p(x, ez + e * .1); ball(p.x, p.y + .01, p.z, e * 1.18, w, (1, .6, 1.12), 4); ball(p.x + look[0] * e * .5, p.y - e * .55, p.z + look[1] * e * .5, e * .5, ink, (1, .5, 1.1), 3); ball(p.x + look[0] * e * .5 - e * .14, p.y - e * .80, p.z + look[1] * e * .5 + e * .18, e * .13, mat("glint", "#ffffff", .3), sub=2)
        elif eyes == "happy": S.line([(x - e * .9, ez - e * .3), (x, ez + e * .6), (x + e * .9, ez - e * .3)], e * .24, pale)
        elif eyes == "shut": S.line([(x - e * .9, ez + e * .15), (x, ez - e * .35), (x + e * .9, ez + e * .15)], e * .21, pale)
        elif eyes == "x": [S.line([(x - e * .65, ez - e * .65 * j), (x, ez), (x + e * .65, ez + e * .65 * j)], e * .24, pale) for j in (-1, 1)]
        elif eyes == "wink": S.line([(x - e * .9, ez), (x + e * .9, ez)], e * .21, pale) if q > 0 else None
        elif eyes == "spiral": S.line([(x + math.cos(i * .8) * e * (.08 + i * .058), ez + math.sin(i * .8) * e * (.08 + i * .058)) for i in range(18)], e * .1, pale)
        elif eyes == "heart": S.fill([(x + e * .062 * 16 * math.sin(i * .2618) ** 3, ez + e * .062 * (13 * math.cos(i * .2618) - 5 * math.cos(2 * i * .2618) - 2 * math.cos(3 * i * .2618) - math.cos(4 * i * .2618))) for i in range(24)], lacq("#e23b4e"), .03)
        elif eyes == "lazy": p = S.p(x, ez); ball(p.x, p.y + .01, p.z, e * 1.1, w, (1, .6, 1), 4); ball(p.x + look[0] * e * .5, p.y - e * .52, p.z - e * .1, e * .48, ink, (1, .5, 1), 3); ball(p.x, p.y - .004, p.z + e * .42, e * 1.16, crumb(*S.at.skin), (1.02, .66, .72), 4)
        if eyes == "wink" and q < 0: p = S.p(x, ez); ball(p.x, p.y, p.z, e * .74, ink, (.9, .55, 1.22), 4); ball(p.x - e * .24, p.y - e * .40, p.z + e * .36, e * .2, mat("glint", "#ffffff", .3), sub=3)
        if brow: hi = {"angry": (-.35, .55), "sad": (.6, -.1), "up": (.35, .35), "sly": (-.25, .3) if q > 0 else (.5, .5)}[brow]; S.line([(x - q * -e * 1.0, ez + e * (1.5 + hi[1])), (x, ez + e * (1.62 + (hi[0] + hi[1]) / 2)), (x + q * -e * 1.0, ez + e * (1.5 + hi[0]))], e * .21, pale, .012)
        if blush: p = S.p(x * 1.75, ez - e * 1.45, -.03); ball(p.x, p.y, p.z, e * .82, mat("cheek", "#e0705a", .7), (1.1, .55, .7), 3)
        if tear: t = mat("tear", "#8fd0ee", .06, 0, 1, .2, 1.33); [(lambda p, j: ball(p.x, p.y, p.z, e * (.34 + .1 * j), t, (.8, .7, 1.4), 3))(S.p(x + q * e * .55, ez - e * (1.0 + 1.0 * j), .01), j) for j in (0, 1)]
    mz = ez - e * 1.75; s = e / .095; D, T = mat("mth", "#4a1613", .5), mat("tng", "#e0605a", .4)
    if mouth == "smile": S.line([(-.085 * s, mz + .02 * s), (0, mz - .035 * s), (.085 * s, mz + .02 * s)], .018 * s, pale)
    elif mouth == "smirk": S.line([(-.08 * s, mz - .01 * s), (.03 * s, mz - .02 * s), (.1 * s, mz + .045 * s)], .018 * s, pale)
    elif mouth == "frown": S.line([(-.085 * s, mz - .045 * s), (0, mz + .015 * s), (.085 * s, mz - .045 * s)], .018 * s, pale)
    elif mouth == "flat": S.line([(-.08 * s, mz), (.08 * s, mz)], .018 * s, pale)
    elif mouth == "wavy": S.line([(-.12 * s + i * .04 * s, mz + (.025 if i % 2 else -.025) * s) for i in range(7)], .017 * s, pale)
    elif mouth in ("open", "grin"):
        P = [(-.14 * s, mz + .05 * s)] + [(math.cos(pi + pi * i / 16) * .14 * s, mz + .05 * s + math.sin(pi + pi * i / 16) * .17 * s) for i in range(1, 16)] + [(.14 * s, mz + .05 * s)] + [(.14 * s - .28 * s * i / 8, mz + .05 * s) for i in range(1, 8)]; S.fill(P, D)
        if mouth == "open": S.fill(oval(0, mz - .065 * s, .075 * s, .042 * s, 20), T, .026)
        else: S.fill([(-.12 * s, mz + .045 * s), (-.1 * s, mz + .0 * s), (.1 * s, mz + .0 * s), (.12 * s, mz + .045 * s)], w, .03)
    elif mouth == "o": S.fill(oval(0, mz - .02 * s, .065 * s, .085 * s), D)
    elif mouth == "scream": S.fill(oval(0, mz - .03 * s, .12 * s, .14 * s), D); S.fill(oval(0, mz - .1 * s, .07 * s, .045 * s, 20), T, .026)
    elif mouth == "teeth":
        S.fill([(-.15 * s, mz + .045 * s), (-.16 * s, mz), (-.15 * s, mz - .06 * s), (0, mz - .07 * s), (.15 * s, mz - .06 * s), (.16 * s, mz), (.15 * s, mz + .045 * s), (0, mz + .05 * s)], w, .02); [S.line([(x * .058 * s, mz + .045 * s), (x * .058 * s, mz - .062 * s)], .006 * s, ink, .022) for x in (-2, -1, 0, 1, 2)]; S.line([(-.15 * s, mz - .008 * s), (0, mz - .01 * s), (.15 * s, mz - .008 * s)], .006 * s, ink, .022)
    elif mouth == "tongue": S.line([(-.1 * s, mz + .02 * s), (0, mz - .01 * s), (.1 * s, mz + .02 * s)], .017 * s, pale); S.fill(oval(.03 * s, mz - .055 * s, .05 * s, .065 * s, 20), T, .03)
    return S

def muff(i=0, at=(0, 0, 0), k=.8, g=2, turn=0, lean=0, tip=0, eyes="dot", mouth="smile", L=None, R=None, feet="stand", shoes="#fbf4e4", bit=True, sleeves=None, wear=None, **f):
    """一只松饼演员。L/R 是画面左、右那只手：(x, y, z, 手势, 手指朝向)，坐标是松饼自己的；feet: stand/run/sit/jump/none"""
    c, base, crust, kind = KIND[i]; rnd = random.Random(i * 31 + 5); h = {"stand": .30, "run": .34, "jump": .40, "sit": .02, "none": 0}[feet]; out = {}
    with G(at, (tip, lean, turn), k):
        with G((0, 0, h)):
            cup(c); s = top(g, base, crust, i + 1); s.__dict__["skin"] = (base, crust)
            if bit: bits(kind, s, g, rnd)
            out["S"] = mug(s, g, eyes, mouth, **f)
            if wear: wear(s, g)
        if feet == "stand": [(limb([(q * .19, 0, h + .05), (q * .2, -.02, .06)], .06), shoe(q * .22, 0, 0, q * .3, shoes)) for q in (-1, 1)]
        elif feet == "run": limb([(-.18, 0, h + .05), (-.42, .04, .2), (-.62, .08, .34)], .06); shoe(-.64, .1, .30, .3, shoes, -1.1); limb([(.18, 0, h + .05), (.34, -.04, .26), (.38, -.06, .08)], .06); shoe(.4, -.04, .0, .5, shoes, .2)
        elif feet == "jump": [(limb([(q * .19, 0, h + .05), (q * .4, -.05, h - .02), (q * .44, .06, h - .26)], .06), shoe(q * .46, .08, h - .36, q * .7, shoes, -.7)) for q in (-1, 1)]
        elif feet == "sit": [(limb([(q * .2, -.3, .16), (q * .27, -.62, .12)], .06), shoe(q * .28, -.68, .12, q * .25, shoes, 1.25)) for q in (-1, 1)]
        for q, a in ((-1, L), (1, R)):
            a = a or (q * .72, -.12, .1 + h, "relax", (q * .25, -.1, -1)); x, y, z, pose, d = a[:5]; s0 = Vector((q * .53, -.05, h + .42)); e = Vector((x, y, z)); mid = (s0 + e) / 2 + Vector((q * .16, .03, -.10 if z > h + .3 else .05)); hose = sleeves or HOSE
            limb([s0, mid, e], .05, hose); hand(e, d, pose, 1.0 if len(a) < 6 else a[5], -q)
    return out
UP = lambda q=0: (q, -.1, 1)
