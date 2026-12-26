"""八种方鸟。每种一套毛色、嘴、翅膀和尾巴；look 决定这一只的神态。"""
from coop import *

def flat(c): v = np.array(lin(c)); return lambda P: np.tile(v, (len(P), 1))
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def over(C, col, m): return C * (1 - m[:, None]) + np.array(lin(col)) * m[:, None]
def wob(P, k=6, s=0): return np.sin(P[:, 0] * k + s) * .5 + np.sin(P[:, 0] * k * 2.3 + P[:, 2] * k + s * 2) * .3 + np.sin(P[:, 1] * k * 1.7 + s) * .3
front = lambda P: step(-P[:, 1], .2, .8)

def flamingo(P):
    C = flat("#f58fa6")(P); C = over(C, "#fbb9c2", step(-P[:, 2] + wob(P) * .12, .1, .9) * .8); return over(C, "#ee6d8b", step(P[:, 2] + wob(P) * .1, .55, 1))
def owl(P):
    C = flat("#7c5236")(P); C = over(C, "#5d3a26", step(P[:, 2] + wob(P) * .1, .5, .95)); x, z = P[:, 0], P[:, 2]; f = step(-P[:, 1], .55, .8)
    chest = f * step(-z - .5 * x * x + wob(P) * .03, .12, .22); C = over(C, "#e8cfa4", chest); spots = step(np.sin(x * 11 + np.round(z * 5.2) * pi) * np.sin(z * 16.3), .25, .5); C = over(C, "#8a5a38", spots * chest)
    for s in (-1, 1): d = np.hypot(x - s * .4, (z - .28) * .98); C = over(C, "#f4e3bf", f * step(-d, -.5, -.44)); C = over(C, "#b98a5a", f * step(-np.abs(d - .47), -.045, -.015) * .8)
    return C
def toucan(P):
    C = flat("#22242c")(P); x, z = P[:, 0], P[:, 2]; f = step(-P[:, 1], .4, .75); d = np.hypot(x * .92, z + .08) + wob(P) * .02; C = over(C, "#fff3cf", f * step(-d, -.86, -.8)); C = over(C, "#ffc83a", f * step(-d, -.74, -.4) * .85); return over(C, "#d8372f", f * step(-np.abs(z + .93 + x * x * .1), -.1, -.03) * step(-np.abs(x), -.75, -.6))
def duck(P):
    z = P[:, 2] + wob(P) * .02; C = flat("#a08a78")(P); C = over(C, "#7a4a34", front(P) * step(-z, .3, .36) * step(z, -.85, -.7)); C = over(C, "#1c7a5a", step(z, -.12, -.06)); C = over(C, "#0f5a56", step(z, .45, 1) * .7); return over(C, "#fbf7ea", step(-np.abs(z + .2), -.09, -.06))
def parrot(P):
    x, z = P[:, 0], P[:, 2]; C = flat("#e23b30")(P); C = over(C, "#c9262a", step(z, .6, 1)); f = step(-P[:, 1], .55, .8); C = over(C, "#ffca3a", step(-z + wob(P) * .06, .72, .84)); C = over(C, "#2a6fd0", step(-z + wob(P) * .05, .9, .97))
    for s in (-1, 1): d = np.hypot((x - s * .5) * .95, z - .12); C = over(C, "#fff6ea", f * step(-d, -.46, -.41)); C = over(C, "#e23b30", f * step(np.sin(z * 34), .6, .8) * step(-d, -.4, -.34) * step(np.abs(x), .42, .5) * .75)
    return C
def magpie(P):
    z = P[:, 2] + wob(P) * .025; C = flat("#1d2029")(P); C = over(C, "#fbfaf5", step(-z + P[:, 0] ** 2 * .12, .16, .22)); return over(C, "#2c3a6b", step(P[:, 2], .7, 1) * .7)
