#!/usr/bin/env bash
# 重新渲染卡波夜海小岛：bash scripts/cabo-island/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约十分钟。成品写进 apps/web/public/assets/cb/island。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
"$py" "$here/island.py" wave night "$out/wave-n.png" 1 40
for w in sea-tall beach-tall pool leaf sea-wide beach-wide; do
  "$py" "$here/island.py" "$w" night "$out/$w-n.png" 1 40; "$py" "$here/island.py" "$w" dawn "$out/$w-d.png" 1 40
done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/cb/island"
