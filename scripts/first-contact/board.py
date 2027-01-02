"""把三版截图拼成对比图。 python3 board.py 截图目录 输出目录"""
import sys; from PIL import Image
S,D=sys.argv[1]+'/',sys.argv[2]+'/'; nm=dict(enamel='甲_金丝珐琅',stone='乙_彩绘石刻',clay='丙_彩泥剧场')
for k,v in (('phone','三版对比_手机_地球人'),('alien','三版对比_手机_外星人')):
    o=Image.new('RGB',(3*780+80,1688),'#fff')
    for i,s in enumerate(nm): o.paste(Image.open(f'{S}{s}_{k}.png').convert('RGB'),(i*820,0))
    o.save(D+v+'.jpg',quality=90)
o=Image.new('RGB',(1440,2720),'#fff')
for i,(s,n) in enumerate(nm.items()):
    a=Image.open(f'{S}{s}_desk.png').convert('RGB'); a.save(D+n+'_电脑.jpg',quality=88); o.paste(a.resize((1440,900)),(0,i*910))
    Image.open(f'{S}{s}_phone.png').convert('RGB').save(D+n+'_手机.jpg',quality=90)
o.save(S+'desk.png')
