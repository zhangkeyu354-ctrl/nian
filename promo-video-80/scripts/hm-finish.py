from pathlib import Path
import shutil,json,os,sys
import numpy as np,cv2 as cv
os.chdir(Path(__file__).resolve().parents[1])
def read(x):return json.loads(Path(x).read_text(encoding='utf-8-sig'))
def save(x,r):Path(x).write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
audit=read('out/hm_自查.json')
assert audit['samePicture'] and not any(audit['actionDuplicates'].values())
assert all(o['audio']['dBTP']<-1 for o in audit['outputs'].values())
assert len(audit['preEncodeGameLumaDiff'])==600
for k,c in audit['camera'].items():print(k,c['peakTravel'][:3])
items=read('games.json')
for k,v,n,base,idx,triplet,effect,moment in [
 ('hm','hm-clean',396,0,326,[0,78,323],'从企鹅落位的六边形向外展开，接到大眼萌的眼睛牌背','把岩石拖到两格水域旁，第一只企鹅落在岩石上，动物得分加 4。'),
 ('dy','dy-story',237,363,145,[4,50,208],'跟随鳄鱼、猴子和左牌堆，停在叼牌结果','鳄鱼叼走七七两只螃蟹之间的猴子，左边牌堆从 23 张变为 24 张。')]:
 if k=='dy':continue
 g=next(x for x in items if x['id']==k)
 for ext in ['mp4','json']:
  src=Path('.tmp/takes')/(v+'.'+ext)
  shutil.copyfile(src,Path('raw')/src.name)
 source=read('raw/'+v+'.json')
 assert len(source['track'])==source['frames'] and not [i for i in source['duplicates'] if i<n]
 assert source['shot']['ordinal']==1 and not any('企鹅 完成' in e['state'] for e in source['events'])
 cap=cv.VideoCapture('raw/'+v+'.mp4')
 cap.set(1,idx);ok,img=cap.read();cap.release()
 assert ok
 cv.imwrite('keyframes/'+v+'.jpg',img,[cv.IMWRITE_JPEG_QUALITY,97])
 if 'beforeStory' not in g:g['beforeStory']={s:g.get(s) for s in ('keyframe','video','timestamps','sample','highlight','frame','resolution','intro','status','moment')}
 g.update(video='raw/'+v+'.mp4',timestamps='raw/'+v+'.json',keyframe='keyframes/'+v+'.jpg',resolution=str(source['width'])+'×'+str(source['height']),fps=60,highlight=round(idx/60,4),frame=idx,captureTime=round(idx/60,4),status='精彩瞬间',moment=moment,storySample=[base/60,(base+n)/60],sourceInOutFrames=[0,n-1],cause=round(triplet[0]/60,4),action=round(triplet[1]/60,4),result=round(triplet[2]/60,4),effect=effect,storyTimeline={s:round((base+i)/60,4) for s,i in zip(['cause','action','result'],triplet)},transition={'to':'dy','frames':[363,395],'seconds':.55,'style':'六边形扩展'} if k=='hm' else None)
save('games.json',items)
for k,d in audit['outputs'].items():print(k,d['decodedFrames'],d['audio'],d['repeats'][:12])
print('zero game area diff', [i for i,v in enumerate(audit['preEncodeGameLumaDiff']) if v==0])
def sheet():
 c=cv.VideoCapture('out/样段_音乐A.mp4')
 a=[]
 # Read actual delivered frames, including the high-motion area around the reveal.
 idx=[0,28,59,63,78,114,128,145,159,176,195,203,224,247,250,284,323,342,361,366,371,375,378,381,384,387,390,395,415,446,476,487,505,520,537,550,565,581,599]
 while len(idx)<40:idx.insert(-1,590)
 for i in range(600):
  ok,b=c.read();assert ok
  if i in idx:
   x=cv.resize(b,(216,384),interpolation=cv.INTER_AREA)
   cv.putText(x,str(i),(5,18),0,.52,(255,255,255),1,cv.LINE_AA);a.append(x)
 c.release()
 grid=np.vstack([np.hstack(a[i:i+5]) for i in range(0,40,5)])
 cv.imencode('.jpg',grid,[cv.IMWRITE_JPEG_QUALITY,94])[1].tofile('out/hm_抽帧.jpg')
 cv.imwrite('.tmp/filmchecked.jpg',cv.resize(grid,(760,2162),interpolation=cv.INTER_AREA))
sheet()

