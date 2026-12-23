#!/usr/bin/env bash
# 重新渲染双胞胎的毛线桌面：bash scripts/tw-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy numpy pillow；四核约五分钟。成品写进 apps/web/public/assets/twins/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in band ball0 ball1 ball2 ball3 ball4 apple basket mittens tall-day tall-lamp wide-day wide-lamp; do "$py" "$here/scene.py" "$w" "$out/$w.png" 1 28; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/twins/stage"
