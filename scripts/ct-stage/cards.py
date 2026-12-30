"""发展牌上的小场景：python3 cards.py 输出目录 [名字…]"""
import sys, math, random
from kit import *
import tiles, pieces, props
from tiles import blob, rock, oak, S
from pieces import pal, base
def group(fn, loc=(0, 0, 0), s=1, rz=0):
    """把一段画法整个挪过去、放大、转一下"""
    old = set(bpy.data.objects); fn(); new = [o for o in bpy.data.objects if o not in old and o.type == "MESH"]; e = bpy.data.objects.new("g", None); bpy.context.scene.collection.objects.link(e)
    for o in new: o.parent = e
    e.location = loc; e.scale = (s,) * 3; e.rotation_euler = (0, 0, rz); return e
def ground(c, c2, back):
    n = 90; v = []; f = []; col = []
    for i in range(n + 1):
        for j in range(n + 1):
            x = (i / n - .5) * 12; y = (j / n - .5) * 12 + 2; z = .5 * fbm(x * .5, y * .5, 5) * sm(.6, 2.6, abs(y - .2) + abs(x) * .3) - .02; v.append((x, y, float(z)))
    for i in range(n):
        for j in range(n): q = i * (n + 1) + j; f.append((q, q + n + 1, q + n + 2, q + 1))
    for x, y, z in v: k = float(fbm(x * 2, y * 2, 9)); col.append(mix(S(c), S(c2), sm(.35, .65, k)))
    mesh("ground", v, f, mat("gr", None, .95, vcol=True, bump=.6, scale=50), True, col)
    prim("box", mat("sky", back, 1, emit=.55), (0, 9, 2), (40, .1, 24))
def view(path, target, dist, elev, fov=32, az=0):
    s = bpy.context.scene; s.render.film_transparent = False; c = bpy.data.cameras.new("c"); c.angle = math.radians(fov); o = bpy.data.objects.new("c", c); s.collection.objects.link(o); e, a = math.radians(elev), math.radians(az); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    o.location = Vector(target) + d * dist; o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler(); s.camera = o; s.render.resolution_x = round(480 * Q); s.render.resolution_y = round(400 * Q); s.render.filepath = path; bpy.ops.render.render(write_still=True)
def trees(pts, s=1.6):
    for i, (x, y) in enumerate(pts): o = (tiles.fir(i, .30) if False else oak(i)); put(o, (x, y, 0), s=s) if False else None
def knightman():
    st = mat("steel", "#9fb0c2", .28, metal=.8, spec=.6, bump=.05); dk = mat("steel2", "#5d6d80", .35, metal=.8); red = mat("kred", "#a01812", .7, bump=.3); gold = mat("gold", "#d8a338", .3, metal=.7); lea = mat("lea", "#6a4224", .8, bump=.5); skin = mat("skin", "#e0ac80", .6)
    for x in (-.12, .12): prim("cyl", dk, (x, 0, .16), (.16, .18, .32), bevel=.03); prim("box", st, (x, -.04, .035), (.17, .28, .08), bevel=.03)
    prim("cone", red, (0, 0, .44), (.52, .42, .34), r2=.72, seg=28); prim("ball", st, (0, 0, .70), (.50, .40, .50)); prim("torus", lea, (0, 0, .54), (.45, .36, .3), r2=.12); prim("box", gold, (0, -.20, .54), (.09, .05, .08), bevel=.01)
    for s in (-1, 1): prim("ball", dk, (s * .27, 0, .82), (.24, .24, .20)); prim("cyl", st, (s * .33, -.09, .66), (.13, .13, .30), (.45, -s * .15, 0), bevel=.03)
    prim("ball", skin, (0, -.02, 1.02), (.30, .30, .30)); prim("cyl", st, (0, .01, 1.10), (.36, .36, .24), bevel=.03, seg=32); prim("ball", st, (0, .01, 1.21), (.36, .36, .28)); prim("box", mat("slit", "#14161c", .6), (0, -.165, 1.05), (.25, .06, .055), bevel=.01); prim("box", gold, (0, -.185, 1.07), (.035, .04, .24), bevel=.008)
    for i in range(7): prim("ball", red, (0, -.02 + i * .05, 1.36 + math.sin(i / 6 * math.pi) * .08 - i * .02), (.08, .12, .16), (.5 - i * .2, 0, 0))
    # 盾和剑
    v = []; pts = [(-.2, .24), (0, .28), (.2, .24), (.2, -.02), (.12, -.2), (0, -.32), (-.12, -.2), (-.2, -.02)]; sh = prism_shield(pts, red); sh.location = (-.40, -.26, .62); sh.rotation_euler = (math.pi / 2, 0, -.18); g = prism_shield([(x * .28, y) for x, y in pts], gold); g.location = (-.41, -.292, .62); g.rotation_euler = (math.pi / 2, 0, -.18); g2 = prism_shield([(x, y * .22 + .06) for x, y in pts], gold); g2.location = (-.41, -.292, .62); g2.rotation_euler = (math.pi / 2, 0, -.18)
    prim("box", st, (.42, -.30, 1.10), (.07, .02, .72), (-.12, .1, 0), bevel=.008); prim("cone", st, (.457, -.344, 1.49), (.075, .025, .10), (-.12, .1, 0), seg=4); prim("box", gold, (.385, -.255, .74), (.24, .05, .045), (-.12, .1, 0), bevel=.012); prim("cyl", lea, (.375, -.245, .66), (.045, .045, .14), (-.12, .1, 0)); prim("ball", gold, (.37, -.235, .57), (.07, .07, .07))
