# 重新截取字体：python trial/stage/font.py
# 扫一遍游戏里写到的字，从网站自带的站酷快乐体（拆成一百多小块）里挑出来，拼成 font.woff2。缺字会列出来。
import glob, io, os, re, sys
from fontTools.merge import Merger, Options as MO
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
sys.stdout.reconfigure(encoding="utf-8"); here = os.path.dirname(os.path.abspath(__file__)); pkg = os.path.join(here, "..", ".."); fonts = os.path.join(pkg, "..", "..", "apps", "web", "public", "fonts")
def round_zero(font):
    """原字体的 0 是方的，像缺字的框，换成手画的椭圆。"""
    import math
    from fontTools.pens.ttGlyphPen import TTGlyphPen
    pen = TTGlyphPen(None)
    for a, b, way in ((262, 366, -1), (178, 280, 1)):
        q = [(way * i / 28 * 2 * math.pi) for i in range(28)]
        pts = [(round(326 + math.cos(k) * a * (1 + 0.02 * math.sin(2 * k + 0.6)) + math.sin(k) * 14), round(358 + math.sin(k) * b * (1 + 0.015 * math.cos(3 * k)))) for k in q]
        pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
    n = font.getBestCmap()[ord("0")]; font["glyf"][n] = pen.glyph(); font["hmtx"][n] = (652, 64)

text = ""
for f in glob.glob(os.path.join(pkg, "src", "*.ts")) + glob.glob(os.path.join(pkg, "trial", "*.ts")) + glob.glob(os.path.join(here, "*.ts")) + glob.glob(os.path.join(pkg, "..", "..", "apps", "web", "src", "rt", "*.tsx")) + [os.path.join(pkg, "trial", "index.html")]:
    s = open(f, encoding="utf8").read(); text += re.sub(r"/\*[\s\S]*?\*/|(?<![:\"'`])//[^\n]*|<style>[\s\S]*?</style>", "", s)
want = {ord(c) for c in text if ord(c) > 0x7e and not c.isspace()} | set(range(0x20, 0x7f))
parts, got = [], set()
for f in sorted(glob.glob(os.path.join(fonts, "zcool-kuaile-*.woff2"))):
    t = TTFont(f); have = (want - got) & set(t.getBestCmap())
    if not have: continue
    o = Options(); o.layout_features = []; o.hinting = False; o.name_IDs = [1, 2]; o.notdef_outline = True; o.drop_tables += ["GSUB", "GPOS", "GDEF", "vhea", "vmtx", "DSIG"]
    s = Subsetter(o); s.populate(unicodes=have); s.subset(t); t.flavor = None; b = io.BytesIO(); t.save(b); b.seek(0); parts.append(b); got |= have
out = Merger(MO(drop_tables=["meta"])).merge(parts); round_zero(out); out.flavor = "woff2"; out.save(os.path.join(here, "font.woff2"))
print(len(got), "字", os.path.getsize(os.path.join(here, "font.woff2")), "字节，缺：", "".join(chr(c) for c in sorted(want - got)))
