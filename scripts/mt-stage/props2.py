"""第二批道具和演员的常用姿势。字用站酷快乐体：MT_FONT 指向 ttf"""
from props import *
Y, N, RD, CR, TL, PK, GR, BR = "#f6c02f", "#2b3350", "#d8432f", "#fbf4e4", "#37b0a4", "#f08aa0", "#3f9a4c", "#8a5a34"
FONT = os.environ.get("MT_FONT", "/tmp/k.ttf")
def txt(s, at, k=.5, col=CR, rot=0, thick=.05, y=0):
    c = bpy.data.curves.new("t", "FONT"); c.body = s; c.font = bpy.data.fonts.load(FONT, check_existing=True); c.size = k; c.align_x = "CENTER"; c.align_y = "CENTER"; c.extrude = thick; c.bevel_depth = min(.008, thick * .3); c.materials.append(lacq(col))
    with G(at): o = bpy.data.objects.new("t", c); bpy.context.scene.collection.objects.link(o); o.rotation_euler = (pi / 2, rot, y); bpy.context.view_layer.update(); b = o.bound_box; q = [(min(p[i] for p in b) + max(p[i] for p in b)) / 2 for i in (0, 1)]; c.offset_x, c.offset_y = -q[0], -q[1]  # 按字形居中，不按字宽
def rr(w, h, r, n=6): return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)) for a in [a0 + pi / 2 / n * i for i in range(n + 1)]]
def bub(at, s="！", w=.9, h=.7, tail=-1, col=CR, ink=N, k=None):
    """对话泡：tail 是尾巴朝哪边"""
    with G(at): m = lacq(col); plate(rr(w, h, h * .32), .09, m, bevel=.03); plate([(tail * w * .06, -h * .42), (tail * w * .3, -h * .42), (tail * w * .36, -h * .78)], .08, m, bevel=.015); s and txt(s, (0, -.075, 0), max(k or 0, min(h * .92, w * .92 / len(s))), ink, thick=.006)
