"""大眼萌的捏泥台：把一堆圆球、胶囊按距离场揉在一起，接缝自己变圆，再抽成一整块网格，颜色跟着泥块走。
灯光、相机、材质借方鸟的 coop.py。坐标：X 向右，Z 向上，镜头从 -Y 看过来。"""
import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "cubirds-art"))
from coop import *
from skimage.measure import marching_cubes
from scipy.ndimage import binary_dilation, zoom
def zoom_up(C, q): n = [(x - 1) * q + 1 for x in C.shape]; return zoom(C, [a / b for a, b in zip(n, C.shape)], order=1, grid_mode=False).astype(np.float32)
def grow(M, k): return binary_dilation(M, np.ones((3, 3, 3), bool), iterations=k)
V3 = lambda *a: np.array(a, np.float32)
def turn(rot):
    return np.array(Euler(rot).to_matrix(), np.float32)
class Clay:
    """add 揉上去，cut 挖掉，paint 只上色。k 是接缝有多圆，edge 是颜色交界有多软"""
    def __init__(s, lo=(-1.9, -1.9, -2.6), hi=(1.9, 1.7, 2.4), h=.03): s.ops = []; s.lo, s.hi, s.h = np.array(lo, np.float32), np.array(hi, np.float32), h
    def add(s, f, col, k=.12, edge=.02): s.ops.append(("+", f, col, k, edge)); return s
    def cut(s, f, col, k=.03): s.ops.append(("-", f, col, k, .01)); return s
    def paint(s, f, col, edge=.02, amt=1): s.ops.append(("p", f, col, amt, edge)); return s
    def bake(s, rough=.34, coat=.35, sss=.12):
        def field(P):
            D = np.full(P.shape[:-1], 9, np.float32)
            for t, f, _, k, _e in s.ops:
                if t == "p": continue
                d = f(P).astype(np.float32)
                if t == "+": h = np.clip(.5 + .5 * (D - d) / k, 0, 1); D = D * (1 - h) + d * h - k * h * (1 - h)
                else: d = -d; h = np.clip(.5 - .5 * (D - d) / k, 0, 1); D = D * (1 - h) + d * h + k * h * (1 - h)
            return D
        # 先粗算一遍，只在表面附近细算
        q = 4; n = np.ceil((s.hi - s.lo) / s.h / q).astype(int) + 1; at = lambda I, w: s.lo + I.astype(np.float32) * w; I = np.stack(np.meshgrid(*[np.arange(x) for x in n], indexing="ij"), -1); C0 = field(at(I, s.h * q))
        near = np.abs(C0) < s.h * q * 2.2; D = zoom_up(C0, q); M = np.repeat(np.repeat(np.repeat(near, q, 0), q, 1), q, 2)[tuple(slice(0, x) for x in D.shape)]; M = np.pad(M, [(0, a - b) for a, b in zip(D.shape, M.shape)]); M = grow(M, q // 2); J = np.argwhere(M); D[M] = field(at(J, s.h))
        V, F, N, _ = marching_cubes(D, 0, spacing=(s.h,) * 3); V = V.astype(np.float32) + s.lo; C = np.zeros((len(V), 3), np.float32); B = np.full(len(V), 9, np.float32)
        for t, f, col, k, e in s.ops:
            d = f(V).astype(np.float32); c = col(V) if callable(col) else np.array(lin(col), np.float32)
            if t == "+": m = np.clip(.5 + .5 * (B - d) / e, 0, 1); B = np.minimum(B, d)
            elif t == "-": m = np.clip(.5 - .5 * (np.abs(d) - .012) / .012, 0, 1) * (d < .03) + (d < 0)
            else: m = np.clip(.5 - .5 * d / e, 0, 1) * k
            m = np.clip(m, 0, 1)[:, None]; C = C * (1 - m) + c * m
        o = mesh(V, F[:, ::-1], skin(rough, coat, sss)); q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); q.data.foreach_set("color", np.c_[C, np.ones(len(C))].astype(np.float32).ravel()); return o
