#!/usr/bin/env bash
# 重新渲染马戏星探舞台：bash scripts/scout-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约六分钟。成品写进 apps/web/public/assets/scout。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
"$py" "$here/back.py" p "$out/bp.png" 1; "$py" "$here/back.py" w "$out/bw.png" 1
for w in curtain drape swag apron; do "$py" "$here/pieces.py" "$w" "$out/$w.png" 1; done
"$py" "$here/convert.py" "$out"
