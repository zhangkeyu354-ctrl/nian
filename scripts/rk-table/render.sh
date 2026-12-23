#!/usr/bin/env bash
# 重新渲染拉密窗边牌桌：bash scripts/rk-table/render.sh <临时目录>
# 需要 pip install bpy pillow numpy；四核约五分钟。成品写进 apps/web/public/assets/rummikub/table。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in light-tall light-wide; do for m in day dusk night; do "$py" "$here/scene.py" "$w" "$m" "$out/$w-$m.png"; done; done
for w in rack pouch tea; do "$py" "$here/scene.py" "$w" day "$out/$w-day.png"; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/rummikub/table"
