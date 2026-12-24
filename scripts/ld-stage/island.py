"""小岛的地面、沙滩和近海：python3 island.py 输出目录 [每单位像素]。边缘另外渐隐，接到网页的海面上"""
import sys; from ldkit import *
out = sys.argv[1]; PX = int(sys.argv[2]) if len(sys.argv) > 2 else 100; W, H = 15.2, 13.2
R = np.random.default_rng(8)
def noise(n, s, seed):
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((n, n))); q = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None] ** 2; a = np.real(np.fft.ifft2(f * np.exp(-q * s * s * 20))); return a / a.std()
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def ground(n, L):
    ax = np.linspace(-L, L, n); x, y = np.meshgrid(ax, ax); k = n / (2 * L)
    A, B, C, D = noise(n, 1.5 * k, 1), noise(n, .5 * k, 2), noise(n, .13 * k, 3), noise(n, .05 * k, 4)
    # 整座岛是个大六边形（尖朝上下），离岸多远
    X, Y = abs(x), abs(y); big = np.maximum(X, X / 2 + Y * S3 / 2); d = 6.35 + .2 * A + .1 * B - big * 1.0
    e, q, r = hexdist(x, y); inside = (abs(q) <= 3) & (abs(r) <= 3) & (abs(q + r) <= 3)
    z = np.where(d > 0, .34 * smooth(0, .8, d), .5 * d) + .012 * B; grass = smooth(.62, .98, d + .1 * C) 
    c = lambda h: np.array(lin(h)); col = np.zeros((n, n, 3))
    def lay(h, a): nonlocal col; col = col * (1 - a[..., None]) + c(h) * a[..., None]
    lay("#e9cf97", np.ones_like(d)); lay("#d9b676", np.clip(.35 + .3 * C, 0, .7)); lay("#c9a469", smooth(.22, .02, abs(d - .02)) * .7)
    lay("#6f9a3c", grass); lay("#4f7f30", grass * np.clip(.35 + .35 * B, 0, .8)); lay("#8fb24a", grass * np.clip(.2 * C, 0, .5))
    path = np.where(inside, smooth(.13, .05, e + .03 * C), 0) * grass; lay("#d8b87c", path * .95); lay("#b98f56", path * np.clip(.3 * D, 0, .5))
    z = z - path * .03 + grass * (.02 * C + .012 * D) * (1 - path)
    sea = smooth(.03, -.03, d); depth = np.clip(-d, 0, 9)
    s = np.zeros_like(col); s[:] = c("#8fd6c3"); 
    for h, a, b in (("#4fb9ad", .1, .55), ("#23919a", .45, 1.2), ("#13707f", 1.1, 2.3)): t = smooth(a, b, depth + .12 * B)[..., None]; s = s * (1 - t) + c(h) * t
    reef = np.clip(noise(n, .35 * k, 9) - 1.0, 0, 1) * smooth(.3, .7, depth) * smooth(1.7, 1.0, depth); s = s * (1 - .5 * reef[..., None]) + c("#1f6f74") * .5 * reef[..., None]
    foam = np.maximum(smooth(.055, .0, abs(depth - .05 - .03 * C)), .75 * smooth(.035, .0, abs(depth - .3 - .06 * B)) * (C > -.4)) ; s = s * (1 - foam[..., None]) + c("#f6fbf2") * foam[..., None]
    col = col * (1 - sea[..., None]) + s * sea[..., None]; z = np.where(d < 0, -.02 + .012 * C + .02 * B, z)
    V = np.stack([x, y, z], -1).reshape(-1, 3); i = np.arange(n * n).reshape(n, n); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new("g"); me.vertices.add(len(V)); me.vertices.foreach_set("co", V.ravel()); me.loops.add(F.size); me.loops.foreach_set("vertex_index", F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set("loop_start", np.arange(0, F.size, 4)); me.polygons.foreach_set("use_smooth", np.ones(len(F), bool)); me.update()
    a = me.color_attributes.new("c", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.concatenate([col.reshape(-1, 3), sea.reshape(-1, 1)], 1).ravel())
    m = bpy.data.materials.new("g"); m.use_nodes = True; N, Lk = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; v = N.new("ShaderNodeVertexColor"); v.layer_name = "c"; Lk.new(v.outputs[0], p.inputs["Base Color"]); r_ = N.new("ShaderNodeMapRange"); r_.inputs[3].default_value = .95; r_.inputs[4].default_value = .22; Lk.new(v.outputs[1], r_.inputs[0]); Lk.new(r_.outputs[0], p.inputs["Roughness"]); bump(m, 14, .25); me.materials.append(m); put(bpy.data.objects.new("g", me)); return d, x, y
kit.stage(int(W * PX), int(H * PX), W, (0, 0, 0), False, 32); d, x, y = ground(900, 9.2)
# 岸边的石头、棕榈、灌木、草丛；都在格子外面
def edge(a, off): 
    """从中心往 a 方向，岸线里面 off 处"""
    lo, hi = 3, 8
    for _ in range(20):
        m = (lo + hi) / 2; X, Y = abs(math.cos(a) * m), abs(math.sin(a) * m); j = np.unravel_index(np.argmin((x[0] - math.cos(a) * m) ** 2), (900,))[0]; i = np.argmin((y[:, 0] - math.sin(a) * m) ** 2); lo, hi = (m, hi) if d[i, j] > off else (lo, m)
    return math.cos(a) * lo, math.sin(a) * lo
free = lambda X, Y, k=.02: not (lambda e, q, r: e > k and max(abs(q), abs(r), abs(q + r)) <= 3)(*[float(v) for v in hexdist(np.array(X), np.array(Y))])
for i in range(170):
    a = rnd.uniform(0, 6.283); off = rnd.uniform(.05, 1.3); X, Y = edge(a, off)
    if not free(X, Y, -.12): continue
    g = rnd.random()
    if off > .75: kit.bush(X, Y, rnd.uniform(1.2, 2.2), rnd.choice(["#4f8a30", "#3f7a2c", "#6a9a3a"]))
    elif off > .4 and g < .5: [rod((X, Y, .2), (X + rnd.uniform(-.12, .12), Y + rnd.uniform(-.06, .12), .2 + rnd.uniform(.14, .26)), .012, paint(rnd.choice(["#8fae4a", "#b7b45a", "#6f9a3c"]), .9), 5) for _ in range(9)]
    elif g < .42: q = rnd.uniform(.07, .2); ball(X, Y, .1, q, paint(rnd.choice(["#a59c8a", "#b9ae98", "#8d877b"]), .9, .12, 9, .4), (1.2, 1, .8), 2, .12)
for a in (.55, 1.25, 2.0, 2.72, 3.5, 4.35, 5.05, 5.85): X, Y = edge(a, .55); palm(X, Y, rnd.uniform(1.5, 1.9), math.copysign(.35, math.cos(a)))
shoot(f"{out}/island.png")
kit.stage(1024, 1024, 5.2, (0, 0, 0), False, 32)
n = 420; ax = np.linspace(-3.6, 3.6, n); X, Y = np.meshgrid(ax, ax); k = n / 7.2; B = noise(n, .5 * k, 2); C = noise(n, .13 * k, 3)
m = mat("deep", "#13707f", .22); bump(m, 14, .25); V = np.stack([X, Y, .012 * C + .02 * B], -1).reshape(-1, 3); i = np.arange(n * n).reshape(n, n); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); mesh(V.tolist(), F.tolist(), m, True); shoot(f"{out}/sea.png")
