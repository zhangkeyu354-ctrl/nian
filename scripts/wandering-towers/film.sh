#!/bin/bash
# 分四份同时录再接起来配音：bash film.sh 剧本.json 成品.mp4 总毫秒 [宽 高 倍率]
cd "$(dirname "$0")"; P=$1; O=$2; T=$3; W=${4:-390}; H=${5:-844}; D=${6:-2}; X=/tmp/wft-film-$$; mkdir -p $X
for i in 0 1 2 3; do node film.mjs $X/$i.mp4 $P $W $H $D 30 $((T*i/4)) $([ $i = 3 ] && echo 999999 || echo $((T*(i+1)/4-1))) & done; wait
for i in 0 1 2 3; do echo "file $X/$i.mp4"; done > $X/list; ffmpeg -y -loglevel error -f concat -safe 0 -i $X/list -c copy $X/all.mp4; cp $X/3.mp4.cues.json $X/all.mp4.cues.json; python3 mixdown.py $X/all.mp4 $O; rm -rf $X; ls -la $O
