"""牌桌：早餐店的台面。墙是上了釉的小方砖，台面是黄漆木台，牌落在一只深色烤盘里。
用法：python kitchen.py 输出目录 份数 第几份 [名字…]。z 朝上，墙在 y=0，台面往 -Y 伸向玩家。"""
from props import *
def tiles(w, h):
    rnd = random.Random(4); g = mat("grout", "#cdbf9f", .9); box(0, .06, -.02, w, .06, h, g, 0); T = .5
    a, b = lacq("#f3ead6"), lacq("#d8432f"); a2 = lacq("#ece0c8")
    for j in range(int(h / T) + 1):
        for i in range(-int(w / T / 2) - 1, int(w / T / 2) + 2):
            m = b if j == 2 and i % 2 == 0 else (a, a2)[rnd.random() < .3]; o = box(i * T, .0, j * T + .01, T - .025, .07, T - .025, m, .022); o.rotation_euler = (rnd.uniform(-.008, .008), 0, rnd.uniform(-.008, .008))
def counter(w, d):
    rnd = random.Random(9); W = 1.05
    for i in range(-int(w / W / 2) - 1, int(w / W / 2) + 2): box(i * W, -d / 2 - .04, -.2, W - .012, d, .2, mat("plank", ["#ec9f08", "#f0a712", "#e79a04"][i % 3], .36, 0, .3), .02)
def pan(x, y, w, h, r=.28):
    """黑铁烤盘：圆角、卷边、铺一张烘焙纸"""
    def rr(w, h, r, n=10): return [(sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 3 * pi / 2)) for a in [a0 + pi / 2 * i / n for i in range(n + 1)]]
    L = [(w - .16, h - .16, r - .08, .015), (w - .10, h - .10, r - .05, .03), (w, h, r, .17), (w + .05, h + .05, r + .02, .19), (w + .09, h + .09, r + .04, .175), (w + .10, h + .10, r + .05, .15)]
    P = [[(x + a, y + b, z) for a, b in rr(p, q, s)] for p, q, s, z in L]; n = len(P[0]); V = sum(P, []); F = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(P) - 1) for i in range(n)] + [tuple(range(n))[::-1]]
    m = mat("tin", "#39424a", .42, .55, .25); o = mesh(V, F, m, True); e = o.modifiers.new("e", "EDGE_SPLIT"); e.split_angle = .7
    q = rr(w - .3, h - .28, .05); mesh([(x + a, y + b, .034) for a, b in q], [tuple(range(len(q)))], paint("#f0dfb4", .85, .02, 4, .03))
