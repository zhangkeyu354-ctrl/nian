#!/usr/bin/env bash
# 重新渲染 UNO 霓虹派对桌：bash scripts/un-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约十分钟。成品写进 apps/web/src/un/props。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for m in p w; do "$py" "$here/scene.py" "$m" neon "$out/neon-$m.png" .5; done
for m in p w; do "$py" "$here/scene.py" "$m" base "$out/base-$m.png" 1; done
"$py" "$here/convert.py" "$out"
