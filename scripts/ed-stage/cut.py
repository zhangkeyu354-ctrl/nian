"""几何工具：曲线、花瓣、卷须、鳞片、星，画的先后和颜色记在 PIECES 里，交给 ink.py 出图。
坐标：横 -1..1，竖 -1.2..1.2，y 朝上。要装 shapely、fonttools。"""
import math, os, sys, random
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, Point, box as sbox, LineString
from shapely.ops import unary_union
from shapely import affinity as af
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
pi = math.pi; FD = os.environ.get("FONTS", "/tmp/fonts"); _F = {}  # 字体：Sancreek、Rye、Noto Serif SC，都是 OFL
PIECES = []
def rgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
def lin(c): return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]
def hexs(c): return "#" + "".join(f"{int(max(0, min(1, v)) * 255 + .5):02x}" for v in c)
def mix(a, b, t): A, B = rgb(a), rgb(b); return hexs([x + (y - x) * t for x, y in zip(A, B)])
def ramp(cols, t): t = max(0, min(.9999, t)) * (len(cols) - 1); i = int(t); return mix(cols[i], cols[i + 1], t - i) if len(cols) > 1 else cols[0]
# ---- 形状 ----
def spline(P, n=10, closed=True):
    P = np.array(P, float); N = len(P); out = []
    for i in range(N if closed else N - 1):
        g = (lambda k: P[k % N]) if closed else (lambda k: P[max(0, min(N - 1, k))]); a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
        for j in range(n): t = j / n; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(P[-1])
    return out
def clean(p): p = p if p.is_valid else p.buffer(0); return p
def S(P, n=10): return clean(Polygon(spline(P, n)))
def P(pts): return clean(Polygon(pts))
def mir(p): return af.scale(p, -1, 1, origin=(0, 0))
def sym(p): return unary_union([p, mir(p)])
def half(pts, n=10):
    """给右半边轮廓（从上到下，起点终点在中线上），左边镜像"""
    q = spline(pts, n, False); return clean(Polygon([tuple(a) for a in q] + [(-a[0], a[1]) for a in q[::-1]]))
def C(x, y, r, ry=None, a=0): p = af.scale(Point(0, 0).buffer(1, 24), r, ry or r); return af.translate(af.rotate(p, a, origin=(0, 0)), x, y)
def limb(pts, n=10):
    """一条粗细变化的肢体：[(x,y,半径)…]"""
    q = spline(pts, n, False); return unary_union([unary_union([Point(a[0], a[1]).buffer(max(.001, a[2]), 10), Point(b[0], b[1]).buffer(max(.001, b[2]), 10)]).convex_hull for a, b in zip(q, q[1:])])
def petal(x, y, a, l, w, tip=.55, k=1.0):
    """从 (x,y) 朝角度 a 伸出去的一片：长 l 宽 w，tip 是最宽处的位置"""
    q = [(0, -w * .12), (l * tip * .5, -w * .42 * k), (l * tip, -w * .5), (l * .86, -w * .24), (l, 0), (l * .86, w * .24), (l * tip, w * .5), (l * tip * .5, w * .42 * k), (0, w * .12)]
    return af.translate(af.rotate(S(q, 6), math.degrees(a), origin=(0, 0)), x, y)
def fan(x, y, a0, a1, n, l, w, tip=.55, le=None): return [petal(x, y, a0 + (a1 - a0) * i / max(1, n - 1), l if le is None else l + (le - l) * abs(2 * i / max(1, n - 1) - 1), w, tip) for i in range(n)]
def curl(x, y, r, turns=1.6, w=.05, a0=0, d=1, w1=None):
    """卷曲：从外往里收"""
    q = []; N = int(turns * 14)
    for i in range(N + 1): t = i / N; R = r * (1 - t) ** .8 + r * .10; a = a0 + d * t * turns * 2 * pi; q.append((x + R * math.cos(a), y + R * math.sin(a), w * (1 - t) + (w1 or w * .55) * t))
    return limb(q, 2)
def star(x, y, r, n=5, k=.45, a=pi / 2): return P([(x + (r if i % 2 == 0 else r * k) * math.cos(a + i * pi / n), y + (r if i % 2 == 0 else r * k) * math.sin(a + i * pi / n)) for i in range(2 * n)])
def scal(p, r, n=None, out=True):
    """把轮廓修成一圈花边"""
    L = p.exterior if p.geom_type == "Polygon" else max(p.geoms, key=lambda g: g.area).exterior; n = n or max(8, int(L.length / (r * 1.7))); D = unary_union([L.interpolate(i / n, True).buffer(r, 8) for i in range(n)]); return p.union(D) if out else p.difference(D)
