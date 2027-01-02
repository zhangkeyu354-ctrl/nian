"""巫师飞塔的模型：十座会走路的塔、乌鸦堡、六色巫师、小岛和桥。用法：python3 build.py 输出目录 [只做哪几个]"""
import sys, os, math, pickle; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit
out = sys.argv[1]; only = sys.argv[2:]; os.makedirs(out, exist_ok=True)
pi = math.pi
def Rz(a): return Matrix.Rotation(a, 4, 'Z')

H = 1.0   # 每层塔的高度，画面里照这个叠
def shield_pts(w, h): return [(-w, h * .5), (-w * .35, h * .46), (0, h * .55), (w * .35, h * .46), (w, h * .5), (w * .96, -h * .05), (w * .6, -h * .38), (0, -h * .6), (-w * .6, -h * .38), (-w * .96, -h * .05)]
def raven_pts(s): return [(x * s, z * s) for x, z in [(-.95, .18), (-.5, .42), (-.28, .3), (-.16, .1), (.0, .28), (.1, .52), (.3, .6), (.62, .44), (.36, .36), (.3, .14), (.62, .3), (.98, .1), (.7, .02), (.84, -.14), (.52, -.14), (.5, -.32), (.2, -.24), (.06, -.62), (-.1, -.34), (-.34, -.4), (-.3, -.2), (-.62, -.22), (-.5, -.05), (-.86, -.06)]]

