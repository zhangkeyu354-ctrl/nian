import os,subprocess,sys,json,math
from pathlib import Path
from functools import lru_cache
import cv2 as cv,numpy as np
from PIL import Image,ImageFont,ImageDraw
os.chdir(Path(__file__).resolve().parents[1])
cv.setNumThreads(2)
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
games={g['id']:g for g in json.load(open('games.json',encoding='utf8'))}
W,H=720,1280
cream='#fff4d6';ink='#162e2e';gold='#ffce48'
def ease(t):return 1-(1-min(1,max(0,t)))**3
@lru_cache(24)
def source(id,k):
 p=f'.tmp/motion-{id}/{k}.jpg'
 return cv.imread(p)
def shot(id,k,y,z=1,r=0,x=.5):
 a=source(id,k);h,w=a.shape[:2]
 M=cv.getRotationMatrix2D((x*w,y*h),r,z*W/w)
 M[:,2]+=[360-x*w,640-y*h]
 return cv.warpAffine(a,M,(W,H),borderMode=cv.BORDER_REPLICATE)
@lru_cache(40)
def badge(title,size,fg,bg,angle,body):
 f=ImageFont.truetype('.tmp/body.ttf' if body else '.tmp/title.ttf',size)
 if body:f.set_variation_by_axes([800])
 l,t,r,b=f.getbbox(title)
 w=r-l+54;h=b-t+39
 a=Image.new('RGBA',(w+10,h+12))
 d=ImageDraw.Draw(a)
 for dx,dy,c in [(6,8,ink),(0,0,bg)]:d.rounded_rectangle((dx,dy,w+dx,h+dy),radius=17,fill=c)
 d.text((26-l,18-t),title,font=f,fill=fg)
 return a.rotate(angle,Image.Resampling.BICUBIC,expand=True)
def title(frame,s,x,y,size,fg=ink,bg=cream,angle=0,body=False):
 a=badge(s,size,fg,bg,angle,body)
 im=Image.fromarray(frame[:,:,::-1]);im.paste(a,(int(x),int(y)),a)
 return np.asarray(im)[:,:,::-1].copy()
def clip(id,idx,y,z,r=0):return shot(id,idx,y,z,r)
def tween(id,i,y,z,r=0):
 a=shot(id,int(i),y,z,r);q=i%1
 return a if q<.5 else shot(id,int(i)+1,y,z,r)
def ix(t,times,frames):return int(round(np.interp(t,times,frames)))
def pane(id,k,cy,w,h,cx=.5,zoom=1):
 a=source(id,k);sh,sw=a.shape[:2];q=w/sw*zoom
 return cv.warpAffine(a,np.float32([[q,0,w/2-sw*cx*q],[0,q,h/2-sh*cy*q]]),(w,h),borderMode=cv.BORDER_REPLICATE)
def label(a,x,y,s,n,c,body=False):
 font=ImageFont.truetype('.tmp/body.ttf' if body else '.tmp/title.ttf',n)
 if body:font.set_variation_by_axes([820])
 im=Image.fromarray(a[:,:,::-1]);ImageDraw.Draw(im).text((x,y),s,font=font,fill=c,anchor='lm')
 return np.asarray(im)[:,:,::-1].copy()
