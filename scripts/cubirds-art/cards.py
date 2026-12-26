"""110 张牌：每种鸟几张，每张什么神态、戴什么。跑：python cards.py 输出目录 份数 第几份 [编号…]"""
import sys, time; sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from props import *
W = 3.0
SKY = dict(flamingo="#74cfc4", owl="#4d53a0", toucan="#7cc35c", duck="#f7cc50", parrot="#4fb0ea", magpie="#d3a8ea", warbler="#f0946c", robin="#b5dcec")
o = lambda *a, **k: (a[0] if a else None, k)
sleepy, shut, wide, half, wink = dict(open_=(.42, .42)), dict(open_=(0, 0)), dict(open_=(1, 1), wide=1.12, pupil=.4), dict(open_=(.6, .6)), dict(open_=(.9, 0))
angry, sad, smug, happy = dict(open_=(.72, .72), tilt=.42), dict(open_=(.8, .8), tilt=-.38, gaze=(0, -.35)), dict(open_=(.5, .5), low=.35, gaze=(.35, 0)), dict(open_=(.9, .9), low=.45, gape=.35)
sing, up, side = dict(gape=.6, gaze=(0, .4)), dict(lift=(1, 1), gape=.45), lambda s: dict(gaze=(.55 * s, 0))
DECK = {
 "flamingo": [o(turn=-.5), o(sunnies := specs("#ffffff", "#2b2436"), turn=.45), o(flower("#ffffff"), turn=-.4, **half), o(crown(), turn=.5, **smug), o(turn=-.35, **shut), o(strawhat(), turn=.4, **side(-1)), o(pearls := bow("#ffffff"), turn=-.5, **up)],
 "owl": [o(turn=.3), o(specs(), turn=-.3), o(nightcap(), turn=.35, **shut), o(tophat(), turn=-.3, **smug), o(turn=0, **wide), o(turn=.35, **angry), o(wizard(), turn=-.3, **side(1)), o(both(zzz()), turn=.3, **sleepy), o(turn=-.35, **dict(up, open_=(1, 1))), o(chick(), turn=.25, gaze=(0, .7))],
 "toucan": [o(turn=-.6), o(sunnies, turn=.6), o(cap("#ff7a3c"), turn=-.55, **half), o(berry("#7a3fc4", (0, -2.55, -.1)), turn=.6), o(party(), turn=-.6, **happy), o(turn=.7, **up), o(leaf("#4fa04a", k=1.2), turn=-.55, **smug), o(bow("#ff5d8f"), turn=.6, **shut), o(headphones("#ffd23f"), turn=-.6, **sleepy), o(turn=.55, **angry)],
 "duck": [o(turn=.5), o(turn=-.5, **happy), o(tophat("#3a57c4", "#ffd95a"), turn=.45, **smug), o(snorkel(), turn=-.35), o(umbrella(), turn=.4, gaze=(0, .5)), o(both(chick(), bow("#d5403c")), turn=-.45, gaze=(0, .7)), o(turn=.6, **angry), o(fish((0, -1.95, -.12)), turn=-.5), o(cap("#d5403c", "#fff6e6"), turn=.45, **half), o(turn=-.45, **up), o(both(zzz()), turn=.45, **shut), o(strawhat(), turn=-.5, **side(1)), o(tie("#ff7a3c"), turn=.35, **sad)],
 "parrot": [o(turn=-.5), o(both(patch(), bandana("#23242e")), turn=.4), o(turn=-.45, **up), o(crown(), turn=.5, **smug), o(headphones("#3fc27a"), turn=-.4, **shut), o(turn=.6, **sing), o(both(notes()), turn=-.45, **dict(sing, open_=(0, 0))), o(goggles(), turn=.45), o(turn=-.6, **angry), o(berry("#ffb21f", (0, -1.5, -.45)), turn=.5), o(wreath(), turn=-.4, **half), o(turn=.4, **wink), o(party("#3f8fe0"), turn=-.45, **happy)],
 "magpie": [o(turn=.5), o(crown("#ffd45c"), turn=-.45, **side(1)), o(tophat(), turn=.4, **smug), o(specs("#d9a43c"), turn=-.45), o(turn=.6, **angry), o(letter(), turn=-.5), o(turn=.45, **up), o(medal(), turn=-.4, **smug), o(scarf("#d5403c", "#fff6e6"), turn=.45, **half), o(turn=-.6, **sing), o(both(patch()), turn=.35), o(bow("#d5403c"), turn=-.4, **shut), o(turn=.5, **wide), o(camera(), turn=-.35, **wink), o(balloon(), turn=.35, gaze=(.5, .6)), o(nest(), turn=-.4, gaze=(0, .8)), o(beanie("#3f8fe0"), turn=.45, **sleepy)],
 "warbler": [o(turn=-.5), o(both(notes()), turn=.45, **dict(sing, open_=(0, 0))), o(twig(), turn=-.45), o(scarf("#3f9a8f"), turn=.5, **half), o(turn=-.6, **up), o(leaf(k=1.1), turn=.45, gaze=(0, .7)), o(worm(), turn=-.5, **wide), o(nest(), turn=.4, **shut), o(specs("#d5403c"), turn=-.45), o(turn=.5, **angry), o(strawhat(), turn=-.4, **smug), o(turn=.55, **sing), o(butterfly(), turn=-.4, gaze=(.4, .8)), o(turn=.4, **sad), o(chef(), turn=-.45, **happy), o(both(zzz()), turn=.4, **shut), o(bow("#3f6fd0"), turn=-.45, **wink), o(cap("#3f9a8f", "#fff6e6"), turn=.35, **smug), o(headphones("#ff6f8f"), turn=-.4, **sleepy), o(flower("#ff8fb3"), turn=.45, **side(-1))],
 "robin": [o(turn=.45), o(beanie("#d5403c"), turn=-.45), o(snowcap(), turn=.4, gaze=(0, .7)), o(scarf("#3f8f5a", "#fff6e6"), turn=-.45, **half), o(turn=.55, **sing), o(earmuffs(), turn=-.4, **shut), o(turn=.6, **angry), o(letter(), turn=-.45), o(berry(), turn=.45), o(turn=-.5, **up), o(candle(), turn=.4, gaze=(0, .8)), o(both(tophat("#4a3426", "#3f8f5a"), moustache()), turn=-.35, **smug), o(turn=.35, **wide), o(worm("#d98a6a"), turn=-.5, **happy), o(both(hearts()), turn=.4, **shut), o(turn=-.6, **side(-1)), o(halo(), turn=.4, **dict(shut)), o(tie("#3f6fd0"), turn=-.4, **sleepy), o(goggles("#6a4a34"), turn=.45), o(turn=-.35, **sad)],
}
COUNT = dict(flamingo=7, owl=10, toucan=10, duck=13, parrot=13, magpie=17, warbler=20, robin=20)
LIST = [(k, i) for k in COUNT for i in range(COUNT[k])]
def relief(kind, i):
    """背景墙：同色的浅浮雕，一眼认出是谁的地盘"""
    c = SKY[kind]; r = np.random.default_rng(100 + i); hi, lo = mat(mix(c, "#ffffff", .16), .85), mat(mix(c, "#000000", .07), .85); m = mat(c, .9); mesh([(-9, 2.6, -9), (9, 2.6, -9), (9, 2.6, 9), (-9, 2.6, 9)], [(0, 1, 2, 3)], m, False); y = 2.45; q = r.uniform(-.3, .3); disc = lambda x, z, R, g=hi, d=.16: slab([(math.cos(t) * R, math.sin(t) * R) for t in np.linspace(0, 2 * pi, 60)[:-1]], d, g, (x, y, z), r=.04)
    if kind == "owl": disc(.75 + q, 1.45, .62, mat("#ffe9b0", .8, 0, 0, 0, 0, .25)); [slab(star(5, a, a * .45), .1, mat("#ffe9b0", .8), (x + q, y, z), (0, x, 0), .01) for x, z, a in ((-.9, 1.7, .12), (-.35, 2.0, .07), (-1.15, 1.05, .07), (.1, 1.5, .06), (1.3, .5, .08))]
    elif kind == "robin": [disc(x, z, a, mat("#ffffff", .8), .1) for x, z, a in zip(r.uniform(-1.4, 1.4, 16), r.uniform(-.9, 2.3, 16), r.uniform(.03, .075, 16))]; [slab(curve([(-w, -1), (-w * .5, -.35), (0, 0), (w * .5, -.35), (w, -1)], 6), .14 + .05 * (x > 0), hi, (x, y, z), r=.03) for x, w, z in ((-1.0 + q, 1.2, -.3), (.8 + q, 1.5, -.1))]
    elif kind == "toucan": [slab(curve([(0, 0), (.3, .5), (.26, 1.2), (0, 1.75), (-.26, 1.2), (-.3, .5)], 6), .12 + .04 * j, hi if j % 2 else lo, (x, y, -.9), (0, a, 0), .03) for j, (x, a) in enumerate(((-1.5, .1), (-1.6, .75), (1.5, -.2), (1.7, -.8), (-1.4, -.35), (1.35, .3)))]
    elif kind == "duck": [slab(curve([(x, .1 * math.sin(x * 7 + j)) for x in np.linspace(-2, 2, 22)] + [(2, -2), (-2, -2)], 3), .12 + .05 * j, hi if j % 2 else lo, (q, y - .08 * j, z), r=.02) for j, z in enumerate((.15, -.3, -.75))]; disc(-.85 + q, 1.55, .36)
    elif kind == "warbler": [(slab([(-.035, 0), (.035, 0), (.02, h), (-.02, h)], .06, lo, (x, y, -1.6), (0, a, 0), .01), put(ball((0, 0, 0), .1, hi, (1, .6, 2.6)), (x + math.sin(a) * h, y, -1.6 + h), (0, a, 0))) for x, h, a in ((-1.25, 3.2, .05), (-.95, 2.7, -.06), (1.0, 3.3, .04), (1.3, 2.8, -.05), (-1.45, 2.3, -.02), (.72, 3.0, -.1))]
    elif kind == "flamingo": disc(.7 + q, 1.35, .5); [slab(curve([(x, .06 * math.sin(x * 9)) for x in np.linspace(-2, 2, 24)] + [(2, -.09), (-2, -.09)], 2), .1, hi, (q, y, z), r=.02) for z in (-.2, -.55, -.9)]
    else:
        for x, z, k in ((-.95 + q, 1.6, .85), (.95 + q, 1.05, 1), (-.7 - q, .3, .7)): [disc(x + a * k, z + b * k, R * k, hi, .16 + j * .03) for j, (a, b, R) in enumerate(((-.3, 0, .22), (0, .1, .32), (.32, 0, .24)))]; box((x, y, z - .13 * k), (.95 * k, .13, .2 * k), hi, .05)
