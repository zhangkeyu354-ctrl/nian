"""买单的布景：桌布、木纹、垫子纸、六家店的花砖。全部程序画，python scripts/build-lc-room.py 重新生成。"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "apps/web/public/assets/lc")
rng = np.random.default_rng(7)
INK = (43, 21, 16)


def noise(w, h, sx, sy):
    """四边能接上的柔和噪点，-1..1"""
    n = rng.standard_normal((h, w))
    fy, fx = np.fft.fftfreq(h)[:, None] * sy, np.fft.fftfreq(w)[None, :] * sx
    r = np.fft.ifft2(np.fft.fft2(n) * np.exp(-(fx ** 2 + fy ** 2) * 12)).real
    return np.clip(r / (r.std() * 2.4), -1, 1)


def save(a, name, q=82):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype("uint8"))
    im.convert("RGB").save(os.path.join(OUT, name), quality=q, method=6)


# 桌布：灰度底，颜色由网页乘上去。两向条纹叠出格子，再加布纹
S = 256
y, x = np.mgrid[0:S, 0:S]
bx, by = (x // 32) % 2, (y // 32) % 2
g = 206 + 17 * bx + 17 * by
g = g + 5 * ((x % 4 < 2) ^ (y % 4 < 2)) + noise(S, S, 2, 14) * 5 + noise(S, S, 14, 2) * 5 + noise(S, S, 60, 60) * 7
edge = np.minimum(x % 32, 31 - x % 32)
edge2 = np.minimum(y % 32, 31 - y % 32)
g = g - 5 * (edge < 1) - 5 * (edge2 < 1)
save(np.repeat(g[..., None], 3, 2), "cloth.webp")

# 木桌：横向木板
W, H = 512, 192
base = np.array([150, 88, 48.0])
a = np.zeros((H, W, 3))
for k in range(3):
    t = np.roll(noise(W, 64, 160, 5), int(rng.integers(W)), 1) * 20 + np.roll(noise(W, 64, 240, 2), 90 * k, 1) * 11 + noise(W, 64, 200, 40) * 9
    p = base * (1 + (k - 1) * 0.05) + t[..., None] * np.array([1, 0.82, 0.6])
    p[0:2] = p[0:2] * 1.18
    p[-3:] = np.array([64, 32, 18])
    a[k * 64:(k + 1) * 64] = p
save(a, "wood.webp")

# 垫子：奶油色粗纸
m = np.array([246, 234, 208.0])[None, None] + (noise(S, S, 5, 5) * 4 + noise(S, S, 50, 50) * 5 + noise(S, S, 30, 2) * 3)[..., None]
save(m, "mat.webp")

# 花砖：四倍大小画，缩回来边就圆滑
THEMES = [
    ((250, 238, 214), (200, 62, 44), (240, 176, 62), (44, 92, 120)),
    ((248, 240, 214), (98, 122, 44), (232, 160, 60), (150, 62, 38)),
    ((244, 242, 232), (42, 100, 160), (245, 196, 84), (32, 62, 110)),
    ((252, 240, 208), (222, 150, 34), (70, 118, 92), (176, 70, 34)),
    ((248, 236, 226), (130, 70, 142), (236, 170, 80), (70, 50, 104)),
    ((242, 240, 222), (30, 124, 112), (238, 130, 84), (24, 78, 84)),
]
N = 384


def poly(d, pts, fill, w=9):
    d.polygon(pts, fill=fill)
    d.line(pts + [pts[0], pts[1]], fill=INK, width=w, joint="curve")


for i, (bg, c1, c2, c3) in enumerate(THEMES):
    im = Image.new("RGB", (N, N), bg)
    d = ImageDraw.Draw(im)
    c = N / 2
    # 四角四分之一圆，拼起来是整圆
    for cx in (0, N):
        for cy in (0, N):
            for r, col in ((122, c1), (82, bg), (52, c2)):
                d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col, outline=INK, width=8)
    # 中间八瓣花
    for k in range(8):
        t = k * np.pi / 4
        R, w = (150, 0.30) if k % 2 == 0 else (104, 0.30)
        pts = []
        for s in np.linspace(0, 1, 26):
            rr, off = R * s, np.sin(s * np.pi) ** 0.8 * R * w
            pts.append((c + np.cos(t) * rr - np.sin(t) * off, c + np.sin(t) * rr + np.cos(t) * off))
        for s in np.linspace(1, 0, 26):
            rr, off = R * s, -np.sin(s * np.pi) ** 0.8 * R * w
            pts.append((c + np.cos(t) * rr - np.sin(t) * off, c + np.sin(t) * rr + np.cos(t) * off))
        poly(d, [(float(px), float(py)) for px, py in pts], c3 if k % 2 == 0 else c1, 7)
    d.ellipse((c - 34, c - 34, c + 34, c + 34), fill=c2, outline=INK, width=8)
    a = np.asarray(im.resize((128, 128), Image.LANCZOS)).astype(float)
    # 釉面：左上亮、右下暗，砖缝
    yy, xx = np.mgrid[0:128, 0:128] / 127
    a = a * (1.05 - 0.13 * (xx + yy) / 2)[..., None] + noise(128, 128, 20, 20)[..., None] * 4
    a[:2] = a[-2:] = (112, 84, 66)
    a[:, :2] = a[:, -2:] = (112, 84, 66)
    save(a, f"tile{i}.webp", 84)
print([(f, os.path.getsize(os.path.join(OUT, f))) for f in ["cloth.webp", "wood.webp", "mat.webp"] + [f"tile{i}.webp" for i in range(6)]])
