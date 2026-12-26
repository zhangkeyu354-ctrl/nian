"""大厅标题字（站酷庆科黄油体，OFL）的子集。

上新游戏或改大厅标题后，apps/web/test/hall-title-font.test.ts 会提示缺字，这时重跑：
  pip install fonttools brotli
  python3 scripts/hall-title/font.py <ZCOOLQingKeHuangYou-Regular.ttf>
原字体：https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou
字体换了内容要改文件名（title-v18 → v19），不然手机会继续用缓存里的旧字体。
"""
import json, os, re, sys
from fontTools import subset

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
hall = open(root + '/apps/web/src/GameHall.tsx', encoding='utf8').read()
titles = re.findall(r'\{ id: "[^"]+".*?\btitle: ?"([^"]+)"', hall)
ui = '再来一局公开房间大厅我的收藏最近玩过全部游戏选一款更新公告开房间设置更多加入玩家群建议反馈支持我们怎么用房间聊天今晚积分'
letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz !'
# 数字不收：这款字体的 7 看起来像 1，「Flip 7」会认错
chars = ''.join(sorted(set(''.join(titles) + ui + letters) - set('0123456789')))
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']
f = subset.load_font(sys.argv[1], o)
have = set(f.getBestCmap())
missing = [c for c in chars if ord(c) not in have]
s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
subset.save_font(f, root + '/apps/web/public/assets/brand/title-v18.woff2', o)
with open(root + '/scripts/hall-title/chars.json', 'w', encoding='utf8') as out:
    json.dump({'chars': chars, 'missing': ''.join(missing)}, out, ensure_ascii=False, indent=1); out.write('\n')
print(len(titles), '款', len(chars), '字；原字体没有：', missing)
