"""行动格的小场景：python spaces.py <输出目录> [名字开头…]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
out = sys.argv[1]; want = sys.argv[2:]; J = {}; NAT = "#c08f56"
def scene(name, season="spring", light="day", w=1.75):
    def reg(f):
        def go(): stage(330, 330, w, (0, .1, 0), False, 24, light); f(); turf(-1.4, -1.5, 1.4, 1.9, season, 560, False, 1.1); shoot(f"{out}/{name}.png")
        J[name] = go; return f
    return reg
def trees(P, f=pine):
    for a, b, k in P: f(a, b, k)
def edge(n=5, k=.9):
    for i in range(n): bush(-.9 + i * 1.8 / (n - 1), 1.05 + rnd.uniform(-.05, .08), k)
@scene("forest")
def _(): trees([(-.7, .85, 1.5), (-.25, .95, 1.6), (.25, .9, 1.45), (.7, .85, 1.6), (-.62, .4, 1.25), (.68, .35, 1.25), (-.75, -.1, 1.1)]); woods(.05, -.02, 0, 1.2)
@scene("copse")
def _(): trees([(-.5, .8, 1.35), (.5, .75, 1.35)], tree); woods(.0, 0, 0, 1.05, 2); bush(-.6, -.3, .8)
@scene("grove")
def _(): trees([(-.6, .8, 1.5), (0, .95, 1.4), (.6, .75, 1.5)], tree); woods(0, .02, 0, 1.15); bush(.65, -.25)
@scene("clay-pit")
def _():
    pit(0, .2, .82, .72, "#b9673c"); ball(.1, .35, .006, 1, paint("#8f4526", .95, .2, 6), (.52, .4, .012), 4); bricks(-.05, 0, .02, 1.35)
    rod((.45, .12, .02), (.62, .3, .5), .02, grain("#c39a63")); box(.44, .11, .0, .1, .03, .13, paint("#6f767c", .4), .01, (-.3, .5, 0)); edge()
@scene("hollow")
def _(): pit(0, .2, .7, .55, "#b9673c"); bricks(0, .05, .02, 1.1); edge(4); bush(-.7, -.2)
@scene("reed-bank")
def _():
    pond(.1, .3, .75, .5); [cattail(-.72 + rnd.uniform(0, .35), rnd.uniform(-.05, .8), 1.4) for _ in range(16)]; [cattail(rnd.uniform(.3, .85), .82, 1.3) for _ in range(9)]; reeds(-.15, -.15, 0, 1.05); reeds(.15, -.2, 0, .95)
@scene("fishing")
def _():
    pond(.1, .35, .85, .62)
    for i in range(6): box(-.52 + i * .11, .12, .05, .1, .3, .03, grain("#b98149"), .006)
    for a in (-.5, .04): rod((a, -.02, 0), (a, -.02, .1), .02, grain("#7a5230")); rod((a, .26, 0), (a, .26, .1), .02, grain("#7a5230"))
    rod((-.3, .12, .08), (.22, .3, .62), .013, grain("#d9b07a")); rod((.22, .3, .62), (.35, .32, .02), .004, paint("#ffffff")); fish(.42, .5, .06, 1.5); fish(-.08, -.25, .05, 1.4, "#7d98a8", .1); edge(4)
@scene("day-laborer")
def _(): cart(-.12, .3, 1.7); sheaf(-.25, .3, .28, .8); sheaf(0, .3, .28, .8); bowl(.45, -.1, 0, 1); edge()
@scene("grain-seeds", "summer")
def _(): crate(-.02, .1, 0, 1.8); sheaf(-.12, .15, .04, 1.25); sheaf(.12, .1, .04, 1.2); [ear(-.8 + i * .13, .75 + rnd.uniform(-.1, .1), 0, 1.6) for i in range(13)]; [ear(-.8 + i * .13, .95, 0, 1.6) for i in range(13)]
@scene("vegetable-seeds", "summer")
def _(): pumpkin(-.2, .15, 0, .26); pumpkin(.3, .3, 0, .22, "#ea8a2c"); pumpkin(.22, -.12, 0, .15); [leaf(rnd.uniform(-.7, .7), rnd.uniform(-.2, .8), .03, .1) for _ in range(20)]; edge()
@scene("farmland")
def _():
    soil(0, .2, 1.35, 1.0, True, 6); m = grain("#a8713f"); rod((-.1, .15, .12), (.45, .3, .42), .025, m); rod((-.1, .15, .12), (.42, .16, .38), .025, m); box(-.15, .13, .02, .24, .05, .16, paint("#7d858b", .35), .015, (0, .5, .2)); rod((-.14, .14, .15), (-.6, .1, .14), .022, m); edge(6)
@scene("cultivation")
def _(): soil(-.32, .2, .75, .95, True, 5); soil(.42, .2, .65, .95, False, 5); [ear(.2 + (i % 5) * .11, -.12 + (i // 5) * .19, .05, 1.2) for i in range(20)]; edge(6)
@scene("grain-utilization", "summer")
def _(): soil(-.42, .25, .7, .9, False, 5); [ear(-.68 + (i % 5) * .13, -.05 + (i // 5) * .19, .05, 1.2) for i in range(20)]; oven(.38, .3, 1.45); loaf(.2, -.18, 0, .9); loaf(.52, -.14, 0, .8)
@scene("farm-expansion")
def _(): scaffold(-.15, .4, 1.5); woods(.5, -.05, 0, .85); barn(.62, .55, NAT, 1.2)
@scene("house-redevelopment")
def _(): cabin(0, .5, "clay", True, 1.15, .75); bricks(-.55, -.12, 0, .85); reeds(.5, -.1, 0, .7)
@scene("farm-redevelopment")
def _(): cabin(-.15, .55, "stone", True, 1.0, .7); rail((.0, -.12), (.7, -.12), NAT); rail((.7, -.12), (.7, .4), NAT); rocks(-.5, -.05, 0, .8)
@scene("fencing")
def _(): [rail(a, b, NAT) for a, b in [((-.6, -.1), (0, -.1)), ((0, -.1), (.6, -.1)), ((-.6, -.1), (-.6, .7)), ((.6, -.1), (.6, .7)), ((-.6, .7), (0, .7)), ((0, .7), (.6, .7))]]; sheep(-.05, .3, 0, 1.15)
def pen(f, *a):
    def go(): rail((-.75, .75), (0, .75), NAT); rail((0, .75), (.75, .75), NAT); f(-.12, .22, 0, 1.75, *a); f(.48, .5, 0, 1.05, 2.4); box(-.55, -.15, 0, .34, .16, .09, grain("#a8713f"), .01); box(-.55, -.15, .06, .28, .1, .035, water(), 0)
    return go
scene("sheep-market")(pen(sheep)); scene("pig-market")(pen(boar)); scene("cattle-market")(pen(cow)); scene("horse-market")(pen(horse))
@scene("western-quarry")
def _(): [ball(a, b, .1, r, paint("#9a9d9c", .9, .15, 7, .4), (1.1, 1, 1.1), 1, .1) for a, b, r in ((-.6, .85, .38), (-.1, 1.0, .42), (.45, .9, .4), (.8, .6, .3))]; rocks(0, .1, 0, 1.6, 4); rod((.4, -.1, .02), (.62, .12, .4), .02, grain("#c39a63")); box(.62, .12, .36, .3, .05, .05, paint("#6f767c", .4), .015, (0, .3, .3))
@scene("eastern-quarry")
def _(): [ball(a, b, .1, r, paint("#87898f", .9, .15, 7, .4), (1.1, 1, 1.2), 1, .1) for a, b, r in ((.6, .85, .4), (.1, 1.0, .45), (-.5, .9, .38), (-.85, .55, .3))]; cart(-.12, .15, 1.5); rocks(-.14, .15, .24, 1.0, 4)
def home(x=0): cabin(x, .62, "wood", True, 1.2, .7)
@scene("wish-children")
def _(): home(); farmer(-.32, -.05, 0, "#c23a2c", .78); farmer(.32, -.05, 0, "#2f6fb4", .78); farmer(0, -.12, 0, "#e2a91f", .5)
@scene("urgent-wish-children")
def _(): tree(-.6, .75, 1.3); tree(.65, .8, 1.3); farmer(-.3, .1, 0, "#c23a2c", .85); farmer(.32, .1, 0, "#2f6fb4", .85); m = grain("#b98149"); box(0, -.12, .06, .3, .17, .12, m, .02); farmer(0, -.1, .1, "#e2a91f", .42)
@scene("meeting-place")
def _():
    m = grain("#b98149"); tree(0, .95, 1.5); bench(-.5, .3, 1.5, .34); bench(.5, .3, 1.5, .34); cyl(0, .18, 0, .14, .16, m, .02); jug(.0, .18, .16, .8)
    for a, c in ((-.28, "#4c8c36"), (.3, "#e2a91f")): farmer(a, -.12, 0, c, .62)
@scene("lessons")
def _():
    m = grain("#8a5a34"); box(0, .62, .12, .95, .05, .55, grain("#6d4526"), .02); box(0, .59, .17, .85, .03, .45, paint("#2f4a3a", .9, .1, 4), .005); [rod((a, .58, .14), (a, .58, 0), .022, m) for a in (-.4, .4)]
    for i in range(3): rod((-.3, .565, .5 - i * .1), (-.3 + (.55, .4, .5)[i], .565, .5 - i * .1), .009, paint("#f3efe2", .9), 5)
    for a in (-.4, .05, .5): bench(a, -.02, 1.3, .3)
    box(-.4, -.02, .15, .14, .1, .04, paint("#b9482a"), .008); box(.5, -.02, .15, .14, .1, .04, paint("#2f6fb4"), .008); edge(4)
@scene("major-improvement")
def _(): oven(-.3, .4, 1.6); table(.45, .2, 1.3); jug(.38, .22, .24, .6); loaf(.55, .18, .24, .45); bricks(.35, -.25, 0, .65)
@scene("traveling-players")
def _():
    cart(-.05, .4, 1.8)
    for i in range(8): a = i / 7 * math.pi; box(-.05, .4 - math.cos(a) * .24, .28 + math.sin(a) * .34, .74, .12, .03, paint(["#c23a2c", "#f3e8d3"][i % 2], .7), .01, (a - math.pi / 2, 0, 0))
    farmer(.5, -.08, 0, "#7d4a94", .7); farmer(-.5, -.15, 0, "#e2a91f", .7)
@scene("resource-market")
def _():
    table(0, .3, 2.1); bricks(-.3, .3, .38, .7); reeds(0, .32, .38, .7); rocks(.3, .3, .38, .75)
    for a in (-1, 1): rod((a * .46, .55, 0), (a * .46, .55, .95), .025, grain("#8a5a34"))
    for i in range(7): box(-.45 + i * .15, .42, .9, .15, .5, .03, paint(["#c23a2c", "#f3e8d3"][i % 2], .7), .008, (.35, 0, 0))
@scene("side-job")
def _(): barn(-.32, .5, NAT, 1.8); oven(.42, .25, 1.2); loaf(.15, -.2, 0, .8)
@scene("water-irrigation")
def _():
    flat(0, .2, 1.9, .34, paint("#a98a58", .95, .2, 9)); box(0, .2, -.01, 1.9, .24, .034, water("#4a9bbd"), 0); flat(.2, .75, .34, .95, paint("#a98a58", .95, .2, 9)); box(.2, .75, -.01, .24, 1.0, .036, water("#4a9bbd"), 0); rod((-.45, -.2, .02), (-.3, .1, .6), .022, grain("#c39a63")); box(-.46, -.22, 0, .13, .03, .17, paint("#6f767c", .4), .01); soil(-.45, .75, .8, .6, True, 4)
@scene("water-seeds", "summer")
def _(): crate(-.3, .15, 0, 1.4); sheaf(-.3, .16, .03, 1); crate(.32, .15, 0, 1.4); [apple(.2 + a, .1 + b, .05 + c, .085) for a, b, c in ((0, 0, 0), (.13, .03, 0), (.25, 0, 0), (.06, .12, .02), (.2, .12, .02), (.12, .05, .13))]; pumpkin(0, -.2, 0, .13); edge()
@scene("water-fruit")
def _(): tree(-.35, .5, 1.5, 6); tree(.5, .7, 1.2, 4); jug(.28, .0, 0, 1.1); [apple(-.15 + i * .14, -.22, 0, .06) for i in range(3)]
@scene("water-trench")
def _(): flat(0, .25, 1.9, .36, paint("#a98a58", .95, .2, 9)); box(-.3, .25, -.01, 1.3, .24, .034, water("#4a9bbd"), 0); [ball(.62 + rnd.uniform(-.15, .15), -.05 + rnd.uniform(-.1, .1), .04, .09, paint("#7a4d2e", .95), sub=1, rough=.2) for _ in range(9)]; rod((.35, -.05, .02), (.2, .2, .62), .022, grain("#c39a63")); edge()
@scene("infirmary", "summer")
def _(): cabin(0, .6, "wood", True, 1.1, .7); box(-.1, -.02, .08, .62, .32, .08, grain("#a8713f"), .015); box(-.1, -.02, .16, .58, .28, .05, paint("#f3e8d3", .9), .025); box(.0, -.02, .19, .36, .29, .035, paint("#b9482a", .9), .02)
@scene("market", "autumn", light="gold")
def _(): table(0, .3, 2.1); sheaf(-.32, .3, .38, .85); pumpkin(0, .3, .38, .13); loaf(.32, .3, .38, .75); trees([(-.7, .9, 1.2), (.7, .9, 1.2)], lambda a, b, k: tree(a, b, k, 0, "#c4782c"))
@scene("winter-evening", "winter", light="snow")
def _(): cabin(0, .6, "stone", True, 1.15, .7); trees([(-.75, .55, 1.3), (.78, .5, 1.3)], lambda a, b, k: pine(a, b, k, "#7f9a86")); farmer(-.14, -.1, 0, "#c23a2c", .68); farmer(.2, -.1, 0, "#2f6fb4", .68)
if __name__ == "__main__":
    for n, go in J.items():
        if not want or any(n.startswith(w) for w in want): rnd.seed(n); go(); print("好了", n, flush=True)
