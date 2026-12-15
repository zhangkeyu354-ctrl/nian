#!/usr/bin/env bash
# Uses FontTools, Noto Sans CJK SC Bold under SIL OFL, Inkscape, and Pillow.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
python art-originals/undercover/party-cover.py
for kind in card wide; do
  inkscape "art-originals/undercover/party-$kind.svg" --export-filename="$work/$kind.png"
done
python - "$work" <<'PY'
from PIL import Image
from pathlib import Path
import sys
for kind in ("card", "wide"):
    src = Path(sys.argv[1]) / (kind + ".png")
    im = Image.open(src).convert("RGB")
    assert im.size == ((720, 540) if kind == "card" else (1120, 630))
    im.save("apps/web/public/assets/hall/uc-" + kind + ".webp", quality=89, method=6)
PY
