#!/usr/bin/env bash
# 重新渲染 Flip 7 的七道灯拱门：bash scripts/flip7-stage/render.sh <临时目录>
# 复仇版加 THEME=vengeance，成品写进 apps/web/public/assets/fv/stage。
# 需要 Python 3.13 和 pip install bpy pillow。成品写进 apps/web/public/assets/fl/stage。
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; out="$(mkdir -p "$1" && cd "$1" && pwd)"; py="${PYTHON:-python3}"
# 灯光层只有灯泡和倒影，去噪后采样少也干净
for k in ${KINDS:-tall wide}; do
  s=.8; n=40; [ $k = wide ] && s=.75 && n=24
  [ -n "${LIGHTS_ONLY:-}" ] || "$py" "$here/stage.py" $k base "$out/$k-base.png" 1 64
  for l in 1 2 3 4 5 6 7 sign; do "$py" "$here/stage.py" $k $l "$out/$k-$l.png" $s $n; done
done
"$py" "$here/convert.py" "$out" "$here/../../apps/web/public/assets/$([ "${THEME:-}" = vengeance ] && echo fv || echo fl)/stage"
