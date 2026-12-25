"""用法：python render.py 输出目录 份数 第几份 [名字…]。东西多，分几份同时跑。"""
import sys, os, traceback; from bomb import *; from ui import UI
out, n, i = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); only = sys.argv[4:]; Q = float(os.environ.get("Q", 1)); os.makedirs(out, exist_ok=True); S = int(28 * Q * Q)
JOBS = {}
def item(k):
    def go(): scene(int(400 * Q), int(400 * Q), 2.45, (0, 0, 0), tilt=76, turn=-12, samples=S); ITEMS[k]()
    return go
for k in ITEMS: JOBS[k] = item(k)
def tile(kind, cut, short):
    h, l = (1.64, .86) if short else (2.4, 1.04)
    def go(): scene(int(200 * Q), int(200 * h * Q), 1.0, (0, 0, 0), tilt=87, samples=S, exposure=.1); block(kind, cut, h, l)
    return go
for sh in (0, 1):
    for k in "byr": JOBS["ws"[sh] + "-" + k] = tile(k, False, sh); JOBS["ws"[sh] + "-" + k + "c"] = tile(k, True, sh)
    JOBS["ws"[sh] + "-h"] = tile("h", False, sh)
def flat(px, py, w, f):
    def go(): scene(int(px * Q), int(py * Q), w, (0, 0, 0), tilt=88, samples=S); f()
    return go
JOBS["needle"] = flat(80, 400, .5, lambda: hang(needle, (0, 0, -.3))); JOBS["plier-l"] = flat(260, 600, 1.4, lambda: hang(lambda: plier(-1), (0, 0, .5))); JOBS["plier-r"] = flat(260, 600, 1.4, lambda: hang(lambda: plier(1), (0, 0, .5)))
JOBS["dial"] = flat(480, 480, 2.1, dialface); JOBS["panel"] = flat(1200, 480, 7.5, lambda: panel(7.44, 2.94)); JOBS["tag"] = flat(420, 320, 1.8, tagplate)
def down(px, py, w, f, key=.8):
    def go(): scene(int(px * Q), int(py * Q), w, (0, 0, 0), tilt=0, samples=S, key=key, alpha=False); f()
    return go
def spread(px, py, w, h):
    # 桌面大，灯跟着放大，免得只有中间亮
    def go():
        scene(int(px * Q), int(py * Q), w, (0, 0, 0), tilt=0, samples=S, alpha=False, exposure=-.05)
        for o in list(bpy.data.objects):
            if o.type == "LIGHT": o.location = o.location * 4.2; o.data.size *= 6; o.data.energy *= 15
        bench(w, h)
    return go
JOBS["bench-p"] = spread(860, 1500, 9, 15.7); JOBS["bench-l"] = spread(1500, 860, 15.7, 9)
JOBS["rail"] = flat(1200, 108, 14, lambda: rail(13.9)); JOBS["dossier"] = flat(900, 1100, 9, lambda: dossier(8.8, 10.7))
def art(px, py, w, at, turn=-16, tilt=78):
    def go(): scene(int(px * Q), int(py * Q), w, at, tilt=tilt, turn=turn, samples=S); bomb()
    return go
JOBS["bomb"] = art(1000, 860, 5.4, (0, 0, .25))
for k, f in UI.items(): JOBS["u-" + k] = (lambda f: lambda: f(Q, S))(f)
todo = [k for k in (only or JOBS)][i::n]
for k in todo:
    try: JOBS[k](); shoot(os.path.join(out, k + ".png"))
    except Exception: print("坏了", k); traceback.print_exc()
