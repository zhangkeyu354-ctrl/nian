"""牌面、场地牌、宝石和各种小件。用法同 cast.py：python cards.py 输出目录 份数 第几份 [名字…]
字体：Sancreek、Rye（数字），Noto Serif SC（汉字），都是 OFL，放在 FONTS 目录。"""
from cut import *
from cast import flame
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
FD = os.environ.get("FONTS", "/tmp/fonts"); _F = {}
def glyph(ch, font="Sancreek-Regular.ttf", fill=False):
    """把一个字变成形状，大小统一成高 1、居中"""
    if font not in _F:
        f = TTFont(os.path.join(FD, font))
        if "fvar" in f: from fontTools.varLib.instancer import instantiateVariableFont; f = instantiateVariableFont(f, {"wght": 900})
        _F[font] = f
    f = _F[font]; gs = f.getGlyphSet(); pen = DecomposingRecordingPen(gs); gs[f.getBestCmap()[ord(ch)]].draw(pen); rings = []; cur = []
    for op, a in pen.value:
        if op == "moveTo": cur = [a[0]]
        elif op == "lineTo": cur.append(a[0])
        elif op == "qCurveTo":
            pts = list(a); p0 = cur[-1]; off = pts[:-1]; end = pts[-1]
            for i, c in enumerate(off):
                e = end if i == len(off) - 1 else ((c[0] + off[i + 1][0]) / 2, (c[1] + off[i + 1][1]) / 2); cur += [((1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * c[0] + t * t * e[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * c[1] + t * t * e[1]) for t in np.linspace(.125, 1, 8)]; p0 = e
        elif op == "curveTo": p0 = cur[-1]; c1, c2, e = a; cur += [tuple((1 - t) ** 3 * p0[k] + 3 * t * (1 - t) ** 2 * c1[k] + 3 * t * t * (1 - t) * c2[k] + t ** 3 * e[k] for k in (0, 1)) for t in np.linspace(.1, 1, 10)]
        elif op in ("closePath", "endPath"): rings.append(cur)
    area = lambda r: sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1])) / 2; rings = [r for r in rings if len(r) > 2]; big = max(rings, key=lambda r: abs(area(r))); s0 = area(big) > 0
    shape = unary_union([clean(Polygon(r)) for r in rings if (area(r) > 0) == s0])
    if not fill: shape = shape.difference(unary_union([clean(Polygon(r)) for r in rings if (area(r) > 0) != s0]))
    k = max(shape.bounds[2] - shape.bounds[0], 1) * .006; shape = clean(shape).buffer(k, 4).buffer(-2 * k, 4).buffer(k, 4)  # 去掉尖刺和重合点，不然挤出时会拉出长条
    x0, y0, x1, y1 = shape.bounds; return af.scale(af.translate(shape, -(x0 + x1) / 2, -(y0 + y1) / 2), 1 / (y1 - y0), 1 / (y1 - y0), origin=(0, 0))
def digit(n): return af.scale(glyph(str(n), "Rye-Regular.ttf", True), .86, 1, origin=(0, 0)) if n == 1 else glyph(str(n))
def rr(w, h, r): return sbox(-w / 2 + r, -h / 2 + r, w / 2 - r, h / 2 - r).buffer(r, 12)
COL = {"R": ["#6e1626", "#a3213a", "#cc3a4c", "#ee7a78"], "B": ["#123a66", "#1f5e98", "#3583c0", "#7fbde4"], "G": ["#14503a", "#24805a", "#3aa673", "#8ad8a4"], "Y": ["#7d5410", "#c08a18", "#e8b22e", "#ffe08a"], "P": ["#3a2168", "#5e3a9c", "#8259c4", "#bfa0ec"], "W": ["#8a7a60", "#d8c8a8", "#f4ead2", "#ffffff"]}
CREAM = ("#fffaf0", "#f0dcae")
def crescent(x, y, r): return C(x, y, r).difference(C(x + r * .42, y + r * .16, r * .80))
def motif(c, x, y, s):
    """不靠颜色也认得出的记号：红火苗 蓝水滴 绿叶 黄太阳 紫月亮"""
    if c == "R": return mv(sz(S([(0, -.5), (.34, -.34), (.36, -.02), (.16, .22), (.22, .62), (-.06, .40), (-.18, .10), (-.36, -.06), (-.30, -.38)]), s), x, y - .04 * s)
    if c == "B": return mv(sz(S([(0, .62), (.20, .20), (.36, -.12), (.26, -.40), (0, -.50), (-.26, -.40), (-.36, -.12), (-.20, .20)]), s), x, y)
    if c == "G": q = petal(0, -.5, pi / 2, 1.1, .74, .45); return mv(sz(q.difference(limb([(0, -.36, .025), (0, .40, .012)], 2)), s), x, y)
    if c == "Y": return mv(sz(unary_union([C(0, 0, .30)] + [petal(0, 0, i * pi / 4, .58, .20, .7) for i in range(8)]), s), x, y)
    return unary_union([crescent(x - .06 * s, y, .46 * s), star(x + .22 * s, y + .10 * s, .19 * s, 5)])
def ground(cols, pat, clip=None, z=0):
    k = lambda p: p.intersection(clip) if clip is not None else p; B = rr(1.6, 2.4, .15)
    put(k(B), cols[0], z); put(k(B.buffer(-.035)), (cols[1], mix(cols[0], cols[1], .55)), z + 1); inner = B.buffer(-.10)
    for i, (x, y, s) in enumerate([(-.45, .78, .40), (.45, .78, .40), (0, .40, .40), (-.45, .0, .40), (.45, .0, .40), (0, -.40, .40), (-.45, -.78, .40), (.45, -.78, .40), (0, 1.16, .4), (0, -1.16, .4)]): put(k(motif(pat, x, y, s).intersection(inner)), mix(cols[1], cols[2], .42), z + 2, .55)
    fr = inner.difference(inner.buffer(-.028)); put(k(fr), mix(cols[2], cols[3], .35), z + 2.4, .6)
