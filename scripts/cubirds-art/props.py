"""鸟身上的小道具。头顶在 z = 1，正脸在 y = -1，眼睛大约在 z = .25。"""
from birds import *
def hat(f): f.hat = True; return f
def at(f, p=(0, 0, 0), r=(0, 0, 0), k=1): b = have(); f(); group(b, p, r, k)
def star(n, R, r, a=pi / 2): return [(math.cos(a + i * pi / n) * (r if i % 2 else R), math.sin(a + i * pi / n) * (r if i % 2 else R)) for i in range(2 * n)]
def heart(k): return [(k * .062 * 16 * math.sin(t) ** 3, k * .062 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in np.linspace(0, 2 * pi, 48, endpoint=False)]
def wool(c, V, F, seed=1, n=9000, L=.03, **k): return fur(V, F, flat(c), seed, L, n, (0, 0, 0), .0055, curl=.9, **k)
def lathed(P, n=48, s=(1, 1, 1)): a = np.linspace(0, 2 * pi, n, endpoint=False); Q = np.array(P, float); return grid(np.stack([Q[:, :1] * np.cos(a), Q[:, :1] * np.sin(a), Q[:, 1:] * np.ones_like(a)], -1) * np.array(s))
def band(c, z, h, seed=2, k=1.05, L=.03, stripes=None):
    """绕身体一圈的织物"""
    a = np.linspace(0, 2 * pi, 120, endpoint=False); r = (np.abs(np.cos(a)) ** 5.2 + np.abs(np.sin(a)) ** 5.2) ** (-1 / 5.2); G = np.stack([np.stack([k * (1 + .06 * math.sin(t)) * r * np.cos(a), k * (1 + .06 * math.sin(t)) * r * np.sin(a), np.full_like(a, z + h * (t / pi - .5))], -1) for t in np.linspace(0, pi, 10)]); V, F = grid(G)
    p = flat(c) if not stripes else lambda P: over(flat(c)(P), stripes, step(np.sin(np.arctan2(P[:, 1], P[:, 0]) * 18), -.1, .1)); fur(V, F, p, seed, L, 16000, (0, 0, 0), .0055, curl=.8)

def scarf(c, c2=None):
    def f():
        band(c, -.52, .34, stripes=c2); V, F = cube((.17, .06, .36), 4, 20); p = flat(c) if not c2 else lambda P: over(flat(c)(P), c2, step(np.sin(P[:, 2] * 24), -.1, .1))
        for x, r, z in ((.42, .12, -.86), (.62, -.16, -.8)): fur(V, F, p, 3, .03, 5000, (0, 0, -.6), .0055, at=(x, -1.14, z), rot=(0, r, 0))
        wool(c, *cube((.17, .13, .17), 3, 16), 5, 4000, at=(.52, -1.12, -.52))
    return f
def bow(c, z=-.68, k=1, y=-1.06):
    def f():
        m = mat(c, .55, 0, .1)
        for s in (-1, 1): loft([(s * .05 * k, y - .02, z, .001, .05 * k), (s * .06 * k, y - .02, z, .05 * k, .06 * k)], m); slab(curve([(s * .03 * k, .06 * k), (s * .34 * k, .19 * k), (s * .4 * k, 0), (s * .34 * k, -.19 * k), (s * .03 * k, -.06 * k)], 6), .1 * k, m, (0, y - .03, z), r=.035 * k)
        ball((0, y - .07, z), .09 * k, mat(mix(c, "#000000", .15), .5, 0, .2), (1, .8, 1.1))
    return f
def beanie(c, c2="#fff6e6"):
    @hat
    def f():
        def p(P): return over(flat(c)(P), c2, step(np.sin(P[:, 2] * 17 + 1), .1, .3))
        V, F = lathed([(.62, .0), (.68, .12), (.66, .34), (.52, .55), (.28, .68), (.001, .72)], s=(1.15, 1, 1)); fur(V, F, p, 4, .028, 14000, (0, 0, .4), .0055, at=(0, .05, .88)); V, F = lathed([(.7, 0), (.77, .05), (.77, .17), (.7, .22), (.6, .2)], s=(1.15, 1, 1)); wool(mix(c, "#000000", .1), V, F, 5, 9000, at=(0, .05, .86)); wool(c2, *lathed([(max(1e-3, .2 * math.sin(t)), -.2 * math.cos(t)) for t in np.linspace(0, pi, 14)]), 6, 7000, .11, at=(0, .05, 1.68))
    return f
def tophat(c="#23242e", b="#c93a3a", k=1.0, p=(0, .05, .96), r=(0, .14, 0)):
    @hat
    def f(): at(lambda: (lathe([(.001, .0), (.72, .0), (.74, .03), (.72, .06), (.46, .07), (.44, .12), (.47, .62), (.45, .66), (.001, .66)], mat(c, .4, 0, .3)), lathe([(.445, .08), (.462, .09), (.468, .22), (.45, .23)], mat(b, .5))), p, r, k)
    return f
def crown(c="#ffc53a"):
    @hat
    def f():
        m = mat(c, .22, .85, .3); a = np.linspace(0, 2 * pi, 120, endpoint=False); top = .26 + .2 * np.abs(((a * 7 / (2 * pi)) % 1) - .5) * 2; G = np.stack([np.stack([.5 * np.cos(a), .5 * np.sin(a), 0 * a], -1), np.stack([.56 * np.cos(a), .56 * np.sin(a), top], -1)]); o = mesh(*grid(G), m); q = o.modifiers.new("s", "SOLIDIFY"); q.thickness = .05; put(o, (0, 0, .96), (0, -.12, 0)); ring((0, 0, 1.0), .51, .045, m, (0, -.12, 0))
        for i in range(7): t = 2 * pi * i / 7; x, y, z = Matrix.Rotation(-.12, 3, "Y") @ Vector((.57 * math.cos(t), .57 * math.sin(t), .5)); ball((x, y, z + .96), .06, mat(("#e2374a", "#36a7e0", "#4fc27a")[i % 3], .1, 0, 1))
    return f
def party(c="#ff5d8f", c2="#ffe066"):
    @hat
    def f():
        def g(): loft([(0, 0, 0, .001, .001)] * 2, mat(c)) if 0 else None; V, F = lathed([(.44, 0), (.22, .5), (.012, .98)], 64); o = mesh(V, F, tinted(.5, .2)); C = over(flat(c)(V), c2, step(np.sin(np.arctan2(V[:, 1], V[:, 0]) * 3 + V[:, 2] * 9), -.05, .05)); q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); q.data.foreach_set("color", np.c_[C, np.ones(len(V))].astype(np.float32).ravel()); wool(c2, *lathed([(max(1e-3, .12 * math.sin(t)), -.12 * math.cos(t)) for t in np.linspace(0, pi, 12)]), 7, 4000, .08, at=(0, 0, .98)); ring((0, 0, .02), .44, .03, mat(c2, .5))
        at(lambda: [slab([(0, 0)], 0, mat(c))] if 0 else g(), (.12, 0, .95), (0, .16, 0))
    return f
