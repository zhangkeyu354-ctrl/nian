from hmfilm import *
from importlib import import_module
from hmbeat import *
import hashlib
def met(file):
 s=sp.run([ff,'-hide_banner','-nostats','-i',file,'-af','loudnorm=I=-14:TP=-1:LRA=7:print_format=json','-f','null','-'],capture_output=True,check=True).stderr.decode(errors='replace')
 v=json.loads(s[s.rfind('{'):s.rfind('}')+1])
 return {'LUFS':float(v['input_i']),'dBTP':float(v['input_tp'])}
def mux(v,a,out):
 sp.run([ff,'-loglevel','error','-y','-i','.tmp/'+v+'.mp4','-i','.tmp/'+a+'.wav','-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',out],check=True)
def assess(path,n):
 c=cv.VideoCapture(path)
 assert (int(c.get(3)),int(c.get(4)),int(c.get(5)))==(1080,1920,60)
 delta=[None];play=[None];dups=[];low=255
 sha=hashlib.sha256()
 for i in range(n):
  ok,b=c.read();assert ok
  sha.update(b)
  low=min(low,float(cv.mean(b[cap:])[1]))
  if i:
   d=cv.absdiff(prev,b)
   delta.append(round(sum(cv.mean(d)[:3])/3,5))
   play.append(round(sum(cv.mean(d[cap:])[:3])/3,5))
   if play[-1]==0:dups.append(i)
  prev=b
 assert not c.read()[0];c.release()
 high=sorted(range(1,n),key=lambda i:play[i],reverse=True)[:12]
 print(path,len(delta),'dups',dups[:10],'largest',[(i,play[i]) for i in high[:6]],'min',min(play[1:]))
 return dict(file=path,decodedFrames=n,fps=60,resolution=[1080,1920],sha256DecodedVideo=sha.hexdigest(),audio=met(path),meanAbsBGR=delta,gameAreaMeanAbsBGR=play,repeats=dups,maxDiffFrames=high,lowestGreenMean=round(low,3))
def calc(k,n,origin):
 tr=[];vx=[];speeds=[];acc=[]
 for i in range(n):
  cx,top,z=camera(k,i)
  if i:
   dx=(lx-cx)*z
   dy=(ly-top)*z+(H-cap)*.5*(z/lz-1)
   vx.append((dx,dy))
   speeds.append(math.hypot(dx,dy))
   if i>=2:acc.append(math.dist(vx[-1],vx[-2]))
  tr.append([round(cx,5),round(top,5),round(z,6)])
  lx,ly,lz=cx,top,z
 peaks=sorted([j for j in range(1,n-2) if speeds[j]>=speeds[j-1] and speeds[j]>speeds[j+1]],key=lambda j:speeds[j],reverse=True)[:5]
 def note(i):
  if k=='dy':
   return '由鳄鱼移向七七的猴子' if i<117 else '沿猴子飞行方向跟至左牌堆'
  return '放岩石' if i<82 else '选卡' if i<145 else '从手牌跟向落点' if i<248 else '留出企鹅站稳的时间'
 return dict(key='cx、top 为视口 CSS 像素，z 为每个 CSS 像素占用的输出像素。位移追踪上一帧画面中心对应的同一游戏点。',sampleStartFrame=origin,camera=tr,peakTravel=[dict(frame=origin+j+1,pixels=round(speeds[j],3),reason=note(j+1)) for j in peaks],maxCenterPxPerFrame=round(max(speeds),4),maxAcceleration=round(max(acc),4),maximumSourceScale=round(max(z/(tracks()[i]['lens']['d'] if k=='hm' else 4) for i,(x,y,z) in enumerate(tr)),5))
