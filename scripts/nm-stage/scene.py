"""牛头王牧场谷仓：python scene.py <p|w> <day|night> <输出.png> <倍率>。上面是谷仓门外的牧场，下面是绿呢牌桌。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
mode, when, out, q = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]); P, N = mode == 'p', when == 'night'
W, H = (900, 1800) if P else (1920, 1200)
s, bg = setup(W * q, H * q, 64 if q == 1 else 20, False, .1 if N else .05); bg.inputs[0].default_value = (*lin('#33406e' if N else '#ffd9a8'), 1); bg.inputs[1].default_value = .32 if N else .55
rs = np.random.RandomState(7)
wood = grain(mat('wood', '#6b3a1c', .5, Coat_Weight=.15, Coat_Roughness=.4), 2, .25, .015, (.4, 7, 7), ('#4a2410', '#8d5228'))
woodv = grain(mat('woodv', '#6b3a1c', .7), 2, .35, .02, (7, 7, .4), ('#46230f', '#7e4722'))
plank = grain(mat('plank', '#5a2f17', .75), 2, .4, .02, (6, 6, .35), ('#3c1d0d', '#6d3b1c'))
felt = grain(mat('felt', '#1f6b3a', .95, Sheen_Weight=.25, Sheen_Tint=(.5, 1, .6, 1)), 60, .25, .01, mix=('#15592c', '#20733c'))
straw = grain(mat('straw', '#e2aa3c', .85), 40, .6, .03, (1, 1, 8), ('#a86f1c', '#f3c458'))
iron = mat('iron', '#2a2624', .4, .9); brass = mat('brass', '#d79a35', .25, 1); rope = grain(mat('rope', '#c69a5b', .9), 60, .5, .02)
red = mat('red', '#c8252a', .7, Sheen_Weight=.3); cream = mat('cream', '#f7e8c8', .7)
hw = 5.0 if P else 9.7; back = 3.0
HZ = math.radians(32.6 if P else 30.8)      # 牧场整体往下倾：镜头俯看桌面时仍看得到地平线和天
# —— 桌子
yb, yf = back, -15
box((0, (yb + yf) / 2, -.16), (hw * 2 + 1.1, yb - yf + .5, .3), wood, .13)
box((0, (yb + yf) / 2 - .05, -.01), (hw * 2, yb - yf - .25, .03), felt, .01)
for sx in (-1, 1): box((sx * (hw + .27), (yb + yf) / 2, .06), (.5, yb - yf + .5, .2), wood, .08, )
box((0, yb + .05, .06), (hw * 2 + 1.05, .5, .2), wood, .08)
for x in np.linspace(-hw - .27, hw + .27, 5 if P else 9): lathe([(0, .05), (.05, .045), (.085, .02), (.09, 0)], (x, yb + .05, .16), brass, 20)
for y in np.linspace(yb - 1.2, yf + 1, 6):
    for sx in (-1, 1): lathe([(0, .05), (.05, .045), (.085, .02), (.09, 0)], (sx * (hw + .27), y, .16), brass, 20)
gold = mat('goldline', '#c9a24a', .6, .3)
def rr(w, a, b, r): return [(cx + r * math.cos(math.radians(d)), cy + r * math.sin(math.radians(d)), .008) for cx, cy, d0 in ((w - r, b - r, 0), (-w + r, b - r, 90), (-w + r, a + r, 180), (w - r, a + r, 270)) for d in range(d0, d0 + 91, 9)]
curve(rr(hw - .16, yf, yb - .42, .3), .012, gold, True)
# —— 牧场
before = set(bpy.data.objects)
grass = grain(mat('grass', '#5f9a35', .95), .7, .3, .1, mix=('#4b8429', '#86b944') if not N else ('#3f7a48', '#5f9c5c'))
def hill(y, h, col, seed, amp):
    r = np.random.RandomState(seed); X, V = np.meshgrid(np.linspace(-40, 40, 160), np.linspace(0, 1, 14)); f = sum(r.uniform(.4, 1) * np.sin(X * k + r.uniform(0, 6)) for k in (.09, .17, .31)); Z = -2.6 + V * (h + amp * f); grid(X, y + V * 6, Z, grain(mat('h%d' % seed, col, .95), .5, .2, .1, mix=(col, col)))
X, Y = np.meshgrid(np.linspace(-30, 30, 120), np.linspace(3.6, 26, 60)); grid(X, Y, -2.3 + .12 * np.sin(X * .4) * np.sin(Y * .3) + .03 * (Y - 3), grass)
for a in (((24, 1.7, '#6fa544', 1, .35), (32, 3.5, '#7fae6a', 2, .55), (42, 6.2, '#93a7a0', 3, .9)) if not N else ((24, 1.7, '#4d8655', 1, .35), (32, 3.5, '#47739a', 2, .55), (42, 6.2, '#5563a8', 3, .9))): hill(*a)
def sky():
    m = bpy.data.materials.new('sky'); m.use_nodes = True; T, L = m.node_tree.nodes, m.node_tree.links; e = T.new('ShaderNodeEmission'); g = T.new('ShaderNodeTexCoord'); sp = T.new('ShaderNodeSeparateXYZ'); mr = T.new('ShaderNodeMapRange'); cr = T.new('ShaderNodeValToRGB')
    mr.inputs[1].default_value, mr.inputs[2].default_value = 1, 17; L.new(g.outputs['Object'], sp.inputs[0]); L.new(sp.outputs[2], mr.inputs[0]); L.new(mr.outputs[0], cr.inputs[0]); el = cr.color_ramp.elements
    cs = [(0, '#ffdf9c'), (.18, '#ffd08a'), (.42, '#7cc4f0'), (1, '#2f86dc')] if not N else [(0, '#ff9a5c'), (.14, '#c25f86'), (.38, '#474a9c'), (1, '#121a4a')]
    el[0].position, el[1].position = cs[0][0], cs[-1][0]; el[0].color, el[1].color = (*lin(cs[0][1]), 1), (*lin(cs[-1][1]), 1)
    for a, c in cs[1:-1]: x = el.new(a); x.color = (*lin(c), 1)
    L.new(cr.outputs[0], e.inputs[0]); e.inputs[1].default_value = .75 if N else 1.15; L.new(e.outputs[0], T['Material Output'].inputs[0]); return m
X, Z = np.meshgrid(np.linspace(-70, 70, 4), np.linspace(-5, 45, 4)); grid(X, X * 0 + 60, Z, sky()).visible_shadow = False
glowm = mat('sun', '#000000', 1, 0, '#fff1c2' if not N else '#f4f1ff', 9 if not N else 4); ball((9 if P else 17, 58, 9.5 if P else 10), 1.9 if not N else 1.5, glowm).visible_shadow = False
cl = mat('cloud', '#ffffff', 1, 0, '#fff0dc' if not N else '#5a5a9a', .5 if not N else .25)
for cx, cz, k in ((-9, 11, 1.2), (2, 14, .9), (-22, 13, 1.5), (26, 14.5, 1.3)):
    for i in range(6): ball((cx + (i - 2.5) * 1.1 * k, 55, cz + rs.uniform(-.2, .3)), rs.uniform(.7, 1.3) * k, cl, (1.3, .4, .7), seg=20)
if N:
    st = mat('star', '#000000', 1, 0, '#ffffff', 5)
    for _ in range(60): ball((rs.uniform(-40, 40), 59, rs.uniform(12, 30)), rs.uniform(.05, .11), st, seg=8)
# 树、栅栏、红谷仓、风车、吃草的牛
leafm = grain(mat('leaf', '#4f8a2c', .9), 3, .6, .1, mix=('#3c7222', '#74ab3a') if not N else ('#1f4430', '#33604a')); bark = mat('bark', '#5b3a22', .9)
def tree(x, y, z, k):
    curve([(x, y, z), (x, y, z + 1.4 * k)], .13 * k, bark)
    for _ in range(9): ball((x + rs.uniform(-.65, .65) * k, y + rs.uniform(-.4, .4) * k, z + rs.uniform(1.4, 2.5) * k), rs.uniform(.45, .75) * k, leafm, seg=16)
for a in ((-7.5, 19, -1.5, 1.3), (-10.5, 21, -1.4, 1.5), (11, 20, -1.5, 1.4), (7.2, 22, -1.4, 1.1), (-3.4, 23, -1.4, 1.0), (15.5, 19, -1.6, 1.6), (-16, 19, -1.6, 1.5)): tree(*a)
fence = grain(mat('fence', '#f1e2c4', .8), 4, .3, .02, mix=('#d9c49b', '#f7ead0'))
for y, z in ((9.5, -2.15),):
    for x in np.arange(-13, 13.1, 1.3): box((x, y, z + .55), (.16, .12, 1.35), fence, .03)
    for dz in (.4, .9): box((0, y - .08, z + dz), (27, .07, .17), fence, .02)
def farm(x, y, z, k):
    r = mat('farm', '#b3302a', .8); roof = mat('roof', '#5d3a34', .8); w = mat('fw', '#f7e9d0', .7); win = mat('win', '#30201a', .5, 0, '#ffbf5a', 6 if N else 0)
    box((x, y, z + 1.0 * k), (3 * k, 2 * k, 2 * k), r, .02)
    for sx in (-1, 1): box((x + sx * .85 * k, y, z + 2.45 * k), (2.1 * k, 2.4 * k, .14 * k), roof, .02, (0, sx * .62, 0))
    me = bpy.data.meshes.new('gb'); me.from_pydata([(x - 1.5 * k, y - 1.0 * k, z + 2 * k), (x + 1.5 * k, y - 1.0 * k, z + 2 * k), (x, y - 1.0 * k, z + 3.1 * k)], [], [(0, 1, 2)]); add(link(bpy.data.objects.new('gb', me)), r, False)
    box((x, y - 1.02 * k, z + .7 * k), (1.1 * k, .06, 1.4 * k), w, .01); box((x, y - 1.05 * k, z + .7 * k), (.9 * k, .06, 1.2 * k), r, .01); box((x, y - 1.03 * k, z + 2.35 * k), (.5 * k, .06, .45 * k), win, .01)
farm(-5.4 if P else -5.6, 20 if P else 16.5, -1.6 if P else -1.9, .95 if P else 1.15)
def mill(x, y, z, k):
    w = mat('mw', '#efe0c0', .8); lathe([(.75 * k, 0), (.48 * k, 3 * k), (0, 3 * k)], (x, y, z), w, 24); lathe([(.62 * k, 0), (0, .7 * k)], (x, y, z + 3 * k), mat('mr', '#a03a2c', .8), 24)
    for i in range(4): a = i * math.pi / 2 + .5; box((x + math.cos(a) * 1.15 * k, y - .8 * k, z + 2.9 * k + math.sin(a) * 1.15 * k), (1.9 * k, .04, .4 * k), cream, .01, (0, -a, 0))
mill(4.6 if P else 5.2, 24 if P else 19, -1.4, 1.0 if P else 1.25)
def cow(x, y, z, k, f):
    a, b = mat('cw', '#fbf3e4', .8), mat('cb', '#4a2a1c', .8); ball((x, y, z + .55 * k), .42 * k, a, (1.4, .9, .85), seg=20); ball((x + .2 * f * k, y - .3 * k, z + .65 * k), .2 * k, b, (1.2, .5, .9), seg=14); ball((x - .3 * f * k, y - .28 * k, z + .55 * k), .15 * k, b, (1, .6, 1), seg=14); ball((x + .72 * f * k, y, z + .5 * k), .22 * k, b, (1.1, .9, 1), seg=16); ball((x + .9 * f * k, y, z + .42 * k), .13 * k, mat('cp', '#e8a690', .7), seg=12)
    for dx in (-.38, .38):
        for dy in (-.18, .18): curve([(x + dx * k, y + dy * k, z), (x + dx * k, y + dy * k, z + .4 * k)], .075 * k, a)
for a in (((-1.6, 13.5, -2.0, 1.25, 1), (2.4, 15, -1.95, 1.15, -1), (.4, 18, -1.85, 1.0, 1)) if P else ((-3.6, 13, -2, 1.3, 1), (2.4, 14, -1.95, 1.2, -1), (.4, 17.5, -1.85, 1.05, 1), (9.5, 14, -2, 1.3, -1), (-10.5, 15, -1.9, 1.2, 1))): cow(*a)
piv = link(bpy.data.objects.new('piv', None)); piv.location = (0, 5, -.9)
for o in set(bpy.data.objects) - before - {piv}: o.parent = piv; o.matrix_parent_inverse = piv.matrix_world.inverted() if False else __import__('mathutils').Matrix.Translation((0, -5, .9))
piv.rotation_euler = (-HZ, 0, 0)
# —— 谷仓门框：两根立柱、横梁、木墙、草垛、马灯
px = 5.45 if P else 11.3; top = 3.3 if P else 3.0; fy = 5.0; frame = set(bpy.data.objects)
for sx in (-1, 1):
    box((sx * px, fy, .8), (.62, .55, 9), woodv, .06)
    for i in range(10): box((sx * (px + .62 + i * .56), fy + .25, 1), (.52, .16, 10), plank, .03)
    box((sx * (px - .75), fy, top - .8), (.28, .3, 2.2), woodv, .04, (0, sx * .78, 0))
box((0, fy, top + .1), (px * 2 + 12, .62, .62), wood, .07)
for i in range(4): box((0, fy + .25, top + .75 + i * .56), (px * 2 + 12, .16, .52), wood, .03)
def hay(x, y, z, k, rot):
    box((x, y, z + .5 * k), (1.7 * k, 1.05 * k, 1.0 * k), straw, .14, (0, 0, rot))
    c, si = math.cos(rot), math.sin(rot)
    for d in (-.42, .42): dx = d * k; curve([(x + dx * c - u * si, y + dx * si + u * c, z + v) for u, v in ((-.55 * k, 0), (-.55 * k, 1.02 * k), (.55 * k, 1.02 * k), (.55 * k, 0))], .025, rope)
    for _ in range(60): a = rs.uniform(0, 6.28); u, v = rs.uniform(-.85, .85) * k, rs.uniform(-.5, .5) * k; p0 = Vector((x + u * c - v * si, y + u * si + v * c, z + 1.0 * k)); curve([p0, p0 + Vector((math.cos(a) * .22, math.sin(a) * .22, rs.uniform(0, .12)))], .010, straw)
gx = 4.3 if P else 8.9
hay(-gx, 4.1, -.55, .95, .12); hay(gx + .1, 4.15, -.55, .95, -.1)
if not P: hay(-gx - 1.9, 4.2, -.55, 1.0, -.1); hay(-gx - 1.0, 4.35, .42, .9, .06); hay(gx + 2.0, 4.2, -.55, 1.0, .15)
glass = mat('glass', '#ffdf9a', .1, 0, '#ffab3d', 14 if N else .7)
LAMPS = [(-(px - .95), 4.4, 1.35 if P else 1.35), (px - .95, 4.4, 1.35 if P else 1.35)]
for x, y, z in LAMPS:
    curve([(x, y + .4, top - .1), (x, y, z + .95)], .02, iron); lathe([(0, 0), (.24, 0), (.26, .06), (.2, .1), (.19, .12)], (x, y, z), iron, 28); lathe([(.17, .12), (.23, .28), (.2, .5), (.14, .58)], (x, y, z), glass, 28); lathe([(.17, .58), (.22, .6), (.12, .72), (.05, .78), (0, .78)], (x, y, z), iron, 28)
    for t in range(4): a = t * math.pi / 2 + .4; curve([(x + .23 * math.cos(a), y + .23 * math.sin(a), z + .08), (x + .26 * math.cos(a), y + .26 * math.sin(a), z + .32), (x + .2 * math.cos(a), y + .2 * math.sin(a), z + .62)], .014, iron)
    curve([(x + .22 * math.cos(t), y, z + .72 + .26 * math.sin(t)) for t in np.linspace(0, math.pi, 14)], .014, iron)
    if N: light('POINT', (x, y - .45, z + .1), (0, 0, 0), 330 if P else 480, (1, .55, .2), .25)
# 三角彩旗
fx = np.linspace(-px + .3, px - .3, 9 if P else 19); sag = lambda x: top - .5 - .55 * (1 - (x / px) ** 2) * (1 if P else .9)
curve([(x, 4.62, sag(x)) for x in np.linspace(-px + .3, px - .3, 40)], .014, rope)
cols = [red, cream, mat('fg', '#f2b233', .7), mat('fgr', '#3f8f4a', .7)]
for i, (a, b) in enumerate(zip(fx[:-1], fx[1:])):
    c = (a + b) / 2; w = (b - a) * .4; me = bpy.data.meshes.new('fl'); me.from_pydata([(c - w, 4.6, sag(c - w)), (c + w, 4.6, sag(c + w)), (c, 4.52, sag(c) - w * 2.1)], [], [(0, 1, 2)]); add(link(bpy.data.objects.new('fl', me)), cols[i % 4], False)
for o in set(bpy.data.objects) - frame: o.visible_shadow = o.name.startswith('Cube') and o.location.z < 1.2 and o.location.y < 4.6
# —— 光
if not N:
    light('SUN', (7, 14, 9), (0, 0, 0), 4.6, (1, .80, .52), .04); light('AREA', (0, -6, 9), (0, -1, 0), 620 if P else 1000, (1, .92, .8), 7); light('AREA', (0, 3.4, 5.2), (0, 0, 0), 120, (1, .85, .6), 4)
else:
    light('SUN', (8, 16, 12), (0, 0, 0), 1.5, (.55, .65, 1), .1); light('AREA', (0, -5, 9), (0, -1.5, 0), 520 if P else 1000, (1, .70, .45), 7); light('AREA', (0, 9, 6), (0, 14, -2), 700, (.6, .65, 1), 8)
a = math.radians(60.3 if P else 47.6); eye = (0, -10.2, 11.2) if P else (0, -10.6, 9.4)
camera(s, eye, (0, eye[1] + math.cos(a), eye[2] - math.sin(a)), 27, fit='VERTICAL' if P else 'HORIZONTAL')
render(s, out)
