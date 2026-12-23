"""炸弹猫的牌桌房间：python room.py <p|w> <base|lamp|alarm> <输出.png> <倍率>
base 是整间房；lamp 只有吊灯的暖光，alarm 只有炸弹亮起来的红光，网页把后两层叠上去跟着演出变亮变暗。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
mode, layer, out, q = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]); P = mode == 'p'; B = layer == 'base'
W, H = (900, 1800) if P else (1920, 1200)
s, bg = start(W * q, H * q, 56 if q == 1 else 20, .3); bg.inputs[0].default_value = (.05, .16, .17, 1); bg.inputs[1].default_value = 1.15 if B else 0
wood = grain(mat('wood', '#7a4526', .42, Coat_Weight=.25, Coat_Roughness=.3), 2.2, .1, .01, (.5, 5, 5), ('#4f2814', '#94572f'))
felt = grain(mat('felt', '#1f6a5e', .95, Sheen_Weight=.5, Sheen_Roughness=.5), 90, .35, .008, mix=('#1a5f55', '#24756a'))
stitch = mat('stitch', '#e6c178', .8); wall = grain(mat('wall', '#17544f', .9), 6, .12, .02); panel = grain(mat('panel', '#123f3c', .6), 3, .1, .01, (6, 6, .5))
card = grain(mat('cardboard', '#c08a52', .9), 30, .2, .006); red = mat('red', '#d8402a', .38, Coat_Weight=.4); steel = mat('steel', '#aab6b6', .3, 1); cream = mat('cream', '#fff1cb', .6); ink = mat('ink0', '#14171f', .3, Coat_Weight=.6)
# 圆桌：木边、绒面、一圈缝线
sx, sy = (3.7, 5.6) if P else (8.7, 4.7)
def ring(k, z, n=160): return [(k * sx * math.cos(a), k * sy * math.sin(a), z) for a in np.linspace(0, 2 * np.pi, n, endpoint=False)]
lathe([(0, 0), (.93, 0)], (0, 0, 0), felt, 160, sx, sy)
lathe([(.925, -.02), (.93, .1), (.95, .17), (.985, .17), (1.0, .08), (1.0, -.3), (.95, -.4)], (0, 0, 0), wood, 200, sx, sy)
r1 = ring(.865, .018, 220)
for i in range(0, 220, 2): curve([r1[i], tuple((np.array(r1[i]) * .35 + np.array(r1[(i + 1) % 220]) * .65))], .017, stitch)
# 猫爪抓痕
scratch = mat('scratch', '#113f38', 1)
for cx, cy, an in ((-sx * .55, -sy * .42, .5), (sx * .6, sy * .35, -.7)):
    for k in range(4): curve([(cx + (k - 1.5) * .13 * math.cos(an) + t * math.sin(an) * .8, cy - (k - 1.5) * .13 * math.sin(an) + t * math.cos(an) * .8, .004) for t in np.linspace(-.5, .5, 10)], .018, scratch, taper=lambda t: math.sin(math.pi * min(1, max(.02, t))) + .05)
# 墙与护墙板
wy = sy + 2.6
box((0, wy + .2, 3), (30, .4, 12), wall, .01); box((0, wy - .02, .3), (30, .2, 3.0), panel, .02); box((0, wy - .12, 1.85), (30, .3, .16), wood, .04)
for x in np.arange(-12, 12.1, 1.5): box((x, wy - .16, .3), (.1, .1, 2.8), panel, .02)
box((0, 0, -3), (40, 40, .3), grain(mat('floor', '#3a2318', .6), 1.5, .1, .01, (.4, 5, 1), ('#24140d', '#4b2c1c')), .01)
# 墙纸：鱼骨和毛线圈
paint = mat('paint', '#26756b', .9)
rs = np.random.RandomState(3)
for i, x in enumerate(np.arange(-11, 11.1, 1.7)):
    for j, z in enumerate((2.9, 4.2, 5.5)):
        X = x + (.85 if j % 2 else 0); y = wy - .02
        if (i + j) % 2:
            curve([(X - .3, y, z), (X + .3, y, z)], .025, paint)
            for k in (-.12, .02, .16): curve([(X + k, y, z - .13), (X + k + .06, y, z), (X + k, y, z + .13)], .02, paint)
            curve([(X - .44, y, z + .13), (X - .3, y, z), (X - .44, y, z - .13)], .025, paint)
        else: curve([(X + .06 * a * math.cos(a) * .32, y, z + .06 * a * math.sin(a) * .32) for a in np.linspace(0, 14, 60)], .022, paint)
# 靠墙的架子和杂物
def crate(x, y, z, w, d, h, m, rot=0): box((x, y, z + h / 2), (w, d, h), m, .03, (0, 0, rot))
def tin(x, y, z, r, h, c): lathe([(0, 0), (r, 0), (r, h), (r * .9, h + .02), (0, h)], (x, y, z), mat('tin' + c, c, .35, Coat_Weight=.3)); lathe([(r * 1.03, h * .96), (r * 1.03, h * 1.02), (r * .95, h * 1.02)], (x, y, z), steel); lathe([(r * 1.03, 0), (r * 1.03, h * .05)], (x, y, z), steel)
def catbox(x, y, z, k=1, rot=0):                     # 纸箱里探出来的黑猫
    e = set(bpy.data.objects); w = 1.5
    for dx, dy, a, b in ((0, .6, w, .06), (0, -.6, w, .06), (.75, 0, .06, 1.2), (-.75, 0, .06, 1.2)): box((dx, dy, .5), (a, b, 1), card, .01)
    box((0, -.86, .92), (w, .56, .05), card, .01, (.5, 0, 0)); box((-1.0, 0, .92), (.56, 1.2, .05), card, .01, (0, -.5, 0)); box((1.0, 0, .92), (.56, 1.2, .05), card, .01, (0, .5, 0))
    ball((0, 0, 1.1), .52, ink, (1.12, .9, .9)); eye = mat('eye', '#ffd14d', .3, glow='#ffc02e', power=1.3 if B else 0)
    for sg in (-1, 1):
        bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=.2, radius2=.01, depth=.46, location=(sg * .34, 0, 1.6), rotation=(0, sg * .35, 0)); o = bpy.context.object; o.scale = (1, .5, 1); add(o, ink)
        ball((sg * .2, -.42, 1.2), .12, eye, (1, .4, 1.05)); ball((sg * .2, -.468, 1.2), .05, ink, (.6, .3, 1.5))
    g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for o in set(bpy.data.objects) - e - {g}: o.parent = g
    g.location = (x, y, z); g.scale = (k, k, k); g.rotation_euler = (0, 0, rot)
sh = wy - .75
box((0, sh, 1.0), (30, 1.3, .16), wood, .04)
if P:
    catbox(-1.95, sh - .05, 1.08, .92, .15); tin(1.2, sh, 1.08, .3, .62, '#e8a33a'); tin(1.95, sh + .1, 1.08, .34, .8, '#d8402a'); tin(1.6, sh - .1, 1.7, .26, .4, '#6fb5a8'); yarn((2.75, sh - .1, 1.48), .4, '#f5a623', 2); yarn((.2, sh, 1.36), .28, '#d8402a', 5)
else:
    catbox(-7.6, sh - .05, 1.08, 1.15, .22); tin(-5.4, sh, 1.08, .36, .75, '#e8a33a'); tin(-4.6, sh + .1, 1.08, .4, .95, '#d8402a'); tin(-5.0, sh - .1, 1.85, .3, .45, '#6fb5a8')
    yarn((5.0, sh - .1, 1.6), .52, '#d8402a', 5); yarn((6.0, sh, 1.5), .42, '#f5a623', 6); tin(7.2, sh, 1.08, .42, .9, '#6fb5a8'); crate(8.6, sh, 1.08, 1.2, 1, .9, card, .1); yarn((8.6, sh, 2.3), .36, '#e7dcc0', 8); tin(-9.4, sh, 1.08, .42, .8, '#d8402a')
# 桌面道具：毛线球拖着线、剪线钳、散落的牌背
def strand(a, seed, c):
    r = np.random.RandomState(seed); m = mat('st' + c, c, .9); t = np.linspace(0, 1, 90); f = r.uniform(3, 5)
    curve([(a[0] + (a[2] - a[0]) * u + .35 * math.sin(f * 2 * u), a[1] + (a[3] - a[1]) * u + .45 * math.sin(f * 2.6 * u + 1) * math.sin(math.pi * u), .04) for u in t], .034, m)
def pliers(x, y, rot):
    before = set(bpy.data.objects)
    for sg in (-1, 1):
        curve([(sg * (.02 + .24 * math.sin(t * 2.2)), -t * 1.15, .1) for t in np.linspace(.12, 1, 20)], .075, red); curve([(sg * .08 * (1 - t), t * .42, .1) for t in np.linspace(-.25, 1, 10)], .07, steel, taper=lambda t: 1.15 - .6 * t)
    lathe([(0, .2), (.1, .2), (.12, .16), (.12, 0)], (0, 0, 0), steel)
    g = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(g)
    for o in set(bpy.data.objects) - before - {g}: o.parent = g
    g.location = (x, y, .02); g.rotation_euler = (0, 0, rot)
if P:
    yarn((2.45, 1.0, .44), .44, '#f5a623', 1); strand((2.2, .7, 1.9, -3.6), 2, '#f5a623'); pliers(-2.35, -1.4, .5)
else:
    yarn((6.5, .4, .62), .62, '#f5a623', 1); strand((6.1, .1, 4.4, -2.9), 2, '#f5a623'); pliers(-6.6, -.4, .7); yarn((-6.0, 1.9, .4), .4, '#d8402a', 4); strand((-5.8, 1.7, -3.9, 3.2), 7, '#d8402a')
# 灯光
if B:
    light('AREA', (0, -6, 9), (0, 0, 0), 420, (.6, .95, .92), 8)
    for x in ((0,) if P else (-7, 0, 7)): light('AREA', (x, wy - 4, 7), (x, wy, 2.4), 260, (1, .80, .52), 2.5)
if layer != 'alarm':
    k = .75 if B else 1; light('SPOT', (0, .6, 8.2), (0, -.2, 0), 2300 * k * (1 if P else 1.45), (1, .74, .40), .5, 1.15 if P else 1.65); light('POINT', (0, wy - 2.2, 6.2), (0, 0, 0), 230 * k * (1 if P else 1.8), (1, .7, .38), .5)
else: light('POINT', (0, .2, 1.5), (0, 0, 0), 900 if P else 1500, (1, .09, .03), .35); light('POINT', (0, wy - 1.6, 4.4), (0, 0, 0), 420 if P else 900, (1, .08, .03), .5)
if P: camera((0, -9.4, 13.2), (0, .55, 0), 30)
else: camera((0, -9.8, 11.4), (0, 1.35, 0), 31.5)
s.render.filepath = out; bpy.ops.render.render(write_still=True)
