"""十种大眼动物，每种 8 个样子。跑：python cast.py 输出目录 份数 第几份 [编号…]；编号 = 种类 × 8 + 第几张。
环境变量 DRAFT=1 出小样。"""
import sys, time; sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
from eyes import *
DRAFT = bool(os.environ.get("DRAFT")); H = .045 if DRAFT else .026
KINDS = ["crocodile", "parrot", "crab", "lion", "monkey", "hermit", "octopus", "chameleon", "peacock", "mantis"]
# 每种一块大底色：第一个是墙，第二个是身后那个大圆
WALL = dict(crocodile=("#0f9f86", "#35c9a4"), parrot=("#f2730f", "#ff9f3a"), crab=("#a30d2c", "#cf2440"), lion=("#f3b200", "#ffd95a"), monkey=("#7a4a2b", "#a87147"), hermit=("#123f9e", "#2a6fe0"), octopus=("#6a35b8", "#9c69e6"), chameleon=("#ffffff", "#ffffff"), peacock=("#067a7d", "#1fb0a6"), mantis=("#ffffff", "#ffffff"))
L = lambda *a, **k: k
# 八种神态，十种动物共用；每种动物再各自微调
MOOD = [
    L(open_=(1, 1), gaze=(0, 0), mouth="smile"),
    L(open_=(1, 1), gaze=(0, .1), mouth="o", pupil=.34, roll=.03),
    L(open_=(.52, .52), gaze=(.1, -.25), mouth="flat", roll=-.07),
    L(open_=(.66, .66), gaze=(.6, .05), mouth="smirk", tilt=.22, yaw=-.12),
    L(open_=(1, .16), gaze=(0, 0), mouth="tongue", roll=.08, pupil=.62),
    L(open_=(1, 1), low=.42, gaze=(0, .1), mouth="open", pupil=.64),
    L(open_=(.92, .92), tilt=-.3, gaze=(-.25, .45), mouth="sad", pupil=.72, roll=-.05),
    L(open_=(1, 1), gaze="cross", mouth="tongue", pupil=.44, yaw=.1),
]
def look(m, side):
    g = m["gaze"]; g = (-side * .62, -.12) if g == "cross" else g
    return dict(open_=m["open_"][0 if side < 0 else 1], low=m.get("low", 0), tilt=m.get("tilt", 0), gaze=g, pupil=m.get("pupil", .56))
def mouth(c, m, at, w, y=0, thick=.035, dark="#5a1020", ink="#2a0d14", bow=.0, tongue="#ff6f86"):
    """在脸上挖一张嘴。at 是嘴心，w 半宽，y 是两角往后退多少（顺着脸的弧）"""
    x0, y0, z0 = at; k = m["mouth"]; line = lambda dz, a=-1, b=1, th=thick: worm([(x0 + w * a, y0 + y * a * a, z0 + dz * a * a), (x0 + w * a * .5, y0 + y * a * a * .25, z0 + dz * a * a * .25), (x0 + w * (a + b) / 2, y0, z0), (x0 + w * b * .5, y0 + y * b * b * .25, z0 + dz * b * b * .25), (x0 + w * b, y0 + y * b * b, z0 + dz * b * b)], [th * .8, th, th, th, th * .8])
    if k == "smile": c.cut(line(w * .42), ink)
    elif k == "flat": c.cut(line(w * .04, -.62, .62), ink)
    elif k == "sad": c.cut(line(-w * .4, -.7, .7), ink)
    elif k == "smirk": c.cut(line(w * .34, -.45, 1), ink)
    elif k == "o": c.cut(egg((x0, y0 - .02, z0 - .03), (w * .3, .3, w * .36)), dark)
    elif k == "open": c.cut(both_(egg((x0, y0, z0 + w * .22), (w * .82, .34, w * .82)), half((0, 0, 1), z0 + w * .24)), dark); return ("tongue", (x0, y0 + .12, z0 - w * .4), (w * .46, .16, w * .26), tongue)
    elif k == "tongue": c.cut(line(w * .4), ink); return ("tongue", (x0 + w * .2, y0 - .06, z0 - w * .2), (w * .27, .075, w * .36), tongue)
