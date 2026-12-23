"""骷髅王的海图桌、克拉肯触手、白鲸（透明底）：python props.py <table-p|table-w|tentacle|whale> <输出.png> <倍率>"""
import bpy, math, sys, os, tempfile, numpy as np
from mathutils import Vector, noise
from PIL import Image, ImageDraw, ImageFilter
what, out, q = sys.argv[1], sys.argv[2], float(sys.argv[3])
W, H = {'table-p': (960, 800), 'table-w': (1900, 760), 'tentacle': (1700, 300), 'whale': (1200, 760)}[what]
def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.samples = 72 if q == 1 else 24; s.cycles.use_denoising = True; s.render.film_transparent = True
s.render.resolution_x, s.render.resolution_y = int(W * q), int(H * q); s.render.image_settings.color_mode = 'RGBA'
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .4
wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.10, .26, .30, 1); bg.inputs[1].default_value = .7
def mat(name, c, rough=.5, metal=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def noisy(m, stretch, cols, scale, bump, dist=.02):
    n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']; tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 8; l.new(tc.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], no.inputs['Vector'])
    cr = n.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .34, .68; e[0].color, e[1].color = (*lin(cols[0]), 1), (*lin(cols[1]), 1); l.new(no.outputs[0], cr.inputs[0]); l.new(cr.outputs[0], p.inputs['Base Color'])
    b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = dist; l.new(no.outputs[0], b.inputs['Height']); l.new(b.outputs[0], p.inputs['Normal']); return m
def mesh(V, F, m, smooth=True):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in V], [], F); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
def box(loc, dim, m, bevel=.02, rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot)); o = bpy.context.object; o.scale = dim; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * 6); return o
def lathe(pr, loc, m, seg=40, rot=(0, 0, 0)):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); n = len(pr); o = mesh([(p[0] * math.cos(t), p[0] * math.sin(t), p[1]) for p in pr for t in a], [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)], m); o.location = loc; o.rotation_euler = rot; return o
def light(kind, loc, to, e, c, size):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
def ortho(loc, to, scale):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = scale; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o; o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
gold = mat('gold', '#e0a348', .26, 1)

