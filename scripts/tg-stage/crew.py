"""帮派成员、专家、挑战牌和道具的小图。人物骨架借用无间风云（gc-stage/people.py）。
用法：python crew.py 输出目录 份数 第几份 [名字…]"""
from vault import *; import people; from people import *
def domino(col="#1d2125"):
    """蒙眼罩：一条贴着脸的布，眼睛从里面露出来"""
    m = cloth(col); up = lambda a: 1.24 + .1 * abs(a) - .07 * math.cos(a * 6) * (abs(a) < .9); dn = lambda a: 1.80 - .12 * abs(a) + .09 * math.cos(a * 5.4) * (abs(a) < .9)
    n, k = 150, 36; V, F = [], []; R = HR * 1.012
    for j in range(k + 1):
        for i in range(n + 1): a = -1.5 + 3 * i / n; p = up(a) + (dn(a) - up(a)) * j / k; V.append((R * .8 * math.sin(p) * math.sin(a), -R * .8 * math.sin(p) * math.cos(a), C[2] + R * math.cos(p)))
    hole = lambda q: any(((q[0] - s * .155) / .104) ** 2 + ((q[2] - C[2] - .012) / .074) ** 2 < 1 for s in (-1, 1))
    for j in range(k):
        for i in range(n):
            q = (j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1)
            if not hole([sum(V[v][c] for v in q) / 4 for c in range(3)]): F.append(q)
    o = mesh(V, F, m, True); t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = .022; t.offset = 1
    for s in (-1, 1): pipe([(s * .385, -.12, C[2] + .0), (s * .42, .05, C[2] + .03), (s * .3, .3, C[2] + .04)], .02, m)
def give(f, x, z, k, rot=(0, 0, 0), y=-.78): people.give(f, x, z + .25, k, rot, y)
def fist(x, z, sk, y=-.72): people.fist(x, z + .25, sk, y)
def body(kind, col, shirt="#efe8da", tcol=None):
    if kind == "coat": coat(col, shirt, tcol)
    elif kind == "suit": torso(col, 1.04); lapel(col, shirt, tcol)
    elif kind == "roll": torso(col); [torus(0, .02, .98 + i * .06, .215 - i * .008, .045, cloth(mix(col, "#ffffff", .06))) for i in range(3)]
    elif kind == "stripe": torso(col); [lathe([(r + .012, z), (r + .012, z + .075)], cloth("#efe8da"), 0, .03, 0, 1, .62, thick=.01) for r, z in ((.655, .1), (.675, .3), (.675, .5), (.63, .7))]; torus(0, .02, 1.0, .2, .045, cloth(col))
    else: torso(col); collar(mix(col, "#ffffff", .07))
def crook(wear, face, hairs=None, hat=None, extra=None, m="#1d2125"):
    def go():
        body(*wear); sk, kw = face; head(SK[sk], **kw)
        if hairs: hair(*hairs)
        domino(m); hat and hat(); extra and extra()
    return go
