"""神秘导语封面：代码画的套色版画。一座对话框形状的岛，片名写在四块木牌上。
用法：python3 scripts/landmarks-art/cover.py LXGWMarkerGothic-Regular.ttf 浏览器路径"""
import base64, io, math, pathlib, random, subprocess, sys, tempfile
from PIL import Image, ImageFilter
root = pathlib.Path(__file__).parents[2]; font = base64.b64encode(pathlib.Path(sys.argv[1]).read_bytes()).decode()
SEA, DEEP, FOAM, SAND, SHADE, LEAF, DARK, LIME, HOT, CREAM, INK = "#1c7d86", "#125862", "#8fd0c4", "#f2d596", "#d9a95c", "#2f8048", "#164b39", "#79ad45", "#e2592b", "#fff4d6", "#2b1c14"
P = lambda pts: "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + "Z"
def smooth(pts):
    """闭合的圆滑线"""
    n = len(pts); d = f"M{(pts[0][0]+pts[-1][0])/2:.1f} {(pts[0][1]+pts[-1][1])/2:.1f}"
    for i in range(n): a, b = pts[i], pts[(i+1) % n]; d += f"Q{a[0]:.1f} {a[1]:.1f} {(a[0]+b[0])/2:.1f} {(a[1]+b[1])/2:.1f}"
    return d + "Z"
def frond(x, y, ang, l, c, droop=.5):
    """一片棕榈叶：中脉往下弯，下缘剪成锯齿"""
    up, low, n = [], [], 9; s = 1 if math.cos(ang) >= 0 else -1
    for i in range(n + 1):
        t = i / n; px = x + math.cos(ang) * l * t; py = y + math.sin(ang) * l * t + droop * l * t * t; w = l * .13 * math.sin(math.pi * min(1, t * .9 + .1))
        up.append((px, py - w * .55)); low.append((px - s * l * .035, py + w * .5))
        if i < n: low.append((px + s * l * .035, py + w * 1.9 + l * .02))
    return f'<path d="{P(up + low[::-1])}" fill="{c}"/>'
def palm(x, y, h, lean, c1=LEAF, c2=DARK, l=None):
    l = l or h * .62; tx, ty = x + lean, y - h; w = h * .045
    o = f'<path d="M{x-w*1.5} {y}Q{x+lean*.15-w} {y-h*.55} {tx-w*.6} {ty}L{tx+w*.6} {ty}Q{x+lean*.15+w*1.4} {y-h*.5} {x+w*1.7} {y}Z" fill="#9a5b33"/>'
    for i in range(1, 8): t = i / 8; cx = (1-t)**2*x + 2*t*(1-t)*(x+lean*.15) + t*t*tx; cy = y - h*t*(1+.1*(1-t)); o += f'<path d="M{cx-w} {cy}q{w} {w*.8} {w*2} 0" stroke="{INK}" stroke-width="{h*.012}" fill="none" opacity=".55"/>'
    for a in (200, 338, 232, 306): o += frond(tx, ty, math.radians(a), l * .92, c2)
    for a in (184, 356, 215, 325, 270): o += frond(tx, ty, math.radians(a), l * (.8 if a == 270 else 1), c1, .62 if a != 270 else .3)
    return o + "".join(f'<circle cx="{tx+dx*w}" cy="{ty+w*1.4}" r="{w*1.15}" fill="{INK}"/>' for dx in (-1.1, 1))
def bush(x, y, w, c, seed, n=9):
    r = random.Random(seed); o = ""
    for i in range(n): a = math.pi * (1 + i / (n - 1)); l = w * (.42 + r.random() * .16); tx, ty = x + math.cos(a) * l * 1.15, y + math.sin(a) * l; nx, ny = -math.sin(a) * w * .1, math.cos(a) * w * .1; o += f'<path d="M{x} {y}Q{(x+tx)/2+nx} {(y+ty)/2+ny} {tx} {ty}Q{(x+tx)/2-nx} {(y+ty)/2-ny} {x} {y}Z" fill="{c}"/>'
    return o
def hexa(x, y, r, k=1.): return [(x + r * math.cos(math.radians(a)) , y + r * k * math.sin(math.radians(a))) for a in range(0, 360, 60)]
def tile(x, y, r, ch, rot):
    return f'<g transform="rotate({rot} {x} {y})"><path d="{P([(a+r*.05,b+r*.2) for a,b in hexa(x,y,r*1.04)])}" fill="{INK}" opacity=".35"/><path d="{P([(a,b+r*.12) for a,b in hexa(x,y,r)])}" fill="#7a4022"/><path d="{P(hexa(x,y,r))}" fill="#c8773a"/><path d="{P(hexa(x,y,r*.88))}" fill="{CREAM}"/><path d="M{x-r*.55} {y-r*.52}h{r*.7}M{x-r*.2} {y+r*.6}h{r*.6}" stroke="{SAND}" stroke-width="{r*.035}"/><text x="{x}" y="{y+r*.4}" font-family="T" font-size="{r*1.12}" text-anchor="middle" fill="{INK}" stroke="{INK}" stroke-width="{r*.035}">{ch}</text></g>'
