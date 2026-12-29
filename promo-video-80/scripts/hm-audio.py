from hmbeat import *
import json,re
sr=48000
dur=10
def run(args):
 return sp.run([ff,'-hide_banner','-nostats','-y']+args,capture_output=True,check=True).stderr.decode(errors='replace')
def meter(args):
 st=run(args+['-af','loudnorm=I=-14:LRA=7:TP=-1.8:print_format=json','-f','null','-'])
 return json.loads(st[st.rfind('{'):st.rfind('}')+1])
def norm(a):
 return a/(np.max(abs(a))+1e-8)
def real(file):
 return mono('../apps/web/public/assets/'+file,sr).astype(float)
def swell(seconds,seed):
 # Short leaf rustle on the matte edge; no pitched notes.
 x=np.random.default_rng(seed).normal(0,1,int(seconds*sr))
 u=np.linspace(0,1,len(x))
 return norm(sig.sosfilt(sig.butter(2,[300,3800],fs=sr,output='sos',btype='band'),x)*np.sin(np.pi*u)**2.3)
def mix(k):
 loc,tempo={'A':(82.46,124.48),'B':(74.42,120)}[k]
 # Align the 13th pulse to the centre of the 33-frame transition.
 ratio=120/tempo
 offset=loc-(379/60-6)*ratio
 file='music/hm-dy/'+(k if k=='A' else 'B2')+'.ogg'
 x=mono(file,sr)
 # Preserve pitch while bringing the two takes onto the same grid.
 fx='highpass=f=140,lowpass=f=6800,equalizer=f=1900:t=q:w=1:g=-3.5,afftdn=nr=9:nf=-32:tn=1,atempo=%.9f'%ratio
 if k=="B":fx="highpass=f=35"
 run(['-ss',str(offset-.5*ratio),'-i',file,'-t','11.4','-ar',str(sr),'-ac','1','-af',fx,'-f','f32le','.tmp/hm-music-'+k+'.f32'])
 b=np.fromfile('.tmp/hm-music-'+k+'.f32',np.float32)
 on=attacks(sig.resample_poly(b,1,3))
 target=379/60
 p=int((target+.5)*100)
 pick=(p-7+np.argmax(on[p-7:p+8])+2)/100
 begin=round((pick-target)*sr)
 b=b[begin:begin+dur*sr].astype(float)
 print(k,'onset',pick,'trim',begin/sr,'tempo',tempo,'attack at',(pick-begin/sr)*60)
 b=b/(np.std(b)+1e-9)*.112
 t=np.arange(len(b))/sr
 b*=np.minimum(1,t/.018)*np.minimum(1,(dur-t)/.33)**1.4
 b*=1-.23*sum(np.exp(-((t-q)/.16)**2) for q in [1.30,3.33,6.32,8.13,9.39])
 a=np.stack([b,b],axis=1)
 def put(x,pos,vol,pan=0):
  x=norm(x);n=round(pos*sr)
  x=x[:min(len(x),len(a)-n)]*vol
  x*=np.minimum(1,np.arange(len(x))[::-1]/800)
  a[n:n+len(x)]+=x[:,None]*np.sqrt([1-pan,1+pan])
 hm=lambda x:real('hm/sfx/'+x+'.wav')
 put(swell(.52,5),.42,.031)
 put(hm('place'),78/60,.48)
 put(real('cc0/sfx/bookFlip2.mp3'),115/60,.19,-.15)
 put(real('cc0/sfx/casino_cardSlide1.mp3'),2.65,.15)
 put(hm('settle'),195/60,.35)
 put(hm('complete'),3.64,.28)
 put(swell(.56,11),6.03,.136,-.12)
 put(swell(.36,19),6.21,.065,.32)
 put(real('cc0/sfx/casino_cardSlide1.mp3'),6.79,.21,.18)
 bank=real('dy/sound.mp3')
 put(bank[int(sr*1.31):int(sr*1.93)],487/60,.42,.1)
 put(swell(.71,47),8.18,.046,-.3)
 put(real('cc0/sfx/casino_cardSlide1.mp3'),9.16,.18,-.34)
 path='.tmp/story-'+k
 a=(np.tanh(a*1.18)/1.18)
 a.astype('f').tofile(path+'.f32')
 args=['-f','f32le','-ar',str(sr),'-ac','2','-i',path+'.f32']
 measure=meter(args)
 gain=-14.05-float(measure['input_i'])
 run(args+['-af',f'volume={gain}dB,alimiter=limit=0.775:attack=4:release=70:level=false:latency=true','-c:a','pcm_s24le',path+'.wav'])
 data=dict(sourceBPM=tempo,sourceStart=offset,atempo=ratio,transitionBeatFrame=round((pick-begin/sr)*60,3),meter=meter(['-i',path+'.wav']))
 print(k,data['meter']['input_i'],data['meter']['input_tp'])
 return data
if __name__=='__main__':
 meta=json.load(open('.tmp/story-audio.json'))
 meta['B']=mix('B')
 meta['B']['file']='B2.ogg'
 json.dump(meta,open('.tmp/story-audio.json','w'),indent=2)
