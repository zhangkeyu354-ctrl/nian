"""事件牌、蛮族来袭的牌、快速旅程的牌面：python3 events.py 输出目录 [名字…]"""
import sys, math, os, random
import cards, knights, sea, props, pieces, tiles, progs, folk, lands
from kit import *
from cards import group, ground, view, tufts, petals, firs, peaks, treeline, pennant, flat
from knights import stick
from progs import box, cyl, glow, dome0, seas, night, coins, crate, barrel, hood, W, WL, WD, G, IR, ST, LAMP
pi = math.pi
GR = ("#8cc23c", "#a5cf4c", "#5f9a2c"); FL = ("#ffffff", "#f6d24b", "#e8683a")
def sun(x=1.5, z=3.5, r=1.0, c="#fff0b8", e=2.6): prim("ball", mat("sun" + c, c, 1, emit=e), (x, 10.5, z), (r, .2, r))
def man(c, lv, x, y, s=3.0, yaw=0, on=True): group(lambda: dome0(c, lv, on), (x, y, -.12), s, yaw)
def barb(k, x, y, s=3.2, yaw=0, tilt=0): e = group(lambda: knights.barbarian(k), (x, y, -.02), s, yaw); e.rotation_euler = (tilt, 0, yaw); return e
def thief(x, y, s=3.3, yaw=0, tilt=(0, 0)): e = group(lambda: pieces.robber(), (x, y, 0), s, yaw); e.rotation_euler = (*tilt, yaw); return e
def horseman(c, x, y, s=3.0, yaw=0, tilt=0): e = group(lambda: folk.cavalry(c), (x, y, -.06 * s), s, yaw); e.rotation_euler = (tilt, 0, yaw); return e
def dirt(seed, w=1.0, c=("#c9a468", "#b98f56"), y0=-1.7, y1=7, f=lambda y: 0):
    """一条土路"""
    v = []; fs = []; N = 120; m = mat("dirt" + c[0], c[0], .95, bump=1.2, scale=26)
    for i in range(N + 1): y = y0 + (y1 - y0) * i / N; [v.append((f(y) + s * w * .5 * (1 + .07 * math.sin(i * .55 + s * 2 + seed) + .05 * math.sin(i * 1.31 + s * 3 + seed)), y, float(cards.GH(f(y) + s * w * .5, y)) + .035 * (1 - s * s) + .012)) for s in (-1, -.4, .4, 1)]
    for i in range(N): fs += [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for j in range(3)]
    mesh("dirt", v, fs, m)
def fence(x0, x1, y, h=.42):
    n = max(1, round((x1 - x0) / .42))
    for i in range(n + 1): x = x0 + (x1 - x0) * i / n; box(WL(), x, y, h / 2, .07, .07, h, (0, 0, .1 * (i % 3 - 1)), .012)
    for z in (.18, .34): box(W(), (x0 + x1) / 2, y - .04, z, x1 - x0 + .1, .03, .06, (0, .02, 0), .01)
def puff(x, y, z, s, c="#e9d3a4"):
    """扬起的尘土：一团半透明的小球，越往外越淡"""
    rng = random.Random(int(x * 100 + y * 10)); ms = []
    for i, al in enumerate((.30, .20, .11)):
        m = mat("puff%d" % i + c, c, 1, emit=.10); q = m.node_tree.nodes.get("Principled BSDF"); q.inputs["Alpha"].default_value = al; ms.append(m)
    for i in range(26): t = i / 26; a = rng.random() * 6.3; d = t * .42 * s; R = rng.uniform(.15, .30) * s * (1 - .35 * t); prim("ball", ms[min(2, int(t * 3))], (x + math.cos(a) * d, y + rng.uniform(-.1, .1) * s, z + abs(math.sin(a)) * d * .75), (R, R, R * .9), seg=18)
