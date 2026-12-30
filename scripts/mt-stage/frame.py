"""牌框的零件：压褶纸杯做的下半截（band）、三种牌的珐琅记号（pin）、牌背（back）、台面上的陷阱槽。用法同 scenes.py"""
from props import *
def ortho(w, h, width, samples=48, alpha=True, exposure=-.1):
    scene(px(w), px(h), width, (0, 0, 0), tilt=90, samples=samples, alpha=alpha, exposure=exposure)
def band(kind):
    """宽 3.6、高 1.3：褶子朝下收，口沿卷一道边"""
    def go():
        ortho(720, 270, 3.6, 40); c = {"a": "#1767b8", "t": "#c0261a", "c": "#15844c"}[kind]; m = paint(c, .7, .03, 26, .05); n = 22; N = n * 16; V = []; R = [(.52, 0), (.46, .015), (.3, .0), (-.9, .02)]
        for z, o in R:
            for i in range(N + 1): t = i / N; w = abs(((t * n) % 1) * 2 - 1); w = w * w * (3 - 2 * w); V.append(((t - .5) * 3.9, -.13 * w - o * 4 + (.0), z + (.05 * w if z > .5 else 0)))
        F = [(k * (N + 1) + i, k * (N + 1) + i + 1, (k + 1) * (N + 1) + i + 1, (k + 1) * (N + 1) + i) for k in range(len(R) - 1) for i in range(N)]; o = mesh(V, F, m, True); t = o.modifiers.new("t", "SOLIDIFY"); t.thickness = .03
    return go
def pin(kind):
    def go():
        ortho(160, 160, 1.16, 48); c = {"a": "#1767b8", "t": "#c0261a", "c": "#15844c"}[kind]; ycyl(0, 0, 0, .53, .12, gold(), .035, 96); ycyl(0, -.06, 0, .455, .05, lacq(c), .012, 96); w = mat("enam", "#fff6de", .25, 0, .8)
        P = {"a": [(.08, .36), (-.24, -.06), (-.02, -.06), (-.1, -.36), (.24, .09), (.02, .09)], "t": None, "c": [(a * .52, b * .52) for a, b in curve(SHIELD, 4)]}[kind]
        if P: plate(P, .07, w, 0, -.1, 0, .02)
        else:
            for s in (-1, 1): plate([(-.32, .22 * s), (.32, .22 * s), (.32, .10 * s), (.24, -.0 * s + .02 * s), (.16, .10 * s), (.08, .02 * s), (0, .10 * s), (-.08, .02 * s), (-.16, .10 * s), (-.24, .02 * s), (-.32, .10 * s)], .07, w, 0, -.1, .045 * s, .012)
    return go
def back():
    ortho(504, 704, 3.6, 48, False); H = 3.6 * 704 / 504; n = paint("#27304e", .75, .03, 3, .04); box(0, .3, -H / 2 - .2, 4.4, .2, H + .4, n, 0); d = paint("#333e63", .7, .03, 5, .04)
    for j in range(-4, 5):
        for i in range(-3, 4):
            x, z = i * .92 + (j % 2) * .46, j * .66
            if (x / 1.28) ** 2 + (z / 1.28) ** 2 < 1: continue
            with G((x, .2, z - .22), (0, 0, 0), .42): plate(curve([(-.42, .42), (.42, .42), (.3, -.2), (-.3, -.2)], 1), .12, d, bevel=.04); plate(curve([(-.58, .42), (-.6, .7), (-.3, 1.0), (0, 1.1), (.3, 1.0), (.6, .7), (.58, .42)], 4), .2, d, bevel=.07)
    def rr(w, h, r): return [(sx * (w - r) + r * math.cos(a), sy * (h - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)) for a in [a0 + pi / 16 * i for i in range(9)]]
    pipe([(a, .12, b) for a, b in rr(1.60, H / 2 - .2, .22)], .022, gold(), 2, True); ycyl(0, .08, 0, 1.12, .12, lacq("#c0261a"), .03, 120); torus(0, .0, 0, 1.12, .05, gold(), (pi / 2, 0, 0))
    r = lacq("#d23a2b"); [plate([(0, 0), (math.sin(t - .11) * 1.05, math.cos(t - .11) * 1.05), (math.sin(t + .11) * 1.05, math.cos(t + .11) * 1.05)], .05, r, 0, .0, 0, .004) for t in [i * pi / 7 for i in range(14)]]
    muff(7, (0, -.75, -.86), .92, 2, eyes="happy", mouth="open", feet="none", L=(-.86, -.1, 1.02, "open", UP(-.3)), R=(.86, -.1, 1.02, "open", UP(.3)))
def boom():
    """喊「松饼时间」时铺满全屏的背景，竖的横的都从正中裁"""
    studio("t", w=6.4, z=2.0, rays=True, samples=32); s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = px(1600), px(1780)
JOBS = {"boom": boom, **{f"band-{k}": band(k) for k in "atc"}, **{f"pin-{k}": pin(k) for k in "atc"}, "back": back}
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]: JOBS[k](); shoot(os.path.join(out, k + ".png"))
