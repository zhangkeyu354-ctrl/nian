"""城市与骑士的棋子：骑士三级、城墙、三座大都会、商人、蛮族船。python3 knights.py 输出目录 [名字…]"""
import sys, math, random
from kit import *
from pieces import COLORS, SECOND, TRIM, full, plinth, tiled, window, flag, tower, crenel, gable, gwall, timber, chimney, city
from sea import sail
from tiles import blob
from mathutils import Matrix, Euler
pi = math.pi
def grab(fn, *Ms):
    """把 fn 捏出来的东西整个挪一挪"""
    old = set(bpy.data.objects); fn(); bpy.context.view_layer.update(); M = Matrix.Identity(4)
    for m in Ms: M = m @ M
    for o in bpy.data.objects:
        if o not in old: o.matrix_world = M @ o.matrix_world
    bpy.context.view_layer.update()
move = lambda x, y, z: Matrix.Translation((x, y, z)); turn = lambda a, ax="Z": Matrix.Rotation(a, 4, ax); grow = lambda s: Matrix.Scale(s, 4)
def stick(m, a, b, r, seg=10, r2=None):
    a, b = Vector(a), Vector(b); d = b - a; return prim("cone" if r2 is not None else "cyl", m, (a + b) / 2, (r * 2, r * 2, d.length), d.to_track_quat("Z", "Y").to_euler(), seg=seg, r2=r2)
def plate(pts, m, loc, rot, th=.012, s=1, bevel=.003):
    n = len(pts); v = [(x * s, y * s, 0) for x, y in pts] + [(x * s, y * s, th) for x, y in pts]; o = mesh("plate", v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)], m, False); o.location = loc; o.rotation_euler = rot
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 2
    return o
HEATER = [(-.5, .62), (0, .70), (.5, .62), (.5, .05), (.32, -.42), (0, -.75), (-.32, -.42), (-.5, .05)]
def stuff(c, on):
    p = full(c); p.update(met=mat("kmet", "#c3ced9", .24, metal=.85, spec=.6) if on else mat("kmet0", "#6f7780", .55, metal=.5), met2=mat("kmetd", "#6d7c8d", .3, metal=.85) if on else mat("kmetd0", "#4f565e", .6, metal=.4), brass=mat("brass2", "#e2ac3c", .28, metal=.75) if on else mat("brassd", "#8f7a4c", .55, metal=.4), lea=mat("klea", "#7a4b28", .8, bump=.5), skin=mat("skin", "#e0ac80", .6), hole=mat("slit", "#14161c", .6), tab=p["roof"] if on else p["deep"], tab2=mat("shiptrim" + c, TRIM[c], .5, coat=.3), wood=mat("kwood", "#8a5a33", .7, bump=.4, scale=40)); return p
def stand(c, lv, on, p, r=.185):
    """圆底座：外圈本家颜色；醒着时台面亮金、睡着时是灰石；正前方几颗铜钉就是几级"""
    prim("cyl", p["tab2"], (0, 0, .012), (r * 2 + .035, (r * 2 + .035) * .95, .034), bevel=.008, seg=48); prim("cyl", p["roof"], (0, 0, .036), (r * 2, r * 1.9, .044), bevel=.010, seg=48)
    prim("cyl", mat("glow", "#f09a00", .35, emit=.35) if on else mat("sleep", "#34363d", .8, bump=.4), (0, 0, .055), (r * 1.72, r * 1.64, .016), seg=48); prim("cyl", mat("lawn", "#9fb765", .95, bump=.8, scale=50) if on else mat("lawn0", "#8d8a80", .95, bump=.8, scale=50), (0, 0, .060), (r * 1.46, r * 1.38, .018), seg=40)
    for i in range(lv): a = -pi / 2 + (i - (lv - 1) / 2) * .46; prim("ball", mat("studk", "#2a1a10", .6), (math.cos(a) * r * .99, math.sin(a) * r * .945, .040), (.062, .040, .050), seg=14); prim("ball", mat("stud", "#ffd76a", .25, metal=.5, emit=.35), (math.cos(a) * r * 1.03, math.sin(a) * r * .985, .042), (.048, .040, .040), seg=14)
def helm(p, z, lv, on, y=0, s=1.0):
    k = s
    if lv == 1:   # 敞脸的锅盔
        prim("ball", p["skin"], (0, y - .004, z), (.118 * k, .112 * k, .118 * k), seg=20); prim("ball", p["met"], (0, y + .004, z + .030 * k), (.132 * k, .130 * k, .110 * k), seg=24); prim("cyl", p["met2"], (0, y, z + .024 * k), (.190 * k, .184 * k, .012 * k), seg=32, bevel=.003); prim("cone", p["met2"], (0, y, z + .094 * k), (.03 * k, .03 * k, .035 * k), seg=10)
        for q in (-1, 1): prim("ball", p["hole"], (q * .024 * k, y - .058 * k, z - .004 * k), (.017 * k, .010 * k, .021 * k), seg=10)
        prim("ball", mat("beard", "#6b3c1c", .9, bump=.8), (0, y - .030 * k, z - .046 * k), (.088 * k, .070 * k, .056 * k), seg=14)
    else:         # 桶盔、眼缝、铜十字
        prim("cyl", p["met"], (0, y, z), (.136 * k, .134 * k, .130 * k), seg=28, bevel=.008); prim("ball", p["met"], (0, y, z + .060 * k), (.134 * k, .132 * k, .078 * k), seg=24); prim("box", p["hole"], (0, y - .064 * k, z + .016 * k), (.098 * k, .016 * k, .018 * k), bevel=.003); prim("box", p["brass"], (0, y - .069 * k, z + .004 * k), (.014 * k, .014 * k, .118 * k), bevel=.003); prim("box", p["brass"], (0, y - .067 * k, z + .036 * k), (.104 * k, .012 * k, .012 * k), bevel=.003); prim("cyl", p["met2"], (0, y, z - .060 * k), (.150 * k, .146 * k, .014 * k), seg=28)
        for q in (-1, 1): [prim("cyl", p["hole"], (q * (.026 + .014 * j) * k, y - (.064 - j * .003) * k, z - .026 * k), (.007 * k, .007 * k, .006), (pi / 2, 0, 0), seg=6) for j in range(2)]
        n = 7 if lv == 3 else 5
        if on:
            for i in range(n): t = i / (n - 1); a = -.7 + t * 2.3; q = .052 * k; prim("ball", p["cloth"] if i % 2 == 0 else p["tab2"], (0, y + math.sin(a) * q * 1.25, z + (.098 + math.cos(a) * .034) * k), (.030 * k, .042 * k, .056 * k), (-a, 0, 0), seg=12)
        else: prim("ball", p["met2"], (0, y, z + .102 * k), (.024 * k,) * 3, seg=10)
