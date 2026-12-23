#!/usr/bin/env bash
# 重新渲染炸弹猫的牌桌房间和炸弹猫：bash scripts/ek-stage/render.sh <临时目录>
# 需要 Python 3.13 和 pip install bpy pillow numpy。成品写进 apps/web/src/ek/props。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
for mood in alert sleep; do "$py" "$here/bomb.py" "$mood" "$out/$mood.png" 720 64; done
for m in p w; do
  "$py" "$here/room.py" "$m" base "$out/base-$m.png" 1
  for l in lamp alarm; do "$py" "$here/room.py" "$m" "$l" "$out/$l-$m.png" .5; done
done
"$py" "$here/convert.py" "$out"
