"""小件：筹码、禁止牌、奖牌、老虎机。python3 props.py 输出目录 [只渲哪个] [像素]"""
import sys; from lvkit import *
leaf = lambda: mat("leaf", "#eab84e", .5, .55)
def star(x, y, z, r, m, k=.42, h=.03):
    P = [(x + math.sin(i * math.pi / 5) * (r if i % 2 == 0 else r * k), y + math.cos(i * math.pi / 5) * (r if i % 2 == 0 else r * k)) for i in range(10)]
    n = 10; mesh([(a, b, z) for a, b in P] + [(a, b, z + h) for a, b in P], [list(range(n - 1, -1, -1)), list(range(n, 2 * n))] + [[i, (i + 1) % n, (i + 1) % n + n, i + n] for i in range(n)], m)
def chip():
    """陶土筹码：红边、六块象牙色嵌条、中间烫金星"""
    red, cream = mat("clay", "#9d1419", .42, 0, .25), mat("ivory", "#f7ebd0", .45, 0, .2)
    for k in range(2):
        z = k * .26; o = cyl(.05 * k, .04 * k, z, 1, .24, red, .04, n=96)
        for i in range(6):
            a = i / 6 * 6.283 + .3 * k + .26; q = []; N = 7
            for j in range(N + 1): t = a - .17 + .34 * j / N; q += [(math.cos(t) * r, math.sin(t) * r) for r in (.74, 1.004)]
            V = [(x + .05 * k, y + .04 * k, z + zz) for x, y in q for zz in (.02, .2435)]; F = []
            for j in range(N): b = j * 4; F += [(b + 1, b + 3, b + 7, b + 5), (b + 2, b + 6, b + 7, b + 3)]
            mesh(V, F, cream)
    cyl(.05, .04, .5, .66, .006, cream, 0, n=80); cyl(.05, .04, .503, .6, .008, red, 0, n=80); cyl(.05, .04, .508, .52, .008, cream, 0, n=80); star(.05, .04, .512, .42, leaf(), .42, .03)
def sign():
    """禁止牌：搪瓷圆牌，铜边"""
    red, w = mat("en", "#a51518", .22, 0, .8), mat("enw", "#fbf1dc", .25, 0, .6)
    cyl(0, 0, 0, 1.0, .1, brass(), .04, n=96); cyl(0, 0, .08, .94, .05, w, .02, n=96); cyl(0, 0, .12, .84, .03, red, .012, n=96); box(0, 0, .14, 1.16, .32, .035, w, .02)
    for a in (.785, 2.356, 3.927, 5.498): ball(math.cos(a) * .89, math.sin(a) * .89, .13, .03, brass(), (1, 1, .5), 3)
def medal():
    """奖牌：金币，一圈齿边，数字由网页写在中间"""
    cyl(0, 0, 0, 1, .16, gold(), .04, n=96)
    for i in range(48): a = i / 48 * 6.283; ball(math.cos(a) * .9, math.sin(a) * .9, .16, .035, gold(), (1, 1, .6), 2)
    cyl(0, 0, .15, .8, .02, mat("gold2", "#f0c765", .42, .8), .008, n=96)
def slot():
    """老虎机：红漆机身，铜边，三个转轮，摇杆"""
    red, cream = enamel("#a81d22"), mat("reel", "#fbf3df", .3, 0, .4); box(0, 0, 0, 1.5, .8, .3, red, .05); box(0, -.41, .06, 1.2, .03, .16, brass(), .015); box(0, .06, .3, 1.36, .66, .95, red, .07)
    n = 24; R = .68; Z = 1.22
    P = [(math.cos(math.pi * i / n) * R, math.sin(math.pi * i / n) * R * .62) for i in range(n + 1)]; k = len(P); mesh([(a, -.27, Z + b) for a, b in P] + [(a, .39, Z + b) for a, b in P], [list(range(k)), list(range(2 * k - 1, k - 1, -1))] + [[(i + 1) % k, i, i + k, (i + 1) % k + k] for i in range(k)], red)
    for i in range(n): a, b = P[i], P[i + 1]; rod((a[0], -.28, Z + b[1] * 0 + a[1]), (b[0], -.28, Z + b[1]), .03, gold())
    mesh([(math.sin(i * math.pi / 5) * (.2 if i % 2 == 0 else .085), -.3, Z + .17 + math.cos(i * math.pi / 5) * (.2 if i % 2 == 0 else .085)) for i in range(10)], [list(range(10))], leaf())
    box(0, -.285, .5, 1.2, .05, .58, brass(), .02)
    for i in range(3):
        X = (i - 1) * .38; cyl(X, -.13, .625, .245, .33, cream, .01, (0, math.pi / 2, 0), 48)
        m = mat("seven", "#c01f1c", .3); y = -.385; rod((X - .08, y, .89), (X + .08, y, .89), .022, m); rod((X + .08, y, .89), (X - .02, y, .68), .022, m)
    for s in (-1, 1): rod((s * .64, -.28, .34), (s * .64, -.28, 1.2), .022, gold())
    bulbs([(math.cos(math.pi * i / 10) * (R - .1), -.285, Z + math.sin(math.pi * i / 10) * (R - .1) * .62) for i in range(11)], .024)
    cyl(.68, 0, .7, .1, .14, brass(), .02, (0, math.pi / 2, 0), 32); rod((.72, 0, .7), (.98, -.05, 1.32), .034, mat("cr", "#e6e6e6", .1, 1)); ball(.98, -.05, 1.4, .11, mat("knob", "#c01f1c", .1, 0, 1), sub=4)
    for i in range(5): cyl(-.3 + i * .15 + .02 * (i % 2), -.5, .0 , .075, .03 + .03 * (i % 3), gold(), .006, n=28)
if __name__ == "__main__":
    out, only, W = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "", int(sys.argv[3]) if len(sys.argv) > 3 else 360
    for n, f, w, t, at in (("chip", chip, 2.5, 24, (.05, .02, .2)), ("sign", sign, 2.3, 8, (0, 0, .05)), ("medal", medal, 2.3, 8, (0, 0, .05)), ("slot", slot, 2.5, 66, (.12, 0, .85))):
        if only and n != only: continue
        scene(W, W, w, t, at, 40); f(); catcher(8); shoot(f"{out}/{n}.png")
