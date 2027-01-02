#!/bin/bash
# 彩泥剧场全部图，先渲染再打包：bash clayall.sh 临时目录
cd "$(dirname "$0")"; O=$1; mkdir -p $O
for a in 0 1 2 3; do (python3 itemclay.py $O $a 4; python3 people.py $O $a 4; python3 stageset.py $O $a 4; python3 puppet.py $O $a 4) > /tmp/fco_$a.log 2>&1 & done; wait
