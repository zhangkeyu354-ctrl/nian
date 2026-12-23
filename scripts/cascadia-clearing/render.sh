#!/usr/bin/env bash
# 重新渲染林间空地：bash scripts/cascadia-clearing/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy。成品写进 apps/web/public/assets/ca/clearing。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
"$py" -W ignore "$here/tray.py" "$out/tray.png"
for s in tall wide; do for m in day dusk night dawn; do "$py" -W ignore "$here/clearing.py" "$s" "$m" "$out/$s-$m.png" .8 14; done; done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/ca/clearing"
