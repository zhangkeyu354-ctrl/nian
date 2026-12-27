"""毛毡桌布的无缝贴图：短纤维朝各个方向乱铺，再加一点起球。用法：python felt.py"""
import numpy as np, pathlib
from PIL import Image
R = np.random.default_rng(7); N = 840; f = np.fft.fftfreq(N); X, Y = np.meshgrid(f, f)
def fibre(angle, long, thin):  # 在频域里拉长的噪声，天生首尾相接
    u = X * np.cos(angle) + Y * np.sin(angle); v = -X * np.sin(angle) + Y * np.cos(angle); g = np.exp(-(u * long) ** 2 - (v * thin) ** 2); x = np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * g).real; return x / x.std()
y = sum(np.maximum(0, fibre(a, 26, 3.2)) ** 1.5 for a in np.linspace(0, np.pi, 9, endpoint=False)); y = (y - y.mean()) / y.std() * .75 + fibre(0, 60, 60) * .5 + fibre(0, 3, 3) * .28
lum = 1 + .085 * np.clip(y, -3, 3.4); im = np.clip(np.array([48, 62, 132])[None, None] * lum[..., None] + np.maximum(0, y - 1.6)[..., None] * 7, 0, 255).astype("uint8")
out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/dy"; out.mkdir(parents=True, exist_ok=True); Image.fromarray(im).save(out / "felt.webp", quality=68, method=6); print((out / "felt.webp").stat().st_size // 1024, "KB")
