"""把「化妆会」加进大厅标题字体：title-v22 → title-v23。

做「化妆舞会」时手边没有原字体文件，所以从站内同一款字体（站酷庆科黄油体，OFL）的另一个子集里取「化」「会」，
「妆」用「状」的左半边和「好」的女字旁拼成。以后有原字体，直接跑 font.py 就行，不需要这个脚本。
  python scripts/hall-title/add-mq.py
"""
import json, os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
web = root + '/apps/web/public/assets/'
src = TTFont(web + 'xiabaiwang-v4/radio-display.woff2')
dst = TTFont(web + 'brand/title-v22.woff2')
gs, cmap = src.getGlyphSet(), src.getBestCmap()


def contours(ch):
    pen = DecomposingRecordingPen(gs); gs[cmap[ord(ch)]].draw(pen); out = []
    for op in pen.value:
        if op[0] == 'moveTo': out.append([])
        out[-1].append(op)
    return out


def xs(c): return [p[0] for _, a in c for p in a if p]


def build(parts):
    pen = TTGlyphPen(None)
    for cs, m in parts:
        t = TransformPen(pen, m)
        for c in cs:
            for op, a in c: getattr(t, op)(*a)
    return pen.glyph()


same = (1, 0, 0, 1, 0, 0)
left = [c for c in contours('状') if max(xs(c)) < 290]
good = contours('好'); mid = min(min(xs(c)) for c in good) + 330
girl = [c for c in good if max(xs(c)) <= mid]
a, b = min(min(xs(c)) for c in girl), max(max(xs(c)) for c in girl)
k = (717 - 299) / (b - a)
print('女字旁', a, b, '横向放大', round(k, 2), [(min(xs(c)), max(xs(c))) for c in good])
new = {'化': build([(contours('化'), same)]), '会': build([(contours('会'), same)]), '妆': build([(left, same), (girl, (k, 0, 0, 1, 299 - a * k, 0))])}
order = dst.getGlyphOrder()
for ch, g in new.items():
    name = 'uni%04X' % ord(ch)
    if name not in order: order.append(name)
    dst['glyf'].glyphs[name] = g; g.recalcBounds(dst['glyf']); dst['hmtx'][name] = (765, g.xMin)
    if 'vmtx' in dst: dst['vmtx'][name] = src['vmtx'][cmap[ord('化')]]
    for t in dst['cmap'].tables:
        if t.isUnicode(): t.cmap[ord(ch)] = name
dst.setGlyphOrder(order); dst['glyf'].glyphOrder = order; dst['maxp'].numGlyphs = len(order)
dst.flavor = 'woff2'; dst.save(web + 'brand/title-v23.woff2')
path = root + '/scripts/hall-title/chars.json'; d = json.load(open(path, encoding='utf8')); d['chars'] = ''.join(sorted(set(d['chars']) | set(new)))
with open(path, 'w', encoding='utf8', newline='\n') as f: json.dump(d, f, ensure_ascii=False, indent=1); f.write('\n')