def sword(p, base, tip, k=1.0):
    a, b = Vector(base), Vector(tip); d = (b - a).normalized(); q = d.to_track_quat("Z", "Y").to_euler(); at = lambda t: a + d * t * k; L = (b - a).length
    prim("cyl", p["lea"], at(.0), (.017 * k, .017 * k, .060 * k), q, seg=10); prim("ball", p["brass"], at(-.036), (.026 * k,) * 3, seg=10); prim("box", p["brass"], at(.034), (.092 * k, .020 * k, .016 * k), q, bevel=.004); prim("box", p["met"], a + d * (.04 * k + (L - .04 * k) / 2), (.034 * k, .010 * k, L - .04 * k), q, bevel=.003); prim("cone", p["met"], b + d * .016 * k, (.045 * k, .013 * k, .036 * k), q, seg=4)
def body(p, lv, on, z=.07):
    """站着的兵：靴子、罩袍、胸甲、披风"""
    for q in (-1, 1): prim("cyl", p["met2"] if lv > 1 else p["lea"], (q * .038, 0, z + .040), (.056, .058, .082), bevel=.008, seg=16); prim("ball", p["met2"] if lv > 1 else p["lea"], (q * .040, -.018, z + .012), (.062, .092, .044), seg=16)
    prim("cone", p["tab"], (0, 0, z + .118), (.182, .150, .112), r2=.76, seg=28, bevel=.004); prim("cyl", p["tab2"], (0, 0, z + .070), (.186, .154, .014), seg=28, bevel=.003); prim("ball", p["met"] if lv > 1 else p["tab"], (0, 0, z + .192), (.168, .138, .150), seg=24)
    if lv > 1: prim("box", p["tab"], (0, -.060, z + .165), (.088, .024, .140), bevel=.008); prim("box", p["brass"], (0, -.075, z + .190), (.014, .008, .066), bevel=.002); prim("box", p["brass"], (0, -.075, z + .200), (.046, .008, .014), bevel=.002)
    prim("torus", p["lea"], (0, 0, z + .150), (.152, .126, .10), r2=.11); prim("box", p["brass"], (0, -.074, z + .150), (.030, .016, .028), bevel=.004)
    for q in (-1, 1): prim("ball", p["met2"] if lv > 1 else p["lea"], (q * .088, 0, z + .222), (.078, .080, .064), seg=18)
    if lv > 1:
        K = 9; v = []; f = []
        for i in range(K + 1):
            for j in range(7): a = -1.15 + 2.3 * i / K; t = j / 6; r = .082 + .055 * t + .010 * math.sin(i * 2.1) * t; v.append((math.sin(a) * r, math.cos(a) * r * .95 + .008 + t * .02, z + .245 - t * .225))
        for i in range(K):
            for j in range(6): f.append((i * 7 + j, i * 7 + j + 1, i * 7 + j + 8, i * 7 + j + 7))
        mesh("cape", v, f, p["cloth"] if on else p["deep"]).modifiers.new("t", "SOLIDIFY").thickness = .008
def arm(p, q, hand, z=.07, lv=1): stick(p["met"] if lv > 1 else p["tab"], (q * .092, 0, z + .216), hand, .026, 14); prim("ball", p["met2"] if lv > 1 else p["skin"], hand, (.050, .050, .050), seg=14)
def shield(p, lv, loc, rot):
    if lv == 1:
        M = Matrix.LocRotScale(Vector(loc), Euler(rot), None)
        def f(): prim("cyl", p["wood"], (0, 0, 0), (.170, .170, .018), seg=30, bevel=.004); prim("torus", p["met2"], (0, 0, .004), (.162, .162, .12), r2=.05); prim("cyl", p["roof"], (0, 0, .010), (.128, .128, .010), seg=28); prim("ball", p["met"], (0, 0, .018), (.052, .052, .036), seg=16)
        grab(f, M)
    else:
        s = .150 if lv == 2 else .130; M = Matrix.LocRotScale(Vector(loc), Euler(rot), None)
        def f(): plate(HEATER, p["brass"], (0, 0, 0), (0, 0, 0), .014, s * 1.14, .004); plate(HEATER, p["roof"], (0, 0, .008), (0, 0, 0), .012, s, .003); prim("box", p["tab2"], (0, .008 * 1, .022), (s * .20, s * 1.16, .006), bevel=.002); prim("box", p["tab2"], (0, s * .20, .022), (s * .94, s * .20, .006), bevel=.002); prim("ball", p["brass"], (0, s * .20, .026), (.030, .030, .016), seg=12)
        grab(f, M)
def spear(p, a, b): d = (Vector(b) - Vector(a)).normalized(); stick(p["wood"], a, b, .009, 8); t = Vector(b); prim("cone", p["met"], t + d * .035, (.040, .016, .085), d.to_track_quat("Z", "Y").to_euler(), seg=4); prim("cyl", p["brass"], t - d * .006, (.026, .026, .016), d.to_track_quat("Z", "Y").to_euler(), seg=12)
def pennon(p, at, L, h, drop=.0):
    x, y, z = at; v = []; f = []; K = 9
    for i in range(K + 1): t = i / K; [v.append((x + t * L, y - .018 * math.sin(t * 5), z - j * h * (1 - t * .72) - t * h * .14 - drop * t * t)) for j in (0, 1)]
    for i in range(K): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    mesh("pennon", v, f, p["cloth"]).modifiers.new("t", "SOLIDIFY").thickness = .006
