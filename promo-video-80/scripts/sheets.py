from PIL import Image, ImageDraw, ImageFont,ImageOps
from pathlib import Path
import os,json,sys
os.chdir(Path(__file__).resolve().parents[1])
games=json.load(open('games.json',encoding='utf8'))
assert len({g['id'] for g in games})==len(games)==80
font=lambda n:ImageFont.truetype('.tmp/title.ttf',n)
def board(batch,num,review=False):
 cols=4
 out=Image.new('RGB',(cols*470+30,120+((len(batch)+3)//4)*1068),'#132e30')
 draw=ImageDraw.Draw(out)
 draw.text((42,26),'再来一局    /    实机画面',font=font(52),fill='#faf1d7')
 draw.text((1850,26),f'{num:02d}   /   07',anchor='ra',font=font(50),fill='#ffbc58')
 for i,g in enumerate(batch):
  x=42+i%cols*470;y=120+i//cols*1068
  title=g['title']
  sz=min(44, int(370/max(1,len(title))))
  draw.text((x,y),f"{games.index(g)+1:02d}",font=font(37),fill='#ffbc58')
  draw.text((x+60,y),title,font=font(sz),fill='white')
  if not g['keyframe']:continue
  a=Image.open(g['keyframe'])
  a=ImageOps.contain(a,(445,963),Image.Resampling.LANCZOS)
  out.paste(a,(x,y+58))
 if not review:out.save('out/总览_'+str(num)+'.jpg',quality=95,subsampling=0)
 out.thumbnail((880,1550))
 out.save('.tmp/grid'+str(num)+'.jpg',quality=93)
for i in range(0,80,12):board(games[i:i+12],i//12+1,'check' in sys.argv)
