"""封面原图（art-originals/take-time/cover.webp，无损，1440×1080）裁成大厅方图、大厅横图、入口图和准备页横幅。用法：python scripts/take-time-art/cover.py"""
import pathlib
from PIL import Image
root = pathlib.Path(__file__).parents[2]; A = root / "apps/web/public/assets"; m = Image.open(root / "art-originals/take-time/cover.webp").convert("RGB")
CLOCK = (0, 116, 1440, 926)   # 16:9，刚好装下整面钟和书名
for to, box, size in (("hall/tt-card", (0, 0, 1440, 1080), (720, 540)), ("hall/tt-wide", CLOCK, (1120, 630)), ("tt/banner", CLOCK, (1200, 675)), ("tt/poster", (490, 60, 1440, 1010), (950, 950))):
    f = A / f"{to}.webp"; m.crop(box).resize(size, Image.LANCZOS).save(f, quality=90, method=6); print(f.name, f.stat().st_size // 1024, "KB")
