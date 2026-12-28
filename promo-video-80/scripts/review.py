from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import sys,json,os
os.chdir(Path(__file__).resolve().parents[1])
for id in sys.argv[1:]:
 t=json.load(open('.tmp/'+id+'-times.json'))
 idx=list(range(0,len(t),max(1,len(t)//20)))
 out=Image.new('RGB',(5*162,((len(idx)+4)//5)*365),'#222222')
 for i,j in enumerate(idx):
  a=Image.open(f'.tmp/{id}-seq/{j}.jpg')
  a.thumbnail((160,345))
  x=i%5*162;y=i//5*365
  out.paste(a,(x,y));ImageDraw.Draw(out).text((x,y+345),f'{j}   {t[j]}')
 out.save('.tmp/'+id+'.jpg',quality=88)