def strawhat():
    @hat
    def f(): at(lambda: ([ring((0, 0, .02 + .012 * abs(i - 6) * .3), .42 + i * .055, .032, mat("#e8c777" if i % 2 else "#d9b25e", .7)) for i in range(11)], [ring((0, 0, .06 + i * .055), .44 - .0045 * i * i, .034, mat("#e8c777" if i % 2 else "#d9b25e", .7)) for i in range(8)], ball((0, 0, .4), .26, mat("#e0bd6b", .7), (1, 1, .4)), ring((0, 0, .1), .46, .045, mat("#d5403c", .55), s=(1, 1, 1.8))), (0, .02, 1.1), (.05, -.1, 0))
    return f
def cap(c, c2="#ffffff"):
    @hat
    def f(): at(lambda: (lathe([(.6, 0), (.61, .14), (.52, .36), (.3, .5), (.001, .54)], mat(c, .6, 0, .05)), ball((0, 0, .54), .06, mat(c2, .5)), slab(curve([(-.5, 0), (-.46, .34), (0, .52), (.46, .34), (.5, 0), (0, .1)], 6), .06, mat(c2 if c2 != "#ffffff" else mix(c, "#000000", .15), .55), (0, -.42, .03), (pi / 2 - .15, 0, 0))), (0, .02, .93), (.0, -.1, .2), 1.08)
    return f
