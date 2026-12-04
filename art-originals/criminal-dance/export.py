"""Export the commissioned Criminal Dance illustrations at web sizes."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(r"C:\Users\Lenovo\.codex\generated_images\01a23e66-61c5-7ea1-9404-e79b2ea34742")
ORIGINALS = ROOT / "art-originals/criminal-dance"
CARDS = ROOT / "apps/web/public/assets/criminal-dance/cards"
HALL = ROOT / "apps/web/public/assets/hall"
CARDS.mkdir(parents=True, exist_ok=True)
HALL.mkdir(parents=True, exist_ok=True)

sources = {
    "first": "7b43d6ee", "culprit": "2e0174e0", "detective": "4b79aeff",
    "alibi": "7ce8af2d", "accomplice": "045a3ee5", "dog": "5d193fdc",
    "witness": "30ba2095", "normal": "666fa310", "info": "3851f281",
    "rumor": "68b095b2", "trade": "db39d683", "boy": "4e20a202",
}
for key, fragment in sources.items():
    path = next(SOURCE.glob(f"exec-{fragment}*.png"))
    raw = Image.open(path).convert("RGB")
    background = raw.getpixel((0, 0))
    difference = ImageChops.difference(raw, Image.new("RGB", raw.size, background)).convert("L")
    bounds = difference.point(lambda value: 255 if value > 28 else 0).getbbox()
    if bounds:
        x0, y0, x1, y1 = bounds
        margin = round(max(x1 - x0, y1 - y0) * .045)
        raw = raw.crop((max(0, x0-margin), max(0, y0-margin), min(raw.width, x1+margin), min(raw.height, y1+margin)))
    art = Image.new("RGB", (1024, 1024), background)
    fitted = raw.copy()
    fitted.thumbnail((930, 930), Image.Resampling.LANCZOS)
    art.paste(fitted, ((1024-fitted.width)//2, (1024-fitted.height)//2))
    art.save(ORIGINALS / f"{key}.png", optimize=True)
    art.resize((512, 512), Image.Resampling.LANCZOS).save(
        CARDS / f"{key}.webp", "WEBP", quality=80, method=6
    )

back = Image.new("RGB", (720, 1036), "#3A1426")
d = ImageDraw.Draw(back)
gold = "#D9B56A"
d.rounded_rectangle((24, 24, 695, 1011), radius=24, outline=gold, width=4)
d.rounded_rectangle((38, 38, 681, 997), radius=17, outline=gold, width=2)
d.polygon(((360, 212), (568, 518), (360, 824), (152, 518)), outline=gold, width=8)
d.polygon(((360, 268), (526, 518), (360, 768), (194, 518)), outline=gold, width=3)
d.ellipse((332, 490, 388, 546), outline=gold, width=5)
back.save(ORIGINALS / "back.png", optimize=True)
back.save(ROOT / "apps/web/public/assets/criminal-dance/back.webp", "WEBP", quality=80, method=6)

cover = Image.open(next(SOURCE.glob("exec-25a5ab33*.png"))).convert("RGB")
for name, size in (("hd-card", (720, 540)), ("hd-wide", (1120, 630))):
    ratio = size[0] / size[1]
    width, height = cover.size
    if width / height > ratio:
        crop_width = round(height * ratio)
        frame = cover.crop(((width-crop_width)//2, 0, (width+crop_width)//2, height))
    else:
        crop_height = round(width / ratio)
        frame = cover.crop((0, (height-crop_height)//2, width, (height+crop_height)//2))
    frame = frame.resize(size, Image.Resampling.LANCZOS)
    frame.save(ORIGINALS / f"{name}.png", optimize=True)
    frame.save(HALL / f"{name}.webp", "WEBP", quality=78, method=6)
