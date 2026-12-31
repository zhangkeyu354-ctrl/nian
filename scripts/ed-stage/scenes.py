"""台面、标题、封面底、河。python scenes.py 输出目录 1 0 [名字…]"""
from cards import *
N0 = ["#120e1c", "#1a1529", "#241c38", "#30264a", "#40335f", "#55457a"]
def leafy(x, y, a, l, n, cols, z, k=.16):
    """一枝叶子：主茎弯一点，两边对生"""
    pts = [(x + math.cos(a + t * .5) * l * t, y + math.sin(a + t * .5) * l * t) for t in np.linspace(0, 1, 7)]; put(limb([(*p, .014 * (1 - i / 9)) for i, p in enumerate(pts)], 4), cols[0], z)
    for i in range(n): t = (i + 1) / (n + .6); j = min(5, int(t * 6)); f = t * 6 - j; px, py = [pts[j][m] * (1 - f) + pts[j + 1][m] * f for m in (0, 1)]; [put(petal(px, py, a + t * .5 + q * .85, k * (1.2 - t * .55), k * .46), cols[1 + (i + (q > 0)) % 2], z + .5 + .1 * i) for q in (-1, 1)]
    put(petal(*pts[-1], a + .5, k * .8, k * .36), cols[1], z + 1)
def cloud(x, y, w, cols, z): 
    for j in range(3): s = 1 - j * .22; put(unary_union([C(x + k * w * .22 * s, y + (.05 if k % 2 == 0 else -.01) * w * 1.2, w * .19 * s, w * .15 * s) for k in range(-3, 4)] + [mv(rr(w * 1.5 * s, w * .16, w * .07), x, y - w * .09)]), cols[j], z + j * .8)
def table(H):
    """H 是高和宽的比。中间留平，花样都在四边"""
    def go():
        L = sbox(-1.2, -H - .2, 1.2, H + .2); wide = H < 1; u = .62 if wide else 1
        put(C(0, H - .30 * u, .24 * u), "#3a2f58", 1.2); put(C(0, H - .30 * u, .19 * u), "#56467c", 2); put(crescent(0, H - .30 * u, .145 * u), "#a894d4", 2.8); 
        for i in range(24): a = random.random(); x, y = random.uniform(-.95, .95), H - random.uniform(.04, .5) * u; (put(star(x, y, .018 + .016 * a, 4, .3), "#6a5a92", 1) if abs(x) > .3 * u else None)
        for q in (-1, 1): cloud(q * .72, H - .18 * u, .50 * u, N0[2:5], 2); cloud(q * .98, H - .46 * u, .40 * u, N0[2:5], 1)
        # 两边垂下来的枝叶、底下一层层山
        for q in (-1, 1):
            for k in range(3 if wide else 5): y = H * (.50 - k * (.42 if wide else .30)); leafy(q * 1.04, y, pi / 2 + q * (1.25 + .2 * (k % 2)), .30 * u, 4, [N0[3], N0[2], N0[3]], 1, .13 * u)
        hills = [(.52, "#221c38"), (.38, "#2a2446"), (.25, "#233044"), (.13, "#1d3a40")]
        for i, (h, c) in enumerate(hills): put(P(spline([(-1.2, -H + h * u)] + [(-1.0 + k * .25, -H + h * u + math.sin(k * 1.7 + i * 2.1) * .05 * u) for k in range(9)] + [(1.2, -H + h * u)], 8, False) + [(1.2, -H - .3), (-1.2, -H - .3)]), c, 1.4 + i * 1.3)
        for q in (-1, 1): [leafy(q * (.98 - k * .16), -H - .02, pi / 2 + q * (.10 + k * .16), (.36 - k * .07) * u, 4, ["#1a3a3a", "#285a54", "#1f4a48"], 7 + k * .5, .15 * u) for k in range(3)]
        for i in range(7): x = -.45 + i * .15; put(petal(x, -H - .03, pi / 2 + math.sin(i * 2.2) * .3, .14 * u, .05 * u), ["#285a54", "#1f4a48"][i % 2], 7)
        for x, y in ((-.62, .06), (.66, .09), (-.30, .03), (.36, .04)): put(limb([(x, -H - .02, .010), (x, -H + y * u + .06 * u, .008)], 2), "#285a54", 8); [put(petal(x, -H + (y + .07) * u, k * pi / 3, .045 * u, .030 * u), "#7a5aa8", 8.6 + (k % 2) * .3) for k in range(6)]; put(C(x, -H + (y + .07) * u, .013 * u), "#e8b22e", 9.4)
    return go