def warbler(P):
    x, z = P[:, 0], P[:, 2]; C = flat("#c9a067")(P); f = step(-P[:, 1], .5, .8); C = over(C, "#f7e9c6", step(-z + wob(P) * .04, -.02, .18) * np.maximum(f, .35)); C = over(C, "#a67d49", step(z + wob(P) * .08, .55, .95)); C = over(C, "#fdf3d8", f * step(-np.abs(z - .56 + np.abs(np.abs(x) - .45) * .35), -.08, -.04) * step(np.abs(x), .1, .18)); return over(C, "#8a6238", f * step(-np.abs(z - .24 + (np.abs(x) - .5) * .1), -.06, -.03) * step(np.abs(x), .22, .3) * .8)
def robin(P):
    x, z = P[:, 0], P[:, 2]; C = flat("#8a7458")(P); f = step(-P[:, 1], .1, .5); d = np.maximum(np.abs(x) * .98, np.abs(z - .08) * 1.0) + wob(P) * .025; C = over(C, "#c7c9c4", f * step(-d, -.98, -.9)); C = over(C, "#f0702a", f * step(-d, -.84, -.78)); C = over(C, "#f9914a", f * step(-np.hypot(x, z + .1), -.6, -.2) * .6); return over(C, "#fbf6ea", step(-z + wob(P) * .03, .68, .78) * np.maximum(f, .4))
COAT = dict(flamingo=flamingo, owl=owl, toucan=toucan, duck=duck, parrot=parrot, magpie=magpie, warbler=warbler, robin=robin)
LID = dict(flamingo="#e8748f", owl="#8f6440", toucan="#4fb4e6", duck="#0f5a4e", parrot="#f3e2d2", magpie="#343a4c", warbler="#b98f58", robin="#d95f20")
EYE = dict(flamingo=(.45, .3, .2), owl=(.4, .28, .3), toucan=(.52, .42, .22), duck=(.46, .36, .22), parrot=(.5, .2, .2), magpie=(.44, .3, .22), warbler=(.45, .28, .2), robin=(.44, .3, .22))
IRIS = dict(flamingo="#f6d25a", owl="#ffb21f", toucan="#ffffff", duck="#ffffff", parrot="#fff3c4", magpie="#ffffff", warbler="#ffffff", robin="#ffffff")

def eye(x, z, r, kind, open_=.85, gaze=(0, 0), tilt=0, low=0, pupil=.56):
    """眼球、瞳孔、眼皮。open_ 1 睁圆，0 闭上；tilt 正数是凶，负数是委屈；low 是下眼皮抬多高"""
    b = have(); s = 1 if x > 0 else -1; ball((0, 0, 0), r, mat(IRIS[kind], .12, 0, 1)); g = Vector((gaze[0], -1, gaze[1])).normalized()
    if open_ > .08:
        ball(g * r * (math.sqrt(1 - .9216 * pupil ** 2) - .577 * pupil), r * pupil, mat("#0b0b10", .05, 0, 1), (1.12, 1.12, 1.12)); ball(g * r * .97 + Vector((-r * .2, -.06 * r, r * .24)), r * .15, mat("#ffffff", .2, 0, 0, 0, 0, 1.6)); ball(g * r * 1.02 + Vector((r * .17, -.04 * r, -r * .16)), r * .07, mat("#ffffff", .2, 0, 0, 0, 0, 1.0))
    def lune(a0, a1, R):
        t = np.linspace(a0, a1, 24)[:, None]; f = np.linspace(.0, pi, 36)[None]; P = np.stack([R * np.cos(f) * np.ones_like(t), -R * np.sin(f) * np.cos(t), R * np.sin(f) * np.sin(t)], -1); o = mesh(*grid(P, False), mat(LID[kind], .5, 0, .15)); q = o.modifiers.new("s", "SOLIDIFY"); q.thickness = r * .09; q.offset = 1; return o
    top = -.62 + open_ * 1.75; put(lune(pi * .75, top, r * 1.05), rot=(0, -s * tilt, 0))
    if low or open_ <= .08: put(lune(-pi * .6, -1.2 + low if open_ > .08 else top - .02, r * 1.05))
    group(b, (x, -.93, z), (0, 0, s * -.1), (1, .72, 1))

