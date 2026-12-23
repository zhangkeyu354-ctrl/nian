#!/usr/bin/env bash
# 重新渲染犯罪现场的侦探室：bash scripts/cs-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow；四核约十分钟。成品写进 apps/web/public/assets/crime-scene/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in badge marker {tall,wide}-{lamp,moon,red,dawn}; do "$py" "$here/scene.py" "$w" "$out/$w.png" 0.85 32; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/crime-scene/stage"
