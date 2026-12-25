"""渲染好的零件、钟心画、牌面转成网页用的 webp。用法：python convert.py 零件目录 钟心画目录 牌面目录"""
import sys, pathlib; from PIL import Image, ImageOps
part, art, card = map(pathlib.Path, sys.argv[1:4]); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/tt"; out.mkdir(parents=True, exist_ok=True)
def save(m, name, w, q=86, alpha=True): m = m.convert("RGBA" if alpha else "RGB"); m.resize((w, round(w * m.height / m.width)), Image.LANCZOS).save(out / f"{name}.webp", quality=q, method=6)
P = lambda n: Image.open(part / f"{n}.png").convert("RGBA")
for n, w in dict(dial=960, case=880, outer=800, sun=620, planet=170, well=520, hub=580, hoop1=520, hoop2=520, hoop3=520, bird=300, hand=110, second=110, bar=100).items(): save(P(n), n, w)
for n, w in {"orb-sun": 320, "orb-moon": 140, "orb-earth": 110}.items(): save(P(n), n, w)
# 六片时段都转到 12 点方向再裁：横 1.0、竖 0.48 个半径，网页里再转回去，省内存
for i in range(6):
    for k in ("tile", "back"):
        m = P(f"{k}{i}").rotate(60 * i, Image.BICUBIC); s = m.width / 2.16; c = m.crop([round((1.08 + x) * s) for x in (-.5, -.96, .5, -.48)]); save(ImageOps.flip(c) if k == "back" else c, f"{k}{i}", 400)   # 背面先倒过来，翻开以后才是正的
for f in art.glob("*.png"): save(Image.open(f), "art-" + f.stem, 560, 84, False)
for f in card.glob("*.png"): save(Image.open(f), f.stem, 240, 90)
print(len(list(out.glob("*.webp"))), "张", sum(f.stat().st_size for f in out.glob("*.webp")) // 1024, "KB")
