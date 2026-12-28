import os,json,re
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache
os.chdir(Path(__file__).resolve().parents[1])
games=json.loads(Path("games.json").read_text(encoding="utf8"))
hall=Path("../apps/web/src/GameHall.tsx").read_text(encoding="utf8").split("export const GAMES")[1].split("];")[0]
ids=re.findall(r'\{\s*id:\s*"([\w-]+)"[^}]*?title:\s*"([^"]+)"',hall)
print(len(ids),len(games),[(i,g['id']) for i,g in enumerate(games) if i>=len(ids) or ids[i]!=(g['id'],g['title'])])
def frame(g):
 a=Image.open(g['keyframe']).convert('RGB')
 w,h=a.size
 return a.crop(tuple(round(v*r) for v,r in zip(g.get('crop',[0,0,1,1]),[w,h,w,h])))
print([(g['id'],a.size) for g in games if (a:=frame(g)).width/a.height>.6])
assert ids==[(g["id"],g["title"]) for g in games] and len(set(ids))==80
@lru_cache(None)
def font(n,w):
 f=ImageFont.truetype('.tmp/body.ttf',n)
 f.set_variation_by_axes([w])
 return f
def txt(x,y,s,n,c,w=600,lim=3000):
 while draw.textlength(s,font=font(n,w))>lim:n-=1
 draw.text((x,y),s,c,font(n,w),anchor='lm')
cream='#fff4da';accent='#65e5c0';bg='#10292c'
last='mq rt az kb we dbd ca di'.split()
regular=[g['id'] for g in games if g['id'] not in last]
lookup={g['id']:(i,g) for i,g in enumerate(games,1)}
for page in range(7):
 img=Image.new('RGB',(2120,3690 if page<6 else 2920),bg)
 draw=ImageDraw.Draw(img)
 txt(50,86,'80 款桌游   /   实机关键帧',64,cream,900)
 txt(1660,90,'镜头初选     %02d   /   07'%(page+1),40,accent)
 draw.line((50,165,2070,165),fill='#47706d',width=3)
 def cell(k,x,y,w,h):
  i,g=lookup[k];a=frame(g)
  z=min(w/a.width,h/a.height)
  a=a.resize((round(a.width*z),round(a.height*z)),Image.Resampling.LANCZOS)
  draw.rounded_rectangle((x-6,y-6,x+w+6,y+h+6),14,'#193739')
  img.paste(a,(x+(w-a.width)//2,y+(h-a.height)//2))
  y+=h+43
  good=g['status']=='精彩瞬间'
  txt(x,y,'%02d'%i,28,accent,750)
  txt(x+50,y,g['title'],36,cream,850,w-159)
  draw.rounded_rectangle((x+w-96,y-23,x+w,y+23),10,accent if good else '#ffad71')
  txt(x+w-76,y,'精彩' if good else '待换',28,bg,850)
  s=g['moment'];n=0
  for j in range(2):
   while n<len(s) and draw.textlength(s[:n+1],font=font(25,480))<w:n+=1
   txt(x,y+52+37*j,s[:n] if not j else s,25,'#d0e0dc',480,w)
   s=s[n:];n=0
 if page<6:
  for j,k in enumerate(regular[page*12:page*12+12]):cell(k,50+513*(j%4),211+j//4*1160,481,984)
 else:
  cell('mq',50,211,920,520);cell('rt',1002,211,1068,520)
  cell('az',50,918,1120,810);cell('kb',1202,918,868,810)
  for j,k in enumerate(last[4:]):cell(k,50+513*j,1920,481,745)
 img.save(f'out/总览_{page+1}.jpg',quality=95,subsampling=0)
 img.thumbnail((680,1050));img.save(f'.tmp/grid{page+1}.jpg',quality=90)
 print(page+1,flush=True)
