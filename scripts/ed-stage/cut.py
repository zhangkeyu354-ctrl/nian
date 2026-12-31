"""立体剪纸：先用平面几何拼出一层层纸，再到 Blender 里做成有厚度的纸，打侧光渲染。
坐标：横 -1..1，竖 -1.2..1.2，z 是第几层。用法见 cast.py。要装 bpy、shapely。"""
import math, os, sys, random
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, Point, box as sbox, LineString
from shapely.ops import unary_union
from shapely import affinity as af
pi = math.pi; Q = float(os.environ.get("Q", 1))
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
# ---- 渲染 ----
FLAT = [False]  # 汉字的笔画尖角一倒角就会拉出长条，画标题时关掉
def render(out, W=700, H=840, span=2.12, samples=40, base=None, cam=(0, 0), pieces=None, sun=(-.55, .8), light=1.0):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = int(os.environ.get("SAMP", samples)); s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = int(W * Q), int(H * Q); s.render.film_transparent = base is None; s.view_settings.view_transform = "Standard"; s.cycles.max_bounces = 4; s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("TH", 1)); s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"; s.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
    LZ = .021; mats = {}
    def mat(c, gloss, grad):
        key = (tuple(c), gloss, grad)
        if key in mats: return mats[key]
        m = bpy.data.materials.new("m"); m.use_nodes = True; T = m.node_tree; N, L = T.nodes, T.links; b = N["Principled BSDF"]; co = N.new("ShaderNodeTexCoord"); no = N.new("ShaderNodeTexNoise"); no.inputs["Scale"].default_value = 26; no.inputs["Detail"].default_value = 8; no.inputs["Roughness"].default_value = .7; L.new(co.outputs["Object"], no.inputs["Vector"])
        if tuple(c)[0] == tuple(c)[1]: src = N.new("ShaderNodeRGB"); src.outputs[0].default_value = (*lin(rgb(c[0])), 1); src = src.outputs[0]
        else:
            g = N.new("ShaderNodeSeparateXYZ"); L.new(co.outputs["Generated"], g.inputs[0]); r = N.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].color = (*lin(rgb(c[1])), 1); r.color_ramp.elements[1].color = (*lin(rgb(c[0])), 1); r.color_ramp.color_mode = "RGB"
            for k in range(1, len(c) - 1): e = r.color_ramp.elements.new(1 - k / (len(c) - 1)); e.color = (*lin(rgb(c[k])), 1)
            if len(c) > 2: r.color_ramp.elements[0].color = (*lin(rgb(c[-1])), 1)
            L.new(g.outputs["Y" if grad == "y" else "X"], r.inputs[0]); src = r.outputs[0]
        # 纸纤维：颜色轻轻深浅，切口露出一点浅色纸芯
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "OVERLAY"; mx.inputs[0].default_value = .26; L.new(src, mx.inputs[6]); L.new(no.outputs["Color"] if False else no.outputs["Fac"], mx.inputs[7]); ge = N.new("ShaderNodeNewGeometry"); sp = N.new("ShaderNodeSeparateXYZ"); L.new(ge.outputs["Normal"], sp.inputs[0]); mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = .35; mr.inputs[2].default_value = .9; mr.inputs[3].default_value = .42; mr.inputs[4].default_value = 0; L.new(sp.outputs["Z"], mr.inputs[0]); m2 = N.new("ShaderNodeMix"); m2.data_type = "RGBA"; L.new(mr.outputs[0], m2.inputs[0]); L.new(mx.outputs[2], m2.inputs[6]); m2.inputs[7].default_value = (.95, .88, .76, 1); L.new(m2.outputs[2], b.inputs["Base Color"])
        bu = N.new("ShaderNodeBump"); bu.inputs["Strength"].default_value = .22; bu.inputs["Distance"].default_value = .012; n2 = N.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 70; n2.inputs["Detail"].default_value = 6; L.new(co.outputs["Object"], n2.inputs["Vector"]); L.new(n2.outputs["Fac"], bu.inputs["Height"]); L.new(bu.outputs[0], b.inputs["Normal"]); b.inputs["Roughness"].default_value = .25 if gloss else .74; b.inputs["Specular IOR Level"].default_value = .6 if gloss else .25
        if gloss == 2: b.inputs["Metallic"].default_value = .9; b.inputs["Roughness"].default_value = .32
        mats[key] = m; return m
    for p, col, z, t, gloss, grad in (pieces or PIECES):
        cu = bpy.data.curves.new("c", "CURVE"); cu.dimensions = "2D"; cu.fill_mode = "BOTH"; th = LZ * .82 * t; cu.extrude = th / 2; cu.bevel_depth = 0 if FLAT[0] else min(.0045, th * .4); cu.bevel_resolution = 1; cu.offset = -cu.bevel_depth
        for g in (p.geoms if hasattr(p, "geoms") else [p]):
            if g.geom_type != "Polygon" or g.area < 2e-5: continue
            g = g.simplify(.0012)
            for ring in [g.exterior, *g.interiors]:
                R = [a for a, b in zip(ring.coords, ring.coords[1:]) if math.hypot(a[0] - b[0], a[1] - b[1]) > 4e-4]
                if len(R) < 3: continue
                sp = cu.splines.new("POLY"); sp.points.add(len(R) - 1); sp.points.foreach_set("co", [v for a in R for v in (a[0], a[1], 0, 1)]); sp.use_cyclic_u = True
        if not cu.splines: continue
        o = bpy.data.objects.new("c", cu); o.location.z = z * LZ; cu.materials.append(mat(col, gloss, grad)); s.collection.objects.link(o)
    if base:
        me = bpy.data.meshes.new("b"); k = span * 2; me.from_pydata([(-k, -k, -LZ), (k, -k, -LZ), (k, k, -LZ), (-k, k, -LZ)], [], [(0, 1, 2, 3)]); me.materials.append(mat((base, base), 0, "y")); s.collection.objects.link(bpy.data.objects.new("b", me))
    cd = bpy.data.cameras.new("c"); cd.type = "ORTHO"; cd.ortho_scale = span * max(1, H / W); co = bpy.data.objects.new("c", cd); co.location = (*cam, 6); s.collection.objects.link(co); s.camera = co
    def lamp(x, y, z, size, e, col):
        l = bpy.data.lights.new("l", "AREA"); l.size = size; l.energy = e * light; l.color = col; o = bpy.data.objects.new("l", l); o.location = (x, y, z); d = np.array([0, 0, 0]) - np.array([x, y, z]); from mathutils import Vector; o.rotation_euler = Vector(d).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(o)
    lamp(sun[0] * 4, sun[1] * 4, 3.2, 1.0, 215, (1, .95, .87)); lamp(3, -1.5, 4, 4, 62, (.80, .86, 1)); w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.9, .92, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .42
    s.render.filepath = out; bpy.ops.render.render(write_still=True)
def main(cast, **kw):
    """python xx.py 输出目录 份数 第几份 [名字…]"""
    out, n, i, *names = sys.argv[1:]; os.makedirs(out, exist_ok=True); L = [k for k in cast if not names or k in names][int(i)::int(n)]
    for k in L: PIECES.clear(); random.seed(k); r = cast[k]() or {}; render(os.path.join(out, k + ".png"), **{**kw, **r}); print(k, len(PIECES), flush=True)