def numeral(n, z=5, y=.10, h=1.30, shade="#2a1420"):
    d = mv(sz(digit(n), h), 0, y); x0, y0, x1, y1 = d.bounds
    if x1 - x0 > 1.02: d = sz(d, 1.02 / (x1 - x0), 1, (0, y))
    put(d.buffer(.042), shade, z); put(d.buffer(.004), CREAM, z + 1.4)
    if n in (6, 9): put(rr(.40, .055, .025) if False else mv(rr(.42, .06, .028), 0, y - h / 2 - .13), CREAM[1], z + 1.2)
def num(c, n):
    def go():
        cols = COL[c]; ground(cols, c); numeral(n, 5, .10, 1.30, mix(cols[0], "#120a14", .35))
        for x, y in ((-.56, .93), (.56, -.93)): put(C(x, y, .155), mix(cols[0], "#120a14", .2), 6); put(motif(c, x, y, .21), CREAM[1], 7, .8)
    return go
def duo(a, b, n):
    """左半边一种颜色，右半边一种颜色，斜着裁开"""
    def go():
        L = P([(-1, 2), (.22, 2), (-.22, -2), (-1, -2)]); Rr = P([(1, 2), (.22, 2), (-.22, -2), (1, -2)]); ground(COL[a], a, L); ground(COL[b], b, Rr, .5); seam = limb([(.155, 1.19, .014), (-.155, -1.19, .014)], 2).intersection(rr(1.53, 2.33, .13)); put(seam, CREAM[1], 4); numeral(n, 5, .10, 1.24, "#1c1222")
        for x, y, c in ((-.56, .93, a), (.56, -.93, b)): put(C(x, y, .155), mix(COL[c][0], "#120a14", .2), 6); put(motif(c, x, y, .21), CREAM[1], 7, .8)
    return go
def skullshape(): return half([(0, .52), (.28, .48), (.42, .22), (.38, -.02), (.24, -.14), (.20, -.38), (0, -.41)])
def horned(c, z=5, y=.04, k=1.32):
    cols = COL[c]; f = lambda p: mv(sz(p, k), 0, y)
    for q in (-1, 1): put(f(limb([(q * .24, .36, .075), (q * .46, .42, .065), (q * .50, .66, .044), (q * .43, .78, .010)])), CREAM, z)
    put(f(skullshape().buffer(.03)), mix(cols[0], "#120a14", .4), z + 1); put(f(skullshape()), CREAM, z + 2)
    for q in (-1, 1): put(f(S([(q * .06, .16), (q * .15, .26), (q * .29, .20), (q * .27, .05), (q * .14, .03)], 7)), "#1c1222", z + 3); put(f(C(q * .175, .135, .032)), cols[2], z + 3.7, .7, 1); put(f(curl(q * .29, -.03, .036, 1.1, .008, 0, q)), cols[1], z + 3, .5)
    put(f(P([(0, .06), (.045, -.05), (-.045, -.05)])), "#1c1222", z + 3); [put(f(mv(rr(.055, .15, .015), x, -.29)), "#1c1222" if False else cols[1], z + 3, .6) for x in (-.12, -.04, .04, .12)]; put(f(P([(0, .46), (.06, .37), (0, .28), (-.06, .37)])), cols[2], z + 3, .8, 1)
def skull(c):
    def go(): ground(COL[c] if c != "W" else ["#2a2238", "#443860", "#5c4e80", "#a89ad0"], c if c != "W" else "P"); horned(c)
    return go
INK = ["#0f0c16", "#1d1828", "#2b2438", "#463c5a"]
def paper(z=0): B = rr(1.6, 2.4, .15); put(B, "#8a6a34", z); put(B.buffer(-.03), ("#f7e9c6", "#e8cf98"), z + 1); fr = B.buffer(-.085); put(fr.difference(fr.buffer(-.022)), "#2a2030", z + 1.6, .5); return fr
def sprig(x, y, a, n, l, col, z, k=.12):
    dx, dy = math.cos(a), math.sin(a); put(limb([(x, y, .014), (x + dx * l, y + dy * l, .006)], 2), col, z, .7)
    for i in range(n): t = (i + .8) / n; [put(petal(x + dx * l * t, y + dy * l * t, a + q * .75, k * (1.25 - t * .5), k * .5), col, z + .4, .7) for q in (-1, 1)]
