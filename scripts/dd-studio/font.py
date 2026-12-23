"""秒懂的标题字：站酷快乐体（OFL，https://github.com/google/fonts/tree/main/ofl/zcoolkuaile）的子集，含词库和界面里的所有字。
词库加词、界面加标题后重跑：pip install fonttools brotli；python scripts/dd-studio/font.py <ZCOOLKuaiLe-Regular.ttf>"""
import glob, os, sys, tempfile
from fontTools import subset
from fontTools.ttLib import TTFont

src = sys.argv[1]; repo = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
text = open(f"{repo}/packages/doodle-dash/src/words.ts", encoding="utf8").read()
text = text[text.index("const RAW"):text.index("export interface")]
for f in glob.glob(f"{repo}/apps/web/src/dd/*.ts*"): text += open(f, encoding="utf8").read()
chars = {c for c in text if ord(c) > 32} | {chr(c) for c in range(33, 127)}
have = TTFont(src).getBestCmap()
print(len(chars), "个字；字体里没有：", "".join(sorted(c for c in chars if ord(c) not in have)))
subset.main([src, "--unicodes=" + ",".join(f"{ord(c):x}" for c in chars), "--flavor=woff2", "--layout-features=", f"--output-file={repo}/apps/web/public/assets/doodle-dash/kuaile.woff2"])