def beak(kind, gape=0):
    """上喙、下喙分开，gape 是张嘴角度"""
    b = have()
    if kind == "toucan":
        c = lambda t, a: "#16161c" if t > .86 else mix("#ff9a1f", "#ffd23f", .5 + .5 * math.sin(a)) if t > .1 else "#16161c"
        loft([(0, .1, 0, .36, .3), (0, -.3, .06, .35, .34), (0, -.9, .06, .27, .3), (0, -1.45, -.1, .16, .19), (0, -1.7, -.3, .05, .06)], tinted(.28, .5), paint=c); u = have()
        loft([(0, .1, -.24, .3, .14), (0, -.6, -.22, .26, .15), (0, -1.2, -.24, .15, .1), (0, -1.5, -.34, .04, .03)], tinted(.28, .5), paint=lambda t, a: "#16161c" if t > .84 or t < .1 else "#e8601c"); group(u, (0, 0, 0), (gape, 0, 0), pivot=(0, .1, -.2))
        at = (0, -.98, .02)
    elif kind == "duck":
        c = mat("#ffb51f", .35, 0, .35); loft([(0, .1, .0, .3, .16), (0, -.25, .0, .3, .13), (0, -.62, -.07, .36, .075), (0, -.86, -.07, .33, .05), (0, -.97, -.075, .16, .03)], c); u = have(); loft([(0, .1, -.12, .26, .07), (0, -.4, -.14, .28, .05), (0, -.76, -.15, .28, .04), (0, -.86, -.15, .12, .02)], mat("#e8901a", .4, 0, .2)); group(u, rot=(gape, 0, 0), pivot=(0, .1, -.12))
        [ball((s * .1, -.3, .115), .028, mat("#a8640e", .6), (1, 1.8, .5)) for s in (-1, 1)]; at = (0, -.98, .02)
    elif kind == "flamingo":
        c = lambda t, a: "#17171c" if t > .62 else "#fff0dd" if t > .12 else "#ffd9cf"
        loft([(0, .1, .02, .22, .22), (0, -.32, .02, .21, .2, .1), (0, -.62, -.14, .19, .19, .7), (0, -.74, -.42, .14, .15, 1.2), (0, -.7, -.66, .04, .05, 1.5)], tinted(.3, .45), paint=c); at = (0, -.96, .1)
        u = have(); loft([(0, .05, -.14, .17, .1), (0, -.32, -.2, .15, .1, .2), (0, -.5, -.38, .1, .08, .9), (0, -.54, -.52, .03, .03, 1.2)], mat("#e9c3b2", .4, 0, .3)); group(u, rot=(gape, 0, 0), pivot=(0, 0, -.1))
    elif kind == "parrot":
        loft([(0, .12, .12, .24, .28), (0, -.22, .12, .24, .3, .3), (0, -.48, -.06, .19, .24, .9), (0, -.55, -.32, .11, .14, 1.35), (0, -.5, -.52, .02, .03, 1.5)], tinted(.25, .5), paint=lambda t, a: mix("#fff1d8", "#e8cfa8", t)); u = have(); loft([(0, .1, -.14, .2, .14), (0, -.18, -.2, .18, .13, .2), (0, -.34, -.22, .09, .06, .4)], mat("#26262c", .3, 0, .5)); group(u, rot=(gape, 0, 0), pivot=(0, .1, -.1)); at = (0, -.95, .06)
    elif kind == "owl":
        loft([(0, .1, .1, .13, .16), (0, -.12, .06, .14, .17, .4), (0, -.24, -.1, .1, .12, 1.1), (0, -.22, -.28, .02, .03, 1.5)], mat("#f0a63a", .32, 0, .4)); at = (0, -.98, .12)
        if gape: ball((0, -.02, -.2), .1, mat("#7a2f28", .6), (1, .6, .7))
    else:
        c, d, L, w = {"magpie": ("#20222b", "#15161c", .52, .15), "warbler": ("#8a6a3e", "#e0b56e", .4, .105), "robin": ("#4a3b2e", "#6d5743", .36, .115)}[kind]
        loft([(0, .1, .02, w * 1.15, w), (0, -L * .35, .03, w, w * .85), (0, -L * .8, .01, w * .45, w * .42), (0, -L, -.02, .015, .015)], mat(c, .3, 0, .5)); u = have(); loft([(0, .1, -.05, w, w * .6), (0, -L * .4, -.05, w * .8, w * .5), (0, -L * .92, -.03, .015, .015)], mat(d, .35, 0, .3)); group(u, rot=(gape, 0, 0), pivot=(0, .1, 0)); at = (0, -.98, .08)
        if gape: ball((0, .02, -.02), w * 1.1, mat("#e58a5a", .5), (1, .8, .8))
    group(b, at)

