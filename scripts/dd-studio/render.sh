#!/usr/bin/env bash
# 重新渲染秒懂的画室：bash scripts/dd-studio/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约五分钟。成品写进 apps/web/public/assets/doodle-dash/studio。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in board back pens eraser trophy die-blank die-stop room-tall-day room-tall-lamp room-wide-day room-wide-lamp; do "$py" "$here/studio.py" "$w" "$out/$w.png" 1 40; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/doodle-dash/studio"