def horse(p, on):
    """朝 +x 的战马，披着本家颜色的马衣"""
    hide = mat("hide" + str(on), "#efe6d6" if on else "#8d857a", .7, bump=.15); hoof = mat("hoof", "#3a2a20", .6); mane = mat("mane", "#5a3a22" if on else "#55504a", .9, bump=.8, scale=60)
    for x, y in ((.095, .038), (.095, -.038), (-.095, .038), (-.095, -.038)): stick(hide, (x, y, .13), (x + .004, y, .025), .019, 12); prim("cyl", hoof, (x + .006, y, .014), (.046, .044, .030), seg=14, bevel=.004)
    prim("ball", hide, (0, 0, .185), (.300, .135, .150), seg=28)
    v = []; f = []; N = 44; J = 8   # 马衣
    for i in range(N):
        a = i / N * 2 * pi; cx, sy = math.cos(a), math.sin(a)
        for j in range(J): t = j / (J - 1); r = .55 + .62 * min(1, t * 1.7) ** .7 + .06 * t; w = 1 + .035 * math.sin(i * 1.7) * t; v.append((cx * .137 * r * w, sy * .068 * (r + .22 * t) * w, .262 - .165 * t ** 1.35 - (0 if t < .99 else .012 * (i % 2))))
    for i in range(N):
        for j in range(J - 1): b = (i + 1) % N; f.append((i * J + j, i * J + j + 1, b * J + j + 1, b * J + j))
    mesh("capar", v, f, p["roof"] if on else p["deep"]).modifiers.new("t", "SOLIDIFY").thickness = .008
    for i in range(N): a = v[i * J + J - 2]; b = v[((i + 1) % N) * J + J - 2]; stick(p["tab2"], a, b, .0075, 6)
    k = 1 if on else 0; n1 = (.205, 0, .305) if on else (.232, 0, .245)
    stick(hide, (.100, 0, .205), n1, .056, 18, .66); prim("ball", hide, n1, (.082, .072, .082), seg=18); snout = (n1[0] + .080, 0, n1[2] - (.046 if on else .070)); stick(hide, n1, snout, .032, 14, .78); prim("ball", hide, snout, (.050, .046, .044), seg=14)
    stick(p["roof"] if on else p["deep"], (.105, 0, .202), (n1[0] - .022, 0, n1[2] - .024), .062, 18, .72)
    for q in (-1, 1): prim("cone", hide, (n1[0] - .012, q * .022, n1[2] + .050), (.022, .018, .042), (q * -.2, -.1, 0), seg=8); prim("ball", hoof, (n1[0] + .026, q * .032, n1[2] + .004), (.013, .008, .015), seg=8)
    for i in range(7): t = i / 6; prim("ball", mane, (.075 + (n1[0] - .030 - .075) * t, 0, .250 + (n1[2] + .035 - .250) * t), (.046, .022, .052), (0, .5, 0), seg=10)
    stick(p["brass"], (n1[0] + .036, -.030, n1[2] - .016), (n1[0] + .036, .030, n1[2] - .016), .006, 6); prim("cone", p["brass"], (n1[0] + .020, 0, n1[2] + .058), (.020, .020, .060), (0, .35, 0), seg=10) if on else None
    for i in range(5): t = i / 4; prim("ball", mane, (-.150 - .042 * math.sin(t * 2.2), 0, .235 - .130 * t), (.042, .036, .062), seg=10)
def rider(p, on):
    prim("ball", p["met"], (-.02, 0, .345), (.128, .142, .150), seg=22); prim("cone", p["tab"], (-.02, 0, .290), (.168, .168, .070), r2=.72, seg=24)
    for q in (-1, 1): prim("ball", p["met2"], (-.02, q * .078, .378), (.066, .066, .056), seg=16); stick(p["met"], (.0, q * .070, .275), (.045, q * .094, .185), .024, 12); prim("ball", p["met2"], (.060, q * .096, .172), (.074, .036, .034), seg=12)
def soldier(c, lv, on):
    p = stuff(c, on); stand(c, lv, on, p, .185 if lv < 3 else .205); z = .068
    if lv < 3:
        body(p, lv, on, z); helm(p, z + (.318 if on else .306), lv, on, 0 if on else -.012, 1.14)
        if lv == 1:
            if on: arm(p, 1, (.135, -.040, z + .245)); spear(p, (.180, -.030, z + .03), (.100, -.052, z + .52)); arm(p, -1, (-.115, -.070, z + .165)); shield(p, 1, (-.112, -.098, z + .165), (pi / 2, 0, -.22))
            else: arm(p, 1, (.130, -.040, z + .150)); spear(p, (.140, -.045, z + .005), (.140, -.030, z + .400)); arm(p, -1, (-.105, -.050, z + .120)); shield(p, 1, (-.118, -.092, z + .075), (pi / 2 - .25, 0, -.12))
        else:
            if on: arm(p, 1, (.155, -.050, z + .270), z, 2); sword(p, (.155, -.055, z + .285), (.245, -.070, z + .560), 1.25); arm(p, -1, (-.115, -.070, z + .175), z, 2); shield(p, 2, (-.112, -.100, z + .165), (pi / 2, 0, -.22))
            else: arm(p, 1, (.020, -.100, z + .175), z, 2); arm(p, -1, (-.020, -.100, z + .170), z, 2); sword(p, (.0, -.118, z + .195), (.0, -.120, z + .004), 1.25); shield(p, 2, (.125, -.060, z + .105), (pi / 2 - .2, 0, .30))
        return
    def mounted():
        horse(p, on); rider(p, on)
    yaw = -.62
    if on: grab(mounted, move(.09, 0, 0), turn(-.34, "Y"), move(-.09, 0, .012), turn(yaw), grow(1.16), move(0, 0, z - .004))
    else: grab(mounted, turn(yaw), grow(1.10), move(-.01, 0, z - .004))
    H = Vector((math.cos(yaw), math.sin(yaw), 0)); s = Vector((H.y, -H.x, 0)); C = Vector((-.10, .058, z + .555)) if on else Vector((-.028, .012, z + .502))
    def head(): helm(p, 0, 3, on, 0, 1.06)
    grab(head, turn(.42), Matrix.Translation(C))
    sh = Vector((C.x, C.y, C.z - .115))
    if on: h = sh + Vector((.105, -.075, .010)); stick(p["met"], sh + Vector((.05, -.05, 0)), h, .026, 12); prim("ball", p["met2"], h, (.055,) * 3, seg=14); a, b = h + Vector((-.06, .01, -.17)), h + Vector((.115, -.02, .30)); stick(p["tab2"], a, b, .013, 10); stick(p["brass"], h + Vector((.012, 0, .022)), h + Vector((.030, 0, .07)), .032, 16, .4); d = (b - a).normalized(); prim("cone", p["met"], b + d * .03, (.034, .034, .075), d.to_track_quat("Z", "Y").to_euler(), seg=8); pennon(p, tuple(b - d * .015), .150, .085)
    else: h = sh + Vector((.085, -.075, -.07)); stick(p["met"], sh + Vector((.05, -.05, 0)), h, .026, 12); prim("ball", p["met2"], h, (.055,) * 3, seg=14); a, b = h + Vector((.012, 0, -.24)), h + Vector((.012, .02, .28)); stick(p["wood"], a, b, .012, 10); prim("cone", p["met"], b + Vector((0, 0, .03)), (.034, .034, .07), seg=8); pennon(p, tuple(b), .050, .090, .10)
    shield(p, 3, tuple(sh + Vector((-.105, -.085, -.045))), (pi / 2, 0, -.30))

