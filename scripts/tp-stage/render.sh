#!/usr/bin/env bash
# 重新渲染传情画意的画桌和文具：bash scripts/tp-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约五分钟。成品写进 apps/web/public/assets/tale/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for w in $(seq -f 'pencil-%g' 0 11) eraser book plane ring mvp dud; do echo "$w 96"; done > "$out/list"
for w in tall-lamp tall-hush tall-gold wide-lamp wide-hush wide-gold; do echo "$w 40"; done >> "$out/list"
xargs -P2 -L1 sh -c '"$0" "$1/scene.py" "$3" "$2/$3.png" 1 "$4" > "$2/$3.log" 2>&1' "$py" "$here" "$out" < "$out/list"
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/tale/stage"