def lick(t):
    if t: ball(t[1], 1, mat(t[3], .3, 0, .5, .15), t[2])
def shade(c, k=.18): return mix(c, "#000000", k)
def tint(c, k=.25): return mix(c, "#ffffff", k)

def crocodile(m, i):
    c = Clay(h=H); g, d, p = "#2cbf8a", "#0f8263", "#f0f5b8"; c.add(egg((0, .3, -1.95), (1.0, .8, 1.15)), g).add(egg((0, .0, .02), (1.05, .88, .74)), g, .3)
    # 长嘴巴朝下搭在胸前，两边露牙
    c.add(rod((0, -.55, -.12), (0, -1.12, -.98), .62, .5), g, .28); c.add(egg((0, -1.02, -1.02), (.66, .48, .42)), g, .16)
    for s in (-1, 1): c.add(egg((s * .54, -.22, .58), (.56, .52, .54)), g, .16).add(egg((s * .25, -1.46, -.84), (.17, .15, .14)), g, .1).add(egg((s * .98, -.35, -1.72), (.24, .28, .42), (0, s * -.5, 0)), g, .12); [c.add(egg((s * (.7 + .13 * j), -.64, -2.02 - .03 * abs(j - 1)), (.085, .1, .13)), g, .05) for j in range(3)]
    for j in range(3): c.add(egg(((j - 1) * .2, .05, .84 + .06 * (j == 1)), (.11, .2, .17)), d, .06)
    for j in range(3): c.add(egg((0, -.98 - .13 * j, -.02 - .24 * j), (.09, .12, .075)), d, .06)
    c.paint(egg((0, -.5, -2.05), (.66, .6, .9)), p, .03)
    for x, z, r in ((-.86, -.12, .07), (-.97, .08, .05), (.88, -.1, .06), (.95, .12, .075), (-.44, -.42, .06), (.42, -.5, .07), (-.4, -.66, .045)): c.paint(egg((x, -.6, z), (r, 1.2, r)), d, .02)
    for s in (-1, 1): c.cut(egg((s * .25, -1.62, -.82), (.06, .1, .05)), "#0b4c3a")
    k = m["mouth"]; wide = k in ("open", "o"); t = None
    if wide: c.add(egg((0, -.86, -1.46), (.5, .42, .22)), g, .06).cut(egg((0, -1.12, -1.32), (.5, .5, .15)), "#5a1020"); t = ("tongue", (0, -1.12, -1.38), (.3, .2, .09), "#ff6f86")
    else:
        up = {"smile": .3, "tongue": .3, "smirk": .3, "flat": .1, "sad": .04}[k]; c.cut(worm([(-.66, -.84, -1.14 + up), (-.5, -1.22, -1.22), (0, -1.46, -1.26), (.5, -1.22, -1.22), (.66, -.84, -1.14 + (up if k != "smirk" else .42))], [.03, .036, .036, .036, .03], 24), "#0b4c3a")
        if k == "tongue": t = ("tongue", (.2, -1.38, -1.42), (.16, .08, .22), "#ff6f86")
    c.bake(.3, .45); lick(t); W = mat("#fffdf0", .25, 0, .6)
    for s in (-1, 1):
        for x, y, z, q in ((.56, -1.1, -1.2, 1), (.33, -1.37, -1.23, .8)) + (((.1, -1.46, -1.25, .6),) if wide else ()): lathe([(.0, -.2 * q), (.04 * q, -.13 * q), (.085 * q, .0), (.07 * q, .05)], W, (s * x, y, z), n=20)
    for s in (-1, 1): eye((s * .54, -.42, .68), .53, "#ffd23a", "#ef7d00", lid=tint(g, .1), face=(s * .06, .04), **look(m, s))