def tower(name, seed, wall, c1, c2, trim, deck, sh=False, extra=None):
    k = Kit(name, seed); r = k.r
    R = lambda z: .80 + .10 * math.sin(pi * min(1, max(0, (z - .1) / .78)) * .9)   # 中间微微鼓
    dark = mat('#33241f', 0, .05)
    # 四只小短脚
    foot = mat(trim, .03, .08)
    for a in (-.72, .72, pi - .62, pi + .62):
        M = Rz(a - pi / 2 + pi / 2 * 0); x, y = .52 * math.sin(a), -.52 * math.cos(a)
        k.ball(.17, (x, y - .05, .075), foot, (1, 1.28, .62), 2); k.lathe([(.11, .05), (.10, .2)], foot, 10, (x, y, 0))
    # 底圈、墙身
    k.lathe([(0, .14), (.78, .14), (.845, .17), (.845, .225), (.80, .25)], mat(trim, .03, .1), 28, flip=False)
    zs = [.25 + .44 * i / 6 for i in range(7)]; k.lathe([(R(z) - .025, z) for z in zs], mat(c2, .02, .1), 28)
    if wall == 'brick':
        rows = 5; h = .44 / rows
        for i in range(rows):
            n = 15; z = .25 + h * (i + .5)
            for j in range(n):
                a = 2 * pi * (j + .5 * (i % 2)) / n + .03 * (r.random() - .5); rr = R(z) - .01 + .018 * r.random()
                k.box((2 * pi * rr / n * .9, .07, h * .84), (0, -rr, z), m=mat(c1, .09, .1), bevel=.018, M=Rz(a))
    elif wall == 'timber':
        k.lathe([(R(z) - .005, z) for z in zs], mat(c1, .0, .09), 28)
        w = mat(trim, .05, .12, 12)
        for j in range(10):
            a = 2 * pi * (j + .5) / 10
            pts = [(0, -R(z) - .012, z) for z in zs]; k.tube(pts, .032, w, 5, Rz(a))
            if j % 2 and abs(a - 0) > .1:
                b = 2 * pi / 10; pts = [(R(z) * 1.012 * math.sin(b * (i / 6)), -R(z) * 1.012 * math.cos(b * (i / 6)), z) for i, z in enumerate(zs)]; k.tube(pts, .026, w, 5, Rz(a))
    elif wall == 'plank':
        n = 22
        for j in range(n):
            a = 2 * pi * j / n; o = .012 * r.random()
            bm = bmesh.new(); w = 2 * pi * .88 / n * .47; col = []
            for z in zs:
                rr = R(z) + o; col.append([bm.verts.new((s * w * (.9 + .1 * (rr / .9)), -rr * y, z)) for s, y in ((-1, .955), (-.8, 1.0), (.8, 1.0), (1, .955))])
            for p, q in zip(col, col[1:]):
                for i in range(3): bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
            k.add(bm, mat(c1, .1, .12, 14), Rz(a), smooth=False)
        for z in (.33, .61): k.lathe([(R(z) + .012, z - .025), (R(z) + .03, z - .018), (R(z) + .03, z + .018), (R(z) + .012, z + .025)], mat('#6d625c', .02, .15), 28)
    elif wall == 'shingle':
        rows = 5
        for i in range(rows):
            n = 16; z = .28 + .088 * i
            for j in range(n):
                a = 2 * pi * (j + .5 * (i % 2)) / n; w = 2 * pi * .9 / n * .46
                pts = [(-w, .075), (w, .075), (w, -.02), (w * .7, -.06), (0, -.078), (-w * .7, -.06), (-w, -.02)]
                k.poly(pts, .03, mat(c1, .1, .1), Rz(a) @ Matrix.Translation((0, -R(z) + .006, z + .02)) @ Matrix.Rotation(-.1, 4, 'X'), .007)
    elif wall == 'stone':
        for i, (z, n) in enumerate([(.30, 11), (.41, 12), (.525, 11), (.635, 12)]):
            a0 = r.random()
            for j in range(n):
                a = a0 + 2 * pi * j / n; w = 2 * pi * .88 / n * (.43 + .05 * r.random())
                k.ball(w * 1.02, (0, -R(z) + .035, z), mat(c1, .1, .12), (1, .42, .060 / w * 1.0), 2, .1, M=Rz(a))
    elif wall == 'crystal':
        for j in range(12):
            a = 2 * pi * j / 12; k.box((.40, .07, .46), (0, -.83, .47), (0, 0, 0), mat(c1, .14, .18, 4), .03, M=Rz(a), taper=1.02)
        for j in range(12): k.tube([(0, -R(z) - .01, z) for z in zs], .022, mat('#e9c46a', .02, .05), 5, Rz(2 * pi * (j + .5) / 12))
    # 顶台：外沿垛口、地板
    k.lathe([(.80, .69), (.90, .735), (.94, .76), (.94, .83), (.90, .845), (.885, .80), (0, .80)], mat(trim, .03, .1), 32)
    n = 16
    for j in range(n):
        if sh or wall != 'timber': k.box((.20, .085, .13 if j % 2 else .055), (0, -.905, .86 if j % 2 else .835), m=mat(c2 if wall in ('brick', 'stone') else trim, .07, .1), bevel=.02, M=Rz(2 * pi * j / n))
        else: k.box((.05, .05, .15), (0, -.9, .87), m=mat(trim, .05, .1), bevel=.012, M=Rz(2 * pi * j / n))
    if wall == 'timber' and not sh: k.lathe([(.875, .925), (.93, .925), (.93, .96), (.875, .96), (.875, .925)], mat(trim, .03, .1), 32)
    # 地板：有盾的塔是深紫石板加一面大金盾，没盾的是木地板
    if sh:
        k.lathe([(0, .818), (.855, .818), (.87, .80)], mat('#4a3a63', 0, .12), 32, smooth=False)
        k.lathe([(.74, .818), (.75, .832), (.80, .832), (.81, .818)], mat('#e0ac4b', .02, .08), 32)
        F = Matrix.Translation((0, 0, .818)) @ Matrix.Rotation(-pi / 2, 4, 'X')
        k.poly(shield_pts(.50, 1.0), .022, mat('#e0ac4b', 0, .08), F, .01); k.poly(shield_pts(.43, .86), .034, mat('#2f2544', 0, .08), F, .008); k.poly(raven_pts(.40), .05, mat('#f4cf74', 0, .06), F, .006)
    else:
        for i in range(-5, 6):
            x = i * .156; w = math.sqrt(max(0, .86 ** 2 - (abs(x) + .07) ** 2))
            if w > .1: k.box((.148, 2 * w, .03), (x, 0, .812), m=mat(deck, .1, .1, 9), bevel=.008)
    # 脸：两扇窗当眼睛，门当嘴。眼珠由网页画，会眨会转
    gl = mat('#2a1c22', 0, 0); fr = mat(trim, .04, .1)
    for s in (-1, 1):
        M = Rz(s * .36) @ Matrix.Translation((0, -.928, .545)); w = .118
        arch = [(-w, -.11), (w, -.11), (w, .03)] + [(w * math.cos(t), .03 + w * math.sin(t)) for t in [pi * i / 8 for i in range(1, 8)]] + [(-w, .03)]
        big = [(x * 1.3, z * 1.24) for x, z in arch]; k.poly(big, .09, fr, M @ Matrix.Translation((0, .07, 0)), .012); k.poly(arch, .03, mat('#fff0c4', 0, 0, key='eye'), M @ Matrix.Translation((0, .006, 0)), 0)
        k.box((.33, .09, .035), (0, -.01, -.15), m=fr, bevel=.012, M=M)
    M = Matrix.Translation((0, -.905, .25)); w = .125
    arch = [(-w, 0), (w, 0), (w, .10)] + [(w * math.cos(t), .10 + .09 * math.sin(t)) for t in [pi * i / 8 for i in range(1, 8)]] + [(-w, .10)]
    k.poly([(x * 1.28, z * 1.16 - .005) for x, z in arch], .09, fr, M @ Matrix.Translation((0, .075, 0)), .012); k.poly(arch, .03, mat('#6b3d2a' if name != 't9' else '#7a4fc0', 0, .2, 16), M, .006); k.ball(.018, (.06, -.04, .09), mat('#e0ac4b', 0, 0), M=M)
    if sh:   # 正面两侧挂小旗
        for s in (-1, 1): k.poly([(-.09, .2), (.09, .2), (.09, -.12), (0, -.06), (-.09, -.12)], .018, mat('#5b3f86', .03, .08), Rz(s * .86) @ Matrix.Translation((0, -.905, .55)), .005); k.poly(shield_pts(.055, .11), .01, mat('#e8b955', 0, .05), Rz(s * .86) @ Matrix.Translation((0, -.923, .58)), 0)
    if extra: extra(k, R)
    return k

