"""把 engrave.py、props.py、paper.py 的原图压成网页用的 webp。用法：python assets.py 肖像目录 道具目录 纸张目录"""
import pathlib, sys
from PIL import Image
art, props, paper = map(pathlib.Path, sys.argv[1:4]); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/pq"; out.mkdir(parents=True, exist_ok=True)
for a in ("dog", "cat", "bird"):
    for h in ("red", "blue", "yellow"):
        im = Image.open(art / f"{a}-{h}.png"); im.resize((480, 600), Image.LANCZOS).save(out / f"{a}-{h}.webp", quality=82, method=6); im.resize((216, 270), Image.LANCZOS).save(out / f"{a}-{h}-s.webp", quality=80, method=6)
Image.open(props / "frame.png").resize((450, 450), Image.LANCZOS).save(out / "frame.webp", quality=88, method=6)
Image.open(props / "rosette.png").resize((200, 200), Image.LANCZOS).save(out / "rosette.webp", quality=86, method=6)
Image.open(paper / "wall.png").save(out / "wall.webp", quality=72, method=6); Image.open(paper / "back.png").save(out / "back.webp", quality=80, method=6)
for f in sorted(out.glob("*.webp")): print(f.name, f.stat().st_size // 1024, "KB")