def chef():
    @hat
    def f(): at(lambda: (lathe([(.46, 0), (.48, .02), (.46, .4), (.44, .42)], mat("#fffdf6", .8)), [ball((.3 * math.cos(t), .3 * math.sin(t), .56), .3, mat("#fffdf6", .85)) for t in np.linspace(0, 2 * pi, 7)[:-1]], ball((0, 0, .66), .32, mat("#fffdf6", .85))), (0, .02, .94), (0, .12, 0))
    return f
def wizard(c="#4a3fae"):
    @hat
    def f():
        def g():
            loft([(0, 0, 0, .001, .001), (0, 0, .001, .002, .002)], mat(c)); lathe([(.001, 0), (.78, -.02), (.8, .02), (.5, .06), (.46, .1), (.36, .4), (.22, .72), (.1, .98)], mat(c, .7)); tube([(0, 0, .95), (.08, 0, 1.1), (.24, 0, 1.12)], [.1, .07, .015], mat(c, .7)); ring((0, 0, .11), .45, .045, mat("#ffc53a", .3, .6))
            for x, z, k in ((-.16, .36, .1), (.12, .58, .07), (.17, .26, .06)): slab(star(5, k, k * .45), .04, mat("#ffd95a", .4, 0, 0, 0, 0, .3), (x, -.43 + z * .3, z), (-.33, 0, 0), .006)
        at(g, (0, .02, .95), (0, -.14, 0), .95)
    return f
def nightcap(c="#5b7fd6"):
    @hat
    def f(): P = lambda V: over(flat(c)(V), "#f6f1ff", step(np.sin((V[:, 2] + V[:, 0]) * 14), .1, .3)); V, F = lathed([(.62, 0), (.6, .2), (.42, .5), (.2, .72)]); V[:, 0] += .9 * np.clip(V[:, 2], 0, 1) ** 2; fur(V, F, P, 8, .025, 12000, (0, 0, .3), .0055, at=(0, .02, .93)); tube([(.45, .02, 1.6), (.8, -.05, 1.55), (.98, -.1, 1.2)], [.2, .14, .05], mat(c, .85)); wool("#ffffff", *lathed([(max(1e-3, .12 * math.sin(t)), -.12 * math.cos(t)) for t in np.linspace(0, pi, 12)]), 9, 4500, .06, at=(.99, -.1, 1.1)); wool("#ffffff", *lathed([(.64, 0), (.72, .06), (.7, .16), (.6, .18)]), 10, 9000, .04, at=(0, .02, .9))
    return f
def flower(c="#ffffff", p=(-.62, -.72, .9), k=1, mid="#ffc53a"):
    def f(): at(lambda: ([put(ball((0, 0, 0), .16, mat(c, .6, 0, .05), (1, .35, .62)), (.17 * math.cos(t), 0, .17 * math.sin(t)), (0, -t, 0)) for t in np.linspace(0, 2 * pi, 7)[:-1]], ball((0, -.05, 0), .1, mat(mid, .6), (1, .7, 1))), p, (-.35, -.3, 0), k)
    return f
def wreath():
    @hat
    def f(): [flower(c, (.64 * math.cos(t), .5 * math.sin(t) - .1, 1.03), .75)() for t, c in zip(np.linspace(pi, 2 * pi, 6), ("#ffffff", "#ff8fb3", "#ffd45c", "#a98bf0", "#ff7c5c", "#ffffff"))]; ring((0, -.1, .98), .64, .05, mat("#5aa04c", .7), s=(1, .8, 1))
    return f