def rare(i):
    """稀有牌：米色纸上的黑剪影，四种图案"""
    def go():
        paper(); b = "#231a2c"; g = "#b8862a"; r = "#a3213a"
        [put(star(x, y, .075, 6, .45), g, 2.4, .8) for x, y in ((-.52, .90), (.52, .90), (-.52, -.90), (.52, -.90))]
        if i == 0:  # 鹿
            for q in (-1, 1):
                put(limb([(q * .07, .34, .042), (q * .28, .52, .036), (q * .44, .82, .028), (q * .36, 1.0, .008)]), b, 3); [put(limb([(x * q, y, .026), (x2 * q, y2, .007)], 2), b, 3) for x, y, x2, y2 in ((.22, .46, .12, .74), (.36, .64, .28, .88), (.42, .74, .56, .92), (.30, .53, .50, .62))]; put(petal(q * .13, .24, .35 if q > 0 else pi - .35, .30, .14, .5), b, 4); put(petal(q * .17, .255, .35 if q > 0 else pi - .35, .20, .07, .5), r, 4.8, .7)
                sprig(q * .10, -.62, pi / 2 - q * 1.05, 4, .60, "#24805a", 3, .15)
            h = half([(0, .38), (.14, .36), (.19, .20), (.13, -.02), (.085, -.24), (0, -.30)]); put(h, b, 5); put(h.buffer(-.028), "#5a3a2c", 5.8); put(half([(0, -.10), (.075, -.12), (.07, -.22), (0, -.26)]), b, 6.6); pass
            for q in (-1, 1): put(C(q * .098, .16, .036), CREAM[0], 6.6); put(C(q * .098, .16, .020), b, 7.2, .7, 1)
            [put(petal(0, .24, pi / 2 + (k - 1) * .5, .14, .06), g, 6.8 + (k == 1) * .3, .7) for k in range(3)]; ne = half([(0, -.26), (.10, -.24), (.22, -.52), (.30, -.88), (0, -.94)]); put(ne, b, 3.6); put(ne.buffer(-.03), "#5a3a2c", 4.4); [put(petal(0, -.40 - k * .13, -pi / 2 + q * .55, .18, .08), g, 5.2 + k * .2, .7) for k in range(4) for q in (-1, 1)]
        if i == 1:  # 猫头鹰
            B = half([(0, .62), (.30, .66), (.42, .34), (.46, -.20), (.30, -.62), (0, -.74)]); put(B, b, 3); scales(B.buffer(-.07), ["#7a4a24", "#a8743a", "#d8a85a"], 4, .10, .14)
            for q in (-1, 1): put(P([(q * .16, .62), (q * .40, .92), (q * .40, .52)]), b, 3.4); W_ = S([(q * .30, .30), (q * .50, .10), (q * .52, -.36), (q * .32, -.66), (q * .26, -.20)], 7); put(W_, b, 6.4); [put(petal(q * .40, .16 - j * .17, -pi / 2 - q * .15, .36, .11), [r, g][j % 2], 7 + j * .3, .7) for j in range(4)]; [put(petal(q * .17, .40, k * pi / 6, .22, .085, .6), CREAM[1] if k % 2 else g, 6 + (k % 2) * .3, .7) for k in range(12)]; put(C(q * .17, .40, .10), b, 7); put(C(q * .17, .40, .075), "#e8b22e", 7.7); put(C(q * .17, .40, .038), b, 8.3, .8, 1); [put(petal(q * .14 + k * .05, -.72, -pi / 2, .13, .05), g, 5) for k in (-1, 0, 1)]
            put(P([(-.05, .34), (.05, .34), (0, .20)]), r, 9); put(limb([(-.60, -.80, .034), (.60, -.80, .034)], 2), b, 4.2); sprig(-.30, -.84, -2.6, 2, .28, "#24805a", 4.4, .13); sprig(.30, -.84, -.5, 2, .28, "#24805a", 4.4, .13)
        if i == 2:  # 飞蛾
            for q in (-1, 1): up = S([(q * .05, .16), (q * .26, .56), (q * .60, .72), (q * .62, .34), (q * .42, .02), (q * .10, -.02)], 8); lo = S([(q * .05, .0), (q * .36, -.02), (q * .52, -.30), (q * .38, -.64), (q * .16, -.42)], 8); steps(lo, [b, "#5e3a9c", "#bfa0ec"], 3, .036, .8); steps(up, [b, "#a3213a", "#ee7a78"], 5, .036, .8); put(C(q * .42, .42, .10), g, 7.6); put(C(q * .42, .42, .060), b, 8.3, .7); put(C(q * .42, .42, .026), CREAM[0], 8.9, .6); put(C(q * .33, -.30, .070), g, 5.6); put(C(q * .33, -.30, .036), b, 6.2, .6); put(limb([(q * .03, .30, .012), (q * .12, .62, .014), (q * .24, .78, .020)]), b, 8)
            put(limb([(0, .28, .075), (0, .06, .070), (0, -.40, .030)], 8), b, 8.6); [put(mv(rr(.13 - k * .013, .035, .015), 0, .16 - k * .10), g, 9.4, .6) for k in range(5)]
            [put(crescent(0, .96, .10), g, 3)]; sprig(0, -.98, pi / 2, 3, .30, "#24805a", 3, .15)
        if i == 3:  # 眼睛花
            put(limb([(0, -.98, .030), (.03, -.5, .028), (0, -.05, .030)]), "#14503a", 3); [put(petal(0, -.78 + k * .20, pi / 2 - q * 1.0, .50 - k * .10, .20, .5), ("#3aa673", "#14503a"), 3.6 + k * .4) for k in range(2) for q in (-1, 1)]
            for j in range(3): [put(petal(0, .26, 2 * pi * (k + .5 * (j % 2)) / 10 + pi / 2, .64 - j * .13, .24 - j * .03, .62), [(b, b), ("#cc3a4c", "#6e1626"), ("#ffe08a", "#c08a18")][j], 5 + j + (k % 2) * .4) for k in range(10)]
            put(C(0, .26, .225), b, 9); e = S([(-.19, .26), (0, .38), (.19, .26), (0, .14)], 8); put(e, CREAM[0], 9.8); put(C(0, .26, .092), "#3583c0", 10.5); put(C(0, .26, .046), b, 11.1, .8, 1); put(C(.03, .295, .018), "#ffffff", 11.7, .5)
    return go
