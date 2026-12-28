# blender -b --factory-startup -P scene.py -- <输出目录> <采样> <要渲染的名字前缀,逗号分隔>
# 所有立体素材都由这个脚本搭出来：同一台相机（正交，俯角 40°）、同一盏太阳，所以拼在一起光影对得上。
import bpy, math, sys, os, json, random
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; SPP = int(A[1]); WANT = A[2].split(',')
EL = math.radians(40); SI, CO = math.sin(EL), math.cos(EL); S = 1.1; TAU = math.tau
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
P = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try:
        P.compute_device_type = t; P.get_devices(); [setattr(d, 'use', d.type == t) for d in P.devices]; cy.device = 'GPU'; break
    except Exception as e: print(t, e)
cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 6
sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = 0.05
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; bg = next(n for n in W.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.62, .74, 1, 1); bg.inputs[1].default_value = .75
sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = 4.1; sl.angle = .09; sl.color = (1, .87, .68); so = bpy.data.objects.new('sun', sl); so.rotation_euler = Vector((.62, -.42, -1)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('c', cd); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); sc.collection.objects.link(cam); sc.camera = cam; cd.clip_end = 400
def shoot(name, w, h, ppu, sx=0, sy=0, tr=True):  # 画面中心对准屏幕坐标 (sx, sy)，w×h 是世界单位
    d = Vector((0, -CO, SI)); up = Vector((0, SI, CO)); cam.location = d * 100 + Vector((sx, 0, 0)) + up * sy
    sc.render.resolution_x = round(w * ppu); sc.render.resolution_y = round(h * ppu); cd.ortho_scale = max(w, h); sc.render.film_transparent = tr
    sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('OK', name, flush=True)
