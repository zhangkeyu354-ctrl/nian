"""牌桌木板：python table.py <输出目录>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
stage(900, 1300, 6, (0, 0, 0), False, 26); s = bpy.context.scene; s.camera.rotation_euler = (0, 0, 0); s.camera.location = (0, 0, 60)
bpy.data.lights["sun"].energy = 2.2; s.world.node_tree.nodes["Background"].inputs[1].default_value = .42
box(0, 0, -.1, 12, 20, .12, paint("#1d130c"), 0)
for i in range(8):
    x = -3.05 + i * .87; y = -9 + rnd.uniform(0, 2)
    while y < 8: L = rnd.uniform(3.5, 6); box(x, y + L / 2, 0, .855, L - .015, .1, paint(rnd.choice(["#5d3f28", "#553822", "#64442c", "#5a3c25"]), .6, .26, 3.2, .35, (7, .55, 1)), .012); [ball(x + a, y + b, .1, .022, paint("#2e2018", .5), (1, 1, .3), 2) for a in (-.3, .3) for b in (.12, L - .14)]; y += L
shoot(sys.argv[1] + "/table.png")