# ---------- 十二种事件 ----------
def day(p):
    ground("#8ec63f", "#6aa832", "#57a9de", "#fdf0c4"); sun(); dirt(1, .7, f=lambda y: .25 * math.sin(y * .8)); group(lambda: pieces.settlement("orange"), (-.42, 1.7, 0), 3.5, .15); group(lambda: pieces.settlement("blue"), (1.5, 4.8, .2), 3.0, -.2); treeline(4, ((-2.1, 3.4, 1.5), (1.55, 2.3, 1.05), (-.4, 6.2, 1.6))); fence(.55, 1.9, .35); fence(-2, -1.0, .1)
    line = [(.45, 1.2), (1.35, 1.35)]; [stick(W(), (x, y, 0), (x, y, .95), .022, 8) for x, y in line]; stick(mat("rope", "#e8d9b0", .9), (.45, 1.2, .92), (1.35, 1.35, .92), .008, 6); [box(mat("cloth" + c, c, .9, bump=.2), .58 + i * .21, 1.22 + i * .035, .74, .17, .012, .32, (0, .03 * (i % 2), .15), .004) for i, c in enumerate(("#fbf6ea", "#d8402a", "#fbf6ea", "#3f86c8"))]
    tufts(41, GR, 330, keep=lambda x, y: abs(x - .25 * math.sin(y * .8)) > .42); petals(41, FL, 120, lambda x, y: abs(x - .25 * math.sin(y * .8)) > .45 and y < 1); view(p, (0, .35, .80), 5.2, 13, 25)
def calm(p):
    seas(.2, "#8fcbe6", "#ffe9bd", "#2c9cb8"); sun(-1.6, 2.7, 1.2, "#ffe7a0", 2.2); group(lambda: sea.ship("blue", 1), (.25, 1.0, -.04), 3.0, .1); group(lambda: sea.ship("orange", 1), (-1.55, 4.6, 0), 2.4, -.1); group(lambda: sea.ship("green", 1), (1.9, 6.4, 0), 2.2, 0)
    for i in range(12): box(W() if i % 2 else WL(), -.35 + i * .17 - .9, -.62, .22, .155, .72, .05, (0, 0, .02 * (i % 3 - 1)), .01)
    [cyl(WD(), x, y, .12, .12, .62, bv=.015) for x in (-1.15, -.2, .72) for y in (-.95, -.32)]; barrel(-.85, -.62, .25, .62); crate(-.38, -.55, .25, .40, .2); crate(-.30, -.62, .60, .28, -.3)
    [group(lambda: (prim("ball", mat("gull", "#fdfdf8", .7), (0, 0, .10), (.11, .20, .10)), prim("ball", mat("gull", "#fdfdf8", .7), (0, -.10, .17), (.08, .08, .08)), prim("cone", mat("beak", "#e8a020", .5), (0, -.16, .17), (.03, .03, .06), (pi / 2, 0, 0), seg=8)), (x, y, z), 1.3, r) for x, y, z, r in ((.45, -.6, .22, .25), (.72, -.95, .43, -.4), (-1.15, -.95, .43, .9))]; view(p, (0, .3, .72), 5.4, 14, 25)
def conflict(p):
    ground("#b0a548", "#9a7a3a", "#d5744a", "#ffd38a", warm=(1, .74, .46)); peaks(((-3.2, 9, 3.2, 2.6), (3.0, 9.5, 3.4, 3.0)))
    for k, (x, y, s, r) in enumerate(((-.55, .15, 2.9, 1.0), (-1.25, 2.6, 2.3, .8))): man("blue", 3 if k else 1, x, y, s, r)
    for k, (x, y, s, r) in enumerate(((.55, .15, 2.9, -1.0), (1.25, 2.6, 2.3, -.8))): man("red", 3 if k else 1, x, y, s, r)
    pennant(-.62, 3.4, 2.5, "#2a5fc4", .8); pennant(.25, 3.8, 2.5, "#b3201a", .8); m = mat("spk", "#fff0a8", .4, emit=9); [prim("ball", m, (.0 + math.cos(i * 1.3) * (.10 + .02 * i), -.18, .98 + math.sin(i * 1.3) * (.10 + .02 * i)), (.035,) * 3, seg=8) for i in range(9)]; glow(0, -.4, 1.0, 14, (1, .8, .4)); puff(-.3, -.3, .05, .8); puff(.4, -.25, .05, .8); tufts(43, ("#a8a04a", "#c0a84a", "#8f8a3a"), 200, keep=lambda x, y: abs(x) > .5); view(p, (0, .3, .80), 5.1, 10, 25)