def hx(h, a=1): h = h.lstrip('#'); f = lambda v: ((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92; return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (a,)
class N:  # 简短的材质节点写法
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.p = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED')
    def n(s, ty, **k):
        o = s.t.nodes.new(ty)
        for a, v in k.items():
            if a.startswith('i_'): o.inputs[a[2:].replace('_', ' ')].default_value = v
            else: setattr(o, a, v)
        return o
    def l(s, a, b): s.t.links.new(a, b)
    def co(s, scale=(1, 1, 1), kind='Object'):
        c = s.n('ShaderNodeTexCoord'); m = s.n('ShaderNodeMapping'); m.inputs['Scale'].default_value = scale; s.l(c.outputs[kind], m.inputs[0]); return m.outputs[0]
    def noise(s, vec, sc_, det=5, rough=.55): o = s.n('ShaderNodeTexNoise'); o.inputs['Scale'].default_value = sc_; o.inputs['Detail'].default_value = det; o.inputs['Roughness'].default_value = rough; s.l(vec, o.inputs['Vector']); return o.outputs[0]
    def ramp(s, f, stops, ip='LINEAR'):
        r = s.n('ShaderNodeValToRGB'); r.color_ramp.interpolation = ip; e = r.color_ramp.elements
        while len(e) < len(stops): e.new(1)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = hx(c) if isinstance(c, str) else c
        s.l(f, r.inputs[0]); return r.outputs[0]
    def bump(s, h, st, dist=.05): b = s.n('ShaderNodeBump'); b.inputs['Strength'].default_value = st; b.inputs['Distance'].default_value = dist; s.l(h, b.inputs['Height']); s.l(b.outputs[0], s.p.inputs['Normal'])
    def mix(s, f, a, b, mode='MIX'):
        m = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode); i = [x for x in m.inputs if x.type == 'RGBA']; fi = m.inputs[0]
        for q, v in ((fi, f), (i[0], a), (i[1], b)):
            if hasattr(v, 'links'): s.l(v, q)
            else: q.default_value = hx(v) if isinstance(v, str) else v
        return next(o for o in m.outputs if o.type == 'RGBA')
    def col(s, c): s.l(c, s.p.inputs['Base Color'])
_mc = {}
def flat(c, rough=.55, coat=0, metal=0):
    k = (c, rough, coat, metal)
    if k not in _mc:
        m = N('f' + c); m.p.inputs['Base Color'].default_value = hx(c); m.p.inputs['Roughness'].default_value = rough; m.p.inputs['Coat Weight'].default_value = coat; m.p.inputs['Coat Roughness'].default_value = .15; m.p.inputs['Metallic'].default_value = metal; _mc[k] = m.m
    return _mc[k]
def lacquer(c, d):  # 上了漆的木头：隔着漆还能看见一点木纹
    m = N('lac' + c); g = m.noise(m.co((1.1, 6, 7)), 2.2, 6, .6); m.col(m.ramp(g, [(.22, d), (.46, c), (.8, c)])); m.bump(g, .07, .02); m.p.inputs['Roughness'].default_value = .36; m.p.inputs['Coat Weight'].default_value = .55; m.p.inputs['Coat Roughness'].default_value = .22; return m.m
def wood(a, b, sc_=(1, 7, 7)):
    m = N('wood' + a); g = m.noise(m.co(sc_), 2.4, 6, .62); m.col(m.ramp(g, [(.32, b), (.6, a)])); m.bump(g, .35, .04); m.p.inputs['Roughness'].default_value = .62; return m.m
def stone(a, b, c, sc_=1.3):
    m = N('st' + a); v = m.co(kind='Object'); inf = m.n('ShaderNodeObjectInfo'); base = m.ramp(m.noise(v, sc_, 8, .62), [(.3, c), (.5, b), (.72, a)]); base = m.mix(m.ramp(inf.outputs['Random'], [(0, '#000000'), (1, '#5a5a5a')]), base, m.mix(1, base, '#e9c08a', 'MULTIPLY')); m.col(base); m.bump(m.noise(v, 7, 8, .65), .4, .05); m.p.inputs['Roughness'].default_value = .85; return m.m
def add(o, mat=None): sc.collection.objects.link(o); (mat and o.data.materials.append(mat)); return o
def mesh(name, v, f, mat, bev=0, seg=3, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.validate(); me.update(); o = add(bpy.data.objects.new(name, me), mat)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .5
    if smooth: [setattr(p, 'use_smooth', True) for p in me.polygons]
    if bev: w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False
    return o
def box(x, y, z, w, d, h, mat, bev=.04, rz=0):
    a, b = w / 2, d / 2; o = mesh('box', [(i * a, j * b, k * h) for k in (0, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, bev); o.location = (x, y, z); o.rotation_euler[2] = rz; return o
def lathe(prof, mat, loc=(0, 0, 0), n=40, sx=1, sy=1):
    v = [(r * math.cos(TAU * i / n) * sx, r * math.sin(TAU * i / n) * sy, z) for r, z in prof for i in range(n)]; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(prof) - 1) for i in range(n)]; f += [tuple(range(n))[::-1], tuple((len(prof) - 1) * n + i for i in range(n))]; o = mesh('la', v, f, mat); o.location = loc; o.data.set_sharp_from_angle(angle=.7); return o
def ball(loc, r, mat, sc_=(1, 1, 1)): bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=r, location=loc); o = bpy.context.object; o.scale = sc_; o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
def curve(pts, ext, bev, mat, name='cv', closed=True, two=True, auto=True, res=8):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D' if two else '3D'; c.resolution_u = res; c.extrude = ext; c.bevel_depth = bev; c.bevel_resolution = 5
    if two: c.fill_mode = 'BOTH'; c.offset = -bev if closed else 0
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = closed
    for b, p in zip(s.bezier_points, pts): b.co = (*p, 0)[:3]; b.handle_left_type = b.handle_right_type = 'AUTO' if auto else 'VECTOR'
    return add(bpy.data.objects.new(name, c), mat)
def tube(pts, r, mat): return curve(pts, 0, r, mat, 'tube', False, False)
def text(t, size, mat, loc, rx=0, ext=.012, sy=1):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = ext; c.offset = .012; o = add(bpy.data.objects.new('t', c), mat); o.location = loc; o.rotation_euler[0] = rx; o.scale[1] = sy; return o
def group(objs, loc=(0, 0, 0), rz=0, s=1):
    e = bpy.data.objects.new('g', None); sc.collection.objects.link(e); bpy.context.view_layer.update()
    for o in objs:
        if not o.parent: o.parent = e
    e.location = loc; e.rotation_euler[2] = rz; e.scale = (s,) * 3; return e
def clear():
    for o in list(sc.objects):
        if o not in (cam, so): bpy.data.objects.remove(o, do_unlink=True)
def catcher(): bpy.ops.mesh.primitive_plane_add(size=60); o = bpy.context.object; o.is_shadow_catcher = True; return o
# ---------- 骆驼：厚木片，驼峰正好卡进上一只的肚子 ----------
BODY = [(-1.0, 0), (-.7, 0), (-.6, .12), (-.52, .38), (-.34, .58), (-.13, .65), (.08, .58), (.26, .38), (.34, .12), (.44, 0), (.72, 0), (.82, .12), (.86, .4), (.98, .5), (1.15, .53), (1.28, .66), (1.36, .85), (1.5, .9), (1.78, .85), (1.91, .96), (1.87, 1.13), (1.66, 1.24), (1.48, 1.4), (1.3, 1.42), (1.17, 1.28), (1.1, 1.05), (1.0, .93), (.88, .98), (.72, 1.1), (.44, 1.1), (.34, 1.22), (.26, 1.48), (.08, 1.68), (-.13, 1.75), (-.34, 1.68), (-.52, 1.48), (-.6, 1.22), (-.7, 1.1), (-1.0, 1.09), (-1.13, .94), (-1.11, .45), (-1.1, .12)]
CAMELS = [('#fbf3e2', '#e9dbbf', '#c0392b', '#f1c453', '#7b1f1a', .30), ('#1f7fd0', '#155a9a', '#f3c13a', '#c8391f', '#7a2a12', .62), ('#2f9e4f', '#1c6d35', '#f7ead0', '#7a3f9d', '#e08a1e', .0), ('#ffcb1f', '#e0a010', '#6b3fa0', '#59c2b0', '#f7ead0', .12), ('#f7861a', '#cf5f0c', '#1f5f8f', '#f7ead0', '#f1c453', .45)]
TH = .36
def inter(o, b, op='INTERSECT'): m = o.modifiers.new('x', 'BOOLEAN'); m.operation = op; m.object = b; m.solver = 'EXACT'
def cloth(a, b, c, i):  # 鞍毯花纹各不相同
    m = N('cl' + str(i)); s = m.n('ShaderNodeSeparateXYZ'); m.l(m.co(), s.inputs[0]); M = lambda op, x, y=0: (lambda q: ([m.l(v, q.inputs[k]) if hasattr(v, 'links') else setattr(q.inputs[k], 'default_value', v) for k, v in enumerate((x, y))], q.outputs[0])[1])(m.n('ShaderNodeMath', operation=op))
    x, z = s.outputs[0], s.outputs[1]; tri = M('PINGPONG', M('ADD', x, 5), .13); f = {0: M('ADD', z, tri), 1: z, 2: M('ADD', z, M('MULTIPLY', tri, 1.6)), 3: M('SUBTRACT', z, tri), 4: z}[i]
    pat = m.ramp(M('PINGPONG', M('ADD', f, .03), [.2, .13, .24, .17, .22][i]), [(0, b), (.045, c), (.075, a)] if i != 1 else [(0, b), (.06, a), (.11, c), (.125, a)], 'CONSTANT'); m.col(m.mix(M('LESS_THAN', z, .82), pat, b)); w = m.n('ShaderNodeTexWave', i_Scale=16.0); m.l(m.co(), w.inputs['Vector']); m.bump(w.outputs[1], .25, .02); m.p.inputs['Roughness'].default_value = .9; return m.m
def camel(i, eye=True):
    c, d, a, b, e, lid = CAMELS[i]; L = lacquer(c, d); o = []; body = curve(BODY, TH - .1, .1, L); body.rotation_euler[0] = math.pi / 2; o.append(body)
    bl = curve(BODY, TH - .1 + .028, .1, cloth(a, b, e, i)); bl.data.offset = -.075; bl.rotation_euler[0] = math.pi / 2; bl.data.use_fill_caps = True
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(bl.evaluated_get(dg)); q = add(bpy.data.objects.new('bl', me)); q.rotation_euler[0] = math.pi / 2; bpy.data.objects.remove(bl)
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    for co_, no in (((-.5, 0, 0), (1, 0, 0)), ((.24, 0, 0), (-1, 0, 0)), ((0, .74, 0), (0, 1, 0))): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co_, plane_no=no, clear_inner=True)
    bm.to_mesh(me); bm.free(); sol = q.modifiers.new('s', 'SOLIDIFY'); sol.thickness = .03; sol.offset = -1; o.append(q)
    gold = flat('#d9a02b', .35, 0, .8)
    for s in (-1, 1):
        y = s * TH
        for k in range(6): o.append(ball((-.45 + k * .127, y + s * .035, .7), .038, flat(b, .8), (1, .8, 1.5)))
        o.append(ball((1.45, y - s * .005, 1.17), .115, flat('#fffaf0', .2, 1), (1, .45, 1))); o.append(ball((1.48, y + s * .044, 1.155), .06, flat('#1d1411', .15, 1), (1, .35, 1.1)))
        if lid: 
            k = ball((1.45, y - s * .002, 1.175), .13, L, (1, .52, 1)); cut = k.modifiers.new('m', 'BOOLEAN'); bx = box(1.45, y, 1.175 + .11 - lid * .24, .6, .6, -1, None, 0); bx.rotation_euler[1] = -.25 if i == 4 else .12; bx.hide_render = True; cut.operation = 'DIFFERENCE'; cut.object = bx; cut.solver = 'EXACT'; o += [k, bx]
        o.append(ball((1.8, y - s * .035, 1.04), .026, flat(d, .6), (1.3, .6, 1))); o.append(tube([(1.52, y - s * .012, 1.0), (1.66, y - s * .012, .965), (1.8, y - s * .05, .985)], .013, flat(d, .6)))
        ear = lathe([(.001, 0), (.07, .02), (.085, .1), (.05, .2), (.001, .27)], L, (1.26, s * .2, 1.36), 16, 1, .55); ear.rotation_euler = (s * -.35, -.35, 0); o.append(ear)
        o.append(tube([(1.14, y - s * .03, 1.17), (1.23, y + s * .012, 1.06), (1.38, y - s * .02, .9)], .026, flat(a, .7)))
    o.append(tube([(-1.1, 0, .82), (-1.27, 0, .7), (-1.3, 0, .48)], .045, L)); o.append(ball((-1.3, 0, .42), .075, flat(d, .8), (.9, .9, 1.5))); return o