def title():
    FLAT[0] = True
    cols = ["#2a1f4a", "#7a68b4", "#b8a8e4", "#e4daf8"]
    for i, ch in enumerate("永恒牌"): g = mv(sz(glyph(ch, "NotoSerifSC%5Bwght%5D.ttf"), .82), (i - 1) * .92, .12); put(g.buffer(.045), cols[0], 2 + i * .1); put(g.buffer(.021), (cols[2], cols[1]), 3.0); put(g.buffer(.003), (cols[3], cols[2]), 4.0, .7)
    for q in (-1, 1): put(curl(q * 1.40, .46, .10, 1.4, .026, pi / 2, q), cols[1], 1.4); put(curl(q * 1.40, -.20, .10, 1.4, .026, -pi / 2, -q), cols[1], 1.4)
    x = -1.02
    word = [(None if c == " " else glyph(c)) for c in "ETERNAL DECKS"]; w = [(.10 if g is None else (g.bounds[2] - g.bounds[0]) * .20 + .028) for g in word]; x = -sum(w) / 2
    for g, k in zip(word, w):
        if g is not None: a = mv(sz(g, .20), x + k / 2, -.50); put(a.buffer(.014), cols[0], 2); put(a, "#e8b22e", 3)
        x += k
    for q in (-1, 1): put(limb([(q * (sum(w) / 2 + .08), -.50, .010), (q * 1.30, -.50, .006)], 2), "#e8b22e", 2); put(star(q * (sum(w) / 2 + .06), -.50, .045, 4, .4), "#e8b22e", 2.6)
def river():
    """河：一条蓝纸带，五个水窝"""
    B = rr(5.6, 1.62, .30); put(B, "#0f2a44", 0); B1 = B.buffer(-.05); put(B1, "#164a72", 1)
    for i in range(4): y = .62 - i * .36; up = [(-3 + k * .22, y + (.055 if (k + i) % 2 else -.04)) for k in range(28)]; put(P(spline(up, 6, False) + [(3.2, -1), (-3.2, -1)]).intersection(B1), ["#1a5a88", "#216a9a", "#1c5f90", "#164f7a"][i], 2 + i)
    for x, y in ((-2.4, .40), (-.62, .52), (1.2, .36), (2.35, -.45), (.4, -.56), (-1.6, -.52)): put(limb([(x - .13, y, .010), (x, y + .035, .016), (x + .13, y, .010)], 5), "#7fbde4", 6.4, .5)
def coverbg(w, h):
    def go():
        H = h / w; k = lambda i, y0, amp, c, z: put(P(spline([(-1.2, y0)] + [(-1.05 + j * .21, y0 + math.sin(j * 1.9 + i) * amp) for j in range(11)] + [(1.2, y0)], 8, False) + [(1.2, -H - .3), (-1.2, -H - .3)]), c, z)
        for r, c, z in ((.86, "#2a2148", .5), (.70, "#382b5e", 1.3), (.54, "#4a3a78", 2.1), (.38, "#65509c", 2.9)): put(scal(C(0, H * .12, r), .05), c, z)
        random.seed(5); [put(star(random.uniform(-.98, .98), random.uniform(-H * .2, H), random.uniform(.014, .034), 4, .3), "#e8d8a0" if i % 3 else "#b8a8e4", 1 + (i % 5) * .5) for i in range(34)]
        [cloud(q * .82, H * .52, .34, ["#241c38", "#3a2f5c", "#54468a"], 4) for q in (-1, 1)]; k(0, -H * .52, .03, "#2f2a5a", 4); k(2, -H * .66, .03, "#24485a", 5.4); k(4, -H * .80, .02, "#1d5a54", 6.8)
        for q in (-1, 1): [leafy(q * (1.0 - j * .15), -H - .03, pi / 2 + q * (.12 + j * .14), .34 - j * .06, 4, ["#1a4a44", "#3aa673", "#24805a"], 8 + j * .4, .13) for j in range(3)]
    return go
ALL = {"bg-p": (table(844 / 390), dict(W=780, H=1688, span=2.0, base=N0[1], samples=40)), "bg-l": (table(900 / 1440), dict(W=1920, H=1200, span=2.0, base=N0[1], samples=40)), "title": (title, dict(W=1000, H=430, span=3.14, samples=40)), "river": (river, dict(W=1000, H=290, span=5.6, samples=32)), "cover-card": (coverbg(720, 540), dict(W=1080, H=810, span=2.0, base="#1a1430", samples=40)), "cover-wide": (coverbg(1120, 630), dict(W=1400, H=788, span=2.0, base="#1a1430", samples=40))}
if __name__ == "__main__":
    out, n, i, *names = sys.argv[1:]; os.makedirs(out, exist_ok=True)
    for k in [k for k in ALL if not names or k in names][int(i)::int(n)]: PIECES.clear(); random.seed(7); ALL[k][0](); render(os.path.join(out, k + ".png"), **ALL[k][1]); print(k, len(PIECES), flush=True)