def quake(p):
    ground("#a39a58", "#8a7a4a", "#8a7f8a", "#e8c49a", warm=(1, .80, .60)); st = [mat("qr%d" % i, c, .95, bump=1, scale=14) for i, c in enumerate(("#9a8a74", "#7d6f60", "#b3a288"))]; rng = random.Random(4); dk = mat("deep", "#1c120e", 1); hot = mat("deep2", "#5a2c1c", 1)
    P = [(-.75, -1.7), (-.35, -1.0), (.12, -.55), (-.12, .05), (.30, .7), (.05, 1.5), (.45, 2.6), (.25, 4.2)]; W0 = [.52, .60, .50, .42, .34, .26, .18, .06]; v = []; f = []
    for (x, y), w in zip(P, W0): z = .03; v += [(x - w / 2 - .06, y, z), (x - w * .35, y, z + .004), (x + w * .35, y, z + .004), (x + w / 2 + .06, y, z)]
    for i in range(len(P) - 1): a = i * 4; f += [(a + j, a + j + 1, a + j + 5, a + j + 4) for j in range(3)]
    mesh("crack", v, f, dk, False); [blobk(rng.choice(st), x + s * (w / 2 + rng.uniform(.02, .16)), y + rng.uniform(-.3, .3), rng.uniform(.10, .26), rng) for (x, y), w in zip(P[:7], W0) for s in (-1, 1) for _ in range(4)]
    e = group(lambda: pieces.settlement("red"), (-.80, 1.7, -.05), 3.0, .1); e.rotation_euler = (.05, -.22, .1); e = group(lambda: pieces.settlement("green"), (1.35, 3.2, -.05), 3.0, 0); e.rotation_euler = (0, .20, 0); group(folk.rubble, (.95, .2, .02), 2.4, .3)
    for i in range(6): box(rng.choice(st), .75 + i * .10, -.95 + i * .05, .16 + .04 * i, .34, .30, .10, (rng.uniform(-.5, .5), .35 + .1 * i, i), .02)
    [puff(x, y, .1, s, "#cdb692") for x, y, s in ((-1.4, .5, 1.1), (1.5, 1.8, 1.3), (-.2, 3.2, 1.4))]; tufts(44, ("#8f8a4a", "#a8984a"), 140, keep=lambda x, y: abs(x) > .7); view(p, (0, .4, .62), 5.2, 17, 25)
def blobk(m, x, y, s, rng): o = prim("box", m, (x, y, s * .32), (s, s * rng.uniform(.7, 1.1), s * rng.uniform(.6, .9)), (rng.uniform(-.5, .5), rng.uniform(-.5, .5), rng.random() * 3), bevel=s * .16); return o
def plague(p):
    night("#6f9a7a", "#22413f", "#4a5a48"); group(lambda: pieces.city("white"), (.75, 3.4, 0), 3.3, -.2); e = group(lambda: hood("#23302f", "#141c1d"), (-.25, .1, 0), 1.35, .12); bone = mat("bone", "#efe2c2", .6, bump=.2)
    prim("cone", bone, (-.29, -.50, 1.40), (.22, .22, .62), (pi / 2 + .28, 0, .12), seg=20, r2=.05); [prim("torus", IR(), (-.27 + s * .10, -.24, 1.53), (.15, .15, .3), (pi / 2, 0, 0), r2=.02) for s in (-1, 1)]; stick(WD(), (.38, -.40, 0), (.34, -.34, 1.62), .035, 10); stick(WD(), (.34, -.34, 1.60), (.72, -.44, 1.66), .025, 8); cyl(IR(), .70, -.44, 1.42, .20, .05); prim("ball", mat("gl", "#a8ff8a", .4, emit=9), (.70, -.44, 1.28), (.17, .17, .24)); cyl(IR(), .70, -.44, 1.14, .20, .05); glow(.70, -.6, 1.25, 26, (.55, 1, .45)); glow(-.9, -.8, .3, 8, (.5, .9, .5))
    [puff(x, y, .05, s, "#7fae86") for x, y, s in ((-1.4, 1.2, 1.7), (1.6, 1.6, 1.8), (-.9, 2.6, 2.0), (1.0, -.3, .8), (-1.2, -.5, .9))]; barrel(1.12, .35, 0, .8); tufts(45, ("#55684a", "#46583f"), 160, keep=lambda x, y: math.hypot(x, y) > .6); view(p, (0, .1, .92), 4.9, 9, 25)