# ---------- 城墙：套在城市外面的一圈，后半圈先画、前半圈压在城市前头 ----------
def wall(c, front):
    p = full(c); st = mat("cwst", "#c9bda4", .9, bump=.9, scale=18); dk = mat("cwdk", "#94876f", .9, bump=.9, scale=18); cap = mat("cwcap", "#e6dcc4", .85, bump=.5); R = .455; n = 10; E = .93; P = [(math.cos(-pi / 2 + (i + .5) / n * 2 * pi) * R, math.sin(-pi / 2 + (i + .5) / n * 2 * pi) * R * E) for i in range(n)]
    for i in range(n):
        a, b = Vector((*P[i - 1], 0)), Vector((*P[i], 0)); m = (a + b) / 2; mine = m.y < .02
        if mine == front:
            d = b - a; L = d.length; r = math.atan2(d.y, d.x); h = .150; gate = front and i == 0; prim("box", dk, (m.x, m.y, .025), (L, .085, .06), (0, 0, r), bevel=.006)
            if gate:
                for s in (-1, 1): prim("box", st, (m.x + s * L * .36, m.y, h / 2), (L * .30, .066, h), (0, 0, r), bevel=.004)
                prim("box", st, (m.x, m.y, h * .86), (L, .066, h * .30), (0, 0, r), bevel=.004); prim("box", mat("door", "#4b2f1c", .8, bump=.5), (m.x, m.y - .006, .055), (L * .46, .050, .115), (0, 0, r)); [prim("box", mat("iron", "#33343a", .4, metal=.7), (m.x + k * L * .13, m.y - .036, .055), (.007, .010, .110), (0, 0, r)) for k in (-1, 0, 1)]; [prim("box", mat("iron", "#33343a", .4, metal=.7), (m.x, m.y - .037, z), (L * .46, .010, .007), (0, 0, r)) for z in (.035, .080)]
            else: prim("box", st, (m.x, m.y, h / 2), (L, .066, h), (0, 0, r), bevel=.004)
            prim("box", cap, (m.x, m.y, h + .006), (L, .086, .016), (0, 0, r), bevel=.004); k = 4
            for j in range(k): t = (j + .5) / k; q = a + d * t; prim("box", st, (q.x, q.y, h + .032), (L / k * .56, .070, .046), (0, 0, r), bevel=.005)
            for j in range(5): t = random.Random(i * 9 + j).random(); q = a + d * t; prim("box", dk, (q.x + math.sin(r) * .034, q.y - math.cos(r) * .034, .03 + random.Random(i * 7 + j).random() * .10), (.038, .006, .018), (0, 0, r), bevel=.002)
    for i in range(n):
        x, y = P[i]
        if (y < .02) != front: continue
        prim("cyl", dk, (x, y, .03), (.124, .124, .06), bevel=.006, seg=18); prim("cyl", st, (x, y, .105), (.100, .100, .21), seg=18); prim("cyl", cap, (x, y, .212), (.126, .126, .020), bevel=.004, seg=18); prim("cone", p["roof"] if i % 2 else p["roof2"], (x, y, .262), (.124, .124, .086), seg=18); prim("ball", mat("brass", "#e8b63e", .3, metal=.7), (x, y, .308), (.018, .018, .018), seg=8)
    if front:
        for s in (-1, 1): x, y = P[0 if s > 0 else -1]; prim("box", p["cloth"], (x, y - .056, .115), (.050, .008, .095), bevel=.002); prim("box", p["trim2"], (x, y - .061, .115), (.050, .006, .014))
# ---------- 大都会：在城市上再长一座地标。科学绿、贸易黄、政治蓝，脚下和旗子还是本家颜色 ----------
METRO = (("#1f8a4c", "#2fae66", "#0f5a30"), ("#e6a400", "#ffc814", "#8a5c04"), ("#2a5fc4", "#4d86e8", "#173a80"))
def ribs(m, x, y, z, r, h, n=10):
    for i in range(n):
        a = i / n * 2 * pi; q = None
        for j in range(7): t = j / 6 * pi / 2; pt = (x + math.cos(a) * r * math.cos(t), y + math.sin(a) * r * math.cos(t), z + h * math.sin(t)); q and stick(m, q, pt, .0055, 6); q = pt