def specs(c="#2a2b33", dark=None, k=1.0, z=None, square=False):
    def f(kind):
        x, zz, r = EYE[kind]; r *= 1.28 * k; g = mat(dark, .05, 0, 1) if dark else mat("#eaf6ff", .02, 0, 1, 0, 0, 0, .06)
        for s in (-1, 1): ring((s * max(x, r * 1.12), -1.24, zz), r, .035, mat(c, .25, 0, .6), (pi / 2, 0, 0), (1, 1, 1)); ball((s * max(x, r * 1.12), -1.235, zz), r, g, (1, .05, 1)); tube([(s * (max(x, r * 1.12) + r), -1.24, zz), (s * 1.03, -1.12, zz + .03), (s * 1.06, -.4, zz + .04)], .03, mat(c, .25, 0, .6))
        q = max(x, r * 1.12) - r; tube([(-q, -1.24, zz + .04), (0, -1.27, zz + .1), (q, -1.24, zz + .04)], .032, mat(c, .25, 0, .6)) if q > .01 else None
    f.kind = True; return f
def patch():
    def f(kind): x, z, r = EYE[kind]; ball((x, -1.0, z), r * 1.32, mat("#1c1c22", .5, 0, .1), (1, .5, 1.02)); tube([(-1.03, -.7, .72), (-.4, -1.03, .62), (x, -1.06, z + .1), (1.04, -.8, -.02)], .03, mat("#1c1c22", .5))
    f.kind = True; return f
def headphones(c="#ff6f4f"):
    @hat
    def f(): tube([(-1.12, 0, .2), (-1.02, 0, 1.0), (0, 0, 1.24), (1.02, 0, 1.0), (1.12, 0, .2)], .075, mat("#2c2d36", .35, 0, .4)); [(ball((s * 1.12, -.02, .22), .36, mat(c, .35, 0, .4), (.38, 1, 1)), ring((s * 1.02, -.02, .22), .3, .09, mat("#24252d", .7), (0, pi / 2, 0))) for s in (-1, 1)]
    return f
def earmuffs(c="#ff9ab8"):
    @hat
    def f(): tube([(-1.08, 0, .2), (-1.0, 0, .98), (0, 0, 1.18), (1.0, 0, .98), (1.08, 0, .2)], .05, mat("#fff3e4", .4, 0, .3)); [wool(c, *lathed([(max(1e-3, .28 * math.sin(t)), -.28 * math.cos(t)) for t in np.linspace(0, pi, 16)], s=(.6, 1, 1)), 11, 9000, .08, at=(s * 1.14, -.05, .2)) for s in (-1, 1)]
    return f
def chick(p=(0, -.05, 1.0), k=.36, c="#ffd84a"):
    @hat
    def f():
        def g(): V, F = cube((1, 1, 1), 4, 34); fur(V, F, flat(c), 12, .12, 14000, (0, 0, -.3), .011, curl=.6); [ball((s * .42, -.98, .25), .17, mat("#121216", .05, 0, 1)) for s in (-1, 1)]; [ball((s * .42 - .05, -1.14, .33), .05, mat("#ffffff", .2, 0, 0, 0, 0, 2)) for s in (-1, 1)]; lathe([(.17, 0), (.1, .16), (.005, .32)], mat("#ff8b1f", .4, 0, .3), (0, -.95, .02), (pi / 2, 0, 0)); [tube([(s * .35, 0, -.95), (s * .35, -.05, -1.15)], .09, mat("#ff8b1f", .4)) for s in (-1, 1)]
        at(g, (p[0], p[1], p[2] + k * 1.08), (0, 0, .25), k)
    return f
