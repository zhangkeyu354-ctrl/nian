"""从站长的封面画里裁两块给游戏里用：晚霞（结算页头）、空招牌（开场和开奖的横幅）。python3 cuts.py"""
from PIL import Image, ImageDraw
A, O = "art-originals/las-vegas", "apps/web/public/assets/lv/stage"
w = Image.open(f"{A}/cover-wide.png").convert("RGB"); w.crop((1270, 90, 2240, 738)).resize((970, 648)).save(f"{O}/sunset.webp", quality=84, method=6)
c = Image.open(f"{A}/cover-card.png").convert("RGB"); k = 4; m = Image.new("L", (c.width * k, c.height * k))
P = [(517, 90), (858, 199), (858, 377), (508, 500), (136, 379), (142, 212), (153, 201)]
ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in P], fill=255); c.putalpha(m.resize(c.size, Image.LANCZOS)); c.crop((132, 84, 864, 506)).save(f"{O}/board.webp", quality=88, method=6)