def ivy(c='#5d7f3c'):
    def f(k, R):
        r = k.r
        for j in range(34):
            a = 1.15 + .55 * r.random() * (1 - j / 60); z = .24 + .5 * r.random(); k.ball(.055 + .03 * r.random(), (0, -R(z) - .03, z), mat(c, .14, .1), (1, .5, .8), 1, .2, M=Rz(a))
        for j in range(9): k.ball(.018, (0, -R(.5) - .07, .28 + .42 * r.random()), mat('#f3c6d0', .05, 0), sub=1, M=Rz(1.2 + .5 * r.random()))
    return f
def chimney(k, R):
    k.box((.13, .13, .34), (0, -.93, .70), m=mat('#8a5a48', .05, .12), bevel=.02, M=Rz(1.85)); k.box((.17, .17, .05), (0, -.93, .88), m=mat('#5b4a48', .05, .12), bevel=.015, M=Rz(1.85))
def lantern(k, R):
    for a in (-1.12, 1.12):
        k.tube([(0, -.9, .72), (0, -1.02, .74), (0, -1.06, .68)], .014, mat('#3b302e', 0, .1), 5, Rz(a)); k.ball(.06, (0, -1.06, .61), mat('#ffd98a', 0, 0), (1, 1, 1.15), 2, M=Rz(a)); k.lathe([(.055, .665), (.02, .70), (0, .70)], mat('#3b302e', 0, .1), 8, (0, -1.06, 0), M=Rz(a))
def books(k, R):
    r = k.r; cs = ['#a8433a', '#3f6f7d', '#c98f35', '#4f6b3d', '#6b4a7c']
    for a0 in (-1.05, 1.1):
        k.box((.44, .12, .03), (0, -.92, .42), m=mat('#5a3c2b', .04, .1), bevel=.008, M=Rz(a0)); x = -.19
        while x < .17: w = .035 + .03 * r.random(); h = .11 + .06 * r.random(); k.box((w, .08, h), (x + w / 2, -.93, .435 + h / 2), m=mat(r.choice(cs), .05, .06), bevel=.006, M=Rz(a0)); x += w + .004
def pots(k, R):
    r = k.r
    for a in (-1.2, -.95, 1.0, 1.25):
        k.lathe([(0, 0), (.05, 0), (.07, .09), (.055, .09)], mat('#b5613f', .05, .1), 10, (0, -1.0, .17), M=Rz(a))
        for _ in range(6): k.ball(.035, (.05 * (r.random() - .5), -1.0 + .05 * (r.random() - .5), .29 + .05 * r.random()), mat(r.choice(['#6a9a4a', '#e98a9a', '#f0c75c']), .1, 0), sub=1, M=Rz(a))
def moons(k, R):
    for a in (-1.1, 1.1):
        pts = [(.1 * math.cos(t), .1 * math.sin(t)) for t in [pi * .35 + i * (pi * 1.5) / 10 for i in range(11)]] + [(.05 + .075 * math.cos(t), .02 + .075 * math.sin(t)) for t in [pi * 1.75 - i * (pi * 1.35) / 8 for i in range(9)]]
        k.poly(pts, .03, mat('#f0c75c', 0, .05), Rz(a) @ Matrix.Translation((0, -.90, .50)), .006)
def orbs(k, R):
    for j in range(6):
        a = 2 * pi * (j + .5) / 6; k.lathe([(.05, 0), (.06, .05), (0, .22)], mat('#9be7e0', .1, .1, 4), 6, (0, -.9, .84), M=Rz(a), smooth=False)