def nest():
    @hat
    def f(): r = np.random.default_rng(5); [tube([(.5 * math.cos(t) * q, .5 * math.sin(t) * q, z), (.58 * math.cos(t + .5) * q, .58 * math.sin(t + .5) * q, z + .05), (.52 * math.cos(t + 1.05) * q, .52 * math.sin(t + 1.05) * q, z + w)], .024, mat(c, .85)) for t, z, q, w, c in zip(r.uniform(0, 7, 70), r.uniform(.97, 1.26, 70), r.uniform(.86, 1.12, 70), r.uniform(-.06, .08, 70), r.choice(["#8a6238", "#a87a48", "#c79a5e", "#6e4b2a"], 70))]; [ball((x, y, 1.27), .2, mat(c, .35, 0, .3), (.85, .85, 1.15), (0, x * .8, 0)) for x, y, c in ((-.24, -.1, "#a9dfe6"), (.22, -.12, "#c9eef0"), (0, .16, "#8fd0da"))]; ball((0, 0, 1.0), .5, mat("#6e4b2a", .9), (1, 1, .25))
    return f
def leaf(c="#6fb545", p=(.1, -.1, 1.0), k=1):
    @hat
    def f(): at(lambda: (slab(curve([(0, 0), (.2, .22), (.24, .5), (0, .86), (-.24, .5), (-.2, .22)], 6), .04, mat(c, .5, 0, .2), r=.015), tube([(0, -.03, 0), (0, -.035, .4), (0, -.03, .78)], .014, mat(mix(c, "#ffffff", .35), .5)), tube([(0, 0, 0), (.03, 0, -.12)], .025, mat(mix(c, "#5a3a1a", .4), .6))), p, (-.5, .5, .1), k)
    return f
def snowcap():
    @hat
    def f(): V, F = cube((.86, .84, .17), 2.6, 40); V[:, 2] += .05 * np.sin(V[:, 0] * 7) * np.cos(V[:, 1] * 6); o = mesh(V, F, mat("#ffffff", .75, 0, 0, .4)); put(o, (0, .0, 1.05)); [ball((x, y, z), .07, mat("#ffffff", .75), (1, 1, .8)) for x, y, z in ((-.5, -.96, .8), (.36, -.98, .68), (.72, -.9, .84))]
    return f
def worm(c="#ff8f8f", p=(0, -1.6, .1)):
    def f(): tube([(p[0] - .42, p[1], p[2] - .3), (p[0] - .22, p[1], p[2] - .02), (p[0], p[1], p[2]), (p[0] + .2, p[1], p[2] - .12), (p[0] + .3, p[1], p[2] - .42), (p[0] + .46, p[1], p[2] - .36)], [.05, .065, .065, .065, .06, .03], mat(c, .4, 0, .3)); [ball((p[0] - .43 + d, p[1] - .05, p[2] - .28), .02, mat("#16161a", .2)) for d in (0, .05)]
    return f
def letter(p=(0, -1.55, -.02)):
    def f(): at(lambda: (box((0, 0, 0), (.72, .05, .48), mat("#fff8ea", .8), .012), [tube([(s * .35, -.03, .23), (0, -.034, -.03)], .009, mat("#c9b99c", .8)) for s in (-1, 1)], slab(heart(.1), .04, mat("#e2374a", .35, 0, .4), (0, -.045, -.03), r=.01)), (p[0], p[1], p[2] - .16), (0, .12, 0))
    return f
def berry(c="#e2374a", p=(0, -1.58, .02)):
    def f(): [(ball((p[0] + x, p[1], p[2] - .3 - z), .13, mat(c, .12, 0, 1)), tube([(p[0], p[1], p[2]), (p[0] + x * .8, p[1], p[2] - .18 - z)], .016, mat("#4f8f3a", .6))) for x, z in ((-.13, .04), (.13, 0), (.0, .16))]; slab(curve([(0, 0), (.1, .12), (.32, .1), (.16, -.04)], 5), .03, mat("#6fb545", .5), (p[0], p[1], p[2]), r=.01)
    return f
def fish(p=(0, -1.72, -.05)):
    def f(): at(lambda: (ball((0, 0, 0), .3, mat("#8fb9d6", .2, .3, .5), (1.2, .4, .62)), slab(curve([(.3, 0), (.56, .2), (.5, 0), (.56, -.2)], 5), .05, mat("#6f9dc0", .25, .3, .5), r=.01), ball((-.22, -.1, .06), .045, mat("#101014", .1, 0, 1))), p, (0, .25, 0))
    return f