def dark(z=0, rim="#b8862a"): B = rr(1.6, 2.4, .15); put(B, rim, z); put(B.buffer(-.03), (INK[2], INK[1]), z + 1); fr = B.buffer(-.085); put(fr.difference(fr.buffer(-.02)), "#6a5a86", z + 1.6, .5); return fr
def able():
    """能力牌的底：中间留一扇拱窗，网页把立绘放进去"""
    dark(); w = unary_union([sbox(-.52, -.44, .52, .40), C(0, .40, .52)]); put(w.buffer(.055), "#b8862a", 2.4); put(w, (INK[0], "#33285a"), 3.2, .5)
    for q in (-1, 1): put(curl(q * .44, -.94, .115, 1.4, .026, pi / 2, q), "#b8862a", 2.4); put(star(q * .60, .98, .075, 5), "#b8862a", 2.4)
    put(mv(rr(.62, .30, .06), 0, -.80), "#b8862a", 2.6) if False else None
def sign(kind):
    """守门人的能力牌、爱心牌、空白牌"""
    def go():
        able()
        if kind == "KJ": gem_shape(0, .24, .40, COL["P"], 5)
        if kind == "KS": [put(rot(rr(.36, .54, .05), a, 0, -.1), c, 5 + i * .8) for i, (a, c) in enumerate(((34, COL["R"][2]), (12, COL["B"][2]), (-12, COL["G"][2]), (-34, COL["Y"][2])))]
        if kind == "KH": h = mv(sz(HEART, .46), 0, .14); steps(h, ["#6e1626", "#cc3a4c", "#ee7a78"], 5, .034, .9)
        if kind == "K0": put(mv(sz(skullshape(), .8), 0, .16), ("#6a5a86", "#463c5a"), 5)
    return go
HEART = S([(0, .5), (.28, .85), (.62, .62), (.5, .05), (0, -.55), (-.5, .05), (-.62, .62), (-.28, .85)])
def backs(c):
    """牌背：中间留圆窗，四角花叶"""
    def go():
        cols = COL.get(c, ["#0f0c16", "#241d38", "#3a3056", "#8a78b8"]); B = rr(1.6, 2.4, .15); put(B, cols[0], 0); put(B.buffer(-.035), (cols[1], cols[0]), 1); fr = B.buffer(-.10); put(fr.difference(fr.buffer(-.028)), cols[2], 2, .6)
        for sx in (-1, 1):
            for sy in (-1, 1): [put(petal(sx * .62, sy * 1.02, math.atan2(-sy, -sx) + (k - 1.5) * .42, .52 - abs(k - 1.5) * .06, .15), mix(cols[1], cols[2], .3 + .3 * (k % 2)), 2.4 + (k % 2) * .4, .8) for k in range(4)]
        put(C(0, 0, .56), cols[0], 4); put(scal(C(0, 0, .50), .05), cols[2], 4.8); put(C(0, 0, .46), (cols[0], cols[1]), 5.6)
        if c in COL: put(motif(c, 0, 0, .62), cols[3], 6.6)
        if c == "k": horned("P", 6.4, -.06, .58)
        if c == "v": [put(petal(0, 0, k * pi / 4, .36, .15), "#e8cf98" if k % 2 else "#b8862a", 6.4 + (k % 2) * .4) for k in range(8)]; put(C(0, 0, .09), INK[0], 7.6); put(C(0, 0, .055), "#cc3a4c", 8.2, 1, 1)
    return go
# ---- 场地牌：一小幅纸雕风景，下面留一条放字 ----
def scene(fn, sky):
    def go():
        B = rr(1.6, 2.4, .15); put(B, "#0f0c16", 0); w = mv(rr(1.44, 1.62, .11), 0, .31); put(w, sky, 1); PIECES_ = len(PIECES); fn()
        for i in range(PIECES_, len(PIECES)): p, *r = PIECES[i]; PIECES[i] = (p.intersection(w.buffer(.0)), *r)
        PIECES[:] = [q for q in PIECES if not q[0].is_empty]; put(B.difference(w.buffer(-.012)), INK[2], 13); put(B.buffer(-.04).difference(w.buffer(.028)), INK[1], 13.8); put(w.buffer(.014).difference(w.buffer(-.014)), "#b8862a", 14.4, .7)
    return go
