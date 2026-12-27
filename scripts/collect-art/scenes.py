"""牌以外的图：k0–k9 圆头像、crown 皇冠、back 牌背、card 和 wide 两张大厅封面、pile 入口页的一家子。
跑：python scenes.py 输出目录 名字…"""
from cast import *
GOLD = lambda: mat("#ffc23a", .2, .85, .5)
def token(k):
    z, w = {0: (.1, 3.1), 1: (.3, 2.6), 2: (.45, 2.75), 3: (.2, 2.95), 4: (.2, 2.95), 5: (.4, 2.7), 6: (.5, 2.7), 7: (.35, 2.75), 8: (.25, 2.75), 9: (.4, 2.85)}[k]; studio(200, 200, w, (0, 0, z), tilt=3, samples=64, alpha=True, soft=True, key=.85, amb=.68, world="#e8ecf6"); cast(k * 8, k=1 if k != 8 else .98, roll=0, yaw=0)
def crown(at=(0, 0, 0), k=1.0, rot=0.0):
    b = have(); g = GOLD(); n = 5; a = np.linspace(0, 2 * pi, 200, endpoint=False); top = .62 + .5 * np.abs(((a * n / (2 * pi) + .25) % 1) * 2 - 1) ** 1.15; rows = []
    for t in np.linspace(0, 1, 26): R = 1.02 + .2 * t * t; rows.append(np.stack([R * np.cos(a), R * np.sin(a), -.45 + t * top], -1))
    o = mesh(*grid(np.array(rows)), g); q = o.modifiers.new("s", "SOLIDIFY"); q.thickness = .1; q.offset = 0; q = o.modifiers.new("b", "BEVEL"); q.width = .03; q.segments = 3
    ring((0, 0, -.42), 1.04, .12, g); ring((0, 0, -.1), 1.06, .045, g)
    for j in range(n):
        c = 2 * pi * (j - .25) / n; x, y = math.cos(c) * 1.22, math.sin(c) * 1.22; ball((x, y, .74), .15, g)
    for j, col in zip(range(10), ("#ff3b5c", "#2fb4ff") * 5): c = 2 * pi * j / 10 - pi / 2; ball((math.cos(c) * 1.06, math.sin(c) * 1.06, -.26), .12, mat(col, .08, 0, 1), (1, 1, 1.15))
    group(b, at, (rot, 0, 0), k)
def back():
    studio(420, 644, 3.0, tilt=3, samples=64, soft=True, key=.82, amb=.62, world="#fff3e0"); y = 2.6; mesh([(-9, y, -9), (9, y, -9), (9, y, 9), (-9, y, 9)], [(0, 1, 2, 3)], lid_mat("#ee6a9f"), False); hi = lid_mat("#ffa9c9")
    slab([(math.cos(t) * 1.34, math.sin(t) * 1.34) for t in np.linspace(0, 2 * pi, 90)[:-1]], .14, hi, (0, y - .12, 0), r=.05); slab([(math.cos(t) * 1.12, math.sin(t) * 1.12) for t in np.linspace(0, 2 * pi, 90)[:-1]], .14, lid_mat("#ffc6db"), (0, y - .24, 0), r=.05)
    for s in (-1, 1): eye((s * .62, 0, 0), .66, "#8ff0dc", "#12a39a", gaze=(-s * .1, .15), lid="#e0578f", open_=.86, low=.25, face=(0, 0), pupil=.62)
def crowd(row, y0=0, z0=0, gap=1.9, k=1.0, dy=0.0):
    for j, (id_, more) in enumerate(row): cast(id_, ((j - (len(row) - 1) / 2) * gap, y0 + dy * abs(j - (len(row) - 1) / 2), z0), k, **more)
S = lambda g=(0, 0), **k: dict(gaze=g, **k)
def cover(px, py, W_, front, rear, gold):
    """一堆大眼睛都盯着中间那顶皇冠"""
    studio(px, py, W_, tilt=3, samples=72, soft=True, key=.82, amb=.62, world="#e8ecf6"); mesh([(-30, 9, -30), (30, 9, -30), (30, 9, 30), (-30, 9, 30)], [(0, 1, 2, 3)], lid_mat("#ffb937"), False); H_ = W_ * py / px
    for j in range(14): a, b = 2 * pi * j / 14, 2 * pi * (j + .5) / 14; mesh([(0, 8.7, H_ * .2), (math.cos(a) * 30, 8.7, math.sin(a) * 30), (math.cos(b) * 30, 8.7, math.sin(b) * 30)], [(0, 1, 2)], lid_mat("#ffd06a"), False)
    rear(); front(); crown(*gold)
def draw(n, out):
    clear()
    if n[0] == "k" and n[1:].isdigit(): token(int(n[1:]))
    elif n == "crown": studio(300, 250, 3.0, (0, 0, .06), tilt=12, samples=96, alpha=True, key=1.0, amb=.9, world="#fff4dc"); crown()
    elif n == "back": back()
    elif n == "card": cover(1080, 810, 7.0, lambda: crowd([(CR := 0 * 8 + 5, S((.35, .5), pupil=.6)), (3 * 8 + 5, S((0, .75), pupil=.62)), (6 * 8 + 5, S((-.35, .5), pupil=.6))], 0, -1.35, 2.25, 1.02, .5), lambda: crowd([(1 * 8 + 1, S((.5, .1))), (4 * 8 + 5, S((-.5, .1)))], 3.2, .75, 4.3, .92), ((0, .6, 1.62), .82, .12))
    elif n == "wide": cover(1680, 945, 10.4, lambda: crowd([(2 * 8 + 5, S((.6, .45))), (0 * 8 + 5, S((.35, .5), pupil=.6)), (3 * 8 + 5, S((0, .75), pupil=.62)), (6 * 8 + 5, S((-.35, .5), pupil=.6)), (5 * 8 + 5, S((-.6, .45)))], 0, -1.45, 2.2, 1.0, .35), lambda: crowd([(7 * 8 + 1, S((.6, .1))), (1 * 8 + 1, S((.4, .1))), (4 * 8 + 5, S((-.4, .1))), (7 * 8 + 5, S((-.6, .1)))], 3.6, .6, 2.75, .9), ((0, .6, 1.5), .8, .12))
    shoot(f"{out}/{n}.png")
if __name__ == "__main__":
    os.makedirs(sys.argv[1], exist_ok=True)
    for n in sys.argv[2:]: t = time.time(); draw(n, sys.argv[1]); print(n, round(time.time() - t, 1), flush=True)