def dome(m, x, y, z, r, h): v = []; f = []; N = 32; J = 9; [v.append((x + math.cos(i / N * 2 * pi) * r * math.cos(j / J * pi / 2), y + math.sin(i / N * 2 * pi) * r * math.cos(j / J * pi / 2), z + h * math.sin(j / J * pi / 2))) for j in range(J + 1) for i in range(N)]; [f.append((j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i)) for j in range(J) for i in range(N)]; mesh("dome", v, f, m)
def arch(x, y, z, w, h, p): prim("box", p["win"], (x, y, z + h * .4), (w, .010, h * .8)); prim("cyl", p["win"], (x, y, z + h * .8), (w, w, .010), (pi / 2, 0, 0), seg=18); [prim("box", p["marble"], (x + s * (w / 2 + .006), y - .003, z + h * .42), (.012, .016, h * .84), bevel=.002) for s in (-1, 1)]; prim("torus", p["marble"], (x, y - .003, z + h * .8), (w + .010, w + .010, .10), (pi / 2, 0, 0), r2=.055); prim("box", p["marble"], (x, y - .004, z), (w + .035, .022, .010), bevel=.002)
def metro(k, c):
    p = full(c); a, b, d = METRO[k]; p.update(wall2=mat("keep", "#e9dcc0", .85, bump=.5, scale=24), wall3=mat("cwall", "#cfc3aa", .9, bump=.8, scale=22), marble=mat("mmar", "#f4ecd8", .6, bump=.2, coat=.15), gold=mat("mgold", "#dfa01c", .25, metal=.75), T=mat("mt%d" % k, a, .42, bump=.12, coat=.5), T2=mat("mu%d" % k, b, .45, coat=.4), T3=mat("mv%d" % k, d, .6)); plinth(.40, c, p, 8); M = p["marble"]
    # 脚下一圈本家的房子和旗
    for x, y, w, h, ax in ((-.245, -.155, .15, .115, 1), (.255, -.140, .14, .105, 1)): prim("box", p["wall"], (x, y, .04 + h / 2), (w, .12, h), bevel=.003); gwall(x, y, .04 + h, w, .12, .085, p["wall"], 1); tiled(x, y, .04 + h, w, .12, .090, p, 1, .02, 4); window(x, y - .062, .04 + h * .62, p, .036, .040, False); timber(x, y - .062, .04, w, h, p)
    prim("cyl", M, (0, .035, .055), (.50, .46, .05), bevel=.008, seg=44); prim("cyl", M, (0, .035, .085), (.44, .40, .03), bevel=.006, seg=44)
    for i in range(4): prim("box", M, (0, -.205 - i * .026, .070 - i * .016), (.17, .034, .022), bevel=.003)
    for s in (-1, 1): flag(s * .335, .06, .03, .40, p, .13, .08)
    if k == 0:    # 科学：绿穹顶的天文馆，黄铜浑天仪
        prim("cyl", M, (0, .035, .185), (.38, .35, .19), seg=40); [arch(math.sin(t) * .19, .035 - math.cos(t) * .175, .115, .044, .115, p) for t in (0,)]
        for i in range(14): t = i / 14 * 2 * pi; x, y = math.sin(t) * .196, .035 - math.cos(t) * .181; prim("cyl", M, (x, y, .185), (.024, .024, .18), seg=10); prim("box", M, (x, y, .278), (.034, .034, .014), (0, 0, t), bevel=.002)
        for t in (-1.0, -.55, .55, 1.0): prim("box", p["win"], (math.sin(t) * .186, .035 - math.cos(t) * .172, .195), (.040, .012, .085), (0, 0, t))
        prim("cyl", M, (0, .035, .295), (.43, .40, .028), bevel=.006, seg=44); prim("cyl", p["gold"], (0, .035, .312), (.40, .37, .012), seg=44); prim("cyl", M, (0, .035, .345), (.33, .31, .065), seg=36); [prim("box", p["win"], (math.sin(t) * .163, .035 - math.cos(t) * .153, .348), (.024, .010, .036), (0, 0, t)) for t in (-1.2, -.72, -.24, .24, .72, 1.2)]
        dome(p["T"], 0, .035, .378, .165, .185); ribs(p["gold"], 0, .035, .378, .167, .187, 12); prim("cyl", M, (0, .035, .575), (.075, .075, .045), seg=20); dome(p["T2"], 0, .035, .597, .040, .040); C = (0, .035, .715); stick(p["gold"], (0, .035, .63), (0, .035, .665), .007, 8)
        prim("ball", p["T2"], C, (.050,) * 3, seg=18); [prim("torus", p["gold"], C, (.135, .135, .135), r, r2=.045) for r in ((pi / 2, 0, .4), (pi / 2 - .9, .3, 0), (.35, .2, 0))]
        stick(p["gold"], (.205, -.055, .33), (.275, -.125, .405), .020, 14); stick(p["T3"], (.270, -.120, .400), (.292, -.142, .424), .025, 14); prim("cyl", M, (.22, -.07, .31), (.05, .05, .04), seg=14)
    elif k == 1:  # 贸易：金顶大钟楼，底下是拱廊集市
        prim("box", M, (0, .04, .175), (.40, .29, .18), bevel=.006); [arch(x, -.108, .098, .062, .115, p) for x in (-.135, -.045, .045, .135)]; prim("box", M, (0, .04, .272), (.43, .32, .020), bevel=.004); prim("box", p["gold"], (0, .04, .286), (.415, .305, .010), bevel=.002)
        for i in range(8): x = -.1925 + i * .055; prim("box", p["T"] if i % 2 else M, (x, -.150, .232), (.054, .105, .010), (.42, 0, 0), bevel=.002)
        for sx in (-1, 1): tiled(sx * .125, .04, .29, .15, .27, .075, dict(p, roof=p["T"], roof2=p["T2"], deep=p["T3"], trim2=M), 1, .02, 4)
        prim("box", M, (0, .04, .43), (.155, .150, .32), bevel=.005); [prim("box", p["wall2"], (s * .072, -.037, .43), (.022, .012, .32), bevel=.002) for s in (-1, 1)]; prim("box", M, (0, .04, .595), (.19, .185, .022), bevel=.005)
        prim("cyl", p["gold"], (0, -.040, .505), (.130, .130, .014), (pi / 2, 0, 0), seg=36, bevel=.003); prim("cyl", mat("dial", "#fff6dd", .5), (0, -.048, .505), (.106, .106, .010), (pi / 2, 0, 0), seg=36); ink = mat("ink", "#2b1c12", .5); stick(ink, (0, -.055, .505), (0, -.055, .545), .0045, 6); stick(ink, (0, -.055, .505), (.026, -.055, .490), .0045, 6); [prim("box", ink, (math.sin(i * pi / 2) * .044, -.054, .505 + math.cos(i * pi / 2) * .044), (.006, .004, .012), (0, i * pi / 2, 0)) for i in range(4)]
        [prim("cyl", M, (sx * .062, .04 + sy * .060, .645), (.022, .022, .085), seg=10) for sx in (-1, 1) for sy in (-1, 1)]; prim("cone", p["gold"], (0, .04, .640), (.072, .072, .060), r2=.45, seg=20); prim("box", M, (0, .04, .692), (.17, .165, .016), bevel=.004); [prim("cone", p["T"] if i % 2 == 0 else p["T2"], (0, .04, .728 + i * .042), (.215 - i * .052, .215 - i * .052, .062), r2=.62, seg=4, rot=(0, 0, pi / 4), smooth=False) for i in range(4)]; prim("ball", p["gold"], (0, .04, .900), (.034,) * 3, seg=12); prim("cone", p["gold"], (0, .04, .935), (.012, .012, .05), seg=8)
        for x, y, q in ((-.10, -.26, "a"), (.11, -.27, "b")): prim("box", mat("crate", "#a8733f", .85, bump=.6), (x, y, .062), (.055, .050, .050), bevel=.004); [prim("ball", mat("fruit" + q, "#d6402a" if q == "a" else "#f0a01c", .6), (x + u, y + w, .092), (.024,) * 3, seg=10) for u in (-.014, .014) for w in (-.012, .012)]
    else:         # 政治：蓝尖顶的城堡议会，双塔夹门楼
        prim("box", M, (0, .06, .21), (.32, .24, .25), bevel=.006); q = dict(p, roof=p["T"], roof2=p["T2"], deep=p["T3"], trim2=p["gold"], stone=mat("mst", "#cfc4ac", .85, bump=.5), wall2=M, cloth=p["cloth"]); tiled(0, .06, .335, .32, .24, .17, q, 0, .02, 6)
        for s in (-1, 1): tower(s * .185, -.02, .062, .42, q, .22, .10, 0); tower(s * .165, .17, .048, .50, q, .18, 0, 0); [prim("box", p["win"], (s * .185, -.084, z), (.022, .008, .050)) for z in (.20, .32, .42)]
        tower(0, .10, .078, .60, q, .27, .16, 0); [prim("box", p["win"], (x, .021, z), (.020, .008, .046)) for x in (-.026, .026) for z in (.50, .59)]
        prim("box", M, (0, -.075, .20), (.20, .06, .23), bevel=.005); gwall(0, -.075, .315, .20, .06, .10, M, 1); [prim("box", p["gold"], (k2 * .053, -.108, .365), (.012, .010, .128), (0, k2 * .80 * -1 + 0, 0), bevel=.002) for k2 in (-1, 1)]; arch(0, -.108, .098, .080, .150, dict(p, win=mat("door", "#4b2f1c", .8))); prim("cyl", p["gold"], (0, -.110, .335), (.060, .060, .012), (pi / 2, 0, 0), seg=24); prim("cyl", p["T"], (0, -.117, .335), (.042, .042, .008), (pi / 2, 0, 0), seg=24)
        for s in (-1, 1): prim("box", p["T"], (s * .075, -.112, .225), (.030, .008, .13), bevel=.002); prim("box", p["gold"], (s * .075, -.117, .165), (.030, .006, .010))
