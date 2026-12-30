"""每张牌一场小戏。用法：python scenes.py 输出目录 份数 第几份 [牌号…]；Q=0.5 出小样"""
from props import *
S = {}
def on(cid, kind, **k):
    def w(f): S[cid] = (kind, k, f); return f
    return w
@on("BASE-015", "a", rays=True, w=3.7, z=1.3)
def _():
    muff(1, (0, 0, .07), .98, 2, eyes="happy", mouth="open", L=(-.86, -.2, 1.35, "open", (-.3, -.1, 1)), R=(.86, -.2, 1.35, "open", (.3, -.1, 1)))
    for p, r in (((-1.08, -.22, 1.95), .40), ((1.08, -.22, 1.95), .40), ((-1.62, .5, 1.0), .29), ((1.62, .5, 1.05), .29), ((0, .8, 2.4), .24), ((-1.68, .7, 2.3), .2), ((1.7, .7, 2.32), .2)): cookie(p, r, (pi / 2 - .15, 0, p[0] * .3))
    cookie((-1.05, -1.0, .06), .3, (.0, .0, 0)); cookie((1.1, -1.05, .06), .27, (.05, 0, 1))
@on("BASE-008", "a")
def _():
    muff(4, (-.98, 0, 0), .92, 2, turn=.55, eyes="dot", mouth="frown", brow="angry", look=(.4, 0), R=(1.12, -.35, .78, "point", (1, -.2, .02)), L=(-.72, -.2, .45, "fist", (.4, -.4, .2)))
    potato((.95, .1, 0), 1.12, eyes="wide", mouth="o", look=(-.6, 0), brow="sad"); burst3((.95, .9, 1.0), 1.25, 1.55, 14, r=.04)
@on("BASE-070", "a", w=3.5, z=1.28)
def _():
    muff(3, (0, 0, 0), 1.0, 2, eyes="wide", mouth="teeth", look=(0, .7), brow="sad", L=(-.95, -.3, 1.42, "open", (.45, -.1, 1)), R=(.95, -.3, 1.42, "open", (-.45, -.1, 1)))
    for p, k, r in (((-1.12, .1, 1.62), 1.05, .35), ((1.15, 0, 1.5), 1.15, -.4), ((-1.55, -.7, .55), .85, -.8), ((1.6, .8, .7), .62, .5)): pineapple(p, k, (.15, r, 0))
    dash([((x, .8, z - .45), (x, .8, z)) for x, z in ((-1.75, 2.7), (-.62, 2.55), (.72, 2.75), (1.8, 2.75))], .03)
@on("BASE-021", "a", w=3.55, z=1.28)
def _():
    muff(0, (-1.0, 0, 0), .84, 2, turn=.4, eyes="happy", mouth="grin", R=(1.12, -.45, .68, "open", (1, -.2, .35)), L=(-.7, .05, .55, "relax", (-.3, 0, -1)))
    muff(1, (1.02, 0, 0), .84, 2, turn=-.4, eyes="wide", mouth="o", look=(-.7, -.4), L=(-1.0, -.45, .98, "grip", (-.6, -.2, .8)), R=(.62, -.35, 1.45, "grip", (.1, -.2, 1)))
    bomb((.0, -.45, .98), .38); fan((1.5, -.4, 1.5), 4, .72, .32)
@on("BASE-011", "a", sun=(-.5, 1.75, 1.3), w=3.6, z=1.4)
def _():
    train((.62, .45, .12), 1.12, .55); [box(.2 + i * .42, .1 + i * -.22, 0, .12, 1.5, .08, wood("#8a5a34"), .015, (0, 0, .55)) for i in range(-6, 7)]; [rod((.45 - 3 * math.cos(.55) + q * .22, .1 - 3 * math.sin(.55) - q * .40, .13), (.45 + 3 * math.cos(.55) + q * .22, .1 + 3 * math.sin(.55) - q * .40, .13), .04, steel()) for q in (-1, 1)]
    muff(5, (-1.02, -.95, 0), .74, 2, turn=-.15, lean=-.16, feet="run", eyes="happy", mouth="open", L=(-.95, -.1, 1.2, "open", UP(-.5)), R=(.8, -.2, 1.35, "open", UP(.4)))
    puff((.12, .7, 2.32), .17, "#8fbbe4"); puff((.5, .75, 2.56), .24, "#8fbbe4"); puff((1.05, .9, 2.8), .32, "#8fbbe4")
@on("BASE-120", "a", rays=True, w=3.75, z=1.28)
def _():
    muff(0, (0, .35, .07), 1.36, 4, eyes="happy", mouth="open", feet="none", L=(-1.05, -.2, .55, "open", (-.6, -.2, .9), .8), R=(1.05, -.2, .55, "open", (.6, -.2, .9), .8)); confetti(30, 2.1, 1.5, 3.2)
    muff(2, (-1.42, -1.05, 0), .5, 1, eyes="happy", mouth="open", L=(-.62, -.1, 1.15, "open", UP(-.3)), R=(.62, -.1, 1.15, "open", UP(.3))); muff(4, (1.42, -1.05, 0), .5, 1, eyes="happy", mouth="open", L=(-.62, -.1, 1.15, "open", UP(-.3)), R=(.62, -.1, 1.15, "open", UP(.3)))