def twig(p=(0, -1.5, .04)):
    def f(): tube([(-.75, p[1], p[2] - .06), (0, p[1], p[2]), (.7, p[1], p[2] + .08)], .035, mat("#8a6238", .8)); [slab(curve([(0, 0), (.12, .12), (.32, .0), (.12, -.1)], 5), .03, mat(c, .5, 0, .2), (x, p[1] - .02, p[2] + z), (0, r, 0), .01) for x, z, r, c in ((-.7, -.05, 2.6, "#7cc04c"), (.66, .08, -.5, "#7cc04c"), (.3, .05, -1.1, "#5fa53c"))]
    return f
def ruff():
    def f(): [put(loft([(0, -.02, 0, .17, .07), (0, -.3, 0, .2, .1), (0, -.34, 0, .16, .06)], mat("#fffdf6", .8)), (1.0 * math.copysign(abs(math.cos(t)) ** .4, math.cos(t)), 1.0 * math.copysign(abs(math.sin(t)) ** .4, math.sin(t)) + .1, -.62), (0, 0, t + pi / 2)) for t in np.linspace(0, 2 * pi, 27)[:-1]]
    return f
def medal(c="#ffc53a"):
    def f(): [slab([(0, 0), (.1, 0), (.1 + s * .3, .62), (s * .3 - .02, .62)], .04, mat("#d5403c" if s > 0 else "#3f6fd0", .6), (-.05, -1.1, -.62), r=.008) for s in (-1, 1)]; lathe([(.001, 0), (.2, 0), (.22, .02), (.22, .06), (.2, .08), (.001, .08)], mat(c, .25, .85, .3), (0, -1.12, -.72), (pi / 2, 0, 0)); slab(star(5, .13, .06), .04, mat(mix(c, "#ffffff", .3), .25, .85), (0, -1.21, -.72), r=.01)
    return f
def tie(c="#d5403c"):
    def f(): slab([(-.09, 0), (.09, 0), (.065, -.13), (-.065, -.13)], .1, mat(mix(c, "#000000", .12), .5), (0, -1.08, -.42), r=.025); slab([(-.065, -.12), (.065, -.12), (.15, -.5), (0, -.63), (-.15, -.5)], .06, mat(c, .5), (0, -1.08, -.42), r=.02)
    return f
def bandana(c="#d5403c"):
    @hat
    def f(): V, F = cube((1.035, 1.035, .3), 5.2, 48); V[:, 2] = np.where(V[:, 2] < 0, V[:, 2] * .2, V[:, 2]); o = mesh(V, F, tinted(.75)); s = step(np.sin(V[:, 0] * 14) * np.sin(V[:, 1] * 14 + V[:, 2] * 14), .55, .7); C = over(flat(c)(V), "#fff6e6", s); q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); q.data.foreach_set("color", np.c_[C, np.ones(len(V))].astype(np.float32).ravel()); put(o, (0, 0, .78)); ball((1.02, -.5, .72), .1, mat(c, .75)); [slab(curve([(0, 0), (.3, .1), (.46, -.1), (.2, -.1)], 5), .04, mat(c, .75), (1.03, -.5, .7), (0, r, 0), .01) for r in (.2, .9)]
    return f
def butterfly(c="#ff9a3c", p=(.42, -.72, 1.12)):
    @hat
    def f(): at(lambda: ([(slab(curve([(0, .02), (s * .2, .3), (s * .42, .24), (s * .34, .02)], 6), .025, mat(c, .4, 0, .2), (0, 0, 0), (0, 0, s * .35), .006), slab(curve([(0, -.02), (s * .3, -.02), (s * .28, -.24), (s * .1, -.22)], 6), .025, mat(mix(c, "#ffffff", .35), .4, 0, .2), (0, 0, 0), (0, 0, s * .35), .006)) for s in (-1, 1)], ball((0, -.02, 0), .05, mat("#2b2329", .5), (.8, 1, 3.2)), [tube([(0, -.03, .14), (s * .06, -.05, .26), (s * .12, -.05, .3)], .009, mat("#2b2329", .5)) for s in (-1, 1)]), p, (-.35, .2, 0))
    return f
