"""把 Codex 画的原图（分支 codex/bw-art-options 的 docs/bw/整套美术）裁成网页用的图。用法：python3 scripts/bw-art/pack.py 原图目录 [文件名开头]"""
import sys
from pathlib import Path
from PIL import Image

src, want = Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else ""
out = Path(__file__).resolve().parents[2] / "apps/web/public/assets/bw"
SIZE = {"gang": (520, 520), "role": (480, 560), "target": (1080, 768), "wad": (260, 176), "back": (360, 420), "threat": (360, 420), "stage": (0, 0)}
for p in sorted(src.glob("*.png")):
    if not p.stem.startswith(want): continue
    kind = p.stem.split("-")[0]; w, h = SIZE[kind]; im = Image.open(p)
    if kind == "stage":  # 灰阶布景，网页叠色
        w, h = (900, 1154) if "phone" in p.stem else (1600, 900)
    if kind in ("stage", "role", "back", "threat"):  # 整张铺满，按比例从中间裁
        im = im.convert("RGB"); k = max(w / im.width, h / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); x, y = (im.width - w) // 2, (im.height - h) // 2; im = im.crop((x, y, x + w, y + h))
    else:
        im = im.convert("RGBA")
        if kind != "gang": im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox())
        im.thumbnail((w, h) if kind == "gang" else (w * 96 // 100, h * 94 // 100), Image.LANCZOS); box = Image.new("RGBA", (w, h)); box.paste(im, ((w - im.width) // 2, h - im.height if kind == "gang" else (h - im.height) * 3 // 4)); im = box
    im.save(out / (p.stem + ".webp"), quality=70 if kind == "stage" else 84, method=6, alpha_quality=90); print(p.stem, (out / (p.stem + ".webp")).stat().st_size)
