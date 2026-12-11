"""Convert an inspected image and rebuild the current batch preview."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "apps/web/public/assets/twins"
CATALOG = ROOT / "packages/twins/data/images.zh.json"


def process(image_id: str, source: Path) -> None:
    plan = {}
    for line in (ROOT / "docs/twins/新增300_物体清单.md").read_text(encoding="utf-8").splitlines():
        if line.startswith("| tw"):
            ident, name, category, emoji = [part.strip() for part in line.split("|")[1:-1]]
            plan[ident] = dict(id=ident, name=name, emoji=emoji, cat=category, art=True)
    entry = plan[image_id]
    target = ASSETS / f"{image_id}.webp"
    contents = CATALOG.read_text(encoding="utf-8")
    entries = json.loads(contents)
    if any(row["id"] == image_id for row in entries):
        raise ValueError(f"Duplicate catalog ID: {image_id}")
    if image_id != f"tw{len(entries) + 1:03d}":
        raise ValueError(f"Out of order: {image_id}")
    if not target.exists():
        with Image.open(source) as image:
            image = ImageOps.fit(image.convert("RGB"), (480, 480), method=Image.Resampling.LANCZOS)
            image.save(target, quality=80, method=6)
    CATALOG.write_text(contents.rstrip()[:-1].rstrip() + ",\n" + json.dumps(entry, ensure_ascii=False, indent=0) + "\n]\n", encoding="utf-8")
    entries.append(entry)
    first = 201 + ((int(image_id[2:]) - 201) // 100) * 100
    rows = [row for row in entries if first <= int(row["id"][2:]) <= first + 99]
    sheet = Image.new("RGB", (1600, ((len(rows) + 9) // 10) * 190), "#F6F1E8")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 17)
    for index, row in enumerate(rows):
        x, y = (index % 10) * 160, (index // 10) * 190
        with Image.open(ASSETS / f"{row['id']}.webp") as image:
            sheet.paste(image.resize((150, 150), Image.Resampling.LANCZOS), (x + 5, y))
        draw.text((x + 80, y + 155), f"{row['id']} {row['name']}", fill="#29241f", font=font, anchor="mt")
    preview = ROOT / f"docs/twins/新增预览_tw{first}-{rows[-1]['id'][2:]}.png"
    sheet.save(preview)
    for previous in preview.parent.glob(f"新增预览_tw{first}-*.png"):
        if previous != preview:
            previous.unlink()
    print(f"{image_id}: {target.stat().st_size} bytes; preview: {preview.relative_to(ROOT)}")


if __name__ == "__main__":
    process(sys.argv[1], Path(sys.argv[2]))
