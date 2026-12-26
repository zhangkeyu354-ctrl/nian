"""除了牌以外的画：k 收藏里的小鸟，h 五间鸟屋，back 牌背，sky 两张背景，cover 两张大厅封面。
跑：python scenes.py 输出目录 名字…（k0–k7、h0–h4、back、sky-p、sky-l、card、wide）"""
import sys; sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from cards import *
KIND = list(COUNT); HOUSE = ["#d8503f", "#2f7fc4", "#e2a51f", "#3b9a5c", "#8a62c8"]

def token(i):
    """收藏栏里的小鸟只有指甲盖大：正一点、眼睛大一点、不戴东西"""
    k = KIND[i]; studio(176, 176, 2.75 if k != "toucan" else 2.9, (0, 0, -.02), samples=64, alpha=True); sit(k, 0, turn=-.3 if k != "toucan" else -.5, z=-1.18, ex=None, open_=(1, 1), wide=1.15, gaze=(0, 0)) if k != "flamingo" else sit(k, 6, turn=-.3, z=-1.18, k=.98, ex=None, lift=(0, 0), open_=(1, 1), wide=1.15, gape=0)
def house(c, at=(0, 0, 0), rot=.42, k=1):
    b = have(); m = mat(c, .55, 0, .15); dark = mat(mix(c, "#000000", .16), .6); w = mat("#fdf6e8", .6)
    slab([(-.86, -1), (.86, -1), (.86, .42), (0, 1.12), (-.86, .42)], 1.35, m, r=.05); [box((0, -.685, z), (1.7, .02, .025), dark, 0) for z in (-.62, -.24, .5)]
    for s in (-1, 1):
        for j in range(5): t = j / 5; box((s * (1.12 - t * 1.05), 0, .3 + t * .93), (.36, 1.75, .1), w if j % 2 == 0 else mat("#efe0c6", .6), .035, (0, s * (.69 - .12), 0))
    box((0, 0, 1.27), (.2, 1.8, .12), w, .05); ball((0, -.66, .1), .36, mat("#2b1e1c", .9), (1, .12, 1)); ring((0, -.69, .1), .38, .075, w, (pi / 2, 0, 0)); tube([(0, -.6, -.5), (0, -1.1, -.5)], .07, w); ball((0, -1.1, -.5), .085, w); box((0, -.05, -1.05), (2.05, 1.65, .14), w, .05); group(b, at, (0, 0, rot), k)
def cloud(x, y, z, k, m, seed=0):
    r = np.random.default_rng(seed); q = [(-.95, 0, .42), (-.35, .26, .62), (.35, .18, .55), (.95, 0, .4)]
    for j, (a, b, R) in enumerate(q): R *= r.uniform(.9, 1.1); slab([(math.cos(t) * R * k, math.sin(t) * R * k) for t in np.linspace(0, 2 * pi, 64)[:-1]], .16 + .05 * j, m, (x + a * k, y, z + b * k), r=.05)
    box((x, y, z - .18 * k), (2.3 * k, .13, .46 * k), m, .06)
def sky(px, py, W_):
    """纸雕天空：云和远山一层层叠，中间留空，字和牌压在上面才看得清"""
    studio(px, py, W_, (0, 0, 0), tilt=0, samples=40, key=.5, amb=.86, world="#eef3f4"); H = W_ * py / px; top, low = np.array(lin("#bfe0ea")), np.array(lin("#f8ebd3")); n = 40; Z = np.linspace(-H, H, n); V = [(x, 3, z) for z in Z for x in (-W_, W_)]; o = mesh(V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)], tinted(.95), False); t = np.clip((Z / H * 2 + 1) / 2, 0, 1); C = np.repeat(low + (top - low) * (t * t * (3 - 2 * t))[:, None], 2, 0); q = o.data.attributes.new("col", "FLOAT_COLOR", "POINT"); q.data.foreach_set("color", np.c_[C, np.ones(len(C))].astype(np.float32).ravel())
    w = mat("#dcedf0", .95); w2 = mat("#cfe5ec", .95); tall = px < py
    for x, z, k, m, s in ([(-.34, .34, 1.0, w, 1), (.36, .22, .8, w2, 2), (.02, .06, .6, w, 3), (-.42, -.1, .55, w, 4)] if tall else [(-.36, .3, 1.5, w, 1), (.12, .38, 1.1, w2, 2), (.42, .16, 1.4, w, 3), (-.08, .05, .8, w, 4)]): cloud(x * W_, 2.7, z * H, k, m, s)
    for j, (c, h, a, f) in enumerate((("#e6ecd9", -.27, .035, 5), ("#dbe5c9", -.35, .03, 7), ("#cfdcb8", -.43, .022, 9))): slab(curve([(x * W_, H * (h + a * math.sin(x * f + j * 2.1) + a * .5 * math.sin(x * f * 2.3 + j))) for x in np.linspace(-.62, .62, 26)] + [(W_ * .7, -H), (-W_ * .7, -H)], 3), .3, mat(c, .95), (0, 2.4 - j * .4, 0), r=.05)