def parrot(m, i):
    c = Clay(h=H); o, w, dk = "#ff8420", "#fff3dc", "#d9480f"; c.add(egg((0, .3, -1.75), (1.05, .85, 1.25)), o).add(egg((0, 0, .1), (1.12, .98, 1.02)), o, .3)
    for s in (-1, 1): c.add(egg((s * 1.02, .0, -1.5), (.3, .5, .95), (0, s * -.22, 0)), "#1f9d62", .1).add(egg((s * 1.12, -.05, -1.9), (.2, .4, .7), (0, s * -.3, 0)), "#2673d9", .06)
    for a, ln in ((-.42, .5), (-.1, .72), (.26, .58)): c.add(worm([(a * .5, .1, .95), (a * .9, .05, 1.0 + ln * .6), (a * 1.7 + .08, -.05, 1.02 + ln)], [.16, .15, .05]), dk, .08)
    for s in (-1, 1): c.paint(egg((s * .56, -.85, .22), (.62, .6, .62)), w, .025)
    c.paint(egg((0, -.7, -1.75), (.62, .7, .8)), "#ffc04d", .04); c.bake(.42, .22)
    b = Clay(h=H); b.add(worm([(0, -.6, -.1), (0, -1.06, -.1), (0, -1.36, -.36), (0, -1.3, -.74)], [.26, .28, .21, .03], 18), "#33303c"); gape = {"open": .34, "o": .2, "tongue": .2}.get(m["mouth"], 0); b.add(egg((0, -.96 + gape * .1, -.56 - gape * .7), (.22, .3, .15)), "#4a4654", .03); b.bake(.22, .7, 0)
    if gape: ball((0, -1.06, -.5 - gape * .35), 1, mat("#ff6f86", .3, 0, .5), (.13, .2, .1))
    for s in (-1, 1): eye((s * .56, -.68, .36), .54, "#58d3f2", "#0b5fb0", lid=o, face=(s * .16, 0), **look(m, s))
def claw(c, s, p, k, col, rot=0, gap=.16):
    """蟹钳：圆鼓鼓两瓣"""
    x, y, z = p; R = turn((0, rot * s, 0)); q = lambda a, b, d=0: tuple(np.array(p) + R @ np.array([s * a * k, d * k, b * k])); c.add(egg(q(0, 0), (.42 * k, .3 * k, .4 * k), (0, rot * s, 0)), col, .06); c.add(worm([q(.16, .1), q(.36, .5), q(.12, .92)], [.27 * k, .24 * k, .06 * k]), col, .05).add(worm([q(-.2, .12), q(-.3, .46), q(-.06, .8)], [.18 * k, .16 * k, .05 * k]), col, .03)
def crab(m, i):
    c = Clay(h=H); r, d, p = "#ff3b3f", "#c4142c", "#ffdcb8"; c.add(egg((0, 0, -.62), (1.22, .82, .92)), r)
    for s in (-1, 1):
        c.add(rod((s * .4, -.15, -.1), (s * .45, -.28, .62), .15, .17), r, .14).add(worm([(s * .95, -.05, -.75), (s * 1.3, -.3, -.6), (s * 1.17, -.52, -.12)], [.17, .15, .17]), r, .08); claw(c, s, (s * 1.08, -.58, .02), .72 if i % 2 == (s > 0) else .62, r, .12)
        for j in range(3): c.add(worm([(s * (.55 + .2 * j), 0, -1.25 + .14 * j), (s * (.85 + .2 * j), -.12, -1.5 + .16 * j), (s * (.86 + .24 * j), -.18, -2.05 + .2 * j)], [.15, .13, .05]), r, .06)
    for x, z, a in ((-.62, -.18, .1), (.66, -.22, .12), (-.9, -.45, .08), (.92, -.5, .07), (-.36, -.08, .06)): c.paint(egg((x, -.6, z), (a, .6, a)), d, .02)
    c.paint(egg((0, -.62, -1.32), (.88, .7, .5)), p, .04)
    for s in (-1, 1): c.paint(egg((s * .74, -.75, -.72), (.17, .5, .12)), "#ff8d7a", .06)
    t = mouth(c, m, (0, -.84, -.78), .52, .14, .042); c.bake(.28, .5); lick(t)
    for s in (-1, 1): eye((s * .5, -.36, .72), .58, "#7be36a", "#0f7a4a", lid=r, face=(s * .04, 0), **look(m, s))
