"""每种动物身后的家：同一种软陶捏的浮雕，几层大色块叠出远近。
底色和动物同一家子但浅一大截，动物站在前面才跳得出来；缩到指甲盖大也只剩一块干净的颜色。"""
from eyes import *
RAINBOW = ["#ff6b74", "#ffab4f", "#ffdc5e", "#6fd68b", "#5cc4ee", "#9a86f5"]
def plate(P, y, col, d=.16, r=.06, at=(0, 0), rot=0.0, k=1.0): return put_k(slab([(x * k, z * k) for x, z in P], d, lid_mat(col), r=r), (at[0], y, at[1]), rot)
def put_k(o, at, rot): o.location = at; o.rotation_euler = (0, rot, 0); return o
disc = lambda r, n=80, sq=1.0: [(math.cos(t) * r, math.sin(t) * r * sq) for t in np.linspace(0, 2 * pi, n, endpoint=False)]
def hill(y, z, col, amp=.2, wave=2.4, ph=0.0, d=.2):
    """一道起伏的坡，从左到右铺满"""
    X = np.linspace(-3, 3, 70); plate([(x, z + amp * math.sin(x * wave + ph)) for x in X] + [(3, -5), (-3, -5)], y, col, d)
def leaf(y, at, rot, ln, w, col, vein=None):
    t = np.linspace(0, 1, 26); W = w * np.sin(pi * t ** .8) ** .9; plate([(a, b * ln) for a, b in zip(W, t)] + [(-a, b * ln) for a, b in list(zip(W, t))[-2:0:-1]], y, col, .1, .04, at, rot)
    if vein: s, c = math.sin(rot), math.cos(rot); tube([(at[0] + s * ln * q, y - .06, at[1] + c * ln * q) for q in (.08, .5, .9)], [.03, .026, .012], lid_mat(vein))
def back(col): mesh([(-9, 2.9, -9), (9, 2.9, -9), (9, 2.9, 9), (-9, 2.9, 9)], [(0, 1, 2, 3)], lid_mat(col), False)
def bubbles(col, spots):
    for x, z, r in spots: ring((x, 2.3, z), r, r * .2, lid_mat(col), (pi / 2, 0, 0))
def crocodile():   # 芦苇塘
    back("#c9efb4"); plate(disc(1.12), 2.7, "#eef9c4", at=(.5, 1.0))
    for x, z, a, l, c in ((-1.5, -1.2, -.16, 2.9, "#93d58a"), (-1.05, -1.2, .1, 2.5, "#7cc97d"), (1.55, -1.2, .14, 2.7, "#93d58a"), (1.15, -1.2, -.08, 2.1, "#7cc97d")): leaf(2.45, (x, z), a, l, .2, c)
    hill(2.2, -.95, "#62bd80", .07, 3.1, .5)
def parrot():      # 大叶子
    back("#ffe3b0"); plate(disc(1.2), 2.7, "#fff3cf", at=(0, .75))
    for x, z, a, l, w in ((-1.9, -.7, .5, 2.2, .5), (1.9, -.7, -.5, 2.2, .5), (-1.95, .55, .95, 1.5, .4), (1.95, .55, -.95, 1.5, .4)): leaf(2.4, (x, z), a, l, w, "#8fcf8b" if z < 0 else "#aedda0", "#74bb78")
def crab():        # 沙滩和海
    back("#ffe0d2"); plate(disc(.85), 2.75, "#fff3df", at=(-.45, 1.25)); hill(2.6, .05, "#a5dfe6", .07, 4.2); hill(2.4, -.4, "#c5ecec", .08, 3.6, 1.5); hill(2.2, -.75, "#ffd59b", .1, 1.6, .4)
def lion():        # 大太阳和草原
    back("#fff0b8"); plate(disc(1.55), 2.7, "#ffdf80", at=(0, .55)); hill(2.45, -.7, "#f3cf6a", .12, 1.7, 2.2); hill(2.2, -1.15, "#e3b552", .1, 2.1, .4)
def monkey():      # 林子里的藤
    back("#dcebb0"); plate(disc(1.3), 2.75, "#f2f6cd", at=(0, .5))
    for x, l, c in ((-1.35, 1.2, "#8dbb63"), (-.75, .6, "#a3ca73"), (.85, .55, "#a3ca73"), (1.4, 1.3, "#8dbb63")):
        for j in range(int(l / .3) + 1): leaf(2.4 - .02 * j, (x, 2.35 - j * .42), pi + (.5 if j % 2 else -.5), .62, .19, c)
    hill(2.2, -1.2, "#86b45f", .1, 2.3, 1)
def hermit():      # 浅海
    back("#bfeaf5"); hill(2.7, .95, "#a3def0", .1, 3.3); hill(2.5, .15, "#85cfea", .1, 3.1, 1.6); hill(2.3, -.65, "#ffe3b3", .1, 1.7, .8); bubbles("#f3fdff", ((-1.35, 1.45, .13), (-1.12, 1.85, .08), (1.4, 1.2, .1)))
def octopus():     # 深一点的海草
    back("#e6d4fb"); plate(disc(1.35), 2.75, "#f4e8ff", at=(0, .55))
    for x, l, c, a in ((-1.55, 2.5, "#c3a3f0", .08), (-1.12, 1.7, "#d3b8f6", -.08), (1.5, 2.3, "#c3a3f0", -.1), (1.1, 1.6, "#d3b8f6", .1)): plate(curve([(-.16, 0), (-.24, l * .3), (-.08, l * .62), (-.12, l), (.05, l * 1.06), (.12, l * .7), (.02, l * .36), (.16, 0)]), 2.45, c, .12, .04, (x, -1.9), a)
    hill(2.2, -1.35, "#b38ce6", .09, 2.6, .3); bubbles("#ffffff", ((-1.3, 1.6, .12), (1.35, 1.35, .15), (1.12, 1.78, .08)))
def chameleon():   # 一道彩虹
    back("#fff3e0")
    for j, c in enumerate(RAINBOW): plate(disc(2.55 - j * .32), 2.8 - j * .07, c, .12, .05, (0, -.35))
    plate(disc(.66), 2.3, "#fff3e0", at=(0, -.35))
def peacock():     # 花园
    back("#d2f3e4"); plate(disc(1.75), 2.75, "#e9fbef", at=(0, .1)); hill(2.3, -1.15, "#8fd8bd", .09, 2.4, .9)
def mantis():      # 一朵彩虹花
    back("#fff3e0")
    for j in range(12): a = 2 * pi * j / 12 + .1; leaf(2.7 - .06 * (j % 2), (math.sin(a) * .3, .1 + math.cos(a) * .3), a, 2.6, .52, RAINBOW[j % 6])
def wall(kind): globals()[kind]()
