"""渲染好的 PNG 转成网页用的图：python convert.py <临时目录> <输出目录>。灯火层转成带透明度的暖光。"""
import sys, os, numpy as np
from PIL import Image
d, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
save = lambda im, n, q=78, **k: im.save(f'{dst}/{n}.webp', quality=q, method=6, **k)
for m in 'pw':
    for a, b in (('base', 'n'), ('dawn', 'd')): save(Image.open(f'{d}/deck-{m}-{a}.png').convert('RGBA'), f'deck-{m}-{b}', 76, alpha_quality=80)
    g = Image.open(f'{d}/deck-{m}-glow.png').convert('RGB'); g = g.resize((g.width // 3, g.height // 3), Image.LANCZOS); a = np.asarray(g)
    top = a.max(-1).astype(np.uint16); rgb = np.minimum(255, a.astype(np.uint16) * 255 // np.maximum(top, 1)[..., None]).astype(np.uint8)
    save(Image.fromarray(np.dstack([rgb, np.clip(top.astype(np.int16) - 5, 0, 255).astype(np.uint8)]), 'RGBA'), f'glow-{m}', 60, alpha_quality=45)
    save(Image.open(f'{d}/table-{m}.png').convert('RGBA'), f'table-{m}', 80)
for a, b in (('base', 'n'), ('dawn', 'd')): save(Image.open(f'{d}/sky-{a}.png').convert('RGB'), f'sky-{b}', 76)
for n in ('tentacle', 'whale'): save(Image.open(f'{d}/{n}.png').convert('RGBA'), n, 82)
