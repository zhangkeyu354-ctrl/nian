# 生成璀璨宝石 / 对决的桌面：墨绿皮革（可无缝平铺）和银行托盘用的深色红木，全部程序绘制，无外来素材。
# 用法：python3 scripts/gen-gm-table.py  → apps/web/public/assets/gm/table-*.webp
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "apps/web/public/assets/gm"
rng = np.random.default_rng(7)


def periodic(s, lo, hi, ax=1.0, ay=1.0):
    """频带噪声：在频域里取一圈频率，结果天然首尾相接。"""
    f = np.fft.fft2(rng.standard_normal((s, s)))
    fy = np.fft.fftfreq(s)[:, None] * s * ay
    fx = np.fft.fftfreq(s)[None, :] * s * ax
    r = np.hypot(fx, fy)
    out = np.real(np.fft.ifft2(f * np.exp(-((r - (lo + hi) / 2) / ((hi - lo) / 2)) ** 2)))
    return out / out.std()


def relight(h, k):
    """把高度图当浮雕，从左上打光。"""
    dx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    return -(dx + dy) * k


def leather(s=512):
    # 皮纹：一堆小颗粒之间的细沟（最近点与次近点的距离差）
    n = 1500
    p = rng.random((n, 2)) * s
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    d1 = np.full((s, s), 1e9, np.float32)
    d2 = d1.copy()
    for px, py in p:
        dx = np.abs(x - px); dx = np.minimum(dx, s - dx)
        dy = np.abs(y - py); dy = np.minimum(dy, s - dy)
        d = dx * dx + dy * dy
        m = d < d1
        d2 = np.where(m, d1, np.minimum(d2, d))
        d1 = np.where(m, d, d1)
    groove = np.clip((np.sqrt(d2) - np.sqrt(d1)) / 3.2, 0, 1) ** 0.6
    h = groove * 1.0 + periodic(s, 40, 90) * 0.10
    lum = relight(h, 7.0) + (groove - 0.8) * 9 + periodic(s, 2, 6) * 1.6
    base = np.array([20, 41, 45], np.float32)
    img = base + lum[..., None] * np.array([0.82, 1.0, 1.0], np.float32)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


def mahogany(s=512):
    y, _ = np.mgrid[0:s, 0:s].astype(np.float32) / s
    warp = periodic(s, 0.5, 3, 1.0, 1.0) * 0.012
    rings = np.sin((y + warp) * 2 * np.pi * 9) * 0.5 + np.sin((y + warp * 1.7) * 2 * np.pi * 23) * 0.3
    fiber = periodic(s, 60, 150, 9.0, 1.0)
    pore = np.clip(periodic(s, 90, 200, 5.0, 1.0) - 1.3, 0, 2)
    t = np.clip(0.45 + rings * 0.16 + fiber * 0.07 - pore * 0.12, 0, 1)[..., None]
    a, b = np.array([34, 17, 12], np.float32), np.array([96, 52, 32], np.float32)
    return Image.fromarray(np.clip(a + (b - a) * t, 0, 255).astype(np.uint8))


leather().save(OUT / "table-leather.webp", quality=72, method=6)
mahogany().save(OUT / "table-wood.webp", quality=74, method=6)
for f in ("table-leather", "table-wood"):
    print(f, (OUT / f"{f}.webp").stat().st_size)