def zig(x0, x1, y, h, n): w = (x1 - x0) / n; return [P([(x0 + i * w, y), (x0 + (i + 1) * w, y), (x0 + (i + .5) * w, y - h)]) for i in range(n)]
def rot(p, a, x=0, y=0): return af.rotate(p, a, origin=(x, y))
def mv(p, x, y): return af.translate(p, x, y)
def sz(p, k, ky=None, o=(0, 0)): return af.scale(p, k, ky or k, origin=o)
# ---- 贴纸 ----
def put(p, col, z, t=1.0, gloss=0, grad="y"):
    """col 是一个颜色，或 (上, 下) 渐变"""
    if isinstance(p, (list, tuple)): p = unary_union(list(p))
    p = clean(p).buffer(0)
    if p.is_empty or p.area < 1e-5: return p
    PIECES.append((p, col if isinstance(col, (list, tuple)) else (col, col), z + (len(PIECES) % 5) * .05, t, gloss, grad)); return p
def steps(p, cols, z, inset=.03, dz=.6, n=None, shift=(0, 0)):
    """一层比一层小地往上摞，颜色跟着变"""
    n = n or len(cols); q = p
    for i in range(n):
        if q.is_empty: break
        put(q, ramp(cols, i / max(1, n - 1)), z + i * dz); q = mv(q.buffer(-inset, join_style=1), *shift)
    return z + n * dz
def scales(region, cols, z, r=.09, dz=.12, flip=False, k=1.0):
    """鳞片、羽毛、瓦：一排压一排"""
    x0, y0, x1, y1 = region.bounds; rows = int((y1 - y0) / (r * .85)) + 2
    for j in range(rows):
        y = (y0 + j * r * .85) if not flip else (y1 - j * r * .85); off = r if j % 2 else 0; L = []
        for i in range(int((x1 - x0) / (2 * r)) + 3): cx = (x0 + x1) / 2 + (i - int((x1 - x0) / (4 * r)) - 1) * 2 * r + off; L.append(C(cx, y, r * 1.0, r * 1.25 * k))
        for m in range(2): put(unary_union(L[m::2]).intersection(region), ramp(cols, j / max(1, rows - 1)), z + j * dz + m * dz * .5, .7)
    return z + rows * dz
def eyes(x, y, r, z, iris="#ffd23c", white="#fff4d6", dark="#17111f", a=0, slit=False, sx=1.35):
    for q in (-1, 1): e = C(0, 0, r * sx, r, 0); e = mv(rot(e, a), x, y); f = (lambda p: p if q > 0 else mir(p)); put(f(e.buffer(r * .22)), dark, z, .7); put(f(e), white, z + .5, .7); put(f(C(x, y, r * .78)), iris, z + 1, .7); put(f(C(x, y, r * (.26 if slit else .42), r * .72 if slit else None)), dark, z + 1.5, .7, 1); put(f(C(x + r * .22 * q * (1 if q > 0 else 1), y + r * .28, r * .16)), "#ffffff", z + 2, .5)
# ---- 字 ----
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
def crescent(x, y, r): return C(x, y, r).difference(C(x + r * .42, y + r * .16, r * .80))
def motif(c, x, y, s):
    """不靠颜色也认得出的记号：红火苗 蓝水滴 绿叶 黄太阳 紫月亮"""
    if c == "R": return mv(sz(S([(0, -.5), (.34, -.34), (.36, -.02), (.16, .22), (.22, .62), (-.06, .40), (-.18, .10), (-.36, -.06), (-.30, -.38)]), s), x, y - .04 * s)
    if c == "B": return mv(sz(S([(0, .62), (.20, .20), (.36, -.12), (.26, -.40), (0, -.50), (-.26, -.40), (-.36, -.12), (-.20, .20)]), s), x, y)
    if c == "G": q = petal(0, -.5, pi / 2, 1.1, .74, .45); return mv(sz(q.difference(limb([(0, -.36, .025), (0, .40, .012)], 2)), s), x, y)
    if c == "Y": return mv(sz(unary_union([C(0, 0, .30)] + [petal(0, 0, i * pi / 4, .58, .20, .7) for i in range(8)]), s), x, y)
    return unary_union([crescent(x - .06 * s, y, .46 * s), star(x + .22 * s, y + .10 * s, .19 * s, 5)])
