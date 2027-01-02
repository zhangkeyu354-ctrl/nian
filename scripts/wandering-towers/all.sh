#!/bin/bash
# 分几份同时烘：bash all.sh 输出目录 [每份采样数]
cd "$(dirname "$0")"; o=$1; export SPP=${2:-24}; export OMP_NUM_THREADS=2
run() { mkdir -p $o/p$1; python3 build.py $o/p$1 "${@:2}" > $o/p$1/log 2>&1; }
run 1 t0 t1 t2 w0 w1 & run 2 t3 t4 t5 w2 w3 & run 3 t6 t7 t8 t9 w4 w5 & run 4 keep center isle isles bridge raven wing boot hag spring ${EXTRA} & wait
python3 - $o <<'P'
import sys, glob, pickle, shutil, os; sys.path.insert(0, os.getcwd())
o = sys.argv[1]; g = {}
for d in sorted(glob.glob(o + '/p*/')): g.update(pickle.load(open(d + 'geo.pkl', 'rb'))); [shutil.copy(f, o) for f in glob.glob(d + '*.png')]
from kit import write; write(o + '/models.bin', g); print(len(g), 'models')
P
grep -h rror $o/p*/log; python3 pack.py $o
