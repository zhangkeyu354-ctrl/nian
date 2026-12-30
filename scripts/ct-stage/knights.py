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
    prim("cyl", mat("glow", "#ffcf4a", .35, emit=1.1) if on else mat("sleep", "#4a4d55", .8, bump=.4), (0, 0, .055), (r * 1.72, r * 1.64, .016), seg=48); prim("cyl", mat("lawn", "#9fb765", .95, bump=.8, scale=50) if on else mat("lawn0", "#8d8a80", .95, bump=.8, scale=50), (0, 0, .060), (r * 1.46, r * 1.38, .018), seg=40)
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
# 名字: (画面宽, 高, 中心抬多少, 每单位像素)
BOX = {"knight": (.76, .92, .26, 2.0), "knight3": (.86, 1.02, .30, 2.0)}
def jobs():
    for c in COLORS:
        for lv in (1, 2, 3):
            for on in (0, 1): yield f"knight{lv}{'ab'[on]}-{c}", "knight3" if lv == 3 else "knight", lambda c=c, lv=lv, on=on: soldier(c, lv, bool(on))
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, k, f in jobs():
        if want and nm not in want: continue
        reset(); f(); catcher(); w, h, up, q = BOX[k]; shoot(os.path.join(out, nm + ".png"), w, h, 0, up, ppu=PPU * q); print("ok", nm, flush=True)
