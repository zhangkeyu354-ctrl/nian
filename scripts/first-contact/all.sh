#!/bin/bash
# 三种材质全套：四个进程分工
cd "$(dirname "$0")"; for s in ${2:-enamel stone clay}; do for a in 0 1 2 3; do python3 sheet.py $s "$1/$s" $a 4 > /tmp/fcr_$s$a.log 2>&1 & done; wait; done
