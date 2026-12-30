"""夺心魔虫的生物怎么捏出来：先在格子里把一团团“软泥”按距离场揉到一起（接缝自然长在一起、嘴巴能挖开），
再剥出一张网格，颜色跟着泥走；要毛的地方一根根种上真毛。
坐标：脚底 z=0，正面朝 -Y，画面左右 -2.3~2.3，牌框里能看到 -1.8~1.8。"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gc-stage"))
from gckit import *
import numpy as np, bpy
from mathutils import Vector, Euler, Matrix, noise
from contextlib import contextmanager
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
R90 = (pi / 2, 0, 0)
ycyl = lambda x, y, z, r, h, m, bevel=.01, n=48: cyl(x, y, z - h / 2, r, h, m, bevel, R90, n)
xcyl = lambda x, y, z, r, h, m, bevel=.01, n=48: cyl(x, y, z - h / 2, r, h, m, bevel, (0, pi / 2, 0), n)
Q = float(os.environ.get("Q", 1)); HERO, MASK = set(), set()
A = lambda *v: np.array(v, np.float32)
C = lambda h: np.array(lin(h), np.float32) if isinstance(h, str) else np.asarray(h, np.float32)
def group(before, at=(0, 0, 0), rot=(0, 0, 0), k=1):
    """把 before 之后新造的东西（连毛一起）整个挪动、转动"""
    e = put(bpy.data.objects.new("g", None)); bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o not in before and o is not e and o.parent is None and o.type in ("MESH", "CURVE", "CURVES", "EMPTY"): o.parent = e
    e.location = at; e.rotation_euler = rot; e.scale = (k, k, k); return e
def rotm(rot): return np.array(Euler(rot).to_matrix(), np.float32)
def spline(P, n=8):
    """把几个点连成顺滑的线；点可以带第四位当粗细"""
    P = np.array(P, np.float32); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False): out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [P[-2]], np.float32)

class Clay:
    """一团泥。lo/hi 是活动范围，vox 是格子大小（越小越细）"""
    def __init__(s, lo=(-2.2, -1.6, -.1), hi=(2.2, 1.6, 4.0), vox=.026):
        s.v = vox / max(.45, min(1, Q ** .5)); s.lo = A(*lo); n = np.ceil((A(*hi) - s.lo) / s.v).astype(int); s.n = n; s.F = np.full(n, 9, np.float32); s.C = np.zeros((*n, 4), np.float32)
    def _box(s, a, b, pad):
        i = np.maximum(0, np.floor((np.minimum(a, b) - pad - s.lo) / s.v).astype(int)); j = np.minimum(s.n, np.ceil((np.maximum(a, b) + pad - s.lo) / s.v).astype(int) + 1)
        if (j <= i).any(): return None, None
        g = np.stack(np.meshgrid(*[s.lo[k] + s.v * np.arange(i[k], j[k], dtype=np.float32) for k in range(3)], indexing="ij"), -1); return tuple(slice(i[k], j[k]) for k in range(3)), g
    def _mix(s, S, d, col, k, fur, cut):
        F = s.F[S]; c = np.append(C(col), fur).astype(np.float32)
        if cut: h = np.clip(.5 - .5 * (F + d) / k, 0, 1); s.F[S] = F * (1 - h) - d * h + k * h * (1 - h)
        else: h = np.clip(.5 + .5 * (F - d) / k, 0, 1); s.F[S] = F * (1 - h) + d * h - k * h * (1 - h)
        s.C[S] += (c - s.C[S]) * h[..., None]
    def egg(s, c, r, col, k=.12, rot=(0, 0, 0), fur=0, cut=False):
        """椭球"""
        c, r = A(*c), A(*(r if hasattr(r, "__len__") else (r,) * 3)); m = float(r.max()); S, g = s._box(c, c, m + k + .1)
        if S is None: return s
        p = (g - c) @ rotm(rot); a = np.linalg.norm(p / r, axis=-1); b = np.linalg.norm(p / (r * r), axis=-1); s._mix(S, np.where(b > 1e-6, a * (a - 1) / np.maximum(b, 1e-6), -m), col, k, fur, cut); return s
    def rope(s, P, col, k=.08, fur=0, cut=False, n=6, flat=None, tip=None):
        """顺着 P=[(x,y,z,粗)] 的一条；flat=(轴, 压扁多少)；tip 是末端颜色"""
        P = spline(P, n) if n else np.array(P, np.float32); q, r = P[:, :3], np.maximum(P[:, 3], .004); R = float(r.max()); S, g = s._box(q.min(0), q.max(0), R + k + .08)
        if S is None: return s
        best = np.full(g.shape[:3], 9, np.float32); T = np.zeros_like(best)
        for i in range(len(q) - 1):
            a, b = q[i], q[i + 1]; ba = b - a; l = float(ba @ ba) + 1e-9; pa = g - a; t = np.clip((pa @ ba) / l, 0, 1); off = pa - t[..., None] * ba
            if flat: off = off.copy(); ax = A(*flat[0]); ax = ax / np.linalg.norm(ax); off += (off @ ax)[..., None] * ax * (1 / flat[1] - 1)
            d = np.linalg.norm(off, axis=-1) - (r[i] + (r[i + 1] - r[i]) * t); w = d < best; best[w] = d[w]; T[w] = ((i + t) / (len(q) - 1))[w]
        if tip is None: s._mix(S, best, col, k, fur, cut)
        else:
            o = s.C[S].copy(); s._mix(S, best, "#ffffff", k, fur, cut); h = np.clip(s.C[S][..., 0:1] * 0 + np.clip(.5 + .5 * (k - best) / k, 0, 1)[..., None], 0, 1); cc = C(col) + (C(tip) - C(col)) * (T[..., None] ** 1.3); s.C[S][..., :3] = o[..., :3] * (1 - h) + cc * h
        return s
    def tint(s, c, r, col, soft=.35, rot=(0, 0, 0), fur=None, amt=1):
        """只改颜色，不改形状"""
        c, r = A(*c), A(*(r if hasattr(r, "__len__") else (r,) * 3)); S, g = s._box(c, c, float(r.max()) * (1 + soft))
        if S is None: return s
        a = np.linalg.norm(((g - c) @ rotm(rot)) / r, axis=-1); h = np.clip((1 + soft - a) / (2 * soft), 0, 1)[..., None] * amt; h = h * h * (3 - 2 * h); s.C[S][..., :3] += (C(col) - s.C[S][..., :3]) * h
        if fur is not None: s.C[S][..., 3:] += (fur - s.C[S][..., 3:]) * h
        return s
    def trim(s, c, r, fur, soft=.3, rot=(0, 0, 0)):
        """这一块的毛剪短（或留长）"""
        c, r = A(*c), A(*(r if hasattr(r, "__len__") else (r,) * 3)); S, g = s._box(c, c, float(r.max()) * (1 + soft))
        if S is None: return s
        a = np.linalg.norm(((g - c) @ rotm(rot)) / r, axis=-1); h = np.clip((1 + soft - a) / (2 * soft), 0, 1); s.C[S][..., 3] += (fur - s.C[S][..., 3]) * h; return s
    def hand(s, p, d, n, r, col, pose="grip", thumb=1, fur=0, nail=None, fingers=3, k=.04, L=.12):
        """一只手：d 手指朝向，n 掌心朝向，thumb 拇指在哪边"""
        p, d, n = A(*p), A(*d), A(*n); d /= np.linalg.norm(d); n = n - d * (n @ d); n /= np.linalg.norm(n); x = np.cross(d, n) * thumb; s.egg(p, (r * .95, r * .95, r * .8), col, k * 1.6, fur=fur); tips = []
        for i in range(fingers):
            t = i - (fingers - 1) / 2; b = p + d * r * .62 + x * t * r * 1.25 / fingers * 1.6; q = r * .33
            P = [b, b + d * r * .75 + x * t * r * .2 + n * r * .05, b + d * r * 1.45 + x * t * r * .38 + n * r * .2] if pose == "open" else [b, b + d * r * .5 + n * r * .4, b + d * r * .3 + n * r * 1.05, b - d * r * .25 + n * r * 1.05] if pose == "grip" else [b, b + d * r * .5 + n * r * .3, b + d * r * .75 + n * r * .85]
            s.rope([(*v, q * (1 - .12 * j)) for j, v in enumerate(P)], col, k * .5, fur * .2, n=4); tips.append((P[-1], P[-1] - P[-2]))
        P = [p + x * r * .55, p + x * r * 1.15 + d * r * .45 + n * r * .2, p + x * r * 1.3 + d * r * .95 + n * r * .3] if pose == "open" else [p + x * r * .5 + n * r * .2, p + x * r * .85 + n * r * .75 + d * r * .2, p + x * r * .35 + n * r * 1.25 + d * r * .35]
        s.rope([(*v, r * .36 * (1 - .1 * j)) for j, v in enumerate(P)], col, k * .5, fur * .2, n=4); tips.append((P[-1], P[-1] - P[-2]))
        if nail:
            for a, e in tips: e = e / np.linalg.norm(e); spike([a + e * r * .1, a + e * (r * .25 + L * .5) + n * L * .08, a + e * (r * .25 + L) + n * L * .35], r * .24, nail, mat("claw", nail, .25, 0, .6), n=6, sides=14)
        return s
    def pattern(s, f, col, lo=None, hi=None):
        """f(坐标 N×3)->0..1，按花纹上色"""
        S, g = s._box(A(*(lo or s.lo)), A(*(hi or (s.lo + s.v * s.n))), 0); near = np.abs(s.F[S]) < s.v * 3; h = f(g[near])[:, None]; x = s.C[S]; y = x[near]; y[:, :3] += (C(col) - y[:, :3]) * h; x[near] = y; s.C[S] = x; return s
    def bake(s, m=None, smooth=2, lump=.0, crease=.0):
        V, F, N, _ = marching_cubes(s.F, 0); 
        for _ in range(smooth):  # 抹掉格子的台阶
            E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); cnt = np.bincount(E.ravel(), minlength=len(V))[:, None]; acc = np.stack([np.bincount(E[:, 0], V[E[:, 1], k], len(V)) + np.bincount(E[:, 1], V[E[:, 0], k], len(V)) for k in range(3)], 1); V = V * .4 + acc / np.maximum(cnt, 1) * .6
        col = np.stack([map_coordinates(s.C[..., k], V.T, order=1, mode="nearest") for k in range(4)], 1); P = V * s.v + s.lo; F = F[:, ::-1]
        if lump or crease:
            g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); w = np.stack([np.bincount(F.ravel(), np.repeat(g[:, k], 3), len(P)) for k in range(3)], 1); w /= np.linalg.norm(w, axis=1, keepdims=True) + 1e-9; P = P + w * (np.sign((w * (P - P.mean(0))).sum()) * (fbm(P, 4.5) * lump - np.clip(.16 - np.abs(fbm(P * A(1, 1, 1.9), 3.2)), 0, 1) * 6 * crease))[:, None]
        me = bpy.data.meshes.new("clay"); me.vertices.add(len(P)); me.vertices.foreach_set("co", P.astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set("loop_start", np.arange(0, F.size, 3, np.int32)); me.update(calc_edges=True); me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
        a = me.attributes.new("tone", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.hstack([np.clip(col[:, :3], 0, 1), np.ones((len(P), 1))]).astype(np.float32).ravel())
        o = put(bpy.data.objects.new("clay", me)); me.materials.append(m or hide()); me.update()
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); vn = np.zeros_like(P); vn = np.stack([np.bincount(F.ravel(), np.repeat(fn[:, k], 3), len(P)) for k in range(3)], 1); vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-9
        if (vn * (P - P.mean(0))).sum() < 0: vn = -vn; me.flip_normals()
        s.P, s.T, s.N, s.K, s.area, s.o = P, F, vn, col, np.linalg.norm(fn, axis=1) / 2, o; return s
    def fur(s, L=.16, n=60000, flow=(0, .1, -1), lay=.55, r=.0045, curl=.25, clump=.5, tip=.35, seed=1, root=.55, m=None):
        """种毛：越靠 fur 通道 1 的地方越长。flow 毛往哪边倒，lay 倒多少，clump 结不结绺"""
        rng = np.random.default_rng(seed); w = s.area * s.K[s.T, 3].mean(1); n = int(n * max(.3, Q)); r = r / max(.45, Q ** .5)
        if w.sum() <= 0: return s
        f = rng.choice(len(w), n, p=w / w.sum()); u = rng.random((n, 2)); u = np.where(u.sum(1, keepdims=True) > 1, 1 - u, u); b = np.stack([1 - u.sum(1), u[:, 0], u[:, 1]], 1)[..., None]; T = s.T[f]
        p, nn, k = (s.P[T] * b).sum(1), (s.N[T] * b).sum(1), (s.K[T] * b).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        fl = flow(p) if callable(flow) else np.tile(A(*flow), (n, 1)); fl = fl - nn * (fl * nn).sum(1, keepdims=True); fl /= np.linalg.norm(fl, axis=1, keepdims=True) + 1e-6
        ln = (L * np.clip(k[:, 3], 0, 1.6) * rng.uniform(.65, 1.15, n))[:, None]; d = nn * (1 - lay) + fl * lay + rng.normal(0, curl * .4, (n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); J = 5; pts = np.zeros((n, J, 3), np.float32)
        for j in range(J): t = j / (J - 1); pts[:, j] = p + d * ln * t + fl * ln * lay * .55 * t * t + A(0, 0, -1) * ln * .16 * t * t
        if clump:
            c = rng.choice(n, max(8, n // 26)); _, q = cKDTree(p[c]).query(p); h = c[q]
            for j in range(1, J): t = (j / (J - 1)) ** 1.4 * clump; pts[:, j] += (pts[h, j] - pts[:, j]) * t
        cu = bpy.data.hair_curves.new("fur"); cu.add_curves([J] * n); cu.points.foreach_set("position", (pts - A(0, 0, 0)).astype(np.float32).ravel()); at = cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT"); at.data.foreach_set("value", np.tile(np.array([1, .95, .8, .5, .12], np.float32) * r, n))
        c0 = np.clip(k[:, :3] * rng.uniform(.8, 1.2, (n, 1)), 0, 1); a = cu.attributes.new("tone", "FLOAT_COLOR", "CURVE"); a.data.foreach_set("color", np.hstack([c0, np.ones((n, 1))]).astype(np.float32).ravel())
        o = put(bpy.data.objects.new("fur", cu)); cu.materials.append(m or furmat(root, tip)); return s

def _attr(name, f):
    if name in kit.mats: return kit.mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; a = N.new("ShaderNodeAttribute"); a.attribute_name = "tone"; f(N, L, p, a); kit.mats[name] = m; return m
def hide(rough=.5, bump=.3, scale=16, kind="skin", coat=.12, sss=.08, wet=False, mottle=.12):
    """皮。kind: skin 细皱、scale 鳞片、wart 疙瘩、smooth 光滑"""
    def f(N, L, p, a):
        tc = N.new("ShaderNodeTexCoord"); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 3.2; n.inputs["Detail"].default_value = 5; L.new(tc.outputs["Object"], n.inputs["Vector"])
        r = N.new("ShaderNodeMapRange"); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - mottle * 1.6; r.inputs[4].default_value = 1 + mottle; L.new(n.outputs[0], r.inputs[0]); v = N.new("ShaderNodeVectorMath"); v.operation = "SCALE"; L.new(a.outputs["Color"], v.inputs[0]); L.new(r.outputs[0], v.inputs["Scale"]); last = v.outputs[0]
        ge, pr, v3 = N.new('ShaderNodeNewGeometry'), N.new('ShaderNodeMapRange'), N.new('ShaderNodeVectorMath'); pr.inputs[1].default_value = .43; pr.inputs[2].default_value = .57; pr.inputs[3].default_value = .5; pr.inputs[4].default_value = 1.28; v3.operation = 'SCALE'; L.new(ge.outputs['Pointiness'], pr.inputs[0]); L.new(last, v3.inputs[0]); L.new(pr.outputs[0], v3.inputs['Scale']); last = v3.outputs[0]
        if kind != "smooth" and bump:
            b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = .03
            if kind == "skin": t = N.new("ShaderNodeTexNoise"); t.inputs["Detail"].default_value = 8; t.inputs["Roughness"].default_value = .65; t.inputs["Scale"].default_value = scale; L.new(tc.outputs["Object"], t.inputs["Vector"]); h = t.outputs[0]
            else:
                t = N.new("ShaderNodeTexVoronoi"); t.feature = "DISTANCE_TO_EDGE" if kind == "scale" else "SMOOTH_F1"; t.inputs["Scale"].default_value = scale; L.new(tc.outputs["Object"], t.inputs["Vector"]); q = N.new("ShaderNodeMapRange"); q.inputs[1].default_value = 0; q.inputs[2].default_value = .18 if kind == "scale" else .5; q.interpolation_type = "SMOOTHSTEP"
                if kind == "wart": q.inputs[3].default_value = 1; q.inputs[4].default_value = 0
                L.new(t.outputs[0], q.inputs[0]); h = q.outputs[0]
                if kind == "scale": w = N.new("ShaderNodeMapRange"); w.inputs[3].default_value = .62; w.inputs[4].default_value = 1.06; L.new(h, w.inputs[0]); v2 = N.new("ShaderNodeVectorMath"); v2.operation = "SCALE"; L.new(last, v2.inputs[0]); L.new(w.outputs[0], v2.inputs["Scale"]); last = v2.outputs[0]
            L.new(h, b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"])
        L.new(last, p.inputs["Base Color"]); p.inputs["Roughness"].default_value = rough; p.inputs["Coat Weight"].default_value = .7 if wet else coat; p.inputs["Coat Roughness"].default_value = .12 if wet else .35; p.inputs["Subsurface Weight"].default_value = sss; p.inputs["Subsurface Radius"].default_value = (.12, .05, .03)
    return _attr(f"hide{rough}{bump}{scale}{kind}{coat}{sss}{wet}{mottle}", f)
def furmat(root=.55, tip=.35):
    """毛：根深梢浅"""
    def f(N, L, p, a):
        h = N.new("ShaderNodeHairInfo"); r = N.new("ShaderNodeMapRange"); r.inputs[3].default_value = root; r.inputs[4].default_value = 1 + tip; L.new(h.outputs["Intercept"], r.inputs[0]); v = N.new("ShaderNodeVectorMath"); v.operation = "SCALE"; L.new(a.outputs["Color"], v.inputs[0]); L.new(r.outputs[0], v.inputs["Scale"]); L.new(v.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .55; p.inputs["Specular IOR Level"].default_value = .35; p.inputs["Sheen Weight"].default_value = .15
    return _attr(f"fur{root}{tip}", f)
_lat = np.random.default_rng(9).random((48, 48, 48)).astype(np.float32) * 2 - 1
def fbm(p, f, o=3):
    v = np.zeros(len(p), np.float32)
    for i in range(o): v += map_coordinates(_lat, ((p * f * 2 ** i + i * 7.3) % 48).T, order=1, mode="grid-wrap") * .5 ** i
    return v
def two(f): f(-1); f(1)

# ── 小零件：眼睛、牙、爪、角、羽毛、翅膀 ──
def ell(c, r, m, rot=(0, 0, 0), sub=4): return ball(*c, 1, m, r if hasattr(r, "__len__") else (r,) * 3, sub, 0, rot)
def eye(c, r, iris="#e8b423", look=(0, -1, 0), pupil="round", white_="#f7f1e2", lid=None, open=.55, tilt=0, big=.62):
    """湿漉漉的眼珠；lid 给颜色就有上眼皮，tilt 往里压是凶"""
    d = Vector(look).normalized(); c = Vector(c); q = d.to_track_quat("-Y", "Z"); b = have()
    ell((0, 0, 0), r, mat("sclera", white_, .16, 0, 1), sub=5)
    def cap(s, off, m, sx=1):
        n = 40; V = [(0, -r * off, 0)]; V[0] = (0, -math.sqrt(1) * r * off, 0); R = 6
        for j in range(1, R + 1):
            for i in range(n): a = 2 * pi * i / n; t = s * j / R; x, z = math.cos(a) * t * sx, math.sin(a) * t; V.append((x * r, -math.sqrt(max(0, 1 - x * x - z * z)) * r * off, z * r))
        F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [(1 + (j - 1) * n + i, 1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j - 1) * n + (i + 1) % n) for j in range(1, R) for i in range(n)]; mesh(V, F, m, True)
    cap(big + .06, 1.006, mat("limbus", mix(iris, "#140c10", .7), .12, 0, 1)); cap(big, 1.012, mat("iris", iris, .12, 0, 1)); cap(big * .55, 1.016, mat("irisd", mix(iris, "#1a0d08", .45), .12, 0, 1)) if pupil == "round" else None
    cap(big * (.42 if pupil == "round" else .8), 1.02, mat("pupil", "#0b0809", .06, 0, 1), 1 if pupil == "round" else .28)
    ell((-r * .3, -r * .93, r * .34), r * .13, mat("glint", "#ffffff", .2), sub=2); ell((r * .22, -r * .97, -r * .2), r * .06, mat("glint", "#ffffff", .2), sub=2)
    g = group(b, c, (0, 0, 0)); g.rotation_mode = "QUATERNION"; g.rotation_quaternion = q
    if lid:
        b = have(); n, k = 36, 12; V, F = [], []; R = r * 1.1
        for j in range(k + 1):
            t = pi * (.5 - (open - .3) * .55) * j / k
            for i in range(n + 1): a = -pi / 2 + pi * i / n; V.append((math.sin(a) * R, -math.cos(a) * math.sin(t) * R, math.cos(a) * math.cos(t) * R))
        F = [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(k) for i in range(n)]; o = mesh(V, F, mat("lid", lid, .5, 0, .2), True); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = r * .16; g = group(b, c, (0, 0, 0)); g.rotation_mode = "QUATERNION"; g.rotation_quaternion = q @ Euler((0, tilt, 0)).to_quaternion()
IVORY, HORN = "#efe3c4", "#4b3b32"
def spike(P, r, col=IVORY, m=None, tip=None, n=14, sides=20, ring=0, taper=.72):
    """牙、爪、角：顺着 P 越来越尖；ring 给角上一圈圈的棱"""
    P = spline(P, n); L = len(P); V, F = [], []; up = np.array([0, 0, 1.]); 
    for i in range(L):
        d = P[min(L - 1, i + 1)] - P[max(0, i - 1)]; d /= np.linalg.norm(d) + 1e-9; a = np.cross(d, up if abs(d[2]) < .95 else np.array([0, 1., 0])); a /= np.linalg.norm(a) + 1e-9; b = np.cross(d, a); t = i / (L - 1); q = r * (1 - t) ** taper * (1 + (ring * abs(math.sin(t * 26)) if ring else 0)) + .002
        for j in range(sides): w = 2 * pi * j / sides; V.append(P[i] + (a * math.cos(w) + b * math.sin(w)) * q)
    F = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(L - 1) for j in range(sides)]; return mesh(V, F, m or mat("ivory", col, .3, 0, .5), True)
def teeth(path, n, L, r, dirn=(0, 0, -1), col=IVORY, jitter=.25, seed=3, lean=(0, 0, 0)):
    """一排牙：沿 path 均匀长出来，往 dirn 方向"""
    P = spline(path, 10); rnd = np.random.default_rng(seed); d = A(*dirn)
    for i in range(n): x = (i + .5) / n * (len(P) - 1); j = int(x); q = P[j] + (P[min(j + 1, len(P) - 1)] - P[j]) * (x - j); l = L * (1 + rnd.uniform(-jitter, jitter)); spike([q - d * r * .8, q + d * l * .5 + A(*lean) * l * .15, q + d * l + A(*lean) * l * .5], r, col, n=5, sides=12, taper=1)
def claws(c, d, n=3, L=.16, r=.045, spread=.1, side=(1, 0, 0), col=HORN, drop=.5):
    c, d, s = A(*c), A(*d), A(*side); d /= np.linalg.norm(d)
    for i in range(n): o = c + s * (i - (n - 1) / 2) * spread; spike([o - d * L * .3, o + d * L * .4 + A(0, 0, .03), o + d * L + A(0, 0, -L * drop)], r, col, mat("claw", col, .25, 0, .6), n=6, sides=14)
def paw(cl, c, r, col, d=(0, -1, 0), n=3, toe=.5, k=.05, fur=0, wide=.62, nail=None, L=.14):
    """脚掌加脚趾，指甲朝 d"""
    c, d = A(*c), A(*d); d = d / np.linalg.norm(d); s = np.cross(d, A(0, 0, 1)); cl.egg(c, (r, r, r * .7), col, k, fur=fur)
    for i in range(n): t = i - (n - 1) / 2; q = c + d * r * .75 + s * t * r * wide - A(0, 0, r * .18); cl.egg(q, r * toe, col, k * .7, fur=fur * .5); nail and spike([q + d * r * toe * .5 + A(0, 0, .02), q + d * (r * toe + L * .5) + A(0, 0, .015), q + d * (r * toe + L) - A(0, 0, L * .45)], r * .2, nail, mat("claw", nail, .25, 0, .6), n=6, sides=14)
def feather(L, w, m, bend=.2):
    """一根羽毛，根在原点，往 +Z 长，面朝 -Y"""
    n, V, F = 14, [], []
    for i in range(n + 1): t = i / n; q = w * math.sin(min(1, t * 1.15 + .06) * pi) ** .6 * (1 - .25 * t) if t < .98 else .01; y = bend * L * t * t; V += [(-q, y + q * .25, t * L), (0, y, t * L * 1.0), (q, y + q * .25, t * L)]
    for i in range(n): a = i * 3; F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    o = mesh(V, F, m, True); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = .012; return o
def bird_wing(root, side, span=1.5, up=.8, back=.25, cols=("#6b4d35", "#8a6a4a", "#b59468"), k=1, rows=((9, .95, .15), (8, .62, .14), (7, .36, .12)), fold=0):
    """羽翼：三层羽毛叠着"""
    x0, y0, z0 = root; bone = spline([(0, 0, 0), (side * span * .28, back * .4, up * .62), (side * span * .62, back * .8, up * .85), (side * span * .8, back, up * .7)], 8)
    b = have(); rod_m = mat("wb", cols[0], .6); pipe([tuple(p) for p in bone[::6]], .07 * k, rod_m)
    for r, (n, L, w) in enumerate(rows):
        m = barb(cols[r])
        for i in range(n):
            t = i / (n - 1); p = bone[int(t * (len(bone) - 1))]; f = have(); feather(L * (.62 + .55 * t) * k, w * k, m); a = side * (pi - (1 - t) * .35 - 1.5 * t ** 1.3 * (1 - fold)); g = group(f, (p[0], p[1] - .035 * (r + 1) - .004 * i, p[2] + .03), (-.12, 0, 0)); g.rotation_euler = Euler((.06, a, 0)).to_matrix().to_euler()
    return group(b, root, (0, 0, 0))
def barb(col):
    """羽枝：一道道细斜纹"""
    k = "barb" + col
    if k in kit.mats: return kit.mats[k]
    m = bpy.data.materials.new(k); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; tc = N.new("ShaderNodeTexCoord"); sp = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"], sp.inputs[0]); ab = N.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"; L.new(sp.outputs[0], ab.inputs[0]); ad = N.new("ShaderNodeMath"); ad.operation = "MULTIPLY_ADD"; ad.inputs[1].default_value = -1.2; L.new(ab.outputs[0], ad.inputs[0]); L.new(sp.outputs[2], ad.inputs[2]); w = N.new("ShaderNodeMath"); w.operation = "MULTIPLY"; w.inputs[1].default_value = 120; L.new(ad.outputs[0], w.inputs[0]); s = N.new("ShaderNodeMath"); s.operation = "SINE"; L.new(w.outputs[0], s.inputs[0])
    r = N.new("ShaderNodeMapRange"); r.inputs[1].default_value = -1; c = lin(col); mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.inputs[6].default_value = (*[x * .62 for x in c], 1); mx.inputs[7].default_value = (*[min(1, x * 1.18) for x in c], 1); L.new(s.outputs[0], r.inputs[0]); L.new(r.outputs[0], mx.inputs[0]); L.new(mx.outputs[2], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .55; p.inputs["Sheen Weight"].default_value = .2; b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .4; b.inputs["Distance"].default_value = .01; L.new(s.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"]); kit.mats[k] = m; return m
def fly_wing(root, d, L, w, col="#dff0f4", vein="#7a6a4a", rot=0, y=0):
    """昆虫翅膀：半透明，带翅脉。d 是在画面里的角度"""
    b = have(); P = curve([(0, .03), (L * .35, w * .55), (L * .78, w * .62), (L, w * .12), (L * .86, -w * .34), (L * .4, -w * .36), (0, -.03)], 8); m = mat("flywing", col, .1, 0, .9, .55, 1.12, 0, .62); o = plate(P, .012, m, bevel=.003); v = mat("vein", vein, .4)
    pipe([(0, -.012, .02), (L * .35, -.012, w * .54), (L * .78, -.012, w * .6), (L * .99, -.012, w * .14)], .016, v)
    for e, f in (((L * .92, .0), 0), ((L * .8, -w * .28), 0), ((L * .55, -w * .34), 0), ((L * .9, w * .4), 0)): pipe([(0, -.012, 0), (e[0] * .5, -.012, e[1] * .35 + w * .12), (e[0], -.012, e[1])], .008, v)
    for t in (.42, .6, .75): rod((L * t, -.012, w * .5), (L * (t + .06), -.012, -w * .28), .005, v)
    return group(b, root, (rot, -d, y))
def bat_wing(root, side, tips, col="#8c3f4a", bone="#5a2430", y=.15, k=1):
    """蝠翼：tips 是几根指骨的尖（画面坐标，相对根），膜绷在中间往里凹"""
    m = mat("membrane", col, .55, 0, .1, .0); b = have(); J = A(side * .55, y, .62) * k; T = [A(side * t[0], y + .02 * i, t[1]) * k for i, t in enumerate(tips)]
    pipe([(0, 0, 0), tuple(J)], .06 * k, mat("wbone", bone, .5, 0, .2)); [spike([J, (J + t) / 2 + A(0, -.03, .05), t], .042 * k, m=mat("wbone", bone, .5, 0, .2)) for t in T]; spike([J, J + A(side * .02, -.02, .1), J + A(-side * .06, -.04, .24)], .04 * k, HORN)
    pts = T + [A(0, 0, -.12)]; V, F = [], []; n, h = 10, 8
    for a, c in zip(pts[:-1], pts[1:]):
        o = len(V)
        for i in range(n + 1):
            t = i / n; e = a + (c - a) * t; e = e + (J - e) * .30 * math.sin(pi * t)
            for j in range(h + 1): u = j / h; V.append(J + (e - J) * u + A(0, .07 * math.sin(pi * t) * u, 0))
        F += [(o + i * (h + 1) + j, o + (i + 1) * (h + 1) + j, o + (i + 1) * (h + 1) + j + 1, o + i * (h + 1) + j + 1) for i in range(n) for j in range(h)]
    o = mesh(V, F, m, True); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = .018; return group(b, root, (0, 0, 0))
def suckers(P, side, r=.05, col="#f0b9c8", n=9, frm=.1, to=.95):
    """触手上的一排吸盘；side 是从中线往哪边长"""
    P = spline(P, 12); m, d = mat("suck", col, .3, 0, .5), Vector(side).normalized()
    for i in range(n): t = frm + (to - frm) * i / (n - 1); p = P[int(t * (len(P) - 1))]; w = float(p[3]); q = Vector(p[:3]) + d * w * .9; e = torus(*q, r * (.35 + w * 5), r * (.16 + w * 1.6), m); e.rotation_euler = d.to_track_quat("Z", "Y").to_euler()

# ── 布景 ──
def vivid(h, s=1.22):
    """镜头会把颜色压灰，先提一提"""
    import colorsys; r, g, b = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; a, l, c = colorsys.rgb_to_hls(r, g, b); r, g, b = colorsys.hls_to_rgb(a, l * .97, min(1, c * s)); return "#%02x%02x%02x" % tuple(int(x * 255) for x in (r, g, b))
def ramp(k, stops, wide=0):
    k *= 1.35; stops = [(p, vivid(h)) for p, h in stops]
    """只给镜头看的渐变底色，不照亮东西"""
    m = bpy.data.materials.new("sky"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); o, e, tc, sp, r = N.new("ShaderNodeOutputMaterial"), N.new("ShaderNodeEmission"), N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB"); c = r.color_ramp
    while len(c.elements) < len(stops): c.elements.new(.5)
    for q, (p, h) in zip(c.elements, stops): q.position = p; q.color = (*lin(h), 1)
    L.new(tc.outputs["Generated"], sp.inputs[0]); ns, md = N.new('ShaderNodeTexNoise'), N.new('ShaderNodeMath'); ns.inputs['Scale'].default_value = 3.2; ns.inputs['Detail'].default_value = 7; ns.inputs['Distortion'].default_value = 1.1; L.new(tc.outputs['Generated'], ns.inputs['Vector']); md.operation = 'MULTIPLY_ADD'; md.inputs[1].default_value = .22; L.new(ns.outputs[0], md.inputs[0]); sb = N.new('ShaderNodeMath'); sb.operation = 'SUBTRACT'; sb.inputs[1].default_value = .11; L.new(sp.outputs[2], md.inputs[2]); L.new(md.outputs[0], sb.inputs[0]); L.new(sb.outputs[0], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); e.inputs[1].default_value = k; L.new(e.outputs[0], o.inputs[0]); return m
def sky(stops, k=1.0, y=9):
    """stops: [(高度0~1, 颜色)…]，从下往上"""
    o = mesh([(-9, y, -5), (9, y, -5), (9, y, 7.4), (-9, y, 7.4)], [(0, 1, 2, 3)], ramp(k, stops)); o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_transmission = False; return o
def ground(col, y1=8.5, y0=-4, bump=.5, scale=3, rough=.9, hills=.0, seed=1, z=0, col2=None):
    n, k = 90, 80; V = []
    for j in range(k):
        for i in range(n): x, y = -8 + 16 * i / (n - 1), y0 + (y1 - y0) * j / (k - 1); far = max(0, (y - .8) / 6); V.append((x, y, z + (noise.noise(Vector((x * .5, y * .5, seed))) * .5 + noise.noise(Vector((x * 1.7, y * 1.7, seed))) * .16) * hills * far - (0 if hills else 0) + noise.noise(Vector((x * 1.1, y * 1.1, seed + 3))) * .03))
    F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(k - 1) for i in range(n - 1)]; return mesh(V, F, paint(col, rough, .14, scale, bump), True)
def rock(c, r, col="#8d8578", seed=1, s=(1, 1, 1), flat=.0):
    """有棱有角的石头"""
    import random; rn = random.Random(seed); bpy.ops.mesh.primitive_ico_sphere_add(radius=1, subdivisions=4); o = bpy.context.object; cuts = [(Vector((rn.gauss(0, 1), rn.gauss(0, 1), rn.gauss(0, 1))).normalized(), rn.uniform(.55, .86)) for _ in range(14)]
    for v in o.data.vertices:
        p = v.co.copy()
        for d, h in cuts: q = p.dot(d); p -= d * max(0, q - h) * .92
        p += p.normalized() * noise.noise(p * 3 + Vector((seed, 0, 0))) * .05; v.co = p
    o.location = c; o.scale = (r * s[0], r * s[1], r * s[2]); o.rotation_euler = (0, 0, rn.uniform(0, 6)); done(o, paint(col, .9, .16, 4, .8), 0, True); return o
def clouds(L, col="#ffffff", y=6, m=None):
    """L: [(x, z, 大小)…]"""
    import random
    for i, (x, z, s) in enumerate(L):
        r = random.Random(i + 5); c = Clay((x - s * 1.9, y - s, z - s * .5), (x + s * 1.9, y + s, z + s * 1.25), .05 * max(.6, s))
        for j in range(26): t = r.uniform(-1, 1); q = (1 - t * t) ** .7; c.egg((x + t * s * 1.25, y + r.uniform(-.3, .3) * s, z + r.uniform(.0, .62) * s * q), s * r.uniform(.14, .32) * (.55 + .6 * q), col, .07 * s)
        c.egg((x, y, z - s * .55), (s * 2.2, s * 2, s * .55), col, .12 * s, cut=True); c.bake(_cloud(), 3)
def _cloud():
    def f(N, L, p, a): L.new(a.outputs["Color"], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = 1; p.inputs["Subsurface Weight"].default_value = .5; p.inputs["Subsurface Radius"].default_value = (.5, .5, .55); p.inputs["Emission Color"].default_value = (.75, .87, 1, 1); p.inputs["Emission Strength"].default_value = .12
    return _attr("cloud", f)
def grass(n, col, area=(-3, 3, -1.5, 3), L=.28, tip="#d9e27a", seed=1, r=.012, avoid=None, z=0, lean=.5):
    """一片真的草"""
    rng = np.random.default_rng(seed); n = int(n * max(.35, Q)); p = np.stack([rng.uniform(area[0], area[1], n), rng.uniform(area[2], area[3], n), np.full(n, z)], 1); d = np.stack([rng.normal(0, lean * .5, n), rng.normal(0, lean * .4, n), np.ones(n)], 1); l = (L * rng.uniform(.5, 1.2, n) * (1 + .4 * np.sin(p[:, 0] * 3) * np.cos(p[:, 1] * 2)))[:, None]; J = 5; pts = np.zeros((n, J, 3), np.float32)
    for j in range(J): t = j / 4; pts[:, j] = p + d * l * t + np.stack([d[:, 0], d[:, 1], -np.abs(d[:, 0])], 1) * l * t * t * .6
    cu = bpy.data.hair_curves.new("grass"); cu.add_curves([J] * n); cu.points.foreach_set("position", pts.ravel()); at = cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT"); at.data.foreach_set("value", np.tile(np.array([1, .95, .75, .45, .05], np.float32) * r, n)); a, b = C(col), C(tip); c0 = np.clip((a + (b - a) * rng.random((n, 1)) ** 2) * rng.uniform(.75, 1.2, (n, 1)), 0, 1); q = cu.attributes.new("tone", "FLOAT_COLOR", "CURVE"); q.data.foreach_set("color", np.hstack([c0, np.ones((n, 1))]).astype(np.float32).ravel()); put(bpy.data.objects.new("grass", cu)); cu.materials.append(furmat(.45, .35))
def leaf(c, L, w, col, rot, bend=.4, notch=0, m=None):
    """大叶子：中脉加缺口；根在 c"""
    n, V, F = 20, [], []; m = m or mat("leaf", col, .42, 0, .25)
    for i in range(n + 1):
        t = i / n; q = w * math.sin(min(1, t * .96 + .04) * pi) ** .75 * (1 - .3 * t) + .004; q *= (1 - notch * (.5 + .5 * math.cos(t * 34))) if notch else 1; y = bend * L * t * t; [V.append((q * u, y + abs(u) * q * .35, L * t * (1 - .12 * bend * t))) for u in (-1, -.5, 0, .5, 1)]
    F = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(n) for j in range(4)]; b = have(); o = mesh(V, F, m, True); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = .014; pipe([(0, bend * L * t * t - .012, L * t * (1 - .12 * bend * t)) for t in (0, .33, .66, .97)], .012, mat("leafv", mix(col, "#e9f2b0", .4), .5)); return group(b, c, rot)
def sea(col="#2c8fa8", z=.0, y0=-5, y1=8.6, wave=.05, foam=None):
    n, k = 160, 130; V = []
    for j in range(k):
        for i in range(n): x, y = -8 + 16 * i / (n - 1), y0 + (y1 - y0) * j / (k - 1); V.append((x, y, z + wave * (math.sin(y * 3.4 + math.sin(x * .9) * 1.2) * .6 + noise.noise(Vector((x * 1.4, y * 2.2, 1))) * 1.1)))
    F = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(k - 1) for i in range(n - 1)]; m = paint(col, .24, .12, 2, .25); m.node_tree.nodes["Principled BSDF"].inputs["Coat Weight"].default_value = .12; return mesh(V, F, m, True)

# ── 机位和灯 ──
W, TOP, BOT = 4.6, 4.05, -.55
@contextmanager
def hero():
    b = have(); yield; HERO.update(o.name for o in bpy.data.objects if o not in b)
def front(o): MASK.add(o.name); return o  # 挡在生物前面的景：抠图时在这里挖洞
def foam(o): HERO.add(o.name); return o  # 贴着生物的浪花：跟生物一起抠，单独摆出来（结算页）才不会缺一块
def world(key="#fff0da", fill="#cfe0f6", rim="#fff4e0", amb="#dbe4f0", e=1.0, side=-1, ambk=.5, rimk=1.0, samples=48, exposure=-.12, up=.10):
    """搭好镜头和三盏灯。side 是主灯在哪边"""
    HERO.clear(); MASK.clear(); X = int(920 * Q); scene(X, X, 5, (0, 0, 1.4), samples=int(os.environ.get("SAMP", samples)), alpha=False, exposure=exposure); s = bpy.context.scene; s.cycles.max_bounces = 7; s.cycles.transparent_max_bounces = 12; s.cycles_curves.shape = "RIBBONS" if hasattr(s, "cycles_curves") else None; s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("TH", 1))
    c = s.camera; f = .40; d = W / 2 / math.tan(f / 2); z = (TOP + BOT) / 2; c.data.type = "PERSP"; c.data.sensor_fit = "VERTICAL"; c.data.angle = f; p = Vector((0, -d * math.cos(up), z + d * math.sin(up))); c.location = p; c.rotation_euler = (Vector((0, 0, z)) - p).to_track_quat("-Z", "Y").to_euler(); c.data.dof.use_dof = True; c.data.dof.focus_distance = d - .3; c.data.dof.aperture_fstop = .30; w = s.world.node_tree.nodes["Background"]; w.inputs[0].default_value = (*lin(amb), 1); w.inputs[1].default_value = ambk
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    def area(p, s, e, col, to=(0, 0, 1.6)): d = bpy.data.lights.new("a", "AREA"); d.energy = e; d.size = s; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = p; o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    area((side * 3.9, -4.6, 6.6), 1.4, 1050 * e, key); area((-side * 5, -4.6, 2.2), 4, 210 * e, fill); area((-side * 3.2, 3.0, 4.8), 1.3, 620 * e * rimk, rim); area((side * 3.6, 3.2, 3.6), 1.3, 260 * e * rimk, rim)
def render(path):
    """两张：背景（只留影子）和单独抠出来的生物"""
    s = bpy.context.scene; O = [o for o in bpy.data.objects if o.type in ("MESH", "CURVE", "CURVES")]
    def shot(name, alpha): s.render.film_transparent = alpha; s.render.image_settings.color_mode = "RGBA" if alpha else "RGB"; s.render.filepath = path + name; bpy.ops.render.render(write_still=True)
    if os.environ.get("ONE"): shot(".png", False); return
    for o in O: o.visible_camera = o.name not in HERO
    n = s.cycles.samples; s.cycles.samples = max(16, int(n * .7)); shot("-bg.png", False); s.cycles.samples = n
    for o in O: o.visible_camera = o.name in HERO or o.name in MASK; o.is_holdout = o.name in MASK
    shot("-fg.png", True)

def lit(name, col, k=.9):
    """自己带一点亮的颜色：火、熔岩、灯"""
    m = mat(name, col, .5); p = m.node_tree.nodes["Principled BSDF"]; p.inputs["Emission Color"].default_value = (*lin(col), 1); p.inputs["Emission Strength"].default_value = k; return m
def lamp(c, e, col, r=.2): d = bpy.data.lights.new("f", "POINT"); d.energy = e; d.color = lin(col); d.shadow_soft_size = r; o = put(bpy.data.objects.new("f", d)); o.location = c; return o
def flame(c, h, w=.2, cols=("#d9430c", "#ee7d0c", "#ffbe1a"), k=.35, n=5, seed=1):
    """一蓬火：几片叠在一起的火舌"""
    rn = np.random.default_rng(seed)
    for j, col in enumerate(cols):
        q = 1 - j * .27
        for i in range(n): a = rn.uniform(-1, 1); x = a * w * q; H = h * q * (1 - .5 * abs(a)) * rn.uniform(.75, 1.1); b = rn.uniform(-.25, .25) * h; spike([(c[0] + x, c[1] - j * .05, c[2] - .03), (c[0] + x * 1.25, c[1] - j * .05, c[2] + H * .35), (c[0] + x * .8 + b * .5, c[1] - j * .05, c[2] + H * .7), (c[0] + x * .5 + b, c[1] - j * .05, c[2] + H)], w * .55 * q, m=lit("fl%d" % j, col, k), n=8, taper=.8)
def chain(P, r=.07, m=None):
    P = spline(P, 12); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = int(d[-1] / (r * 1.45))
    for i in range(n): t = (i + .5) / n * d[-1]; q = np.array([np.interp(t, d, P[:, k]) for k in range(3)]); e = np.array([np.interp(t + .02, d, P[:, k]) for k in range(3)]) - q; o = torus(*q, r, r * .27, m or steel(), s=(1.35, .8, 1)); o.rotation_mode = "QUATERNION"; o.rotation_quaternion = Vector(e).to_track_quat("X", "Z") @ Euler((pi / 2 * (i % 2) + .3, 0, 0)).to_quaternion()
def cloak(rows, col, thick=.03, m=None, a0=-pi, a1=pi, lining=None):
    """衣服：rows=[(中心x, 中心y, 高, 半宽, 半深)…] 从上往下一圈圈放样"""
    n = 64; V, F = [], []; R = spline([list(r[:3]) + [r[3]] for r in rows], 6); D = spline([(r[4], 0, 0, 0) for r in rows], 6)[:, 0]; N = n + 1
    for j, (x, y, z, w) in enumerate(R):
        for i in range(N): a = a0 + (a1 - a0) * i / n; q = 1 + .05 * math.sin(a * 9) * (j / len(R)) ** 1.5; V.append((x + math.sin(a) * w * q, y - math.cos(a) * D[j] * q, z))
    F = [(j * N + i, (j + 1) * N + i, (j + 1) * N + i + 1, j * N + i + 1) for j in range(len(R) - 1) for i in range(n)]; o = mesh(V, F, m or cloth(col), True); s = o.modifiers.new("t", "SOLIDIFY"); s.thickness = thick; return o
def leaves(L, col="#2f8a4a", seed=1, notch=0, w=.3, y=1.4, k=2.6):
    """两边探进来的大叶子。L: [(x, z, 朝向角, 长度倍数)…]"""
    rn = np.random.default_rng(seed)
    for x, z, a, q in L: leaf((x, y + rn.uniform(-.3, .5), z), k * q, w * k * q * .45, mix(col, "#0f3a2a" if rn.random() < .5 else "#a9d05a", rn.uniform(0, .3)), (rn.uniform(-.3, 0), a, rn.uniform(-.5, .5)), .35, notch)
