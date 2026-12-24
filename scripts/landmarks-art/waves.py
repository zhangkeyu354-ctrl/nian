"""海面上慢慢漂的碎浪，四边能无缝接上：python3 scripts/landmarks-art/waves.py apps/web/public/assets/ld/waves.webp"""
import sys, numpy as np
from PIL import Image
N = 768; rnd = np.random.default_rng(11); y, x = np.mgrid[0:N, 0:N].astype("float32"); a = np.zeros((N, N), "float32")
wrap = lambda d: (d + N / 2) % N - N / 2
for _ in range(46):
    cx, cy, w, t, k = rnd.uniform(0, N), rnd.uniform(0, N), rnd.uniform(26, 78), rnd.uniform(2.2, 4.6), rnd.uniform(.35, 1)
    dx, dy = wrap(x - cx), wrap(y - cy); u = dx / w; body = np.clip(1 - u * u, 0, 1)
    # 中间厚两头尖，微微拱起
    a = np.maximum(a, k * np.clip((body * t - np.abs(dy + body * w * .13)) / 1.6 + .5, 0, 1) * (body > 0))
Image.fromarray(np.dstack([np.full((N, N), v, "uint8") for v in (226, 250, 248)] + [(a * 255).astype("uint8")])).save(sys.argv[1], quality=80, method=6)
