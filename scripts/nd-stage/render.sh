#!/usr/bin/env bash
# 重新渲染脑洞量表的灵感实验室：bash scripts/nd-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约十二分钟。成品写进 apps/web/public/assets/naodong-scale/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in bulb-on bulb-off $(seq -f 'vial-%g' 0 10); do echo "$w 180"; done > "$out/list"
for w in tall-day tall-hush tall-glow wide-day wide-hush wide-glow; do echo "$w 32"; done >> "$out/list"
xargs -P2 -L1 sh -c '"$0" "$1/scene.py" "$3" "$2/$3.png" 1 "$4" > "$2/$3.log" 2>&1' "$py" "$here" "$out" < "$out/list"
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/naodong-scale/stage"