def scene(t):
 if t<3:
  n=int(t*2);s=t*2-n
  id,start,end,y,z,x=[('az',155,166,.807,3.1,.724),('gm',8,22,.48,1.45,.53),('lv',265,311,.257,1.85,.68),('dy',24,39,.35,1.35,.54),('az',131,155,.829,2.82,.73),('hg',86,113,.576,1,.5)][n]
  a=shot(id,int(start+s*(end-start)),y,z+.07*ease(s),0,x)
  if t>=1:
   a=(a*.56).astype('uint8')
   a=title(a,'80 款',35-510*(1-ease((t-1)*6)),331,174,ink,gold,6)
   a=title(a,'桌游',224+570*(1-ease((t-1.22)*6)),557,140,ink,cream,-4)
  return a
 if t<5.5:
  s=t-3;k=ix(s,[0,.54,1,1.28,1.5,1.74,2.33,2.5],[74,92,120,130,136,144,158,164])
  q=ease((s-1.34)*3.7);z=1+.21*q
  a=shot('hg',k,.987-.411/z,z,0,.5+.077*q)
  if s<1.36:a=title(a,'德国心脏病',29,841,39,cream,ink,2)
  elif s<2.45:a=title(a,'五个了！快拍！',18,762,39,ink,gold,4)
  return a
 if t<8.5:
  u=t-5.5;k=ix(u,[0,.8,1.24,1.66,2.23,3],[5,16,26,31,36,60])
  q=ease(u*.87);v=min(1,max(0,(u-1.24)/1.04))
  z=2.01+.48*q-.81*v
  a=shot('dy',k,.216-.028*q+.185*v,z,0,.545+.07*q-.247*v)
  if u<1.25:a=title(a,'小动物大眼萌',50,858,51,cream,'#653359',-3)
  elif u>1.37:a=title(a,'别叼我的！',33,805,65,ink,gold,5)
  return a
 if t<11.5:
  u=t-8.5;k=ix(u,[0,.85,1.35,1.8,3],[27,53,64,78,129])
  a=shot('vault3',k,.526+.035*ease(u-1),1.02+.15*ease(u)-.16*ease(u-1.2))
  return title(a,'纸牌帮',210,129,61,ink,gold,-3)
 s=t-11.5
 a=shot('vault3',120,.53,1.1)
 def lay(pic,x,y):
  h,w=pic.shape[:2];l=max(0,x);r=min(720,x+w);u=max(y,0);v=min(1280,y+h)
  if r>l and v>u:a[u:v,l:r]=pic[u-y:v-y,l-x:r-x]
 k=ix(s,[0,1,2.25,4],[111,139,163,200])
 tile=pane('az',k,.829,720,423,.5,1)
 lay(tile,int(-720*(1-ease(s*4))),0)
 k=ix(s,[.32,.95,1.62,2.35,3.95],[1,9,19,33,63])
 card=pane('gm',k,.50,425,915,.524,1.34)
 lay(card,0,365+int(950*(1-ease((s-.27)*4))))
 k=ix(s,[.57,1.55,2.4,3.12,3.97],[85,149,227,296,346])
 money=pane('lv',k,.246,306,868,np.interp(k,[85,154,224,287,330],[.48,.28,.28,.72,.72]),2.98)
 lay(money,414+int(310*(1-ease((s-.52)*4))),412)
 if s>.18:a=title(a,'花砖物语',17,119,38,cream,ink,3)
 if s>.49:a=title(a,'璀璨宝石',33,385,43,ink,cream,-4)
 if s>.73:a=title(a,'拉斯维加斯',393,412,33,ink,gold,2)
 return a
Y,X=np.ogrid[:H,:W]
def render(i):
 a=scene(i/60)
 for j in [180,330,510]:
  if j-5<=i<j+5:
   q=(i-j+5)/10;m=(((X-360)**2+(Y-1100)**2)**.5-1190*q) if j==330 else X+Y*.24-1040*q
   a=scene((j-1)/60);b=scene(j/60)
   a[m<0]=b[m<0];a[abs(m)<7]=(72,206,255)
 return a
if 'test' not in sys.argv:
 proc=subprocess.Popen([ff,'-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','720x1280','-r','60','-i','-','-i','.tmp/mix3.wav','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-af','afade=t=out:st=15:d=0.5','-t','15.5','-c:a','aac','-b:a','192k','-movflags','+faststart','out/小样_v3.mp4'],stdin=subprocess.PIPE)
 for i in range(930):
  proc.stdin.write(render(i).tobytes())
  if i%120==0:print(i,flush=True)
 proc.stdin.close();assert proc.wait()==0
cap=cv.VideoCapture('out/小样_v3.mp4')
for page in range(2):
 sheet=np.zeros((4*338,4*190,3),np.uint8)
 for n in range(16):
  i=(page*16+n)*30
  if i>=930:break
  if 'test' in sys.argv:a=render(i)
  else:
   cap.set(1,i);ok,a=cap.read();assert ok
  y=n//4*338;x=n%4*190
  sheet[y:y+338,x:x+190]=cv.resize(a,(190,338),interpolation=cv.INTER_AREA)
 cv.imwrite(f'.tmp/v3check{page}.jpg',sheet)