def lion(m, i):
    c = Clay(h=H); y, mane, w = "#ffc62a", "#d9660c", "#fff2d0"; c.add(egg((0, .35, -2.0), (.95, .8, 1.1)), y); n = 13
    for j in range(n): a = 2 * pi * j / n + .12; k = 1 + .07 * ((j * 5) % 3 - 1); c.add(egg((math.cos(a) * 1.02 * k, .28, .05 + math.sin(a) * 1.12 * k), (.42, .42, .34), (0, -a, 0)), mane if j % 2 else "#ee8318", .1, .03)
    c.add(egg((0, -.12, 0), (.98, .86, .94)), y, .06)
    for s in (-1, 1): c.add(egg((s * .72, -.12, .92), (.27, .18, .27)), y, .08).paint(egg((s * .72, -.34, .92), (.15, .2, .15)), "#f08c6a", .03); c.add(egg((s * .25, -.88, -.44), (.33, .26, .25)), w, .06).add(egg((s * .62, -.45, -1.72), (.3, .36, .3)), y, .1); [c.cut(rod((s * (.62 + .13 * (j - .5)), -.83, -1.72), (s * (.62 + .13 * (j - .5)), -.76, -1.86), .02), shade(mane)) for j in range(2)]
    c.add(egg((0, -.8, -.68), (.24, .2, .16)), w, .06); c.add(egg((0, -1.08, -.24), (.17, .13, .115)), "#5b2a1c", .02)
    [c.paint(egg((s * (.14 + .1 * j), -1.1, -.44 - .07 * (j % 2)), (.022, .3, .022)), "#8a4b22", .01) for s in (-1, 1) for j in range(1, 4)]
    k = m["mouth"]; t = None
    if k in ("open", "o"): t = mouth(c, m, (0, -.98, -.72), .34 if k == "open" else .4, .1)
    else: [c.cut(worm([(0, -1.13, -.4), (s * .1, -1.12, -.56), (s * .3, -1.02, -.6 + (.05 if k != "sad" else -.1))], [.03, .032, .024]), "#4a2014") for s in (-1, 1)]; t = ("tongue", (.05, -1.02, -.74), (.13, .09, .17), "#ff6f86") if k == "tongue" else None
    c.bake(.4, .2); lick(t)
    for s in (-1, 1): eye((s * .5, -.64, .26), .52, "#7ee0b0", "#0a7d5b", lid=y, face=(s * .1, 0), **look(m, s))