@on("BASE-098", "a", w=3.5, z=1.32)
def _():
    muff(6, (0, .1, 0), .92, 2, eyes="wide", mouth="wavy", look=(-.7, .6), brow="sad", L=(-.5, -.05, .7, "none", (0, 0, 1), .01), R=(.5, -.05, .7, "none", (0, 0, 1), .01))
    for q in (-1, 1): snake([(q * .46, -.05, .72), (q * 1.0, -.2, .40), (q * 1.48, -.1, .95), (q * 1.0, 0, 1.5), (q * .95, -.05, 2.05), (q * 1.25, -.15, 2.25)], "#7fc04a", .12)
@on("BASE-024", "t", sun=(0, 1.5, 1.6))
def _():
    disc(0, -.1, 1.45, "#8e2318", .12); button((0, -.25, .12), 1.12)
    with G((1.12, -.35, 2.18), (0, 0, 0)): limb([(1.6, .3, 1.0), (.7, .1, .42), (0, 0, 0)], .15, "#2b1c17"); hand((0, 0, 0), (-.72, -.1, -.68), "point", 2.0, 1)
    muff(5, (-1.45, .55, 0), .62, 1, eyes="wide", mouth="scream", look=(.6, .2), L=(-.62, -.3, .98, "open", UP(.4)), R=(.62, -.3, .98, "open", UP(-.4))); burst3((0, .5, 1.25), .55, .8, 5, .5, 2.6, .035)
@on("BASE-116", "t", rays=True, w=3.6, z=1.38)
def _():
    muff(7, (0, 0, .07), 1.0, 2, eyes="wide", mouth="open", look=(0, .7), brow="up", L=(-.8, -.35, 1.25, "grip", UP(-.2)), R=(.8, -.35, 1.25, "grip", UP(.2)))
    fan((0, -.42, 1.86), 10, 1.0, .22)
@on("BASE-003", "t", sun=(.5, 1.45, 1.35))
def _():
    bricks3(-1.55, 1.9, 6, .1); muff(2, (.42, .55, 0), .98, 2, lean=-.14, eyes="lazy", mouth="smirk", brow="sly", look=(-.5, 0), R=(.92, -.2, 1.5, "open", UP(.3), 1.25), L=(-.72, -.55, .7, "relax", (-.8, -.4, -.2))); burst3((1.42, .5, 2.42), .30, .5, 5, -.1, 1.6, .035)
@on("BASE-052", "c", rays=True)
def _(): dog((-.3, -.1, .07), 1.18, .12)
@on("BASE-013", "c")
def _():
    limb([(-1.15, -.4, -1), (-1.05, -.4, .1), (-1.0, -.4, .56)], .34, "#22304f"); torus(-1.0, -.4, .54, .32, .1, lacq("#fbf4e4")); hand((-.98, -.45, .66), (.02, 0, 1), "open", 3.3, 1)
    muff(3, (.98, .2, .22), .78, 2, lean=.42, eyes="x", mouth="scream", feet="jump", L=(-.9, -.2, 1.0, "open", (-1, 0, .5)), R=(.9, -.2, 1.2, "open", (1, 0, .6))); spark((.16, -.2, 1.42), .36); burst3((.16, .3, 1.42), .5, .74, 9)
@on("BASE-118", "c", sun=None, w=3.7, z=1.62)
def _(): ycyl(0, 1.2, 1.66, 1.75, .12, lacq("#174f35"), .02, 96); ycyl(1.15, 1.05, 2.72, .3, .08, lacq("#f6d36a"), .02, 48); butterfly((0, .1, 1.24), 1.1)
@on("BASE-045", "c")
def _():
    plate3((-.85, -.55, 0), .92); liner((-.9, -.5, .28), "#d8432f", .62, (1.35, .3, .5)); muff(5, (.78, .2, 0), .95, 2, eyes="shut", mouth="scream", tear=True, brow="sad", L=(-.42, -.55, .92, "fist", (.5, -.2, .8)), R=(.74, -.1, 1.45, "open", UP(.1)))
def make(cid): kind, k, f = S[cid]; studio(kind, **k); f()
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    import scenes2, traceback; S.update(scenes2.S2)
    for c in (sys.argv[4:] or [x for x in S if x != "BACK"])[i::n]:
        if os.path.exists(os.path.join(out, c + ".png")) and not sys.argv[4:]: continue
        try: make(c); shoot(os.path.join(out, c + ".png")); print("ok", c, flush=True)
        except Exception: print("坏", c, traceback.format_exc().splitlines()[-3:], flush=True)