def basket(x, y, z, s=1): group(lambda: (cyl(WL(), 0, 0, .14, .46, .28, bv=.03), prim("torus", W(), (0, 0, .28), (.48, .48, .4), r2=.06), prim("torus", W(), (0, 0, .30), (.42, .50, .4), (pi / 2, 0, 0), r2=.035), [prim("ball", mat("ap" + c, c, .4, coat=.6), (math.cos(i * 1.2) * .12, math.sin(i * 1.2) * .12, .30 + (i % 2) * .05), (.15,) * 3) for i, c in enumerate(("#d8402a", "#e8902a", "#d8402a", "#9cc23c", "#e0582e"))]), (x, y, z), s)
def good(p):
    ground("#8ec63f", "#6aa832", "#6bb4de", "#fff0c8"); sun(1.4, 3.7, .9); group(lambda: pieces.settlement("blue"), (-1.15, 1.9, 0), 3.4, .25); group(lambda: pieces.settlement("red"), (1.20, 2.0, 0), 3.4, -.25); man("blue", 1, -.62, .0, 3.0, .75, False); man("red", 1, .66, .0, 3.0, -.75, False); basket(.02, -.32, 0, 1.15); group(props.wool, (.05, .55, 0), .75, .2)
    fence(-2.0, -.5, 1.05); fence(.5, 2.0, 1.05); treeline(6, ((0, 4.6, 1.5), (-2.4, 4.4, 1.5), (2.5, 4.2, 1.4))); [prim("ball", mat("lan" + c, c, .5, emit=1.2), (x, 1.5 - .1 * abs(x), 1.9 - .22 * math.cos(x * 1.3)), (.13, .13, .15)) for x, c in zip([-.9 + i * .3 for i in range(7)], ("#ffd45e", "#e8683a", "#6bc0e0") * 3)]; stick(mat("rope", "#e8d9b0", .9), (-1.0, 1.4, 1.78), (1.0, 1.4, 1.78), .008, 6); tufts(46, GR, 300, keep=lambda x, y: abs(x) > .3 or y < -.6); petals(46, FL, 110, lambda x, y: y < .8 and math.hypot(x, y + .3) > .4); view(p, (0, .25, .78), 5.2, 12, 25)
def help_(p):
    ground("#94c044", "#7aa23a", "#62b0d6", "#ffe8bc"); group(lambda: pieces.frame(), (-.1, 1.25, 0), 3.9, .1); man("orange", 1, -.95, .15, 2.9, .5, False); man("green", 1, .98, .05, 2.9, -.6, False); group(props.wood, (.10, -.55, 0), .80, .1); group(props.brick, (-.48, -.95, 0), .55, .3); st = WL()
    [stick(W(), (.62 + s * .13, .75, 0), (.40 + s * .13, 1.15, 1.55), .026, 8) for s in (-1, 1)]; [stick(st, (.60 - i * .032 - .13, .79 + i * .058, .20 + i * .22), (.60 - i * .032 + .13, .79 + i * .058, .20 + i * .22), .018, 8) for i in range(6)]; group(lambda: pieces.settlement("white"), (1.7, 4.8, .2), 3.0, -.1); treeline(7, ((-2.0, 3.2, 1.4), (2.4, 3.0, 1.2))); pennant(-1.4, 1.4, 1.9, "#e87a12", .6); tufts(47, GR, 280, keep=lambda x, y: abs(x) > .55 or y < -1.2); petals(47, FL, 80, lambda x, y: abs(x) > .7 and y < .4); view(p, (0, .3, .76), 5.2, 14, 25)
def sheaf(at):
    """一捆麦子，做一次，其余照着复制"""
    x, y, s, r = at[0]; e = group(props.wheat, (x, y, 0), s, r); kids = list(e.children_recursive)
    for x, y, s, r in at[1:]:
        e2 = e.copy(); bpy.context.collection.objects.link(e2); e2.location = (x, y, 0); e2.scale = (s,) * 3; e2.rotation_euler = (0, 0, r); m = {e: e2}
        for k in kids: q = k.copy(); bpy.context.collection.objects.link(q); m[k] = q
        for k in kids: m[k].parent = m.get(k.parent); m[k].matrix_parent_inverse = k.matrix_parent_inverse
