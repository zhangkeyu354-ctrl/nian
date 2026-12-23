"""奥地利大饭店的大厅封面：站长给的画（art-originals/grand-hotel/cover.webp）裁成两张，标题排在左边绿底。

  pip install pillow
  python3 scripts/gh-cover/render.py <NotoSerifSC[wght].ttf>
标题字是思源宋体最粗一档（OFL）：https://github.com/google/fonts/tree/main/ofl/notoserifsc
"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
art = Image.open(root + '/art-originals/grand-hotel/cover.webp').convert('RGB')
CREAM, LINES = (252, 233, 191), ('奥地利', '大饭店')

def cover(name, size, box, pos, em, step):
    """box 是从原画裁的范围，超出上边的部分用原画顶边的绿色接上；pos、em、step 按成品像素算。"""
    x0, y0, x1, y1 = box
    page = Image.new('RGB', (x1 - x0, y1 - y0))
    if y0 < 0:
        # 顶边一行拉长再糊开，接缝看不出来；樱桃梗离顶边还有 12 像素，不会被拉进来
        page.paste(art.crop((x0, 0, x1, 4)).resize((4, 1), Image.BOX).resize((x1 - x0, -y0), Image.BICUBIC), (0, 0))
    page.paste(art.crop((x0, max(0, y0), x1, y1)), (0, max(0, -y0)))
    page = page.resize(size, Image.LANCZOS)
    font = ImageFont.truetype(sys.argv[1], em); font.set_variation_by_axes([900])
    draw = ImageDraw.Draw(page)
    for i, line in enumerate(LINES):
        draw.text((pos[0], pos[1] + i * step), line, font=font, fill=CREAM)
    page.save(f'{root}/apps/web/public/assets/hall/gh-{name}.webp', quality=88, method=6)

# 卡片右边裁掉一点托盘，标题和饭店之间才有空；左上角约 180×140 留给大厅的角标
cover('card', (720, 540), (166, -135, 1786, 1080), (24, 132), 74, 81)
cover('wide', (1120, 630), (0, 0, 1920, 1080), (44, 128), 122, 134)
