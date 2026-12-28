import numpy as np,os,subprocess
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1])
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
rate=48000
mix=np.frombuffer(subprocess.check_output([ff,'-v','error','-ss','48.015','-i','music/Daily Routine.mp3','-t','15.5','-f','f32le','-ar','48000','-ac','2','-']),np.float32).reshape(-1,2).copy()
mix*=.116/np.std(mix)
def fx(sound,t,level):
 a=np.fromfile('.tmp/'+sound+'.f32','f')
 i=int(t*rate)
 mix[i:i+len(a)]+=a[:,None]*level/np.max(abs(a))
for t in [.5,1,1.5,2,2.5,3,3.5,4,5.5,6,7,8,9.9,10.5,12,13.5]:fx('flip',t,.38)
fx('bell',4.5,.58)
for t in [9.4,10.95,12.2,14.26]:
 u=np.arange(9600)/48000; i=int(t*48000);mix[i:i+len(u)]+=(.26*np.sin(2*np.pi*1540*u)*np.exp(-u*42)+.16*np.sin(2*np.pi*3370*u)*np.exp(-u*60))[:,None]
mix[-24000:]*=np.linspace(1,0,24000)[:,None]
subprocess.run([ff,'-loglevel','error','-y','-f','f32le','-ar','48000','-ac','2','-i','pipe:0','-af','loudnorm=I=-13.45:TP=-1.7:LRA=7','-ar','48000','.tmp/mix2.wav'],input=mix.tobytes(),check=True)