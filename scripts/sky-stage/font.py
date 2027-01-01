"""标题字体：把界面标题用到的字从得意黑（Smiley Sans，OFL）里挑出来，存成 title.woff2；数字用 B612（空客驾驶舱字体，OFL）。
用法：python3 scripts/sky-stage/font.py SmileySans-Oblique.ttf B612-Bold.ttf   改了标题文案要重跑
"""
import glob, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
src = "".join(open(f, encoding="utf8").read() for f in glob.glob("apps/web/src/sky/*.ts*") + ["packages/sky-team/src/data.ts", "packages/sky-team/src/scenarios.ts"])
han = "".join(sorted(set(re.findall(r"[\u3000-\u9fff\uff00-\uffef]", src))))
for f, out, text in [(sys.argv[1], "title", han + "".join(map(chr, range(32, 127)))), (sys.argv[2], "num", "0123456789+-−–/!. ABCDEFGHIJKLMNOPQRSTUVWXYZ")]:
    o = subset.Options(); o.flavor = "woff2"; font = subset.load_font(f, o); s = subset.Subsetter(o); s.populate(text=text); s.subset(font); subset.save_font(font, f"apps/web/public/assets/sky/{out}.woff2", o); print(out, len(text))