def hill(pts): return P(spline(pts, 8, False) + [(1.2, -1.2), (-1.2, -1.2)])
def tree(x, y, s, c, z): put(limb([(x, y, .03 * s), (x, y + .3 * s, .02 * s)], 2), "#4a2a1c", z); [put(P([(x - (.24 - j * .06) * s, y + (.14 + j * .18) * s), (x + (.24 - j * .06) * s, y + (.14 + j * .18) * s), (x, y + (.46 + j * .17) * s)]), (c[1], c[0]), z + .5 + j * .5) for j in range(3)]
def peak(x, y, w, h, c, z): m = P([(x - w, y), (x - w * .35, y + h * .62), (x, y + h), (x + w * .42, y + h * .55), (x + w, y)]); put(m, (c[1], c[0]), z); cap = P([(x - w * .35, y + h * .62), (x, y + h), (x + w * .42, y + h * .55), (x + w * .20, y + h * .62), (x + w * .06, y + h * .50), (x - w * .12, y + h * .64)]); put(cap, "#fff4dc", z + .8)
def f_mountain(): put(C(.40, .82, .17), "#ffe08a", 2); peak(-.42, -.6, .60, 1.10, ("#3a3a6a", "#7a7ab8"), 3); peak(.42, -.6, .56, .90, ("#33406a", "#6f8ac0"), 4); peak(0, -.62, .66, 1.46, ("#2a2a56", "#5a5aa0"), 5.5); put(hill([(-1, -.30), (-.4, -.20), (.2, -.34), (1, -.18)]), "#24805a", 8); [tree(x, -.42, .7, ("#14503a", "#3aa673"), 9 + i * .3) for i, x in enumerate((-.54, -.28, .36, .58))]
def f_cave():
    for i, (r, c) in enumerate(((1.0, "#6a4a38"), (.80, "#543a34"), (.62, "#3e2a2e"), (.45, "#281c26"), (.30, "#140e18"))): put(sbox(-1.2, -1.2, 1.2, 1.3).difference(af.scale(scal(C(0, .12, r * .74), .06), 1, 1.12, origin=(0, .1))), c, 9 - i * 1.6)
    [put(petal(x, 1.06, -pi / 2, l, .15, .3), "#8a6450", 11 + (i % 2) * .5) for i, (x, l) in enumerate(((-.5, .42), (-.28, .58), (-.02, .36), (.24, .62), (.48, .40)))]; [put(P([(x - .09, -.52), (x + .09, -.52), (x, -.52 + l)]), "#8a6450", 11 + (i % 2) * .5) for i, (x, l) in enumerate(((-.5, .44), (-.2, .24), (.3, .30), (.54, .48)))]; [put(C(x, .16, .035), "#ffe08a", 2.4, .8) for x in (-.06, .06)]
def f_forest(): put(C(-.30, .84, .15), "#fff4dc", 2); [tree(x, y, s, c, z) for x, y, s, c, z in ((-.55, -.10, 1.5, ("#1c3a4a", "#2f6a70"), 2.4), (-.10, -.05, 1.55, ("#1c3a4a", "#2f6a70"), 2.6), (.42, -.10, 1.5, ("#1c3a4a", "#2f6a70"), 2.5), (-.36, -.35, 1.45, ("#14503a", "#2f8a5a"), 5), (.18, -.35, 1.6, ("#14503a", "#2f8a5a"), 5.4), (.60, -.38, 1.3, ("#14503a", "#2f8a5a"), 5.2), (-.10, -.60, 1.1, ("#24805a", "#8ad8a4"), 8), (.42, -.62, .9, ("#24805a", "#8ad8a4"), 8.4), (-.56, -.62, 1.0, ("#24805a", "#8ad8a4"), 8.2))]
def waves(y0, n, cols, z, h=.15):
    for i in range(n): y = y0 - i * h; q = [(-1.1, y)] + [(-1.0 + k * .2 + (i % 2) * .1, y + (.05 if k % 2 else -.03)) for k in range(12)]; put(hill(q), ramp(cols, i / max(1, n - 1)), z + i * .9)
def f_lake(): put(C(0, .72, .20), "#fff4dc", 2); peak(-.45, .10, .5, .52, ("#4a4a86", "#8a8ac8"), 2.6); peak(.42, .10, .55, .62, ("#4a4a86", "#8a8ac8"), 3); waves(.20, 6, ["#8fd0ec", "#3583c0", "#123a66"], 4); [put(C(x, y, .07), c, 11, 1, 1) for x, y, c in ((-.42, -.02, COL["R"][2]), (-.14, -.18, COL["B"][3]), (.16, -.05, COL["G"][2]), (.44, -.20, COL["Y"][2]))]
def f_grass(): put(C(.36, .78, .19), "#ffe08a", 2); put(hill([(-1, .20), (-.3, .34), (.4, .16), (1, .30)]), "#8ad8a4", 3); put(hill([(-1, -.02), (-.2, -.10), (.4, .08), (1, -.02)]), "#3aa673", 4.4); [put(petal(-.78 + i * .105, -.56, pi / 2 + math.sin(i * 1.7) * .3, .56 + .16 * math.sin(i * 2.3), .10, .4), ("#cdf06a", "#24805a") if i % 2 else ("#8ad8a4", "#14503a"), 6 + (i % 3) * .5) for i in range(16)]; [(put(C(x, y, .085), c, 9), put(C(x, y, .035), "#ffe08a", 9.8)) for x, y, c in ((-.44, .06, "#ee7a78"), (.10, .12, "#fff4dc"), (.50, -.02, "#bfa0ec"))]
def f_river():
    put(hill([(-1, .42), (-.3, .56), (.4, .38), (1, .52)]), "#8ad8a4", 2); put(hill([(-1, .18), (.0, .30), (1, .16)]), "#3aa673", 3); rv = P(spline([(-.10, .30), (.12, .10), (-.16, -.12), (.02, -.44), (-.30, -.9)], 8, False) + spline([(.62, -.9), (.48, -.40), (.20, -.10), (.34, .10), (.04, .30)], 8, False)); put(rv.buffer(.04), "#fff4dc", 4); put(rv, ("#8fd0ec", "#1f5e98"), 4.8); [put(limb([(x, y, .010), (x + .10, y + .03, .012), (x + .2, y, .008)], 4), "#e0f6fc", 5.6, .5) for x, y in ((0, .02), (-.02, -.22), (.05, -.42))]
    for q in (-1, 1): [(put(limb([(q * (.44 + k * .10), -.58, .014), (q * (.46 + k * .11), .10 - k * .1, .012)], 2), "#24805a", 7), put(limb([(q * (.46 + k * .11), .06 - k * .1, .036), (q * (.465 + k * .11), .22 - k * .1, .034)], 2), "#8a4a24", 7.8)) for k in range(3)]