def prism_shield(pts, m):
    n = len(pts); v = [(x, y, 0) for x, y in pts] + [(x, y, .035) for x, y in pts]; f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]; o = mesh("shield", v, f, m, False); return o
def treeline(seed, pts):
    for i, (x, y, s) in enumerate(pts):
        m = mat("lf", "#4c8f34", .9, bump=1, scale=30, vary=.2); prim("cyl", mat("bark", "#5a3b24", .9), (x, y, .2 * s), (.1 * s, .1 * s, .5 * s))
        for k in range(5): o = blob(m, seed + i * 7 + k, .3); o.scale = (.5 * s,) * 3; a = k * 1.35; o.location = (x + math.cos(a) * .18 * s, y + math.sin(a) * .18 * s, .62 * s + (.2 * s if k == 0 else 0))
def knight(p): ground("#7aa83a", "#58862c", "#8fc6d8"); group(lambda: pieces.city("red"), (1.05, 2.1, .1), 2.6, -.25); treeline(3, ((-1.7, 1.9, 1.1), (-1.15, 2.7, 1.3), (2.6, 1.5, .9))); group(knightman, (-.12, 0, 0), 1, .14); view(p, (0, 0, .78), 3.9, 9)
def roads(p):
    ground("#c9a55a", "#9fb045", "#f2c98a"); 
    for i in range(5): group(lambda: pieces.road("orange", math.pi / 2), (-.62 + i * .20 + i * i * .035, -.62 + i * .92, .03), 1.45, -.20 - i * .09)
    br = props; group(props.wood, (.75, .15, .02), .72, .5); treeline(5, ((-1.7, 1.5, 1.0), (2.2, 3.0, 1.2), (-1.3, 3.0, 1.0))); group(lambda: pieces.settlement("orange"), (.75, 3.0, .05), 2.6, 0)
    w = mat("shaft", "#8a5a30", .7, bump=.4); h = mat("steelh", "#7f8b99", .35, metal=.8); prim("cyl", w, (.10, -.62, .30), (.05, .05, .64), (.35, .5, 0)); prim("box", h, (.25, -.72, .57), (.30, .13, .13), (.35, .5, .2), bevel=.02); view(p, (0, .5, .30), 4.0, 19)
def plenty(p):
    ground("#8fb544", "#d9b34d", "#f6dfa4"); group(props.wheat, (-.62, .55, 0), 1.25, .2); group(props.wood, (.62, .6, 0), .95, -.35); group(props.wool, (0, -.10, 0), .85); group(props.brick, (-.78, -.32, 0), .72, .3); group(props.ore, (.78, -.30, 0), .82); treeline(8, ((-2.2, 3, 1.2), (2.2, 3.2, 1.3), (.2, 4, 1.2))); view(p, (0, .1, .42), 4.1, 20)