# ---------- 商人 ----------
def merchant():
    """戴宽边帽的行商，牵着一辆条纹棚小车；不属于哪一家的颜色"""
    y1 = mat("my", "#d98c04", .75, bump=.3); y2 = mat("mc", "#fbf0d2", .8, bump=.2); wd = mat("vw", "#8a5a33", .75, bump=.5); dk = mat("vd", "#54331b", .8, bump=.5); gr = mat("mgcoat", "#1f7f74", .75, bump=.3); br = mat("brass2", "#e2ac3c", .28, metal=.75); sk = mat("skin", "#e0ac80", .6)
    prim("cyl", mat("kerb", "#efe3c6", .8, bump=.4), (0, 0, .010), (.50, .46, .032), bevel=.008, seg=44); prim("cyl", y1, (0, 0, .030), (.465, .425, .030), bevel=.006, seg=44); prim("cyl", mat("yard", "#b9a468", .95, bump=.8, scale=50), (0, 0, .040), (.40, .365, .030), seg=40)
    def cart():
        prim("box", wd, (0, 0, .125), (.20, .15, .075), bevel=.006); [prim("box", dk, (0, -.078, z), (.205, .008, .008)) for z in (.10, .125, .150)]
        for s in (-1, 1): prim("torus", dk, (0, s * .092, .078), (.125, .125, .16), (pi / 2, 0, 0), r2=.09); [stick(wd, (math.cos(a) * .058, s * .092, .078 + math.sin(a) * .058), (-math.cos(a) * .058, s * .092, .078 - math.sin(a) * .058), .006, 6) for a in (0, pi / 4, pi / 2, 3 * pi / 4)]; prim("cyl", br, (0, s * .096, .078), (.034, .034, .020), (pi / 2, 0, 0), seg=12)
        [prim("cyl", wd, (sx * .092, sy * .066, .235), (.011, .011, .17), seg=8) for sx in (-1, 1) for sy in (-1, 1)]; N = 8
        for i in range(N): t0, t1 = i / N, (i + 1) / N; v = []; [v.append((-.125 + .25 * t, math.cos(a) * .105, .290 + math.sin(a) * .075)) for t in (t0, t1) for a in [j / 9 * pi for j in range(10)]]; o = mesh("awn", v, [(j, j + 1, j + 11, j + 10) for j in range(9)], y1 if i % 2 else y2); o.modifiers.new("t", "SOLIDIFY").thickness = .008; prim("cyl", y1 if i % 2 else y2, (-.125 + .25 * (t0 + t1) / 2, -.106, .286), (.031, .031, .010), (pi / 2, 0, 0), seg=12)
        for x, y, m, r in ((-.055, -.03, "#c8372d", .042), (.0, -.03, "#2f7fb8", .042), (.055, -.03, "#7b3f98", .042)): prim("cyl", mat("rl" + m, m, .8, bump=.35, scale=70), (x, -.01, .180), (r, r, .15), (pi / 2, 0, 0), seg=16); prim("cyl", y2, (x, -.087, .180), (r * .6, r * .6, .006), (pi / 2, 0, 0), seg=14)
    grab(cart, turn(.30), move(.055, .045, .045))
    def man():
        for s in (-1, 1): prim("ball", dk, (s * .034, -.012, .012), (.055, .082, .040), seg=14)
        prim("cone", gr, (0, 0, .108), (.190, .165, .190), r2=.62, seg=28, bevel=.004); prim("cyl", y2, (0, 0, .020), (.194, .169, .014), seg=28); prim("ball", gr, (0, 0, .200), (.150, .130, .100), seg=20); prim("box", y1, (0, -.070, .125), (.030, .020, .170), (-.17, 0, 0), bevel=.003); prim("torus", dk, (0, 0, .135), (.150, .132, .10), r2=.10); prim("ball", br, (0, -.080, .135), (.026,) * 3, seg=10)
        prim("ball", sk, (0, -.006, .275), (.118, .112, .116), seg=20); prim("ball", mat("beard2", "#efe6d6", .9, bump=.8), (0, -.032, .240), (.096, .076, .085), seg=14); [prim("ball", mat("slit", "#14161c", .6), (s * .024, -.060, .284), (.015, .009, .018), seg=8) for s in (-1, 1)]; prim("ball", mat("nose", "#d08a62", .6), (0, -.066, .268), (.026, .024, .024), seg=10)
        prim("cyl", y1, (0, .004, .322), (.205, .195, .014), (-.10, 0, 0), seg=32, bevel=.004); prim("cone", y1, (0, .010, .362), (.125, .120, .075), (-.10, 0, 0), r2=.72, seg=26, bevel=.004); prim("cyl", dk, (0, .007, .336), (.126, .121, .018), (-.10, 0, 0), seg=26); [prim("ball", mat("feather", "#d6402a", .8), (.058 + i * .012, .010 + i * .012, .355 + i * .024), (.020, .014, .038), (0, .5, 0), seg=8) for i in range(4)]
        stick(gr, (-.070, 0, .215), (-.118, -.060, .165), .024, 12); prim("ball", sk, (-.122, -.066, .162), (.040,) * 3, seg=12); prim("ball", mat("sack", "#a98350", .95, bump=.9, scale=50), (-.124, -.072, .115), (.078, .072, .084), seg=16); prim("cyl", br, (-.124, -.106, .118), (.034, .034, .010), (pi / 2, 0, 0), seg=16); stick(gr, (.070, 0, .215), (.115, -.035, .175), .024, 12); prim("ball", sk, (.119, -.040, .172), (.040,) * 3, seg=12); stick(wd, (.122, -.050, .0), (.122, -.040, .300), .009, 8); prim("ball", br, (.122, -.040, .305), (.026,) * 3, seg=10)
    grab(man, grow(1.06), move(-.060, -.090, .050))