def snorkel():
    def f(kind): z = EYE[kind][1]; slab(curve([(-.78, .02), (-.7, .32), (0, .36), (.7, .32), (.78, .02), (.62, -.24), (.14, -.2), (0, -.08), (-.14, -.2), (-.62, -.24)], 6), .22, mat("#ffb21f", .4, 0, .3), (0, -1.08, z), r=.04); slab(curve([(-.66, .02), (-.6, .23), (0, .27), (.6, .23), (.66, .02), (.54, -.16), (.16, -.13), (0, -.0), (-.16, -.13), (-.54, -.16)], 6), .05, mat("#bfeaf5", .03, 0, 1, 0, 0, 0, .35), (0, -1.21, z), r=.01); tube([(.98, -.9, -.45), (1.2, -.7, -.2), (1.22, -.6, .8), (1.22, -.6, 1.45)], .07, mat("#36a7e0", .35, 0, .4)); ring((1.22, -.6, 1.42), .075, .035, mat("#ff5d4f", .4))
    f.kind = True; return f
def balloon(c="#ff5d5d"):
    def f(): ball((1.0, -.2, 1.72), .36, mat(c, .08, 0, 1, 0, 0, 0), (1, 1, 1.2)); tube([(1.0, -.2, 1.3), (.95, -.35, .6), (1.12, -.5, -.2)], .012, mat("#ffffff", .6)); ball((1.0, -.2, 1.28), .045, mat(c, .2, 0, 1))
    return f
def halo():
    @hat
    def f(): ring((0, 0, 1.5), .5, .05, mat("#ffe27a", .3, 0, 0, 0, 0, 1.6), (.35, 0, 0))
    return f
def hearts(c="#ff4f74"):
    def f(): [slab(heart(k), .12 * k * 3, mat(c, .2, 0, .8), (x, -.6, z), (0, r, 0), .03 * k * 3) for x, z, k, r in ((.98, 1.4, .28, .2), (.62, 1.72, .17, -.2))]
    return f
def notes():
    def f(): [(ball((x, -.6, z), .1, mat(c, .25, 0, .6), (1.25, .7, .9), (0, -.3, 0)), tube([(x + .1, -.6, z), (x + .11, -.6, z + .42)], .025, mat(c, .25, 0, .6)), tube([(x + .11, -.6, z + .42), (x + .24, -.6, z + .34), (x + .27, -.6, z + .2)], [.035, .03, .01], mat(c, .25, 0, .6))) for x, z, c in ((.66, 1.36, "#3a57c4"), (1.06, 1.16, "#e2374a"))]
    return f
def zzz():
    def f(): [slab([(0, 0), (1, 0), (1, .22), (.38, .22), (1, .8), (1, 1), (0, 1), (0, .78), (.62, .78), (0, .2)], .14, mat("#ffffff", .4), (x, -.6, z), (0, .15, 0), .02) and None for x, z in ()]; [at(lambda: slab([(0, 0), (1, 0), (1, .22), (.38, .22), (1, .78), (1, 1), (0, 1), (0, .78), (.62, .78), (0, .22)], .25, mat("#ffffff", .35, 0, .2), r=.04), (x, -.6, z), (0, r, 0), k) for x, z, k, r in ((.6, 1.1, .2, .1), (.88, 1.32, .27, -.1), (1.02, 1.66, .34, .1))]
    return f
def camera():
    def f(): at(lambda: (box((0, 0, 0), (.72, .26, .46), mat("#2b2c34", .5, 0, .2), .05), box((0, -.01, .16), (.7, .27, .12), mat("#c9ccd2", .25, .8), .03), lathe([(.17, 0), (.18, .16), (.15, .18), (.001, .14)], mat("#17171c", .2, 0, .8), (0, -.12, -.03), (pi / 2, 0, 0)), ball((.24, -.12, .16), .05, mat("#fff3c4", .2, 0, 0, 0, 0, 1))), (0, -1.2, -.72)); [tube([(s * .36, -1.18, -.62), (s * .72, -1.08, -.3), (s * 1.05, -.7, .1)], .03, mat("#a86a3a", .6)) for s in (-1, 1)]
    return f
