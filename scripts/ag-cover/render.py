"""农场主的大厅封面：官方修订版规则书首页的插图（Klemens Franz 画）放在米色底上，标题横版排在左边、竖着写，卡片排在天空上方。

  pip install pillow
  python3 scripts/ag-cover/render.py <NotoSerifSC[wght].ttf>
原图从 docs/agricola/资料与裁定.md 所列规则书第 1 页取出：pdfimages -png -f 1 -l 1 re.pdf
标题字是思源宋体最粗一档（OFL）：https://github.com/google/fonts/tree/main/ofl/notoserifsc
"""
import os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFont

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
art = Image.open(root + '/art-originals/agricola/cover.webp').convert('RGB')
fade = Image.open(root + '/art-originals/agricola/cover-mask.webp').convert('L')
CREAM, INK = (240, 229, 199), (74, 47, 22)

def solid(left):
    """原图四边都会淡出。这里只留上边的（left 时也留左边的），其余补实，画才能铺到边。"""
    ramp = Image.new('L', (1, art.height))
    for y in range(art.height): ramp.putpixel((0, y), max(0, min(255, (y - 175) * 5)))
    ramp = ramp.resize(art.size)
    if left:
        side = Image.new('L', (art.width, 1))
        for x in range(art.width): side.putpixel((x, 0), max(0, min(255, (x - 4) * 6)))
        ramp = ImageChops.multiply(ramp, side.resize(art.size))
    return ImageChops.lighter(fade, ramp)

def cover(name, size, scale, at, title, em, step, left=False):
    page = Image.new('RGB', size, CREAM)
    box = (round(art.width * scale), round(art.height * scale))
    page.paste(art.resize(box, Image.LANCZOS), at, solid(left).resize(box, Image.LANCZOS))
    font = ImageFont.truetype(sys.argv[1], em); font.set_variation_by_axes([900])
    draw = ImageDraw.Draw(page)
    for i, c in enumerate('农场主'): draw.text((title[0] + i * step[0], title[1] + i * step[1]), c, font=font, fill=INK)
    page.save(f'{root}/apps/web/public/assets/hall/ag-{name}.webp', quality=88, method=6)

cover('card', (720, 540), 0.98, (-26, -40), (318, -20), 112, (122, 0))
cover('wide', (1120, 630), 1.04, (300, -30), (76, 34), 168, (0, 176), True)
