"""把渲染好的 PNG 转成网页用的图：python convert.py <临时目录>。烛光层转成带透明度的暖光，网页直接叠上去改明暗。"""
import sys, os, numpy as np
from PIL import Image
d = sys.argv[1]; dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../apps/web/src/ll/props')
for m in 'pw':
    Image.open(f'{d}/base-{m}.png').convert('RGB').save(f'{dst}/study-{m}.webp', quality=80, method=6)
    g = Image.open(f'{d}/glow-{m}.png').convert('RGB'); g = g.resize((g.width // 3, g.height // 3), Image.LANCZOS); a = np.asarray(g).astype(np.uint8)
    top = a.max(-1).astype(np.uint16); rgb = np.minimum(255, a.astype(np.uint16) * 255 // np.maximum(top, 1)[..., None]).astype(np.uint8)
    al = np.clip((top.astype(np.int16) - 6) * 1.04, 0, 255).astype(np.uint8)
    Image.fromarray(np.dstack([rgb, al]), 'RGBA').save(f'{dst}/glow-{m}.webp', quality=60, alpha_quality=45, method=6)
Image.open(f'{d}/seal.png').resize((192, 192), Image.LANCZOS).save(f'{dst}/seal.webp', quality=86, method=6)
