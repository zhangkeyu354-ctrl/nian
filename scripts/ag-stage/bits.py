"""小东西：python bits.py <输出目录> [名字开头…]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
out = sys.argv[1]; want = sys.argv[2:]
JOBS = {}
def icon(name, f, width=.62, cy=.17, px=192):
    def go(): stage(px, px, width, (0, 0, cy), low=True); f(); shoot(f"{out}/{name}.png")
    JOBS[name] = go
def tile(name, f, px=280, light="day"):
    """贴在一格上的东西：画面宽 1.4 格、高 1.4 格宽，格子中心在正中偏下"""
    def go(): stage(px, px, 1.4, (0, .16, 0), light=light); catcher(3); f(); shoot(f"{out}/{name}.png")
    JOBS[name] = go
for n, f in {"wood": lambda: woods(0, .02, .0, .84), "clay": lambda: bricks(0, 0, .02, 1.15), "reed": lambda: reeds(0, 0, 0, .88), "stone": lambda: rocks(0, 0, 0, 1.15, 4), "grain": lambda: sheaf(0, 0, 0, .98), "vegetable": lambda: (pumpkin(0, 0, .02, .19), leaf(.12, -.05, .33, .07)), "food": lambda: bowl(0, 0, .03, 1.2), "bread": lambda: loaf(0, 0, .06, 1.3), "fuel": lambda: peat(0, 0, .02, 1.15), "fruit": lambda: apple(0, 0, .02, .19), "cider": lambda: jug(0, 0, 0, 1.12), "sheep": lambda: sheep(-.04, 0, 0, 1.05), "boar": lambda: boar(-.04, 0, .02, 1.05), "cattle": lambda: cow(-.05, 0, -.03, .95), "horse": lambda: horse(-.03, 0, -.05, .85)}.items(): icon(n, f)
icon("fence", lambda: [rail((-.22, -.04), (.22, -.04), "#c39a63")], .62, .1); icon("mill", lambda: mill(.03, 0, .8), .78, .26)
for i, k in enumerate(("wood", "clay", "stone")): icon("room-" + k, lambda k=k: cabin(0, 0, k), 1.12, .27)
icon("tree", lambda: tree(0, 0, .8), .62, .25); icon("tree-fruit", lambda: tree(0, 0, .8, 5), .62, .25); icon("harvest", lambda: [sheaf(-.08, .02, 0, .85), pumpkin(.13, -.06, 0, .11)], .6, .17)
for c, h in SEATS.items():
    icon("farmer-" + c, lambda h=h: farmer(0, 0, 0, h, .82), .62, .26); icon("stable-" + c, lambda h=h: barn(0, 0, h, 1.1), .62, .2)
    tile("fence-h-" + c, lambda h=h: rail((-.5, 0), (.5, 0), h)); tile("fence-v-" + c, lambda h=h: rail((0, -.5), (0, .5), h)); tile("barn-" + c, lambda h=h: barn(0, 0, h, 1.35))
for k in ("wood", "clay", "stone"):
    tile("house-" + k, lambda k=k: cabin(0, 0, k)); tile("house-" + k + "-2", lambda k=k: cabin(0, 0, k, False, smoke=False))
tile("field", lambda: soil(0, 0))
for i in range(1, 5): tile(f"crop-grain-{i}", lambda i=i: wheat(0, 0, i)); tile(f"crop-vegetable-{i}", lambda i=i: patch(0, 0, i))
for i in range(1, 5): tile(f"tree-{i}", lambda i=i: tree(0, 0, .55 + i * .2, 5 if i == 4 else 0))
tile("mill-tile", lambda: mill(0, 0, 1.05)); tile("forest", lambda: [pine(a, b, k) for a, b, k in ((-.26, .22, .95), (.2, .25, 1.05), (-.02, 0, 1.15), (-.3, -.2, .8), (.28, -.18, .9))])
tile("moor", lambda: [ball(0, 0, -.004, 1, paint("#4a3a2a", .95, .25, 8), (.46, .44, .02), 4), ball(-.08, .06, .012, 1, water("#5a7078"), (.24, .18, .012), 4)] + [cattail(rnd.uniform(-.4, .4), rnd.uniform(-.36, .36)) for _ in range(16)] + [peat(.26, -.22, .02, .6)])
def ditch(v):
    a = (.09, .54) if v else (.54, .09); box(0, 0, -.03, a[0] * 2 + .05, a[1] * 2 + (.05 if not v else 0), .035, paint("#a98a58", .95, .2, 9), .01); box(0, 0, -.02, a[0] * 2 - .03, a[1] * 2 - (.03 if not v else 0), .034, water("#4a9bbd"), 0)
    for _ in range(9): q = rnd.uniform(-.46, .46); s = rnd.choice((-1, 1)) * .1; ball(s if v else q, q if v else s, .012, rnd.uniform(.014, .026), paint("#a3a08f", .9), (1.2, 1, .7), 1, .15)
tile("canal-h", lambda: ditch(False)); tile("canal-v", lambda: ditch(True))
if __name__ == "__main__":
    for n, go in JOBS.items():
        if not want or any(n.startswith(w) for w in want): rnd.seed(n); go(); print("好了", n, flush=True)
