"""牌面里的道具。每件都站在原点、大约 1 个单位大小"""
from cast import *
def cookie(at, r=.3, rot=(pi / 2, 0, 0), bite=False):
    rnd = random.Random(int(abs(at[0] * 97 + at[2] * 31)))
    with G(at, rot):
        m = paint("#d99a4e", .75, .16, 6, .4); lathe([(0, -r * .16), (r * .8, -r * .16), (r, 0), (r * .82, r * .15), (r * .4, r * .22), (0, r * .23)], m, n=36)
        for i in range(11): a, q = i * 2.4, r * .78 * math.sqrt((i + .5) / 11); ball(math.cos(a) * q, math.sin(a) * q, r * (.23 - .1 * (q / r) ** 2), r * .1, mat("chip", "#35180f", .3, 0, .3), (1, 1, .8), 3)
def potato(at=(0, 0, 0), k=1, **f):
    """土豆也有脸，只好借一层松饼的皮"""
    def s(a, t): p = t * pi / 2; r = .62 * math.cos(p) ** .55 * (1 + .08 * math.sin(a * 2 + 1)); q = Vector((math.sin(a) * r, -math.cos(a) * r, .72 + .78 * math.sin(p))); return q, 0, Vector((q.x, q.y, (q.z - .7) * .5)).normalized()
    s.skin = ("#c58b4a", "#8a5a2a"); m = paint("#c58b4a", .8, .16, 5, .35); V, F, n, r2 = [], [], 72, 40
    with G(at, (0, 0, 0), k):
        for j in range(r2 + 1):
            for i in range(n):
                a = 2 * pi * i / n
                if j >= r2 // 2: q = s(a, (j - r2 // 2) / (r2 // 2) * .999)[0]
                else: q0 = s(a, 0)[0]; p = (1 - j / (r2 // 2)) * pi / 2; c = math.cos(p) ** .6; q = Vector((q0.x * c, q0.y * c, .72 - .66 * math.sin(p)))
                V.append(q)
        F = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(r2) for i in range(n)]; mesh(V, F, m, True)
        for a, z in ((-.9, 1.25), (1.0, .5), (.75, 1.35), (-.95, .45), (-.2, .28)): r = .6; ball(math.sin(a) * r * .97, -math.cos(a) * r * .97, z, .055, paint("#7d4f24", .9), (1, .5, .6), 3)
        g = 1; import muffins as M; h0, H[1] = H[1], .66; S = mug(s, 1, k=1.5, **f); H[1] = h0
def pineapple(at, k=1, rot=(0, 0, 0)):
    with G(at, rot, k):
        ball(0, 0, 0, .36, paint("#e8a92a", .6, .1, 6, .1), (1, 1, 1.3), 5)
        for j in range(8):
            z = -.4 + j * .115; r = .36 * math.sqrt(max(0, 1 - (z / .468) ** 2)); n = max(5, int(r * 34))
            for i in range(n): a = 2 * pi * (i + (j % 2) / 2) / n; ball(math.sin(a) * r, -math.cos(a) * r, z, .078, lacq("#eeb02e" if (i + j) % 3 else "#d98f1e"), (1, 1, .95), 2); ball(math.sin(a) * (r + .072), -math.cos(a) * (r + .072), z, .016, paint("#7a4212"), sub=2)
        for ring, (n, L, o) in enumerate(((7, .36, .9), (6, .5, .5), (4, .6, .18))):
            for i in range(n):
                a = 2 * pi * i / n + ring; b = have(); plate(curve([(-.07, 0), (.07, 0), (.05, L * .5), (0, L), (-.05, L * .5)], 4), .025, lacq("#2f8a45" if ring else "#247339")); e = group(b, (math.sin(a) * .06, -math.cos(a) * .06, .42), (0, 0, 0)); e.rotation_euler = Euler((o, 0, a)).to_matrix().to_euler()
def bomb(at, r=.36, face=False):
    with G(at): ball(0, 0, 0, r, lacq("#23262f"), sub=5); cyl(0, 0, r * .92, r * .3, r * .26, lacq("#3a3f4c"), .02, n=32); pipe([(0, 0, r * 1.15), (r * .1, 0, r * 1.5), (r * .5, 0, r * 1.62), (r * .75, 0, r * 1.9)], r * .07, paint("#d9c08c", .9, .15, 60)); spark((r * .8, -.02, r * 2.0), r * .5)
def spark(at, r=.3, a="#f7b51d", b="#fff0b0", n=9):
    with G(at): plate(star(n, r, r * .5), .07, lacq(a), bevel=.015); plate(star(n, r * .55, r * .28, .2), .05, lacq(b), 0, -.05, 0, .01)
def card3(at, rot=(0, 0, 0), k=1, kind="a", back=False):
    """一张小牌"""
    def rr(w, h, r): return [(sx * (w - r) + r * math.cos(a), sy * (h - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)) for a in [a0 + pi / 8 * i for i in range(5)]]
    with G(at, rot, k): plate(rr(.25, .35, .05), .03, mat("cd", "#fff8e8", .45, 0, .3), bevel=.006); plate(rr(.21, .31, .035), .012, lacq("#2b3350" if back else SET[kind][0]), 0, -.018, 0, .003); plate(rr(.17, .08, .02), .01, mat("cd", "#fff8e8", .45, 0, .3), 0, -.026, -.2, .002) if not back else None; ball(0, -.03, .07, .1, lacq("#f6c02f"), (1, .2, 1), 3)
def fan(at, n=5, k=1, spread=.32, rot=(0, 0, 0)):
    with G(at, rot, k):
        for i in range(n): a = (i - (n - 1) / 2) * spread; card3((math.sin(a) * .55, -.02 * i, math.cos(a) * .55 - .2), (0, a, 0), 1, "atc"[i % 3])
def puff(at, r, col="#fbf4e4"):
    m = mat("puff", col, .9); rnd = random.Random(int(abs(at[0] * 100))); [ball(at[0] + math.cos(i * 1.05) * r * .62, at[1] + rnd.uniform(-.1, .1) * r, at[2] + math.sin(i * 1.05) * r * .42, r * rnd.uniform(.5, .68), m, sub=4) for i in range(6)]; ball(*at, r * .75, m, sub=4)
def dash(P, r=.028, col="#fff6df"): [rod(a, b, r, mat("dash", col, .5)) for a, b in P]
def burst3(at, r0, r1, n=9, a0=0, a1=2 * pi, r=.03, col="#fff6df"): dash([((at[0] + math.cos(a) * r0, at[1], at[2] + math.sin(a) * r0), (at[0] + math.cos(a) * r1, at[1], at[2] + math.sin(a) * r1)) for a in [a0 + (a1 - a0) * i / (n - (a1 - a0 < 6)) for i in range(n)]], r, col)
ycyl = lambda x, y, z, r, h, m, bevel=.01, n=40: cyl(x, y, z - h / 2, r, h, m, bevel, (pi / 2, 0, 0), n)
xcyl = lambda x, y, z, r, h, m, bevel=.01, n=40: cyl(x, y, z - h / 2, r, h, m, bevel, (0, pi / 2, 0), n)
def wheel(x, y, z, r, col="#23262f", hub="#f6c02f"):
    ycyl(x, y, z, r, .12, lacq(col), .02, 48); torus(x, y - .06, z, r * .82, r * .09, lacq("#fbf4e4"), (pi / 2, 0, 0)); [box(x, y - .07, z - r * .7, r * .13, .04, r * 1.4, lacq(hub), .01, (0, 0, 0)) if j == 0 else rod((x - r * .7 * math.cos(j * pi / 3 - pi / 2), y - .07, z - r * .7 * math.sin(j * pi / 3 - pi / 2)), (x + r * .7 * math.cos(j * pi / 3 - pi / 2), y - .07, z + r * .7 * math.sin(j * pi / 3 - pi / 2)), r * .06, lacq(hub)) for j in range(3)]; ycyl(x, y - .08, z, r * .22, .06, lacq(hub), .015, 32)
def train(at, k=1, turn=.5):
    r, y, n = lacq("#d8432f"), lacq("#f6c02f"), lacq("#2b3350")
    with G(at, (0, 0, turn), k):
        box(.1, 0, .34, 2.3, .74, .16, n, .04); xcyl(-.3, 0, .95, .42, 1.4, r, .05, 56); [xcyl(x, 0, .95, .435, .07, y, .012, 56) for x in (-.8, -.35, .12)]; xcyl(-1.02, 0, .95, .34, .12, n, .03, 48); ball(-1.08, 0, 1.0, .15, mat("lamp", "#fff0b8", .2, 0, .8), (.5, 1, 1), 4)
        box(.82, 0, .5, .86, .84, 1.15, r, .05); box(.82, 0, 1.63, 1.06, 1.04, .1, n, .045); [box(.82, q * .425, 1.02, .5, .03, .4, mat("glz", "#bfe3f0", .08, 0, 1), .02) for q in (-1, 1)]; [box(.82, q * .43, .98, .6, .02, .05, y, .01) for q in (-1, 1)]
        lathe([(.1, 0), (.1, .32), (.2, .5), (.21, .56), (.15, .57)], n, -.62, 0, 1.33, thick=.02); lathe([(.15, 0), (.17, .1), (.1, .22), (0, .25)], y, .02, 0, 1.35)
        plate([(-.55, 0), (.55, 0), (.0, .42)], .1, y, -1.12, 0, .1, .02, (0, 0, -pi / 2)); [wheel(x, -.40, .27, .27 if x < .5 else .36) for x in (-.7, -.08)]; wheel(.8, -.40, .36, .36); [ycyl(x, .40, .27, .27, .12, lacq("#23262f"), .02) for x in (-.7, -.08)]; ycyl(.8, .4, .36, .36, .12, lacq("#23262f"), .02); rod((-.7, -.52, .27), (.8, -.52, .3), .035, steel())
def snake(P, col="#fbf0d6", r=.11, turn=1, belly="#e8c98a"):
    """一条胳膊变成的蛇：顺着 P 走，末端是蛇头"""
    pipe(P, r, lacq(col), 14); a, b = Vector(P[-2]), Vector(P[-1]); d = (b - a).normalized()
    with G(b):
        ball(d.x * .1, -.02, d.z * .1, r * 1.75, lacq(col), (1.15, .9, .85), 4)
        for q in (-1, 1): ball(d.x * .12 + q * r * .7, -r * 1.35, d.z * .1 + r * .75, r * .5, mat("sclera", "#fffaf0", .3, 0, .5), sub=3); ball(d.x * .14 + q * r * .7, -r * 1.78, d.z * .1 + r * .75, r * .24, black(), sub=3)
        s = 1 if d.x >= 0 else -1; x = d.x * .1 + s * r * 1.7; pipe([(x, -.1, -.03), (x + s * .13, -.13, -.09)], .018, lacq("#d8432f")); [pipe([(x + s * .13, -.13, -.09), (x + s * .22, -.13, -.09 + e * .06)], .015, lacq("#d8432f")) for e in (-1, 1)]
def button(at, k=1, col="#f6c02f", press=.0):
    with G(at, k=k): lathe([(0, 0), (.95, 0), (1.0, .05), (.98, .16), (.86, .22), (.72, .23)], lacq("#2b3350"), n=64); lathe([(0, .5 - press), (.42, .49 - press), (.6, .43 - press), (.66, .34 - press), (.66, .1), (0, .1)], lacq(col), n=64)
def bricks3(x, w, h, y=.7, col="#a5301f"):
    rnd = random.Random(3); box(x, y + .06, 0, w, .1, h, mat("mort", "#6d1d13", .95), 0); a, b = .62, .28
    for j in range(int(h / b)):
        for i in range(-int(w / a / 2) - 1, int(w / a / 2) + 2):
            c = i * a + (j % 2) * a / 2; lo, hi = max(c - a / 2 + .02, -w / 2), min(c + a / 2 - .02, w / 2)
            if hi - lo > .06: box(x + (lo + hi) / 2, y, j * b + .02, hi - lo, .16, b - .04, paint(mix(col, "#e0563c", rnd.random() * .5), .85, .1, 8, .3), .025)
def dog(at, k=1, turn=0, knife=True, eyes="dot"):
    f, p, m = paint("#fbf0dc", .8, .04, 20, .1), paint("#d08a3e", .8, .08, 20, .1), black()
    with G(at, (0, 0, turn), k):
        ball(.35, .1, .72, .42, f, (1.45, .85, .88), 5); ball(.62, -.03, .86, .28, p, (1.2, 1, .9), 4); [pipe([(x, y, .6), (x, y, .3), (x - .01, y - .02, .08)], .12, f) for x, y in ((-.12, -.14), (-.05, .26), (.78, -.14), (.82, .26))]; [ball(x - .05, y - .05, .07, .135, f, (1.2, 1.1, .6), 4) for x, y in ((-.12, -.14), (-.05, .26), (.78, -.14), (.82, .26))]
        pipe([(.93, .1, .9), (1.18, .1, 1.1), (1.2, .1, 1.45)], .085, f)
        with G((-.3, -.12, 1.35), (0, 0, 0)):
            ball(0, 0, 0, .47, f, (1, .92, .94), 5); ball(-.02, -.4, -.14, .24, f, (1.15, .9, .75), 4); ball(-.02, -.62, -.02, .1, m, (1.25, .7, .8), 4); [ball(q * .19, -.40, .12, .085, m, (.85, .5, 1.15), 4) for q in (-1, 1)]; [ball(q * .19 - .02, -.445, .155, .022, white(), sub=3) for q in (-1, 1)]; [rod((q * .19 - .1, -.41, .3 - q * -.0 + (.05 if q < 0 else -.03)), (q * .19 + .1, -.41, .3 + (-.03 if q < 0 else .05)), .026, m) for q in (-1, 1)] if knife else None
            for q in (-1, 1): plate(curve([(-.15, 0), (.15, 0), (.13, .28), (0, .46), (-.13, .28)], 5), .12, p if q < 0 else f, q * .3, .02, .26, .04, (0, q * .42, 0))
            torus(0, .02, -.40, .30, .055, lacq("#d8432f"), (.15, 0, 0)); ball(-.03, -.32, -.5, .08, gold())
            if knife:
                with G((-.02, -.62, -.24), (0, .10, 0), 1.0): plate(curve([(.0, -.09), (.8, -.09), (1.0, .08), (.0, .1)], 3), .04, steel(), .02, 0, 0, .01); plate(curve([(-.62, -.08), (.0, -.1), (.02, .1), (-.6, .1)], 3), .12, lacq("#2b3350"), 0, 0, 0, .03); [ycyl(-.15 - i * .17, -.06, 0, .03, .03, gold(), .005) for i in range(3)]
def butterfly(at, k=1):
    r, d, m = lacq("#d8432f"), lacq("#7d1a16"), black()
    with G(at, k=k):
        for q in (-1, 1):
            with G((q * .1, 0, 0), (0, 0, q * -.32)):
                for P, c, y in (([(0, .1), (.35, .85), (1.1, 1.15), (1.45, .75), (1.15, .15), (.45, -.05)], d, .02), ([(.08, .14), (.42, .78), (1.04, 1.02), (1.3, .72), (1.05, .22), (.45, .04)], r, -.05), ([(0, -.05), (.5, -.08), (1.0, -.35), (1.02, -.85), (.6, -1.02), (.2, -.6)], d, .02), ([(.08, -.1), (.48, -.16), (.88, -.4), (.9, -.78), (.6, -.9), (.26, -.55)], r, -.05)): plate([(q * a, b) for a, b in curve(P, 6)], .07, c, 0, y, 0, .02)
                for x, z, s in ((.92, .66, 1), (.64, -.6, .72)): ycyl(q * x, -.10, z, .2 * s, .05, m, .012); ycyl(q * x, -.13, z, .11 * s, .05, lacq("#f6c02f"), .012)
        lathe([(0, -.85), (.1, -.7), (.15, -.2), (.17, .2), (.08, .42)], m); ball(0, -.06, .56, .27, m, sub=5); [pipe([(q * .08, -.05, .78), (q * .18, -.06, 1.05), (q * .42, -.06, 1.16)], .026, m) for q in (-1, 1)]; [ball(q * .43, -.06, 1.16, .055, lacq("#f6c02f")) for q in (-1, 1)]
        for q in (-1, 1): plate([(q * -.09, -.05), (q * .11, .07), (q * .09, -.07)], .05, lacq("#ffd23e"), q * .12, -.3, .6, .01)
        pipe([(-.12, -.31, .47), (0, -.335, .42), (.12, -.31, .47)], .018, lacq("#ffd23e")); [plate([(-.03, 0), (.03, 0), (0, -.07)], .03, white(), q * .06, -.335, .43, .004) for q in (-1, 1)]
def plate3(at, r=.8, crumbs=True):
    with G(at):
        lathe([(0, .03), (r * .6, .03), (r * .72, .06), (r, .14), (r, .17), (r * .7, .1), (r * .58, .07), (0, .07)], mat("chn", "#fbf4e4", .2, 0, .7), n=72); torus(0, 0, .155, r * .94, .016, lacq("#2a78c2"))
        if crumbs: rnd = random.Random(2); [ball(rnd.uniform(-.5, .5) * r, rnd.uniform(-.4, .3) * r, .1, rnd.uniform(.02, .055), paint("#d9a05a", .9, .1, 9, .4), sub=2) for _ in range(26)]
def liner(at, col="#d8432f", k=1, rot=(0, 0, 0)):
    with G(at, rot, k): cup(col)
def confetti(n=26, x=2, z0=.6, z1=3, y=.6, seed=1):
    r = random.Random(seed); C = ["#f6c02f", "#fbf4e4", "#e2492f", "#37b0a4", "#f08aa0"]
    for i in range(n): box(r.uniform(-x, x), r.uniform(-.2, y), r.uniform(z0, z1), .13, .02, .075, lacq(C[i % 5]), .004, (r.uniform(0, 3), r.uniform(0, 3), r.uniform(0, 3)))