def chest(x, y, s):
    R = lambda a, b, w, h, c, e="": f'<rect x="{x+a*s}" y="{y+b*s}" width="{w*s}" height="{h*s}" fill="{c}" {e}/>'
    coins = "".join(f'<circle cx="{x+a*s}" cy="{y+b*s}" r="{.13*s}" fill="{c}"/>' for a, b, c in [(-.62,-.72,"#ffcf4a"),(-.35,-.85,"#f3a93a"),(-.08,-.78,"#ffcf4a"),(.2,-.88,"#f3a93a"),(.46,-.76,"#ffcf4a"),(.66,-.68,"#f3a93a"),(-.2,-.64,"#ffe28a"),(.32,-.64,"#ffe28a")])
    return f'<path d="{P([(x-.98*s,y-.62*s),(x-.86*s,y-1.5*s),(x+.86*s,y-1.5*s),(x+.98*s,y-.62*s)])}" fill="{INK}"/><path d="{P([(x-.98*s,y-1.32*s),(x-.8*s,y-1.72*s),(x+.8*s,y-1.72*s),(x+.98*s,y-1.32*s)])}" fill="{HOT}"/>' + coins + R(-1,-.62,2,.72,HOT) + R(-1,-.62,2,.14,"#ffcf4a") + R(-1,-.62,.2,.72,"#ffcf4a") + R(.8,-.62,.2,.72,"#ffcf4a") + R(-.17,-.58,.34,.36,"#ffcf4a") + f'<circle cx="{x}" cy="{y-.42*s}" r="{.07*s}" fill="{INK}"/>'
def skull(x, y, s):
    return f'<path d="M{x-.5*s} {y-.55*s}q{-.5*s} {-.1*s} {-.45*s} {-.7*s}q{.25*s} {.35*s} {.62*s} {.32*s}zM{x+.5*s} {y-.55*s}q{.5*s} {-.1*s} {.45*s} {-.7*s}q{-.25*s} {.35*s} {-.62*s} {.32*s}z" fill="{INK}"/><path d="M{x-.6*s} {y-.4*s}a{.6*s} {.58*s} 0 0 1 {1.2*s} 0q0 {.3*s} {-.2*s} {.4*s}v{.3*s}h{-.8*s}v{-.3*s}q{-.2*s} {-.1*s} {-.2*s} {-.4*s}z" fill="{CREAM}"/><circle cx="{x-.25*s}" cy="{y-.32*s}" r="{.16*s}" fill="{INK}"/><circle cx="{x+.25*s}" cy="{y-.32*s}" r="{.16*s}" fill="{INK}"/><path d="M{x-.18*s} {y+.3*s}v{-.18*s}M{x} {y+.3*s}v{-.18*s}M{x+.18*s} {y+.3*s}v{-.18*s}" stroke="{INK}" stroke-width="{.06*s}"/>'
def boat(x, y, s): return f'<path d="M{x-1.1*s} {y}h{2.2*s}q{-.2*s} {.55*s} {-.7*s} {.55*s}h{-.9*s}q{-.45*s} 0 {-.6*s} {-.55*s}z" fill="#9a5b33"/><path d="M{x} {y-.08*s}v{-1.7*s}l{1*s} {1.55*s}z" fill="{CREAM}"/><path d="M{x-.1*s} {y-.08*s}v{-1.45*s}l{-.8*s} {1.35*s}z" fill="{HOT}"/><path d="M{x-1.6*s} {y+.62*s}h{1.2*s}M{x+.2*s} {y+.72*s}h{1.5*s}" stroke="{FOAM}" stroke-width="{.09*s}" stroke-linecap="round"/>'
def bubble(cx, cy, w, h, tail, grow=0):
    """圆角的对话框，左下角拖一个尖"""
    r = random.Random(5); pts = []
    for i in range(44):
        a = 2 * math.pi * i / 44; c, s = math.cos(a), math.sin(a); k = 1 + (r.random() - .5) * .035; e = .62
        pts.append((cx + math.copysign(abs(c) ** e, c) * (w + grow) * k, cy + math.copysign(abs(s) ** e, s) * (h + grow) * k))
    i = min(range(44), key=lambda j: abs(pts[j][0] - (cx - w * .42)) + (0 if pts[j][1] > cy else 1e6)); x, y = pts[i]
    pts[i:i+1] = [(x + w * .16, y), (x + tail * .1, y + tail * .25), (x - tail * .62 - grow * .9, y + tail + grow * .9), (x - tail * .4 - grow * .5, y + tail * .3), (x - w * .1 - grow * .3, y)]
    return smooth(pts)