YAW = dict(t=-14, r=-42, b=-166, l=146)
# ---------- 棋盘 ----------
def ring(w, h, r):  # 屏幕坐标里的圆角长方形，顺时针，从上边左端起
    a, b = w / 2 - r, h / 2 - r; seg = [('l', (-a, b + r), (a, b + r)), ('c', (a, b), 90), ('l', (a + r, b), (a + r, -b)), ('c', (a, -b), 0), ('l', (a, -b - r), (-a, -b - r)), ('c', (-a, -b), -90), ('l', (-a - r, -b), (-a - r, b)), ('c', (-a, b), 180)]; ln = [math.dist(s[1], s[2]) if s[0] == 'l' else math.pi / 2 * r for s in seg]; T = sum(ln)
    def at(t, off=0):
        t = t % 1 * T
        for s, L_ in zip(seg, ln):
            if t <= L_ or s is seg[-1]:
                k = t / L_
                if s[0] == 'l': (x, y), (X, Y) = s[1:]; dx, dy = (X - x) / L_, (Y - y) / L_; return x + (X - x) * k - dy * off, y + (Y - y) * k + dx * off, math.degrees(math.atan2(dy, dx))
                g = math.radians(s[2] - 90 * k); return s[1][0] + (r + off) * math.cos(g), s[1][1] + (r + off) * math.sin(g), s[2] - 90 * k - 90
            t -= L_
    return at
