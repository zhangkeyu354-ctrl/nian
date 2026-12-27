"""毛毡的无缝贴图，灰度，颜色由 CSS 用 hard-light 叠上去：短纤维朝各个方向乱铺，再加一点起球。用法：python felt.py"""
import numpy as np, pathlib
from PIL import Image
R = np.random.default_rng(7); N = 840; f = np.fft.fftfreq(N); X, Y = np.meshgrid(f, f)
def fibre(angle, long, thin):  # 在频域里拉长的噪声，天生首尾相接
    u = X * np.cos(angle) + Y * np.sin(angle); v = -X * np.sin(angle) + Y * np.cos(angle); g = np.exp(-(u * long) ** 2 - (v * thin) ** 2); x = np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * g).real; return x / x.std()
y = sum(np.maximum(0, fibre(a, 11, 1.5)) ** 1.2 for a in np.linspace(0, np.pi, 11, endpoint=False)); y = (y - y.mean()) / y.std(); pile = fibre(0, 1.1, 1.1); cloud = fibre(0, 90, 90)
im = np.clip(128 + 4.2 * np.clip(y, -2.5, 2.8) + 3.2 * pile + 2.6 * cloud, 0, 255).astype("uint8")
out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/dy"; out.mkdir(parents=True, exist_ok=True); Image.fromarray(im).convert("RGB").save(out / "felt.webp", quality=74, method=6); print((out / "felt.webp").stat().st_size // 1024, "KB")