# ---------- 蛮族：龙头长船和举斧的人 ----------
def longship(yaw=-2.55, size=1.0):
    wood = mat("lsw", "#5e3a22", .7, bump=.6, scale=30, coat=.15); dk = mat("lsd", "#2f1d14", .8, bump=.5); gold = mat("lsg", "#d9a02c", .3, metal=.75); red = mat("lsr", "#a01a12", .8, bump=.25, scale=50); cr = mat("lsc", "#efe2c4", .85, bump=.2); iron = mat("kmet", "#c3ced9", .24, metal=.85); L = .42; hw = lambda t: .100 * max(0, 1 - abs(t) ** 2.6) ** .75 + .004; rise = lambda t: .15 * abs(t) ** 3.4; ca, sa = math.cos(yaw), math.sin(yaw); Z = size; W = lambda u, w, z: (Z * (u * ca - w * sa), Z * (u * sa + w * ca), Z * z)
    n = 30; prof = [(1.02, .150), (1.0, .120), (.92, .075), (.62, .028), (.2, .004)]; prof += [(-a, z) for a, z in reversed(prof)]; J = len(prof); v = []; fs = ([], [])
    for i in range(n + 1): t = i / n * 2 - 1; [v.append(W(t * L, a * hw(t), z + rise(t))) for a, z in prof]
    for i in range(n): [fs[(min(j, J - 2 - j)) % 2].append((i * J + j, i * J + j + 1, (i + 1) * J + j + 1, (i + 1) * J + j)) for j in range(J - 1)]
    for q, m in enumerate((dk, wood)): mesh("lhull%d" % q, v, fs[q], m).modifiers.new("t", "SOLIDIFY").thickness = .010 * Z
    dv = [W((i / n * 2 - 1) * L * .97, s * hw(i / n * 2 - 1) * .95, .105 + rise(i / n * 2 - 1) * .8) for i in range(n + 1) for s in (-1, 1)]; mesh("deck", dv, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(n)], mat("lsdk", "#8a5f3a", .8, bump=.4), False)
    for s in (-1, 1):
        for i in range(n): t0, t1 = i / n * 2 - 1, (i + 1) / n * 2 - 1; stick(gold, W(t0 * L, s * hw(t0) * 1.03, .154 + rise(t0)), W(t1 * L, s * hw(t1) * 1.03, .154 + rise(t1)), .0055 * Z, 6)
        cs = ("#a01a12", "#e0b13a", "#2c3a4a", "#efe2c4")
        for i in range(7): u = -.24 + i * .08; X = W(u, s * (hw(u / L) + .014), .140 + rise(u / L)); prim("cyl", mat("lshs%d" % (i % 4), cs[i % 4], .6, coat=.2), X, (.088 * Z, .088 * Z, .012 * Z), (pi / 2, 0, yaw), bevel=.003, seg=20); X = W(u, s * (hw(u / L) + .024), .140 + rise(u / L)); prim("ball", iron, X, (.030 * Z,) * 3, seg=10)
        for i in range(5): u = -.20 + i * .10; a = W(u, s * hw(u / L) * .9, .155); b = W(u - .05, s * (hw(u / L) + .17), .012); stick(wood, a, b, .0055 * Z, 6); d = Vector(b) - Vector(a); prim("box", wood, b, (.026 * Z, .008 * Z, .060 * Z), d.to_track_quat("Z", "Y").to_euler(), bevel=.002)
    # 龙头和龙尾
    pts = [(.385, .235), (.420, .315), (.425, .385), (.455, .440), (.505, .440)]; [stick(wood, W(a[0], 0, a[1]), W(b[0], 0, b[1]), (.034 - i * .003) * Z, 12) for i, (a, b) in enumerate(zip(pts, pts[1:]))]; [prim("ball", wood, W(u, 0, z), ((.066 - i * .004) * Z,) * 3, seg=12) for i, (u, z) in enumerate(pts)]
    prim("ball", red, W(.470, 0, .452), (.105 * Z, .080 * Z, .076 * Z), (0, 0, yaw), seg=16); prim("cone", red, W(.532, 0, .440), (.056 * Z, .064 * Z, .080 * Z), (0, pi / 2, yaw), r2=.45, seg=12); [prim("ball", mat("lse", "#ffd24a", .3, emit=2.5), W(.486, s * .032, .474), (.022 * Z,) * 3, seg=10) for s in (-1, 1)]; [stick(gold, W(.455, s * .024, .480), W(.405, s * .050, .555), .011 * Z, 10, .1) for s in (-1, 1)]; [prim("cone", cr, W(.520 + i * .016, s * .018, .412), (.012 * Z, .012 * Z, .026 * Z), (pi, 0, 0), seg=6) for i in range(3) for s in (-1, 1)]
    for i in range(6): u, z = [( .388, .29), (.392, .33), (.395, .37), (.405, .41), (.425, .45), (.36, .25)][i]; prim("cone", gold, W(u - .018, 0, z), (.022 * Z, .012 * Z, .040 * Z), (0, -1.0, yaw), seg=6)
    tl = [(-.39, .235), (-.435, .315), (-.425, .385), (-.375, .400), (-.365, .360)]; [stick(wood, W(a[0], 0, a[1]), W(b[0], 0, b[1]), (.028 - i * .004) * Z, 10) for i, (a, b) in enumerate(zip(tl, tl[1:]))]; [prim("ball", wood, W(u, 0, z), ((.054 - i * .008) * Z,) * 3, seg=10) for i, (u, z) in enumerate(tl)]
    # 红白条的大帆，中间一把黑斧头
    sy = .12; M = W(-.02, 0, 0); q = (math.cos(sy), math.sin(sy)); prim("cyl", dk, (M[0], M[1], .40 * Z), (.024 * Z, .024 * Z, .60 * Z), seg=10); [prim("cyl", dk, (M[0], M[1], z * Z), (.016 * Z, .016 * Z, w * Z), (0, pi / 2, sy), seg=8) for z, w in ((.275, .46), (.650, .43))]
    st = type("st", (), {"__call__": lambda self, a, b: int(a * 7) % 2 == 1, "m": cr})(); on = sail(M[0] + q[1] * .014 * Z, M[1] - q[0] * .014 * Z, .285 * Z, .355 * Z, .440 * Z, sy, red, st, .085 * Z, .93)
    ink = mat("lsk", "#17151a", .8); X = Vector(on(0, .5)); o = Vector((q[1], -q[0], 0)) * .010 * Z; R = Vector((q[0], q[1], 0)); U = Vector((0, 0, 1)); stick(ink, X + o - U * .125 * Z, X + o + U * .125 * Z, .010 * Z, 8)
    for s in (-1, 1): pt = [(0, .105), (.040, .110), (.092, .145), (.100, .070), (.090, -.005), (.040, .040), (0, .045)]; v = [tuple(X + o + R * s * a * Z * .95 + U * b * Z * .95 + o * e * .4) for e in (0, 1) for a, b in pt]; m = len(pt); mesh("axe", v, [tuple(range(m)), tuple(range(m, 2 * m))] + [(i, (i + 1) % m, (i + 1) % m + m, i + m) for i in range(m)], ink, False)
    prim("cone", gold, (M[0], M[1], .72 * Z), (.034 * Z, .034 * Z, .06 * Z), seg=10)
    rope = mat("rope2", "#cdb489", .9); [stick(rope, W(u, 0, z), (M[0], M[1], .66 * Z), .003 * Z, 5) for u, z in ((.40, .30), (-.40, .30))]; [prim("ball", mat("torch", "#ffb24a", .3, emit=5), W(u, 0, .27), (.036 * Z, .036 * Z, .052 * Z), seg=10) for u in (.30, -.30)]; [prim("cyl", dk, W(u, 0, .20), (.010 * Z, .010 * Z, .11 * Z), seg=6) for u in (.30, -.30)]