def g2(x, y, z=0): return (x, y / SI, z)   # 屏幕位置 → 地面
TW = 1.36  # 石板半宽
BOARD = dict(p=(10.2, 13.4, 4.2), w=(17.6, 11.6, 4.6))
def palm(x, y, h=3.2, s=1, seed=0):
    R = random.Random(seed); o = []; tr = wood('#a9764a', '#6d4526', (3, 3, 9)); lean = R.uniform(-.5, .5); n = 11; P0 = lambda k: (lean * k * k, .15 * k, h * k)
    for i in range(n): c = lathe([(.17 - .006 * i, 0), (.2 - .006 * i, h / n * .8), (.13, h / n * 1.05)], tr, P0(i / n), 14); o.append(c)
    top = P0(1); lf = [flat('#3f8f3a', .55), flat('#5aa83f', .5), flat('#2f7535', .6)]
    for i in range(13):
        an = TAU * i / 13 + R.uniform(-.2, .2); L_ = R.uniform(1.35, 1.75); dr = R.uniform(.5, 1.15); m = 9; v = []; f = []
        for k in range(m + 1):
            u = k / m; q = Vector((math.cos(an) * L_ * u, math.sin(an) * L_ * u, .55 * math.sin(u * 2.2) - dr * u * u)); wd = .3 * math.sin(math.pi * min(1, u * .93 + .07)) ** .7; sd = Vector((-math.sin(an), math.cos(an), 0)) * wd; dn = Vector((0, 0, -wd * .55)); v += [q + sd + dn, q, q - sd + dn]
            if k: b = k * 3; f += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
        # 叶子剪成羽状
        g = mesh('lf', [Vector(p) + Vector(top) for p in v], f, lf[i % 3]); sb = g.modifiers.new('s', 'SOLIDIFY'); sb.thickness = .03; o.append(g)
    for i in range(3): o.append(ball((top[0] + .16 * math.cos(i * 2.1), top[1] + .16 * math.sin(i * 2.1), top[2] - .1), .12, flat('#7a4a22', .5)))
    return group(o, g2(x, y), 0, s)
def sandmat():
    m = N('sand'); v = m.co((1, 1, 1)); big = m.noise(v, .16, 4, .5); m.col(m.mix(.35, m.ramp(big, [(.32, '#dfae69'), (.52, '#ebc27d'), (.7, '#f4d69a')]), m.ramp(m.noise(v, 5, 8, .7), [(.35, '#d3a05e'), (.6, '#f5d79a')]))); w = m.n('ShaderNodeTexWave', i_Scale=.55, i_Distortion=5.0, i_Detail=3.0); m.l(m.co((.5, 1.3, 1)), w.inputs['Vector']); m.bump(w.outputs[1], .16, .12); m.p.inputs['Roughness'].default_value = .95; return m.m