def f_valley(): put(C(0, .74, .17), "#ffe08a", 2); [(put(P([(q * 1.2, 1.2), (q * (.16 + j * .16), .86 - j * .30) if False else (q * (.20 + j * .14), .92 - j * .26), (q * (.05 + j * .13), -.10 - j * .12), (q * 1.2, -.9)]), c, 2.6 + j * 1.6)) for j, c in enumerate(("#c07a4a", "#a0583c", "#7a3c34")) for q in (-1, 1)]; put(P([(-.05, -.02), (.05, -.02), (.34, -.9), (-.34, -.9)]), ("#8fd0ec", "#1f5e98"), 3); put(hill([(-1, -.34), (-.5, -.40), (0, -.56), (.5, -.40), (1, -.34)]), "#24805a", 9); [tree(x, -.50, .55, ("#14503a", "#3aa673"), 10) for x in (-.56, .56)]
def f_desert(): put(C(-.32, .74, .20), "#fff4dc", 2); put(hill([(-1, .16), (-.4, .36), (.3, .10), (1, .32)]), "#f0b45a", 3); put(hill([(-1, -.08), (-.1, -.10), (.5, .14), (1, -.02)]), "#d88a3a", 4.6); put(hill([(-1, -.24), (-.3, -.16), (.4, -.40), (1, -.30)]), "#b0602c", 6.2); cx = lambda x, y, s, z: (put(limb([(x, y, .07 * s), (x, y + .62 * s, .065 * s)], 2), "#24805a", z), [put(limb([(x, y + (.22 + (q > 0) * .1) * s, .045 * s), (x + q * .20 * s, y + (.24 + (q > 0) * .1) * s, .045 * s), (x + q * .21 * s, y + (.46 + (q > 0) * .1) * s, .040 * s)], 5), "#3aa673", z + .6) for q in (-1, 1)], put(C(x, y + .69 * s, .055 * s), "#ee7a78", z + 1)); cx(.34, -.42, 1.0, 8); cx(-.46, -.50, .66, 9)
def f_swamp(): put(crescent(.30, .80, .17), "#cdf06a", 2); put(hill([(-1, .20), (-.3, .28), (.5, .16), (1, .26)]), "#2f5a4a", 2.6); [put(limb([(x, -.1, .055), (x + d * .5, .5, .035), (x + d, .92, .012)]), "#2a1c30", 3.4) for x, d in ((-.50, .12), (.48, -.10))]; [put(limb([(x, y, .025), (x + d, y + .16, .008)], 2), "#2a1c30", 3.4) for x, y, d in ((-.44, .42, .24), (-.42, .58, -.18), (.42, .40, -.22), (.40, .60, .18))]; waves(-.02, 4, ["#6a9a4a", "#3e6a3a", "#1c3a2c"], 5); [(put(C(x, y, .13, .055), "#8ad84a", 9), put(C(x + .03, y + .03, .045), c, 9.8)) for x, y, c in ((-.40, -.20, COL["R"][3]), (.05, -.34, COL["Y"][3]), (.46, -.18, COL["B"][3]))]
def f_camp(): put(crescent(-.34, .80, .15), "#ffe08a", 2); [put(star(x, y, .045, 4, .3), "#fff4dc", 2) for x, y in ((.1, .92), (.48, .74), (-.56, .52), (.24, .62))]; [tree(x, -.18, 1.2, ("#14303a", "#24606a"), 2.6) for x in (-.56, .58)]; put(hill([(-1, -.18), (0, -.12), (1, -.20)]), "#24805a", 5); put(P([(-.46, -.36), (0, .46), (.46, -.36)]), ("#e8b22e", "#a3213a"), 6.5); put(P([(-.17, -.36), (0, .12), (.17, -.36)]), "#1c1222", 7.6); [put(P([(q * .05, .06), (q * .17, -.36), (q * .30, -.36)]), "#fff0c8", 8.2, .8) for q in (-1, 1)]; [put(limb([(q * -.06, .54, .016), (q * .03, .36, .016)], 2), "#6a3f1a", 8) for q in (-1, 1)]; flame(.42, -.36, .22, ["#cc3a4c", "#ff8a24", "#ffe08a"], 9.5)
def f_castle(): put(C(.42, .82, .14), "#ffe08a", 2); W_ = "#b8a8d8"; [(put(sbox(x - w, -.40, x + w, h), (c, mix(c, "#2a1c3a", .4)), z), [put(sbox(x - w + k * w * .8 , h, x - w + k * w * .8 + w * .44, h + .08), c, z) for k in range(3)], put(P([(x - w * 1.2, h + .06), (x + w * 1.2, h + .06), (x, h + .42)]), (COL["R"][2], COL["R"][0]), z + .8) if t else None) for x, w, h, c, z, t in ((-.40, .15, .42, "#8a78b8", 3, 1), (.40, .15, .42, "#8a78b8", 3, 1), (0, .40, .18, "#a898cc", 5, 0), (0, .16, .56, W_, 6.4, 1))]; put(unary_union([sbox(-.11, -.42, .11, -.14), C(0, -.14, .11)]), "#1c1222", 8.6); [put(C(x, y, .04, .06), "#ffe08a", 8.6, .7) for x, y in ((0, .32), (-.40, .16), (.40, .16))]; put(hill([(-1, -.36), (0, -.30), (1, -.38)]), "#24805a", 9.6)
def f_lost():
    for i, x in enumerate((-.60, -.34, .30, .58)): put(limb([(x, -.7, .085), (x + .04 * (-1) ** i, .3, .065), (x, 1.2, .09)]), ["#2a2048", "#3a2c60"][i % 2], 3 + (i % 2)); [put(limb([(x, .5 + k * .2, .03), (x + q * .24, .72 + k * .2, .008)], 2), "#2a2048", 3.4) for k in range(2) for q in (-1, 1)]
    put(P(spline([(-.04, .20), (-.20, -.02), (.06, -.24), (-.30, -.9)], 8, False) + spline([(.42, -.9), (.30, -.26), (0, -.04), (.06, .20)], 8, False)), ("#e8cf98", "#a87a4a"), 6); put(limb([(.40, -.52, .030), (.40, .02, .026)], 2), "#6a3f1a", 8); [put(rot(P([(.16, y), (.56, y), (.66, y + .07), (.56, y + .14), (.16, y + .14)]) if q > 0 else P([(.64, y), (.24, y), (.14, y + .07), (.24, y + .14), (.64, y + .14)]), q * 6, .4, y), c, 9 + i * .5) for i, (y, q, c) in enumerate(((-.10, 1, "#e8b22e"), (-.28, -1, "#cc3a4c")))]; [(put(C(x, y, .09, .07), "#cc3a4c", 9.4), put(limb([(x, y - .16, .03), (x, y - .04, .025)], 2), "#fff4dc", 8.8)) for x, y in ((-.48, -.36), (-.28, -.46))]
