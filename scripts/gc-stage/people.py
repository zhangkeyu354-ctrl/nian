"""四十来号人共用一套骨架：头、五官、头发、帽子、衣服，按清单搭出来。脸朝 -Y。"""
from gckit import *
C = (0, 0, 1.52); HS = (.8, .8, 1.0); HR = .5
def on(a, p, r=1.0): R = HR * r; return (C[0] + R * HS[0] * math.sin(p) * math.sin(a), C[1] - R * HS[1] * math.sin(p) * math.cos(a), C[2] + R * HS[2] * math.cos(p))
def side(a): return min(1, abs(a) / 1.1)

def head(sk, look=0, lid=.45, brow="#2a1d16", mood=0, jaw=1.0, mouth="flat", lash=False, lips=None, nose=1, old=False, z=False):
    m = skin(sk); dk = skin(mix(sk, "#7a2f22", .2))
    n, k = 64, 40; V = [(HR * HS[0] * chin(pi * j / k) * (1 + (jaw - 1) * max(0, -math.cos(pi * j / k))) * math.sin(2 * pi * i / n), -HR * HS[1] * chin(pi * j / k) * math.cos(2 * pi * i / n), C[2] + HR * HS[2] * math.cos(pi * j / k)) for j in range(k + 1) for i in range(n)]
    mesh(V, [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(k) for i in range(n)], m, True)
    cyl(0, .04, 1.0, .19, .3, m, 0, n=32)
    for s in (-1, 1): ball(s * .4, .03, C[2] - .06, .1, m, (.5, .85, 1.15), 4); ball(s * .425, .0, C[2] - .06, .055, dk, (.4, .8, 1.1), 3)
    ball(0, -.41, C[2] - .115, .078 * nose, m, (.95, 1.25, 1.1), 4); ball(0, -.375, C[2] - .03, .05 * nose, m, (.8, 1, 1.9), 4)
    for s in (-1, 1):
        x, y, h = s * .152, -.315, C[2] + .015
        ball(x, y, h, .088, mat("eye", "#d8e07a" if z else "#fbf8f0", .22, 0, .8), (1, .8, 1.02), 4)
        ball(x + look * .03, y - .056, h - .008, .04, black(), (1, .6, 1.12), 3); ball(x + look * .03 - .012, y - .08, h + .012, .009, white(), sub=2)
        for sg, am in ((1, lid), (-1, .16)):   # 上下眼皮：半睁的眼神
            o = shell((x, y, h), .095, (1, .84, 1.04), 0, pi * am * .62, m, thick=.012, n=28, k=8); o.rotation_euler = ((-.95 if sg > 0 else pi + .8), 0, 0); 
            q = Vector((x, y, h)); R = o.rotation_euler.to_matrix(); o.location = q - R @ q
        if lash: pipe([(x - s * .05, y - .07, h + .035), (x + s * .03, y - .078, h + .042), (x + s * .1, y - .035, h + .055)], .011, black())
        if brow: t = mood * .045; pipe([(s * .062, -.392, C[2] + .118 - t), (s * .155, -.395, C[2] + .15), (s * .25, -.325, C[2] + .125 + t * .5)], .021 if not lash else .013, cloth(brow))
        if old: pipe([(s * .1, -.375, h - .1), (s * .17, -.37, h - .115), (s * .23, -.33, h - .09)], .007, dk)
    y, h = -.395, C[2] - .262; lp = skin(lips) if lips else mat("lip", mix(sk, "#5a1f1a", .55), .5)
    M = {"flat": [(-.085, 0), (0, -.004), (.085, 0)], "smirk": [(-.075, -.01), (0, -.012), (.1, .032)], "smile": [(-.11, .028), (0, -.018), (.11, .028)], "frown": [(-.085, -.022), (0, .012), (.085, -.022)]}.get(mouth)
    if M: pipe([(a, y + abs(a) * .42 - .005, h + b) for a, b in M], .02 if lips else .0125, lp)
    if mouth == "open": ball(0, y + .015, h, .062, mat("in", "#4a1614", .6), (1.3, .5, .85), 3); box(0, y - .018, h + .018, .1, .02, .024, white(), .006)
    return m

