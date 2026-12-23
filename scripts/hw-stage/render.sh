#!/usr/bin/env bash
# 重新渲染画物语的纸雕灯：bash scripts/hw-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy shapely；四核约八分钟。成品写进 apps/web/public/assets/hua-wu-yu/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in moon star cloud whale balloon back tall-night tall-hush tall-gold wide-night wide-hush wide-gold; do "$py" "$here/scene.py" "$w" "$out/$w.png" 1 26; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/hua-wu-yu/stage"