def meta():
 stats={'范围':'仅本次第一件。帧号从 0 开始，秒数按 60 帧换算。首帧差异为空。','sound':load('.tmp/story-audio.json'),'camera':{},'sources':{}}
 for k,file,n,offset in [('hm',hd,396,0),('dy',dd,237,363)]:
  d=load(file.with_suffix('.json'))
  assert d['width']==1560 and d['height']==(3360 if k=='hm' else 3376)
  stats['camera'][k]=calc(k,n,offset)
  trim=[x for x in d['duplicates'] if 0<x<n]
  bad=[v['i'] for v in d['events'] if v['i']<n and any(x in v['state'] for x in ('离线','时间到','电脑代走','加载中','断开连接'))]
  stats['sources'][k]=dict(file='raw/'+file.stem+'.mp4',size=[1560,d['height']],used=[0,n-1],rawIdenticalNeighbors=trim,elapsedMs=d['elapsedMs'],invalidTextFrames=bad,track='raw/'+file.stem+'.json')
  assert not bad
 stats['transition']={'frames':[363,395],'duration':.55,'origin':'企鹅入住的岩石格','type':'旋转六边形扩展遮罩，金色切边','inputFrames':{'hm':[363,395],'dy':[0,32]},'summary':'两个实录层每帧均顺序前进。只在换场时使用遮罩，结果展示结束后才开始。'}
 t=tracks()
 assert len(t)==396
 detail=[i for i,v in enumerate(t) if v['detail']]
 assert 0<len(detail)<=30
 assert not any(v['banner'] for v in t)
 start=next(i for i,v in enumerate(t) if v['landing'] and v['landing']['clock']>0)-1
 end=next(i for i,v in enumerate(t) if v['landing'] and v['landing']['clock']>=619.99)
 assert (start,end)==(248,323) and 30<=363-end<=48
 im=Image.open('../apps/web/public/assets/hm/animals/20.webp').convert('RGBA')
 l,u,r,b=im.getchannel('A').getbbox()
 painted=[];blocked={};points=0;rects=[]
 for i in range(start,363):
  v=t[i];cx,top,z=camera('hm',i)
  x,y,w,h=v['animal']
  a=540+z*(x-cx);f=(y-top)*z
  rects.append([round(q,1) for q in (a,f,a+w*z,f+h*z)])
  if i<=end:
   painted.append(h*z*(b-u)/im.height)
   assert len(v['hits'])==15
   points+=15
  if v['blockers'] or titlebox('hm',i):blocked[i]=v['blockers']
 print('landing',start,end,min(painted),'blocked',list(blocked.items())[:4],'xy',np.min(rects,0),np.max(rects,0))
 assert min(painted)>=320 and not blocked
 assert all(a>=0 and f>=0 and x<=1080 and y<=1920 for a,f,x,y in rects)
 stats['landing']=dict(shot=load(hd.with_suffix('.json'))['shot'],animation='hm-animal-land',frames=[start,end],firstNonzeroOpacity=next(i for i in range(start,end+1) if float(t[i]['landing']['opacity'])>0),nativeDurationMs=620,speed=.5,holdFrames=[end,362],holdSeconds=round((363-end)/60,4),detailFrames=[detail[0],detail[-1]],detailSeconds=len(detail)/60,minimumPaintedHeightPx=round(min(painted),2),blockedFrames=blocked,blockedCount=len(blocked),elementsFromPointChecks=points,method='逐帧检查企鹅图像范围内 3×5 个采样点。另查游戏弹卡、详情、提示、浮分、拖影、飞行图片、其他动物与企鹅边界交集，含不接收指针事件的图层。高度按原图非透明区域折算。加分动画在飞行期间播完，落地从透明起势帧算至站稳。',spriteBoundsTo362=rects)
 stats['composition']=dict(visibleGameRatio=1,gameRows=[0,1919],headerHeight=0,titleHeight=108,titleHeightRatio=108/1920,titleBoxes={k:[[i,*titlebox(k,i)] for i in range(n) if titlebox(k,i)] for k,n in [('hm',396),('dy',237)]},method='各自按局部帧号计，文字无底板，跟随木纹或桌布。落地及站稳期间无标题。')
 if Path('.tmp/aperture.json').exists():
  masks=load('.tmp/aperture.json')
  assert len(masks)==33 and all(a>0 and b>0 for _,a,b in masks)
  stats['transition']['pixels_frame_outbound_inbound']=masks
 assert all(not v['rawIdenticalNeighbors'] for v in stats['sources'].values())
 return stats
if __name__=='__main__':
 stats=meta()
 stats['outputs']={}
 for k,v,a,name,n in [('hm','solo','hm-solo','hm_成品',396),('A','duo','story-A','样段_音乐A',600),('B','duo','story-B','样段_音乐B',600)]:
  path='out/'+name+'.mp4'
  mux(v,a,path)
  r=assess(path,n)
  stats['outputs'][k]=r
  print(k,r['audio'])
 stats['samePicture']=stats['outputs']['A']['sha256DecodedVideo']==stats['outputs']['B']['sha256DecodedVideo']
 stats['preEncodeGameLumaDiff']=[None]+load('.tmp/diffs.json')
 stats['actionDuplicates']={k:[i for i in r['repeats'] if 9<=i<=355 or 363<=i<600] for k,r in stats['outputs'].items()}
 Path('out/hm_自查.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2),encoding='utf8')
 assert stats['samePicture'] and not any(stats['actionDuplicates'].values())
 assert all(x['audio']['dBTP'] < -1 for x in stats['outputs'].values())

