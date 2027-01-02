"""百万美金标题字：得意黑（Smiley Sans，OFL）的子集。改了界面文字就重跑：python3 scripts/bw-art/font.py SmileySans-Oblique.ttf
字体在 https://github.com/atelier-anchor/smiley-sans/releases"""
import glob, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(root + '/apps/web/src/bw/*.ts*') + [root + '/packages/millions/src/data.ts', root + '/packages/millions/src/engine.ts', root + '/apps/web/src/TokenRoomLifecycle.tsx'])
text = re.sub(r'/\*.*?\*/|//[^\n"`]*\n', '', text, flags=re.S)
names = re.findall(r'"([^"]+)"', re.search(r'names = \[(.*?)\]', open(root + '/apps/server/src/bw-rooms.ts', encoding='utf8').read())[1])
chars = ''.join(sorted(set(re.findall(r'[^\x00-\x1f]', text)) | set(''.join(names)) | set('出局0123456789+−-/,.:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ')))
f = TTFont(sys.argv[1]); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'palt']; s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
out = root + '/apps/web/public/assets/bw/title.woff2'; subset.save_font(f, out, o); print(len(chars), '字', os.path.getsize(out) // 1024, 'KB')
