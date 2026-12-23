"""两款出包魔法师的大厅封面：站长给的画（art-originals/abraca），裁切、加标题、压缩。

  pip install pillow numpy
  python3 scripts/ab-cover/render.py <SmileySans-Oblique.ttf>（得意黑，OFL）
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
INK, CREAM, YEL = (29, 33, 73), (255, 240, 210), (249, 189, 49)
# 画布宽高、原画缩放、原画左上角放哪、标题（字，x，基线 y，字号，颜色）
JOBS = {
    'ab-card': (720, 540, .43, (-76, 76), [('出包', 26, 166, 158, INK), ('魔法师', 24, 262, 88, INK)]),
    'ab-wide': (1120, 630, .5834, (72, 0), [('出包', 44, 262, 214, INK), ('魔法师', 42, 408, 134, INK)]),
    'aw-card': (720, 540, .5, (-160, 0), [('我', 24, 176, 152, CREAM), ('是', 24, 326, 152, CREAM), ('谁', 24, 476, 152, CREAM)]),
    'aw-wide': (1120, 630, .5834, (70, 0), [('出包魔法师', 50, 214, 70, YEL), ('我是谁', 36, 396, 166, CREAM)]),
}
for name, (w, h, k, at, words) in JOBS.items():
    art = Image.open(f'{root}/art-originals/abraca/{name[:2]}.webp').convert('RGB')
    px = np.array(art); ground = tuple(int(x) for x in np.median(px[:, :200].reshape(-1, 3), axis=0))
    # 眉毛和一只眼珠是纯黑，和别处的墨蓝不是一个颜色，统一成墨蓝
    dark = (px.max(axis=2) < 48)[..., None]; art = Image.fromarray(np.where(dark, np.array((26, 30, 66), np.uint8), px))
    out = Image.new('RGB', (w, h), ground); out.paste(art.resize((round(art.width * k), round(art.height * k)), Image.LANCZOS), at); pen = ImageDraw.Draw(out)
    for text, x, y, size, color in words: pen.text((x, y), text, font=ImageFont.truetype(sys.argv[1], size), fill=color, anchor='ls')
    out.save(f'{root}/apps/web/public/assets/hall/{name}.webp', quality=90, method=6)
    print(name, ground)
