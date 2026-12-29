"""出图：python3 show.py 输出目录 份数 第几份 [编号…]。Q=0.5 出小样，ONE=1 只出合成图"""
import sys, os; from cast import B; import cast2, cast3, cast4; import flesh; from flesh import render
TALL = {2: .42, 3: .3, 11: .3, 18: .5, 19: .5, 27: .2}  # 头顶伸出去的，镜头往上让一点，不然会被齐齐切掉
out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
for k in ([int(x) for x in sys.argv[4:]] or sorted(B))[i::n]: flesh.W, flesh.TOP = 4.6 + TALL.get(k, 0), 4.05 + TALL.get(k, 0); B[k](); render(os.path.join(out, str(k))); print("ok", k, flush=True)