T = {
 # 双数号有盾（第 1、3、5、7、9 座），t0..t8 对应开局从城堡数起的第 1 到第 9 座，t9 是魔法塔
 't0': lambda: tower('t0', 11, 'brick', '#c8644a', '#a04c3a', '#6a4632', '#b98a58', True, ivy()),
 't1': lambda: tower('t1', 12, 'timber', '#f0dcb4', '#d9bd8e', '#7a4f33', '#c9975c', False, lantern),
 't2': lambda: tower('t2', 13, 'stone', '#8fa3a8', '#6e7f86', '#55504f', '#b98a58', True, chimney),
 't3': lambda: tower('t3', 14, 'shingle', '#3f8f8a', '#2f6d6c', '#8a5d3c', '#c9975c', False, moons),
 't4': lambda: tower('t4', 15, 'plank', '#d79a3f', '#b97e30', '#6b4730', '#b98a58', True, pots),
 't5': lambda: tower('t5', 16, 'brick', '#e6d3b6', '#cbb08b', '#4f6f58', '#b9834f', False, books),
 't6': lambda: tower('t6', 17, 'shingle', '#7b6ab0', '#5f5190', '#5a4038', '#b98a58', True, lantern),
 't7': lambda: tower('t7', 18, 'stone', '#c9b48e', '#a8946f', '#7a5238', '#c9975c', False, ivy('#7c9440')),
 't8': lambda: tower('t8', 19, 'timber', '#d98a7c', '#c0705f', '#4b3a4c', '#b98a58', True, moons),
 't9': lambda: tower('t9', 20, 'crystal', '#5fd0cf', '#8a5fd0', '#c99a3e', '#7c62c9', False, orbs),
}
def castle():
    k = Kit('keep', 31); r = k.r; w1 = mat('#6a6480', .1, .12); w2 = mat('#4d4763', .05, .1); roof = mat('#3a2c5c', .1, .1); gold = mat('#e6b450', .02, .06)
    k.lathe([(0, .0), (.86, 0), (.90, .05), (.90, .13), (.84, .17), (0, .17)], mat('#57506b', .03, .12), 28)
    def drum(x, y, rad, z0, z1, n, rows):
        k.lathe([(rad - .015, z0), (rad - .015, z1)], w2, 20, (x, y, 0)); h = (z1 - z0) / rows
        for i in range(rows):
            for j in range(n): k.box((2 * pi * rad / n * .9, .05, h * .86), (0, -rad - .004 * r.random(), z0 + h * (i + .5)), m=w1, bevel=.012, M=Matrix.Translation((x, y, 0)) @ Rz(2 * pi * (j + .5 * (i % 2)) / n))
        k.lathe([(rad, z1 - .02), (rad + .05, z1 + .03), (rad + .05, z1 + .07), (0, z1 + .07)], w2, 20, (x, y, 0))
    def spire(x, y, rad, z, h):
        k.lathe([(rad + .09, z), (rad + .07, z + .05), (rad * .62, z + h * .42), (rad * .3, z + h * .74), (0, z + h)], roof, 12, (x, y, 0), smooth=False); k.ball(.035, (x, y, z + h), gold, sub=1); k.tube([(x, y, z + h), (x, y, z + h + .16)], .01, gold, 5)
        k.poly([(0, 0), (.2, .05), (0, .1)], .012, mat('#c5484a', 0, .05), Matrix.Translation((x, y, z + h + .05)), 0)
    drum(0, .10, .46, .17, 1.02, 13, 7); spire(0, .10, .46, 1.07, .78)
    for s in (-1, 1): drum(s * .56, -.22, .215, .17, .80, 8, 6); spire(s * .56, -.22, .215, .85, .52)
    drum(.40, .50, .18, .17, 1.22, 7, 9); spire(.40, .50, .18, 1.27, .44); drum(-.42, .48, .16, .17, .92, 7, 7); spire(-.42, .48, .16, .97, .38)
    # 大门
    M = Matrix.Translation((0, -.40, .17)); w = .20; arch = [(-w, 0), (w, 0), (w, .26)] + [(w * math.cos(t), .26 + .2 * math.sin(t)) for t in [pi * i / 10 for i in range(1, 10)]] + [(-w, .26)]
    k.box((.62, .22, .66), (0, -.34, .50), m=w1, bevel=.03); k.poly([(x * 1.28, z * 1.13) for x, z in arch], .09, mat('#857da0', .05, .1), M, .02); k.poly(arch, .1, mat('#ffcf72', 0, 0, key='gate'), M, 0)
    for x in (-.1, 0, .1): k.tube([(x, -.515, .17), (x, -.515, .60)], .011, mat('#2b2338', 0, 0), 5)
    k.poly(shield_pts(.16, .34), .03, gold, Matrix.Translation((0, -.46, .86)), .008); k.poly(raven_pts(.13), .05, mat('#2b2338', 0, 0), Matrix.Translation((0, -.46, .87)), 0)
    for x, z in ((0, .78),): pass
    for (x, y, z) in ((-.1, -.37, .72), (.12, -.37, .70)): pass
    for a, z in ((-.5, .74), (.5, .74), (2.6, .7)): k.poly([(-.05, -.08), (.05, -.08), (.05, .04), (0, .1), (-.05, .04)], .02, mat('#ffcf72', 0, 0, key='gate'), Matrix.Translation((0, .10, 0)) @ Rz(a) @ Matrix.Translation((0, -.485, z)), 0)
    for s in (-1, 1): k.poly([(-.035, -.07), (.035, -.07), (.035, .03), (0, .08), (-.035, .03)], .02, mat('#ffcf72', 0, 0, key='gate'), Matrix.Translation((s * .56, -.22, 0)) @ Matrix.Translation((0, -.225, .58)), 0)
    return k