def year(p):
    ground("#d8b545", "#c79a35", "#6fb8dc", "#fff0c0"); sun(-1.4, 3.7, 1.0); sheaf(((-.95, .9, 2.0, .2), (1.0, 1.0, 2.0, -.2), (.05, 1.7, 2.3, 0))); box(W(), 0, -.05, .46, 1.75, .72, .08, bv=.015); [box(WD(), x, y, .22, .09, .09, .44, bv=.01) for x in (-.76, .76) for y in (-.32, .22)]; box(mat("cloth", "#fbf3df", .9, bump=.2), 0, -.05, .505, .72, .74, .012, bv=.004); box(mat("cloth", "#fbf3df", .9, bump=.2), 0, -.418, .38, .72, .014, .26, bv=.004)
    bread = mat("bread", "#c98a3e", .7, bump=.4, scale=20); prim("ball", bread, (-.48, -.05, .60), (.42, .26, .24)); [box(mat("cut", "#8a5722", .8), -.58 + i * .1, -.05, .715, .02, .16, .012, (0, 0, .4)) for i in range(3)]; basket(.42, .02, .50, .85); cyl(mat("chs", "#f0c040", .5, coat=.3), -.04, -.10, .57, .32, .14, bv=.02); prim("ball", mat("pmk", "#e0761c", .6, bump=.2), (-.90, -.55, .18), (.50, .50, .38)); cyl(mat("stem", "#5a7a2a", .9), -.90, -.55, .40, .06, .12); prim("ball", mat("pmk", "#e0761c", .6, bump=.2), (-.55, -.85, .12), (.32, .32, .25)); barrel(.98, -.40, 0, .85); group(props.wool, (.45, -.85, 0), .7, .3)
    group(lambda: pieces.settlement("red"), (-1.2, 5.2, .2), 3.4, .1); treeline(8, ((1.6, 4.6, 1.6), (.4, 6.0, 1.5))); [pennant(x, 1.4, 2.1, c, .5) for x, c in ((-1.45, "#d8402a"), (1.0, "#2f8f3f"))]; tufts(48, ("#e0bd4a", "#c9a53a", "#a8b840"), 300, keep=lambda x, y: abs(x) > .95 or y > 1.2 or y < -1.0); petals(48, FL, 60, lambda x, y: abs(x) > 1 or y < -1.0); view(p, (0, .2, .74), 5.1, 15, 25)
def robber(p):
    night(); group(lambda: pieces.city("orange"), (1.05, 4.0, 0), 3.2, -.2); thief(-.22, .1, 3.9, .15); coins(9, ((.62, -.42, 0, 6), (.92, -.10, 0, 4), (.35, -.85, 0, 3))); wallbit = progs.wallbit; wallbit(-2.6, -.95, 1.7, 1.2, 3); glow(.9, -.9, .9, 16, (1, .70, .38)); prim("ball", LAMP(), (1.18, .35, .92), (.16, .16, .22)); cyl(IR(), 1.18, .35, 1.08, .22, .05); cyl(IR(), 1.18, .35, .76, .22, .05); stick(IR(), (1.18, .55, 0), (1.18, .55, 1.30), .03, 8); stick(IR(), (1.18, .55, 1.28), (1.18, .35, 1.22), .02, 8); glow(1.1, .1, .9, 10); tufts(49, ("#4a6a58", "#3d5a50"), 200, keep=lambda x, y: math.hypot(x, y) > .5); view(p, (0, .15, .92), 4.8, 9, 25)
def flee(p):
    ground("#e6c98a", "#d5ae68", "#7fc4e0", "#fff0c4"); sun(1.6, 3.6, 1.1); lands_palm(-1.4, 2.4, 1.15); lands_palm(1.75, 3.4, 1.0); thief(.02, .15, 3.3, -.85, (.16, .10)); [puff(x, y, .06, s) for x, y, s in ((.72, -.05, .9), (1.12, .1, .75), (1.5, .25, .6))]; coins(10, ((.70, -.55, 0, 3), (1.1, -.40, 0, 2), (1.45, -.2, 0, 2))); man("blue", 1, 1.35, 1.7, 2.5, -1.0); man("red", 1, .65, 2.6, 2.5, -1.0)
    rk = mat("drk", "#b98a5a", .95, bump=1, scale=10); [blobk(rk, x, y, s, random.Random(int(s * 99))) for x, y, s in ((-1.3, .2, .45), (-1.55, .55, .3), (1.3, 5, 1.2), (-1.9, 6, 1.6))]; tufts(50, ("#c9b458", "#a8a048"), 60, keep=lambda x, y: abs(x) > .9); view(p, (0, .3, .82), 5.0, 11, 25)
