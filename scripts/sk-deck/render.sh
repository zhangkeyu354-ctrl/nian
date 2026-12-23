#!/usr/bin/env bash
# 重新渲染骷髅王的幽灵船：bash scripts/sk-deck/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy。成品写进 apps/web/public/assets/skullking/deck。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in table-p table-w tentacle whale; do "$py" "$here/props.py" "$w" "$out/$w.png" 1; done
for l in base dawn; do "$py" "$here/scene.py" sky "$l" "$out/sky-$l.png" 1; done
for w in deck-p deck-w; do for l in base glow dawn; do "$py" "$here/scene.py" "$w" "$l" "$out/$w-$l.png" 1; done; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/skullking/deck"