WZ = {  # 六色巫师：颜色之外帽子上的花纹和胡子也不同，色弱也分得出
 'w0': ('#d8433f', '#f4c95d', '#f2ece2', 'star'), 'w1': ('#2f74c9', '#dfeaf5', '#e9e4dc', 'moon'), 'w2': ('#f0b429', '#8a4b22', '#9a5a2c', 'band'),
 'w3': ('#3f9a52', '#f3e6a8', '#d9853f', 'leaf'), 'w4': ('#8d4fc0', '#f2b6dd', '#4b3b45', 'dots'), 'w5': ('#ee8ab0', '#fff3e6', '#b9b4b0', 'zig'),
}
def wizard(name):
    c, c2, beard, sign = WZ[name]; k = Kit(name, 40 + int(name[1])); cloth = mat(c, .02, .06); gold = mat(c2, .0, .04); skin = mat('#f0b98f', 0, .03); bd = mat(beard, .04, .05)
    k.lathe([(0, 0), (.20, 0), (.215, .03), (.19, .16), (.145, .32), (.09, .40), (0, .41)], cloth, 20); k.lathe([(.217, .018), (.222, .045), (.212, .07)], gold, 20)
    for s in (-1, 1): k.ball(.06, (s * .09, -.14, .025), mat('#4a3327', 0, .1), (1, 1.5, .6), 2)
    k.ball(.135, (0, -.01, .40), skin, sub=2)
    for s in (-1, 1): k.tube([(s * .13, -.02, .30), (s * .19, -.07, .23), (s * .13, -.15, .22)], .05, cloth, 7, taper=1.15); k.ball(.042, (s * .11, -.165, .225), skin, sub=1); k.ball(.021, (s * .055, -.125, .435), mat('#241a1c', 0, 0), sub=1)
    # 大胡子和圆鼻子
    k.ball(.13, (0, -.085, .30), bd, (1.02, .62, 1.15), 2, .05); k.ball(.05, (-.055, -.135, .375), bd, (1.25, .7, .62), 1); k.ball(.05, (.055, -.135, .375), bd, (1.25, .7, .62), 1); k.ball(.04, (0, -.16, .40), mat('#e58f6c', 0, .02), sub=2)
    # 尖帽：帽檐、帽身往后歪
    k.lathe([(0, .475), (.245, .455), (.262, .472), (.245, .49), (.15, .50)], cloth, 20, flip=False)
    ps = [(.158, .485), (.14, .58), (.112, .68), (.08, .78), (.045, .87), (0, .925)]; bm = bmesh.new(); rings = []
    for i, (rr, z) in enumerate(ps):
        t = i / (len(ps) - 1); ox, oy = .10 * t * t, .05 * t * t
        rings.append([bm.verts.new((ox + rr * math.cos(2 * pi * j / 16), oy + rr * math.sin(2 * pi * j / 16), z)) for j in range(16)] if rr else [bm.verts.new((ox, oy, z))])
    for a, b in zip(rings, rings[1:]):
        for j in range(16): bm.faces.new((a[j], a[(j + 1) % 16], b[(j + 1) % 16], b[j]) if len(b) > 1 else (a[j], a[(j + 1) % 16], b[0]))
    k.add(bm, cloth); k.lathe([(.162, .485), (.166, .52), (.154, .55)], gold, 18); k.ball(.034, (.10, .05, .93), gold, sub=1)
    F = lambda x, z, y=-.135: Matrix.Translation((x, y, z)) @ Matrix.Rotation(.22, 4, 'X')
    if sign == 'star': k.poly([((.062 if i % 2 == 0 else .027) * math.sin(pi * i / 5), (.062 if i % 2 == 0 else .027) * math.cos(pi * i / 5)) for i in range(10)], .02, gold, F(.01, .63), 0)
    if sign == 'moon': k.poly([(.06 * math.cos(t), .06 * math.sin(t)) for t in [pi * .35 + i * pi * 1.4 / 8 for i in range(9)]] + [(.028 + .045 * math.cos(t), .012 + .045 * math.sin(t)) for t in [pi * 1.7 - i * pi * 1.3 / 6 for i in range(7)]], .02, gold, F(.01, .63), 0)
    if sign == 'band':
        for z, rr in ((.62, .135), (.70, .11), (.78, .084)): t = (z - .485) / .44; k.lathe([(rr, z - .014), (rr + .008, z), (rr - .004, z + .014)], gold, 16, (.10 * t * t, .05 * t * t, 0))
    if sign == 'leaf': k.poly([(0, -.06), (.04, -.01), (.03, .04), (0, .075), (-.03, .04), (-.04, -.01)], .02, gold, F(.01, .63), 0); k.ball(.05, (.17, -.06, .50), mat('#8cc152', .1, .1), (.5, .9, 1.5), 1)
    if sign == 'dots':
        for x, z, y in ((-.04, .58, -.14), (.05, .62, -.125), (0, .69, -.105), (.07, .74, -.07)): k.ball(.02, (x, y, z), gold, (1, .6, 1), 1)
    if sign == 'zig': k.poly([(-.12, .0), (-.06, .05), (0, 0), (.06, .05), (.12, 0), (.12, .03), (.06, .085), (0, .035), (-.06, .085), (-.12, .03)], .02, gold, F(.005, .585, -.138), 0)
    return k
