"""把渲染好的 PNG 转成网页用的图：python convert.py <临时目录>。
灯光层只留透明度（网页用它当遮罩，染成当前颜色）；灯管本身另存一张白芯，压在颜色上面。"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
d = sys.argv[1]; dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../apps/web/src/un/props'); os.makedirs(dst, exist_ok=True)
for m, (w, h) in (('p', (450, 900)), ('w', (960, 600))):
    Image.open(f'{d}/base-{m}.png').convert('RGB').save(f'{dst}/table-{m}.webp', quality=80, method=6)
    g = Image.open(f'{d}/neon-{m}.png').convert('L').resize((w, h), Image.LANCZOS)
    halo = np.asarray(g.filter(ImageFilter.GaussianBlur(w // 45))).astype(np.uint16); wide = np.asarray(g.filter(ImageFilter.GaussianBlur(w // 12))).astype(np.uint16); a = np.asarray(g).astype(np.uint16)
    tube = a > 215; al = np.clip(np.where(tube, a, a * 11 // 20) + halo * 2 // 5 + wide * 11 // 20, 0, 246).astype(np.uint8); al[al < 5] = 0
    white = np.full((h, w, 3), 255, np.uint8)
    Image.fromarray(np.dstack([white, al]), 'RGBA').save(f'{dst}/light-{m}.webp', quality=20, alpha_quality=90, method=6)
    core = np.asarray(g.filter(ImageFilter.GaussianBlur(1.2))).astype(np.int16); core = np.clip((core - 205) * 5, 0, 215).astype(np.uint8)
    Image.fromarray(np.dstack([white, core]), 'RGBA').save(f'{dst}/core-{m}.webp', quality=20, alpha_quality=60, method=6)
