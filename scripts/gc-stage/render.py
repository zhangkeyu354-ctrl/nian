"""用法：python render.py 输出目录 份数 第几份 [名字…]。东西多，分几份同时跑。"""
import sys, os, traceback; from gear import *; import people
out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); only = sys.argv[4:]; Q = int(os.environ.get("Q", 1)); os.makedirs(out, exist_ok=True)
JOBS = {}
def item(k):
    def go(): scene(420 * Q, 420 * Q, 2.5, (0, 0, 0), tilt=72, turn=-14, samples=20 * Q * Q, floor=None); ITEMS[k]()
    return go
for k in [k for k in ITEMS if k != "gun"]: JOBS[k] = item(k)
def top(f):
    def go(): scene(420 * Q, 260 * Q, 2.4, (0, 0, 0), tilt=8, samples=20 * Q * Q, exposure=.15); f()
    return go
JOBS["gun"] = top(lambda: hang(pistol_side, (0, .12, 0), (-pi / 2, 0, 0))); JOBS["arm"] = top(arm)
if hasattr(people, "CAST"):
    for k, f in people.CAST.items():
        def go(f=f): scene(440 * Q, 520 * Q, 1.7, (0, 0, 1.2), tilt=82, turn=-14, samples=22 * Q * Q); f()
        JOBS[k] = go
todo = [k for k in (only or JOBS)][i::n]
for k in todo:
    try: JOBS[k](); shoot(os.path.join(out, k + ".png"))
    except Exception: print("坏了", k); traceback.print_exc()