def isle(sh, name, seed):
    k = Kit(name, seed); r = k.r; grass = mat('#7fa650', .06, .14); rock = mat('#a58e78', .1, .14, 4)
    k.lathe([(0, -.005), (.93, -.005), (1.0, -.03), (1.03, -.09), (.97, -.16)], grass, 28, wob=.02)
    k.lathe([(.99, -.12), (.93, -.34), (.78, -.66), (.5, -.95), (.2, -1.25), (0, -1.35)], rock, 11, smooth=False, wob=.07)
    for j in range(9): a = r.random() * 2 * pi; k.ball(.16 + .12 * r.random(), (.86 * math.cos(a), .86 * math.sin(a), -.32 - .3 * r.random()), rock, (1, 1, .8), 1, .3, smooth=False)
    # 站位的石盘
    k.lathe([(0, .03), (.80, .03), (.845, .015), (.86, -.02)], mat('#cdbd9f', 0, .12), 28)
    n = 14
    for j in range(n): k.box((2 * pi * .74 / n * .9, .2, .03), (0, -.73, .033), m=mat('#d8c8a8', .1, .1), bevel=.012, M=Rz(2 * pi * j / n))
    k.lathe([(0, .045), (.60, .045), (.61, .03)], mat('#c9b690' if not sh else '#4a3a63', 0, .12), 24, smooth=False)
    if sh:
        F = Matrix.Translation((0, 0, .046)) @ Matrix.Rotation(-pi / 2, 4, 'X'); k.poly(shield_pts(.42, .84), .02, mat('#e0ac4b', 0, .08), F, .01); k.poly(shield_pts(.36, .72), .03, mat('#2f2544', 0, .08), F, .008); k.poly(raven_pts(.33), .044, mat('#f4cf74', 0, .06), F, .005)
    else: k.lathe([(.38, .045), (.39, .055), (.43, .055), (.44, .045)], mat('#b09a72', 0, .1), 24); 
    for j in range(16):
        a = r.random() * 2 * pi; q = .93 + .045 * r.random()
        if abs(math.sin(a)) < .45: continue
        t = r.random(); x, y = q * math.cos(a), q * math.sin(a)
        if t < .6: k.ball(.045 + .03 * r.random(), (x, y, .02), mat(r.choice(['#6b9444', '#93b85c']), .1, .1), (1, 1, 1.1), 1, .25)
        elif t < .85: k.ball(.028, (x, y, .035), mat(r.choice(['#f4f0e4', '#f2b8c6', '#f5cf5e']), .05, 0), sub=1)
        else: k.lathe([(.016, -.02), (.016, .06), (.05, .06), (.035, .095), (0, .105)], mat('#d6564a', .05, .05), 8, (x, y, 0))
    return k
def bridge():
    k = Kit('bridge', 61); r = k.r; w = mat('#9a6b42', .12, .12, 12)   # 沿 x 方向，长 1
    for j in range(9): x = -.5 + (j + .5) / 9; k.box((.095, .46, .035), (x, .01 * r.random(), -.02 - .035 * math.cos(x * pi)), (0, .03 * (r.random() - .5), .04 * (r.random() - .5)), w, .01)
    for s in (-1, 1):
        k.tube([(-.5 + j / 8, s * .23, .12 - .07 * math.cos((-.5 + j / 8) * pi)) for j in range(9)], .014, mat('#d9c39a', 0, .1), 5)
        for x in (-.46, 0, .46): k.tube([(x, s * .23, -.06), (x, s * .23, .15)], .022, w, 6)
    return k
def pine(k, x, y, s, c='#3f7a55'):
    k.lathe([(.05 * s, 0), (.04 * s, .3 * s)], mat('#7a5238', .05, .1), 7, (x, y, 0))
    for i in range(4): z = .2 * s + i * .24 * s; rr = (.40 - .085 * i) * s; k.lathe([(rr * .5, z + .02 * s), (rr, z), (rr * .8, z + .08 * s), (rr * .12, z + .38 * s), (0, z + .40 * s)], mat(c, .1, .14), 9, (x, y, 0), smooth=False, wob=.06)
