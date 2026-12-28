# Scott Joplin, The Entertainer, John Stark & Son 1902, plate 10-4. Short arrangement.
import numpy as np,os,subprocess
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1])
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
sr=48000;mix=np.zeros((sr*16,2));rng=np.random.default_rng(1902)
def put(x,at,pan=0):
 i=round(at*sr);n=min(len(x),len(mix)-i)
 if n>0:mix[i:i+n]+=x[:n,None]*np.array([1-pan,1+pan])
def key(m,at,hold,vol):
 t=np.arange(int((hold+.19)*sr))/sr;fr=440*2**((m-69)/12)
 x=np.zeros_like(t)
 for h,v in enumerate([1,.47,.23,.13,.07,.045,.021,.016],1):
  phase=6.283185*fr*h*t*(1+.00012*h*h)
  x+=v*(np.sin(phase)+.43*np.sin(phase*1.0016))*np.exp(-t*(2.7+h*1.22))
 put(vol*x*np.minimum(1,520*t)*np.exp(-np.maximum(0,t-hold)*28),at,(m-60)*.009)
for i in range(32):
 at=i/2;t=np.arange(10800)/sr
 put(.24*np.sin(6.283*(56*t+2.65*(1-np.exp(-t*38))))*np.exp(-20*t),at)
 noise=rng.normal(size=len(t));put(np.diff(noise,prepend=0)*.041*np.exp(-61*t),at+.25,.28)
 if i%2:put(.073*noise*np.exp(-26*t),at,-.14)
# syncopated A strain, two four-bar phrases, return and cadence
mel=[62,63,64,72,0,64,72,0,64,72,0,0,0,72,74,75,76,72,74,76,0,71,74,0,72,0,0,0,0,0,0,0,
62,63,64,72,0,64,72,0,64,72,0,0,0,69,67,66,69,72,76,0,74,72,69,74,0,0,0,0,0,0,0,0]
mel=mel+mel[:32]+mel[:13]+[72,74,75,76,72,74,76,0,71,74,0,72,0,0,0,0,0,0,0]
for i,m in enumerate(mel):
 if m:
  h=.1 if i<127 and mel[i+1] else .29
  key(m,i/8,h,.14 if m<69 else .18)
  if m>=72:key(m-12,i/8,h,.061)
C=[52,55,60];G=[53,55,59];F=[53,57,60];D=[54,57,60]
for j,(bass,chord) in enumerate([(36,C),(43,C),(36,C),(43,G),(36,C),(43,C),(41,F),(38,D),(36,C),(43,C),(36,C),(43,G),(36,C),(41,F),(43,G),(36,C)]):
 key(bass,j,.24,.19);key(bass+12,j,.18,.08)
 for m in chord:key(m,j+.25,.115,.061);key(m,j+.75,.125,.062)
 key(43 if bass==36 else bass+5,j+.5,.18,.154)
for ch,delay in enumerate([.046,.064]):
 for dt,v in [(delay,.11),(.112,.065),(.174,.04)]:
  n=int(sr*dt);mix[n:,ch]+=v*mix[:-n,1-ch]
def export(path,x):
 subprocess.run([ff,'-loglevel','error','-y','-f','f32le','-ar','48000','-ac','2','-i','pipe:0','-af','loudnorm=I=-13.6:TP=-1.8:LRA=7','-ar','48000',path],input=x.astype('f').tobytes(),check=True)
export('music/Joplin-1902.wav',mix)
x=np.abs(np.diff(mix[:,0],prepend=0)).reshape(-1,240).mean(1);x-=x.mean()
print('BPM',12000/max(range(93,110),key=lambda i:x[:-i]@x[i:]))
for name,times,vol in [('flip',[.5,1,1.5,2,2.5,3,4,5.5,6.95,7.35,8.5,9.6,11.5,12,12.5,13.5,14.5],.34),('bell',[4.5],.74)]:
 a=np.fromfile('.tmp/'+name+'.f32','f')
 for t in times:put(a*vol/np.max(abs(a)),t)
for at in [9.9,10.12,10.34,12.3,13.35,14.15,14.65,15]:
 t=np.arange(9000)/sr;put(.23*np.sin(6.283*1540*t)*np.exp(-30*t)+.09*np.sin(6.283*2990*t)*np.exp(-50*t),at)
mix[15*sr:]*=np.linspace(1,0,sr)[:,None]
export('.tmp/mix3.wav',mix)