def monkey(m, i):
    c = Clay(h=H); b, f = "#7b4526", "#f6cfa0"; c.add(egg((0, .3, -1.95), (.9, .75, 1.15)), b).add(egg((0, 0, .12), (1.02, .92, .98)), b, .2)
    for s in (-1, 1): c.add(egg((s * 1.13, .02, .05), (.4, .2, .43)), b, .06).paint(egg((s * 1.14, -.3, .05), (.25, .3, .28)), f, .03)
    c.add(egg((0, -.62, -.46), (.72, .52, .46)), f, .1); face = union(egg((-.4, -.7, .28), (.52, .6, .52)), egg((.4, -.7, .28), (.52, .6, .52)), egg((0, -.75, -.42), (.8, .75, .5))); c.paint(face, f, .025); c.paint(egg((0, -.6, -1.95), (.55, .6, .85)), f, .03)
    for a, l in ((-.16, .3), (.04, .42), (.22, .28)): c.add(worm([(a * .6, 0, 1.0), (a, -.05, 1.08 + l * .6), (a * 1.8 + .06, -.12, 1.08 + l)], [.13, .11, .03]), b, .07)
    if i % 2 == 0: c.add(worm([(.8, .1, -1.4), (1.25, -.3, -1.45), (1.02, -.62, -1.0)], [.19, .17, .17]), b, .1).add(egg((.98, -.66, -.86), (.2, .19, .21)), f, .06)
    for s in (-1, 1): c.cut(egg((s * .09, -1.13, -.27), (.045, .07, .032)), "#4a2414"); c.paint(egg((s * .62, -.95, -.4), (.14, .5, .1)), "#f29a7a", .07)
    t = mouth(c, m, (0, -1.1, -.58), .44, .2, .034, "#6b1822"); c.bake(.44, .16); lick(t)
    for s in (-1, 1): eye((s * .47, -.7, .32), .51, "#e79a3c", "#7a3208", lid="#a9683c", face=(s * .06, 0), **look(m, s))
