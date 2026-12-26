"""《聪明绝顶》用的三种字，只留用到的字。
  pip install fonttools brotli
  python3 scripts/clever-art/font.py <存放 ttf 的目录>
目录里要有（都在 github.com/google/fonts 的 ofl/ 下，开源许可）：
  ZCOOLQingKeHuangYou-Regular.ttf  只用在大标题。小字难认，7 像 1，所以不收数字
  LXGWMarkerGothic-Regular.ttf     按钮、区名、奖励格这些小字
  BarlowCondensed-Bold.ttf         印在盘上的数字
  CaveatBrush-Regular.ttf          玩家写上去的数字
改了界面文字后重跑；换了内容要改文件名（v1 → v2）。
"""
import glob, os, re, sys
from fontTools import subset

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
web = root + '/apps/web/public/clever'
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(web + '/*.js') + glob.glob(web + '/*.html'))
han = ''.join(sorted(set(re.findall(r'[\u4e00-\u9fff，。、；：？！（）·]', text))))

def cut(src, dst, chars):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'tnum', 'lnum']
    f = subset.load_font(os.path.join(sys.argv[1], src), o)
    miss = [c for c in chars if ord(c) not in f.getBestCmap()]
    s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
    subset.save_font(f, web + '/art/' + dst, o)
    print(dst, len(chars), '字，缺', miss)

cut('ZCOOLQingKeHuangYou-Regular.ttf', 'title-v2.woff2', ''.join(sorted(set('聪明绝顶终局结算点站第掷狐狸快车银盘选骰准备再额外行动领取黄蓝绿橙紫粉灰青棕白重收抛光改点任连锁最后一轮轮到你了'))))
cut('LXGWMarkerGothic-Regular.ttf', 'label-v2.woff2', han)
cut('BarlowCondensed-Bold.ttf', 'num-v1.woff2', ''.join(map(chr, range(32, 127))) + '×≥≤−±½·–')
cut('CaveatBrush-Regular.ttf', 'hand-v1.woff2', '0123456789+-')
