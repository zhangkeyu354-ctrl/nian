#!/usr/bin/env bash
# 重新渲染农场主的立体小农场：bash scripts/ag-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy；四核约六分钟。成品写进 apps/web/public/assets/agricola/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"; mkdir -p "$out"/{t,s,g}
("$py" "$here/bits.py" "$out/t" & "$py" "$here/table.py" "$out/g" & "$py" "$here/spaces.py" "$out/s" & (for w in spring summer autumn winter; do "$py" "$here/ground.py" "$out/g" $w; done) & (for w in spring summer autumn winter; do "$py" "$here/ground.py" "$out/g" $w water; done) & wait)
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/agricola/stage"
