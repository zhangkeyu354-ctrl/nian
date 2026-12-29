from pathlib import Path
import numpy as np, subprocess as sp,os,scipy.signal as sig
os.chdir(Path(__file__).resolve().parents[1])
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
def mono(file,sr=16000):
 return np.frombuffer(sp.check_output([ff,'-v','error','-i',str(file),'-ac','1','-ar',str(sr),'-f','f32le','-']),np.float32)
def attacks(x):
 # 100 Hz frame clock; positive spectral flux
 y=np.lib.stride_tricks.sliding_window_view(x,640)[::160]
 mag=np.abs(np.fft.rfft(y*np.hanning(640)))[:,4:170]
 return np.maximum(0,np.diff(np.log1p(mag*3),axis=0)).mean(1)
if __name__=='__main__':
 for k in ['B2']:
  x=mono('music/hm-dy/'+k+'.ogg')
  a=attacks(x);print(k,len(x)/16000)
  best=[]
  for start in range(2,int(len(x)/16000)-14,2):
   f=a[100*start:100*start+1200]
   f=f-f.mean()
   ac=sig.correlate(f,f)[len(f)-1:];ac/=ac[0]
   L=35+np.argmax(ac[35:67])
   for frames in np.arange(L-1,L+1.05,.1):
    offsets=np.arange(int(frames))
    strength=np.stack([np.interp(i+np.arange(20)*frames,np.arange(len(f)),f) for i in offsets])
    m=strength.mean(1).argmax()
    best.append((round(strength.mean(1)[m]/f.std()+ac[L],3),round(start+(m+2)*.01,3),round(6000/frames,2),round(ac[L],2)))
  choices=[]
  for row in sorted(best,reverse=True):
   if all(abs(row[1]-v[1])>9 for v in choices):choices.append(row)
   if len(choices)>6:break
  print([[float(t) for t in x] for x in choices])
  pass #print('opening',[(p+2)/100 for p in sig.find_peaks(a[:1600],distance=19,prominence=np.std(a)*1.6)[0]][:42])

