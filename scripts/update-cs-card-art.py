"""Regenerate the browser manifest from 512 card images (1024 originals live in art-originals/crime-scene-1024, not published)."""

import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
cards = root / "apps/web/public/assets/crime-scene/cards"
manifest = root / "apps/web/src/cs/card-art.json"
available = sorted(
    path.name.removesuffix("-512.webp")
    for path in cards.glob("*-512.webp")
)
manifest.write_text(json.dumps(available, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"{len(available)}/290 card illustrations are available")
