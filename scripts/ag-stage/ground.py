"""整块农场的地：python ground.py <输出目录> <spring|summer|autumn|winter> [water]
左 0.25、右 0.45、前 0.22、后 0.55 是边，中间 5×3 格。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
out, season = sys.argv[1:3]; wet = "water" in sys.argv; L, R, F, B = .25, .45, .22, .55
W, H = 5 + L + R, (3 + F) * SQUASH + B
stage(1170, round(1170 * H / W), W, ((5 + R - L) / 2, 0, 0), False, 30, "snow" if season == "winter" else "gold" if season == "autumn" else "day")
s = bpy.context.scene; s.camera.location += Vector((0, math.cos(TILT), math.sin(TILT))) * (H / 2 - F * SQUASH)
river = lambda x, y: 5.09 + .03 * math.sin(y * 3)
off = lambda x, y: x > 5.13 if not wet else x > river(x, y) - .03
turf(-1, -1, 6, 5, season, 760, True, 1, off)
col = {"spring": "#5a8f35", "summer": "#4f8a30", "autumn": "#b9782e", "winter": "#dfe5dd"}[season]
if wet:
    mesh([(river(0, y / 8), y / 8, .004) for y in range(-10, 41)] + [(6.4, 5, .004), (6.4, -1.3, .004)], [list(range(53))], paint("#a98a58", .95, .2, 9)); mesh([(river(0, y / 8) + .05, y / 8, .01) for y in range(-10, 41)] + [(6.4, 5, .01), (6.4, -1.3, .01)], [list(range(53))], water("#4596ba"))
    for i in range(46): y = i / 46 * 4.6 - .5; ball(river(0, y) + rnd.uniform(-.02, .05), y, .015, rnd.uniform(.018, .04), paint("#a3a08f", .9), (1.2, 1, .7), 1, .15)
    for i in range(26): y = rnd.uniform(-.3, 3.6); x = rnd.uniform(5.2, 5.45); rod((x, y - .06, .014), (x + rnd.uniform(-.02, .02), y + .06, .014), .005, paint("#bfe6f2", .3), 5)
else:
    lane([(5.33, -1.5), (5.31, 1), (5.33, 5)], .38)
    for i in range(9): y = -.3 + i * .48; post(5.1, y, .2, grain("#a9793f"), .028); rod((5.1, y, .15), (5.1, y + .48, .15), .016, grain("#b98a4f"))
# 四角打小木桩，格子看得出来
for i in range(6):
    for j in range(4): ball(i + rnd.uniform(-.015, .015), j + rnd.uniform(-.015, .015), .012, .03, paint("#cfc8b2" if season != "winter" else "#a8a69a", .9), (1.2, 1, .7), 1, .15)
# 后面一排树篱，前面零星草丛
i = -.2
while i < 5.05:
    k = rnd.uniform(.75, 1.15); (pine if rnd.random() < .16 else bush)(i, 3.24 + rnd.uniform(-.03, .1), k if True else 1, *([] if season in ("spring", "summer") else [col])); i += .2 * k
for i in range(14): bush(rnd.uniform(-.2, 5), 3.5 + rnd.uniform(0, .25), 1.2, col)
for i in range(6): x = rnd.uniform(-.1, 4.9); bush(x, -.14, .38, col)
if season == "autumn":
    for _ in range(60): x, y = rnd.uniform(-.2, 5), rnd.uniform(-.2, 3.2); ball(x, y, .05, .02, paint(rnd.choice(["#d2742c", "#e0a030", "#b9482a"]), .8), (1.3, .8, .3), 1)
shoot(f"{out}/ground-{season}{'-water' if wet else ''}.png")
