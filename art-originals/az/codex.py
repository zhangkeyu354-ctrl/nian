"""Codex 交付的封面、版本插画、结算背景（codex/ 下的原图）缩成网站用的尺寸；结算背景只取上下两条装饰，中间的底色抠掉，露出米白桌面。用法：python3 art-originals/az/codex.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
PUB = HERE.parents[1] / "apps/web/public/assets"


def put(name: str, to: str, size: tuple[int, int]) -> None:
    out = PUB / to
    Image.open(HERE / "codex" / f"{name}.webp").convert("RGB").resize(size, Image.LANCZOS).save(out, quality=86, method=6)
    print(out.name, size, out.stat().st_size // 1024, "KB")


# 每张背景里装饰带的上下边界（占高度的比例），和抠底色时从哪里开始灌
CUT = {"base": (.235, .81), "pavilion": (.196, .785), "duel": (.222, .77), "sintra": (.229, .79), "garden": (.176, .82)}


def strips(ed: str) -> None:
    im = Image.open(HERE / "codex" / f"az-end-{ed}.webp").convert("RGB")
    w, h = im.size
    flood = im.copy()
    for seed in [(w // 2, h // 2)] + ([(w // 2, int(h * .19))] if ed == "sintra" else []):
        ImageDraw.floodfill(flood, seed, (255, 0, 255), thresh=22 if ed == "sintra" else 46)
    keep = Image.new("L", (w, h), 255)
    keep.putdata([0 if p == (255, 0, 255) else 255 for p in zip(*[c.tobytes() for c in flood.split()])])
    keep = keep.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4))     # 收一圈，去掉底色的边
    top, low = (round(h * v) for v in CUT[ed])
    for part, box in (("top", (0, 0, w, top)), ("low", (0, low, w, h))):
        out = Image.merge("RGBA", [*im.crop(box).split(), keep.crop(box)])
        out = out.resize((1080, round(out.height * .75)), Image.LANCZOS)
        out.save(PUB / f"az/end-{ed}-{part}.webp", quality=84, method=6)
        print(ed, part, out.size, (PUB / f"az/end-{ed}-{part}.webp").stat().st_size // 1024, "KB")


put("az-card", "hall/az-card.webp", (720, 540))
put("az-wide", "hall/az-wide.webp", (1120, 630))
for ed in ("base", "pavilion", "duel", "sintra", "garden"):
    put(f"az-ed-{ed}", f"az/ed-{ed}.webp", (1200, 675))
    strips(ed)
