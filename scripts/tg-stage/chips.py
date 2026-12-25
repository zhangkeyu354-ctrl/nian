"""陶瓷筹码、金条、警报器。数字和星星由网页写上去，这里只做空白的。用法：python chips.py 输出目录 [名字…]"""
from vault import *
C = {"w": ("#e9dfc8", "#0f4a44", "#f3ead4"), "y": ("#c98a12", "#1c1712", "#e0a52c"), "o": ("#b9430c", "#f1e2c4", "#cc5715"), "r": ("#7d0f12", "#f1e2c4", "#9a1617")}
clay = lambda c: mat("clay", c, .42, 0, .22)
def chip(base, spot, face, dark=False):
    import etch; scene(px(420), px(420), 2.2, (0, 0, -.05), tilt=20, samples=72, exposure=-.45, key=1.0)
    if dark: base, face, spot = "#1a1f22", "#23292c", face
    lathe([(.0, -.17), (.93, -.17), (.985, -.12), (.985, .12), (.93, .17), (.0, .17)], clay(base), n=160, sub=0).modifiers.new("e", "EDGE_SPLIT").split_angle = .9
    foil = "#b98a35" if base == "#e9dfc8" else "#3a2609" if base == "#c98a12" else "#efc777"
    for i in range(8):
        a, w = 2 * pi * i / 8 + pi / 8, .165; n = 10; T = [a - w + 2 * w * j / n for j in range(n + 1)]; prof = [(.775, .1725), (.93, .1725), (.988, .122), (.988, -.122)]
        V = [(r * math.cos(t), r * math.sin(t), h) for r, h in prof for t in T]; k = n + 1; mesh(V, [(p * k + j, (p + 1) * k + j, (p + 1) * k + j + 1, p * k + j + 1) for p in range(3) for j in range(n)], clay(spot), True)
    f = etch.inlaid("chip" + base, face, etch.chip_face(), mix(face, "#fff3d8" if base != "#e9dfc8" else "#b9a67d", .22 if not dark else .12), foil, .4, .35, cut=.5)
    lathe([(.0, .15), (.0, .182), (.752, .182), (.765, .17)], f, n=160, sub=0).modifiers.new("e", "EDGE_SPLIT").split_angle = .5
    torus(0, 0, .176, .765, .012, brass() if not dark else clay(spot))
def exit_chip():
    scene(px(320), px(320), 2.2, (0, 0, -.05), tilt=20, samples=48, exposure=-.42, key=.92); o = plate(curve([(-.95, -.62), (.95, -.62), (.95, .62), (-.95, .62)], 1), .26, clay("#1c6a4b"), 0, 0, 0, .1, (-pi / 2, 0, 0))
    [rod(a, b, .015, brass()) for a, b in (((-.82, -.5, .13), (.82, -.5, .13)), ((-.82, .5, .13), (.82, .5, .13)), ((-.82, -.5, .13), (-.82, .5, .13)), ((.82, -.5, .13), (.82, .5, .13)))]
def goldbar(): scene(px(320), px(240), 1.05, (0, 0, .05), tilt=62, turn=-24, samples=48, exposure=-.55); bar(0, 0, -.02, 0, 2)
def bell():
    """警铃"""
    scene(px(320), px(320), 2.5, (0, 0, 0), tilt=84, turn=-16, samples=40); r = lacq("#b8302a"); ycyl(0, .3, 0, .98, .12, dark_(), .03, 64); lathe_y([(.0, -.32), (.2, -.31), (.5, -.22), (.74, -.02), (.82, .2), (.88, .24)], r, 96); ycyl(0, -.36, 0, .13, .08, brass(), .03, 48); [ycyl(math.cos(a) * .9, .2, math.sin(a) * .9, .045, .05, brass(), .01, 24) for a in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4)]
dark_ = lambda: mat("dk2", "#2c3336", .45, .3, .2)
JOBS = {**{f"c-{k}": (lambda v=v: chip(*v)) for k, v in C.items()}, **{f"c-{k}d": (lambda v=v: chip(*v, True)) for k, v in C.items()}, "c-exit": exit_chip, "bar": goldbar, "bell": bell}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for k in sys.argv[2:] or JOBS: JOBS[k](); shoot(os.path.join(out, k + ".png"))