def skin(rough, coat, sss):
    """软陶：表面哑光、透一点光，带细颗粒和手捏的起伏。rough 越小越润"""
    k = ("skin", rough, coat, sss)
    if k in mats: return mats[k]
    m = tinted(rough, coat, .0).copy(); N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]
    for a, v in (("Roughness", .5 + rough * .35), ("Coat Weight", coat * .22), ("Coat Roughness", .38), ("Subsurface Weight", .22 if sss else 0), ("Subsurface Radius", (.14, .07, .05)), ("Subsurface Scale", 1), ("Sheen Weight", .12), ("Sheen Roughness", .5)): p.inputs[a].default_value = v
    g = N.new("ShaderNodeTexCoord"); last = None
    for scale, det, st, dist in ((3.2, 2, .5, .05), (46, 3, .32, .012)):
        n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = det; L.new(g.outputs["Object"], n.inputs["Vector"]); b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = st; b.inputs["Distance"].default_value = dist; L.new(n.outputs["Fac"], b.inputs["Height"])
        if last: L.new(last.outputs["Normal"], b.inputs["Normal"])
        last = b
    L.new(last.outputs["Normal"], p.inputs["Normal"]); mats[k] = m; return m
# ── 泥块：都返回 f(P) -> 距离 ──
def egg(c, r, rot=None):
    c, r = V3(*c), V3(*r) if hasattr(r, "__len__") else V3(r, r, r); R = turn(rot) if rot else None
    def f(P): q = P - c; q = q @ R if R is not None else q; a = np.linalg.norm(q / r, axis=-1); return a * (a - 1) / np.maximum(np.linalg.norm(q / (r * r), axis=-1), 1e-5)
    return f
def rod(a, b, ra, rb=None):
    a, b, rb = V3(*a), V3(*b), ra if rb is None else rb; ab = b - a; L = float(ab @ ab)
    return lambda P: (lambda t: np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t))(np.clip((P - a) @ ab / L, 0, 1))
def worm(pts, rs, n=14):
    """顺着几个点弯过去的一条，粗细会变"""
    from scipy.interpolate import PchipInterpolator as I; T = np.linspace(0, 1, len(pts)); u = np.linspace(0, 1, n); Q = I(T, np.array(pts, float))(u); R = I(T, np.array(rs, float))(u); S = [rod(Q[i], Q[i + 1], R[i], R[i + 1]) for i in range(n - 1)]
    def f(P):
        d = S[0](P)
        for g in S[1:]: d = np.minimum(d, g(P))
        return d
    return f
def donut(c, R, r, rot=None, sq=(1, 1)):
    c = V3(*c); M = turn(rot) if rot else None
    def f(P): q = P - c; q = q @ M if M is not None else q; return np.hypot(np.hypot(q[..., 0] / sq[0], q[..., 2] / sq[1]) - R, q[..., 1]) - r
    return f
both_ = lambda f, g: lambda P: np.maximum(f(P), g(P))
union = lambda *fs: lambda P: np.minimum.reduce([f(P) for f in fs])
half = lambda n, d: (lambda n: lambda P: P @ n - d)(V3(*n) / np.linalg.norm(n))
inside = lambda f, r: lambda P: f(P) - r
mirror = lambda f: lambda P: np.minimum(f(P), f(P * V3(-1, 1, 1)))
def ramp(stops, axis=(0, 0, 1), lo=-1, hi=1):
    """顺着一个方向渐变"""
    n = V3(*axis) / np.linalg.norm(axis); K = np.array([lin(c) for c in stops], np.float32); T = np.linspace(0, 1, len(stops))
    return lambda P: np.stack([np.interp(np.clip((P @ n - lo) / (hi - lo), 0, 1), T, K[:, i]) for i in range(3)], -1)