# ── 头发 ──
def hair(kind, col, hat=False):
    top = .8 if hat else 0; m = paint(col, .55, .12, 30, .16, (1, 1, .25)); c = C
    line = lambda f, b, w=0: (lambda a: f + (b - f) * (1 - math.cos(min(pi, abs(a)))) / 2 + w * math.sin(min(pi, abs(a) * 1.0)) ** 2)
    if kind == "short": shell(c, HR, HS, top, line(.86, 1.95, .1), m, thick=.055); None if hat else shell((0, -.05, C[2] + .03), HR, HS, 0, line(.62, .9), m, thick=.09)
    if kind == "crew": shell(c, HR, HS, top, line(.72, 1.8), m, thick=.03)
    if kind == "side": shell(c, HR, HS, top, line(.84, 2.0, .1), m, thick=.05); [ball(.02 + .13 * i - .24, -.33 + abs(i - 1.5) * .03, C[2] + .37 - .03 * i, .15, m, (1.35, .8, .62), 4, rot=(0, .45, 0)) for i in range(4)]
    if kind == "slick": shell(c, HR, (HS[0], HS[1] * 1.03, 1.02), 0, line(.74, 2.1, .16), m, thick=.045, wave=.008)
    if kind == "bob": shell(c, HR, (.86, .86, 1.03), 0, line(.78, 2.35, .55), m, thick=.08); [ball(s * .4, -.02, C[2] - .22, .14, m, (.55, 1.25, 1.7), 4) for s in (-1, 1)]
    if kind == "long": shell(c, HR, (.86, .88, 1.03), 0, line(.76, 2.4, .6), m, thick=.08); [ball(s * .37, .06, C[2] - .42, .17, m, (.65, 1.15, 2.3), 4) for s in (-1, 1)]; ball(0, .3, C[2] - .35, .3, m, (1.1, .6, 1.7), 4)
    if kind == "bun": shell(c, HR, HS, top, line(.8, 2.05, .28), m, thick=.05); ball(0, .22, C[2] + .5, .17, m, (1, .95, .9), 4); torus(0, .2, C[2] + .41, .1, .03, cloth("#b8342c"), (-.4, 0, 0))
    if kind == "pony": shell(c, HR, HS, top, line(.8, 2.05, .28), m, thick=.05); pipe([(0, .4, C[2] + .22), (.2, .58, C[2] + .1), (.36, .5, C[2] - .3), (.32, .4, C[2] - .56)], .09, m)
    if hat and kind == "curly": kind = "short"; shell(C, HR, HS, .8, line(.86, 2.1, .2), m, thick=.09, wave=.03)
    if kind == "curly":
        r = kit.random.Random(3); shell(c, HR, HS, top, line(.8, 2.0, .25), m, thick=.06)
        for i in range(90):
            a = r.uniform(-pi, pi); p = r.uniform(.05, line(.74, 1.95, .22)(a)); ball(*on(a, p, 1.12), r.uniform(.065, .095), m, sub=3)
    if kind == "rim": shell(c, HR, HS, lambda a: 1.0 + .25 * math.cos(a), line(1.2, 2.05, .1), m, .85, 2 * pi - .85, thick=.05)
def beard(kind, col):
    m = paint(col, .6, .12, 30, .16, (1, 1, .25))
    if kind == "full": shell((0, -.02, C[2] - .06), HR, (.8, .84, 1.06), lambda a: 1.78 + .1 * math.cos(a * 2) - .35 * side(a), 2.75, m, -1.5, 1.5, thick=.07)
    if kind == "big": shell((0, -.03, C[2] - .1), HR, (.86, .92, 1.3), lambda a: 1.72 + .08 * math.cos(a * 2) - .35 * side(a), 2.8, m, -1.5, 1.5, thick=.1, wave=.02)
    if kind == "stubble": shell((0, -.02, C[2] - .05), HR, (.8, .835, 1.05), lambda a: 1.82 - .3 * side(a), 2.7, mat("stb", col, .8), -1.45, 1.45, thick=.012)
    if kind == "goatee": ball(0, -.33, C[2] - .39, .09, m, (.95, .75, 1.25), 4)
    if kind in ("tash", "big", "bigtash", "goatee"):
        w = 1.35 if kind == "bigtash" else 1
        for s in (-1, 1): pipe([(s * .015, -.425, C[2] - .195), (s * .085 * w, -.425, C[2] - .205), (s * .16 * w, -.37, C[2] - .235 - (.05 if kind == "bigtash" else 0))], .036 * w, m)
def specs(kind, col="#17181d"):
    m = lacq(col)
    for s in (-1, 1):
        x, y, z = s * .155, -.42, C[2] + .012
        if kind == "shades": o = plate(curve([(-.115, .06), (.115, .07), (.105, -.055), (0, -.09), (-.1, -.05)], 5), .022, mat("lens", "#101216", .08, 0, 1), x, y, z, .008, (0, 0, s * .18))
        else: torus(x, y, z, .108, .014, m, (pi / 2, 0, s * .18), (1, .95, 1)); cyl(x, y, z - .004, .1, .008, mat("clr", "#e8f2f4", .05, 0, 1, 0, 1.4, 0, .22), 0, (pi / 2, 0, s * .18), 32)
        rod((s * .262, y + .03, z + .025), (s * .405, -.02, z + .03), .012, m)
    rod((-.05, -.437, C[2] + .03), (.05, -.437, C[2] + .03), .012, m)

# ── 帽子 ──
def cap(col="#23365c", band="#141a2a", bdg=True, vis="#14151b"):
    """大檐帽"""
    z = C[2] + .235; m = cloth(col); lathe([(.43, 0), (.435, .1), (.5, .2), (.56, .27), (.53, .33), (.3, .37), (.12, .378), (.0, .38)], m, 0, .02, z, 1, 1.0).rotation_euler = (.13, 0, 0)
    lathe([(.446, .0), (.449, .1)], cloth(band), 0, .02, z, 1, 1.0, thick=.012).rotation_euler = (.13, 0, 0)
    n = 24; P = [(math.sin(a) * .45, -math.cos(a) * .45, 0) for a in [-1.02 + 2.04 * i / n for i in range(n + 1)]]; Q = [(math.sin(a) * .47, -.14 - math.cos(a) * .56, -.1) for a in [-.94 + 1.88 * i / n for i in range(n + 1)]]; k = n + 1
    o = mesh([(a, b + .02, z + .045) for a, b, _ in P] + [(a, b + .02, z + c) for a, b, c in Q], [(i, i + k, i + k + 1, i + 1) for i in range(n)], mat("vis", vis, .16, 0, .9), True); t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = .022
    rod((-.4, -.24, z + .062), (.4, -.24, z + .062), .001, gold()); pipe([(-.415, -.17, z + .06), (-.25, -.4, z + .055), (0, -.47, z + .052), (.25, -.4, z + .055), (.415, -.17, z + .06)], .016, gold())
    if bdg: badge(0, -.585, z + .235, .23, rot=(-.3, 0, 0))