def f_fog(): peak(-.1, -.2, .7, 1.0, ("#5a6a86", "#8a9ab8"), 2.2); [put(unary_union([C(x + k * .19 * s, y + (.05 if k % 2 else 0), .13 * s, .10 * s) for k in range(-3, 4)] + [mv(rr(1.2 * s, .13, .06), x, y - .05)]), c, 3.6 + i * 1.4) for i, (x, y, s, c) in enumerate(((.24, .46, .9, "#a8b8cc"), (-.30, .22, 1.0, "#c0ccda"), (.30, .0, 1.1, "#d4dde6"), (-.24, -.22, 1.1, "#e6ecf0"), (.26, -.44, 1.2, "#f8fafa")))]; [put(C(q * .05 - .1, .55, .02), "#ffe08a", 3, .6) for q in (-1, 1)]
def f_fest():
    for k in (0, 1): q = [(-.8, .92 - k * .30), (0, .66 - k * .30), (.8, .92 - k * .30)]; put(limb([(*p, .010) for p in q], 8), "#fff4dc", 2.4 + k); [put(P([(x - .075, y), (x + .075, y), (x, y - .17)]), COL["RBGYP"[(i + k) % 5]][2], 3 + k + i * .05) for i, x in enumerate(np.linspace(-.62, .62, 7)) for y in [.66 - k * .30 + .26 * (x / .8) ** 2]]
    [(put(limb([(x, .30, .008), (x, .10, .008)], 2), "#fff4dc", 4), put(C(x, .0, .12, .14), (c[3], c[1]), 5), put(mv(rr(.12, .04, .015), x, .14), "#b8862a", 5.8), put(mv(rr(.12, .04, .015), x, -.14), "#b8862a", 5.8)) for x, c in ((-.42, COL["R"]), (0, COL["Y"]), (.42, COL["P"]))]; [(put(P([(x - .24, -.62), (x + .24, -.62), (x + .22, -.34), (x - .22, -.34)]), "#8a4a24", 7), [put(P([(x - .27 + j * .108, -.34), (x - .27 + (j + 1) * .108, -.34), (x - .20 + (j + 1) * .080, -.16), (x - .20 + j * .080, -.16)]), [c, "#fff4dc"][j % 2], 8) for j in range(5)]) for x, c in ((-.36, COL["R"][2]), (.36, COL["B"][2]))]
def f_maze():
    w = "#e8cf98"; put(unary_union([sbox(-.60, -.44, -.53, 1.04), sbox(.53, -.44, .60, 1.04), sbox(-.60, .97, .60, 1.04), sbox(-.60, -.44, -.10, -.37), sbox(.10, -.44, .60, -.37), sbox(-.38, -.20, -.31, .80), sbox(.31, -.20, .38, .80), sbox(-.38, .73, -.08, .80), sbox(.08, .73, .38, .80), sbox(-.31, -.20, .02, -.13), sbox(-.14, .06, .14, .13), sbox(-.14, .06, -.07, .52), sbox(.07, .06, .14, .52), sbox(-.55, .28, -.36, .35), sbox(.36, .28, .55, .35)]), w, 4); put(C(0, .32, .075), "#ffe08a", 3); put(C(0, .32, .035), "#cc3a4c", 3.8, 1, 1); [put(C(x, y, .022), "#cc3a4c", 2.6, .6) for x, y in ((0, -.42), (.16, -.28), (.44, -.28), (.46, -.02), (.46, .18))]
FIELD = {"CAMP": (f_camp, ("#24305e", "#4a5a9a")), "MOUNTAIN": (f_mountain, ("#f0a07a", "#f8d8a0")), "CAVE": (f_cave, "#0c0812"), "FOREST": (f_forest, ("#2a4a6a", "#8ac0b8")), "LAKE": (f_lake, ("#c08ad0", "#f8c8b8")), "GRASSLAND": (f_grass, ("#7fc8e8", "#d8f0e0")), "RIVERSIDE": (f_river, ("#8ad0e8", "#f8ecc8")), "VALLEY": (f_valley, ("#f8c88a", "#f8e8c0")), "DESERT": (f_desert, ("#e8705a", "#f8c878")), "SWAMP": (f_swamp, ("#2a3a4a", "#5a8a6a")),
         "CASTLE": (f_castle, ("#3a2c6a", "#c08ab8")), "LOST": (f_lost, ("#4a3a7a", "#7a8ab8")), "FOG": (f_fog, ("#6a7a94", "#a8b4c4")), "FESTIVAL": (f_fest, ("#2a2058", "#8a4a8a")), "LABYRINTH": (f_maze, ("#3a5a4a", "#24404a"))}
