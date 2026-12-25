"""界面零件：机箱、线槽、按键、数码管的屏。网页里用九宫格拉伸（border-image），所以四角的东西都收在边上 CORNER 以内，中间要匀。"""
from bomb import *

def sheet(px, py, k=100):
    """k 像素＝1 个单位，正对着看；灯放远放大，长条也亮得匀"""
    def deco(f):
        def go(Q, S):
            W, H = px / k, py / k; scene(int(px * Q), int(py * Q), W, (0, 0, 0), tilt=88, samples=S, exposure=.22)
            for o in list(bpy.data.objects):
                if o.type == "LIGHT": o.location = o.location * 3.2; o.data.size *= 5; o.data.energy *= 9.5
            f(W, H)
        return go
    return deco
hammer = lambda c: paint(c, .42, .05, 60, .16)
def ring(W, H, t, r, y, d, m):
    """空心方框：外圆角 r，边宽 t"""
    def rr(w, h, q, n=7):
        P = []
        for cx, cz, a0 in ((w / 2 - q, h / 2 - q, 0), (-w / 2 + q, h / 2 - q, 1), (-w / 2 + q, -h / 2 + q, 2), (w / 2 - q, -h / 2 + q, 3)): P += [(cx + math.cos((a0 + i / n) * pi / 2) * q, cz + math.sin((a0 + i / n) * pi / 2) * q) for i in range(n + 1)]
        return P
    A, B = rr(W, H, r), rr(W - 2 * t, H - 2 * t, max(.02, r - t)); n = len(A); V = [(x, y, z) for x, z in A] + [(x, y, z) for x, z in B] + [(x, y + d, z) for x, z in A] + [(x, y + d, z) for x, z in B]
    F = []
    for i in range(n): j = (i + 1) % n; F += [(i, i + n, j + n, j), (i + n, i + 3 * n, j + 3 * n, j + n), (j, j + 2 * n, i + 2 * n, i)]
    o = mesh(V, F, m); b = o.modifiers.new("b", "BEVEL"); b.width = min(t, d) * .34; b.segments = 3; b.limit_method = "ANGLE"
    for f in o.data.polygons: f.use_smooth = True
    w = o.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = True; return o

def case_(W, H, on=False):
    """队友的机箱：锤纹漆铁壳，四角螺丝；轮到谁，谁的机箱套一圈黄边"""
    if on: ring(W - .04, H - .06, .1, .17, -.03, .3, lacq("#f2bd1c"))
    box(0, .3, -H / 2 + .05, W - .1, .5, H - .12, hammer("#374a4e"), .13); box(0, .035, -H / 2 + .17, W - .34, .06, H - .36, hammer("#2f4145"), .05)
    for x in (-1, 1):
        for z in (-1, 1): screw(x * (W / 2 - .2), .0, z * (H / 2 - .2), .08, x * 1.1 + z, steel())
@sheet(720, 200)
def slot(W, H):
    """铝线槽：浅色，深色端子插在上面看得清"""
    al = paint("#aeb6b4", .5, .04, 4, .05, (.4, 1, 26)); box(0, .5, -H / 2 + .04, W - .06, .3, H - .08, al, .02); ring(W - .02, H - .02, .1, .12, .0, .42, mat("lip", "#7d8886", .32, 1))
    for z in (-.42, .34): box(0, .33, z * H / 2, W - .2, .06, .05, mat("rib", "#87908e", .4, .9), .015)
@sheet(400, 400)
def tray(W, H):
    """工具槽：海绵挖出来的坑"""
    foam = paint("#46555a", .95, .16, 55, .35); box(0, .5, -H / 2 + .1, W - .2, .3, H - .2, foam, .02); ring(W - .02, H - .02, .13, .34, .0, .5, paint("#4a585c", .9, .12, 55, .3))
@sheet(720, 220)
def desk(W, H):
    """手边的操作台：深色厚板，上沿一条亮边"""
    box(0, .3, -H / 2 - .2, W + .6, .5, H + .1, hammer("#223a38"), .06); box(0, -.02, H / 2 - .2, W + .6, .2, .1, mat("lip", "#93a09c", .3, 1), .035); box(0, .03, H / 2 - .34, W + .6, .08, .06, hammer("#182b2a"), .02)
@sheet(480, 180)
def lcd(W, H):
    """数码管的屏：黑玻璃嵌在厚胶圈里"""
    ring(W - .02, H - .02, .15, .26, .0, .4, rubber("#23282b")); box(0, .3, -H / 2 + .1, W - .2, .1, H - .2, mat("glassk", "#170d0b", .12, 0, .8), .04); box(0, .2, H * .2, W - .34, .01, H * .2, mat("gl", "#2b1a17", .2, 0, .6), .004)
def key(c, down=False, dead=False):
    def f(W, H):
        ring(W - .02, H - .02, .13, .34, .0, .5, rubber("#1a2322")); box(0, .42, -H / 2 + .12, W - .24, .1, H - .24, mat("pit", "#0d1514", .8), .02)
        m = paint(c, .8, .05, 30, .08) if dead else mat("key", c, .42, 0, .3); y = .3 if down or dead else -.02
        box(0, y, -H / 2 + .2, W - .4, .62, H - .4, m, .15)
        if not dead: box(0, y - .3, -H / 2 + .34, W - .68, .04, H - .68, mat("key2", mix(c, "#ffffff", .03), .5, 0, .15), .02)
    return sheet(520, 200)(f)
case, caseon = sheet(720, 300)(case_), sheet(720, 300)(lambda W, H: case_(W, H, True))
UI = {"case-on": caseon, "key-g": key("#4fa06c"), "key-gd": key("#438a5c", True), "case": case, "slot": slot, "tray": tray, "desk": desk, "lcd": lcd, "key-y": key("#f6c800"), "key-yd": key("#e0b000", True), "key-r": key("#c4281a"), "key-rd": key("#ab2014", True), "key-c": key("#ebe1c9"), "key-cd": key("#d8ccb0", True), "key-x": key("#31504b", dead=True)}
