"""把渲染好的 PNG 转成网页用的图：python convert.py <临时目录>。灯光层转成带透明度的单独一层，网页叠上去改明暗。"""
import sys, os, numpy as np
from PIL import Image
d = sys.argv[1]; dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../apps/web/src/ek/props'); os.makedirs(dst, exist_ok=True)
for m in 'pw':
    Image.open(f'{d}/base-{m}.png').convert('RGB').save(f'{dst}/room-{m}.webp', quality=80, method=6)
    for l in ('lamp', 'alarm'):
        g = Image.open(f'{d}/{l}-{m}.png').convert('RGB'); g = g.resize((300, 600) if m == 'p' else (640, 400), Image.LANCZOS); a = np.asarray(g)
        top = a.max(-1).astype(np.uint16); rgb = np.minimum(255, a.astype(np.uint16) * 255 // np.maximum(top, 1)[..., None]).astype(np.uint8)
        al = np.clip((top.astype(np.int16) - 6) * 1.04, 0, 255).astype(np.uint8)
        Image.fromarray(np.dstack([rgb, al])).save(f'{dst}/{l}-{m}.webp', quality=80, alpha_quality=95, method=6)
for mood in ('alert', 'sleep'): Image.open(f'{d}/{mood}.png').resize((480, 480), Image.LANCZOS).save(f'{dst}/bombcat-{mood}.webp', quality=86, method=6)
