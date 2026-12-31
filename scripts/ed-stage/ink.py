"""手绘渲染：黑底浓彩、两色渐变、黑线雕花。和 cut.py 用同一套几何，只换画法。"""
import skia, random
from cut import *
import cut
BLACK = "#14100f"
def hx(c): c = c.lstrip("#"); return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
def path(p, T):
    P_ = skia.Path(); P_.setFillType(skia.PathFillType.kEvenOdd)
    for g in (p.geoms if hasattr(p, "geoms") else [p]):
        if g.geom_type != "Polygon" or g.is_empty: continue
        for r in [g.exterior, *g.interiors]:
            q = list(r.coords); P_.moveTo(*T(*q[0])); [P_.lineTo(*T(*a)) for a in q[1:]]; P_.close()
    return P_
def put2(p, a, b=None, ang="y", line=1.0):
    """按画的先后叠。a 到 b 渐变；ang 是 y（上到下）、x（左到右）、r（中心到边）或角度；line 是黑线粗细倍数"""
    if isinstance(p, (list, tuple)): p = unary_union(list(p))
    p = clean(p)
    if p.is_empty or p.area < 1e-6: return p
    cut.PIECES.append((p, (a, b or a), len(cut.PIECES), line, 0, ang)); return p
g = put2
def K(p, line=0): return put2(p, BLACK, BLACK, "y", line)
def sg(p, a, b=None, ang="y", line=1.0):
    """左右各一个"""
    q = "x" if ang == "x" else (pi - ang) if isinstance(ang, (int, float)) else ang; put2(p, a, b, ang, line)
    if ang == "x": put2(mir(p), b or a, a, "x", line)
    else: put2(mir(p), a, b, q, line)
def stroke(pts, w=.008, n=10): K(limb([(*p[:2], w * (p[2] if len(p) > 2 else 1)) for p in pts], n))
def rings(pts, r, hole):
    for x, y in pts: K(C(x, y, r)); put2(C(x, y, r * .48), hole, line=0)
def uscale(region, a, b, r=.07, ry=None, ink_=True, drop=.8):
    """鱼鳞：圆边朝下，一排压一排，每片自己渐变"""
    ry = ry or r; x0, y0, x1, y1 = region.bounds; n = int((y1 - y0) / (ry * drop)) + 3
    for j in range(n):
        y = y0 + j * ry * drop - ry * .2; off = r if j % 2 else 0; row = [C(x0 + i * 2 * r + off, y, r, ry).union(sbox(x0 + i * 2 * r + off - r, y, x0 + i * 2 * r + off + r, y + ry * drop * 2.2)) for i in range(int((x1 - x0) / (2 * r)) + 2)]
        for p in row: q = p.intersection(region); q.is_empty or put2(q, a, b, "y", .55 if ink_ else 0)
def zigrow(region, a, b, h=.10, w=.09, k=.42, flip=False):
    """一排排锯齿毛边，每排自己渐变"""
    x0, y0, x1, y1 = region.bounds; n = int((y1 - y0) / h) + 2
    for j in range(n):
        y = y1 - (n - 1 - j) * h; pts = [(x0 - w, y + h * 1.6)]; m = int((x1 - x0) / w) + 3
        for i in range(m): pts += [(x0 - w + i * w, y), (x0 - w + (i + .5) * w, y - h * k)]
        pts += [(x0 + m * w, y + h * 1.6)]; q = clean(P(pts)).intersection(region).intersection(sbox(x0 - 1, y - h, x1 + 1, y + h * 1.05)); q.is_empty or put2(q, a, b, "y", 0)