def umbrella(c="#ff5d5d", c2="#fff6e6"):
    @hat
    def f():
        a = np.linspace(0, 2 * pi, 64, endpoint=False); G = np.stack([np.stack([1.02 * math.sin(t) * np.cos(a), 1.02 * math.sin(t) * np.sin(a), np.full_like(a, .62 * math.cos(t)) + .0], -1) for t in np.linspace(.01, pi / 2, 16)]); V, F = grid(G); o = mesh(V, F, tinted(.45, .2)); q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); C = over(flat(c)(V), c2, step(np.sin(np.arctan2(V[:, 1], V[:, 0]) * 4), -.05, .05)); q.data.foreach_set("color", np.c_[C, np.ones(len(V))].astype(np.float32).ravel()); m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = .03; put(o, (.18, 0, 1.12), (0, .16, 0)); tube([(.28, 0, 1.74), (.3, 0, 1.86)], .03, mat("#8a6238", .5)); tube([(1.12, -.4, -.3), (.95, -.3, .6), (.3, 0, 1.7)], .028, mat("#8a6238", .5))
    return f
def candle():
    @hat
    def f(): lathe([(.001, 0), (.42, 0), (.44, .03), (.44, .28), (.42, .31), (.001, .31)], mat("#fff0dc", .5, 0, .2, .3), (0, 0, .96)); lathe([(.001, .02), (.45, .02), (.46, 0), (.45, -.05), (.44, -.02)], mat("#ff7f9f", .3, 0, .6), (0, 0, 1.27)); [ball((.44 * math.cos(t), .44 * math.sin(t), 1.2 - .05 * (i % 3)), .055, mat("#ff7f9f", .3, 0, .6), (1, 1, 1.5)) for i, t in enumerate(np.linspace(0, 2 * pi, 15)[:-1])]; tube([(0, 0, 1.26), (0, 0, 1.6)], .05, mat("#8fd0f0", .4)); ball((0, 0, 1.7), .06, mat("#ffc23a", .3, 0, 0, 0, 0, 4), (1, 1, 1.8))
    return f
def goggles(c="#a86a3a"):
    @hat
    def f(): [(lathe([(.24, 0), (.27, .04), (.27, .16), (.22, .18)], mat("#d9a43c", .25, .85), (s * .3, -.86, .86), (pi / 2 - .5, 0, 0)), ball((s * .3, -.93, .9), .22, mat("#7fd0e8", .03, 0, 1), (1, 1, .3), (pi / 2 - .5, 0, 0))) for s in (-1, 1)]; V, F = cube((1.03, 1.03, .11), 5.2, 48); put(mesh(V, F, mat(c, .6)), (0, 0, .72))
    return f
def shell():
    @hat
    def f(): at(lambda: [ball((.36 * math.sin(t) * .0 + .11 * (i - 3) * 1.05, 0, .3 - .012 * (i - 3) ** 2), .3 - .012 * (i - 3) ** 2, mat("#ffb3a0" if i % 2 else "#ffd9c4", .3, 0, .5), (.24, .4, 1)) for i, t in enumerate(range(7))], (0, -.15, .92), (-.25, .1, 0))
    return f
def moustache(c="#3a2820", y=-1.12, z=-.32):
    def f(): [tube([(0, y, z), (s * .22, y - .02, z - .08), (s * .46, y + .02, z + .0), (s * .56, y + .06, z + .16)], [.09, .1, .055, .012], mat(c, .5, 0, .2)) for s in (-1, 1)]
    return f
def both(*fs):
    def f(kind): [g(kind) if getattr(g, "kind", 0) else g() for g in fs]
    f.kind = True; f.hat = any(getattr(g, "hat", False) for g in fs); return f
