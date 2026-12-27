"""化妆舞会标题字：思源宋体（OFL）最粗一档的子集。改了界面文字就重跑：python scripts/mascarade/font.py C:/Windows/Fonts/NotoSerifSC-VF.ttf"""
import glob, os, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(root + '/apps/web/src/mq/*.ts*') + [root + '/packages/mascarade/src/data.ts'])
text = re.sub(r'/\*.*?\*/|//[^\n"`]*\n', '', text, flags=re.S)
names = re.findall(r'"([^"]+)"', re.search(r'names = \[(.*?)\]', open(root + '/apps/server/src/mq-rooms.ts', encoding='utf8').read())[1])
chars = ''.join(sorted(set(re.findall(r'[^\x00-\x1f]', text)) | set(''.join(names)) | set('0123456789+-/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ')))
f = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': 900})
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'palt']; s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
out = root + '/apps/web/public/assets/mq/title.woff2'; subset.save_font(f, out, o); print(len(chars), '字', os.path.getsize(out) // 1024, 'KB')