WING = dict(flamingo=("#f07a97", "#e85f82", "#2a2229"), owl=("#6b452c", "#a57648", "#573622"), toucan=("#1b1d24", "#24262f", "#14151a"), duck=("#8d7a6b", "#3f62c9", "#6c5b50"), parrot=("#ffc52e", "#2f9a55", "#2465c8"), magpie=("#fbfaf5", "#1e4fb0", "#16213f"), warbler=("#a67c48", "#8a6438", "#6e4e2c"), robin=("#7d684e", "#6d5942", "#574632"))
def wing(kind, side, lift=0, seed=0):
    """三层叠起来的羽片；lift 0 收着，1 举起来"""
    b = have(); cs = WING[kind]
    for i, (c, L, y) in enumerate(((cs[2], 1.12, 0), (cs[1], .86, -.03), (cs[0], .56, -.06))):
        V, F = cube((.075, .52 - .05 * i, L / 2), 3.2, 26); taper = np.clip(1 - .38 * np.clip(-V[:, 2] / (L / 2), 0, 1) ** 2, .1, 1); V[:, 1] *= taper; V[:, 1] += (1 - taper) * .2
        fur(V, F, (lambda c, L: lambda P: over(flat(c)(P), mix(c, "#000000", .35), step(np.sin(P[:, 1] * 15), .55, .95) * step(-P[:, 2], -.05, L * .3) * .7))(c, L), seed + i, .035, 9000, (0, .1, -.8), .005, (side * (.07 + .06 * i), y, -L / 2 + .02), curl=.12)
    group(b, (side * .985, .1, .3), (0, side * (.1 + lift * -2.55), 0))
def tail(kind):
    c, L, w = dict(flamingo=("#f07a97", .3, .3), owl=("#6b452c", .35, .4), toucan=("#1b1d24", .6, .3), duck=("#f4efe4", .3, .3), parrot=("#d83028", 1.0, .3), magpie=("#1c2f66", 1.15, .3), warbler=("#8a6438", .5, .28), robin=("#6d5942", .5, .28))[kind]
    for i in (-1, 0, 1): V, F = cube((w * .42, .05, L / 2 + .2), 3, 18); fur(V, F, flat(c if i else mix(c, "#000000", .12)), 40 + i, .03, 4000, (0, 0, .4), .005, (i * w * .55, 1.2 + L * .25, -.35 + L * .1), (-1.0 if kind != "duck" else .7, i * .2, 0), curl=.1)
