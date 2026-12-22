#!/usr/bin/env bash
# 重新渲染情书夜书房：bash scripts/ll-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约六分钟。成品写进 apps/web/src/ll/props。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
"$py" "$here/seal.py" "$out/seal.png" 384
for m in p w; do for l in base glow; do "$py" "$here/scene.py" "$m" "$l" "$out/$l-$m.png" 1; done; done
"$py" "$here/convert.py" "$out"
