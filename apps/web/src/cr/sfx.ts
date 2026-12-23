/** 胡闹咖啡厅的声音，全部现场合成：小铃铛、倒料、杯碟、脚步。跟全站声音开关走；只有自己的操作才震动。 */
import {soundOn} from "../drawing/feel.ts";
import {getHapticEnabled} from "../feel/haptic.ts";
let ctx:AudioContext|null=null,out:GainNode|null=null,noise:AudioBuffer|null=null;
function audio(){
 if(!soundOn()||document.hidden)return null;
 if(!ctx||ctx.state==="closed"){
  const A=window.AudioContext??(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!A)return null;
  ctx=new A();out=ctx.createGain();out.gain.value=.5;out.connect(ctx.destination);
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 }
 if(ctx.state!=="running")void ctx.resume().catch(()=>{});
 return ctx;
}
function tone(at:number,f:number,gain:number,decay:number,type:OscillatorType="sine",to=f){
 const o=ctx!.createOscillator(),g=ctx!.createGain();o.type=type;o.frequency.setValueAtTime(f,at);if(to!==f)o.frequency.exponentialRampToValueAtTime(to,at+decay);
 g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(gain,at+.004);g.gain.exponentialRampToValueAtTime(.0001,at+decay);o.connect(g).connect(out!);o.start(at);o.stop(at+decay+.03);
}
function air(at:number,gain:number,dur:number,from:number,to:number,q=1,attack=.005){
 const s=ctx!.createBufferSource(),b=ctx!.createBiquadFilter(),g=ctx!.createGain();s.buffer=noise;b.type="bandpass";b.Q.value=q;b.frequency.setValueAtTime(from,at);b.frequency.exponentialRampToValueAtTime(to,at+dur);
 g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(gain,at+attack);g.gain.exponentialRampToValueAtTime(.0001,at+dur);s.connect(b).connect(g).connect(out!);s.start(at,Math.random()*.4,dur+.05);
}
/** 柜台上的小铃 */
const bell=(t:number,f:number,g=.1,d=.8)=>{tone(t,f,g,d);tone(t,f*2.76,g*.35,d*.45);tone(t,f*5.4,g*.14,d*.2);};
/** 杯碟轻轻一碰 */
const clink=(t:number,f=2100,g=.06)=>{tone(t,f,g,.16);tone(t,f*1.52,g*.6,.1);air(t,g*.6,.02,4200,3000);};
const hz=(n:number)=>523*2**(n/12);
const UP=[0,2,4,7,9,12,14,16];
export type Cue="tap"|"step"|"undo"|"walk"|"pick"|"pour"|"water"|"ice"|"ready"|"empty"|"serve"|"slip"|"angry"|"coin"|"upgrade"|"cake"|"turn"|"reject"|"open"|"close"|"count"|"win"|"page";
export function cue(name:Cue,n=0){
 try{
  if(!audio())return;const t=ctx!.currentTime+.005,up=UP[n%UP.length]+12*Math.floor(n/UP.length);
  switch(name){
  case "tap":tone(t,520,.07,.06,"triangle",430);break;
  case "step":tone(t,hz(up-5),.09,.12,"triangle");air(t,.05,.03,1800,1200);break;
  case "undo":tone(t,420,.07,.09,"triangle",300);break;
  case "walk":air(t,.1,.05,700,380,.8,.002);tone(t,170,.08,.06,"sine",110);break;
  case "pick":tone(t,hz(up),.09,.14,"sine",hz(up+5));clink(t+.02,1900,.025);break;
  case "pour":air(t,.13,.22,900,1900,1.300,.04);tone(t+.05,310,.07,.17,"sine",520);break;
  case "water":for(let i=0;i<4;i++)tone(t+i*.045,700+i*110,.05,.06,"sine",980+i*120);break;
  case "ice":clink(t,2500,.07);clink(t+.07,2900,.05);break;
  case "ready":bell(t,hz(7),.09,.5);bell(t+.09,hz(12),.1,.7);tone(t+.13,760,.05,.16,"triangle",1050);break;
  case "empty":air(t,.12,.26,1600,500,1,.03);break;
  case "serve":clink(t,1800);bell(t+.06,hz(up+12),.13,1);break;
  case "slip":air(t,.12,.12,2400,3800,1,.02);tone(t+.08,880,.03,.05,"square");break;
  case "angry":tone(t,196,.13,.3,"sawtooth",140);tone(t+.16,175,.13,.34,"sawtooth",110);air(t+.42,.2,.09,500,240,.7,.002);tone(t+.42,90,.24,.2,"sine",50);break;
  case "coin":bell(t,1568,.06,.3);bell(t+.07,2093,.07,.45);break;
  case "upgrade":[0,4,7,12,16].forEach((x,i)=>bell(t+i*.075,hz(x),.08,.6));break;
  case "cake":[7,11,14].forEach((x,i)=>bell(t+i*.06,hz(x),.07,.45));air(t,.08,.2,2000,4000,1,.05);break;
  case "turn":bell(t,hz(4),.12,.9);bell(t+.16,hz(9),.13,1.100);break;
  case "reject":tone(t,230,.1,.09,"triangle",190);tone(t+.1,200,.1,.12,"triangle",160);break;
  case "open":bell(t,hz(0),.1);bell(t+.12,hz(7),.1);bell(t+.24,hz(12),.12,1.200);break;
  case "close":[12,7,4,0].forEach((x,i)=>bell(t+i*.17,hz(x),.09,1.100));break;
  case "count":clink(t,1500+n*90,.04);break;
  case "win":[0,4,7,12,7,12,16,19,24].forEach((x,i)=>bell(t+i*.105,hz(x),.09,.8));break;
  case "page":air(t,.09,.12,1200,3000);break;
  }
 }catch{}
}
export function buzz(p:number|number[]){try{if(getHapticEnabled())navigator.vibrate?.(p);}catch{}}