def tuft(kind, seed):
    if kind == "owl":
        for s in (-1, 1): fur(*cone(.24, .62, s * .25), (lambda P: over(flat("#5d3a26")(P), "#c99a63", step(-P[:, 1], .0, .12))), seed + 3, .05, 6000, (0, 0, .7), at=(s * .68, -.25, .82), rot=(.1, s * .22, 0))
    elif kind in ("parrot", "flamingo", "duck", "warbler", "robin", "magpie", "toucan"):
        c, n, h = dict(parrot=("#d92f2b", 4, .5), flamingo=("#ee6d8b", 3, .3), duck=("#0f5a56", 2, .26), warbler=("#8f6a3c", 5, .24), robin=("#75614a", 3, .22), magpie=("#20232d", 2, .2), toucan=("#22242c", 3, .22))[kind]
        for i in range(n): a = (i - (n - 1) / 2) * .34; L = h * (1 - .25 * abs(a)); tube([(a * .28, -.12, .93), (a * .42, -.1, .97 + L * .55), (a * .95 + .06, .06 if i % 2 else -.02, .97 + L)], [.075, .06, .012], mat(mix(c, "#000000", .06 * (i % 2)), .75))
def cone(r, h, lean):
    a = np.linspace(0, 2 * pi, 28, endpoint=False); u = np.linspace(0, 1, 14); G = np.stack([np.stack([r * (1 - t) ** .8 * np.cos(a) + lean * t * t * .5, r * .6 * (1 - t) ** .8 * np.sin(a), np.full_like(a, h * t)], -1) for t in u]); return grid(G)
def legs(kind, drop, one=False):
    c = mat(dict(flamingo="#ef7f98", owl="#e0a75e", toucan="#5aa9cf", duck="#f59a1e", parrot="#8d8a88", magpie="#2b2c33", warbler="#c08a5a", robin="#a8684a")[kind], .4, 0, .2)
    for s in (-1, 1):
        x, w = s * (.34 if not one else .06), .055 if kind != "duck" else .07
        if one and s > 0: tube([(.36, 0, -.92), (.4, -.12, -1.2), (.34, -.3, -1.27), (.26, -.42, -1.16), (.24, -.44, -1.02)], w, c); [tube([(.24, -.44, -1.04), (.24 + t * .07, -.5, -.98), (.24 + t * .12, -.56, -1.06)], [.055, .045, .03], c) for t in (-1, 0, 1)]; continue
        tube([(x, 0, -.9), (x, -.02, -1 - drop / 2), (x, 0, -1 - drop)], w, c)
        for t in (-1, 0, 1): tube([(x, 0, -.98 - drop), (x + t * .1, -.2, -.965 - drop), (x + t * .15, -.335, -1.06 - drop), (x + t * .15, -.33, -1.2 - drop)], [.06, .06, .05, .035], c)
        if kind == "duck": slab([(x - .06, -.98 - drop), (x + .06, -.98 - drop), (x + .19, -1.17 - drop), (x - .19, -1.17 - drop)], .035, c, (0, -.32, 0), r=.01)

def bird(kind, seed=0, open_=(.85, .85), gaze=(0, 0), tilt=0, low=0, gape=0, lift=(0, 0), one=False, drop=.2, density=1, wide=1.0, pupil=.56, extra=None):
    """站在 z = -1 - drop 的栏杆上"""
    V, F = cube((1, 1, 1), 5.2, 64); fur(V, F, COAT[kind], seed, .055, int(72000 * density)); x, z, r = EYE[kind]; r *= wide
    if kind == "toucan": [ring((s * x, -.965, z), r * 1.12, .045, mat("#38a5e0", .4, 0, .3), (pi / 2, 0, 0)) for s in (-1, 1)]
    eye(-x, z, r, kind, open_[0], gaze, tilt, low, pupil); eye(x, z, r, kind, open_[1], gaze, tilt, low, pupil); beak(kind, gape); [wing(kind, s, lift[0 if s < 0 else 1], seed + 9 * s + 20) for s in (-1, 1)]; tail(kind)
    if not (extra and getattr(extra, "hat", False)): tuft(kind, seed)
    if extra: extra()