CREW = [
    crook(("suit", "#8f2a26", "#efe8da", "#1d2125"), ("a", dict(look=.2, mood=.4, mouth="smirk")), ("slick", "#1c1614"), lambda: fedora("#8f2a26", "#1d2125")),
    crook(("roll", "#d9a02a"), ("d", dict(look=-.2, mood=.2, mouth="smile", lash=True, lips="#a83f45")), ("curly", "#1c1412")),
    crook(("stripe", "#1f4f78"), ("b", dict(look=.3, mood=.8, mouth="smirk", brow="#2a1d16")), ("crew", "#2a1d16", True), lambda: beanie("#1f4f78"), lambda: beard("stubble", "#8f6440")),
    crook(("coat", "#2f7d5b", "#efe8da", "#d9a02a"), ("e", dict(look=-.3, mood=.5, mouth="smirk", lash=True, lips="#b32a30", brow="#8a2a18")), ("bob", "#b0431e")),
    crook(("suit", "#5d4a86", "#e9dfee", "#d9a02a"), ("e", dict(look=.1, mood=-.3, mouth="flat", old=True, brow="#b9b3a6")), ("side", "#b9b3a6"), None, lambda: beard("bigtash", "#b9b3a6")),
    crook(("suit", "#c4612a", "#2a2320"), ("c", dict(look=-.1, mood=.9, mouth="flat", jaw=1.1)), None, None, lambda: beard("full", "#1c1412")),
    crook(("roll", "#24282d"), ("f", dict(look=.4, mood=.3, mouth="smirk", lash=True, lips="#c0564e")), ("pony", "#17131a"), None, None, "#a92c28"),
    crook(("shirt", "#3f93a8"), ("a", dict(look=0, mood=-.6, mouth="open", brow="#a5461f")), ("curly", "#a5461f", True), lambda: ballcap("#3f93a8", "#efe8da")),
    crook(("coat", "#6d5236", "#c9b48a", "#8f2a26"), ("b", dict(look=-.4, mood=1, mouth="flat")), ("short", "#2a1d16", True), lambda: fedora("#6d5236", "#d9a02a", .1), lambda: beard("goatee", "#2a1d16")),
    crook(("suit", "#c9628a", "#efe8da"), ("d", dict(look=.2, mood=0, mouth="smile", lash=True, lips="#c93a55")), ("bun", "#17131a")),
]
paperc = lambda c=None: paper(c) if c else paper()
def phone_(): box(0, 0, -.5, .46, .16, 1.0, rubber("#2b3036"), .06); box(0, -.09, .08, .36, .02, .3, mat("scr", "#9fc4a4", .2, 0, .5), .015); [box(-.12 + (i % 3) * .12, -.09, -.12 - (i // 3) * .11, .08, .03, .065, lacq("#e8e2d2"), .015) for i in range(12)]; vcyl(-.15, 0, .5, .035, .3, rubber("#2b3036"), .012)
def notes(): [give(lambda c=c: (box(0, 0, -.42, .9, .02, .42, paper("#86ab72"), .006), box(0, -.012, -.37, .78, .006, .32, paper("#b4cd9f"), .004), ycyl(0, -.016, -.21, .11, .01, paper("#5b8250"), 0)), -.16 + i * .16, .34 + i * .03, .5, (0, -.45 + i * .4, 0), -.74 - i * .02) for i, c in enumerate("abc")]
def kbd(): box(0, 0, -.62, 1.5, .1, .95, rubber("#3a4048"), .05); box(0, -.055, -.5, 1.3, .02, .72, mat("scr", "#16302c", .2, 0, .6), .02); [box(-.36 + (i % 2) * .1, -.07, .06 - i * .1, .3 + (i * 37 % 5) * .1, .01, .035, mat("grn", "#8fe3b0", .4), 0) for i in range(6)]
def plan(): box(0, 0, -.5, 1.5, .03, 1.0, paper("#2f66a0"), .006); w = paint("#dfe9f2", .8); [box(x, -.018, z, a, .01, b, w, 0) for x, z, a, b in ((0, -.38, 1.2, .02), (0, .36, 1.2, .02), (-.6, -.38, .02, .76), (.6, -.38, .02, .76), (-.1, -.38, .02, .4), (.25, .0, .7, .02))]; torus(.28, -.02, .18, .1, .012, w, R90)
def playing(): [give(lambda c=c, r=r: (box(0, 0, -.45, .64, .02, .9, paper("#fbf6e8"), .01), [ycyl(px_, -.02, pz_, .075, .012, lacq(r), 0) for px_, pz_ in ((-.15, .22), (.15, .22), (0, 0), (-.15, -.22), (.15, -.22))]), -.15 + i * .15, .3, .5, (0, -.4 + i * .4, 0), -.74 - i * .02) for i, (c, r) in enumerate((("J", "#1d2125"), ("Q", "#b3261e"), ("K", "#1d2125")))]
SPEC = {
    "s1": lambda: (coat("#4c5a52"), head(SK["a"], .7, .35, mood=-.5, mouth="open"), hair("short", "#3a2619", True), ballcap("#4c5a52", "#2e3833"), give(lambda: phone_(), .34, .42, .5, (0, .25, 0)), fist(.34, .22, SK["a"], -.66)),
    "s2": lambda: (torso("#7a3a22"), collar("#e8d8b0"), head(SK["c"], -.3, .4, mood=.2, mouth="smirk"), hair("crew", "#17131a", True), cap("#2b2e35", "#7a3a22", False), specs("shades"), give(lambda: (torus(0, 0, 0, .55, .075, rubber(), R90), ycyl(0, .02, 0, .16, .08, steel(), .02), [rod((0, 0, 0), (math.cos(a) * .52, 0, math.sin(a) * .52), .05, rubber()) for a in (.2, pi - .2, -pi / 2)]), 0, .22, .62, (-.35, 0, 0)), fist(-.32, .26, "#d9c9a0", -.86), fist(.32, .26, "#d9c9a0", -.86)),
    "s3": lambda: (torso("#2c2f45", 1.1), lapel("#2c2f45", "#efe8da", "#d9a02a"), head(SK["e"], .1, .5, mood=.3, mouth="smile", old=True, brow="#b9b3a6", jaw=1.1), hair("rim", "#b9b3a6"), beard("bigtash", "#b9b3a6"), notes()),
    "s4": lambda: (torso("#8a7a5a"), lapel("#8a7a5a", "#d8c89a", "#2c6a6c"), head(SK["d"], -.2, .5, mood=.5, mouth="flat", lash=True, lips="#8f3a34"), hair("bun", "#17131a"), specs("round", "#d9a648"), give(plan, 0, .24, .62, (-.1, .06, 0))),
    "s5": lambda: (torso("#33463f"), head(SK["f"], .3, .45, mood=-.2, mouth="smirk", lash=True, lips="#a84a50"), hood("#3d564c"), specs("round", "#1d2125"), give(kbd, 0, .26, .6, (-.15, 0, 0))),
    "s6": lambda: (torso("#b0532a"), lapel("#b0532a", "#efe8da"), head(SK["a"], 0, .4, mood=-.4, mouth="open"), hair("side", "#5a3a22"), phones(), give(lambda: (box(0, 0, -.6, .9, .06, 1.1, wood("#7a4a2c"), .02), box(0, -.04, -.52, .78, .02, .92, paper(), .005), box(0, -.06, .4, .34, .05, .1, steel(), .02), [box(.06, -.055, .22 - i * .17, .5, .01, .035, mat("ink", "#3a4358", .8), 0) for i in range(4)]), .1, .24, .56, (0, .14, 0))),
    "s7": lambda: (torso("#efe8da"), collar("#efe8da"), head(SK["e"], -.6, .4, mood=.6, mouth="smirk"), hair("slick", "#1c1614"), beard("tash", "#1c1614"), domino(), give(lambda: (box(0, 0, -.6, .86, .03, 1.2, paper("#fbf6e8"), .01), pipe([(.13, -.03, .36), (.13, -.03, .1), (.13, -.03, -.16), (0, -.03, -.32), (-.14, -.03, -.2)], .045, lacq("#b3261e"))), .1, .36, .62, (0, .16, 0)), fist(.12, .0, SK["e"], -.84)),
    "s8": lambda: (torso("#3f6d9c"), collar("#efe8da"), tie("#8f2a26"), head(SK["e"], .2, .5, mood=-.5, mouth="flat", old=True, brow="#7a5a3a"), hair("rim", "#7a5a3a"), specs("round", "#2a2320"), give(lambda: (box(0, 0, -.6, .82, .14, 1.15, rubber("#3a4048"), .05), box(0, -.08, .2, .62, .03, .24, mat("scr", "#b9cfa4", .25, 0, .5), .015), text("21", .14, -.1, .32, .2, black()), [box(-.23 + (i % 4) * .155, -.08, .02 - (i // 4) * .155, .115, .04, .105, lacq("#d9602a" if i % 4 == 3 else "#efe8da"), .02) for i in range(16)]), .05, .24, .56, (0, -.12, 0))),
    "s9": lambda: (torso("#1f2226"), lapel("#1f2226", "#efe8da"), plate([(-.2, .08), (0, .02), (.2, .08), (.2, -.08), (0, -.02), (-.2, -.08)], .06, cloth("#b3261e"), 0, -.36, .95, .02), head(SK["b"], .4, .5, mood=1, mouth="smirk"), hair("side", "#17131a"), beard("goatee", "#17131a"), playing()),
    "s10": lambda: (torso("#4a4f56", 1.18), [torus(0, .02, .98 + i * .06, .23, .05, cloth("#565c64")) for i in range(2)], head(SK["d"], -.1, .55, mood=1.4, mouth="frown", jaw=1.14), beanie("#8f2a26"), [ball(s * .3, -.72, .56, .2, skin(SK["d"]), (1, .85, .95), 4) for s in (-1, 1)], [torus(s * .3 + i * .1 - .15, -.89, .60, .052, .022, gold(), R90) for s in (-1, 1) for i in range(4)]),
}
def reel():
    r = paint("#c9a46a", .9, .1, 60, .5); b = have(); [torus(0, 0, -.55 + i * .1, .5 - .012 * (i % 2), .062, r) for i in range(6)]; pipe([(.45, -.1, -.02), (.3, -.3, .4), (.0, -.1, .62), (-.1, 0, .72)], .055, r); s = steel(); torus(-.1, 0, .82, .09, .035, s, R90); [pipe([(-.1, 0, .86), (-.1 + c * .1, q * .1, 1.0), (-.1 + c * .34, q * .34, .98), (-.1 + c * .4, q * .4, .74)], .042, s) for c, q in ((1, 0), (-1, 0), (0, -1))]; group(b, (0, 0, -.12), (0, 0, 0), .98)
def noise():
    w = lacq("#e6dfce"); box(0, 0, -.85, 1.15, .4, 1.6, w, .1); ycyl(0, -.2, -.32, .4, .03, rubber("#3c444b"), .005, 64); torus(0, -.22, -.32, .39, .055, rubber(), R90); torus(0, -.215, -.32, .22, .025, rubber(), R90); ball(0, -.21, -.32, .12, rubber("#22262b"), (1, .8, 1), 4)
    for i in range(6): box(-.375 + i * .15, -.215, .3, .1, .03, .1 + .06 * i, lacq(["#4f9d6b", "#4f9d6b", "#8fb04a", "#e0a92e", "#d9702a", "#b8302a"][i]), .012)
def motion():
    w = lacq("#e6dfce"); box(0, .1, -.85, 1.1, .2, 1.7, w, .08); shell((0, -.02, .2), .46, (1, .9, 1.1), .3, 2.6, lacq("#2c6a6c"), -1.5, 1.5, thick=.02); [shell((0, -.03, .2), .47, (1, .92, 1.1), .6 + i * .42, .66 + i * .42, w, -1.4, 1.4, thick=.02) for i in range(5)]; ycyl(0, -.05, -.55, .1, .1, lacq("#b8302a"), .02)
def eye():
    m = lacq("#2c6a6c"); plate(curve([(-1.0, 0), (-.5, .46), (0, .6), (.5, .46), (1.0, 0), (.5, -.46), (0, -.6), (-.5, -.46)], 6), .16, m, 0, .12, 0, .04); plate(curve([(-.84, 0), (-.42, .34), (0, .45), (.42, .34), (.84, 0), (.42, -.34), (0, -.45), (-.42, -.34)], 6), .1, white(), 0, .02, 0, .03)
    ball(0, .0, 0, .36, lacq("#c98a2a"), (1, .35, 1), 5); ball(0, -.07, 0, .19, black(), (1, .4, 1), 4); ball(-.1, -.14, .12, .05, white(), sub=3); [box(x, -.2, -.72, .045, .04, 1.44, lacq("#b8302a"), .01) for x in (.0,)]
def watch():
    ycyl(0, .05, -.12, .82, .26, brass(), .06, 96); ycyl(0, -.09, -.12, .70, .04, paper("#fbf6e8"), .005, 96); vcyl(0, .05, .7, .12, .2, brass(), .03); vcyl(0, .05, .88, .17, .12, steel(), .03); [rod((math.cos(a) * .56, -.12, -.12 + math.sin(a) * .56), (math.cos(a) * .64, -.12, -.12 + math.sin(a) * .64), .02, black()) for a in [i * pi / 6 for i in range(12)]]
    n = 24; T = [pi / 2 - i * 1.5 / n for i in range(n + 1)]; mesh([(0, -.118, -.12)] + [(math.cos(t) * .5, -.118, -.12 + math.sin(t) * .5) for t in T], [(0, i + 1, i + 2) for i in range(n)], lacq("#b8302a")); rod((0, -.14, -.12), (.0, -.14, .42), .025, black()); ycyl(0, -.14, -.12, .06, .05, black(), .01)
def vent():
    s = brushed(); box(0, .2, -.85, 1.7, .1, 1.7, mat("hole", "#11181a", .9), .02); [box(x, 0, -.9, .16, .3, 1.8, s, .03) for x in (-.82, .82)]; [box(0, 0, z, 1.8, .3, .16, s, .03) for z in (-.9, .74)]; [box(0, .02, -.68 + i * .24, 1.5, .24, .04, lacq("#8fa0a2"), .01, (.6, 0, 0)) for i in range(6)]; [ycyl(x, -.16, z, .045, .04, dark(), .01, 24) for x in (-.82, .82) for z in (-.82, .82)]
def laser():
    for s in (-1, 1): vcyl(s * .78, 0, -.95, .13, 1.75, rubber("#343c42"), .03); vcyl(s * .78, 0, -1.0, .24, .1, dark(), .03); [xcyl(s * .64, 0, z, .07, .08, brushed(), .01, 24) for z in (-.55, -.1, .35)]
    for z, q in ((-.55, .1), (-.1, -.12), (.35, .05)): rod((-.68, 0, z), (.68, 0, z + q), .028, mat("beam", "#ff4a36", .5)) 
def bulb():
    lathe([(.0, .95), (.3, .9), (.52, .7), (.6, .42), (.5, .1), (.3, -.18), (.24, -.36)], mat("bulbg", "#5d676b", .12, 0, 1, 0, 1.4, 0, .55), n=64); [torus(0, 0, -.42 - i * .1, .245, .045, brushed()) for i in range(4)]; lathe([(.24, -.36), (.24, -.8), (.1, -.92), (0, -.94)], brushed()); [rod((s * .08, 0, -.36), (s * .16, 0, .25), .016, steel()) for s in (-1, 1)]; pipe([(-.16, 0, .25), (-.1, 0, .34), (-.05, 0, .2)], .014, black()); pipe([(.16, 0, .25), (.12, 0, .1), (.06, 0, .02)], .014, black())
def finger():
    box(0, .08, -.95, 1.3, .3, 1.9, rubber("#343c42"), .1); box(0, -.08, -.8, 1.08, .04, 1.5, mat("pad", "#e9dfc8", .3, 0, .5), .08); m = lacq("#2c6a6c")
    for i in range(5):
        r = .09 + i * .085; pipe([(-r, -.115, -.3 - i * .03), (-r, -.115, -.02), (-r * .7, -.115, r * 1.0), (0, -.115, r * 1.42), (r * .7, -.115, r * 1.0), (r, -.115, -.02), (r, -.115, -.34 + i * .05)], .021, m)
def goggles():
    d = rubber(); box(0, .1, -.2, .5, .5, .42, d, .08); [(ycyl(s * .42, -.1, 0, .34, .8, d, .06, 64), ycyl(s * .42, -.52, 0, .3, .08, brushed(), .02, 64), ycyl(s * .42, -.56, 0, .24, .05, mat("gl", "#3f9a5b", .06, .2, 1), .02, 64), ball(s * .42 - .08, -.6, .1, .04, white(), (1, .4, 1), 3)) for s in (-1, 1)]; pipe([(-.76, .1, 0), (-.95, .5, .2), (0, .9, .55), (.95, .5, .2), (.76, .1, 0)], .07, cloth("#5d7a3f")); vcyl(0, .1, .22, .1, .2, brushed(), .03)
def picks():
    b = have(); s = steel(); r = [((0, .9), (.06, .95), (.14, .88)), ((0, .9), (.05, .98), (.1, .9), (.15, .98)), ((0, .92), (.12, .94))]
    for i, (a, t) in enumerate(zip((-.42, 0, .42), r)): c = have(); box(0, 0, -.95, .2, .07, .85, lacq(["#b8302a", "#d9a02a", "#2c6a6c"][i]), .05); rod((0, 0, -.12), (0, 0, .9), .028, s); pipe([(x, 0, z) for x, z in t], .026, s); group(c, (0, 0, -.8), (0, a, 0), .92, (0, 0, -.8))
    torus(0, 0, -.82, .1, .022, brass(), R90); group(b, (0, 0, .05), (0, 0, 0), .95)
def crowbar(): b = have(); m = lacq("#b8302a"); pipe([(0, 0, -.9), (0, 0, .5), (.04, 0, .78), (.24, 0, .95), (.46, 0, .84), (.5, 0, .62)], .085, m); plate([(-.09, .1), (.09, .1), (.14, -.22), (-.14, -.22)], .07, steel(), .51, 0, .56, .015, (0, -.12, 0)); plate([(-.09, .1), (.09, .1), (.15, -.2), (-.15, -.2)], .07, steel(), 0, 0, -.92, .015); group(b, (-.12, 0, 0), (0, .55, 0), 1.0)
def jammer(): box(0, 0, -.9, 1.3, .5, .9, lacq("#33463f"), .08); [(vcyl(x, 0, -.02, .05, h, rubber(), .02, 24, .035), vcyl(x, 0, -.04, .085, .14, brass(), .02, 24)) for x, h in ((-.45, .8), (-.15, 1.0), (.15, 1.0), (.45, .8))]; box(-.2, -.25, -.62, .6, .03, .36, mat("scr", "#16302c", .2, 0, .6), .02); pipe([(-.44, -.275, -.44), (-.3, -.275, -.32), (-.2, -.275, -.54), (-.1, -.275, -.34), (.04, -.275, -.44)], .014, mat("grn", "#8fe3b0", .4)); ycyl(.38, -.25, -.44, .13, .08, lacq("#d9a02a"), .02)
ICON = {"h1": reel, "h2": noise, "h3": motion, "h4": eye, "h5": watch, "h6": vent, "h7": laser, "h8": bulb, "h9": finger, "h10": lambda: hang(camera, (0, 0, 0)), "t-night": goggles, "t-smoke": lambda: smoke(), "t-pick": picks, "t-phone": lambda: hang(phone_, (0, 0, -.18), (0, .22, 0), 1.6), "t-bar": crowbar, "t-jam": jammer}
def person(f):
    def go(): scene(px(400), px(440), 1.74, (0, 0, 1.29), tilt=82, turn=-14, samples=26, exposure=-.36); f()
    return go
def thing(f):
    def go(): scene(px(340), px(340), 2.5, (0, 0, 0), tilt=72, turn=-18, samples=26); f()
    return go
JOBS = {**{f"p{i}": person(f) for i, f in enumerate(CREW)}, **{k: person(f) for k, f in SPEC.items()}, **{k: thing(f) for k, f in ICON.items()}}
if __name__ == "__main__":
    import traceback; out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]:
        try: JOBS[k](); shoot(os.path.join(out, k + ".png"))
        except Exception: print("坏了", k); traceback.print_exc()
