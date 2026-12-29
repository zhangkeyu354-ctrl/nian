from pathlib import Path
from PIL import Image,ImageFont,ImageDraw
import cv2 as cv,numpy as np,math,os,subprocess as sp,json,sys
from functools import lru_cache
os.chdir(Path(__file__).resolve().parents[1])
cv.setNumThreads(3)
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
W,H,cap=1080,1920,0
hd=Path('.tmp/takes/hm-clean')
dd=Path('.tmp/takes/dy-story')
def load(f):return json.loads(Path(f).read_text(encoding='utf8'))
def e(x):
 x=max(0,min(1,x));return x*x*x*(10+x*(-15+6*x))
def ramp(x,a,b):return e((x-a)/(b-a))
def km(x,ks):
 for (l,v),(r,w) in zip(ks,ks[1:]):
  if x<=r:return v+(w-v)*ramp(x,l,r)
 return ks[-1][1]
def prior_camera(k,i):
 if k=='hm':
  scale=km(i,[(0,2.79),(22,2.87),(77,3.39),(112,2.83),(151,2.84),(174,2.79),(209,2.95),(267,3.77),(284,3.73),(324,2.87),(343,2.88),(395,3.98)])
  left=195
  top=km(i,[(0,255),(58,257),(100,253),(138,254),(175,256),(211,254),(268,253),(324,251),(350,252),(395,255)])
  top+=2.2*np.sin((i-78)*.62)*np.exp(-max(0,i-78)/5) if i>=78 else 0
 else:
  scale=km(i,[(0,3.95),(46,2.90),(114,3.40),(138,3.45),(184,3.84),(236,3.99)])
  left=km(i,[(0,251),(45,203),(115,222),(136,221),(188,158),(236,153)])
  top=km(i,[(0,362),(38,272),(112,38.6),(136,38.6),(195,201),(236,234)])
 left=max(540/scale,min(390-540/scale,left))
 top=max(0,min(844-1590/scale,top))
 return [left,top,scale]
# Full-height camera, measured in the site's CSS coordinates.
from scipy.interpolate import PchipInterpolator
_curve=PchipInterpolator(
 [0,25,78,112,144,172,194,207,215,223,238,248,270,302,323,363,395],
 [[195,490,2.8],[195,486,2.84],[195,478,2.97],[195,487,2.85],
  [195,497,2.82],[181,551,3.47],[170,585,3.94],[200,543,4.93],
  [233,500,5.47],[248,462,5.97],[249.6,439,7.92],[249.6,431,9.48],[249.6,433,9.68],[249.6,436,9.47],[249.6,439,9.14],[249.6,473,7.73],[249.6,475,8.13]])
def camera(k,i):
 if k=='hm':
  x,cy,z=map(float,_curve(i))
  return x,cy-960/z,z
 scale=km(i,[(0,3.95),(46,2.92),(114,3.78),(138,3.83),(184,3.87),(236,3.99)])
 left=km(i,[(0,251),(45,203),(115,220),(136,218),(188,158),(236,153)])
 top=km(i,[(0,307),(43,166),(112,38.5),(136,38.5),(195,190),(236,210)])
 return max(540/scale,min(390-540/scale,left)),max(0,min(844-1920/scale,top)),scale

def font(name,size):
 f=ImageFont.truetype('.tmp/'+name+'.ttf',size)
 if name=='body':f.set_variation_by_axes([780])
 return f
def ink(d,x,y,txt,f,col,stroke=0,outline=None):
 l,t,r,b=f.getbbox(txt)
 d.text((round(x-l),round(y-(b+t)/2)),txt,font=f,fill=col,stroke_width=stroke,stroke_fill=outline)
@lru_cache(2)
def nameplate(k):
 # No background. Two lines of ink anchored to clear wood or felt.
 hm=k=='hm'
 w=220 if hm else 260
 im=Image.new('RGBA',(w,108));d=ImageDraw.Draw(im)
 for text,y,face,color in [('自然和弦' if hm else '小动物大眼萌',31,font('title',50 if hm else 41),'#fff6d8'),('这片山归我了' if hm else '别叼我的！',83,font('body',30),'#ffdb82')]:
  l,t,r,b=face.getbbox(text)
  ink(d,(w-r+l)/2+1,y+2,text,face,'#311e11',2,'#311e11')
  ink(d,(w-r+l)/2,y,text,face,color,1,'#332019')
 return cv.cvtColor(np.asarray(im),cv.COLOR_RGBA2BGRA)
def titlebox(k,i):
 cx,y,s=camera(k,i)
 if k=='hm':
  x0,y0=54,616
  alpha=ramp(i,-8,8)*(1-ramp(i,96,112))
 else:
  x0,y0=195,443
  alpha=ramp(i,23,36)*(1-ramp(i,82,94))
 if alpha<=0:return None
 z=nameplate(k)
 h,w=z.shape[:2]
 return (round(540+s*(x0-cx)-w/2),round(s*(y0-y)-h/2),w,h,alpha)