def center():
    """圈子中间的施法台：一圈立石、中间的石台，旁边小屋、水潭和几棵松树。直径约 3.6"""
    k = Kit('center', 71); r = k.r; rock = mat('#a58e78', .1, .14, 2); stone = mat('#8d8798', .1, .14)
    k.lathe([(0, 0), (1.62, 0), (1.76, -.05), (1.8, -.15), (1.7, -.26)], mat('#86ad55', .05, .16, 2.4), 36, wob=.05); k.lathe([(1.74, -.2), (1.55, -.6), (1.1, -1.1), (.6, -1.6), (.2, -2.0), (0, -2.1)], rock, 13, smooth=False, wob=.08)
    for j in range(12): a = r.random() * 6.28; k.ball(.2 + .16 * r.random(), (1.46 * math.cos(a), 1.46 * math.sin(a), -.42 - .4 * r.random()), rock, sub=1, noisy=.3, smooth=False)
    for rr, z, c in ((.84, .05, '#7d7690'), (.72, .11, '#968fa8')): k.lathe([(0, z), (rr, z), (rr + .03, z - .02), (rr + .03, z - .09)], mat(c, .03, .12), 32)
    for j in range(16): k.box((.24, .12, .03), (0, -.60, .115), m=mat('#a9a2ba', .1, .1), bevel=.012, M=Rz(6.283 * j / 16))
    k.lathe([(.44, .112), (.45, .125), (.49, .125), (.50, .112)], mat('#e6b450', 0, .06), 32)
    for j in range(7):
        a = 6.283 * (j + .5) / 7; h = .34 + .16 * r.random()
        if abs(math.sin(a - .0) + 1) < .12: continue
        k.box((.17, .13, h), (0, -1.02, h / 2), (.04 * (r.random() - .5), .08 * (r.random() - .5), 0), stone, .035, M=Rz(a), taper=.72)
    k.lathe([(0, .018), (.40, .018), (.43, 0)], mat('#4fa9c4', 0, .1, 3), 24, (1.16, -.62, 0), (.8, .62), wob=.05)
    for j in range(13): a = 6.28 * j / 13; k.ball(.055 + .03 * r.random(), (1.16 + .37 * math.cos(a), -.62 + .29 * math.sin(a), .01), mat('#b9ab98', .12, .1), (1, 1, .7), 1, .25, smooth=False)
    for x, y, s in ((-1.25, .55, .9), (-.95, .98, 1.1), (-.45, 1.25, .85), (.95, .95, 1.0), (1.32, .45, .7), (-1.42, .05, .6)): pine(k, x, y, s, r.choice(['#3f7a55', '#4c8a55', '#35705c']))
    M = Matrix.Translation((-1.12, -.62, 0)) @ Rz(.5) @ Matrix.Scale(.72, 4); k.box((.62, .52, .46), (0, 0, .23), m=mat('#efdcb6', .03, .1), bevel=.03, M=M)
    for s in (-1, 1): k.box((.5, .68, .06), (s * .2, 0, .60), (0, s * .78, 0), mat('#b5523f', .05, .12, 12), .02, M=M)
    k.box((.12, .12, .36), (.18, .1, .78), m=mat('#8a7468', .05, .12), bevel=.02, M=M); k.poly([(-.08, 0), (.08, 0), (.08, .22), (0, .28), (-.08, .22)], .03, mat('#6b3d2a', 0, .1), M @ Matrix.Translation((-.12, -.26, 0)), 0); k.poly([(-.07, 0), (.07, 0), (.07, .13), (-.07, .13)], .03, mat('#ffe08a', 0, 0), M @ Matrix.Translation((.15, -.26, .18)), 0)
    for j in range(26):
        a = r.random() * 6.28; q = 1.1 + .5 * r.random(); x, y = q * math.cos(a), q * math.sin(a)
        if ((x - 1.16) / .48) ** 2 + ((y + .62) / .4) ** 2 < 1: continue
        k.ball(.032, (x, y, .025), mat(r.choice(['#f4f0e4', '#f2b8c6', '#f5cf5e', '#6b9444', '#93b85c']), .08, 0), sub=1)
    return k
def hag():
    """女巫：脸朝镜头仰着，绿脸大鼻子，歪帽子往后倒，拄扫帚"""
    k = Kit('hag', 91); D = mat('#7a46a8', .08, .16); G = mat('#a9d862', .05, .12); H = mat('#5b3488', .06, .14); O = mat('#ff9a3c', .05, .1); W = mat('#e4dff0', .05, .1)
    k.lathe([(0, 0), (.36, 0), (.38, .05), (.28, .28), (.2, .46), (.14, .52), (0, .54)], D, 18, wob=.06); k.lathe([(.37, .02), (.395, .06), (.365, .1)], O, 18); k.tube([(.14, -.15, .44), (0, -.22, .4), (-.14, -.15, .44)], .03, O, 8)
    k.ball(.235, (0, -.1, .66), G, (1.05, .95, .95), 2); k.lathe([(.065, 0), (.045, .1), (.03, .17), (0, .22)], G, 10, M=Matrix.Translation((0, -.29, .68)) @ Matrix.Rotation(1.75, 4, 'X')); k.ball(.022, (.02, -.47, .69), mat('#6d9a34', 0, 0), sub=1)
    for s in (-1, 1): k.ball(.06, (s * .095, -.285, .745), mat('#fff3b0', 0, 0), sub=2); k.ball(.028, (s * .088, -.338, .755), mat('#1b1526', 0, 0), sub=1); k.tube([(s * .17, 0, .44), (s * .3, -.16, .38), (s * .27, -.3, .42)], .06, D, 8); k.ball(.06, (s * .27, -.32, .43), G, sub=1); k.tube([(s * .2, -.04, .8), (s * .26, -.06, .62), (s * .24, -.04, .48)], .05, W, 7)
    k.tube([(-.08, -.315, .575), (0, -.33, .555), (.09, -.31, .585)], .014, mat('#3d5a1c', 0, 0), 6)
    M = Matrix.Translation((0, .1, .82)) @ Matrix.Rotation(-.55, 4, 'X')
    k.lathe([(0, .0), (.3, -.01), (.33, .005), (.3, .03), (.19, .05), (.16, .2), (.1, .36), (0, .4)], H, 18, M=M, wob=.05); k.lathe([(.196, .05), (.2, .1), (.184, .12)], O, 18, M=M); k.tube([(0, .28, 1.13), (.05, .33, 1.24), (.17, .36, 1.26), (.24, .35, 1.18)], .055, H, 8)
    k.tube([(.31, -.36, 0), (.29, -.33, .45), (.27, -.32, .98)], .024, mat('#a8703f', .06, .12), 6); k.lathe([(.03, .1), (.1, .0), (.14, -.12), (.05, -.15)], mat('#f0c05c', .1, .2, 8), 9, M=Matrix.Translation((.315, -.36, .16)))
    return k
