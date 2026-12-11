"""一次接入一批图：python docs/twins/process-batch.py tw260=C:/path/a.png tw261=C:/path/b.png ...
每张裁方、缩 480x480、存 webp、按顺序追加进 images.zh.json；最后只拼一张本批小预览 docs/twins/_本批预览.png。"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "apps/web/public/assets/twins"
CATALOG = ROOT / "packages/twins/data/images.zh.json"
PLAN_FILE = ROOT / "docs/twins/新增300_物体清单.md"


def load_plan():
    plan = {}
    for line in PLAN_FILE.read_text(encoding="utf-8").splitlines():
        if line.startswith("| tw"):
            ident, name, category, emoji = [p.strip() for p in line.split("|")[1:-1]]
            plan[ident] = dict(id=ident, name=name, emoji=emoji, cat=category, art=True)
    return plan


def main(pairs):
    plan = load_plan()
    entries = json.loads(CATALOG.read_text(encoding="utf-8"))
    done = []
    for pair in pairs:
        image_id, source = pair.split("=", 1)
        if any(row["id"] == image_id for row in entries):
            # 已接入：只重做图片（用于重生成替换）
            pass
        elif image_id != f"tw{len(entries) + 1:03d}":
            raise SystemExit(f"顺序不对：{image_id}，下一个应为 tw{len(entries) + 1:03d}")
        else:
            entries.append(plan[image_id])
        with Image.open(source) as image:
            image = ImageOps.fit(image.convert("RGB"), (480, 480), method=Image.Resampling.LANCZOS)
            image.save(ASSETS / f"{image_id}.webp", quality=80, method=6)
        done.append(image_id)
    CATALOG.write_text(
        json.dumps(entries, ensure_ascii=False, indent=0) + "\n", encoding="utf-8"
    )
    sheet = Image.new("RGB", (5 * 200, ((len(done) + 4) // 5) * 230), "#F6F1E8")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 18)
    names = {e["id"]: e["name"] for e in entries}
    for i, image_id in enumerate(done):
        x, y = (i % 5) * 200, (i // 5) * 230
        with Image.open(ASSETS / f"{image_id}.webp") as im:
            sheet.paste(im.resize((190, 190)), (x + 5, y + 5))
        draw.text((x + 100, y + 200), f"{image_id} {names[image_id]}", fill="#29241f", font=font, anchor="mt")
    sheet.save(ROOT / "docs/twins/_本批预览.png")
    print(f"接入 {len(done)} 张：{done[0]}–{done[-1]}；目录共 {len(entries)} 条；预览 docs/twins/_本批预览.png")


if __name__ == "__main__":
    main(sys.argv[1:])