def lands_palm(x, y, s):
    tr = mat("ptr", "#9a6c40", .9, bump=1, scale=18); lf = [mat("plf%d" % i, c, .8, bump=.3) for i, c in enumerate(("#3f8f3c", "#5aa844"))]; pts = [(x + .05 * i * i * .12 * s, y, i * .28 * s) for i in range(7)]; [stick(tr, a, b, (.085 - i * .006) * s, 12) for i, (a, b) in enumerate(zip(pts, pts[1:]))]; X, Y, Z = pts[-1]
    for k in range(9):
        a = k / 9 * 2 * pi; v = []; f = []; K = 8
        for i in range(K + 1): t = i / K; r = t * .85 * s; z = Z + (.28 * math.sin(t * 2.2) - .55 * t * t) * s; w = .13 * math.sin(pi * min(1, t * .9 + .1)) * s; ca, sa = math.cos(a), math.sin(a); v += [(X + ca * r - sa * w, Y + sa * r + ca * w, z - .04 * s), (X + ca * r, Y + sa * r, z), (X + ca * r + sa * w, Y + sa * r - ca * w, z - .04 * s)]
        for i in range(K): q = i * 3; f += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
        o = mesh("frond", v, f, lf[k % 2]); o.modifiers.new("t", "SOLIDIFY").thickness = .008
    [prim("ball", mat("coco", "#6a4322", .8), (X + .07 * math.cos(i * 2.1) * s, Y + .07 * math.sin(i * 2.1) * s, Z - .06 * s), (.12 * s,) * 3, seg=14) for i in range(3)]
def joust(p):
    ground("#a9bf52", "#c4a55c", "#58a8da", "#fff0c4"); sun(0, 4.2, .8); horseman("blue", -.74, .25, 3.0, .25); horseman("red", .80, .95, 2.9, pi - .25)
    for i in range(9): box(WL() if i % 2 else W(), -2.0 + i * .5, .62, .30, .46, .05, .10, bv=.01); box(mat("jst%d" % (i % 2), ("#b3201a", "#fbf3df")[i % 2], .8), -2.0 + i * .5, .62, .42, .48, .055, .11, bv=.01); box(WD(), -1.75 + i * .5, .62, .22, .06, .07, .44, bv=.01)
    for s in (-1, 1):
        for i in range(5): box((mat("tnt1", "#2a5fc4", .8), mat("tnt2", "#fbf3df", .8))[i % 2] if s < 0 else (mat("tnt3", "#b3201a", .8), mat("tnt2", "#fbf3df", .8))[i % 2], s * (1.05 + i * .22), 3.0, .62, .22, .5, 1.24, bv=.01)
        prim("cone", mat("tnt1", "#2a5fc4", .8) if s < 0 else mat("tnt3", "#b3201a", .8), (s * 1.5, 3.0, 1.55), (1.5, 1.0, .65), seg=8, smooth=False)
    [pennant(x, 2.4, h, c, .7) for x, h, c in ((-.6, 2.5, "#2a5fc4"), (-1.7, 2.1, "#e0a92c"), (.95, 2.1, "#e0a92c"), (.05, 2.7, "#b3201a"))]; [puff(x, y, .04, .6) for x, y in ((-1.3, .1), (1.45, .7))]; tufts(51, GR, 220, keep=lambda x, y: y < -.25 or y > 1.6); petals(51, FL, 80, lambda x, y: y < -.5); view(p, (0, .35, .82), 5.3, 12, 25)
def trade(p):
    ground("#97c24a", "#7aa83a", "#5fb0dc", "#ffecc0"); F = lambda y: .55 * math.sin(y * .55 + .3) - .15; dirt(3, .95, f=F); group(lambda: folk.cart("green"), (-.22, .1, 0), 2.6, -.38); group(lambda: folk.cart("green"), (.55, 2.9, .1), 1.9, -.9); group(lambda: pieces.city("green"), (-.55, 5.6, .2), 3.2, .1); [box(WD(), 1.05, .55, .5, .07, .07, 1.0, bv=.01), box(WL(), 1.22, .50, .86, .52, .05, .16, (0, -.08, .1), .02), box(WL(), .88, .50, .66, .48, .05, .15, (0, .08, -.1), .02)]
    barrel(-1.15, .75, 0, .8); crate(-1.35, .25, 0, .42, .2); treeline(9, ((-2.0, 3.2, 1.4), (2.2, 3.4, 1.5), (1.9, 1.6, .9))); coins(11, ((.55, -.90, 0, 5), (.80, -.70, 0, 3))); tufts(52, GR, 280, keep=lambda x, y: abs(x - F(y)) > .62); petals(52, FL, 90, lambda x, y: abs(x - F(y)) > .62 and y < 1); view(p, (0, .3, .70), 5.2, 15, 25)