def board(k):
    w, h, r = BOARD[k]; at = ring(w, h, r); R = random.Random(4); bpy.ops.mesh.primitive_plane_add(size=160); bpy.context.object.data.materials.append(sandmat())
    st = stone('#f4e2bd', '#e6cb98', '#c9a56c'); cb = stone('#c99a68', '#b07f50', '#8a5c36', 2.5); dark = flat('#3b2414', .6); yel = flat('#ffd35a', .5); out = {}
    def band(t0, t1, a, b, z0, z1, mat, bev, n=8):
        v = []; f = []
        for i in range(n + 1):
            t = t0 + (t1 - t0) * i / n; p, q = at(t, a), at(t, b); v += [g2(*p[:2], z0), g2(*q[:2], z0), g2(*q[:2], z1), g2(*p[:2], z1)]
            if i: c = i * 4; f += [(c - 4 + j, c - 4 + (j + 1) % 4, c + (j + 1) % 4, c + j) for j in range(4)]
        f += [(0, 3, 2, 1), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]; o = mesh('bd', v, f, mat, bev); import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
    band(0, .99999, -TW - .12, TW + .12, 0, .03, flat('#b9864b', .95), 0, 160)
    for i in range(16):
        t0, t1 = i / 16, (i + 1) / 16; e = .0016; band(t0 + e, t1 - e, -TW, TW, 0, .15 + R.uniform(-.015, .02), st, .06, 14); x, y, a = at((t0 + t1) / 2); out[i + 1] = [round(x, 3), round(y, 3), round(a, 1)]
        nx, ny, _ = at((t0 + t1) / 2, -TW - .3); box(nx, ny / SI, 0, .84, .84, .34, dark, .06); text(str(i + 1), .74, yel, (nx, ny / SI, .345), 0, .01, 1.15)
    N_ = 80
    for i in range(N_): t = i / N_; band(t + .0012, t + 1 / N_ - .0012, -TW - .5, -TW - .12, 0, .24 + R.uniform(-.03, .03), cb, .06, 3)
    wd = wood('#9a6a3c', '#5f3c1e'); M = 44; tops = []
    for i in range(M):
        x, y, a = at(i / M, TW + .36); c = lathe([(.075, 0), (.07, .5), (.05, .58)], wd, g2(x, y), 10); tops.append(g2(x, y))
    for z in (.22, .42):
        for i in range(M): p, q = tops[i], tops[(i + 1) % M]; tube([(p[0], p[1], z + R.uniform(-.03, .03)), (q[0], q[1], z + R.uniform(-.03, .03))], .035, wd)
    n = 10  # 起终点：黑白石条
    for i in range(n):
        for j in range(2): o0 = -TW + 2 * TW * i / n; band((j - 1) * .0062, j * .0062, o0, o0 + 2 * TW / n, .14, .185, flat('#2b1d18' if (i + j) % 2 else '#fff4de', .6), 0, 1)
    for off in (TW + .36,):
        x, y, a = at(0, off); gx, gy, _ = g2(x, y); lathe([(.09, 0), (.075, 2.3), (.02, 2.4)], wd, (gx, gy, 0), 12); ball((gx, gy, 2.45), .12, flat('#e0a92e', .3, 0, .9)); fv = []; ff = []; nx_, ny_ = 14, 7
        for a_ in range(nx_ + 1):
            for b_ in range(ny_ + 1): u = a_ / nx_; fv.append((gx - .08 - u * 1.45, gy - .14 * math.sin(u * 7) * u, 2.3 - b_ / ny_ * .85 - .12 * u + .05 * math.sin(u * 7)))
        for a_ in range(nx_):
            for b_ in range(ny_): q = a_ * (ny_ + 1) + b_; ff.append((q, q + 1, q + ny_ + 2, q + ny_ + 1))
        fl = mesh('flag', fv, ff, flat('#fff4de', .8)); fl.data.materials.append(flat('#2b1d18', .8))
        for q in fl.data.polygons: a_, b_ = divmod(q.index, ny_); q.material_index = (a_ // 2 + b_ // 2) % 2 if b_ < 6 else (a_ // 2 + 1) % 2
    # 石台：骰子的毯子、押注的木盘
    if k == 'p': dice = [(-2.44 + i * 1.22, -1.55) for i in range(5)]; bets = [(-1.55, -3.55), (1.55, -3.55)]; pyr = (0, 1.0)
    else: dice = [(1.0 + i * 1.18, 1.55) for i in range(5)]; bets = [(1.95, -.95), (4.75, -.95)]; pyr = (-3.1, -.9)
    cl = [flat('#a5352a', .9), flat('#f0d9a8', .9)]
    for x, y in dice: X, Y, _ = g2(x, y); box(X, Y, 0, 1.08, 1.5, .05, cl[0], .02); box(X, Y, .012, .92, 1.3, .05, cl[1], .02); box(X, Y, .024, .82, 1.16, .05, cl[0], .02)
    tray = wood('#8a5a32', '#5a361a')
    for x, y in bets:
        X, Y, _ = g2(x, y); box(X, Y, 0, 2.4, 2.5, .1, tray, .05)
        for dx, dy, a, b in ((0, 1.2, 2.5, .14), (0, -1.2, 2.5, .14), (1.2, 0, .14, 2.5), (-1.2, 0, .14, 2.5)): box(X + dx, Y + dy, 0, a, b, .26, tray, .04)
    J = dict(cells=out, dice=dice, bets=bets, pyr=pyr, size=(w + 2 * TW, h + 2 * TW)); json.dump(J, open(os.path.join(OUT, 'board-' + k + '.json'), 'w'))
    rk = stone('#d8b184', '#b98c5c', '#8c6238', 1.6)
    def rock(x, y, s): o = ball(g2(x, y), s, rk, (R.uniform(.9, 1.4), R.uniform(.8, 1.2), R.uniform(.55, .85))); o.rotation_euler[2] = R.random() * 6; d = o.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('v', 'VORONOI'); tx.noise_scale = .5; d.texture = tx; d.strength = .22 * s
    a, b = w / 2 + TW, h / 2 + TW
    def tuft(x, y):
        X, Y, _ = g2(x, y)
        for i in range(9): an = R.random() * TAU; q = R.uniform(.18, .4); tube([(X, Y, 0), (X + math.cos(an) * q * .4, Y + math.sin(an) * q * .4, q * .8), (X + math.cos(an) * q, Y + math.sin(an) * q, q * .9)], .025, flat('#7f9a3f', .7))
    for sx, sy, h_, s_ in ((-1, 1, 3.4, 1), (1, 1, 2.7, .95), (1, -1, 2.6, .85)): palm(sx * (a - .15), sy * (b - .1) - (.35 if sy > 0 else .3), h_, s_, int(h_ * 10)); tuft(sx * (a - .5), sy * (b - .1) - .5); rock(sx * (a - .75), sy * (b - .05) - (.2 if sy > 0 else .3), .3)
    rock(-a + .3, -b + .25, .42); rock(-a + .75, -b - .05, .24); tuft(-a + .1, -b + .75)
    for _ in range(70):
        x, y = R.uniform(-22, 32), R.uniform(-32, 14)
        if abs(x) > a + .6 or y > b + .8 or (y < -b - .7 and R.random() < .35): rock(x, y, R.uniform(.05, .13))
    return J
# ---------- 其他零件 ----------
def bricks():
    m = N('brick'); v = m.co(); m.col(m.mix(.5, m.ramp(m.noise(v, 1.1, 6, .6), [(.3, '#c98a4b'), (.5, '#e0a862'), (.72, '#f0c684')]), m.ramp(m.n('ShaderNodeObjectInfo').outputs['Random'], [(0, '#cf9350'), (1, '#efc27c')]))); m.bump(m.noise(v, 6, 8, .65), .4, .05); m.p.inputs['Roughness'].default_value = .85; return m.m
def pyramid():
    R = random.Random(2); m = bricks(); o = []; n = 9; B = 3.9; H = .33; o.append(box(0, 0, 0, B + .9, B + .9, .16, stone('#c99a68', '#b07f50', '#8a5c36', 2), .05))
    for k in range(n):
        w = B * (1 - k / (n + 1.6)); z = .16 + k * H; cnt = max(2, round(w / .72)); L_ = w / cnt; dp = .42
        for s in range(4):
            for i in range(cnt):
                p = -w / 2 + (i + .5) * L_ - (0 if (k + s) % 2 else 0); q = -w / 2 + dp / 2; x, y = [(p, q), (-q, p), (-p, -q), (q, -p)][s]; o.append(box(x, y, z, L_ - .025, dp, H - .015, m, .035, s * math.pi / 2)); o[-1].location.z += R.uniform(-.008, .008)
        o.append(box(0, 0, z, w - .5, w - .5, H, flat('#5b3a1f', .9), 0))
    return o, .16 + n * H, B * (1 - n / (n + 1.6))
def cap(z, w):
    g = flat('#f0b429', .28, 0, .85); t = w * .5 + .02; o = [box(0, 0, z, w + .1, w + .1, .1, g, .03), mesh('cap', [(-t, -t, z + .1), (t, -t, z + .1), (t, t, z + .1), (-t, t, z + .1), (0, 0, z + .1 + t * 1.7)], [(3, 2, 1, 0), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], g, .04, 3, False)]; return o
def die(i, k):
    c, d = CAMELS[i][:2]; o = [box(0, 0, 0, .95, .95, .95, lacquer(c, d), .13)]; pip = flat('#2a1a12' if i in (0, 3) else '#fff6e0', .5); P_ = {0: [], 1: [(0, 0)], 2: [(-.2, .2), (.2, -.2)], 3: [(-.24, .24), (0, 0), (.24, -.24)]}
    for x, y in P_[k]: o.append(ball((x, y, .945), .1, pip, (1, 1, .16)))
    for x, y in P_[{0: 0, 1: 2, 2: 3, 3: 1}[k]]: o.append(ball((x, -.47, .475 + y), .1, pip, (1, .16, 1)))
    for x, y in P_[{0: 0, 1: 3, 2: 1, 3: 2}[k]]: o.append(ball((.47, x, .475 + y), .1, pip, (.16, 1, 1)))
    return o
def pawn(p):  # 看台上的八个人：木头小人，靠帽子和身上的布认
    coat, trim, skin = [('#b23a2e', '#f1c453', '#e8b184'), ('#2f6f73', '#f3e2bd', '#c98a5b'), ('#6b3f7d', '#f1c453', '#f0c49a'), ('#8a5a2b', '#f3e2bd', '#a5683e'), ('#d08a1f', '#7b1f1a', '#e8b184'), ('#3e6b3a', '#f1c453', '#7a4a2c'), ('#c45b7a', '#fff1d6', '#f0c49a'), ('#2d4a7c', '#e9e2d0', '#c98a5b')][p]; C, T, K = flat(coat, .5, .3), flat(trim, .55, .2), flat(skin, .5, .3); g = flat('#e0a92e', .3, 0, .9); hair = flat('#2b1a12', .7)
    o = [lathe([(.001, 0), (.5, 0), (.52, .06), (.44, .35), (.3, .85), (.22, 1.02), (.001, 1.05)], C), lathe([(.525, .02), (.545, .06), (.52, .16), (.49, .16)], T), lathe([(.2, .9), (.33, .92), (.31, 1.04), (.18, 1.08)], T), ball((0, 0, 1.36), .4, K)]
    for s in (-1, 1): o.append(ball((s * .15, -.365, 1.4), .05, hair, (1, .5, 1.25)))
    o.append(ball((0, -.41, 1.29), .06, K)); z = 1.36
    if p == 0: o += [lathe([(.3, z + .22), (.25, z + .66), (.001, z + .67)], flat('#8e1f1c', .7)), tube([(0, 0, z + .67), (.2, -.12, z + .66), (.3, -.18, z + .4)], .03, g), tube([(-.16, -.4, 1.24), (0, -.43, 1.26), (.16, -.4, 1.24)], .045, hair)]
    if p == 1: o += [lathe([(.72, z + .12), (.7, z + .17), (.32, z + .22), (.3, z + .5), (.2, z + .6), (.001, z + .6)], wood('#ecca82', '#cfa04f', (6, 6, 9))), lathe([(.33, z + .22), (.33, z + .33), (.3, z + .33)], flat('#b23a2e', .8))]
    if p == 2: o += [lathe([(.42, z + .1), (.5, z + .22), (.47, z + .42), (.3, z + .6), (.001, z + .66)], flat('#f3e2bd', .85)), ball((0, -.46, z + .3), .085, flat('#c0392b', .1, 1)), lathe([(.02, z + .62), (.05, z + .7), (.09, z + .95), (.001, z + 1.1)], flat('#59c2b0', .7), (0, -.2, 0), 12)]
    if p == 3: o += [lathe([(.6, z + .14), (.62, z + .18), (.42, z + .22), (.4, z + .42), (.22, z + .6), (.001, z + .63)], flat('#d9c08a', .8)), lathe([(.43, z + .2), (.42, z + .31), (.4, z + .31)], flat('#6d4526', .7))]; [o.append(ball((s * .16, -.3, 1.4), .13, flat('#2b1a12', .1, 1), (1, .5, 1))) for s in (-1, 1)]
    if p == 4: o += [ball((0, .06, z + .06), .45, hair, (1, .95, 1)), ball((0, .1, z + .56), .2, hair), lathe([(.42, z + .2), (.44, z + .25), (.4, z + .3)], g)]; o[3].location.y = -.1; [setattr(q.location, 'y', q.location.y - .1) for q in o[4:7]]
    if p == 5: o += [lathe([(.3, z + .24), (.31, z + .5), (.27, z + .56), (.001, z + .57)], T), tube([(-.24, -.3, 1.18), (0, -.42, 1.1), (.24, -.3, 1.18)], .1, flat('#e9e2d0', .9))]
    if p == 6: o += [ball((0, .07, z + .02), .46, flat('#7a3415', .6), (1.05, .95, 1.05)), lathe([(.4, z + .14), (.42, z + .32), (.3, z + .5), (.001, z + .56)], flat('#fff1d6', .85), (.1, .05, 0))]; o[3].location.y = -.12; [setattr(q.location, 'y', q.location.y - .12) for q in o[4:7]]
    if p == 7: o += [lathe([(.47, z - .32), (.5, z - .1), (.46, z + .24), (.26, z + .46), (.001, z + .5)], flat('#e9e2d0', .9), (0, .09, 0)), lathe([(.45, z + .16), (.47, z + .22), (.44, z + .28)], flat('#b23a2e', .8), (0, .03, 0))]; o[3].location.y = -.12; [setattr(q.location, 'y', q.location.y - .12) for q in o[4:7]]
    return o
def tile(good):
    c = ('#e7bf74', '#2f7f86') if good else ('#c98f6a', '#8c3b52'); card = flat('#d8c3a0', .9); o = [box(0, 0, 0, 2.25, 2.6, .1, card, .04), box(0, 0, .09, 2.2, 2.55, .03, flat(c[1], .6), .02), box(0, 0, .105, 1.98, 2.3, .03, flat(c[0], .85), .02)]
    if good:
        o += [lathe([(.66, .1), (.74, .2), (.66, .21), (.6, .17)], flat('#b98c5c', .9), (-.1, -.35, 0), 40, 1.1, 1.1), lathe([(.001, .19), (.6, .19), (.6, .1)][::-1], flat('#2f9fc4', .06, 1), (-.1, -.35, 0), 40, 1.1, 1.1)]; g = palm(0, 0, 1.75, .62, 5); g.location = (.45, .55, .1); o.append(g)
    else:
        lil = flat('#f6dcd2', .7); pk = flat('#d98a94', .7)
        for i in range(3): o.append(tube([(-.75 + j * .14, -.55 - i * .2 + .07 * math.sin(j * 1.25 + i), .13) for j in range(12)], .04, (lil, pk, lil)[i]))
        g = palm(0, 0, 1.75, .62, 5); g.location = (.35, .5, .1); o.append(g); gh = N('ghost'); gh.p.inputs['Base Color'].default_value = hx('#fbe9ee'); gh.p.inputs['Alpha'].default_value = .62; gh.p.inputs['Roughness'].default_value = .6; gh.p.inputs['Emission Color'].default_value = hx('#f3c3cf'); gh.p.inputs['Emission Strength'].default_value = .25
        for q in g.children_recursive: q.data.materials.clear(); q.data.materials.append(gh.m)
    return o
def hop(name): return any(name.startswith(w) for w in WANT)
for k, (w, h, ox, oy) in dict(p=(21, 41, 0, -5.5), w=(46, 24, 11, 0)).items():
    if hop('bg-' + k): clear(); board(k); shoot('bg-' + k, w, h, 52 if SPP > 40 else 26, ox, oy, False)
for i in range(5):
    for y, a in YAW.items():
        if hop(f'c{i}{y}'): clear(); group(camel(i), (0, 0, 0), math.radians(a)); shoot(f'c{i}{y}', 4.4, 2.8, 72, 0, .7)
for y, a in YAW.items():
    if hop('sh' + y):
        clear(); catcher(); g = camel(0); group(g, (0, 0, 0), math.radians(a)); [setattr(o, 'visible_camera', False) for o in g]; shoot('sh' + y, 5, 3, 48, .3, .3)
if hop('pyr'):
    clear(); catcher(); o, z, w = pyramid(); group(o, rz=math.radians(33)); shoot('pyr', 8, 6, 60, .3, .9)
    clear(); group(cap(z, w), rz=math.radians(33)); shoot('pyrcap', 2, 2, 60, 0, z * CO + .4)
    json.dump(dict(z=z, w=w), open(OUT + '/pyr.json', 'w'))
for i in range(5):
    for k in range(4):
        if hop(f'd{i}{k}'): clear(); group(die(i, k), rz=math.radians(24)); shoot(f'd{i}{k}', 1.6, 1.6, 80, 0, .38)
for p in range(8):
    if hop(f'p{p}'): clear(); group(pawn(p)); shoot(f'p{p}', 2.1, 2.9, 64, 0, 1.0)
for n, q in (('tg', True), ('tb', False)):
    if hop(n): clear(); catcher(); group(tile(q), rz=math.radians(6)); shoot(n, 5, 3.2, 72, .7, .45)
for i in range(5):
    if hop(f'k{i}'):  # 票面：同一只骆驼在沙丘上跑
        clear(); g = group(camel(i), (0, 0, .28), math.radians(-24)); g.rotation_euler[1] = -.16; sm = sandmat(); R = random.Random(i)
        for x, y, z, r in ((0, 0, -4.05, 4), (-4, 6, -4.6, 4.6), (4, 9, -6.4, 6)): ball((x, y, z), r, sm, (1.8, 1, 1))
        py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.3)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (-1.35, 12, -1.35); py.rotation_euler[2] = .5; py.scale = (1.25,) * 3
        sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.5, '#ffe9bb'), (.72, '#a9d8d0'), (1, '#4fb0bf')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); mesh('sky', [(-9, 0, -.4), (9, 0, -.4), (9, 0, 1), (-9, 0, 1)], [(0, 1, 2, 3)], sk.m).matrix_world = __import__('mathutils').Matrix.Translation((0, 16, -4.5)) @ __import__('mathutils').Matrix.Diagonal((1, 1, 4.6, 1))
        a = math.radians(9); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((.18, 0, 1.12)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = 360; sc.render.resolution_y = 300; cd.ortho_scale = 3.7; sc.render.film_transparent = False; sc.render.filepath = OUT + f'/k{i}.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK k', i, flush=True)