def fedora(col="#5a4636", band="#231c19", tip=.06):
    z = C[2] + .17; m = cloth(col); R = have()
    lathe([(.7, .055), (.62, .0), (.5, -.01), (.43, .02), (.425, .16), (.4, .34), (.34, .41), (.2, .37), (.08, .34), (.0, .335)], m, 0, 0, 0, 1, 1.02, thick=.03); lathe([(.445, .03), (.442, .13)], cloth(band), 0, 0, 0, 1, 1.02, thick=.018)
    group(R, (0, .02, z), (tip, .05, 0))
def ballcap(col="#2f7a4d", brim=None, back=False):
    z = C[2] + .17; m = cloth(col); R = have(); shell((0, 0, 0), .45, (.99, 1.02, .98), 0, 1.5, m, thick=.03); ball(0, 0, .46, .03, m)
    n = 20; P = [(math.sin(a) * .44, -math.cos(a) * .45, .03) for a in [-1.05 + 2.1 * i / n for i in range(n + 1)]]; Q = [(math.sin(a) * .4, -.32 - math.cos(a) * .5, -.03 + .05 * math.cos(a * 1.5)) for a in [-.8 + 1.6 * i / n for i in range(n + 1)]]; k = n + 1
    o = mesh(P + Q, [(i, i + k, i + k + 1, i + 1) for i in range(n)], cloth(brim or col), True); t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = .026
    group(R, (0, .03, z), (-.09, 0, pi if back else 0))
def beanie(col="#4a5560"): shell((0, .01, C[2] + .06), .5, (.86, .87, .98), 0, 1.3, cloth(col), thick=.05, wave=.006); shell((0, .01, C[2] + .06), .5, (.9, .91, 1.0), 1.12, 1.42, cloth(mix(col, "#ffffff", .1)), thick=.06)
def helmet(col="#2c3138", visor=True):
    m = lacq(col); shell((0, .03, C[2] + .05), .5, (.98, 1.03, 1.06), 0, lambda a: 1.3 + .75 * side(a), m, thick=.05); torus(0, .03, C[2] + .16, .5, .022, rubber(), (0, 0, 0), (1, 1.05, 1))
    if visor: shell((0, 0, C[2] + .03), .57, (.98, 1.08, 1.05), .75, 1.32, mat("vsr", "#a9c3cc", .06, .0, 1, .75), -1.05, 1.05, thick=.02)
def tophat(): pass
def mask(col="#23252b", eyes=True):
    m = cloth(col); shell((0, -.005, C[2] - .03), .5, (.86, .87, 1.08), 0, lambda a: 1.28 if abs(a) < .72 else 2.8, m, thick=.03); shell((0, -.005, C[2] - .03), .5, (.86, .87, 1.08), 1.78, 2.8, m, -.8, .8, thick=.03)
def hood(col="#565b64"): shell((0, .06, C[2] + .02), .56, (.93, .92, 1.08), 0, lambda a: .95 + 1.6 * min(1, max(0, (abs(a) - .3) / .5)), cloth(col), thick=.06)
def phones(col="#2b2e35"):
    torus(0, .02, C[2] + .02, .5, .03, lacq(col), (pi / 2, 0, 0), (.94, 1.06, 1))
    for s in (-1, 1): cyl(s * .46, .02, C[2] - .1, .13, .12, lacq("#c8452f"), .03, (0, pi / 2, 0), 32); cyl(s * .4, .02, C[2] - .1, .12, .1, rubber(), .03, (0, pi / 2, 0), 32)
    pipe([(-.46, -.03, C[2] - .14), (-.42, -.34, C[2] - .3), (-.14, -.46, C[2] - .31)], .013, black()); ball(-.13, -.465, C[2] - .31, .036, rubber(), sub=3)

# ── 衣服 ──
def torso(col, w=1.0, m=None, bare=None):
    m = m or cloth(col); lathe([(.62 * w, -.2), (.64 * w, .15), (.68 * w, .5), (.66 * w, .74), (.52 * w, .9), (.3, .99), (.17, 1.03)], m, 0, .03, 0, 1, .62)
    for s in (-1, 1): pipe([(s * .5 * w, .03, .75), (s * .66 * w, .02, .6), (s * .75 * w, -.03, .2), (s * .74 * w, -.08, -.3)], .16, m)
def collar(col, open=.1, m=None):
    m = m or cloth(col)
    for s in (-1, 1): plate([(0, 0), (s * .23, .075), (s * .25, -.04), (s * .11, -.19)] if s > 0 else [(0, 0), (.11 * s, -.19), (.25 * s, -.04), (.23 * s, .075)], .035, m, s * open * .35, -.285, 1.035, .01, (-.5, 0, s * .3))
    torus(0, .02, 1.02, .2, .035, m, (0, 0, 0), (1, 1, .9))
def tie(col): m = cloth(col); plate([(-.045, .045), (.045, .045), (.03, -.045), (-.03, -.045)], .05, m, 0, -.335, .965, .012, (-.4, 0, 0)); plate([(-.03, .02), (.03, .02), (.075, -.48), (0, -.57), (-.075, -.48)], .03, m, 0, -.385, .905, .01, (-.12, 0, 0))
def lapel(col, shirt="#efe8da", tcol=None, w=1.0):
    plate([(-.17, .34), (.17, .34), (.02, -.35), (-.02, -.35)], .05, cloth(shirt), 0, -.352, .68, .008, (-.2, 0, 0)); collar(shirt)
    if tcol: tie(tcol)
    m = cloth(mix(col, "#000000", .16))
    for s in (-1, 1): P = [(0, -.44), (.16, -.02), (.27, .02), (.21, .1), (.25, .33), (.15, .36)]; plate([(s * a, b) for a, b in (P if s > 0 else P[::-1])], .045, m, s * .015, -.41, .68, .012, (-.19, 0, s * .12))
    for i in range(2): ball(.05, -.45, .16 - i * .16, .026, black(), (1, .5, 1), 3)
