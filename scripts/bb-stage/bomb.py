"""炸弹克星的模型：接线端子、引爆盘、钳子、装备、小机器人、爆炸的烟团。
借用无间风云的灯光和基础件（gc-stage/gckit.py）。每样东西大约占 [-1,1] 的方框，正面朝 -Y。"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gc-stage"))
from gear import *
import random
INK, CREAM, ORANGE = "#23303a", "#f1e6cc", "#dd6a2b"
WIRE = dict(b="#2a6fb3", y="#f4c60c", r="#cf3527", h="#2a2d32")
bake = lambda c="#e8dcc0": mat("bake", c, .42, 0, .25)
brass = lambda: mat("brass", "#d8a34a", .28, .95, .2)
copper = lambda: mat("copper", "#d0733c", .3, 1)
sleeve = lambda c: mat("pvc", c, .34, 0, .45)

def screw(x, y, z, r=.13, a=.6, m=None):
    ycyl(x, y, z, r, .07, m or brass(), .02); box(x, y - .037, z - .018, r * 1.5, .02, .036, mat("slot", "#5b3d18", .6), .004, (0, a, 0))
# ── 接线端子：上半截露着线，下半截是写数字的牌子 ──
def block(kind, cut=False, H=2.4, L=1.0):
    """H 是整块的高，L 是牌子的高；宽是 1。short 的给别人的线架用"""
    c = WIRE[kind]; dark = kind == "h"; body = bake("#3b4148" if dark else "#d9ccae" if not cut else "#b9ae96"); T, B = H / 2, -H / 2; W0, W1 = B + L + .06, T - .07; tall = H > 2
    box(0, .12, B + .01, .95, .5, H - .02, body, .08); box(0, -.12, W0, .74, .12, W1 - W0, mat("well", "#1d2227" if dark else "#57503f", .75), .05)
    zs = [W1 - .2, W0 + .17] if tall else []
    for z in zs: box(0, -.17, z - .12, .7, .16, .24, steel() if dark else brass(), .04)
    w = sleeve(c); r = .2 if tall else .17; mid = (W0 + W1) / 2; top, low = W1 - .05, W0 + .04
    if not cut: pipe([(0, -.34, top), (0, -.38, mid + (top - mid) * .5), (.07 if tall else .0, -.44 if tall else -.38, mid), (0, -.38, low + (mid - low) * .5), (0, -.34, low)], r, w, 16)
    else:
        g = (top - low) * (.13 if tall else .3)
        for P, d in (([(0, -.34, top), (-.02, -.4, top - (top - mid) * (.5 if tall else .25)), (-.09 if tall else -.03, -.46, mid + g)], (-.28, -.1, -1)), ([(0, -.34, low), (.02, -.4, low + (mid - low) * (.5 if tall else .25)), (.09 if tall else .03, -.46, mid - g)], (.3, -.1, 1))):
            pipe(P, r, w, 14, ends=False); e = Vector(P[-1]); v = Vector(d).normalized(); ball(*P[0], r, w, sub=3)
            for i in range(7 if tall else 4):
                a = i * 2 * pi / (6 if tall else 4); o = Vector((math.cos(a), math.sin(a), 0)) * (.09 if i < 6 else 0); rod(e + o - v * .1, e + o * 1.7 + v * ((.15 if tall else .06) + .04 * (i % 3)), .04, copper(), 8)
    for z in zs: screw(0, -.58, z, .12, .5 if z > mid else -.4)
    lab = {"h": "#4a525b", "y": "#f6cb1c", "r": "#c9372b"}.get(kind, "#fbf4e2"); lab = mix(lab, "#8d8674", .32) if cut else lab
    box(0, -.17, B + .07, .82, .1, L - .08, mat("label", lab, .5, 0, .2), .06)
    if dark: [box(0, -.225, B + L / 2 - .17 + i * .15, .4, .012, .045, mat("rib", "#353b43", .6), .01) for i in range(3)]
    if kind == "r": plate(star(9, .33, .18, .2), .04, mat("bang", "#fbe9c8", .5), 0, -.235, B + L / 2 + .02, .008)
# ── 引爆盘 ──
def panel(w, h):
    """炸弹的面板：漆过的铁壳，左边一口表，右边一条数字槽。w、h 是单位"""
    o = lacq(ORANGE); box(0, .4, -h / 2, w, .8, h, o, .16); box(0, .02, -h / 2 + .1, w - .2, .1, h - .2, mat("in", "#c95a20", .4, 0, .4), .1)
    for x in (-w / 2 + .24, w / 2 - .24):
        for z in (-h / 2 + .24, h / 2 - .24): screw(x, -.05, z, .1, x + z, steel())
def dialface(R=1.0):
    ycyl(0, 0, 0, R, .16, steel(), .05, 96); torus(0, -.08, 0, R * .93, .07, steel(), R90); ycyl(0, -.085, 0, R * .88, .02, mat("face", "#f7efdb", .5), 0, 96)
def needle(): plate([(-.035, -.32), (.035, -.32), (.05, 0), (.012, .92), (-.012, .92), (-.05, 0)], .035, lacq("#1e2429"), bevel=.006); ycyl(0, -.03, 0, .13, .1, brass(), .02); ycyl(0, -.08, -.0, .05, .03, steel(), .005)
def plier(side):
    """钳子的一半，尖头朝上，转轴在原点"""
    s = side; g = lacq("#c8382c"); plate(curve([(0, -.2), (s * .24, -.12), (s * .25, .2), (s * .17, .62), (s * .045, .98), (s * .0, .98), (s * .0, .22)], 4), .16, steel(), 0, 0, 0, .02)
    pipe([(-s * .02, 0, -.12), (-s * .2, 0, -.5), (-s * .34, 0, -1.0), (-s * .28, 0, -1.6), (-s * .2, 0, -1.95)], .105, g, 14); pipe([(-s * .3, -.09, -.8), (-s * .33, -.09, -1.1), (-s * .28, -.09, -1.5)], .035, rubber("#7a1f1a"), 12)
    if s > 0: ycyl(0, -.1, 0, .15, .09, steel(), .02); ycyl(0, -.15, 0, .06, .03, iron(), .01)
# ── 装备 ──
def label(sign):
    b = have(); m = lacq("#e9b93f"); plate(curve([(-.62, -.44), (.62, -.44), (.62, .3), (.36, .5), (-.36, .5), (-.62, .3)], 3), .12, m, bevel=.03); torus(0, -.07, .33, .09, .03, steel(), R90); k = mat("ink", INK, .5)
    [box(0, -.075, z, .62, .04, .1, k, .02) for z in (-.02, -.26)]
    if sign == "ne": box(0, -.1, -.45, .09, .04, .66, k, .02, (0, .5, 0))
    group(b, (0, 0, -.12), (0, -.12, 0), 1.25); pipe([(0, -.05, .3), (.12, .0, .62), (-.12, .05, .86), (0, .05, 1.0)], .025, cloth("#efe6cf"))
def detector(n, wide=False):
    d, y = rubber("#2f353d"), lacq("#e2a92a"); b = have(); box(0, .02, -.98, .34, .3, .95, d, .09); box(0, -.02, -.12, 1.56 if wide else .3 + n * .42, .34, .3, y, .07); box(0, -.2, -.05, (1.4 if wide else .16 + n * .42), .03, .13, mat("scr", "#20302f", .15, 0, .6), .02)
    xs = [(-.7 + i * .2) for i in range(8)] if wide else [(i - (n - 1) / 2) * .5 for i in range(n)]
    for x in xs: rod((x, 0, .16), (x, 0, .62), .04 if wide else .06, steel()); ball(x, 0, .68, .08 if wide else .13, lacq("#c8382c") if not wide else brass(), sub=4)
    ycyl(0, -.15, -.42, .08, .05, lacq("#c8382c"), .015); pipe([(0, .05, -.95), (.2, .1, -1.05), (.5, .1, -.9), (.62, .1, -.62)], .04, d); group(b, (0, 0, .08), (0, .12, 0), 1.02)
def postit():
    for i, (c, a) in enumerate((("#e7a03c", -.18), ("#f4d35e", .06))): b = have(); box(0, 0, -.7, 1.35, .09 if i else .05, 1.35, paper(c), .01); group(b, (.02 * i, .2 - i * .16, 0), (0, a, 0))
    text("5", .02, -.02, -.05, .95, mat("ink", INK, .6), (pi / 2, .06, 0), .012); ycyl(0, -.1, .56, .13, .1, lacq("#c8382c"), .03); ball(0, -.17, .56, .1, lacq("#c8382c"), sub=4)
def rewind():
    ycyl(0, .05, 0, .86, .3, lacq("#3f8f86"), .06, 80); torus(0, -.1, 0, .8, .055, steel(), R90); ycyl(0, -.1, 0, .72, .03, mat("face", "#f7efdb", .5), 0, 80); k = mat("ink", INK, .5)
    pipe([(math.cos(a) * .47, -.15, math.sin(a) * .47) for a in [(.15 + i * .11) * pi for i in range(14)]], .055, lacq("#c8382c")); A = 1.58 * pi; plate([(-.17, -.12), (.17, -.12), (0, .2)], .08, lacq("#c8382c"), math.cos(.12 * pi) * .47, -.15, math.sin(.12 * pi) * .47 - .05, .01, (0, pi - .3, 0))
    rod((0, -.15, 0), (-.22, -.15, .3), .035, k); ycyl(0, -.17, 0, .08, .06, brass(), .01); vcyl(0, .05, .84, .13, .2, steel(), .03); [vcyl(s * .5, .05, .62, .1, .26, steel(), .03) for s in ()]
def battery():
    b = have(); vcyl(0, 0, -.85, .52, 1.45, lacq("#2b333b"), .07); vcyl(0, 0, -.2, .53, .82, brass(), .05); vcyl(0, 0, .6, .2, .16, steel(), .04); plate([(.04, .42), (-.2, -.04), (-.02, -.04), (-.08, -.42), (.2, .06), (.02, .06)], .05, mat("bolt", "#fbf0d2", .5), 0, -.53, -.36, .01); group(b, (-.05, 0, 0), (0, .2, 0)); 
def dish():
    d = lacq("#e8e2d2"); vcyl(0, .1, -.95, .5, .12, rubber("#2f353d"), .04, r2=.42); rod((0, .1, -.85), (0, .1, -.2), .09, steel()); b = have(); lathe([(.0, .0), (.3, .04), (.6, .18), (.84, .42)], d, thick=.05); rod((0, 0, .03), (0, 0, .55), .035, steel()); ball(0, 0, .6, .1, lacq("#c8382c"), sub=4); [rod((math.cos(a) * .8, math.sin(a) * .8, .4), (0, 0, .56), .016, steel()) for a in (.5, 2.6, 4.7)]; group(b, (0, .05, -.05), (.95, .28, 0))
def stabil():
    """稳定器：两块厚泡棉夹着一根弹簧"""
    f = paint("#4d8f86", .9, .06, 30, .12); [box(0, 0, z, 1.5, .8, .34, f, .08) for z in (-.95, .5)]; [box(0, 0, z, 1.56, .86, .07, steel(), .02) for z in (-.62, .44)]; P = [(math.cos(i * .5) * .34, math.sin(i * .5) * .34, -.55 + i * .98 / 63) for i in range(64)]; pipe(P, .055, steel(), 4)
def raygun():
    b = have(); r, d = lacq("#3b86a8"), rubber("#2f353d"); lathe([(.0, -.62), (.2, -.6), (.36, -.35), (.36, .1), (.22, .42), (.16, .46)], r).rotation_euler = (0, pi / 2, 0); [torus(.5 + i * .16, 0, 0, .2 - i * .035, .035, brass(), (0, pi / 2, 0)) for i in range(3)]; xcyl(.95, 0, 0, .06, .3, steel(), .02); ball(1.12, 0, 0, .1, lacq("#c8382c"), sub=4)
    plate([(-.3, -.25), (.0, -.25), (-.12, -.92), (-.44, -.86)], .22, d, bevel=.05); torus(.08, 0, -.4, .14, .03, steel(), R90); plate(curve([(-.15, .3), (.1, .3), (-.05, .62), (-.4, .55)], 3), .08, brass(), bevel=.02); group(b, (-.18, 0, .12), (0, -.3, .15), 1.0)
def toolbox():
    r = lacq("#c8382c"); box(0, 0, -.78, 1.7, .8, .62, r, .06); b = have(); box(0, 0, 0, 1.7, .8, .34, r, .06); pipe([(-.35, 0, .34), (-.32, 0, .56), (.32, 0, .56), (.35, 0, .34)], .05, steel()); group(b, (0, .42, .02), (-.9, 0, 0)); box(0, 0, -.2, 1.5, .62, .05, rubber("#3a1512"), .01); box(0, -.42, -.42, .3, .05, .22, steel(), .02)
    rod((-.45, -.1, -.2), (-.62, -.1, .34), .05, steel()); ball(-.63, -.1, .36, .12, steel(), (1, .5, 1), 3); [rod((.05, -.05, -.2), (.16, -.05, .22), .05, sleeve(WIRE["y"])), rod((.4, -.1, -.2), (.32, -.1, .12), .09, sleeve(WIRE["b"]))]
def single():
    b = have(); plate(curve([(-.58, -.5), (.58, -.5), (.58, .32), (.32, .52), (-.32, .52), (-.58, .32)], 3), .12, lacq("#4f9a8c"), bevel=.03); torus(0, -.07, .36, .09, .03, steel(), R90); text("1", 0, -.075, -.1, .78, mat("lt", "#fbf4e2", .5), depth=.02); group(b, (0, 0, -.12), (0, .12, 0), 1.25); pipe([(0, -.05, .3), (.12, .0, .62), (-.12, .05, .86), (0, .05, 1.0)], .025, cloth("#efe6cf"))
def drop():
    w = wood("#b07c45"); b = have(); box(0, 0, -.98, .86, .7, .66, w, .03); [box(x, -.36, -.98, .1, .05, .66, wood("#8a5c30"), .01) for x in (-.38, .38)]; box(0, -.36, -.72, .8, .04, .1, wood("#8a5c30"), .01)
    for i, c in enumerate(("#c8382c", "#fbf0dc") * 4): a0 = -pi + i * pi / 4; shell((0, 0, 0), .9, (1, 1, .72), 0, 1.45, cloth(c), a0, a0 + pi / 4 + .01, .03, 8, 10)
    [rod((math.cos(a) * .88, math.sin(a) * .88, .08), (math.cos(a) * .3, math.sin(a) * .25, -.33), .013, cloth("#efe6cf")) for a in (.6, 1.6, 2.6, 3.7, 4.7, 5.7)]; group(b, (0, 0, .16), (0, .1, 0), .95)
def vip():
    pipe([(-.18, 0, .3), (-.5, .1, .75), (-.35, .15, 1.0)], .05, cloth("#2a6fb3")); pipe([(.18, 0, .3), (.5, .1, .75), (.35, .15, 1.0)], .05, cloth("#2a6fb3")); b = have(); box(0, 0, -.95, 1.1, .06, 1.3, mat("pl", "#f7f1e2", .3, 0, .6), .06); box(0, -.035, -.05, 1.1, .03, .4, lacq("#c8382c"), .05); [plate([(-.16, -.2), (.1, -.2), (.3, 0), (.1, .2), (-.16, .2), (.04, 0)], .04, lacq("#3f8f86"), x, -.05, -.42, .01) for x in (-.22, .14)]; box(0, -.04, -.83, .7, .02, .07, mat("inkl", "#8b93a5", .8), 0); box(0, -.04, .28, .3, .08, .1, steel(), .02); group(b, (0, 0, .05), (0, -.1, 0))
def zapper():
    b = have(); d = rubber("#2f353d"); y = lacq("#e2a92a"); xcyl(-.1, 0, 0, .3, 1.0, y, .06); [torus(-.42 + i * .2, 0, 0, .3, .045, d, (0, pi / 2, 0)) for i in range(4)]; lathe([(.12, 0), (.16, .2), (.42, .5), (.44, .52)], steel(), thick=.04).rotation_euler = (0, pi / 2, 0)
    group(b, (-.05, 0, .15)); o = bpy.data.objects; b = have(); plate([(-.3, -.2), (-.02, -.2), (-.14, -.85), (-.44, -.8)], .24, d, bevel=.05); vcyl(-.2, 0, .4, .14, .3, sleeve("#3b86a8"), .05); group(b, (-.05, 0, .1)); [ball(.86 + random.Random(i).random() * .22, 0, .15 + (random.Random(i + 9).random() - .5) * .7, .035 + .02 * (i % 3), sleeve(("#2a6fb3", "#eab022", "#cf3527")[i % 3]), sub=3) for i in range(9)]
def hook():
    pipe([(-.95, .1, -.8), (-.5, .0, -.95), (-.1, .05, -.6), (-.45, .1, -.3), (-.15, 0, .05)], .07, cloth("#d9b77a"), 20); b = have(); vcyl(0, 0, -.3, .1, .75, iron(), .02); torus(0, 0, -.38, .13, .04, iron(), R90)
    for a in (0, 2 * pi / 3, 4 * pi / 3): c, s = math.cos(a + .5), math.sin(a + .5); pipe([(0, 0, .4), (c * .22, s * .22, .68), (c * .52, s * .52, .55), (c * .58, s * .58, .22)], .075, iron(), 14); ball(c * .58, s * .58, .17, .07, iron(), (1, 1, 1.8), 3)
    group(b, (.05, 0, .12), (0, .62, 0))
def nano():
    c, d = lacq("#e8e2d2"), rubber("#2f353d"); box(0, 0, -.35, 1.0, .74, .86, c, .2); box(0, -.36, -.08, .74, .06, .4, mat("scr", "#1c2a2e", .12, 0, .8), .08); [ball(s * .19, -.4, .13, .085, mat("eye", "#f5c84a", .4), (1, .4, 1.15), 4) for s in (-1, 1)]; pipe([(-.12, -.4, -.0), (0, -.41, -.045), (.12, -.4, -.0)], .018, mat("eye", "#f5c84a", .4))
    rod((0, 0, .5), (0, 0, .82), .035, steel()); ball(0, 0, .88, .1, lacq("#c8382c"), sub=4); [xcyl(s * .58, 0, .08, .14, .14, lacq(ORANGE), .03) for s in (-1, 1)]; [pipe([(s * .64, 0, .02), (s * .85, -.1, -.2), (s * .78, -.3, -.38)], .05, d) for s in (-1, 1)]; [torus(s * .77, -.36, -.45, .09, .035, steel(), (.4, 0, 0)) for s in (-1, 1)]
    xcyl(0, 0, -.62, .27, 1.02, d, .09); [xcyl(s * .47, 0, -.62, .17, .12, lacq(ORANGE), .03) for s in (-1, 1)]; box(0, -.38, -.27, .3, .03, .1, lacq("#3f8f86"), .02)
def oxygen(): b = have(); vcyl(0, 0, -.9, .4, 1.35, lacq("#3b86a8"), .2); vcyl(0, 0, -.42, .405, .3, mat("wb", "#fbf4e2", .4), 0); vcyl(0, 0, .42, .15, .16, steel(), .03); xcyl(0, 0, .68, .1, .42, brass(), .03); ycyl(.0, -.1, .68, .07, .12, brass(), .02); torus(.32, 0, .68, .15, .04, lacq("#c8382c"), (0, pi / 2, 0)); group(b, (0, 0, .05), (0, .18, 0))
def heart():
    P = [(16 * math.sin(t) ** 3 / 17, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17) for t in [i * 2 * pi / 48 for i in range(48)]]; plate([(a * .92, b * .92 + .08) for a, b in P], .3, lacq("#cf3b34"), bevel=.12); [torus(0, 0, .82, .1, .03, steel(), R90)]
def helmet(c):
    """拆弹头盔：代表一位玩家"""
    m = lacq(c); d = rubber("#2f353d"); ball(0, .05, .08, .82, m, (1, 1, .98), 5); lathe([(.66, -.72), (.8, -.6), (.82, -.32), (.72, -.2)], m); torus(0, .02, -.62, .8, .075, d); shell((0, .05, .08), .86, (1, 1, .98), .98, 1.86, mat("vis", "#22323a", .06, 0, 1), -1.12, 1.12, .05); 
    P = [(math.sin(a) * .9 * math.sin(p), .05 - math.cos(a) * .9 * math.sin(p), .08 + .88 * math.cos(p)) for a, p in ([(x / 10 * 1.16, .95) for x in range(-10, 11)] + [(1.16, 1.42), (1.16, 1.88)] + [(x / 10 * 1.16, 1.9) for x in range(10, -11, -1)] + [(-1.16, 1.42)])]; pipe(P, .045, steel(), 6, True)
    box(0, .05, .8, .26, 1.2, .12, mat("ridge", mix(c, "#ffffff", .25), .3, 0, .5), .05); [ycyl(s * .5, -.62, -.42, .085, .1, d, .02) for s in (-1, 1)]; box(0, -.76, -.56, .34, .08, .2, d, .03); [xcyl(s * .86, .05, .02, .17, .14, steel(), .03) for s in (-1, 1)]
    k = mat("shine", "#e8f3f4", .3); pipe([(-.42, -.74, .34), (-.3, -.82, .3), (-.2, -.86, .2)], .022, k)
def puff(c, seed=1):
    r = random.Random(seed); m = paint(c, .92, .1, 12, .16); ball(0, 0, 0, .7, m, sub=5)
    for i in range(26): z = 1 - 2 * (i + .5) / 26; a = i * 2.4; q = .27 + r.random() * .12; k = math.sqrt(1 - z * z); ball(k * math.cos(a) * .6, k * math.sin(a) * .5, z * .6, q, m, sub=5)
def cup():
    lathe([(.001, -.85), (.4, -.85), (.42, -.82), (.56, .55)], mat("cup", "#f7f1e4", .5)); lathe([(.448, -.5), (.538, .3)], lacq("#3f8f86"), thick=.035); lathe([(.6, .54), (.61, .6), (.57, .64), (.54, .76), (.5, .8), (.2, .79), (.0, .79)], mat("lid", "#2c2723", .35, 0, .3))
    ycyl(0, -.54, -.1, .2, .04, mat("cream", "#fbf4e2", .5), .01); pipe([(-.08, -.57, -.16), (-.08, -.57, -.03)], .025, lacq("#2c2723")); pipe([(.08, -.57, -.16), (.08, -.57, -.03)], .025, lacq("#2c2723"))
    torus(.68, -.42, -.58, .2, .115, lacq("#e8a3b4"), R90); torus(.68, -.36, -.58, .2, .125, paint("#c98a4c", .6), R90)
def radio():
    """一对对讲机"""
    for x, y, c, a in ((.36, .25, "#d8472f", .16), (-.32, -.1, "#2f79b8", -.14)):
        b = have(); d = rubber("#2a2e35"); box(0, 0, -.95, .72, .4, 1.35, lacq(c), .1); vcyl(-.22, .02, .38, .055, .62, d, .02, r2=.04); vcyl(.18, 0, .38, .08, .13, d, .03); box(0, -.21, -.1, .5, .03, .3, mat("scr", "#b7cf86", .3, 0, .5), .03); ycyl(0, -.2, -.55, .23, .04, d, .02); [box(0, -.23, -.66 + i * .09, .3, .02, .03, mat("gr", "#565c66", .5), .01) for i in range(3)]; group(b, (x, y, 0), (0, a, 0), .95)
def bang(): plate(star(11, .95, .56, .25), .22, lacq("#dd6a2b"), bevel=.05); plate(star(11, .62, .36, .5), .2, lacq("#f0bf3a"), 0, -.12, 0, .04); plate(star(9, .32, .18, .2), .1, mat("bg", "#fbf0d2", .5), 0, -.24, 0, .02)
def cutter(): b = have(); [plier(s) for s in (-1, 1)]; group(b, (.1, 0, .32), (0, .5, 0), .78)
def tagplate(): box(0, 0, -.62, 1.7, .1, 1.24, lacq("#6a4a86"), .12); [torus(s * .66, -.06, .42, .07, .025, steel(), R90) for s in (-1, 1)]; box(0, -.055, -.5, 1.42, .02, .82, mat("tp", "#f6eeda", .5), .05)
ITEMS = {"g1": lambda: label("ne"), "g2": radio, "g3": lambda: detector(3), "g4": postit, "g5": lambda: detector(8, True), "g6": rewind, "g7": battery, "g8": dish, "g9": stabil, "g10": raygun, "g11": cup, "g12": lambda: label("eq"), "gY": toolbox, "g2-2": single, "g3-3": drop, "g9-9": vip, "g10-10": zapper, "g11-11": hook,
    "double": lambda: detector(2), "nano": nano, "oxygen": oxygen, "heart": heart, "bang": bang, "cutter": cutter, "h0": lambda: helmet("#d8472f"), "h1": lambda: helmet("#2f79b8"), "h2": lambda: helmet("#e3a928"), "h3": lambda: helmet("#3d8f62"), "h4": lambda: helmet("#8a5aa3"), "puffo": lambda: puff("#e8792b", 3), "puffy": lambda: puff("#f3c445", 5), "puffk": lambda: puff("#4a4440", 8), "pufft": lambda: puff("#b9ab98", 11)}
# ── 桌面和背板 ──
def bench(W, H, seed=2):
    """俯看的工作台：一整张绿色切割垫，印着格线，边上压着几样零碎。W、H 是单位，相机从正上方看"""
    r = random.Random(seed); g = paint("#33685f", .82, .05, 40, .05); box(0, 0, -.1, W + 1, H + 1, .1, g, .02); l1, l2 = mat("ln", "#5b8c80", .8), mat("ln2", "#79a598", .8)
    for i in range(int(W) + 2): x = i - int(W / 2) - .5; box(x, 0, .0, .014 if i % 5 else .034, H + 1, .003, l1 if i % 5 else l2, 0)
    for i in range(int(H) + 2): y = i - int(H / 2) - .5; box(0, y, .0, W + 1, .014 if i % 5 else .034, .0032, l1 if i % 5 else l2, 0)
    for _ in range(26): a = r.random() * pi; x, y, L = (r.random() - .5) * W, (r.random() - .5) * H, .3 + r.random() * 1.3; o = box(0, 0, 0, L, .009, .0045, mat("cutm", "#254f48", .9), 0); o.location = (x, y, .001); o.rotation_euler = (0, 0, a)
def rail(W):
    """别人线架后面那条金属导轨"""
    box(0, .1, -.4, W, .3, .8, mat("rl", "#8f979c", .34, 1), .08); [box(0, -.06, z, W - .1, .06, .06, mat("rl2", "#6c7479", .34, 1), .02) for z in (.2, -.26)]; [screw(s * (W / 2 - .22), -.09, 0, .1, s, steel()) for s in (-1, 1)]
def dossier(W, H):
    k = paint("#d9b679", .9, .05, 22, .06); box(0, .06, -H / 2, W, .06, H, k, .05); box(-W * .28, .05, H / 2 - .06, W * .34, .05, .34, k, .06); box(0, -.02, -H / 2 + .12, W - .28, .03, H - .5, paper("#fff6e0"), .015); box(.02, .0, -H / 2 + .1, W - .28, .02, H - .5, paper("#e9dfc6"), .015)
    P = [(-.1, .3), (-.1, -.28), (.06, -.28), (.06, .36), (-.16, .36), (-.16, -.36), (.0, -.36)]; pipe([(W * .3 + a, -.07, H / 2 - .35 + b) for a, b in P], .022, steel(), 6)
# ── 封面和开场画 ──
def pack(f, at, rot, k):
    """把 f 造的东西整个挪动；里面已经成组的也跟着走"""
    b = have(); f(); e = put(bpy.data.objects.new("p", None)); bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o not in b and o is not e and o.parent is None: o.parent = e
    e.location = at; e.rotation_euler = rot; e.scale = (k, k, k)
def stick(x, z, y=0, h=2.6, c="#cf3527"):
    vcyl(x, y, z - h / 2, .36, h, paint(c, .55, .05, 20, .05), .05, 48); [vcyl(x, y, z + s * h * .34 - .06, .366, .12, paper("#f3e6c8"), .0, 48) for s in (-1, 1)]; vcyl(x, y, z + h / 2 - .03, .3, .06, paper("#e9d6ae"), .02, 48)
def clock(R=.92):
    ycyl(0, 0, 0, R, .5, lacq("#3f8f86"), .08, 96); torus(0, -.27, 0, R * .93, .08, steel(), R90); ycyl(0, -.27, 0, R * .88, .03, mat("face", "#fbf3dd", .5), 0, 96); k = mat("ink", INK, .5)
    for i in range(12): a = i * pi / 6; rod((math.sin(a) * R * .7, -.3, math.cos(a) * R * .7), (math.sin(a) * R * .79, -.3, math.cos(a) * R * .79), .035 if i % 3 == 0 else .02, k, 8)
    rod((0, -.32, 0), (-.05, -.32, R * .62), .04, k); rod((0, -.34, 0), (math.sin(5.35) * R * .42, -.34, math.cos(5.35) * R * .42), .05, k); rod((0, -.36, -.16), (.03, -.36, R * .7), .016, lacq("#cf3527")); ycyl(0, -.36, 0, .08, .1, brass(), .02)
    for s in (-1, 1): b = have(); lathe([(.0, .27), (.2, .22), (.31, .06), (.33, -.03)], brass(), thick=.03); ball(0, 0, .29, .05, steel(), sub=3); rod((0, 0, -.2), (0, 0, .05), .04, steel()); group(b, (s * .55, 0, R + .08), (0, s * .5, 0))
    rod((0, 0, R), (0, 0, R + .32), .035, steel()); ball(0, 0, R + .36, .1, steel(), sub=3); [rod((s * .5, 0, -R * .8), (s * .68, -.05, -R * 1.18), .06, steel()) for s in (-1, 1)]
def bomb():
    [stick(x, 0, y) for x, y in ((-1.14, .0), (-.38, -.08), (.38, -.08), (1.14, .0), (-.76, .55), (0, .55), (.76, .55))]
    [box(0, .1, z, 3.12, 1.36, .24, rubber("#262b31"), .06) for z in (-.78, .54)]; pack(clock, (0, -.78, .05), (0, .06, 0), .98)
    W = [("b", [(-1.3, -.0, 1.25), (-1.75, -.5, 1.7), (-1.9, -.9, .7), (-1.35, -1.0, .0), (-.86, -.95, .1)]), ("r", [(1.14, .0, 1.28), (1.3, -.3, 1.95), (1.95, -.6, 1.5), (1.75, -1.0, .5), (.9, -.98, .12)]), ("y", [(.38, -.1, 1.28), (.6, -.4, 2.1), (1.5, -.75, 2.05), (2.35, -.9, .7), (2.1, -1.1, -.6), (.75, -1.0, -.45)]), ("b", [(-.38, -.1, 1.28), (-.5, -.3, 1.95), (-1.35, -.5, 2.15), (-2.35, -.8, 1.1), (-2.2, -1.05, -.5), (-.75, -1.0, -.5)])]
    for c, P in W: pipe(P, .085, sleeve(WIRE[c]), 20)
