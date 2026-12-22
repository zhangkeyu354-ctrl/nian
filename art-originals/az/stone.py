"""米白桌面：象牙白釉的刻花瓷板。卷草走在曲线骨架上，没有直线格子；釉在花纹根部积厚变深，带极细开片。外加一张窗边树影。
用法：python3 stone.py <public/assets/az 目录>。两张都是算出来的，不含任何外部素材。"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(sys.argv[1])
N, SS = 1024, 2
M = N * SS
rng = np.random.default_rng(11)


def noise(n, beta, lo=1):
    """四方连续的分形噪声"""
    f = np.fft.fftfreq(n) * n
    r = np.hypot(*np.meshgrid(f, f))
    a = np.where(r < lo, 0, 1 / np.maximum(r, 1) ** beta)
    z = np.fft.ifft2(a * np.exp(2j * np.pi * rng.random((n, n)))).real
    return (z - z.mean()) / z.std()


def leaf(p0, p1, p2, w, taper=.9):
    """沿二次曲线长出的一片叶：起点窄、中段宽、末端尖"""
    pts, L, R = [], [], []
    for i in range(41):
        t = i / 40
        x = (1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * p1[0] + t * t * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * p1[1] + t * t * p2[1]
        dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0])
        dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1])
        d = math.hypot(dx, dy) or 1
        h = w * math.sin(math.pi * t ** taper) ** .8
        L.append((x - dy / d * h, y + dx / d * h))
        R.append((x + dy / d * h, y - dx / d * h))
    return L + R[::-1]


def ribbon(path, wide):
    """沿任意折线走的一条带，返回从外到内一圈圈收窄的轮廓：叠起来就是圆鼓鼓的断面"""
    p = np.array(path)
    d = np.gradient(p, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], 1) / (np.hypot(*d.T)[:, None] + 1e-9)
    w = np.array([wide(t) for t in np.linspace(0, 1, len(p))])[:, None]
    return [np.concatenate([p + n * w * k, (p - n * w * k)[::-1]]) for k in np.linspace(1, .06, 14)]


def curve(p0, p1, p2, k=40):
    t = np.linspace(0, 1, k)[:, None]
    return (1 - t) ** 2 * np.array(p0) + 2 * t * (1 - t) * np.array(p1) + t * t * np.array(p2)


def spiral(cx, cy, r, turns, a0, side=1):
    t = np.linspace(0, 1, 90)
    a, q = a0 + side * t * turns * 2 * np.pi, r * (1 - t) ** .8 + .004
    return np.stack([cx + q * np.cos(a), cy + q * np.sin(a)], 1)


petal = lambda w: lambda t: w * (t ** .75) * max(0, 1 - t ** 5) ** .5 * 1.18      # 根细、头圆
blade = lambda w: lambda t: w * math.sin(math.pi * t ** .8) ** .75                # 两头尖
vine = lambda w: lambda t: w * (1 - t) ** .5 + .0022

B = (0, -.125)                                       # 整簇花叶从这里长出
half = []
for deg, ln, w, bend in ((21, .285, .0185, .02), (42, .245, .0175, .035), (64, .205, .016, .05), (88, .165, .0145, .055)):
    a = math.radians(deg)
    tip = (B[0] + math.sin(a) * ln, B[1] + math.cos(a) * ln)
    half.append(ribbon(curve((.004, B[1] + .012), (tip[0] * .42 + bend * .2, B[1] + (tip[1] - B[1]) * .62 - bend * .1), tip), petal(w)))
half += [
    ribbon(spiral(.088, -.178, .046, 1.35, math.radians(150), -1), vine(.0085)),
    ribbon(curve((.004, -.150), (.03, -.128), (.052, -.148)), blade(.007)),
    ribbon(curve((.006, -.20), (.035, -.265), (.115, -.262)), blade(.0125)),
    ribbon(curve((.004, -.235), (.018, -.30), (.066, -.322)), blade(.0100)),
    ribbon(curve((.128, -.19), (.185, -.185), (.196, -.115)), blade(.0095)),
    ribbon(curve((.128, -.19), (.176, -.215), (.186, -.262)), blade(.0065)),
]
mid = [ribbon(curve((0, B[1] + .01), (0, 0), (0, .20)), petal(.0215)), ribbon(curve((0, -.21), (0, -.29), (0, -.375)), blade(.0085)),
       ribbon(curve((0, .225), (0, .25), (0, .315)), blade(.0075))]
dots = [(0, -.158, .0165), (.045, .170, .0062), (.125, .098, .0062), (.176, .012, .0062), (.088, -.178, .0095), (0, .338, .006)]
# 菱形网交汇处的小四瓣花
knot = [ribbon(curve((.5 + .010 * x, .010 * y), (.5 + .024 * x, .024 * y), (.5 + .045 * x, .045 * y)), petal(.0125)) for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1))]


def height(shapes, circles):
    """每条带按圆弧断面叠出高度，互相取高者"""
    out = np.zeros((M, M), np.uint8)
    im = Image.new("L", (M, M), 0)
    d = ImageDraw.Draw(im)
    for lv in range(14):
        q = np.linspace(1, .06, 14)[lv]
        v = int(255 * math.sqrt(max(0, 1 - q * q)) * .82 + 46)
        for cx, cy in [(a + k, b + j) for a, b in ((0, 0), (.5, .5)) for k in (-1, 0, 1) for j in (-1, 0, 1)]:
            for s in shapes:
                d.polygon([((cx + x) * M, (cy - y) * M) for x, y in s[lv]], fill=v)
            for x, y, r in circles:
                d.ellipse([(cx + x - r * q) * M, (cy - y - r * q) * M, (cx + x + r * q) * M, (cy - y + r * q) * M], fill=v)
    return np.asarray(im, float) / 255


flip = lambda s: [np.stack([-r[:, 0], r[:, 1]], 1) for r in s]
P = height(half + [flip(s) for s in half] + mid + knot, dots + [(-x, y, r) for x, y, r in dots] + [(.5, 0, .011)])
y, x = np.mgrid[0:M, 0:M] / M
edge = .25 + .225 * np.cos(2 * np.pi * y)
dist = np.minimum.reduce([np.abs((x - s * edge + .5) % 1 - .5) for s in (1, -1)]) / np.sqrt(1 + (.225 * 2 * np.pi * np.sin(2 * np.pi * y)) ** 2)
rope = np.sqrt(np.clip(1 - ((dist - .0125) / .0042) ** 2, 0, 1)) * .55       # 双股细绳走成首尾相接的叶形网
rope *= np.clip((np.minimum(np.hypot((x - .5), np.minimum(y, 1 - y)), np.hypot(np.minimum(x, 1 - x), y - .5)) - .052) / .01, 0, 1)


def blur(a, r):
    f = np.fft.fftfreq(a.shape[0])
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (f[:, None] ** 2 + f[None] ** 2))).real


down = lambda a: a.reshape(N, SS, N, SS).mean((1, 3))
R = down(np.maximum(P, rope))
cloud, wear = noise(N, 2.1, 1), noise(N, 1.6, 2)
glaze = blur(R, 2.6)                                          # 釉把刻花的棱角盖圆了
h = glaze * 8.5 * np.clip(1 + .10 * wear, .7, 1.2) + cloud * .55 + noise(N, 1.5, 24) * .05

gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
nz = 1 / np.sqrt(1 + gx ** 2 + gy ** 2)
nx, ny = -gx * nz, -gy * nz
light = np.array([-.50, -.58, .64])
dif = np.clip(nx * light[0] + ny * light[1] + nz * light[2], 0, None) / light[2]
half_v = np.array([-.30, -.36, .88])
shine = np.clip(nx * half_v[0] + ny * half_v[1] + nz * half_v[2], 0, 1) ** 90
pool = np.clip(blur(R, 11) - glaze * .95, 0, .4) / .4             # 釉积在花纹根部，颜色变深

col = np.array([240, 232, 216], float)[None, None] * (1 + cloud[..., None] * np.array([.006, .008, .012]))
col = col * (1 - .62 * pool[..., None]) + np.array([176, 178, 160]) * .62 * pool[..., None]
col *= (.70 + .30 * np.clip(dif, 0, 1.5))[..., None]
col += (shine * 15)[..., None] * np.array([1, .98, .93])
seams = np.abs(noise(N, 1.35, 5))                             # 釉面极细的开片
col -= (np.exp(-(seams / .018) ** 2) * np.clip(.5 + wear * .6, 0, 1))[..., None] * np.array([9, 12, 16])
Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(OUT / "stone.webp", quality=84, method=6)

# 树影：几枝橄榄叶，越靠外越虚；只存透明度，页面上用正片叠底
W, Hh = 900, 900
far, near = Image.new("L", (W, Hh), 0), Image.new("L", (W, Hh), 0)
r = np.random.default_rng(4)
for k, (sx, sy, ang, size) in enumerate([(-40, 120, 24, 1.1), (-60, 420, -4, 1.25), (180, -60, 62, 1.0), (520, -80, 78, .9), (-50, 760, -20, 1.15)]):
    d = ImageDraw.Draw(near if k % 2 else far)
    a, px, py = math.radians(ang), sx, sy
    for i in range(17):
        nx_, ny_ = px + math.cos(a) * 34 * size, py + math.sin(a) * 34 * size
        d.line([(px, py), (nx_, ny_)], fill=230, width=max(2, int(7 * size - i * .35)))
        for side in (-1, 1):
            b = a + side * (.75 + r.random() * .35)
            ln = (104 - i * 2.4) * size * (.8 + r.random() * .4)
            tip = (px + math.cos(b) * ln, py + math.sin(b) * ln)
            bend = (px + math.cos(b - side * .25) * ln * .55, py + math.sin(b - side * .25) * ln * .55)
            d.polygon(leaf((px, py), bend, tip, 10.5 * size), fill=235)
        a += r.normal(0, .06) + .012
        px, py = nx_, ny_
s = np.maximum(np.asarray(far.filter(ImageFilter.GaussianBlur(10)), float), np.asarray(near.filter(ImageFilter.GaussianBlur(5)), float) * .85)
yy, xx = np.mgrid[0:Hh, 0:W]
s *= np.clip(1.25 - np.hypot(xx / W, yy / Hh) * .95, 0, 1) * np.clip(np.minimum(W - xx, Hh - yy) / 160, 0, 1)
im = Image.merge("RGBA", [Image.new("L", (W, Hh), v) for v in (120, 92, 66)] + [Image.fromarray(np.clip(s, 0, 255).astype(np.uint8))])
im.save(OUT / "leaves.webp", quality=60, alpha_quality=80, method=6)
for f in ("stone", "leaves"):
    print(f, (OUT / f"{f}.webp").stat().st_size // 1024, "KB")
