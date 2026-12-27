"""霞鹜漫黑子集：界面用字、牌名和叫法全收，剩下的地方装常用字，玩家自己写的吊牌也少缺字。
用法：python3 scripts/mz-art/font.py LXGWMarkerGothic-Regular.ttf（v1.016，OFL）
"""
from pathlib import Path
import json, sys, tempfile
from fontTools import subset
from fontTools.ttLib import TTFont
root = Path('apps/web/public/mz')
must = set(''.join((root / f).read_text(encoding='utf8') for f in ['online.html', 'control.js', 'table.js']))
must |= set(Path('packages/not-a-hat/src/bot.ts').read_text(encoding='utf8')) | set(Path('apps/web/src/mz/Mz.tsx').read_text(encoding='utf8'))
for line in Path('packages/not-a-hat/src/data.ts').read_text(encoding='utf8').splitlines():
    if line.startswith('{'):
        c = json.loads(line.rstrip(',')); must |= set(c['name'] + ''.join(c['aliases']))
# GB2312 一级字按拼音排，不分常用程度；这里用一份手写的常用字
common = '的一是了我不人在他有这个上们来到时大地为子中你说生国年着就那和要她出也得里后自以会家可下而过天去能对小多然于心学么之都好看起发当没成只如事把还用第样道想作种开手十用主行方又如前所本见经头面起公同三已老从动两长知民样现分将外但身些与高意进把法此实回二理美点月明其种声全工己话儿者向情部正名定女问力机给等几很业最间新什打便位因重被走电四第门相次东政海口使教西再平真听世气信北少关并内加化由却代军产入先山五太水万市眼体别处总才场师书比住员九笑性通目华报立马命张活难神数件安表原车白应路期叫死常提感金何更反合放做系计或司利受光王果亲界及今京务制解各任至清物台象记边共风战干接它许八特觉望直服毛林题建南度统色字请交爱让认算论百吃义科怎元社术结六功指思非流每青管夫连远资队跟带花快条院变联言权往展该领传近留红治决周保达办运武半候七必城父强步完革深区即求品士转量空甚众技轻程告江语英基派满式李息写呢识极令黄德收脸钱党倒未持取设始版双历越史商千片容研像找友孩站广改议形委早房音火际则首单据导影失拿网香似斯专石若兵弟谁校读志飞观争究包组造落视济喜离虽坏兰哥姐妹爸妈爷奶叔阿姨宝贝糖甜酸辣咸饭菜肉酒茶奶油雪冰雨云星亮黑蓝绿紫粉灰胖瘦高矮圆扁破旧怪坐睡跑跳唱喝玩哭闹臭脏湿软硬热冷帅丑懒笨傻偷穿戴洗切剪敲骑'
font = subset.load_font(sys.argv[1], subset.Options())
have = set(map(chr, TTFont(sys.argv[1]).getBestCmap()))
print('原字体没有：', ''.join(sorted(c for c in must - have if c > ' ')))
extra = [c for c in dict.fromkeys(common) if c in have and c not in must]
out = root / 'hand.woff2'
while True:
    o = subset.Options(); o.flavor = 'woff2'
    f = subset.load_font(sys.argv[1], o); s = subset.Subsetter(o); s.populate(text=''.join(sorted(must)) + ''.join(extra)); s.subset(f); subset.save_font(f, str(out), o)
    if out.stat().st_size <= 120 * 1024: break
    assert extra, '必须的字已经超过 120 KB'
    extra = extra[:int(len(extra) * .85)]
print(len(must), '个必须的字，另加', len(extra), '个常用字，', out.stat().st_size, '字节')
