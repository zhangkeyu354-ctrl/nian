"""玩家板的石灰泥底纹（可无缝平铺）。周期噪声做高低起伏，再按左上来光算明暗。用法：python plaster.py <输出 webp>（需要 numpy、PIL）"""
import sys
import numpy as np
from PIL import Image
N = 384; rng = np.random.default_rng(7)
fy, fx = np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N, indexing="ij"); f = np.hypot(fx, fy); f[0, 0] = 1
def field(lo, hi, p):   # 只留 lo–hi 这段频率的噪声，天然首尾相接
    w = np.fft.fft2(rng.standard_normal((N, N))) * (f ** -p) * (1 - np.exp(-(f / lo) ** 2)) * np.exp(-(f / hi) ** 2)
    a = np.fft.ifft2(w).real; return a / a.std()
h = field(3, 60, 1.6) + .22 * field(20, 130, .6)                       # 抹刀留下的缓坡 + 细沙粒
slope = -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) - (np.roll(h, -1, 0) - np.roll(h, 1, 0)); slope /= slope.std()
pits = np.clip(-field(12, 70, .5) - 2.8, 0, 1)                        # 零星小气孔
tone = field(2, 7, 1.2)
L = np.clip(1 + .020 * -slope + .013 * tone - .22 * pits, 0, 1.06)
rgb = np.stack([L * 240, L ** 1.08 * 226, L ** 1.22 * 199], -1)
Image.fromarray(np.clip(rgb, 0, 255).astype("uint8")).save(sys.argv[1], quality=72, method=6)