def sit(kind, i, x=0, z=-1.28, k=1, y=0, seed=None, turn=None, ex=0, **look):
    """让一只鸟站到栏杆上。z 是脚底的高度，k 是大小；look 改神态，ex=None 不戴东西"""
    e, d = DECK[kind][i]; d = {**d, **look}; t = d.pop("turn", .4); t = turn if turn is not None else t; ex = e if ex == 0 else ex; n = LIST.index((kind, i)) if seed is None else seed; r = np.random.default_rng(n); fl = kind == "flamingo"; drop = .52 if fl else .17 + r.uniform(0, .08); g = None
    if ex: g = (lambda: ex(kind)) if getattr(ex, "kind", 0) else (lambda: ex()); g.hat = getattr(ex, "hat", False)
    b = have(); bird(kind, n, extra=g, one=fl and i != 6, drop=drop, **d); up_ = d.get("lift", (0, 0))[0]; s = k * (.8 if up_ else .93 if fl else .84 if kind == "toucan" else .97 if kind not in ("warbler", "robin") else .92); sx = 1 + r.uniform(-.03, .05)
    x += k * (-.24 * math.copysign(1, t) if kind == "toucan" else -.1 * math.copysign(1, t) if kind == "duck" else 0); group(b, (x, y, z), (0, r.uniform(-.05, .05), t), (s * sx, s * sx, s / sx), pivot=(0, 0, -1 - drop)); b = have(); legs(kind, drop, fl and i != 6); group(b, (x, y - .02 * k, z), (0, 0, t * .3), (s, s, s), pivot=(0, 0, -1 - drop))
def rail(z=-1.28, y=0, k=1, w=9): box((0, y, z - .15 * k), (w, .5 * k, .3 * k), mat("#f7efe0", .6), .05 * k)
def one(kind, i, px=378, py=528, samples=48): clear(); studio(px, py, W, (0, 0, .36), samples=samples); sit(kind, i); rail(); relief(kind, i)
if __name__ == "__main__":
    out, n, part = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); pick = [int(x) for x in sys.argv[4:]] or range(len(LIST))
    assert all(len(DECK[k]) == COUNT[k] for k in COUNT), {k: len(DECK[k]) for k in COUNT}
    for j, id_ in enumerate(pick):
        p = f"{out}/{id_:03d}.png"
        if j % n != part or os.path.exists(p): continue
        t = time.time(); one(*LIST[id_]); shoot(p); print(id_, LIST[id_], round(time.time() - t, 1), flush=True)