# ---------- 蛮族来袭、运货 ----------
def levy(p):
    ground("#8fb640", "#74a034", "#5fa8d8", "#ffe6b8"); group(lambda: lands.keep(1.0), (.35, 3.6, 0), 2.7, 0); man("blue", 3, -.12, .35, 2.55, .15); dirt(5, .8, ("#d3bd8e", "#b9a070"), f=lambda y: .15 * y * .4); [pennant(x, y, h, "#2a5fc4", .7) for x, y, h in ((-1.35, 1.3, 2.2), (.75, 1.6, 2.4))]; m = G(); [prim("ball", mat("spkg", "#ffe9a0", .4, emit=6), (-.05 + math.cos(a) * .98, .9, 1.25 + math.sin(a) * .85), (.05,) * 3, seg=8) for a in [i / 9 * pi for i in range(10)]]; man("blue", 1, 1.12, .2, 2.3, -.4); man("blue", 1, -1.12, .2, 2.3, .4); tufts(53, GR, 280, keep=lambda x, y: abs(x) > .45); petals(53, FL, 90, lambda x, y: abs(x) > .5 and y < 0); view(p, (0, .25, .92), 5.0, 9, 25)
def swift(p):
    ground("#9cbf4a", "#b8a34a", "#5fa9d8", "#ffe4b0"); horseman("blue", .02, .05, 3.35, -.45, .10); dirt(6, 1.0, f=lambda y: .2 * y); [puff(x, y, .05, s) for x, y, s in ((-.9, .55, 1.0), (-1.3, .8, .9), (-.6, .85, .8))]; peaks(((-3, 9, 3, 2.4), (2.6, 9.4, 3.2, 2.9))); treeline(10, ((-2.0, 3.6, 1.4), (1.9, 2.8, 1.2))); group(lambda: pieces.settlement("blue"), (1.3, 5.2, .2), 3, 0); tufts(54, GR, 260, keep=lambda x, y: abs(x - .2 * y) > .6); petals(54, FL, 70, lambda x, y: abs(x) > .7 and y < 0); view(p, (0, .2, 1.0), 5.1, 9, 25)
def seize(p):
    ground("#c9b06a", "#a8954a", "#6fb0d0", "#ffe6bc"); barb(0, -.08, .1, 4.0, .1); rp = mat("rope", "#d9b878", .9, bump=.6, scale=40); [prim("torus", rp, (-.08, .08, z), (w, w * .86, .5), (.05, .06 * (i % 2 * 2 - 1), 0), r2=.07) for i, (z, w) in enumerate(((.62, .80), (.74, .80), (.86, .78)))]; stick(rp, (.30, -.05, .72), (1.05, .35, .85), .028, 10); man("blue", 1, 1.05, .45, 2.7, -.5); man("blue", 3, -1.35, 2.2, 2.3, .4); group(lambda: knights.longship(-2.2), (-.9, 5.4, -.1), 3.0, 0); box(IR(), -.62, -.72, .05, .46, .10, .05, (0, 0, .5), .01); tufts(55, ("#b8a84a", "#9a9a44"), 180, keep=lambda x, y: math.hypot(x, y) > .6); view(p, (0, .2, .90), 5.0, 10, 25)
def turn(p):
    ground("#b5a55a", "#98904a", "#c9808a", "#ffd9a8", warm=(1, .80, .58)); barb(1, -.42, .1, 3.7, .35); barb(2, .95, 1.4, 3.0, -.1); barb(0, -1.35, 1.6, 2.9, .3); pole = WL(); stick(pole, (.52, -.12, 0), (.42, -.05, 1.90), .035, 10); K = 14; v = []; f = []
    for i in range(K + 1): [v.append((.44 + i / K * .95, -.06 - .09 * math.sin(i / K * 5), 1.84 - j * .30 - .10 * i / K + .02 * math.sin(i + j))) for j in range(3)]
    for i in range(K): f += [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for j in range(2)]
    mesh("wflag", v, f, mat("wflag", "#fdf8ea", .85, bump=.2)).modifiers.new("t", "SOLIDIFY").thickness = .012; coins(12, ((.35, -.72, 0, 9), (.70, -.52, 0, 6), (.02, -.95, 0, 4))); group(lambda: folk.gcoin(), (.95, -.35, 0), 1.7, .3); pennant(-1.6, 3.0, 2.2, "#7a1f24", .7); tufts(56, ("#a89a4a", "#b8a85a"), 180, keep=lambda x, y: math.hypot(x, y) > .7); view(p, (.02, .2, .92), 5.0, 10, 25)
