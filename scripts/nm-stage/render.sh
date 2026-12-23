#!/usr/bin/env bash
# 重新渲染牛头王牧场谷仓：bash scripts/nm-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约八分钟。成品写进 apps/web/public/assets/six-nimmt/barn。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
"$py" "$here/bull.py" "$out" 420; "$py" "$here/pen.py" "$out/pen.png"
for m in p w; do for t in day night; do "$py" "$here/scene.py" "$m" "$t" "$out/$m-$t.png" 1; done; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/six-nimmt/barn"