# ---- 小件 ----
def gem_shape(x, y, s, c, z):
    o = [(-.30, .44), (.30, .44), (.56, .14), (0, -.56), (-.56, .14)]; f = lambda p: mv(sz(P(p), s), x, y); put(f(o).buffer(.05 * s), c[0], z); tri = [([(-.30, .44), (.30, .44), (.20, .14), (-.20, .14)], 3), ([(-.30, .44), (-.20, .14), (-.56, .14)], 2), ([(.30, .44), (.56, .14), (.20, .14)], 1.6), ([(-.56, .14), (-.20, .14), (0, -.56)], 1.4), ([(-.20, .14), (.20, .14), (0, -.56)], 2.4), ([(.20, .14), (.56, .14), (0, -.56)], .8)]
    for i, (p, t) in enumerate(tri): put(f(p).buffer(-.012 * s), ramp(c, t / 3), z + 1 + i * .08, .8, 1)
    put(f([(-.22, .39), (-.02, .39), (-.10, .20), (-.17, .20)]), "#ffffff", z + 2, .4, 1)
GEMS = {"any2": "#8a94a8", "any3": "#7a6aa8", "same3": "#cc3a4c", "diff3": "#2fa090", "one": "#e8b22e", "pair": "#3583c0", "trio": "#8259c4", "r159": "#e070a8", "four": "#ee7a3a", "town2": "#5aa648", "v": "#3aa6c8", "golem": "#b87840"}
def gem(c): return lambda: gem_shape(0, .06, 1.5, [mix(c, "#100814", .6), mix(c, "#100814", .22), c, mix(c, "#ffffff", .55)], 1)
def tok_star(): [put(petal(0, 0, k * pi / 5, .98, .30, .5), ("#8a6418", "#6a4a10"), 1 + (k % 2) * .3) for k in range(10)]; s_ = star(0, 0, .92, 5, .46); steps(s_, ["#b8862a", "#e8b22e", "#ffe08a"], 3, .07, 1); put(star(0, 0, .30, 5, .46), "#fff8e0", 6.4)
def tok_heart(): h = mv(sz(HEART, 1.25), 0, -.16); steps(h, ["#5a1020", "#a3213a", "#cc3a4c", "#ee6a70"], 1, .07, 1); put(limb([(-.52, .50, .05), (-.36, .70, .06), (-.16, .66, .03)]), "#ffd8d0", 6, .7); [put(curl(q * .34, .10, .15, 1.3, .03, pi / 2, q), "#ffc0b8", 5.6, .7) for q in (-1, 1)]
def key(c):
    def go():
        k = COL.get(c, INK) if c != "x" else ["#1a1524", "#2c2438", "#3a3048", "#5a4e70"]; ring = unary_union([C(0, .52, .34), C(-.30, .30, .20), C(.30, .30, .20)]); sh = unary_union([ring, sbox(-.09, -.92, .09, .4), sbox(.05, -.88, .36, -.72), sbox(.05, -.60, .28, -.46), mv(rr(.40, .12, .04), 0, .02)]).difference(unary_union([C(0, .52, .16), C(-.30, .30, .08), C(.30, .30, .08)])); steps(sh, [k[0], k[1], k[2]], 1, .032, 1); put(sbox(-.03, -.80, .03, -.06), k[3], 4.4, .6); put(C(0, .20, .075), k[3], 4.4, 1, 1)
    return go
def disc(c):
    def go(): k = COL.get(c) or ["#0f0c16", "#3a2c5a", "#5e3a9c", "#bfa0ec"]; put(scal(C(0, 0, .86), .09), k[0], 1); put(C(0, 0, .82), k[1], 2); put(C(0, 0, .82).difference(C(0, 0, .70)), k[3], 3, .7); put(C(0, 0, .66), k[2], 3); (put(motif(c, 0, 0, .92), CREAM[0], 4.2) if c in COL else horned("P", 4, -.12, .92))
    return go
def medal(z=0): pass
CAST = {**{f"n-{c}{n}": num(c, n) for c in "RBGYP" for n in range(1, 10)}, **{f"n-{a}{b}{n}": duo(a, b, n) for a, b in ("RG", "GR", "BY", "YB") for n in range(1, 10)}, **{f"s-{c}": skull(c) for c in "RBGYPW"}, **{f"r-{i}": rare(i) for i in range(4)}, "able": able, **{k: sign(k) for k in ("KJ", "KS", "KH", "K0")}, **{f"b-{c}": backs(c) for c in "RBGYPxkv"}, **{f"f-{k}": scene(*v) for k, v in FIELD.items()}}
TOK = {**{f"gem-{k}": gem(c) for k, c in GEMS.items()}, "star": tok_star, "heart": tok_heart, **{f"key-{c}": key(c) for c in "RBGYx"}, **{f"disc-{c}": disc(c) for c in "RBGYk"}}
if __name__ == "__main__":
    if any(a in TOK for a in sys.argv[4:]) or "tok" in sys.argv: sys.argv = [a for a in sys.argv if a != "tok"]; main(TOK, W=200, H=200, span=2.15)
    else: main(CAST, W=240, H=360, span=1.62, samples=28)