def journey(p):
    ground("#93c044", "#76a436", "#57a9de", "#fff0c8"); sun(-1.5, 3.6, 1.0); F = lambda y: .35 * math.sin(y * .5); dirt(7, 1.15, f=F); e = group(lambda: folk.cart("red"), (-.12, .15, .03), 2.95, -.50); e.rotation_euler = (0, -.05, -.50); [puff(x, y, .05, s) for x, y, s in ((-1.05, .75, 1.0), (-1.4, 1.0, .9), (-.7, 1.1, .8))]; box(ST(), 1.2, .9, .35, .32, .22, .70, (0, 0, .1), .05); treeline(11, ((-2.1, 4, 1.5), (2.0, 3.0, 1.3), (.9, 6, 1.5))); group(lambda: pieces.settlement("orange"), (-.9, 5.6, .2), 3.0, .1); tufts(57, GR, 300, keep=lambda x, y: abs(x - F(y)) > .7); petals(57, FL, 110, lambda x, y: abs(x - F(y)) > .7 and y < .8); view(p, (0, .25, .78), 5.1, 13, 25)
EV = {"day": day, "calm": calm, "conflict": conflict, "quake": quake, "plague": plague, "good": good, "help": help_, "year": year, "robber": robber, "flee": flee, "joust": joust, "trade": trade}; WC = {"levy": levy, "swift": swift, "seize": seize, "turn": turn}
JOBS = {**{"ev-" + k: f for k, f in EV.items()}, **{"wc-" + k: f for k, f in WC.items()}, "dev-swift": journey}
def back(k):
    """牌背：换底色，正中换成太阳（事件）或交叉的剑（蛮族来袭）"""
    old = cards.mat; keep = cards.mesh; C = {"event": "#5b3a78", "war": "#7a1f1a"}[k]
    def m2(n, c=None, *q, **w): return old(n + k if n.startswith("bk") else n, {"bkr": "#f3d58a" if k == "event" else "#26262e"}.get(n, C) if n.startswith("bk") and n != "bkc" else c, *q, **w)
    fr = cards.FRAMES["back"]; cards.FRAMES["back"] = (("#33204a", "#4a1210")[k == "war"], fr[1]); cards.mat = m2; cards.mesh = lambda n, *q, **w: None if n == "ray" else keep(n, *q, **w); cards.frame("back"); cards.mat, cards.mesh = old, keep; cards.FRAMES["back"] = fr; g = mat("brass3", "#e3ad3e", .26, metal=.8); c = mat("bkcream", "#fbeecb", .5, coat=.3)
    for o in list(bpy.context.scene.objects):
        if o.type == "MESH" and abs(o.location.x) < .01 and abs(o.location.y) < .01 and .185 < o.location.z < .195: bpy.data.objects.remove(o)
    if k == "event":
        r = mat("evs", "#e8862a", .4, coat=.5); cyl(r, 0, 0, .19, .62, .10, bv=.03, seg=40); prim("torus", g, (0, 0, .24), (.60, .60, .3), r2=.03)
        for i in range(12): a = i * pi / 6; prim("cone", g if i % 2 else r, (math.cos(a) * .50, math.sin(a) * .50, .17), (.16, .08, .26 if i % 2 else .20), (0, pi / 2, a), seg=4, smooth=False)
    else:
        s = mat("steelh", "#cfd8e2", .28, metal=.85)
        for q in (-1, 1): a = q * .72; z = .17 + (.05 if q > 0 else 0); d = (math.sin(a), math.cos(a)); box(s, d[0] * .14, d[1] * .14, z, .12, 1.0, .05, (0, 0, -a), .015); prim("cone", s, (d[0] * .69, d[1] * .69, z), (.12, .05, .14), (-pi / 2, 0, -a), seg=4, smooth=False); box(g, -d[0] * .36, -d[1] * .36, z, .38, .08, .08, (0, 0, -a), .02); cyl(mat("bkgrip", "#6a3a1e", .8), -d[0] * .48, -d[1] * .48, z, .07, .2, (pi / 2, 0, -a)); prim("ball", g, (-d[0] * .60, -d[1] * .60, z), (.12, .12, .10))
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]; cards.FRAMES |= {"event": ("#5b3a78", "#e8b13a"), "war": ("#7a1f1a", "#cfd8e2")}
    for n, f in JOBS.items():
        if want and n not in want: continue
        reset()
        try: f(os.path.join(out, n + ".png")); print("ok", n, flush=True)
        except Exception as e: import traceback; traceback.print_exc(); print("坏了", n, e, flush=True)
    for k in ("event", "war"):
        if not want or "frame-" + k in want: reset(); cards.frame(k); flat(os.path.join(out, f"frame-{k}.png")); print("ok frame", k, flush=True)
        if not want or "back-" + k in want: reset(); back(k); flat(os.path.join(out, f"back-{k}.png")); print("ok back", k, flush=True)
