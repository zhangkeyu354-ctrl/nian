"""大眼睛：眼白、画出来的虹膜、两点高光和眼皮。整副牌的主角。"""
from clay import *
def iris_mat(a, b):
    k = ("iris", a, b)
    if k in mats: return mats[k]
    m = tinted(.07, 1, 0).copy(); m.name = "iris"; mats[k] = m; return m
def lid_mat(c):
    """眼皮和身体是同一种软陶"""
    k = ("lid", c)
    if k in mats: return mats[k]
    m = skin(.36, .3, .12).copy(); p = m.node_tree.nodes["Principled BSDF"].inputs["Base Color"]; m.node_tree.links.remove(p.links[0]); p.default_value = (*lin(c), 1); mats[k] = m; return m
def eye(p, r, a="#ffb02e", b="#e8590c", gaze=(0, 0), open_=1.0, low=0.0, tilt=0.0, lid="#ffffff", big=.87, pupil=.56, white="#ffffff", face=(0, 0), slit=1.0, rim=None, shine=1.0):
    """p 圆心，r 半径。big 虹膜占多大，pupil 瞳孔占虹膜多大，open_ 上眼皮，low 下眼皮，tilt 正是凶、负是委屈，face 眼睛朝向（左右、上下）"""
    before = have(); s = 1 if p[0] > 0 else -1; ball((0, 0, 0), r, mat(white, .16, 0, .8), n=64)
    if rim: ring((0, 0, 0), r * .985, r * .055, mat(rim, .4, 0, .3), (pi / 2, 0, 0))
    # 虹膜画在比眼球略大的一块球冠上
    n, k = 96, 40; am = math.asin(min(.98, big)); th = np.linspace(0, am, k)[:, None]; ph = np.linspace(0, 2 * pi, n, endpoint=False)[None]; R = r * 1.012; G = np.stack([R * np.sin(th) * np.cos(ph), -R * np.cos(th) * np.ones_like(ph), R * np.sin(th) * np.sin(ph)], -1)
    o = mesh(*grid(G), iris_mat(a, b)); u = np.sin(th) / math.sin(am); ca, cb = np.array(lin(a)), np.array(lin(b)); t = np.clip((u - pupil) / (1 - pupil), 0, 1); low_ = .5 - .5 * np.sin(ph)
    C = ca * (.45 + .9 * low_[..., None] ** 1.3) * (1 - .55 * t[..., None] ** 3) + cb * t[..., None] ** 1.6 * .55; ray = .5 + .5 * np.sin(ph * 26 + 2 * np.sin(ph * 5)); C = C * (1 - .16 * (ray * np.sin(t * pi))[..., None]); C = np.clip(C, 0, 1); edge = np.clip((u - .93) / .05, 0, 1)[..., None] * np.ones_like(ph)[..., None]; C = C * (1 - edge) + cb * .22 * edge
    q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); q.data.foreach_set("color", np.c_[C.reshape(-1, 3), np.ones(n * k)].astype(np.float32).ravel())
    am2 = math.asin(min(.97, big * pupil)); th = np.linspace(0, am2, 24)[:, None]; R = r * 1.022; G = np.stack([R * np.sin(th) * np.cos(ph) * slit, -R * np.cos(th) * np.ones_like(ph), R * np.sin(th) * np.sin(ph)], -1); mesh(*grid(G), mat("#07060c", .05, 0, 1))
    g = (gaze[0] * .5, gaze[1] * .5); new = [o for o in bpy.data.objects if o not in before and o.name.split(".")[0] == "x"][(2 if rim else 1):]; M = Euler((-g[1], 0, g[0])).to_matrix().to_4x4()
    for x in new: x.matrix_world = M @ x.matrix_world
    W = mat("#ffffff", .2, 0, 0, 0, 0, 1.5 * shine); edge_ = -.75 + open_ * 1.75; d = Vector((-.36, -1, .42)).normalized() * r * 1.03; edge_ > .7 and ball(d, r * .19, W, (1.15, .35, 1), (0, .5, -.3)); d = Vector((.34, -1, -.36)).normalized() * r * 1.03; edge_ > -.2 and ball(d, r * .085, W, (1, .35, 1)); d = Vector((-.02, -1, .6)).normalized() * r * 1.03; edge_ > .85 and ball(d, r * .06, W, (1, .4, 1))
    def shell(a0, a1, R_):
        t = np.linspace(a0, a1, 30)[:, None]; f = np.linspace(0, pi, 48)[None]; P = np.stack([R_ * np.cos(f) * np.ones_like(t), -R_ * np.sin(f) * np.cos(t), R_ * np.sin(f) * np.sin(t)], -1); o = mesh(*grid(P, False), lid_mat(lid)); q = o.modifiers.new("s", "SOLIDIFY"); q.thickness = r * .1; q.offset = 1; b = o.modifiers.new("b", "BEVEL"); b.width = r * .03; b.segments = 3; return o
    if open_ < 1: put(shell(pi * .8, -.75 + open_ * 1.75, r * 1.06), rot=(0, -s * tilt, 0))
    if low > 0: put(shell(-pi * .7, -1.25 + low, r * 1.06), rot=(0, s * tilt * .4, 0))
    group(before, p, (-face[1], 0, face[0])); return before