def mono(p):
    ground("#5b4a63", "#6d5970", "#3f3550"); w = mat("chest", "#7a4822", .7, bump=.8, scale=18); g = mat("gold", "#d8a338", .3, metal=.7); L = 1.25; prim("box", w, (0, .1, .30), (L, .75, .55), bevel=.03)
    for x in (-.5, 0, .5): prim("box", g, (x, .1, .30), (.10, .78, .58), bevel=.012)
    lid = [prim("cyl", w, (0, 0, 0), (.78, .78, L), (0, math.pi / 2, 0), seg=40, bevel=.02)] + [prim("cyl", g, (x, 0, 0), (.81, .81, .10), (0, math.pi / 2, 0), seg=40, bevel=.01) for x in (-.5, 0, .5)]; o = join(lid, "lid"); o.location = (0, .60, .80); o.scale = (1, .55, 1); o.rotation_euler = (-1.0, 0, 0)
    rng = random.Random(4)
    for i in range(34): a = rng.uniform(-.5, .5); o = blob(mat("nug%d" % (i % 3), ("#7b899c", "#5b8fc4", "#95a3b5")[i % 3], .4, spec=.6, bump=.6, coat=.5), i, .5, 2, .7); s = rng.uniform(.15, .24); o.scale = (s, s, s); o.location = (a, .08 + rng.uniform(-.25, .25), .60 + (.26 - abs(a) * .3) * rng.random())
    for i, (x, y) in enumerate(((-.85, -.35), (.82, -.42), (.3, -.62), (-.35, -.6))): o = blob(mat("nug1", "#5b8fc4", .4, spec=.6, bump=.6, coat=.5), i + 60, .5, 2, .7); o.scale = (.2, .2, .18); o.location = (x, y, .08)
    prim("box", g, (0, -.295, .46), (.2, .05, .24), bevel=.02); prim("cyl", mat("key", "#1b1418", .6), (0, -.325, .48), (.05, .05, .02), (math.pi / 2, 0, 0)); view(p, (0, .08, .50), 3.8, 19, az=-14)
def vp(p):
    ground("#79ab3c", "#5b8f30", "#a9d3dc"); st = mat("marble", "#eee4cf", .6, bump=.3); rf = mat("copper", "#3f8f83", .6, bump=.4); g = mat("gold", "#d8a338", .3, metal=.7); win = mat("glass", "#f3b84a", .4, emit=.8)
    for k in range(3): prim("box", st, (0, .6, .05 + k * .08), (2.3 - k * .22, 1.7 - k * .22, .09), bevel=.01)
    prim("box", st, (0, .75, .85), (1.25, 1.05, 1.25), bevel=.02); prim("cyl", st, (0, .75, 1.62), (.95, .95, .34), seg=40, bevel=.02); prim("ball", rf, (0, .75, 1.78), (.98, .98, 1.0)); prim("cyl", g, (0, .75, 2.36), (.06, .06, .24)); prim("ball", g, (0, .75, 2.5), (.14, .14, .14))
    for x in (-.52, -.26, 0, .26, .52): prim("cyl", st, (x, .08, .68), (.13, .13, .86), bevel=.01, seg=20); prim("box", st, (x, .08, .27), (.18, .18, .07), bevel=.008); prim("box", st, (x, .08, 1.12), (.18, .18, .06), bevel=.008)
    prim("box", st, (0, .08, 1.20), (1.35, .26, .12), bevel=.01); pieces.gwall(0, .08, 1.26, 1.35, .24, .28, st, 1); prim("box", mat("door", "#4b2f1c", .8), (0, .215, .58), (.22, .05, .62)); 
    for i in range(8): a = i * math.pi / 4 + .39; prim("box", win, (math.cos(a) * .475, .75 + math.sin(a) * .475, 1.62), (.10, .10, .2), (0, 0, a))
    treeline(12, ((-1.9, 1.4, 1.2), (1.95, 1.5, 1.3), (-1.55, .1, .75), (1.6, .2, .8))); view(p, (0, .5, 1.22), 6.7, 11)
SCENES = {"knight": knight, "roads": roads, "plenty": plenty, "mono": mono, "vp": vp}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, f in SCENES.items():
        if want and nm not in want: continue
        reset(); f(os.path.join(out, "dev-" + nm + ".png")); print("ok", nm, flush=True)