def uniform(col, tcol="#1c2338", star5=True, w=1.0):
    torso(col, w); collar(mix(col, "#ffffff", .07)); 
    if tcol: tie(tcol)
    d = cloth(mix(col, "#000000", .22))
    for s in (-1, 1):
        box(s * .27, -.4, .42, .23, .04, .2, cloth(mix(col, "#000000", .1)), .015, (-.05, 0, s * .22)); box(s * .27, -.415, .59, .25, .045, .06, d, .014, (-.05, 0, s * .22))
        box(s * .47 * w, .0, .895, .24, .13, .035, d, .012, (0, s * .42, 0)); ball(s * .55 * w, .0, .885, .024, gold(), sub=3)
    if star5: badge(.27, -.47, .715, .17, rot=(-.1, 0, .22))
def vest(col="#2b3138", word=True):
    m = rubber(col); lathe([(.655, -.2), (.67, .2), (.7, .52), (.6, .76), (.44, .86)], m, 0, .02, 0, 1, .7, thick=.05)
    for s in (-1, 1): box(s * .25, -.5, .18, .2, .1, .2, rubber(mix(col, "#ffffff", .07)), .025, (0, 0, s * .2)); box(s * .25, -.515, .34, .21, .1, .06, rubber(mix(col, "#000000", .3)), .015, (0, 0, s * .2))
    if word: box(0, -.5, .52, .42, .04, .12, lacq("#e9b93f"), .01, (-.12, 0, 0))
def coat(col, shirt="#efe8da", tcol=None):
    """竖领大衣"""
    torso(col, 1.06); lapel(col, shirt, tcol); m = cloth(mix(col, "#000000", .1))
    shell((0, .04, .98), .34, (1.02, .98, .9), .95, 1.7, m, .62, 2 * pi - .62, thick=.05)

# ── 登场的人 ──
def give(f, x, z, k, rot=(0, 0, 0), y=-.78):
    """手里拿的东西，摆在胸前"""
    import gear; b = have(); gear.ITEMS[f]() if isinstance(f, str) else f(); group(b, (x, y, z), rot, k)
def fist(x, z, sk, y=-.72): m = skin(sk); ball(x, y, z, .12, m, (1, .85, .95), 4); [ball(x + s * .055 - .05, y - .085, z + .02, .042, m, sub=3) for s in (0, 1, 2)]
SK = dict(a="#e2a67e", b="#c98a5f", c="#8f5d3d", d="#6b4430", e="#efc3a0", f="#d8986c")
ZS = "#93a865"
def officer(i, z=False):
    """八个座位的警员；z 是变成僵尸以后"""
    cols = ["#2f62ad", "#b5382f", "#3f8a4e", "#d39a26", "#7a4fa0", "#2b8c90", "#cf6a2a", "#4a5568"]; sk = ZS if z else SK["aebdfcab"[i]]; uniform(cols[i], ["#1c2338", None, "#1c2e22", "#3a2a12", None, "#12292c", None, "#a92c28"][i])
    h = dict(z=z, look=0 if z else [.5, -.5, .4, -.4, .5, -.4, .3, -.5][i], mood=-1.2 if z else [.9, .3, .6, 1.0, .4, .2, .9, 1.2][i], mouth="open" if z else ["smirk", "smile", "flat", "frown", "smile", "smile", "smirk", "flat"][i], lid=.62 if z else [.42, .36, .5, .5, .36, .3, .46, .55][i])
    if i == 0: head(sk, **h); hair("short", "#2a1d16", True); cap()
    if i == 1: head(sk, lash=True, lips=None if z else "#b23c3c", brow="#7a2f18", **h); hair("bob", "#a3421f"); 
    if i == 2: head(sk, **h); beard("bigtash", "#3a2619"); hair("short", "#3a2619", True); ballcap("#2c6a3a", "#22502c")
    if i == 3: head(sk, brow="#1a1412", **h); beard("full", "#1c1614"); hair("crew", "#1c1614")
    if i == 4: head(sk, lash=True, lips=None if z else "#8f2f3c", **h); hair("bun", "#1c1514"); specs("round", "#e0b04a")
    if i == 5: head(sk, brow="#5a3a20", **h); hair("curly", "#6b4122"); 
    if i == 6: head(sk, brow="#c07a2a", lash=True, lips=None if z else "#c25a4a", **h); hair("pony", "#d9922e")
    if i == 7: head(sk, brow="#d8d4cc", old=True, **h); beard("tash", "#dedad2"); hair("rim", "#d8d4cc")
    if z: [pipe([(.2 + a, -.45 + a * .3, C[2] - .16 - b), (.31 + a, -.38 + a * .3, C[2] - .2 - b)], .012, skin("#5a2f2a")) for a, b in ((0, 0), (-.02, .06))]
