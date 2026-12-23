"""冲锋的公牛（侧面朝右，透明底，八帧循环）：python bull.py <输出目录> <像素宽> [帧号,帧号…]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
out, W = sys.argv[1], int(sys.argv[2]); frames = [int(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 else range(8)
def outline(o, m, t=.035):
    o.data.materials.append(m); s = o.modifiers.new('o', 'SOLIDIFY'); s.thickness = t; s.offset = 1; s.use_flip_normals = True; s.material_offset = len(o.data.materials) - 1; s.use_rim = False
def build(k):
    s, bg = setup(W, W * .72, 40, True, -.1); bg.inputs[0].default_value = (1, .86, .72, 1); bg.inputs[1].default_value = .55
    fur = mat('fur', '#8f3a14', .7, Sheen_Weight=.08); dark = mat('dark', '#3b1a10', .6); hoof = mat('hoof', '#33201a', .5); hair = mat('hair', '#5e2009', .8)
    muz = mat('muz', '#d08450', .6); horn = mat('horn', '#f6e3b8', .35, Coat_Weight=.4); gold = mat('gold', '#f2b233', .22, 1); red = mat('red', '#c8141c', .6)
    white = mat('w', '#ffffff', .25, Coat_Weight=.6); black = mat('k', '#1a0d08', .3); tongue = mat('t', '#e4606a', .5)
    ink = bpy.data.materials.new('ink'); ink.use_nodes = True; N, L = ink.node_tree.nodes, ink.node_tree.links; N.clear()
    e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (*lin('#35150b'), 1); t = N.new('ShaderNodeBsdfTransparent'); g = N.new('ShaderNodeNewGeometry'); mx = N.new('ShaderNodeMixShader'); o = N.new('ShaderNodeOutputMaterial'); lp = N.new('ShaderNodeLightPath'); mth = N.new('ShaderNodeMath'); mth.operation = 'MAXIMUM'; inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1
    L.new(lp.outputs['Is Camera Ray'], inv.inputs[1]); L.new(g.outputs['Backfacing'], mth.inputs[0]); L.new(inv.outputs[0], mth.inputs[1]); L.new(mth.outputs[0], mx.inputs[0]); L.new(e.outputs[0], mx.inputs[1]); L.new(t.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0])
    p = k / 8 * 2 * math.pi; bob = .13 * math.sin(p); pitch = .10 * math.cos(p)
    parts = []
    def B(x, y, z, r, sc=(1, 1, 1), ry=0):           # 身体球，随身体起伏和俯仰
        c, si = math.cos(pitch), math.sin(pitch); X, Z = x * c + (z - 1.6) * si, -x * si + (z - 1.6) * c + 1.6 + bob
        o = ball((X, y, Z), r, fur, sc, (0, ry + pitch, 0)); parts.append(o); return o
    B(-1.0, 0, 1.62, .86, (1.12, .92, 1)); B(-.2, 0, 1.68, .9, (1.2, .95, .98)); B(.72, 0, 1.92, 1.08, (1.05, .98, 1.05)); B(1.2, 0, 2.0, .8)
    def leg(x, y, ph, front):
        a = p + ph; sw = math.sin(a) * (.85 if front else .8); lift = max(0, math.cos(a)); up = Vector((x * math.cos(pitch), y, 1.35 + bob - x * math.sin(pitch))); L1, L2 = .62, .62
        knee = up + Vector((math.sin(sw) * L1, 0, -math.cos(sw) * L1)); b = sw + (-1 if front else 1) * -.0 - lift * 1.25; foot = knee + Vector((math.sin(b) * L2, 0, -math.cos(b) * L2))
        for i, (q0, q1, r0, r1) in enumerate(((up, knee, .40, .26), (knee, foot, .25, .2))):
            for t in np.linspace(0, 1, 6): parts.append(ball(q0.lerp(q1, t), r0 + (r1 - r0) * t, fur, seg=20))
        h = ball(foot + Vector((.06, 0, -.05)), .27, hoof, (1.05, .95, .75), (0, -b * .6, 0), 20); outline(h, ink)
    leg(.95, -.52, 0, True); leg(.85, .5, .7, True); leg(-1.2, -.5, 2.6, False); leg(-1.1, .48, 3.3, False)
    # 头：低着往前顶
    hx, hz = 1.95 + .05 * math.sin(p + .6), 1.95 + bob - .12 + .10 * math.sin(p + .8)
    H = lambda x, y, z: (hx + x, y, hz + z)
    parts.append(ball(H(0, 0, 0), .9, fur, (1, .98, .95))); parts.append(ball(H(-.35, 0, .1), .85, fur))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); body = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    r = body.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .045; r.use_smooth_shade = True; sm = body.modifiers.new('s', 'SMOOTH'); sm.factor = .8; sm.iterations = 14
    bpy.ops.object.modifier_apply(modifier='r'); bpy.ops.object.modifier_apply(modifier='s'); body.data.materials.clear(); body.data.materials.append(fur); outline(body, ink)
    m = ball(H(.62, 0, -.26), .55, muz, (.85, 1.12, .78)); outline(m, ink)
    for sy in (-1, 1): ball(H(1.06, sy * .2, -.12), .085, dark, (.6, 1, 1.1))
    bpy.ops.mesh.primitive_torus_add(major_radius=.17, minor_radius=.042, location=H(1.14, 0, -.36), rotation=(math.pi / 2, 0, .5)); add(bpy.context.object, gold)
    for sy in (-1, 1):                                  # 眼、怒眉、耳、角
        e = ball(H(.64, sy * .38, .30), .21, white, (.75, .8, 1.05)); outline(e, ink, .02); ball(H(.785, sy * .41, .28), .1, black, (.6, 1, 1.1)); ball(H(.845, sy * .42, .34), .032, white)
        curve([H(.50, sy * .66, .62), H(.74, sy * .46, .55), H(.90, sy * .2, .37)], .075, dark, radii=[.6, 1.1, .8])
        ea = ball(H(-.22, sy * 1.0, .12), .36, fur, (.62, 1, .5), (sy * .5, 0, sy * .55)); outline(ea, ink)
        t = np.linspace(0, 1, 22); pts = [H(-.05 + .25 * x + .62 * x ** 2.4, sy * (.38 + .98 * math.sin(x * 1.75)), .5 + .02 * x + .98 * x ** 2.2) for x in t]
        h = curve(pts, .235, horn, radii=[max(.05, (1 - x ** 1.5) ** .8) for x in t]); bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); bpy.context.view_layer.objects.active = h; bpy.ops.object.convert(target='MESH'); outline(bpy.context.object, ink)
    rs = np.random.RandomState(3)
    for i in range(9): a = rs.uniform(-1, 1); q = ball(H(.10 + .22 * rs.uniform(-1, 1), a * .32, .86 + .10 * rs.uniform(0, 1)), .2, hair, (1.1, .8, .8), (0, rs.uniform(-1, 1), 0), 16); outline(q, ink, .025)
    # 红领巾飘在后面
    U, V = np.meshgrid(np.linspace(0, 2 * math.pi, 40), np.linspace(0, 1, 6)); q = grid(1.36 + .24 * (V - .5) + .16 * np.sin(U), (.93 + .06 * np.sin(V * math.pi)) * np.cos(U), hz - .10 + (.95) * np.sin(U), red); q.modifiers.new('s', 'SOLIDIFY').thickness = .06
    U, V = np.meshgrid(np.linspace(0, 1, 24), np.linspace(-1, 1, 8)); q = grid(1.25 - 1.15 * U, -1.02 - .16 * np.sin(U * 2.6) - .05 * np.sin(U * 6 + p), hz - .25 + .1 * U + .13 * np.sin(U * 5 - p) + V * (.1 + .17 * U), red); q.modifiers.new('s', 'SOLIDIFY').thickness = .05
    tl = [(-1.75 - .8 * t, .1 * math.sin(p + t * 3), 2.05 + bob + .45 * math.sin(t * 2.4) + .18 * math.sin(p + t * 4)) for t in np.linspace(0, 1, 14)]; curve(tl, .075, fur); q = ball(tl[-1], .22, hair, (1.5, .8, .8), (0, .4, 0)); outline(q, ink)
    light('AREA', (3.5, -6, 6), (0, 0, 1.6), 620, (1, .90, .74), 3); light('AREA', (-5, 3, 5), (0, 0, 1.8), 420, (1, .62, .32), 2); light('AREA', (2, -6, .4), (0, 0, 1.4), 70, (.6, .8, .6), 4)
    camera(s, (6.2, -10, 4.2), (.05, 0, 1.72), ortho=6.1); render(s, f'{out}/bull-{k}.png')
os.makedirs(out, exist_ok=True)
for k in frames: build(k)
