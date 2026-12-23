"""渲染图收成网页用的 WebP：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
def save(im, n, **k): im.save(f'{dst}/{n}.webp', method=6, **k); print(n, im.size, os.path.getsize(f'{dst}/{n}.webp'))
for n in ('p-day', 'p-night', 'w-day', 'w-night'): save(Image.open(f'{src}/{n}.png').convert('RGB'), n, quality=80)
fr = [Image.open(f'{src}/bull-{i}.png').convert('RGBA') for i in range(8)]; w, h = fr[0].size
o = Image.new('RGBA', (w * 8, h))
for i, f in enumerate(fr): o.paste(f, (i * w, 0))
save(o, 'bull', quality=82, alpha_quality=85); save(Image.open(f'{src}/pen.png').convert('RGBA'), 'pen', quality=88, alpha_quality=90)