def back():
    studio(378, 528, W, (0, 0, .36), samples=64); c = "#2f7f8a"; mesh([(-9, 2.6, -9), (9, 2.6, -9), (9, 2.6, 9), (-9, 2.6, 9)], [(0, 1, 2, 3)], mat(c, .9), False); hi = mat(mix(c, "#ffffff", .13), .85)
    for j in range(-4, 6):
        for i in range(-3, 4): slab([(-.17, -.17), (.17, -.17), (.17, .17), (-.17, .17)], .14, hi, (i * .62 + (.31 if j % 2 else 0), 2.45, j * .56), (0, pi / 4, 0), .05)
    k = .93; rail(); house("#f0b429", (0, 0, -1.28 + 1.12 * k), .42, k); [(ball((x, -.8, -.09), .1, mat("#ffffff", .1, 0, 1)), ball((x + .015, -.885, -.09), .052, mat("#0b0b10", .05, 0, 1))) for x in (.16, .38)]
def cover(px, py, W_, low, high):
    """玩法一眼看懂：两头同一种鸟，把中间的夹得瞪大了眼"""
    studio(px, py, W_, (0, 0, 0), samples=72, tilt=4); H = W_ * py / px; mesh([(-20, 5, -20), (20, 5, -20), (20, 5, 20), (-20, 5, 20)], [(0, 1, 2, 3)], mat("#5bb8ea", .9), False)
    for x, z, k, s in ((-.3, .33, 1.3, 1), (.27, .38, 1.1, 2), (.44, .05, 1.2, 3), (-.46, 0, 1.0, 4)): cloud(x * W_, 4.8, z * H, k, mat("#8dd0f2", .9), s)
    z1, z2 = -H * .5 + .72, H * .5 - 2.62; rail(z2, 1.6, 1, 40); rail(z1, -1.2, 1.12, 40)
    for r, row, y, z, gap, k in ((0, high, 1.6, z2, 2.42, 1), (1, low, -1.2, z1, 2.62, 1.12)):
        for j, (kind, i, look) in enumerate(row): sit(kind, i, (j - (len(row) - 1) / 2) * gap, z, k, y, **look)
P1, P2 = ("parrot", 5, dict(turn=.55, gaze=(.45, 0), tilt=.3)), ("parrot", 0, dict(turn=-.55, gaze=(-.45, 0), tilt=.3, gape=.5))
O = lambda i, t, g: ("owl", i, dict(turn=t, gaze=(g, 0), open_=(1, 1), wide=1.16, pupil=.42))
HIGH = [("robin", 1, {}), ("flamingo", 2, dict(turn=.4, open_=(.9, .9))), ("magpie", 3, {}), ("toucan", 1, dict(turn=-.5)), ("warbler", 2, dict(turn=-.4))]
def draw(n, out):
    clear()
    if n[0] == "k": token(int(n[1]))
    elif n[0] == "h": studio(168, 184, 2.75, (0, 0, .1), samples=96, alpha=True, tilt=8); house(HOUSE[int(n[1])])
    elif n == "back": back()
    elif n == "sky-p": sky(780, 1560, 5)
    elif n == "sky-l": sky(1920, 1080, 11)
    elif n == "card": cover(1080, 810, 8.1, [P1, O(4, 0, -.5), P2], HIGH[1:4])
    elif n == "wide": cover(1680, 945, 13.2, [P1, O(0, .12, -.5), O(4, 0, 0), O(5, -.12, .5), P2], HIGH)
    shoot(f"{out}/{n}.png")
if __name__ == "__main__":
    for n in sys.argv[2:]: t = time.time(); draw(n, sys.argv[1]); print(n, round(time.time() - t, 1), flush=True)
