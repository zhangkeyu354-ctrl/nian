"""牌桌和地板。用法：python table.py 输出目录 [名字…]"""
import sys, os; from gckit import *
out = sys.argv[1]; only = sys.argv[2:]; os.makedirs(out, exist_ok=True)
def ring(a, b, e=3.2, n=160):
    """圆角方桌的轮廓"""
    f = lambda c, k: math.copysign(abs(c) ** (2 / e), c) * k
    return [(f(math.cos(t), a), f(math.sin(t), b)) for t in [2 * pi * i / n for i in range(n)]]
def table(w, h, px, py):
    scene(px, py, 2 * w * 1.03, (0, 0, 0), tilt=0, samples=36, exposure=.02, key=.95)
    r = .05; plate(ring(w - r, h - r, 4.4), .1, cloth("#46687a"), 0, 0, 0, .01, (pi / 2, 0, 0))
    for d, k, m, z in ((r + .012, r, wood("#4e2c1a"), .05), (r * 2 + .022, .008, gold(), .062)): pipe([(x, y, z) for x, y in ring(w - d, h - d, 4.4)], k, m, closed=True)
    pipe([(x, y, .05) for x, y in ring(w - .2, h - .2, 4.4)], .004, cloth("#7f9fab"), closed=True)
def floor():
    """直拼的旧木地板"""
    scene(900, 1200, 4.4, (0, 0, 0), tilt=0, samples=24, exposure=-.75, alpha=False); ms = [wood(c) for c in ("#54382a", "#4d3225", "#5a3d2c", "#472e22", "#513528")]; R = kit.rnd
    box(0, 0, -.2, 12, 12, .05, paint("#1d120c", 1))
    for i in range(-7, 8):
        y = -6 + R.uniform(0, 1.6)
        while y < 5: n = R.uniform(1.5, 2.4); box(i * .37, y + n / 2, -.05 + R.uniform(-.004, .004), .362, n - .008, .05, ms[R.randrange(5)], .008); y += n
def lens():
    scene(420, 420, 2.5, (0, 0, 0), tilt=66, turn=-10, samples=24); torus(-.2, 0, .25, .62, .1, steel(), (pi / 2, .0, 0)); cyl(-.2, 0, .25, .6, .03, mat("mag", "#cfe6ee", .03, 0, 1, 0, 1.4, 0, .35), 0, (pi / 2, 0, 0), 64); rod((.27, 0, -.22), (.8, 0, -.78), .11, wood("#6b3d22")); rod((.2, 0, -.15), (.34, 0, -.3), .125, gold())
def target():
    scene(420, 420, 2.5, (0, 0, 0), tilt=72, turn=-16, samples=24)
    for i, (r, c) in enumerate(((.95, "#c4352e"), (.7, "#f4ecd8"), (.46, "#c4352e"), (.22, "#f4ecd8"))): cyl(0, -.03 * i, 0, r, .08, lacq(c), .02, (pi / 2, 0, 0), 64)
    for x, z in ((.08, .05), (-.3, .28), (.34, -.2)): cyl(x, -.15, z, .05, .06, rubber(), .01, (pi / 2, 0, 0), 24)
def shield():
    scene(300, 340, 1.5, (0, 0, 0), tilt=86, turn=-8, samples=24); badge(0, 0, 0, 1.15)
def bandage():
    """受伤标记：一块创可贴"""
    scene(300, 160, 2.3, (0, 0, 0), tilt=20, samples=24); o = paint("#e3b083", .8, .05, 20, .1); box(0, 0, -.05, 1.9, .62, .1, o, .3); box(0, 0, .04, .62, .54, .06, paper("#f7ead2"), .04); [cyl(s * (.5 + .16 * i), y, .045, .035, .02, mat("dot", "#b27c52", .8), .004, n=16) for s in (-1, 1) for i in range(3) for y in (-.14, .14)]
JOBS = {"badge": shield, "bandage": bandage, "table-p": lambda: table(1, 1.12, 1000, 1120), "table-l": lambda: table(1.62, 1, 1500, 930), "floor": floor, "lens": lens, "target": target}
for k in only or JOBS: JOBS[k](); shoot(os.path.join(out, k + ".png"))
