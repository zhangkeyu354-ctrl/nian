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
 p='keyframes/'+id+'.jpg' if k<0 else f'.tmp/{id}-seq/{k}.jpg'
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
def scene(t):
 if t<3:
  n=int(t*2);s=t*2-n
  id,k,y,zoom,angle=[('az',-1,.395,1.19,3),('dy',18,.537,1.6,-6),('lv',-1,.48,1.16,2),('gm',0,.51,1.2,-4),('tc',-1,.53,1.22,2),('hg',72,.445,1.14,0)][n]
  a=clip(id,k,y,zoom+.10*ease(s),angle*(1-s*.45))
  if n>=2:
   a=(a*.72).astype('uint8')
   a=title(a,'80 款',55-540*(1-ease((t-1)*6)),353,174,ink,gold,5)
   a=title(a,'桌游',244+570*(1-ease((t-1.26)*6)),580,140,ink,cream,-4)
  return a
 if t<5.5:
  s=t-3
  i=np.interp(s,[0,.46,.60,.89,1.06,1.46,1.55,2.18,2.49],[60,64,66,69,72,72,73,75,77])
  a=tween('hg',i,.465,1+.012*ease(s))
  a=title(a,'德国心脏病',38,118,61,ink,gold,-2)
  if s>1:a=title(a,'五个了！快拍！',56-420*(1-ease((s-1)*7)),875,43,ink,cream,3,True)
  return a
 if t<8:
  s=t-5.5
  i=np.interp(s,[0,.43,.55,1.25,1.53,1.8,2.49],[8,11,14,19,22,27,31])
  a=tween('dy',i,.536,1.31+.19*ease(s*.7),-5+4*ease(s/2))
  a=title(a,'小动物大眼萌',93,246,68,ink,'#ffb2ba',4)
  if s>.45:a=title(a,'狮子要不要？' if s<1.52 else '换成猴子啦！',40,855,45,ink,gold,-3,True)
  return a
 if t<10:
  s=(t-8)/2
  a=shot('az',-1,.482+.021*s,1.01+.018*s)
  return title(a,'花砖物语',74,863,81,cream,'#185396',4)
 if t<12:
  s=(t-10)/2
  a=tween('tc',18+45*s,.566,1.01+.018*ease(s),0)
  return title(a,'巨嘴鸟',231,155,83,ink,'#ffad57',-4)
 if t<13.5:
  s=(t-12)/1.5
  a=shot('lv',-1,.491+.02*s,1.015,0)
  dice=shot('lv',-1,.646,1.40,-2,.45+.1*s)
  mask=Y>944-X*.07
  a[mask]=dice[mask]
  a[abs(Y-944+X*.07)<6]=(72,206,255)
  return title(a,'拉斯维加斯',42,148,65,ink,gold,0)
 s=(t-13.5)/2
 a=shot('gm',0,.494,1.025+.016*ease(s),0)
 return title(a,'璀璨宝石',62,122,77,cream,'#873e30',4)
Y,X=np.ogrid[:H,:W]
def render(i):
 t=i/60
 a=scene(t)
 for j in [180,330,480,600,720,810]:
  if j-5<=i<j+5:
   q=(i-j+5)/10
   m=(((X-360)**2+(Y-992)**2)**.5-1080*q) if j in [330,600,810] else X+Y*.24-1040*q
   a=scene((j-1)/60);b=scene(j/60)
   a[m<0]=b[m<0];a[abs(m)<7]=(72,206,255)
 return a
if 'test' not in sys.argv:
 proc=subprocess.Popen([ff,'-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','720x1280','-r','60','-i','-','-i','.tmp/mix.wav','-c:v','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','out/小样_v1.mp4'],stdin=subprocess.PIPE)
 for i in range(930):
  proc.stdin.write(render(i).tobytes())
  if i%120==0:print(i,flush=True)
 proc.stdin.close();assert proc.wait()==0
cap=cv.VideoCapture('out/小样_v1.mp4')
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
 cv.imwrite(f'.tmp/check{page}.jpg',sheet)
