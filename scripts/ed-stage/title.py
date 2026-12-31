"""重做标题字体：把界面用到的字从 ZCOOL XiaoWei 里挑出来，存成 title.woff2。
用法：python3 scripts/ed-stage/title.py ZCOOLXiaoWei-Regular.ttf
字体里「回」是一团黑，「术」看着像「市」，这里各修一笔。"""
import glob, re, sys
from fontTools import subset
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
OUT = "apps/web/public/assets/ed/title.woff2"
text = "".join(open(p, encoding="utf8").read() for p in glob.glob("apps/web/src/ed/*.ts*") + glob.glob("packages/eternal-decks/src/*.ts"))
keep = "".join(map(chr, TTFont(OUT).getBestCmap())) + "".join(re.findall("[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]", text))
opts = subset.Options(); font = TTFont(sys.argv[1]); s = subset.Subsetter(opts); s.populate(text=keep); s.subset(font)
glyf, name, src = font["glyf"], font.getBestCmap(), TTFont(sys.argv[1]); shapes, names = src.getGlyphSet(), src.getBestCmap()
# 术：用「木」加上原来那一点
def contours(ch):
    pen = DecomposingRecordingPen(shapes); shapes[names[ord(ch)]].draw(pen); out = []
    for op, a in pen.value:
        if op == "moveTo": out.append([])
        out[-1].append((op, a))
    return out
def box(c):
    p = [q for _, a in c for q in a if q]; return min(x for x, _ in p), max(x for x, _ in p), min(y for _, y in p)
pen, wood = TTGlyphPen(None), contours("木")
for c in wood + [c for c in contours("术") if box(c)[2] > 500 and box(c)[1] - box(c)[0] < 200]:
    for op, a in c: getattr(pen, op)(*a)
# 回：原来的字少一个洞，方向也乱，照原来的尺寸重画四个方框
back = TTGlyphPen(None)
for x0, y0, x1, y1, solid in ((165, -20, 855, 738, 1), (248, 92, 770, 686, 0), (358, 220, 664, 558, 1), (424, 272, 598, 504, 0)):
    p = [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]; p = p if solid else p[::-1]
    back.moveTo(p[0]); [back.lineTo(q) for q in p[1:]]; back.closePath()
b = name[ord("回")]; glyf[b] = back.glyph(); font["hmtx"][b] = (font["hmtx"][b][0], 165)
k = name[ord("术")]; glyf[k] = pen.glyph(); font["hmtx"][k] = (font["hmtx"][k][0], min(box(c)[0] for c in wood))
font.flavor = "woff2"; font.save(OUT); print(len(name), "个字")