@lru_cache(1)
def tracks():return load(hd.with_suffix('.json'))['track']
def plane(k,i,b):
 mid,y,s=camera(k,i)
 l=tracks()[i]['lens'] if k=='hm' else dict(d=4,x=0,y=0,width=390,height=844)
 density=l['d']
 assert s<=density and mid-540/s>=l['x']-.01 and mid+540/s<=l['x']+l['width']+.01 and y>=l['y'] and y+H/s<=l['y']+l['height']+.01,(i,l,mid,y,s)
 M=np.array([[s/density,0,540-s*(mid-l['x'])],[0,s/density,-s*(y-l['y'])]],np.float64)
 v=cv.warpAffine(b,M,(W,H),flags=cv.INTER_LINEAR,borderMode=cv.BORDER_REPLICATE)
 box=titlebox(k,i)
 if box:
  x,t,w,h,a=box
  assert x>=0 and t>=160 and x+w<=930 and t+h<=1520,(k,i,box)
  pic=nameplate(k)
  part=v[t:t+h,x:x+w]
  opacity=pic[:,:,3:4].astype('f')*(a/255)
  part[:]=pic[:,:,:3]*opacity+part*(1-opacity)
 return v
aperture=[]
def merge(a,b,i):
 # Rounded hexagonal reveal, projected out of the occupied mountain.
 p=(i+1)/34
 u=p*p*(3-2*p)
 mid,y,s=prior_camera('hm',363+i)
 cx=540+145*u;cy=330+(344-y)*s+227*u
 alpha=.14*math.sin(p*math.pi)
 pts=np.array([(math.cos(j*math.pi/3+alpha),math.sin(j*math.pi/3+alpha)) for j in range(6)])
 pts[:,1]*=.83+.15*u
 def mask(r):
  z=np.zeros((H,W),np.uint8)
  cv.fillConvexPoly(z,np.round((pts*r+[cx,cy])*16).astype('int32'),255,lineType=cv.LINE_AA,shift=4)
  return z
 # Normalize the aperture to the furthest actual corner at this orientation.
 # Keep both shots visible until the last transition frame, including on 9:16.
 corners=np.array([[0.,0.],[W-1.,0.],[0.,H-1.],[W-1.,H-1.]])-[cx,cy]
 normals=np.roll(pts,-1,axis=0)-pts
 normals=np.stack((normals[:,1],-normals[:,0]),axis=-1)
 bounds=np.sum(normals*pts,axis=1)
 reach=np.max((corners@normals.T)/bounds)
 radius=reach*u
 edge=math.sin(math.pi*p)**1.6
 outer=mask(radius+47*edge);inner=mask(radius)
 assert cv.countNonZero(outer)<H*W and cv.countNonZero(inner)>0
 aperture.append([363+i,H*W-cv.countNonZero(outer),cv.countNonZero(inner)])
 result=a.copy()
 # Continuous, antialiased cut edge. The image behind it keeps advancing.
 for r,col in [(radius+47*edge,(36,79,36)),(radius+36*edge,(96,213,255)),(radius+24*edge,(75,143,104)),(radius,(0,0,0))]:
  m=mask(r)
  if r==radius:cv.copyTo(b,m,result)
  else:result[m>0]=col
 # Subpixel coverage along both sides of the moving edge.
 blur=cv.GaussianBlur(result,(7,7),1.35)
 border=cv.subtract(mask(radius+51*edge+4),mask(radius-4))
 cv.copyTo(blur,border,result)
 return result
def encoder(path):
 return sp.Popen([ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','1080x1920','-r','60','-i','pipe:0','-c:v','libx264','-threads','4','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',path],stdin=sp.PIPE)
def render(preview=False):
 p,q=cv.VideoCapture(str(hd.with_suffix('.mp4'))),cv.VideoCapture(str(dd.with_suffix('.mp4')))
 if not preview:
  hm=encoder('.tmp/solo.mp4');full=encoder('.tmp/duo.mp4')
 check=[0,47,79,103,128,145,195,212,248,275,323,361,368,373,377,381,384,392,413,440,468,490,518,546,579,599]
 selected=[];stats=[];prev=None
 for i in range(600):
  if preview and i not in check:continue
  if i<396:
   if preview:p.set(cv.CAP_PROP_POS_FRAMES,i)
   ok,frame=p.read();assert ok
   a=plane('hm',i,frame)
   if not preview:hm.stdin.write(a.tobytes())
  if i>=363:
   if preview:q.set(cv.CAP_PROP_POS_FRAMES,i-363)
   ok,frame=q.read();assert ok
   b=plane('dy',i-363,frame)
  out=a if i<363 else b if i>=396 else merge(a,b,i-363)
  if i in check:
   pic=cv.resize(out,(216,384),interpolation=cv.INTER_AREA)
   cv.putText(pic,str(i),(2,15),0,.5,(255,255,255),1)
   selected.append(pic)
  if not preview:
   full.stdin.write(out.tobytes())
   v=cv.cvtColor(out[cap:],cv.COLOR_BGR2GRAY)
   if prev is not None:stats.append(round(float(cv.absdiff(prev,v).mean()),5))
   prev=v
   if i%120==0:print(i,flush=True)
 if not preview:
  for proc in [hm,full]:proc.stdin.close();assert proc.wait()==0
  Path('.tmp/diffs.json').write_text(json.dumps(stats))
  Path('.tmp/aperture.json').write_text(json.dumps(aperture))
 p.release();q.release()
 for j in [0,12]:
  cols=selected[j:j+12]
  cv.imwrite('.tmp/film%d.jpg'%j,np.vstack([np.hstack(cols[z:z+4]) for z in range(0,12,4)]),[cv.IMWRITE_JPEG_QUALITY,94])
 cv.imwrite('.tmp/end.jpg',np.hstack(selected[-2:]))
if __name__=='__main__':render('--preview' in sys.argv)