def heart(at, k=.4, col="#e23b4e", rot=0): plate([(k * .062 * 16 * math.sin(t) ** 3, k * .062 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in [i * 2 * pi / 40 for i in range(40)]], .16, lacq(col), at[0], at[1], at[2], .05, (0, rot, 0))
def tophat(at=(0, 0, 0), k=1, col="#23262f", band=RD, rot=(0, 0, 0)):
    with G(at, rot, k): m = mat("felt" + col, col, .7); cyl(0, 0, 0, .46, .05, m, .02, n=56); lathe([(.29, .03), (.27, .3), (.31, .52), (.3, .55), (0, .56)], m, n=56); cyl(0, 0, .05, .3, .1, lacq(band), .01, n=56)
def cap(at=(0, 0, 0), k=1, col=RD, rot=(0, 0, 0)):
    with G(at, rot, k): m = lacq(col); ball(0, 0, .02, .36, m, (1, 1, .85), 5); cyl(0, -.32, .02, .3, .045, m, .018, n=48); ball(0, 0, .34, .05, lacq(CR))
def crown(at=(0, 0, 0), k=1, rot=(0, 0, 0)):
    with G(at, rot, k): g = lacq("#f2b81e"); cyl(0, 0, 0, .3, .12, g, .02, n=48); [(plate([(-.09, 0), (.09, 0), (0, .24)], .04, g, math.sin(a) * .28, -math.cos(a) * .28, .1, .01, (0, 0, a)), ball(math.sin(a) * .28, -math.cos(a) * .28, .36, .045, lacq(RD))) for a in [i * pi / 4 for i in range(8)]]
def bonnet(k=1, col=PK):
    with G(k=k): m = lacq(col); ball(0, .05, -.02, .34, m, (1.1, 1, .7), 5); [ball(math.sin(a) * .37, -math.cos(a) * .34, -.02, .075, lacq(CR), sub=3) for a in [i * pi / 9 for i in range(18)]]; plate([(0, 0), (.2, .12), (.2, -.12)], .06, m, 0, -.3, .22, .02); plate([(0, 0), (-.2, .12), (-.2, -.12)], .06, m, 0, -.3, .22, .02)
def horns(k=1, col="#f3e2c0"):
    with G(k=k): [pipe(curve([(q * .16, 0, -.03), (q * .36, 0, .05), (q * .40, 0, .3)], 5) if False else [(q * .16, 0, -.03), (q * .34, 0, .06), (q * .38, 0, .28)], .06, lacq(col)) for q in (-1, 1)]
def ears(k=1, col="#6b4029", inner=PK, tall=False):
    with G(k=k): [plate(curve([(-.12, 0), (.12, 0), (.1, .3), (0, .5 if tall else .34), (-.1, .3)], 4) if tall else [(-.15, 0), (.15, 0), (0, .3)], .1, lacq(c), q * .26, y, -.06, .03, (0, q * .25, 0)) for q in (-1, 1) for c, y in ((col, 0),)]; [plate([(-.07, 0), (.07, 0), (0, .16)], .03, lacq(inner), q * .265, -.06, -.01, .01, (0, q * .25, 0)) for q in (-1, 1)]
def glass(col="#23262f", shade=False):
    def f(s, g):
        S = Skin(s, g); e = [.075, .085, .095, .11, .125][g] * 1.25; sp = [.16, .19, .22, .25, .28][g] * 1.1; z = .60 + H[g] * [.6, .62, .58, .52, .46][g] + e * .35; m = lacq(col); P = [S.p(q * sp, z, .09) for q in (-1, 1)]
        for p in P: torus(p.x, p.y - .05, p.z, e * 1.75, .028, m, (pi / 2, 0, 0)); shade and ycyl(p.x, p.y - .05, p.z, e * 1.72, .03, m, .005)
        rod(tuple(P[0] + Vector((e * 1.6, -.05, 0))), tuple(P[1] + Vector((-e * 1.6, -.05, 0))), .025, m)
    return f
def on_top(f, dz=-.05): 
    def w(s, g):
        with G((0, 0, s(0, .97)[0].z + dz)): f()
    return w
def phone(at, k=1, rot=(0, 0, 0), scr="#7fd0ee", face=""):
    with G(at, rot, k): plate(rr(.5, .9, .09), .08, lacq("#23262f"), bevel=.02); plate(rr(.42, .76, .04), .01, mat("scr" + scr, scr, .2, 0, .6), 0, -.047, 0, .002); face and txt(face, (0, -.06, 0), .3, CR, thick=.01)
def book(at, k=1, rot=(0, 0, 0), col=RD, open_=True):
    with G(at, rot, k):
        if open_: [(box(q * .33, 0, 0, .64, .06, .86, lacq(col), .015, (0, 0, q * .22)), box(q * .31, -.05, .04, .58, .06, .78, mat("page", "#fff8e8", .7), .01, (0, 0, q * .22)), [box(q * .31, -.085 - .0, .18 + i * .13, .38, .012, .025, mat("ink", "#8d8474", .8), 0, (0, 0, q * .22)) for i in range(4)]) for q in (-1, 1)]
        else: box(0, 0, 0, .62, .16, .84, lacq(col), .02); box(.02, 0, .03, .6, .12, .78, mat("page", "#fff8e8", .7), 0)
def house(at, k=1, col=CR, roof=RD, lit=True):
    with G(at, k=k): box(0, 0, 0, 1.2, .9, .9, paint(col, .7, .05, 6, .1), .03); plate([(-.8, 0), (.8, 0), (0, .68)], 1.1, lacq(roof), 0, 0, .88, .03); box(-.22, -.46, 0, .34, .05, .58, wood(BR), .02); box(.3, -.46, .36, .3, .05, .3, mat("lit", "#ffe28a", .5, 0, 0) if lit else lacq(N), .015); box(.38, .1, 1.1, .18, .18, .46, lacq("#8f2f2c"), .02); ball(-.12, -.5, .28, .03, gold())
def banana(at, k=1, rot=(0, 0, 0), peel=False):
    with G(at, rot, k):
        if peel: ball(0, 0, .1, .12, lacq("#f3cf3f"), (1, 1, 1.4)); [pipe([(0, 0, .16), (math.sin(a) * .28, -math.cos(a) * .28, .17), (math.sin(a) * .5, -math.cos(a) * .5, .03)], .085, lacq("#f3cf3f")) for a in (0.3, 1.9, 3.5, 5.1)]; cyl(0, 0, .2, .04, .16, wood(BR), .01, n=16)
        else: pipe([(-.42, 0, .22), (-.25, 0, 0), (.05, 0, -.08), (.35, 0, .05), (.48, 0, .3)], .13, lacq("#f3cf3f")); ball(-.44, 0, .26, .06, lacq("#4a3014")); pipe([(.48, 0, .3), (.52, 0, .42)], .05, lacq("#7c8a2a"))
def lemon(at, k=1, rot=0, face=None):
    with G(at, (0, rot, 0), k): m = paint("#f5d22e", .5, .05, 26, .12); ball(0, 0, 0, .4, m, (1.25, 1, 1), 5); [ball(q * .5, 0, 0, .1, m, (1.4, 1, 1), 3) for q in (-1, 1)]; plate(curve([(0, 0), (.2, .12), (.42, .05), (.2, -.08)], 4), .04, lacq("#2f8a45"), .1, 0, .4, .01)
def note(at, k=.5, col=Y, rot=.1):
    with G(at, (0, rot, 0), k): m = lacq(col); [ball(q * .3, 0, 0, .17, m, (1.2, .7, .85)) for q in (-1, 1)]; [rod((q * .3 + .17, 0, .02), (q * .3 + .17, 0, .85), .045, m) for q in (-1, 1)]; box(.17, 0, .78, .7, .09, .16, m, .02)
def clock(at, k=1, col=RD, h=2.0, m_=.4, bell=True, rot=0):
    with G(at, (0, rot, 0), k): ycyl(0, 0, .6, .55, .3, lacq(col), .05, 64); ycyl(0, -.17, .6, .45, .02, mat("dial", "#fffaf0", .5), .004, 64); [box(math.sin(i * pi / 6) * .37, -.19, .6 + math.cos(i * pi / 6) * .37 - .035, .03, .02, .07, black(), 0) for i in range(12)]; rod((0, -.2, .6), (math.sin(h) * .22, -.2, .6 + math.cos(h) * .22), .03, black()); rod((0, -.21, .6), (math.sin(m_) * .33, -.21, .6 + math.cos(m_) * .33), .02, lacq(RD)); [pipe([(q * .3, 0, .15), (q * .42, 0, 0)], .05, lacq(N)) for q in (-1, 1)]; bell and [ball(q * .34, 0, 1.12, .19, lacq(Y), (1, 1, .75)) for q in (-1, 1)]
def sword(at, k=1, rot=(0, 0, 0)):
    with G(at, rot, k): plate([(-.08, .1), (.08, .1), (.08, 1.0), (0, 1.18), (-.08, 1.0)], .05, steel(), bevel=.012); box(0, 0, .04, .42, .1, .08, lacq(Y), .02); cyl(0, 0, -.22, .05, .26, wood(BR), .01); ball(0, 0, -.25, .07, lacq(Y))
def gift(at, k=1, col=TL, rib=Y, lid=0, rot=0):
    with G(at, (0, 0, rot), k): box(0, 0, 0, .8, .8, .62, lacq(col), .03); box(0, 0, 0, .16, .82, .63, lacq(rib), .01); box(0, 0, 0, .82, .16, .63, lacq(rib), .01); box(lid * .5, 0, .62 + lid * .5, .9, .9, .16, lacq(col), .03, (0, lid * .7, 0)); box(lid * .5, 0, .62 + lid * .5, .17, .92, .17, lacq(rib), .01, (0, lid * .7, 0)); lid or [torus(q * .14, 0, .88, .13, .045, lacq(rib), (pi / 2, 0, 0)) for q in (-1, 1)]
def door(at, k=1, col="#d98b32", ajar=0):
    with G(at, k=k): box(0, .1, 0, 1.1, .12, 1.95, lacq(CR), .03); box(0, .04, 0, .9, .1, 1.82, mat("dk", "#2a1812", .9), 0); 
    with G((at[0] - .43 * k, at[1] - .02, at[2]), (0, 0, -ajar), k): m = lacq(col); box(.43, 0, .02, .86, .09, 1.78, m, .02); [box(.43, -.05, z, .56, .03, .62, lacq(mix(col, "#ffffff", .15)), .015) for z in (.18, 1.0)]; ball(.76, -.1, .9, .06, gold())
def cake(at, k=1, fire=True, n=3):
    with G(at, k=k): lathe([(0, 0), (.6, 0), (.62, .42), (0, .44)], paint("#f2d6a0", .8, .06, 8, .2), n=64); lathe([(0, .5), (.55, .5), (.66, .44), (.66, .3), (.6, .28)], lacq(PK), n=64); [ball(math.sin(a) * .5, -math.cos(a) * .5, .55, .08, lacq(CR)) for a in [i * pi / 5 for i in range(10)]]; [(cyl((i - (n - 1) / 2) * .26, 0, .5, .035, .3, lacq((TL, Y, RD)[i % 3]), .005, n=16), fire and ball((i - (n - 1) / 2) * .26, 0, .88, .055, glow_("#ffb52e"), (.8, .8, 1.5))) for i in range(n)]
def glow_(c): return mat("fl" + c, c, .4, 0, 0)
def flame(at, k=1):
    with G(at, k=k):
        for r, c, y in ((1, "#e8601c", 0), (.66, "#f7a823", -.09), (.36, "#ffe27a", -.16)): plate(curve([(-.3 * r, 0), (.3 * r, 0), (.38 * r, .35 * r), (.14 * r, .62 * r), (.05 * r, 1.05 * r), (-.16 * r, .66 * r), (-.38 * r, .38 * r)], 5), .12, lacq(c), 0, y, .02, .03)
def cup_(at, k=1, col=CR, tea="#7a4a22", straw=False):
    with G(at, k=k):
        if straw: lathe([(0, 0), (.24, 0), (.32, .7), (.34, .72)], mat("tc", "#e6c79c", .25, 0, .4), n=48); cyl(0, 0, .7, .35, .07, lacq(RD), .02, n=48); rod((.06, 0, .5), (.16, 0, 1.15), .04, lacq(TL)); [ball(math.sin(a) * .22, -math.cos(a) * .24, .1 + (i % 3) * .09, .05, black(), sub=2) for i, a in enumerate([j * .7 - 1.4 for j in range(6)])]
        else: lathe([(0, 0), (.22, 0), (.34, .2), (.36, .44), (.32, .44), (.3, .3), (0, .3)], lacq(col), n=48); cyl(0, 0, .3, .31, .06, lacq(tea), 0, n=48); torus(.42, 0, .24, .13, .04, lacq(col), (pi / 2, 0, 0))
def ghost(at, k=1, eyes=True):
    with G(at, k=k): m = mat("gh", "#fdf8ec", .7); lathe([(.62, 0), (.56, .5), (.5, .95), (.34, 1.28), (0, 1.42)], m, n=64); [ball(math.sin(a) * .56, -math.cos(a) * .56, .02, .15, m, sub=3) for a in [i * pi / 6 for i in range(12)]]; [ball(q * .18, -.47, .9, .09, black(), (.9, .5, 1.3)) for q in (-1, 1)]; ball(0, -.52, .62, .09, lacq("#4a1613"), (1, .5, 1.2))
def mic(at, k=1, rot=(0, 0, 0)):
    with G(at, rot, k): ball(0, 0, .12, .16, mat("mg", "#8b90a0", .35, 1), sub=4); cyl(0, 0, -.06, .13, .06, lacq(Y), .01); lathe([(.07, -.5), (.12, -.05)], lacq("#23262f"), n=32)
def coin(at, r=.4, rot=(0, 0, 0)):
    with G(at, rot): ycyl(0, 0, 0, r, .1, lacq("#eab22a"), .02, 64); torus(0, -.05, 0, r * .84, r * .06, lacq("#ffd45c"), (pi / 2, 0, 0)); plate(star(5, r * .5, r * .24), .05, lacq("#ffd45c"), 0, -.05, 0, .01)
def car(at, k=1, col=Y, turn=0):
    with G(at, (0, 0, turn), k): m = lacq(col); box(0, 0, .22, 2.0, .9, .42, m, .12); plate([(-.6, 0), (.62, 0), (.4, .46), (-.34, .46)], .78, m, 0, 0, .6, .08); plate([(-.44, 0), (.46, 0), (.3, .34), (-.24, .34)], .8, mat("glz", "#bfe3f0", .08, 0, 1), 0, -.01, .64, .01); box(.02, -.4, .62, .07, .06, .4, m, 0); [wheel(x, -.42, .25, .25) for x in (-.6, .6)]; ball(1.0, -.25, .46, .09, lacq("#fff2b0")); box(0, -.46, .3, 1.2, .02, .05, lacq(CR), .005)
def plane(at, k=1, rot=(0, 0, 0), col=CR):
    with G(at, rot, k): m = lacq(col); ball(0, 0, 0, .34, m, (2.6, 1, 1), 5); plate([(-.15, 0), (.35, 0), (-.35, -1.0), (-.6, -1.0)], .07, lacq(RD), 0, -.2, -.05, .03, (.9, 0, 0)); plate([(-.12, 0), (.3, 0), (-.1, .55), (-.35, .55)], .08, lacq(RD), -.68, 0, .2, .03); [ball(.5 - i * .27, -.31, .1, .07, lacq("#4a9ad0"), (1, .4, 1), 3) for i in range(4)]
def ufo(at, k=1):
    with G(at, k=k): ball(0, 0, .14, .46, mat("dome", "#bfe9e4", .08, 0, 1), (1, 1, .9), 5); lathe([(0, -.2), (.5, -.16), (1.05, .06), (.98, .14), (.45, .26), (0, .28)], mat("mt", "#aab2c4", .3, .8), n=72); [ball(math.sin(a) * .86, -math.cos(a) * .86, .03, .08, lacq((Y, RD, TL)[i % 3])) for i, a in enumerate([j * pi / 6 for j in range(12)])]
def rainbow(at, k=1): [torus(at[0], at[1], at[2], (1.5 - i * .17) * k, .085 * k, lacq(c), (pi / 2, 0, 0)) for i, c in enumerate(("#d8432f", "#f08a2a", "#f6c02f", "#4aa552", "#3b8fd0", "#8a5bb5"))]
def cat(at, k=1, col="#e39a46", turn=0):
    with G(at, (0, 0, turn), k):
        f = paint(col, .85, .08, 24, .1); d = paint(mix(col, "#5a2a08", .4), .85, .08, 24, .1); ball(0, .15, .42, .42, f, (1, 1, 1.05), 5); ball(0, -.02, 1.0, .4, f, (1.08, .92, .92), 5); [plate([(-.14, 0), (.14, 0), (0, .27)], .1, f, q * .24, -.02, 1.26, .03, (0, q * .22, 0)) for q in (-1, 1)]; [ball(q * .15, -.37, 1.05, .06, black(), (.8, .5, 1.3)) for q in (-1, 1)]; ball(0, -.4, .94, .04, lacq(PK)); [pipe([(0, -.4, .9), (q * .06, -.4, .85), (q * .12, -.38, .88)], .014, black()) for q in (-1, 1)]; [rod((q * .16, -.36, .92 + j * .05), (q * .5, -.36, .92 + j * .1), .009, white()) for q in (-1, 1) for j in (-1, 0, 1)]; [ball(q * .18, -.25, .1, .13, f, (1, 1.2, .8)) for q in (-1, 1)]; pipe([(.3, .3, .2), (.7, .25, .3), (.75, .2, .8), (.62, .2, 1.0)], .085, f); [pipe([(x, -.28 + abs(x), 1.33), (x, -.36 + abs(x), 1.22)], .03, d) for x in (-.09, 0, .09)]
def sheep(at, k=1, turn=0):
    with G(at, (0, 0, turn), k): w = mat("wl", "#fdf6e6", .95); rnd = random.Random(2); [ball(rnd.uniform(-.42, .42), rnd.uniform(-.25, .3), .72 + rnd.uniform(-.24, .26), .23, w, sub=3) for _ in range(34)]; b = mat("shp", "#3a2a26", .8); ball(-.02, -.5, .82, .24, b, (.95, 1, 1.15)); [ball(q * .27, -.45, .93, .1, b, (1.6, .6, .6)) for q in (-1, 1)]; [ball(q * .09, -.71, .9, .055, white()) for q in (-1, 1)]; [ball(q * .09, -.755, .9, .025, black(), sub=2) for q in (-1, 1)]; [rod((x, y, .5), (x, y, .02), .065, b) for x in (-.27, .27) for y in (-.15, .2)]; ball(0, -.42, 1.12, .15, w)
def cow(at, k=1, turn=0):
    with G(at, (0, 0, turn), k): w, b = paint(CR, .8, .03, 9, .08), paint("#3a2a26", .8); ball(0, .2, .8, .5, w, (1.05, 1.1, .9), 5); [ball(x, y, z, .2, b, (1, .7, 1)) for x, y, z in ((-.36, -.1, .95), (.4, .1, .7))]; ball(0, -.35, 1.15, .32, w, (1, .9, 1.05), 5); ball(0, -.6, .98, .22, lacq(PK), (1.25, .7, .85)); [ball(q * .08, -.76, 1.0, .03, black()) for q in (-1, 1)]; [ball(q * .14, -.62, 1.26, .055, black(), (1, .6, 1.3)) for q in (-1, 1)]; [ball(q * .4, -.32, 1.25, .13, b, (1.5, .5, .7)) for q in (-1, 1)]; [pipe([(q * .17, -.32, 1.42), (q * .26, -.32, 1.52), (q * .24, -.32, 1.66)], .045, lacq("#e6d2a6")) for q in (-1, 1)]; [rod((x, y, .5), (x, y, .02), .1, w) for x in (-.3, .3) for y in (-.05, .45)]
def horse(at, k=1, turn=0, col="#f7efe0", mane=PK, magic=True):
    with G(at, (0, 0, turn), k):
        w, m = paint(col, .6, .03, 9, .05), lacq(mane); ball(.2, 0, .85, .42, w, (1.4, .8, .85), 5); [rod((x, y, .7), (x, y, .06), .1, w) for x in (-.15, .58) for y in (-.18, .18)]; [cyl(x, y, 0, .12, .12, lacq(N), .02, n=24) for x in (-.15, .58) for y in (-.18, .18)]; pipe([(-.2, 0, .95), (-.4, 0, 1.3), (-.45, 0, 1.55)], .2, w); ball(-.55, 0, 1.62, .25, w, (1.35, .85, .85), 4); ball(-.8, 0, 1.52, .16, w, (1, 1, .9)); ball(-.58, -.2, 1.68, .055, black(), (.8, .5, 1.3)); [plate([(-.06, 0), (.06, 0), (0, .2)], .05, w, -.42 + q * .03, q * .1, 1.8, .015) for q in (-1, 1)]
        [ball(-.32 + i * .06, 0, 1.78 - i * .15, .14, m) for i in range(5)]; pipe([(.75, 0, .95), (1.05, 0, .95), (1.15, 0, .55)], .11, m); magic and cone_((-.66, 0, 1.82))
def cone_(at): lathe([(0, .42), (.02, .4), (.075, 0)], lacq("#f2b81e"), *at, n=32)
def baby(i, at, k=.6, **f):
    a = dict(eyes="dot", mouth="o", feet="sit", g=1); a.update(f); muff(i, at, k, wear=on_top(lambda: bonnet(1.05, PK if i % 2 else "#7cc4e8")), bit=False, **a)
def gun(at, k=1, q=1):
    """水枪"""
    with G(at, (0, 0, 0 if q > 0 else pi), k): box(.1, 0, 0, .8, .2, .24, lacq(GR), .05); box(-.16, 0, -.34, .2, .17, .38, lacq(GR), .04, (0, .2, 0)); xcyl(.58, 0, .12, .07, .24, lacq("#f08a2a"), .02); cyl(.05, 0, .24, .14, .24, mat("tank", "#8fd0ee", .1, 0, 1), .04)
def stone(at, k=1, s=""):
    with G(at, k=k): plate([(-.45, 0), (.45, 0), (.45, .7)] + [(math.cos(a) * .45, .7 + math.sin(a) * .45) for a in [i * pi / 12 for i in range(13)]] + [(-.45, .7)], .24, paint("#9aa1a8", .9, .06, 5, .4), bevel=.04); s and txt(s, (0, -.15, .64), .56, "#4d545c", thick=.008)
def tree(at, k=1):
    with G(at, k=k): cyl(0, 0, 0, .13, .7, wood(BR), .02, n=24); g = paint("#4aa552", .9, .1, 10, .4); [ball(x, y, z, r, g, sub=4) for x, y, z, r in ((0, 0, 1.15, .48), (-.36, -.05, .92, .34), (.36, -.05, .95, .35), (0, -.1, 1.52, .32))]; [ball(x, -.44, z, .08, lacq(RD)) for x, z in ((-.2, 1.2), (.22, 1.0), (.05, 1.45))]
def turtle(at, k=1, mine=True):
    with G(at, k=k): s, d = paint("#8fbf5a", .8, .05, 9, .2), lacq("#3f6b34"); lathe([(.72, .18), (.66, .42), (.42, .68), (0, .76)], d, n=64); [plate(star(6, .17, .15), .05, lacq("#6fa04a"), math.sin(a) * .5, -math.cos(a) * .5, .5, .015, (-.75, 0, a)) for a in (-1.0, 0, 1.0)]; torus(0, 0, .2, .7, .075, lacq("#c9a24a")); ball(-.0, -.88, .42, .25, s, sub=4); [ball(q * .1, -1.08, .5, .05, black()) for q in (-1, 1)]; [ball(q * .55, -.5, .1, .16, s, (1, 1.2, .7)) for q in (-1, 1)]; mine and (cyl(0, 0, .74, .16, .1, lacq(N), .02), ball(0, 0, .9, .11, lacq(RD)))
def bee(at, k=1, col="#f3b91f", stripe="#2b1c17", wings=True, turn=0):
    with G(at, (0, 0, turn), k): m, d = lacq(col), lacq(stripe); ball(0, 0, 0, .48, m, (1.25, 1, 1), 5); [torus(x, 0, 0, .47 * math.sqrt(1 - (x / .62) ** 2), .075, d, (0, pi / 2, 0)) for x in (.05, .32)]; [ball(-.36 , -.36 , .12 , .1, white()), ball(-.4, -.44, .12, .05, black())]; [ball(-.1, -.44, .12, .1, white()), ball(-.13, -.52, .12, .05, black())]; pipe([(-.36, -.42, -.12), (-.24, -.46, -.18), (-.1, -.46, -.12)], .025, d); wings and [ball(.12, .1 + q * .1, .6, .3, mat("wg", "#e4f2f6", .15, 0, .8), (.7, .25, 1.15)) for q in (-1, 1)]; [pipe([(-.3 + q * .1, -.1, .42), (-.4 + q * .14, -.12, .68)], .025, d) for q in (-1, 1)]
def cheese(at, k=1, rot=(0, 0, 0)):
    with G(at, rot, k): plate([(-.5, 0), (.55, 0), (.55, .46), (-.5, .1)], .5, lacq("#f5b92e"), bevel=.03); [ycyl(x, -.25, z, r, .03, lacq("#c98a14"), .005) for x, z, r in ((.3, .24, .1), (.0, .12, .07), (.42, .1, .05), (-.25, .09, .04))]
def tv(at, k=1, scr="#7fd0ee"):
    with G(at, k=k): box(0, 0, .16, 1.5, .5, 1.1, wood("#a5623a"), .08); plate(rr(1.1, .84, .16), .05, mat("s" + scr, scr, .15, 0, .6), -.12, -.27, .7, .01); [ycyl(.6, -.27, z, .06, .05, lacq(Y), .01) for z in (.9, .65)]; [rod((q * .06, 0, 1.24), (q * .42, 0, 1.75), .02, steel()) for q in (-1, 1)]; [rod((q * .5, -.1, .2), (q * .58, -.1, 0), .05, black()) for q in (-1, 1)]
def camera(at, k=1, rot=(0, 0, 0)):
    with G(at, rot, k): box(0, 0, 0, .9, .3, .56, lacq("#23262f"), .06); box(-.12, 0, .54, .34, .22, .14, lacq("#3a3f4c"), .03); ycyl(0, -.24, .28, .23, .22, mat("ln", "#51586a", .3, .6), .02); ycyl(0, -.36, .28, .16, .03, mat("lg", "#4a9ad0", .05, 0, 1), .01); box(.3, -.01, .56, .16, .12, .06, lacq(RD), .01)
def lens(at, k=1, rot=(0, .6, 0)):
    with G(at, rot, k): torus(0, 0, 0, .36, .06, lacq(Y), (pi / 2, 0, 0)); ycyl(0, .0, 0, .34, .02, mat("lz", "#d6eef6", .05, 0, 1, .7, 1.2), 0); rod((0, 0, -.4), (0, 0, -.95), .07, wood(BR))
def bag(at, k=1): 
    with G(at, k=k): lathe([(0, 0), (.42, .02), (.52, .3), (.4, .68), (.16, .82), (.24, .98)], paint("#c9a06a", .95, .08, 20, .2), n=48); torus(0, 0, .83, .17, .04, wood(BR))
def lock(at, k=1, col=Y):
    with G(at, k=k): torus(0, 0, .5, .25, .07, steel(), (pi / 2, 0, 0)); box(0, 0, 0, .72, .3, .56, lacq(col), .07); ycyl(0, -.16, .32, .08, .04, black(), .005); box(0, -.16, .12, .06, .03, .2, black(), 0)
def shield(at, k=1, col="#3b7fd0", rot=0): 
    P = curve([(-.5, .55), (0, .66), (.5, .55), (.46, .0), (0, -.66), (-.46, .0)], 5)
    with G(at, (0, rot, 0), k): plate(P, .1, lacq(Y), bevel=.03); plate([(a * .82, b * .82) for a, b in P], .06, lacq(col), 0, -.06, 0, .02); plate(star(5, .26, .12), .05, lacq(CR), 0, -.12, .04, .01)
def arrow(at, k=1, rot=0, col=Y): plate([(-.55 * k, -.16 * k), (.05 * k, -.16 * k), (.05 * k, -.4 * k), (.62 * k, 0), (.05 * k, .4 * k), (.05 * k, .16 * k), (-.55 * k, .16 * k)], .12, lacq(col), at[0], at[1], at[2], .03, (0, rot, 0))
def wig(k=1, col=Y): [ball(math.sin(a) * .34, -math.cos(a) * .3, .02 + .1 * (i % 2), .16, lacq(col), sub=3) for i, a in enumerate([j * pi / 6 for j in range(12)])]; ball(0, 0, .16, .28, lacq(col))
def zzz(at, col=CR): [txt("Z", (at[0] + i * .24, at[1], at[2] + i * .26), .28 + i * .12, col, .15) for i in range(3)]
def tears(at, k=1): t = mat("tear", "#8fd0ee", .06, 0, 1, .2, 1.33); [pipe([(at[0] + q * .35 * k, at[1], at[2]), (at[0] + q * .75 * k, at[1] - .05, at[2] + .2 * k), (at[0] + q * 1.1 * k, at[1] - .05, at[2] - .35 * k)], .06 * k, t) for q in (-1, 1)]
def chair(at, k=1, turn=0, col=Y):
    with G(at, (0, 0, turn), k): m = lacq(col); box(0, 0, .5, .8, .76, .1, m, .03); [rod((x, y, 0), (x, y, .5), .05, m) for x in (-.32, .32) for y in (-.3, .3)]; [rod((x, .33, .5), (x, .36, 1.4), .05, m) for x in (-.32, .32)]; [box(0, .35, z, .72, .06, .16, m, .03) for z in (.85, 1.18)]
def ladder(at, k=1):
    with G(at, (.0, 0, 0), k): m = wood("#c98a4a"); [rod((q * .28, 0, 0), (q * .28, 0, 2.2), .05, m) for q in (-1, 1)]; [rod((-.28, 0, .25 + i * .33), (.28, 0, .25 + i * .33), .035, m) for i in range(6)]
def hole(x, y, r): cyl(x, y, .0, r, .03, mat("hole", "#1a0f0c", .95), 0, n=64); torus(x, y, .03, r, .05, paint("#7a4f2a", .9, .1, 6, .3))
def cloud(at, k=.5, col=CR): m = mat("cl" + col, col, .85); [ball(at[0] + x * k, at[1], at[2] + z * k, r * k, m) for x, z, r in ((0, 0, .5), (-.5, -.08, .36), (.5, -.08, .38), (.2, .3, .36), (-.22, .24, .3))]
def bolt(at, k=1, col=Y, rot=0): plate([(-.05 * k, .6 * k), (.28 * k, .6 * k), (.1 * k, .14 * k), (.32 * k, .14 * k), (-.12 * k, -.62 * k), (.0 * k, -.04 * k), (-.24 * k, -.04 * k)], .12, lacq(col), *at, .025, (0, rot, 0))
def ring_(at, r=.1): torus(at[0], at[1], at[2], r, r * .25, gold(), (pi / 2, 0, 0)); ball(at[0], at[1], at[2] + r * 1.3, r * .55, mat("gem", "#8fe0ee", .02, 0, 1, .4, 1.6), sub=1)
def necklace(s, g): S = Skin(s, g); [(lambda p: ball(p.x, p.y, p.z, .07, mat("prl", "#fff6e8", .15, 0, .9), sub=3))(S.p(x * .13, .50 - .10 * (1 - (x / 4) ** 2), .03)) for x in range(-4, 5)]
def sticker(s, g): 
    p = Skin(s, g).p(0, .60 + H[g] * .92, .05); card3((p.x, p.y - .05, p.z + .1), (-.25, .08, 0), .62, "t")
# ── 姿势：左右手都写好，scene 里报名字就行 ──
def _m(a): x, y, z, p, d = a; return (-x, y, z, p, (-d[0], d[1], d[2]))
_c = (.78, -.15, 1.3, "open", (.3, -.1, 1)); _p = (1.12, -.38, .8, "point", (1, -.2, .06)); _g = (.86, -.45, .82, "grip", (.5, -.4, .5)); _s = (.92, -.25, .72, "open", (.7, -.1, .6)); _f = (.46, -.62, .92, "open", (-.1, -.1, 1)); _w = (.8, -.2, 1.25, "open", (.2, -.1, 1)); _h = (.34, -.66, .62, "fist", (-.5, -.3, .3)); _t = (.85, -.4, .85, "thumb", (.1, -.2, 1)); _x = (.98, -.45, .74, "open", (1, -.5, .1))
ACT = {"": {}, "cheer": dict(L=_m(_c), R=_c), "pr": dict(R=_p), "pl": dict(L=_m(_p)), "both": dict(L=_m(_g), R=_g), "shrug": dict(L=_m(_s), R=_s), "face": dict(L=_m(_f), R=_f), "wave": dict(R=_w), "wavel": dict(L=_m(_w)), "belly": dict(L=_m(_h), R=_h), "thumb": dict(R=_t), "reach": dict(R=_x), "reachl": dict(L=_m(_x)), "grab": dict(L=(.62, -.5, .8, "open", (1, -.4, .1)), R=(1.05, -.45, .8, "open", (1, -.3, .1))), "grabl": dict(L=_m((1.05, -.45, .8, "open", (1, -.3, .1))), R=_m((.62, -.5, .8, "open", (1, -.4, .1)))), "hold": dict(R=_g), "holdl": dict(L=_m(_g)), "up": dict(R=(.62, -.2, 1.42, "grip", (0, -.1, 1))), "carry": dict(L=(-.5, -.1, 1.55, "open", (.1, 0, 1)), R=(.5, -.1, 1.55, "open", (-.1, 0, 1)))}
def M(i, x=0, k=1, act="", e="dot", m="smile", y=0, z=0, turn=None, g=2, **f):
    a = dict(ACT[act]); a.update(f); return muff(i, (x, y, z), k, g, turn=(-.35 if x > .4 else .35 if x < -.4 else 0) if turn is None else turn, eyes=e, mouth=m, **a)