def agent(): coat("#33507f", tcol="#1d2c4a"); head(SK["b"], .1, .5, mood=.9, mouth="flat"); hair("side", "#2a1d16"); badge(.34, -.62, .5, .3, rot=(-.1, 0, .15))
def kingpin(): torso("#3a2226", 1.12); lapel("#3a2226", "#e8e0d0", "#d2a33c"); head(SK["a"], -.2, .58, mood=1.5, mouth="smirk", jaw=1.1); hair("slick", "#17130f"); beard("goatee", "#17130f"); fedora("#2a1c20", "#a92c28", .12); pipe([(.1, -.44, C[2] - .27), (.26, -.66, C[2] - .3)], .032, paint("#6a3f22", .8)); ball(.27, -.675, C[2] - .302, .034, mat("ash", "#c9502a", .7), sub=3)
def armsdealer(): coat("#5a4632", "#2b2a2c"); head(SK["a"], .4, .6, mood=1, mouth="smirk"); hair("crew", "#1c1614", True); specs("shades"); fedora("#46372a", "#1d1713", .1); give("gun", -.05, .32, .36, (0, -.25, .3)); fist(-.2, .17, SK["a"], -.72)
def bodyguard(): torso("#23252b", 1.16); head(SK["d"], 0, .55, mood=1.4, mouth="frown", jaw=1.12); specs("shades"); [pipe([(s * .72, -.2, .25), (s * .3, -.62, .3), (-s * .3, -.68, .34 + s * .03)], .15, cloth("#23252b")) for s in (-1, 1)]; fist(.42, .38, SK["d"], -.62); fist(-.42, .32, SK["d"], -.66)
def hustler(): coat("#6f6a42", "#c9b48a"); head(SK["b"], -.6, .5, mood=-.6, mouth="smirk"); beard("stubble", "#8f6440"); beanie("#8a3b2c"); [give(lambda c=c: box(0, 0, -.7, 1.0, .03, 1.45, paper(c), .06), -.18 + i * .16, .3 + (i == 1) * .04, .26, (0, -.35 + i * .35, 0), -.72 - i * .02) for i, c in enumerate(("#f7f1e2", "#a92c28", "#f7f1e2"))]; fist(0, .14, SK["b"], -.76)
def thief(): torso("#ded8ca"); collar("#ded8ca"); tie("#a92c28"); head(SK["e"], .5, .45, mood=.6, mouth="smirk"); hair("slick", "#1c1614"); beard("tash", "#1c1614"); [give(lambda c=c: (box(0, 0, -.5, 1.5, .03, 1.0, lacq(c), .05), box(-.4, -.02, -.3, .45, .02, .6, paper("#e6b08c"), .02), [box(.28, -.02, .16 - j * .2, .6, .02, .07, paper("#4a5568"), 0) for j in range(3)]), -.1 + i * .12, .24 + i * .13, .28, (0, -.3 + i * .4, 0), -.74 + i * .03) for i, c in enumerate(("#7fa3c9", "#d9c07a", "#a8c090"))]
def infiltrator(): torso("#2b2e35"); head(SK["a"], .5, .35, lash=True, mood=.5, mouth=None); mask("#2b2e35"); hood("#383c45"); give(lambda: knife_free(), .1, .3, .3, (0, -.6, 0))
def knife_free():
    import gear; gear.torus(0, 0, .45, .3, .06, gold(), (pi / 2, 0, 0)); rod((0, 0, .15), (0, 0, -.85), .06, gold()); [box(.14, 0, z, .24, .08, .1, gold(), .02) for z in (-.8, -.55)]