def cam(px_, py_, pos, look, fov, samples):
    scene(px(px_), px(py_), 6, (0, -3, 0), samples=samples, alpha=False, exposure=-.32); c = bpy.context.scene.camera; c.data.type = "PERSP"; c.data.sensor_fit = "VERTICAL" if py_ > px_ else "HORIZONTAL"; c.data.angle = fov; c.location = pos; c.rotation_euler = (Vector(look) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    for p, to, s, e, col in (((-4.6, -4.6, 7.5), (0, -3.2, 0), 1.6, 1150, "#fff0dc"), ((5.5, -6, 4), (0, -3, 0), 4, 210, "#d5e4f4")):
        d = bpy.data.lights.new("a", "AREA"); d.energy = e; d.size = s; d.color = lin(col); o = put(bpy.data.objects.new("a", d)); o.location = p; o.rotation_euler = (Vector(to) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
def gobo():
    """窗格的影子斜斜落在台面上"""
    m = mat("gb", "#222222", 1)
    for x, y, a, b in ((-3.4, -3.9, .12, 3.4), (-4.0, -3.9, .12, 3.4), (-3.4, -4.3, 2.6, .12), (-3.4, -3.3, 2.6, .12)):
        o = box(x, y, 5.0, a, b, .02, m, 0); o.visible_camera = False
def jar(x, y, k=1):
    """玻璃罐装曲奇"""
    with G((x, y, 0), k=k):
        for i in range(13): cookie((math.cos(i * 2.2) * .26, math.sin(i * 2.2) * .26, .12 + i * .085), .3, (.3 * math.sin(i * 1.7), .3 * math.cos(i * 2.3), i))
        lathe([(0, 0), (.62, 0), (.68, .08), (.68, 1.2), (.52, 1.42), (.52, 1.5)], mat("jarg", "#f4fbfb", .03, 0, 1, 0, 1.4, 0, .07), n=72).visible_shadow = False; lathe([(.58, 1.46), (.6, 1.52), (.58, 1.62), (.2, 1.72), (0, 1.73)], lacq("#d8432f"), n=64); ball(0, 0, 1.8, .11, lacq("#d8432f"), sub=4)
        box(0, -.69, .45, .62, .02, .42, paper("#f6ead0"), .01); ball(0, -.71, .68, .13, lacq("#d99a4e"), (1, .15, 1), 4)
def milk(x, y, k=1):
    with G((x, y, 0), k=k): lathe([(0, 0), (.36, 0), (.4, .05), (.4, .95), (.2, 1.35), (.2, 1.6), (.24, 1.66)], mat("mlk", "#fdf9ee", .12, 0, 1), n=64); lathe([(.23, 1.62), (.25, 1.7), (0, 1.74)], lacq("#1767b8"), n=48); lathe([(.405, .35), (.405, .72)], lacq("#1767b8"), n=64, thick=.004)
def crock(x, y, k=1):
    """插着打蛋器和木勺的陶罐"""
    with G((x, y, 0), k=k):
        lathe([(0, 0), (.46, 0), (.52, .06), (.54, .8), (.5, .84), (.46, .78), (.44, .2), (0, .16)], lacq("#f3ead6"), n=64); lathe([(.545, .25), (.55, .5)], lacq("#d8432f"), n=64, thick=.004); w = wood("#a8713f")
        rod((-.15, 0, .2), (-.4, 0, 1.6), .045, w); ball(-.44, 0, 1.78, .19, w, (.8, .35, 1.2), 4); rod((.12, .1, .2), (.1, .15, 1.75), .04, w); box(.1, .15, 1.7, .26, .05, .45, w, .05); rod((.2, -.05, .2), (.42, -.05, 1.3), .04, steel())
        with G((.42, -.05, 1.3), (0, .15, 0)): [pipe([(0, 0, 0), (math.cos(a) * .19, math.sin(a) * .19, .32), (0, 0, .62), (-math.cos(a) * .19, -math.sin(a) * .19, .32), (0, 0, .0)], .014, steel()) for a in (0, pi / 3, 2 * pi / 3)]
def stack(x, y, k=1):
    with G((x, y, 0), k=k): [plate3((0, 0, i * .09), .72, False) for i in range(6)]; [muff(j, (q * .0, 0, .55), .55, 2, feet="none", eyes="shut", L=(-.5, 0, .3, "none", (0, 0, 1), .01), R=(.5, 0, .3, "none", (0, 0, 1), .01)) for q, j in ((0, 5),)]
def pview(): cam(1080, 2340, (0, -9.6, 9.2), (0, -3.15, 0), .74, 40); bpy.context.scene.camera.data.shift_y = -.072
def lview(): cam(1920, 1080, (0, -9.4, 7.6), (0, -2.35, .1), .98, 40); bpy.context.scene.camera.data.shift_y = .015
def portrait(): pview(); tiles(9, 5); counter(9, 12)
def land(): lview(); tiles(18, 5); counter(18, 10); jar(-4.95, -.8, .95); milk(-4.0, -.62, .8); crock(5.2, -.75, .95); stack(4.1, -.8, .82)
def alone(view, *a):
    """只留烤盘和它的影子，透明底"""
    def go():
        view(); s = bpy.context.scene; s.render.film_transparent = True; s.render.image_settings.color_mode = "RGBA"; o = kit.catcher(20); o.location.z = -.002; o.is_shadow_catcher = True; pan(*a)
    return go
JOBS = {"room-p": portrait, "room-l": land, "pan-p": alone(pview, 0, -2.9, 3.5, 2.0), "pan-l": alone(lview, 0, -2.75, 4.6, 1.75)}
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]: JOBS[k](); shoot(os.path.join(out, k + ".png"))
