"""把 scene.py 的渲染图做成网页用图：python convert.py <渲染目录> <输出目录>"""
import sys, numpy as np; from pathlib import Path; from PIL import Image
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
for shape in ('tall', 'wide'):
    for mood, dark, lit in (('day', '#1c4d3c', '#458a68'), ('dusk', '#263b40', '#96713f')):
        a = np.asarray(Image.open(src / f'light-{shape}-{mood}.png').convert('RGB')).astype(np.float32).mean(2)
        m = np.clip((a - np.percentile(a, 2)) / (np.percentile(a, 98) - np.percentile(a, 2)), 0, 1.05)[..., None]
        h, w = a.shape; y, x = np.mgrid[0:h, 0:w]; vig = 1.1 - .34 * (((x / w - .42) / .75) ** 2 + ((y / h - .4) / .8) ** 2)[..., None]
        Image.fromarray(np.clip((rgb(dark) * (1 - m) + rgb(lit) * m) * vig, 0, 255).astype(np.uint8)).save(out / f'{mood}-{shape}.webp', quality=78, method=6)
    Image.open(src / f'light-{shape}-night.png').convert('RGB').save(out / f'night-{shape}.webp', quality=80, method=6)
# 牌架一层：靠背压到 84%，托牌的横条占 16%
r = Image.open(src / 'rack-day.png').convert('RGB'); W = r.width
t = Image.new('RGB', (W, 160)); t.paste(r.crop((0, 0, W, 126)).resize((W, 134)), (0, 0)); t.paste(r.crop((0, 129, W, 160)).resize((W, 26)), (0, 134))
a = np.asarray(t).astype(np.float32); y = np.arange(160)[:, None, None]
a[:134] *= .52 + .34 * (y[:134] / 134)            # 靠背往上越来越暗，牌才显得立着
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out / 'rack.webp', quality=74, method=6)
Image.fromarray(np.clip(np.asarray(r.crop((0, 0, W, 120))).astype(np.float32) * .42, 0, 255).astype(np.uint8)).save(out / 'wood.webp', quality=70, method=6)
for n, w in (('pouch', 260), ('tea', 420)):
    i = Image.open(src / f'{n}-day.png'); i.resize((w, i.height * w // i.width), Image.LANCZOS).save(out / f'{n}.webp', quality=82, method=6)
# 绒布纹：能无缝平铺的细绒
s = 180; g = np.random.default_rng(5); fr = np.hypot(np.fft.fftfreq(s)[:, None] * s, np.fft.fftfreq(s)[None] * s)
def band(lo, hi): q = np.real(np.fft.ifft2(np.fft.fft2(g.standard_normal((s, s))) * np.exp(-((fr - (lo + hi) / 2) / ((hi - lo) / 2)) ** 2))); return q / q.std()
v = band(40, 100) * 15 + band(6, 20) * 6; im = np.zeros((s, s, 4), np.uint8); im[..., :3] = np.where(v[..., None] > 0, 255, 0); im[..., 3] = np.clip(np.abs(v) * .8, 0, 60)
Image.fromarray(im).save(out / 'felt.webp', quality=40, alpha_quality=45, method=6)
print({p.name: p.stat().st_size for p in sorted(out.iterdir())})
