"""牌桌：早餐店的台面。墙是上了釉的小方砖，台面是黄漆木台，牌落在一只深色烤盘里。
用法：python kitchen.py 输出目录 份数 第几份 [名字…]。z 朝上，墙在 y=0，台面往 -Y 伸向玩家。"""
from muffins import *
def tiles(w, h):
    rnd = random.Random(4); g = mat("grout", "#cdbf9f", .9); box(0, .06, -.02, w, .06, h, g, 0); T = .5
    a, b = lacq("#f3ead6"), lacq("#d8432f"); a2 = lacq("#ece0c8")
    for j in range(int(h / T) + 1):
        for i in range(-int(w / T / 2) - 1, int(w / T / 2) + 2):
            m = b if j == 2 and i % 2 == 0 else (a, a2)[rnd.random() < .3]; o = box(i * T, .0, j * T + .01, T - .025, .07, T - .025, m, .022); o.rotation_euler = (rnd.uniform(-.008, .008), 0, rnd.uniform(-.008, .008))
def counter(w, d):
    rnd = random.Random(9); W = 1.05
    for i in range(-int(w / W / 2) - 1, int(w / W / 2) + 2): box(i * W, -d / 2 - .04, -.2, W - .012, d, .2, mat("plank", ["#f0a90e", "#f4b11a", "#eca308"][i % 3], .36, 0, .3), .02)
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
def portrait(): cam(1080, 2340, (0, -9.6, 9.2), (0, -3.15, 0), .74, 40); bpy.context.scene.camera.data.shift_y = -.095; tiles(9, 4); counter(9, 12); pan(0, -2.86, 3.5, 2.02)
def land(): cam(1920, 1080, (0, -9.4, 7.6), (0, -2.35, .1), .98, 40); tiles(18, 4); counter(18, 9); pan(0, -2.9, 5.0, 2.3)
JOBS = {"room-p": portrait, "room-l": land}
if __name__ == "__main__":
    out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for k in (sys.argv[4:] or list(JOBS))[i::n]: JOBS[k](); shoot(os.path.join(out, k + ".png"))