def draw(W, H, layout):
    r = random.Random(3); L = layout; cx, cy, w, h, tail = L["isle"]; o = [f'<rect width="{W}" height="{H}" fill="{SEA}"/>']
    for i in range(70): x, y, l = r.random() * W, r.random() * H, 18 + r.random() * 46; o.append(f'<path d="M{x:.0f} {y:.0f}q{l/4:.0f} -7 {l/2:.0f} 0t{l/2:.0f} 0" stroke="{DEEP}" stroke-width="4" fill="none" stroke-linecap="round"/>')
    o.append(f'<path d="{bubble(cx+14,cy+20,w,h,tail,34)}" fill="{DEEP}"/><path d="{bubble(cx,cy,w,h,tail,32)}" fill="{FOAM}"/><path d="{bubble(cx,cy+6,w,h,tail,14)}" fill="{SHADE}"/><path d="{bubble(cx,cy,w,h,tail,14)}" fill="{SAND}"/><path d="{bubble(cx,cy,w,h,tail*.62,-22)}" fill="{DARK}"/><path d="{bubble(cx,cy-8,w,h,tail*.5,-30)}" fill="{LEAF}"/>')
    # 岛上铺满的叶子，压成两色，给木牌当底
    for i in range(L.get("leaves", 60)):
        a, k = r.random() * 6.283, r.random() ** .5 * .8; x = cx + math.copysign(abs(math.cos(a)) ** .62, math.cos(a)) * w * k; y = cy + math.copysign(abs(math.sin(a)) ** .62, math.sin(a)) * h * k + 14; o.append(bush(x, y, 74 + r.random() * 40, [DARK, DARK, LIME, "#3b9150"][i % 4], i, 7))
    for a in L["back"]: o.append(palm(*a))
    for k, ch in enumerate("神秘导语"): x, y, rot = L["tiles"][k]; o.append(tile(x, y, L["r"], ch, rot))
    for x, y, bw, c, s in L["front"]: o.append(bush(x, y, bw, c, s))
    o.append(chest(*L["chest"])); o.append(skull(*L["skull"]) if L["skull"][2] else ""); o.append(boat(*L["boat"]))
    for x, y, bw, c, s in L["over"]: o.append(bush(x, y, bw, c, s))
    # 油墨没印匀的细点
    return f'''<!doctype html><meta charset=utf-8><style>@font-face{{font-family:T;src:url(data:font/ttf;base64,{font})}}body{{margin:0;background:{SEA}}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><defs><filter id="ink" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 .95 0 0 0 0 .82 0 0 0 9 -5.7"/></filter><filter id="rough" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="8"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></defs><g filter="url(#rough)">{"".join(o)}</g><rect width="{W}" height="{H}" filter="url(#ink)" opacity=".16"/></svg>'''
WIDE = dict(isle=(560, 318, 440, 176, 120), r=112, tiles=[(258, 300, -4), (454, 366, 3), (654, 296, -2), (852, 360, 4)], back=[(150, 240, 150, -34), (560, 232, 172, 28), (986, 252, 160, 36)], front=[(330, 486, 116, LIME, 4), (770, 494, 120, LIME, 5)], chest=(560, 512, 58), skull=(948, 250, 0), boat=(1010, 566, 40), over=[(482, 526, 88, DARK, 8), (640, 526, 92, LIME, 9)])
CARD = dict(isle=(360, 262, 278, 194, 104), r=104, leaves=48, tiles=[(182, 186, -4), (360, 262, 3), (538, 178, -2), (538, 382, 4)], back=[(80, 190, 118, -20), (360, 138, 118, 14), (648, 190, 118, 20)], front=[(300, 430, 110, LIME, 4)], chest=(208, 420, 60), skull=(0, 0, 0), boat=(640, 498, 28), over=[(130, 440, 92, DARK, 8), (290, 440, 84, LIME, 9)])
def shoot(name, W, H, layout):
    with tempfile.TemporaryDirectory() as t:
        t = pathlib.Path(t); (t / "a.html").write_text(draw(W, H, layout), "utf8")
        subprocess.run([sys.argv[2], "--headless", "--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=2", f"--window-size={W},{H}", f"--screenshot={t/'a.png'}", (t / "a.html").as_uri()], check=True, capture_output=True)
        Image.open(t / "a.png").convert("RGB").resize((W, H), Image.LANCZOS).save(root / "apps/web/public/assets/hall" / name, quality=86, method=6)
shoot("ld-wide.webp", 1120, 630, WIDE); shoot("ld-card.webp", 720, 540, CARD)