def informant(): torso("#3f8a5a"); collar("#e8e2d2"); head(SK["d"], .7, .25, lash=True, lips="#a83f45", mood=-.8, mouth="flat"); hair("curly", "#1c1412", True); ballcap("#3f8a5a", "#e8e2d2"); pipe([(.7, -.25, .2), (.55, -.6, .55), (.24, -.62, 1.12)], .11, cloth("#3f8a5a")); m = skin(SK["d"]); ball(.2, -.6, 1.2, .1, m, (1, .6, 1.1), 4); [pipe([(.16 - i * .045, -.62, 1.24), (.1 - i * .06, -.58, 1.38)], .032, m) for i in range(3)]
def interrogator(): torso("#3a3140"); lapel("#3a3140", "#b8b2c0"); head(SK["e"], -.2, .55, lash=True, lips="#7a2a34", mood=1.1, mouth="flat"); hair("bob", "#17131a"); give(lambda: (vlamp()), .32, .5, .34, (0, .5, 0))
def vlamp(): lathe([(.0, .5), (.18, .48), (.3, .3), (.5, -.15)], lacq("#3f7a58"), thick=.03); ball(0, 0, -.05, .2, mat("bulb", "#fff2c4", .3), sub=4); rod((0, 0, .5), (0, 0, .75), .05, steel())
def shark(): torso("#4d79a8"); collar("#4d79a8"); [pipe([(s * .2, -.36, .98), (s * .28, -.46, .5), (s * .25, -.43, -.1)], .03, cloth("#2a2320")) for s in (-1, 1)]; head(SK["a"], -.4, .55, mood=1.5, mouth="frown", jaw=1.1); hair("crew", "#8a5a2c"); beard("stubble", "#b47a55"); give(lambda: [(box(0, 0, z, 1.2, .5, .2, paper("#8fb07a"), .03), box(0, 0, z, .3, .52, .21, paper("#f0e6c8"), .01)) for z in (-.3, -.08, .14)], -.1, .22, .42, (0, .1, .3)); fist(.18, .16, SK["a"], -.78)
def looter(): torso("#5a5f69"); head(SK["a"], .7, .4, mood=1, mouth=None, brow="#a5461f"); shell((0, -.01, C[2] - .06), .5, (.86, .9, 1.1), 1.62, 2.8, cloth("#a92c28"), -1.5, 1.5, thick=.035); hair("short", "#a5461f", True); hood("#5a5f69"); give(lambda: (box(0, 0, -.6, 1.7, .7, 1.0, paint("#b98a55", .9), .03), box(0, -.36, -.3, 1.1, .02, .4, lacq("#e9b93f"), .01)), 0, .2, .4); give("Coffee", -.18, .5, .2)
def mole(): torso("#a92c28"); collar("#a92c28"); head(SK["e"], -.7, .5, mood=-.7, mouth="flat"); hair("side", "#1c1614"); beard("full", "#1c1614"); give(lambda: (box(0, 0, -.7, 1.1, .08, 1.45, paint("#dba94a", .8), .03), box(-.25, 0, .72, .5, .08, .15, paint("#dba94a", .8), .03), box(0, -.045, -.1, .7, .02, .22, lacq("#a92c28"), .01)), .05, .26, .36, (0, .15, 0)); fist(-.16, .12, SK["e"], -.8)
def sniper(): torso("#7fa3c9"); collar("#7fa3c9"); tie("#17191f"); head(SK["a"], .2, .5, mood=.8, mouth="flat"); hair("long", "#17131a"); d = rubber(); rod((-.95, -.62, .28), (.95, -.62, .78), .035, iron()); box(-.35, -.62, .3, .7, .11, .15, d, .04, (0, -.255, 0)); xc = rod((-.42, -.64, .66), (.05, -.64, .785), .055, d); fist(.3, .56, SK["a"], -.68); fist(-.28, .38, SK["a"], -.7)
def spy(): torso("#1d1f26", .95); head(SK["e"], .6, .45, lash=True, lips="#b32a30", mood=.6, mouth="smirk", brow="#8a2a18"); hair("bun", "#b03a1e"); [ball(math.sin(a) * .235, -.06 - math.cos(a) * .22, .99 - .07 * math.cos(a), .032, white(), sub=3) for a in [-1.3 + i * .29 for i in range(10)]]; g = mat("mart", "#dff0ea", .04, 0, 1, 0, 1.4, 0, .35); give(lambda: (lathe([(.02, 0), (.55, .55)], g, thick=.03), lathe([(.0, .03), (.42, .44), (.0, .44)], mat("gin", "#d9d88a", .1, 0, 1)), rod((0, 0, 0), (0, 0, -.7), .04, white()), cyl(0, 0, -.75, .35, .05, white(), .02, n=40), ball(.1, 0, .46, .11, lacq("#7f9a3a"), sub=3)), .26, .5, .34); fist(.24, .28, SK["e"], -.76)
def transporter(): torso("#8a8f79"); collar("#8a8f79"); head(SK["f"], -.5, .35, lash=True, lips="#b25a4a", mood=.2, mouth="smile"); hair("pony", "#2a1d16", True); ballcap("#2b8c90", "#1f6a6e"); give(lambda: (box(0, 0, -.55, 1.5, .5, 1.0, paint("#c79a63", .9), .03), box(0, -.255, -.55, .2, .01, 1.0, paper("#e6d2a0"), 0), box(.42, -.26, .05, .4, .01, .28, paper("#f7f1e2"), 0)), 0, .22, .4, (0, 0, .15))
def smuggler(): coat("#7a5230", "#d8c89a"); head(SK["b"], -.7, .3, mood=-.4, mouth="smirk"); hair("short", "#2a1d16", True); beard("goatee", "#2a1d16"); specs("round", "#2a2320"); fedora("#7a5230", "#3a2618"); [pipe([(-.62 + i * .1, -.5, .62), (-.6 + i * .1, -.56, .5)], .02, gold()) for i in range(1)]; [ (torus(-.36 + (i % 2) * .02, -.6, .55 - i * .2, .07, .022, gold(), (pi / 2, 0, 0)), box(-.36, -.6, .59 - i * .2, .05, .02, .06, wood("#5b3a22"), 0)) for i in range(3)]
COP = "#2f62ad"
def ambassador(): coat("#4a4038", tcol="#2f62ad"); head(SK["a"], .4, .4, mood=.1, mouth="smile"); hair("side", "#6a5a4c"); give("DuffelBag", 0, .15, .3)
def coroner(): torso("#eef0ee"); collar("#eef0ee"); head(SK["d"], -.3, .5, mood=-.3, mouth=None); hair("crew", "#17131a"); m = cloth("#8fc0bd"); shell((0, -.02, C[2] - .06), .5, (.84, .9, 1.06), 1.66, 2.6, m, -1.1, 1.1, thick=.03); [pipe([(s * .35, -.28, C[2] - .12), (s * .41, .02, C[2] - .02)], .012, white()) for s in (-1, 1)]; shell((0, 0, C[2] + .06), .5, (.9, .92, .96), 0, 1.15, m, thick=.03); give(lambda: (rod((0, 0, -.8), (0, 0, .2), .07, steel()), plate(curve([(-.08, .2), (.08, .2), (.1, .5), (0, .85), (-.05, .5)], 3), .03, steel())), .3, .42, .3, (0, .35, 0)); fist(.26, .24, "#4f97b8", -.76)
def analyst(): torso("#27374f"); collar("#d8802c"); head(SK["a"], -.5, .5, mood=.4, mouth="flat"); hair("short", "#2a1d16", True); ballcap("#27374f"); give(lambda: (torus(0, 0, .3, .5, .07, steel(), (pi / 2, 0, 0)), cyl(0, 0, .28, .47, .02, mat("mag", "#cfe6ee", .03, 0, 1, 0, 1.4, 0, .35), 0, (pi / 2, 0, 0), 48), rod((0, 0, -.2), (0, 0, -.9), .09, wood("#5b3a22"))), -.18, .52, .4, (0, -.3, 0)); fist(-.12, .22, "#4f97b8", -.78)
def decoy(): torso("#b9bcc0"); head(SK["f"], 0, .2, mood=-1, mouth="open"); specs("shades", "#d8a63c"); hair("side", "#17131a"); beard("tash", "#17131a"); [torus(0, -.42 - i * .012, .42, r, .035, lacq("#c4352e"), (pi / 2 - .1, 0, 0)) for i, r in enumerate((.27, .16))]; ball(0, -.45, .42, .055, lacq("#c4352e"), (1, .4, 1), 4)
def deputy(): uniform("#b59a62", "#4a3a20"); head(SK["a"], .6, .45, mood=.9, mouth="flat"); hair("side", "#5a3a22"); give(lambda: plate(star(5, .62, .27), .1, gold(), 0, 0, 0, .05), 0, .4, .4, (0, 0, 0), -.8); fist(0, .2, SK["a"], -.76)
def dispatcher(): uniform("#6a5fa8", None, w=.96); head(SK["e"], -.3, .4, lash=True, lips="#b0505a", mood=.9, mouth="open"); hair("long", "#8a5230"); phones()
def manager(): uniform("#4a6fc0", "#1c2338", w=1.08); head(SK["b"], .3, .4, mood=-.4, mouth="flat", jaw=1.12); hair("rim", "#1c1614"); give(lambda: (box(0, 0, -.6, 1.1, .12, 1.3, paint("#cfd8d6", .4), .04), box(0, -.02, .6, 1.16, .16, .16, lacq("#c4352e"), .03), box(0, -.07, .15, .8, .02, .32, paper("#f7f1e2"), .005), [box(0, -.085, .38 - i * .09, .6, .006, .03, mat("ink", "#3a4358", .8), 0) for i in range(3)], box(-.05, -.07, -.35, .6, .03, .13, rubber(), .02), box(.18, -.07, -.52, .14, .03, .25, rubber(), .02)), 0, .3, .42, (0, .1, 0)); fist(.26, .2, SK["b"], -.8)
def inspector(): uniform("#2f7fae", "#14283a"); head(SK["d"], -.5, .55, mood=.9, mouth="frown"); hair("crew", "#17131a"); give("InspectionGloves", -.3, .34, .28, (0, -.2, 0)); give("InspectionGloves", .3, .34, .28, (0, .2, 0))
def instructor(): torso("#6b8a3f"); head(SK["d"], .3, .45, lash=True, lips="#8f3a34", mood=1.3, mouth="open"); hair("pony", "#1c1412"); pipe([(-.12, -.33, .95), (0, -.47, .62), (.12, -.33, .95)], .013, black()); ball(0, -.5, .58, .07, lacq("#e9b93f"), (1.3, .7, 1), 4); [pipe([(s * .7, -.3, .2), (s * .42, -.64, .5), (s * .2, -.72, .74 - .1 * s)], .12, cloth("#6b8a3f")) for s in (-1, 1)]; [ball(s * .18, -.76, .8 - .1 * s, .13, rubber(), sub=4) for s in (-1, 1)]
def labtech(): torso("#f0f0ec"); lapel("#e6e6e0", "#b48ac0"); head(SK["a"], -.4, .4, lash=True, lips="#8f4a6a", mood=.3, mouth="flat"); hair("bob", "#1a1720"); specs("round", "#3f7fae"); give(lambda: (lathe([(.0, -.7), (.55, -.7), (.58, -.6), (.14, .15), (.14, .55), (.2, .6)], mat("fl", "#dfeef0", .05, 0, 1, 0, 1.4, 0, .3), thick=.03), lathe([(.0, -.66), (.5, -.66), (.32, -.2), (.0, -.2)], mat("chem", "#c4457a", .15, 0, .8))), .1, .32, .38); fist(.1, .36, "#4f97b8", -.8)
def negotiator(): torso("#2f5a8c"); hood_back("#2f5a8c"); head(SK["f"], .3, .4, mood=-.5, mouth="open"); hair("side", "#6b4122"); give(lambda: (lathe([(.12, -.5), (.16, .0), (.34, .4), (.5, .55)], lacq("#c4352e"), thick=.04), cyl(0, 0, -.72, .16, .24, rubber(), .03, n=32), box(0, .22, -.4, .1, .3, .14, rubber(), .03)), .22, .52, .5, (.4, -.5, 0), -.74); fist(.36, .34, SK["f"], -.74)
def hood_back(c): shell((0, .16, 1.02), .36, (1.1, .9, .8), .9, 2.0, cloth(c), .7, 2 * pi - .7, thick=.07)
def paperpusher(): uniform("#4a8ac0", "#1c2c40"); head(SK["a"], .1, .7, mood=-1, mouth="frown", old=True); hair("rim", "#4a3322"); give(lambda: [box(kit.rnd.uniform(-.06, .06), 0, -.6 + i * .09, 1.5, 1.0, .08, paper(("#fbf7ec", "#f0e6cc", "#fbf7ec")[i % 3]), .005, (0, 0, kit.rnd.uniform(-.12, .12))) for i in range(12)], 0, .26, .4, (.15, 0, .2))
def paramedic(): torso("#d8dcdf"); vest("#2b3f66", False); head(SK["e"], .4, .35, lash=True, lips="#b25a4a", mood=-.2, mouth="flat"); hair("pony", "#8a5230", True); helmet("#eceae2", False); [box(0, -.51 - i * .002, C[2] + .39 - b / 2, a, .03, b, lacq("#c4352e"), .008, (-.75, 0, 0)) for i, (a, b) in enumerate(((.2, .065), (.065, .2)))]; give("MedKit", 0, .16, .36)
def peace(): uniform(COP, None, w=1.05); head(SK["a"], .2, .3, mood=-.6, mouth="smile", old=True, brow="#a8a298"); beard("big", "#a8a298"); hair("long", "#a8a298", True); cap("#2f62ad"); m = skin(SK["a"]); fist(.42, .42, SK["a"], -.74); [pipe([(.38 + s * .035, -.78, .48), (.38 + s * .1, -.8, .78)], .042, m) for s in (-1, 1)]
def prosecutor(): torso("#5a5f69"); lapel("#5a5f69", "#eee7d8"); head(SK["d"], -.6, .4, lash=True, lips="#8f2f3c", mood=1.1, mouth="open"); hair("long", "#17131a"); give("RestrainingOrder", 0, .24, .36)
def psychologist(): torso("#7a6a8c"); collar("#e8e2d2"); head(SK["e"], .3, .5, mood=-1, mouth="smile", old=True); hair("side", "#8a857c"); beard("full", "#8a857c"); specs("round", "#5b3a22"); give(lambda: (box(0, 0, -.6, .95, .07, 1.25, wood("#7a4a28"), .03), box(0, -.045, -.52, .82, .02, 1.02, paper("#fbf7ec"), .005), box(0, -.06, .5, .34, .05, .16, steel(), .02), [box(-.05, -.058, .3 - i * .17, .55, .006, .035, mat("ink", "#3a4358", .8), 0) for i in range(5)]), -.02, .3, .42, (0, .12, 0)); fist(.2, .16, SK["e"], -.8)
def recruiter(): uniform("#3a78b0", "#20344a"); head(SK["f"], .1, .35, lash=True, lips="#b0505a", mood=-.2, mouth="smile"); hair("bob", "#c08a4a"); give(lambda: (box(0, 0, -.7, 1.1, .02, 1.4, paper("#f0e0b0"), .005), badge(0, -.03, .2, .6), box(0, -.02, -.35, .8, .012, .12, lacq("#b5382f"), 0), box(0, -.02, -.52, .6, .012, .06, lacq("#2f62ad"), 0)), .08, .3, .42, (0, .14, 0))
def sharpshooter(): torso("#4a5568"); vest("#2b3138", False); head(SK["e"], .1, .55, lash=True, lips="#9a4a4a", mood=1.1, mouth="flat"); hair("pony", "#3a2619", True); ballcap("#2b3138"); d = rubber(); rod((-.85, -.68, .7), (.9, -.68, .2), .04, iron()); box(.1, -.68, .3, .62, .12, .16, d, .04, (0, .28, 0)); rod((-.02, -.7, .66), (.44, -.7, .53), .06, d); fist(-.3, .52, "#2b3138", -.74); fist(.36, .3, "#2b3138", -.76)
def sheriff(): uniform("#b59a62", "#3a2a18", False); badge(.27, -.47, .715, .1); plate(star(6, .15, .075), .04, gold(), .27, -.49, .72, .012, (-.1, 0, .22)); head(SK["a"], .2, .6, mood=1, mouth="flat", old=True, brow="#b8b2a8"); beard("bigtash", "#b8b2a8"); hair("crew", "#b8b2a8", True); fedora("#7a5f3a", "#33261a", .02)
def swat(): torso("#3f4a3a"); vest("#2f372c"); head(SK["f"], .5, .5, mood=1.3, mouth=None); mask("#23272a"); helmet("#3f4a3a"); give("SmokeGrenade", -.4, .34, .26, (0, -.2, 0)); fist(-.4, .22, "#23252b", -.78)
def translator(): uniform("#2f7fae", None); head(SK["a"], -.3, .3, lash=True, lips="#a84a50", mood=-.1, mouth="open"); hair("bun", "#1a1720"); [(give(lambda c=c: (plate(curve([(-.7, .4), (.7, .4), (.7, -.3), (-.2, -.3), (-.45, -.62), (-.42, -.3), (-.7, -.3)], 1), .08, paper(c), bevel=.04), [box(0, -.05, .16 - i * .2, .9 - .3 * i, .02, .08, paper("#4a5568"), .01) for i in range(2)]), x, h, .28, (0, r, 0))) for c, x, h, r in (("#f7f1e2", -.32, .5, -.08), ("#f0cf6a", .28, .24, .08))]
def warden(): uniform("#4a6a5a", "#1c2c24"); head(SK["c"], .4, .5, lash=True, lips="#7a2f34", mood=1.1, mouth="flat"); hair("bun", "#17131a", True); cap("#33503f", "#16231c"); give(lambda: (torus(0, 0, .35, .42, .05, steel(), (pi / 2, 0, 0)), [(rod((x, 0, -.02), (x * 1.3, 0, -.85), .055, gold()), torus(x, 0, .02, .1, .035, gold(), (pi / 2, 0, 0)), box(x * 1.3 + .1, 0, -.85, .18, .06, .16, gold(), .015)) for x in (-.24, 0, .24)]), .05, .3, .38)
from functools import partial
CAST = dict({f"cop{i}": partial(officer, i) for i in range(8)}, **{f"zom{i}": partial(officer, i, True) for i in range(8)}, agent=agent, kingpin=kingpin, ArmsDealer=armsdealer, Bodyguard=bodyguard, Hustler=hustler, IdentityThief=thief, Infiltrator=infiltrator, Informant=informant, Interrogator=interrogator, LoanShark=shark, Looter=looter, Mole=mole, Sniper=sniper, Spy=spy, Transporter=transporter, Smuggler=smuggler,
    Ambassador=ambassador, Coroner=coroner, CrimeSceneAnalyst=analyst, Decoy=decoy, Deputy=deputy, Dispatcher=dispatcher, EvidenceManager=manager, Inspector=inspector, Instructor=instructor, LabTechnician=labtech, Negotiator=negotiator, PaperPusher=paperpusher, Paramedic=paramedic, PeaceOfficer=peace, Prosecutor=prosecutor, Psychologist=psychologist, Recruiter=recruiter, Sharpshooter=sharpshooter, Sheriff=sheriff, SwatOfficer=swat, Translator=translator, Warden=warden)