def hermit(m, i):
    sh = Clay(lo=(-1.9, -1.4, -2.6), hi=(1.9, 1.9, 2.4), h=H); N = 70; tip = V3(.55, .25, 2.05) - V3(-.1, .5, -.05); tip = tip / np.linalg.norm(tip); R0 = np.array(Vector(tip).to_track_quat("Z", "Y").to_matrix())
    # 螺壳：一圈圈往上收的管子，圈和圈之间留沟
    for j in range(N): t = j / (N - 1); a = t * 3.4 * 2 * pi + .6; R = .72 * (1 - t) ** 1.05; q = np.array([-.1, .5, .1]) + R0 @ np.array([math.cos(a) * R, math.sin(a) * R, 1.95 * t ** .82]); sh.add(egg(q, .5 * (1 - t) ** .85 + .05), "#ffe9cf" if (j // 4) % 2 else "#ff8f7d", .015, .03)
    sh.bake(.3, .5); c = Clay(h=H); b, d, p = "#3d94ff", "#1557bd", "#d5e9ff"; c.add(egg((0, -.1, -.72), (1.0, .78, .78)), b)
    for s in (-1, 1):
        c.add(rod((s * .36, -.3, -.3), (s * .42, -.42, .3), .14, .16), b, .12).add(worm([(s * .75, -.2, -1.0), (s * 1.18, -.42, -1.05), (s * 1.12, -.62, -.72)], [.17, .15, .16]), b, .08); claw(c, s, (s * 1.08, -.66, -.66), .62 if s < 0 else .52, b, .06)
        for j in range(2): c.add(worm([(s * (.45 + .28 * j), -.1, -1.3), (s * (.72 + .3 * j), -.25, -1.6), (s * (.7 + .36 * j), -.3, -2.15 + .15 * j)], [.15, .13, .05]), b, .06)
        c.add(worm([(s * .14, -.72, -.2), (s * .3, -1.0, .0), (s * .26, -1.12, -.2)], [.05, .035, .02]), d, .03)
    c.paint(egg((0, -.68, -1.28), (.72, .6, .42)), p, .04); [c.paint(egg((x, -.6, z), (a, .6, a)), d, .02) for x, z, a in ((-.72, -.5, .08), (.75, -.46, .09), (.58, -.3, .05))]; [c.paint(egg((s * .6, -.8, -.82), (.14, .4, .1)), "#8dbcff", .06) for s in (-1, 1)]
    t = mouth(c, m, (0, -.86, -.84), .46, .12, .042); c.bake(.3, .45); lick(t)
    for s in (-1, 1): eye((s * .49, -.56, .32), .53, "#ffd84a", "#e07b00", lid=b, face=(s * .04, 0), **look(m, s))
def octopus(m, i):
    c = Clay(h=H); v, d, p = "#9a4fe0", "#6a27b0", "#ffc2e6"; c.add(egg((0, .1, .62), (1.12, 1.0, 1.2)), v).add(egg((0, -.02, -.42), (.9, .8, .62)), v, .3)
    T = [(-1, 1.22, -1.1, .55, .35), (1, 1.22, -1.1, .55, .35), (-1, .82, -1.75, .3, -.1), (1, .82, -1.75, .3, -.1), (-1, .3, -2.05, .12, -.25), (1, .3, -2.05, .12, -.25)]
    for j, (s, x, z, cu, y) in enumerate(T):
        up = .34 if (j + i) % 3 == 0 else .1; Q = [(s * .3 * (1 + x * .5), -.1, -.6), (s * x * .8, -.35 - .1 * (j > 1), -.85 + (z + .85) * .55), (s * x, -.5, z), (s * (x + cu * .55), -.55, z - .08 + up), (s * (x + cu * .35), -.6, z + up + .3)]; c.add(worm(Q, [.3, .25, .2, .14, .06], 18), v, .1)
        W = np.array(Q); [c.paint(egg(tuple(W[a] * (1 - t_) + W[a + 1] * t_ + np.array([0, -.2, -.02])), (.07, .14, .07)), p, .015) for a, t_ in ((1, .2), (1, .7), (2, .2), (2, .8))]
    for x, z, a in ((-.55, 1.38, .15), (-.2, 1.62, .08), (.5, 1.45, .11), (.78, 1.12, .08), (-.86, 1.0, .07)): c.paint(egg((x, -.5, z), (a, .8, a)), d, .025)
    for s in (-1, 1): c.paint(egg((s * .72, -.8, -.16), (.17, .5, .11)), "#ff8fce", .07)
    k = dict(m); t = mouth(c, k, (0, -.82, -.34), .42, .1, .042, "#4a0f4a"); c.bake(.24, .6); lick(t)
    for s in (-1, 1): eye((s * .5, -.68, .4), .55, "#ff9ad0", "#c2185b", lid=v, face=(s * .1, 0), **look(m, s))
RAIN = ["#ff4d5e", "#ff9a2b", "#ffd93b", "#3ecf6e", "#27b4e8", "#7a5cf0"]
def chameleon(m, i):
    c = Clay(h=H); body = ramp(RAIN[::-1], (.25, 0, 1), -1.7, 1.55); c.add(egg((0, .25, -1.6), (.92, .8, 1.15)), body).add(egg((0, -.05, .0), (1.08, .92, .82)), body, .3).add(egg((0, .15, .85), (.42, .75, .72)), body, .3).add(egg((0, -.62, -.38), (.8, .62, .45)), body, .2)
    for j in range(5): c.add(egg((0, -.5 + j * .06, 1.52 - .02 * j - j * .0), (.08, .1, .1)), body, .05) if j == 0 else None
    for s in (-1, 1): c.add(egg((s * .66, -.35, .22), (.6, .56, .6)), body, .1).add(egg((s * .8, -.5, -1.5), (.2, .24, .4), (0, s * -.4, 0)), body, .1)
    c.add(worm([(1.0 + .42 * math.cos(a) * (1 - a / 13) , -.1, -1.6 + .5 * math.sin(a) * (1 - a / 13)) for a in np.linspace(-2.4, 7.5, 22)], list(np.linspace(.2, .08, 22)), 40), body, .03)
    for x, z, a in ((-.2, .95, .07), (.18, 1.12, .06), (.05, .68, .05), (-.5, -1.2, .09), (.4, -1.35, .07), (-.25, -1.7, .08), (.15, -1.05, .05)): c.paint(egg((x, -.6, z), (a, .8, a)), "#ffffff", .02, .75)
    for s in (-1, 1): c.cut(egg((s * .14, -1.2, -.2), (.04, .06, .03)), "#1b4a5a")
    t = mouth(c, m, (0, -1.14, -.46), .66, .5, .034); c.bake(.3, .5); lick(t)
    if m["mouth"] == "smirk": tube([(.1, -1.15, -.5), (.35, -1.5, -.75), (.75, -1.6, -.55), (.9, -1.62, -.2)], [.07, .06, .06, .1], mat("#ff5f7d", .25, 0, .6))
    for s in (-1, 1): q = look(m, s); q["gaze"] = q["gaze"] if i != 1 else (s * .55, .3 * s); eye((s * .68, -.62, .28), .5, "#fff06a", "#ff5a1f", lid="#ffd23b" if s < 0 else "#ff9a3a", face=(s * .28, 0), **q)
def peacock(m, i):
    for j in range(9):
        a = (j - 4) * .33; x, z = math.sin(a), math.cos(a); q = (x * 1.62, .75, -.55 + z * 2.15); P = [(np.array((x * .5, .7, -.7 + z * .4)) * (1 - t) + np.array(q) * t) for t in (0, 1)]; tube([tuple(p) for p in P], [.05, .05], mat("#0c6a5c", .5)); k = .42; b = have(); ball((0, 0, 0), 1, mat("#17b48c" if j % 2 else "#0fa3a0", .35, 0, .4), (k, .1, k * 1.25)); ball((0, -.06, .03), 1, mat("#ffcf3b", .3, 0, .5), (k * .68, .1, k * .8)); ball((0, -.12, .02), 1, mat("#1463c9", .25, 0, .6), (k * .46, .1, k * .54)); ball((0, -.18, .0), 1, mat("#0b1f55", .2, 0, .7), (k * .24, .1, k * .28)); group(b, q, (0, a, 0))
    c = Clay(h=H); g, d = "#0fb5a6", "#0a7f8c"; c.add(egg((0, .1, -1.75), (.92, .8, 1.2)), ramp(["#0b5fb0", g], (0, 0, 1), -2.2, -.9)).add(egg((0, 0, -.12), (1.0, .9, .92)), g, .35)
    for a in (-.34, 0, .34): c.add(worm([(a * .4, .0, .72), (a * 1.2, -.05, 1.15)], [.045, .035], 4), d, .04).add(egg((a * 1.35, -.06, 1.26), (.12, .1, .14)), "#ffcf3b", .02)
    for s in (-1, 1): c.paint(egg((s * .48, -.8, .1), (.6, .6, .56)), "#eafff4", .025); c.add(egg((s * .85, -.1, -1.75), (.26, .5, .8), (0, s * -.2, 0)), d, .08)
    c.bake(.36, .35); b = Clay(h=H); gape = {"open": .26, "o": .16, "tongue": .16}.get(m["mouth"], 0); b.add(worm([(0, -.75, -.22), (0, -1.12, -.26), (0, -1.42, -.44)], [.2, .17, .03]), "#ffb21f").add(worm([(0, -.75, -.38 - gape * .4), (0, -1.05, -.44 - gape * .8), (0, -1.24, -.5 - gape)], [.15, .12, .03]), "#e88a0a", .02); b.bake(.26, .6, 0)
    if gape: ball((0, -1.02, -.36 - gape * .4), 1, mat("#ff6f86", .3, 0, .5), (.1, .16, .07))
    for s in (-1, 1): eye((s * .49, -.66, .14), .48, "#c28bff", "#5a1fb8", lid=g, face=(s * .12, 0), **look(m, s))
def mantis(m, i):
    c = Clay(h=H); body = ramp(RAIN, (.2, 0, 1), -1.9, 1.3); c.add(egg((0, .25, -1.75), (.62, .6, 1.2)), body); c.add(egg((0, -.05, .12), (.95, .72, .62)), body, .2).add(egg((0, -.35, -.42), (.42, .46, .46)), body, .3)
    for s in (-1, 1):
        c.add(egg((s * .72, -.2, .4), (.58, .52, .56)), body, .15).add(worm([(s * .22, -.2, .75), (s * .3, -.25, 1.3), (s * .72, -.35, 1.72), (s * 1.02, -.4, 1.55)], [.06, .045, .04, .06], 16), body, .06)
        c.add(worm([(s * .45, -.1, -1.2), (s * 1.0, -.35, -1.55), (s * 1.12, -.6, -.95)], [.18, .17, .16]), body, .08).add(worm([(s * 1.12, -.6, -.95), (s * .86, -.85, -.92), (s * .52, -.95, -1.28)], [.16, .12, .04]), body, .05); [c.add(rod((s * (1.04 - .13 * j), -.72 - .07 * j, -1.0 - .05 * j), (s * (1.0 - .13 * j), -.8 - .07 * j, -1.22 - .06 * j), .045, .012), "#ffffff", .02) for j in range(3)]
    for z in (-1.45, -1.75, -2.05): c.paint(both_(egg((0, -.6, z), (.5, .5, .035)), half((0, 1, 0), 0)), "#ffffff", .02, .55)
    t = mouth(c, m, (0, -.8, -.44), .32, .1, .038); c.bake(.3, .5); lick(t)
    for s in (-1, 1): eye((s * .68, -.5, .42), .56, "#b8ff5a", "#128a4a", lid="#ff8a3a" if s < 0 else "#ffb43a", face=(s * .2, 0), **look(m, s))
CAST = [crocodile, parrot, crab, lion, monkey, hermit, octopus, chameleon, peacock, mantis]
SIT = dict(crocodile=(-.06, 1.08), parrot=(-.14, 1.08), crab=(.16, .97), lion=(-.05, 1.07), monkey=(-.06, 1.09), hermit=(-.02, 1.0), octopus=(-.12, 1.0), chameleon=(-.1, 1.02), peacock=(-.12, 1.05), mantis=(-.14, 1.0))
def wall(kind, y=2.6):
    a, b = WALL[kind]
    if kind in ("chameleon", "mantis"):   # 百搭：六块大色的转盘
        cols = RAIN if kind == "chameleon" else RAIN[3:] + RAIN[:3]
        for j, col in enumerate(cols): t0, t1 = 2 * pi * j / 6 + .3, 2 * pi * (j + 1) / 6 + .3; mesh([(0, y, 0)] + [(math.cos(t) * 9, y, math.sin(t) * 9) for t in np.linspace(t0, t1, 12)], [(0, q, q + 1) for q in range(1, 12)], mat(tint(col, .12), .9), False)
        return
    mesh([(-9, y, -9), (9, y, -9), (9, y, 9), (-9, y, 9)], [(0, 1, 2, 3)], mat(a, .9), False); slab([(math.cos(t) * 1.34, math.sin(t) * 1.34) for t in np.linspace(0, 2 * pi, 90)[:-1]], .14, mat(b, .85), (0, y - .12, .35), r=.05)
def cast(id_, at=(0, 0, 0), k=1.0, **more):
    kind, i = KINDS[id_ // 8], id_ % 8; m = {**MOOD[i], **more}; b = have(); CAST[id_ // 8](m, i); dz, s = SIT[kind]; yaw = m.get("yaw", 0) + (.1 if i % 2 else -.08) * (kind not in ("hermit",)); group(b, (at[0], at[1], at[2] + dz * k), (0, m.get("roll", 0), yaw), k * s)
def one(id_, px=420, py=644, samples=56): clear(); studio(px, py, 3.0, (0, 0, .0), tilt=3, samples=samples, key=.8, amb=.62, world="#e8ecf6"); wall(KINDS[id_ // 8]); cast(id_)
if __name__ == "__main__":
    out, n, part = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for j, id_ in enumerate([int(x) for x in sys.argv[4:]] or range(80)):
        p = f"{out}/{id_:02d}.png"
        if j % n != part or os.path.exists(p): continue
        t = time.time(); one(id_, *((210, 322, 24) if DRAFT else ())); shoot(p); print(id_, KINDS[id_ // 8], round(time.time() - t, 1), flush=True)