def chart(w, h):
    """海图：岸线、罗经线、航线、罗盘花，都是现画的"""
    r = np.random.RandomState(5); im = Image.new('RGB', (w, h), '#c9a970'); d = ImageDraw.Draw(im, 'RGBA'); ink = (96, 56, 24)
    c = (w * .5, h * .5)
    for k in range(32):
        a = k * math.pi / 16; d.line([c, (c[0] + 3000 * math.cos(a), c[1] + 3000 * math.sin(a))], fill=(*ink, 60 if k % 2 else 95), width=2)
    for px, py in ((.16, .2), (.86, .78)):
        for k in range(16): a = k * math.pi / 8; d.line([(w * px, h * py), (w * px + 3000 * math.cos(a), h * py + 3000 * math.sin(a))], fill=(*ink, 34), width=2)
    def isle(x, y, rr, seed):
        g = np.random.RandomState(seed); ph = g.uniform(0, 6.28, 7); a = np.linspace(0, 6.283, 240); rad = rr * (1 + sum(.26 / (i + 1) ** .8 * np.sin((i + 2) * a + ph[i]) for i in range(7)) * .7)
        for e, al in ((26, 40), (17, 70), (9, 110)): d.line([(x + (v + e) * math.cos(t) * 1.3, y + (v + e) * math.sin(t)) for v, t in zip(rad, a)], fill=(*ink, al), width=2)
        pts = [(x + v * math.cos(t) * 1.3, y + v * math.sin(t)) for v, t in zip(rad, a)]; d.polygon(pts, fill=(150, 128, 66, 150)); d.line(pts + pts[:1], fill=(*ink, 230), width=5)
        for _ in range(int(rr / 12)):
            mx, my = x + g.uniform(-.7, .7) * rr, y + g.uniform(-.45, .45) * rr; z = g.uniform(12, 24); d.line([(mx - z, my + z * .6), (mx, my - z), (mx + z, my + z * .6)], fill=(*ink, 210), width=4); d.line([(mx, my - z), (mx + z * .3, my + z * .5)], fill=(*ink, 130), width=3)
    n = 6 if w > 2 * h else 4
    spots = [(.07, .82, 105), (.93, .16, 120), (.25, .12, 60), (.72, .9, 80), (.36, .92, 55), (.62, .08, 48)][:n + 1]
    for i, (x, y, z) in enumerate(spots): isle(w * x, h * y, z, i + 3)
    route = [(w * (.09 + .82 * t), h * (.76 - .55 * t + .1 * math.sin(t * 9))) for t in np.linspace(0, 1, 60)]
    for i in range(0, 58, 2): d.line([route[i], route[i + 1]], fill=(150, 30, 24, 190), width=7)
    x, y = route[-1]; [d.line([(x - 22, y - 22 * k), (x + 22, y + 22 * k)], fill=(150, 30, 24, 230), width=10) for k in (-1, 1)]
    R0 = h * .27
    for rr, wd_ in ((R0, 5), (R0 * .93, 2), (R0 * .62, 4), (R0 * .22, 4)): d.ellipse([c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr], outline=(*ink, 170), width=wd_)
    for k in range(64): a = k * math.pi / 32; d.line([(c[0] + R0 * .93 * math.cos(a), c[1] + R0 * .93 * math.sin(a)), (c[0] + R0 * math.cos(a), c[1] + R0 * math.sin(a))], fill=(*ink, 170), width=3)
    for k in list(range(1, 16, 2)) + list(range(2, 16, 4)) + list(range(0, 16, 4)):
        a = k * math.pi / 8 - math.pi / 2; L = R0 * (1.16 if k % 4 == 0 else .9 if k % 2 == 0 else .6); b = R0 * .15
        tip = (c[0] + L * math.cos(a), c[1] + L * math.sin(a))
        for sd, f in ((-1, (92, 52, 22, 185)), (1, (226, 200, 146, 215))): m_ = (c[0] + b * math.cos(a + sd * math.pi / 8), c[1] + b * math.sin(a + sd * math.pi / 8)); d.polygon([c, tip, m_], fill=f, outline=(*ink, 220))
    for b in (26, 40): d.rectangle([b, b, w - b, h - b], outline=(*ink, 200), width=4)
    for k in range(0, int((w - 80) / 40)):
        if k % 2: d.rectangle([40 + k * 40, 28, 80 + k * 40, 39], fill=(*ink, 190)); d.rectangle([40 + k * 40, h - 39, 80 + k * 40, h - 28], fill=(*ink, 190))
    a = np.asarray(im).astype(np.float32)
    def blotch(n, z): return np.asarray(Image.fromarray((r.rand(max(2, h // n), max(2, w // n)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(z)), np.float32) / 255 - .5
    a *= (1 + .34 * blotch(240, 6) + .2 * blotch(60, 2) + .1 * blotch(8, 0))[..., None]
    yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - xx), np.minimum(yy, h - yy)); a *= (.62 + .38 * np.clip(e / 150, 0, 1) ** .6)[..., None] * np.array([1, .985, .95])
    p = os.path.join(tempfile.gettempdir(), f'sk-chart-{w}.png'); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p); return p

def table(a, b):
    """a、b 是桌面半宽和半深"""
    wood = noisy(mat('wood', '#5a2e17', .42, Coat_Weight=.25, Coat_Roughness=.25), (.5, 6, 6), ('#32160b', '#7d4323'), 1.8, .25); edge = noisy(mat('edge', '#6b3518', .36, Coat_Weight=.4), (.6, 5, 5), ('#441d0e', '#94522a'), 2, .2)
    n = max(5, round(2 * b / .8))
    for i in range(n): w = 2 * b / n; box((0, -b + w * (i + .5), 0), (2 * a, w - .02, .24), wood, .015)
    for sy in (-1, 1): box((0, sy * (b + .02), .05), (2 * a + .4, .34, .44), edge, .07)
    for sx in (-1, 1): box((sx * (a + .02), 0, .05), (.34, 2 * b + .1, .43), edge, .07)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * (a + .02), sy * (b + .02); box((cx, cy, .06), (.5, .5, .48), gold, .06); box((cx - sx * .42, cy, .06), (.5, .39, .47), gold, .04); box((cx, cy - sy * .42, .06), (.39, .5, .47), gold, .04)
            for dx, dy in ((0, 0), (-sx * .52, 0), (0, -sy * .52)): lathe([(0, .07), (.05, .06), (.08, .02), (.085, 0)], (cx + dx, cy + dy, .3), gold, 20)
    # 羊皮海图：四边微微卷起
    pw, ph = a - .28, b - .26; nx, ny = 160, 100; img = bpy.data.images.load(chart(int(1000 * pw / ph) if pw > ph else 1000, 1000))
    par = mat('par', '#ffffff', .85); nt = par.node_tree; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img; nt.links.new(tx.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    r = np.random.RandomState(2); V = []; ph_ = r.uniform(0, 6.28, 8)
    for j in range(ny):
        for i in range(nx):
            u, v = i / (nx - 1) * 2 - 1, j / (ny - 1) * 2 - 1; rag = .018 * noise.noise(Vector((u * 14, v * 14, 0))) + .012 * noise.noise(Vector((u * 40, v * 40, 3)))
            z = .13 + .012 * noise.noise(Vector((u * 5, v * 4, 1))) + .10 * max(0, abs(u) - .93) / .07 * (.6 + .4 * math.sin(v * 5 + ph_[0])) ** 2 + .08 * max(0, abs(v) - .92) / .08 * (.5 + .5 * math.sin(u * 7 + ph_[1])) ** 2
            V.append((u * (pw + rag), v * (ph + rag), z))
    o = mesh(V, [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)], par)
    uv = o.data.uv_layers.new(); [setattr(uv.data[k], 'uv', ((l.vertex_index % nx) / (nx - 1), (l.vertex_index // nx) / (ny - 1))) for k, l in enumerate(o.data.loops)]
    # 桌角小摆件：罗盘、金币
    x, y = -a + .42, b - .4
    lathe([(0, 0), (.36, 0), (.4, .05), (.4, .16), (.35, .19), (.33, .15), (0, .15)], (x, y, .15), gold, 48); lathe([(0, .155), (.33, .155)], (x, y, .15), mat('dial', '#efe0ba', .5), 48)
    for k, c in ((0, '#a81c1c'), (1, '#1d2b38')): t = .7 + k * math.pi; mesh([(x + .28 * math.cos(t), y + .28 * math.sin(t), .33), (x + .05 * math.cos(t + 1.57), y + .05 * math.sin(t + 1.57), .33), (x + .05 * math.cos(t - 1.57), y + .05 * math.sin(t - 1.57), .33)], [(0, 1, 2)], mat('n', c, .4), False)
    for k in range(11): t, d = r.uniform(0, 6.28), r.uniform(0, .36); lathe([(0, 0), (.11, 0), (.12, .01), (.11, .028), (.085, .02), (0, .02)], (a - .45 + d * math.cos(t), -b + .42 + d * math.sin(t) * .8, .15 + .028 * (k % 4)), gold, 28, (r.uniform(-.15, .15), r.uniform(-.15, .15), 0))
    light('AREA', (-a * .7, b + 2.4, 4.6), (0, 0, 0), 330 * a / 3.6, (1, .66, .34), 1.2); light('AREA', (a * .8, b + 2.0, 4.6), (0, 0, 0), 260 * a / 3.6, (1, .66, .34), 1.2); light('AREA', (0, -3, 7), (0, 0, 0), 190 * a / 3.6, (.7, .85, 1), 5)
    ortho((0, -3.2, 10), (0, -.04, 0), max(2 * a + .55, (2 * b + .6) * W / H))

def tentacle():
    L = 17.0; n, m = 420, 40; V = []; rad = lambda t: 1.12 * (1 - t) ** .8 * (1 - .12 * t) + .06
    skin = noisy(mat('skin', '#7a1f6e', .3, Coat_Weight=.7, Coat_Roughness=.12, Subsurface_Weight=.12), (1, 1, 1), ('#4d0f52', '#b03a94'), 2.6, .3, .05)
    for i in range(n):
        t = i / (n - 1); r = rad(t)
        for j in range(m):
            a = 2 * math.pi * j / m; k = 1 + .035 * math.sin(t * 150) * (1 - t) + .05 * noise.noise(Vector((t * 30, math.cos(a) * 2, math.sin(a) * 2)))
            V.append((-L / 2 + L * t, r * k * math.cos(a), r * k * math.sin(a) * .92))
    mesh(V, [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)], skin)
    pale = mat('pale', '#f0a890', .35, Coat_Weight=.5, Subsurface_Weight=.2); hole = mat('hole', '#8c2f55', .4)
    t = .015
    while t < .97:
        r = rad(t); q_ = max(.03, r * .34); x = -L / 2 + L * t
        for a, k in ((-1.02, 1), (-.42 - math.pi / 2 * .72, .86)):  # 两排吸盘，靠下边、朝镜头
            d = Vector((0, math.cos(a) * -1 if False else -abs(math.cos(a)) if k == 1 else -abs(math.sin(a)) * 1.0, math.sin(-a) if k == 1 else .34)).normalized(); c = Vector((x + (q_ * .9 if k < 1 else 0), 0, 0)) + d * r * .93
            e = d.to_track_quat('Z', 'Y').to_euler(); z = q_ * k; lathe([(z * .5, -.05), (z * 1.0, 0), (z * 1.05, z * .2), (z * .85, z * .36), (z * .6, z * .28), (z * .42, z * .02)], c, pale, 24, e); lathe([(0, z * .02), (z * .45, z * .05)], c, hole, 20, e)
        t += q_ * 2.25 / L
    light('AREA', (-4, 6, 7), (0, 0, 0), 900, (.55, 1, .9), 5); light('AREA', (3, -7, 6), (0, 0, 0), 520, (1, .62, .36), 4); light('AREA', (0, 1, 9), (0, 0, 0), 260, (1, 1, 1), 8)
    ortho((0, 0, 20), (0, 0, 0), L * 1.0)

def whale():
    white = noisy(mat('wh', '#dfe9ea', .34, Coat_Weight=.5, Coat_Roughness=.15, Subsurface_Weight=.15), (1, 2, 2), ('#b3c8d0', '#f4f7f3'), 1.6, .12, .05)
    n, m = 260, 420; V = []; tp = np.array([0, .06, .16, .3, .45, .6, .74, .86, .94, .985, 1.0])
    top = np.array([.14, .2, .42, .8, 1.12, 1.24, 1.16, .92, .62, .3, .02]); bot = np.array([.14, .19, .38, .78, 1.2, 1.5, 1.5, 1.22, .8, .4, .02]); wid = np.array([.1, .15, .36, .75, 1.12, 1.3, 1.24, .98, .68, .34, .02])
    sm = lambda t, a: float(np.interp(t, tp, np.convolve(np.r_[a[0], a, a[-1]], [.12, .76, .12], 'valid')))
    ts = np.linspace(0, 1, n); mid = lambda t: (-5.4 + 10.8 * t, 1.25 * math.sin((t - .1) * 2.5) - .9 + (.9 * (1 - t / .2) ** 2 if t < .2 else 0))
    A = [np.convolve(np.pad([sm(t, x) for t in ts], 12, 'edge'), np.ones(25) / 25, 'valid') for x in (top, bot, wid)]
    for i, t in enumerate(ts):
        x, z = mid(t); x2, z2 = mid(t + .004); d = Vector((x2 - x, 0, z2 - z)).normalized(); up = Vector((-d.z, 0, d.x)); k = min(1, (1 - t) / .03) ** .5
        for j in range(m):
            a = 2 * math.pi * j / m; c, si = math.cos(a), math.sin(a); r = 1.0
            if si < -.15 and t > .38: r -= .07 * (.5 + .5 * math.cos(a * 50)) ** 2 * min(1, (t - .38) / .08) * min(1, (-.15 - si) / .2)
            V.append(Vector((x, 0, z)) + up * ((A[0][i] if si > 0 else A[1][i]) * si * r * k) + Vector((0, A[2][i] * c * r * k, 0)))
    mesh(V, [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)], white)
    def fin(pts, th, tilt):  # 轮廓填成有厚度的鳍
        c = bpy.data.curves.new('f', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = th; c.bevel_depth = th * 1.6; c.bevel_resolution = 4; sp = c.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1); sp.use_cyclic_u = True
        for a, b in zip(sp.bezier_points, pts): a.co = (*b, 0); a.handle_left_type = a.handle_right_type = 'AUTO'
        o = bpy.data.objects.new('f', c); c.materials.append(white); bpy.context.collection.objects.link(o); o.location, o.rotation_euler = tilt; return o
    fin([(0, .25), (-1.0, -.1), (-2.3, -1.0), (-3.5, -2.5), (-3.45, -2.62), (-2.0, -1.7), (-.6, -.85), (.45, -.3)], .03, ((1.7, -1.25, -1.0), (math.radians(62), 0, .1)))
    fin([(0, .25), (-1.0, -.1), (-2.0, -1.0), (-2.8, -2.0), (-2.7, -2.08), (-1.4, -1.35), (-.4, -.7), (.45, -.3)], .03, ((2.3, 1.2, -.6), (math.radians(118), 0, .1)))
    fin([(.6, 0), (.15, .35), (-.5, 1.5), (-1.35, 2.5), (-1.45, 2.45), (-1.2, 1.2), (-.85, .1), (-1.2, -1.2), (-1.45, -2.45), (-1.35, -2.5), (-.5, -1.5), (.15, -.35)], .03, ((-5.2, 0, -.28), (math.radians(58), math.radians(-18), math.radians(-12))))
    fin([(.7, -.1), (0, .28), (-.8, .5), (-.62, -.1)], .05, ((-1.7, 0, .5), (math.radians(90), math.radians(-12), 0)))
    dark = mat('eye', '#0b1418', .08, Coat_Weight=1)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.1, location=(3.25, -1.08, .02)); bpy.context.object.data.materials.append(dark)
    c = bpy.data.curves.new('mouth', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .03; sp = c.splines.new('POLY'); pts = []
    for u in np.linspace(0, 1, 30): t = .985 - .26 * u; x, z = mid(t); w_ = float(np.interp(t, ts, A[2])); pts.append((x, -w_ * .985 * math.cos(.12 + .1 * u) - .01, z - .12 - .3 * u + .35 * u * u))
    sp.points.add(len(pts) - 1); [setattr(a, 'co', (*b, 1)) for a, b in zip(sp.points, pts)]; o = bpy.data.objects.new('mo', c); c.materials.append(mat('line', '#5a7480', .6)); bpy.context.collection.objects.link(o)
    light('AREA', (-4, -5, 9), (0, 0, 0), 1700, (.8, 1, .97), 3); light('AREA', (7, -6, -3), (0, 0, 0), 520, (1, .66, .4), 3); light('AREA', (0, 7, 2), (0, 0, 0), 500, (.3, .9, .85), 5); light('AREA', (0, -10, 2), (0, 0, 0), 110, (.8, .9, 1), 8)
    ortho((0, -20, 3.5), (-.65, 0, -.3), 13.6)

{'table-p': lambda: table(4.3, 3.5), 'table-w': lambda: table(9.2, 3.35), 'tentacle': tentacle, 'whale': whale}[what]()
s.render.filepath = out; bpy.ops.render.render(write_still=True)
