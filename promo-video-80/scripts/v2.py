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
  id,start,end,y,z,r=[('dy',3,24,.423,1.095,0),('gm',6,23,.48,1.18,3),('lv',298,318,.435,1.19,-3),('az',124,149,.819,2.28,0),('dy',26,41,.476,1.06,-3),('hg',86,106,.478,1.06,0)][n]
  a=shot(id,int(start+s*(end-start)),y,z+.045*ease(s),r*(1-s*.5))
  if t>=1:
   a=(a*.61).astype('uint8')
   a=title(a,'80 款',35-510*(1-ease((t-1)*6)),331,174,ink,gold,6)
   a=title(a,'桌游',224+570*(1-ease((t-1.22)*6)),557,140,ink,cream,-4)
  return a
 if t<5.5:
  s=t-3
  k=ix(s,[0,.54,1,1.28,1.5,1.74,2.33,2.5],[74,92,120,130,136,144,158,164])
  a=np.full((1280,720,3),(51,55,17),np.uint8)
  w=562+int(10*ease(s));h=round(w*1.9)
  x=360-w//2
  a[188:188+h,x:x+w]=pane('hg',k,.548,w,h)
  if 1.22<s<1.93:
   radius=int(164*min(ease((s-1.22)*6),ease((1.93-s)*6)))
   bell=pane('hg',k,.915,340,340,.5,2.65)
   yy,xx=np.ogrid[:340,:340];dist=(yy-170)**2+(xx-170)**2
   region=a[590:930,59:399];region[dist<(radius+6)**2]=(72,206,255);region[dist<radius**2]=bell[dist<radius**2]
  a=label(a,96,141,'德国心脏病',72,gold)
  if s>1.22:a=label(a,427,141,'快拍！',49,cream,True)
  return a
 if t<8:
  s=t-5.5;k=ix(s,[0,.6,.98,1.48,1.92,2.5],[0,11,21,33,49,69])
  a=np.full((1280,720,3),(47,32,64),np.uint8)
  a=label(a,48,153,'小动物大眼萌',70,'#ffbfa2')
  a=label(a,447,156,'别叼我的！',32,cream,True)
  pic=pane('dy',k,.468,652,1200)
  im=Image.fromarray(pic[:,:,::-1]).convert('RGBA')
  im=im.rotate(3.8-2.1*ease(s*.65),Image.Resampling.BICUBIC,expand=True)
  bg=Image.fromarray(a[:,:,::-1]);bg.paste(im,(360-im.width//2,206),im)
  return np.asarray(bg)[:,:,::-1].copy()
 s=t-8
 a=shot("dy",69,.473,1.02);a[335:339]=[122,213,252];a[749:754]=[122,213,252]
 panels=[('az','花砖物语',.813,0,335,-.25,112,209,(120,70,23)),('gm','璀璨宝石',.49,339,410,0,3,42,(45,50,135)),('lv','拉斯维加斯',.215,754,526,.27,85,346,(48,86,35))]
 for j,(id,name,y,top,h,delay,k1,k2,color) in enumerate(panels):
  u=s-delay
  if id=='gm':k=ix(u,[0,1.7,2.7,4.5,6.98],[1,9,19,33,63])
  elif id=='az':k=ix(u,[0,1.8,3.9,6.9],[108,141,170,209])
  else:k=ix(u,[0,1,2,3.6,4.7,6.5],[48,100,161,239,291,346])
  offset=int(720*(1-ease(u*2.8)))
  bar=74 if j else 0
  if j==2:y=np.interp(k,[48,97,162,240,300,346],[.397,.345,.188,.206,.196,.176])
  pic=pane(id,k,y,720,h-bar,zoom=1 if not j else 1.04+.03*ease(u/5))
  layer=np.full((h,720,3),color,np.uint8)
  layer[bar:]=pic
  if j==0:layer=title(layer,name,9,115,34,cream,'#244878',0)
  else:layer=label(layer,360 if j==1 else 45,32,name,53,cream)
  if offset<720:
   dest=a[top:top+h]
   if j==1:dest[:,offset:]=layer[:,:720-offset]
   else:dest[:,:720-offset]=layer[:,offset:]
 return a
Y,X=np.ogrid[:H,:W]
def render(i):
 a=scene(i/60)
 for j in [180,330,480]:
  if j-5<=i<j+5:
   q=(i-j+5)/10;m=(((X-360)**2+(Y-1100)**2)**.5-1190*q) if j==330 else X+Y*.24-1040*q
   a=scene((j-1)/60);b=scene(j/60)
   a[m<0]=b[m<0];a[abs(m)<7]=(72,206,255)
 return a
if 'test' not in sys.argv:
 proc=subprocess.Popen([ff,'-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','720x1280','-r','60','-i','-','-i','.tmp/mix2.wav','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','out/小样_v2.mp4'],stdin=subprocess.PIPE)
 for i in range(930):
  proc.stdin.write(render(i).tobytes())
  if i%120==0:print(i,flush=True)
 proc.stdin.close();assert proc.wait()==0
cap=cv.VideoCapture('out/小样_v2.mp4')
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
 cv.imwrite(f'.tmp/v2check{page}.jpg',sheet)
