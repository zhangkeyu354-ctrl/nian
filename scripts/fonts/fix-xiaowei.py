"""站酷小薇体有 8 个字（回、徊、蛔、圃…）里面的框和外框方向一样，浏览器会填成实心方块，里面的小「口」也漏画了洞。
找出这些字，把里框方向改对、把「口」的洞补上，单独存成一个小字体，由 fonts/zcool-xiaowei.css 最后一段盖上去。
用法：pip install fonttools brotli shapely；python scripts/fonts/fix-xiaowei.py"""
import glob, os
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.basePen import decomposeQuadraticSegment
from shapely.geometry import Polygon
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/fonts")

def flat(c):
    p = []
    for op, a in c:
        if op in ("moveTo", "lineTo"): p.append(a[0])
        elif op == "qCurveTo":
            if a[-1] is None: return None
            for q, e in decomposeQuadraticSegment(a): s = p[-1]; p += [tuple((1 - t) ** 2 * s[i] + 2 * t * (1 - t) * q[i] + t * t * e[i] for i in (0, 1)) for t in (.25, .5, .75, 1)]
    return p
area = lambda p: sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2
glyphs, width, cmap = {}, {}, {}
for f in sorted(glob.glob(root + "/zcool-xiaowei-[0-9]*.woff2")):
    t = TTFont(f); gs = t.getGlyphSet(); head, hhea, os2 = t["head"], t["hhea"], t["OS/2"]
    for c, g in t.getBestCmap().items():
        if not 0x4e00 <= c <= 0x9fff or chr(c) in cmap: continue
        r = DecomposingRecordingPen(gs); gs[g].draw(r); cs, cur = [], []
        for v in r.value:
            cur.append(v)
            if v[0] in ("closePath", "endPath"): cs.append(cur); cur = []
        P = [flat(k) for k in cs]
        if any(p is None or len(p) < 3 for p in P): continue
        S = [Polygon(p).buffer(0) for p in P]; A = [area(p) for p in P]; bad = []
        # 从大到小看：紧挨着包住它的框和它同方向，就是画错了（框改过来以后，再里面的一层也要跟着看）
        for i in sorted(range(len(S)), key=lambda k: -S[k].area):
            up = [j for j, o in enumerate(S) if j != i and o.area > S[i].area and o.contains(S[i])]
            if up and (S[i].area > 6000 * (head.unitsPerEm / 1000) ** 2 or bad):
                j = min(up, key=lambda k: S[k].area)
                if A[i] * A[j] > 0: bad.append(i); A[i] = -A[i]
        if not bad: continue
        pen = TTGlyphPen(None)
        for i, k in enumerate(cs):
            q = ReverseContourPen(pen) if i in bad else pen
            for op, a in k: getattr(q, op)(*a)
        em = head.unitsPerEm / 1000
        for i, k in enumerate(S):  # 近似长方形的实心块就是漏了洞的「口」
            x0, y0, x1, y1 = k.bounds; w, h = x1 - x0, y1 - y0
            if (A[i] > 0) != (A[max(range(len(S)), key=lambda q: S[q].area)] > 0) or w < 180 * em or h < 130 * em or k.area < 0.8 * w * h: continue
            if any(j != i and k.contains(o) for j, o in enumerate(S)): continue
            a, b, d = min(74 * em, w * 0.24), min(46 * em, h * 0.2), min(96 * em, h * 0.34); q = [(x0 + a, y0 + d), (x1 - a, y0 + d), (x1 - a, y1 - b), (x0 + a, y1 - b)]
            if (area(q) > 0) == (A[i] > 0): q.reverse()
            pen.moveTo(tuple(map(round, q[0]))); [pen.lineTo(tuple(map(round, z))) for z in q[1:]]; pen.closePath()
        n = f"u{c:04X}"; glyphs[n] = pen.glyph(); width[n] = t["hmtx"][g]; cmap[c] = n
print(len(cmap), "".join(map(chr, sorted(cmap))))
fb = FontBuilder(head.unitsPerEm, isTTF=True); e = TTGlyphPen(None).glyph()
fb.setupGlyphOrder([".notdef", *glyphs]); fb.setupCharacterMap(cmap); fb.setupGlyf({".notdef": e, **glyphs}); fb.setupHorizontalMetrics({".notdef": (head.unitsPerEm, 0), **width})
fb.setupHorizontalHeader(ascent=hhea.ascent, descent=hhea.descent); fb.setupNameTable({"familyName": "ZCOOL XiaoWei Fix", "styleName": "Regular"}); fb.setupOS2(sTypoAscender=os2.sTypoAscender, sTypoDescender=os2.sTypoDescender, usWinAscent=os2.usWinAscent, usWinDescent=os2.usWinDescent); fb.setupPost()
fb.font.flavor = "woff2"; fb.save(root + "/zcool-xiaowei-fix.woff2")
css = os.path.join(root, "../../src/fonts/zcool-xiaowei.css"); s = open(css, encoding="utf8").read().split("/* 修正")[0].rstrip()
s += "\n\n/* 修正：下面这些字原字体的内框画反了，会显示成实心方块；由 scripts/fonts/fix-xiaowei.py 生成，要留在最后 */\n@font-face {\n  font-family: 'ZCOOL XiaoWei';\n  font-style: normal;\n  font-display: swap;\n  font-weight: 400;\n  src: url(/fonts/zcool-xiaowei-fix.woff2) format('woff2');\n  unicode-range: " + ",".join(f"U+{c:x}" for c in sorted(cmap)) + ";\n}\n"
open(css, "w", encoding="utf8").write(s)