if hop('sand'): clear(); bpy.ops.mesh.primitive_plane_add(size=160); bpy.context.object.data.materials.append(sandmat()); shoot('sand', 22, 22, 40, 60, 40, False)
for i in range(5):
    if hop(f'w{i}'):  # 终局：冠军脖子上挂花环，站在台上
        clear(); g = group(camel(i), (0, 0, .5), math.radians(-24)); sm = sandmat(); R = random.Random(i); lathe([(1.95, 0), (1.95, .42), (1.88, .5), (.001, .5)], stone('#f4e2bd', '#e6cb98', '#c9a56c'), n=80); lathe([(2.4, 0), (2.4, .2), (2.34, .26), (.001, .26)], stone('#c99a68', '#b07f50', '#8a5c36', 2.5), n=80)
        lv = [flat('#3f8f3a', .55), flat('#5aa83f', .5)]; fl = [flat('#e0452f', .5), flat('#f7ead0', .5), flat('#f1b52c', .5)]
        for k in range(26):
            an = TAU * k / 26; q = ball((1.02 + .17 * math.sin(an) + .1 * math.cos(an), .47 * math.cos(an), .82 + .36 * math.sin(an)), .1, fl[k // 2 % 3] if k % 2 else lv[k // 2 % 2], (1, 1, 1)); q.parent = g
        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, -6, 0)); bpy.context.object.data.materials.append(sm)
        for x, y, r in ((-5, 13.5, 3), (4.5, 14, 4), (0, 15, 2.5)): ball((x, y, -r * .72), r, sm, (2.2, 1, 1))
        py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.35)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (-1.9, 13, -.2); py.rotation_euler[2] = .5; py.scale = (1.5,) * 3
        for x, y, h in ((-3.5, 3, 3.4), (3.7, 4, 3.0)): palm(x, y * SI, h, 1.05, int(h * 9))
        sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.15, '#ffe9bb'), (.42, '#a9d8d0'), (.8, '#4fb0bf')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); o = mesh('sky', [(-40, 0, 0), (40, 0, 0), (40, 0, 1), (-40, 0, 1)], [(0, 1, 2, 3)], sk.m); o.location = (0, 40, -5); o.scale = (1, 1, 5); o.visible_shadow = False; o.visible_diffuse = False
        for k in range(46): c = box(R.uniform(-4.5, 4.5), R.uniform(-1.5, 3), R.uniform(1.5, 5.2), .15, .09, .015, flat(R.choice(['#e0452f', '#ffcb1f', '#1f7fd0', '#2f9e4f', '#fbf3e2']), .5), 0, R.random() * 6); c.rotation_euler[0] = R.random() * 3
        a = math.radians(9); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((.1, 0, 2.0)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = 960; sc.render.resolution_y = 720; cd.ortho_scale = 7.6; sc.render.film_transparent = False; sc.render.filepath = OUT + f'/w{i}.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK w', i, flush=True)
if hop('coin'): clear(); g = flat('#f0b429', .3, 0, .85); group([lathe([(.001, 0), (.95, 0), (1, .05), (1, .13), (.94, .18), (.82, .18), (.78, .13), (.001, .13)], g, n=64)]); cam.rotation_euler = (.25, 0, 0); cam.location = (0, -100 * math.sin(.25), 100 * math.cos(.25)); sc.render.resolution_x = sc.render.resolution_y = 128; cd.ortho_scale = 2.1; sc.render.film_transparent = True; sc.render.filepath = OUT + '/coin.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0)