def spring():
    """会冒泡的喷泉：石盆里一座水柱"""
    k = Kit('spring', 92); S = mat('#b4abd0', .07, .16); W = mat('#58c4ee', 0, .1, 3)
    k.lathe([(.74, 0), (.80, .05), (.80, .2), (.74, .24), (.66, .2), (.64, .1)], S, 28); k.lathe([(0, .17), (.66, .17)], W, 24); k.lathe([(.15, .1), (.11, .3), (.16, .4), (.36, .46), (.38, .53)], S, 20); k.tube([(.37 * math.cos(6.2832 * j / 24), .37 * math.sin(6.2832 * j / 24), .55) for j in range(25)], .045, S, 8); k.lathe([(0, .56), (.34, .545)], W, 18); k.ball(.13, (0, 0, .6), mat('#c9f1ff', 0, .05), (1, 1, 1.25), 2)
    for j in range(8): a = 6.283 * j / 8; k.ball(.06, (.77 * math.cos(a), .77 * math.sin(a), .25), mat('#e6b450', 0, .06), sub=1); k.ball(.035, (.24 * math.cos(a), .24 * math.sin(a), .55), mat('#d8f6ff', 0, 0), sub=1)
    return k
def boot():
    """塔走路时伸出来的脚：条纹袜子和尖头靴。原点在脚底，朝 +z 走"""
    k = Kit('boot', 83); L = mat('#6b3f2a', .05, .14); Y = mat('#e6b450', 0, .08)
    for j in range(6): k.lathe([(.105, .2 + j * .09), (.115, .245 + j * .09), (.105, .29 + j * .09)], mat('#f4ead2' if j % 2 else '#c8473f', .02, .1), 12)
    k.lathe([(.15, .1), (.165, .2), (.17, .27), (.13, .29)], L, 12); k.lathe([(.165, .25), (.19, .27), (.165, .31)], Y, 12)
    k.ball(.17, (0, -.1, .09), L, (.85, 1.5, .55), 2); k.ball(.07, (0, -.36, .15), L, (.8, 1.1, .9), 2); k.ball(.04, (0, -.42, .21), Y, sub=1); k.box((.27, .5, .05), (0, -.09, .02), m=mat('#3d2319', .05, .1), bevel=.02)
    return k
def raven():
    """渡鸦的身子；翅膀另做，好让它扇"""
    k = Kit('raven', 81); b = mat('#2d2a45', .05, .12); k.ball(.16, (0, 0, .2), b, (.85, 1.5, .9), 2); k.ball(.115, (0, -.2, .31), b, sub=2); k.lathe([(.05, 0), (.03, .08), (0, .15)], mat('#e6a640', 0, .05), 7, M=Matrix.Translation((0, -.29, .31)) @ Matrix.Rotation(1.75, 4, 'X'))
    for s in (-1, 1): k.ball(.03, (s * .07, -.28, .35), mat('#ffe08a', 0, 0), sub=1); k.ball(.015, (s * .078, -.302, .353), mat('#1b1526', 0, 0), sub=1); k.tube([(s * .06, 0, .1), (s * .06, -.02, 0)], .012, mat('#e6a640', 0, .05), 5)
    for j in (-1, 0, 1): k.box((.07, .26, .02), (j * .05, .32, .19), (.25, 0, -j * .22), b, .01)
    return k
def wing():
    k = Kit('wing', 82); b = mat('#2d2a45', .08, .12)   # 朝 +x 伸出去
    k.ball(.1, (.1, 0, 0), b, (1.5, .9, .28), 2)
    for j in range(5): L = .34 - .045 * j; k.box((L, .075, .016), (.16 + L / 2 - .02 * j, -.05 + .055 * j, -.004 * j), (0, 0, -.12 - .16 * j), b, .008, taper=.9)
    return k
A = {'center': center, 'raven': raven, 'wing': wing, 'boot': boot, 'hag': hag, 'spring': spring, **T, 'keep': castle, **{w: (lambda w=w: wizard(w)) for w in WZ}, 'isle': lambda: isle(False, 'isle', 51), 'isles': lambda: isle(True, 'isles', 52), 'bridge': bridge}
PX = {'keep': 768, 'center': 640, 'raven': 128, 'wing': 64, 'boot': 128, 'hag': 256, 'spring': 256, 'bridge': 128, 'isle': 384, 'isles': 384, **{w: 256 for w in WZ}}
if __name__ == '__main__':
    try: geo = pickle.load(open(out + '/geo.pkl', 'rb'))
    except Exception: geo = {}
    for n, f in A.items():
        if only and n not in only: continue
        kit._m.clear(); reset(); geo[n] = f().bake(out, PX.get(n, 512), ground=n[0] in 'tkw')
    pickle.dump(geo, open(out + '/geo.pkl', 'wb')); write(out + '/models.bin', geo); print(os.path.getsize(out + '/models.bin') // 1024, 'KB')