def barbarian(k=0):
    """上岸的蛮族：皮毛披肩、牛角盔、双刃斧或圆盾"""
    sk = mat("skinb", "#d99a6c", .6); fur = mat("fur", "#6e5138" if k % 2 == 0 else "#8d8378", .95, bump=1.6, scale=70); lea = mat("blea", "#4a2f1e", .8, bump=.6); iron = mat("kmetd", "#6d7c8d", .3, metal=.85); horn = mat("horn", "#f1e4c4", .5); hair = mat("bh%d" % (k % 3), ("#b8481a", "#d9a441", "#3a2a22")[k % 3], .9, bump=1, scale=60); red = mat("lsr", "#a01a12", .8)
    for s in (-1, 1): prim("cyl", lea, (s * .042, 0, .045), (.064, .066, .090), seg=14, bevel=.006); prim("ball", fur, (s * .043, -.012, .022), (.078, .100, .056), seg=14)
    prim("cone", red if k % 2 else lea, (0, 0, .130), (.200, .165, .110), r2=.78, seg=24); prim("ball", sk, (0, 0, .210), (.180, .150, .160), seg=22); stick(lea, (-.070, -.062, .255), (.070, -.066, .150), .013, 8); prim("torus", lea, (0, 0, .160), (.176, .148, .10), r2=.12); prim("ball", mat("brass2", "#e2ac3c", .28, metal=.75), (0, -.084, .160), (.040, .020, .036), seg=12)
    for i in range(14): a = i / 14 * 2 * pi; prim("ball", fur, (math.cos(a) * .088, math.sin(a) * .066 + .012, .265 + .012 * (i % 2)), (.072, .072, .060), seg=10)
    prim("ball", sk, (0, -.012, .335), (.124, .118, .120), seg=20); [prim("ball", hair, (math.sin(t) * .044, -.052 - math.cos(t) * .012, .300 - abs(math.cos(t)) * .026), (.050, .046, .070), seg=10) for t in (-1.3, -.7, 0, .7, 1.3)]; prim("ball", mat("nose", "#d08a62", .6), (0, -.074, .332), (.028, .026, .026), seg=8); [prim("ball", mat("slit", "#14161c", .6), (s * .027, -.066, .350), (.017, .010, .020), seg=8) for s in (-1, 1)]; [prim("box", hair, (s * .028, -.069, .366), (.034, .012, .011), (0, s * .35, 0), bevel=.003) for s in (-1, 1)]
    prim("ball", iron, (0, -.002, .376), (.140, .136, .100), seg=22); prim("cyl", mat("brass2", "#e2ac3c", .28, metal=.75), (0, -.002, .372), (.146, .142, .018), seg=24); prim("cone", iron, (0, -.002, .432), (.03, .03, .04), seg=8)
    for s in (-1, 1): q = [(.062, .385), (.108, .398), (.130, .435), (.126, .478)]; [stick(horn, (s * a[0], 0, a[1]), (s * b[0], 0, b[1]), .020 - i * .005, 10, .75) for i, (a, b) in enumerate(zip(q, q[1:]))]
    stick(sk, (.090, 0, .250), (.165, -.040, .310), .030, 12); prim("ball", sk, (.170, -.044, .316), (.054,) * 3, seg=12); a, b = Vector((.150, -.050, .205)), Vector((.205, -.050, .530)); stick(lea, a, b, .010, 8); d = (b - a).normalized(); r = Vector((d.z, 0, -d.x)); h = b - d * .045
    for s in (-1, 1): pt = [(0, .034), (.050, .046), (.082, .074), (.094, 0), (.082, -.074), (.050, -.046), (0, -.034)]; v = [tuple(h + r * s * x + d * y + Vector((0, e, 0))) for e in (-.009, .009) for x, y in pt]; m = len(pt); mesh("axeb", v, [tuple(range(m)), tuple(range(m, 2 * m))] + [(i, (i + 1) % m, (i + 1) % m + m, i + m) for i in range(m)], mat("kmet", "#c3ced9", .24, metal=.85), False)
    stick(sk, (-.090, 0, .250), (-.135, -.060, .195), .030, 12); f = lambda: (prim("cyl", mat("kwood", "#8a5a33", .7, bump=.4, scale=40), (0, 0, 0), (.200, .200, .020), seg=28, bevel=.004), prim("torus", iron, (0, 0, .004), (.190, .190, .14), r2=.045), prim("box", red, (0, 0, .012), (.186, .050, .006)), prim("box", red, (0, 0, .012), (.050, .186, .006)), prim("ball", iron, (0, 0, .020), (.058, .058, .040), seg=14)); grab(f, turn(pi / 2, "X"), turn(-.30), move(-.138, -.098, .185))
# 名字: (画面宽, 高, 中心抬多少, 每单位像素)
BOX = {"knight": (.76, .92, .26, 2.0), "knight3": (.86, 1.02, .30, 2.0), "wall": (1.24, 1.12, .12, 1.7), "metro": (1.16, 1.66, .50, 1.7), "merchant": (.76, .92, .22, 2.0), "raider": (1.30, 1.44, .36, 1.7), "barb": (.62, .84, .24, 2.0)}
def jobs():
    for c in COLORS:
        for lv in (1, 2, 3):
            for on in (0, 1): yield f"knight{lv}{'ab'[on]}-{c}", "knight3" if lv == 3 else "knight", lambda c=c, lv=lv, on=on: soldier(c, lv, bool(on))
        for f in (0, 1): yield f"wall{'ba'[f]}-{c}", "wall", lambda c=c, f=f: wall(c, bool(f))
        for k in range(3): yield f"metro{k}-{c}", "metro", lambda c=c, k=k: metro(k, c)
    yield "merchant", "merchant", merchant; yield "raider", "raider", longship
    for k in range(3): yield f"barb{k}", "barb", lambda k=k: barbarian(k)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        reset(); f(); k == "raider" or catcher(); w, h, up, q = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * q); print("ok", nm, flush=True)