def bands(region, a, b, ang, w, cols=None, line=0):
    """绷带、毛发、条纹：平行的长条，每条横着渐变"""
    x0, y0, x1, y1 = region.bounds; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; R = math.hypot(x1 - x0, y1 - y0); n = int(R / w) + 1
    for i in range(-n // 2, n // 2 + 1):
        q = rot(sbox(cx - R, cy + i * w, cx + R, cy + (i + 1) * w), math.degrees(ang), cx, cy).intersection(region)
        if not q.is_empty: c = cols[i % len(cols)] if cols else (a, b); put2(q, c[0], c[1], ("n", ang + pi / 2, w / 2, cx, cy, i * w + w / 2), line)
def leafcut(p0, p1, w0, bend, cuts, a, b, ang="y", side=1):
    """一根羽毛：弯月形，外侧切几道黑口"""
    (x0, y0), (x1, y1) = p0, p1; dx, dy = x1 - x0, y1 - y0; L = math.hypot(dx, dy); nx, ny = -dy / L * side, dx / L * side; at = lambda t, k: (x0 + dx * t + nx * k, y0 + dy * t + ny * k)
    out_ = [at(t, bend * math.sin(pi * t) + w0 * abs(math.sin(pi * t)) ** .8) for t in np.linspace(0, 1, 14)]; in_ = [at(t, bend * math.sin(pi * t) * .72) for t in np.linspace(1, 0, 14)]; put2(P(out_ + in_), a, b, ang)
    for i in range(cuts): t = (i + 1) / (cuts + 1); o = bend * math.sin(pi * t) + w0 * abs(math.sin(pi * t)) ** .8; q0 = at(t, o * 1.02); t2 = min(.99, t + .16); o2 = bend * math.sin(pi * t2) + w0 * abs(math.sin(pi * t2)) ** .8 * .55; stroke([(*q0, .9), (*at((t + t2) / 2, (o + o2) / 2 + .004), .6), (*at(t2, o2), .1)], .007, 5)
def ink(out, W=700, H=840, span=2.12, line=.011, k=1, bg=None, order=2, flat=None):
    """flat=(身子色, 线色)：不上彩，变成单色剪影"""
    w, h = int(W * k), int(H * k); S_ = skia.Surface(w, h); c = S_.getCanvas(); c.clear(skia.ColorTRANSPARENT if bg is None else skia.Color(*hx(bg))); s = w / span; T = lambda x, y: (w / 2 + x * s, h / 2 - y * s)
    L = sorted(cut.PIECES, key=lambda a: a[2]) if order == 1 else cut.PIECES
    for p, col, z, t, gloss, grad in L:
        if flat: col = (flat[1],) * 2 if col[0] == BLACK else (flat[0],) * 2
        P_ = path(p, T); x0, y0, x1, y1 = p.bounds; f = skia.Paint(AntiAlias=True)
        if col[0] == col[1]: f.setColor(skia.Color(*hx(col[0])))
        else:
            a, b = [skia.Color(*hx(q)) for q in col]
            if grad == "r": f.setShader(skia.GradientShader.MakeRadial(T((x0 + x1) / 2, (y0 + y1) / 2), max(x1 - x0, y1 - y0) / 2 * s, [a, b]))
            elif isinstance(grad, tuple): _, an, hw, ox, oy, off = grad; ca, sa = math.cos(an), math.sin(an); f.setShader(skia.GradientShader.MakeLinear([T(ox + ca * (off + hw), oy + sa * (off + hw)), T(ox + ca * (off - hw), oy + sa * (off - hw))], [a, b]))
            elif isinstance(grad, (int, float)): cx, cy, r = (x0 + x1) / 2, (y0 + y1) / 2, math.hypot(x1 - x0, y1 - y0) / 2; ca, sa = math.cos(grad), math.sin(grad); f.setShader(skia.GradientShader.MakeLinear([T(cx + ca * r, cy + sa * r), T(cx - ca * r, cy - sa * r)], [a, b]))
            else: f.setShader(skia.GradientShader.MakeLinear([T(x0, y1), T(x0, y0)] if grad == "y" else [T(x0, y0), T(x1, y0)], [a, b]))
        l = line * t if order == 2 else line if t >= 1 else line * t ** 2 if t > .55 else 0
        if l: c.drawPath(P_, skia.Paint(AntiAlias=True, Color=skia.Color(*hx(flat[1] if flat else BLACK)), Style=skia.Paint.kStroke_Style, StrokeWidth=l * 2 * s, StrokeJoin=skia.Paint.kRound_Join))
        c.drawPath(P_, f)
    S_.makeImageSnapshot().save(out, skia.kPNG)
