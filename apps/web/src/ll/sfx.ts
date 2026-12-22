/** 情书的声音：纸牌、皮革用站内 CC0 采样，铃声、心跳、剑鸣现场合成。跟随本游戏的音效开关。 */
let ctx:AudioContext|null=null,out:GainNode|null=null,muted=false;
export const setMuted=(m:boolean)=>{muted=m;};
function audio(){
 if(muted||typeof document==="undefined"||document.hidden)return null;
 try{
  if(!ctx||ctx.state==="closed"){
   const A=window.AudioContext??(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!A)return null;
   ctx=new A();buffers.clear();out=ctx.createGain();out.gain.value=.5;
   const press=ctx.createDynamicsCompressor();out.connect(press).connect(ctx.destination);
  }
  if(ctx.state!=="running")void ctx.resume().catch(()=>{});
  return ctx;
 }catch{return null;}
}
/** 第一次点屏幕时把声音叫醒，并把常用采样先取来。 */
export function wake(){if(audio())for(const n of ["casino_cardSlide1","casino_cardPlace1","bookFlip2"])void load(n);}
const buffers=new Map<string,Promise<AudioBuffer|null>>();
function load(n:string){let p=buffers.get(n);if(!p){const c=ctx!;p=fetch("/assets/cc0/sfx/"+n+".mp3").then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(b=>c.decodeAudioData(b)).catch(()=>null);buffers.set(n,p);}return p;}
function sample(n:string,vol:number,rate=1){
 const c=ctx!,asked=c.currentTime;
 void load(n).then(b=>{if(!b||muted||c.currentTime-asked>.35)return;const s=c.createBufferSource(),g=c.createGain();s.buffer=b;s.playbackRate.value=rate*(.96+Math.random()*.08);g.gain.value=vol;s.connect(g).connect(out!);s.start();});
}
function tone(f:number,at:number,dur:number,vol:number,type:OscillatorType="sine",to?:number){
 const c=ctx!,o=c.createOscillator(),g=c.createGain(),t=c.currentTime+at;
 o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+dur);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 o.connect(g).connect(out!);o.start(t);o.stop(t+dur+.03);
}
function hiss(at:number,dur:number,vol:number,from:number,to:number,q=.8){
 const c=ctx!,n=Math.max(1,Math.floor(c.sampleRate*dur)),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)**.7;
 const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),t=c.currentTime+at;s.buffer=b;f.type="bandpass";f.Q.value=q;
 f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+dur);g.gain.value=vol;s.connect(f).connect(g).connect(out!);s.start(t);
}
const harp=(fs:number[],gap:number,vol:number,dur=.9)=>fs.forEach((f,i)=>{tone(f,i*gap,dur,vol,"triangle");tone(f*2,i*gap,dur*.5,vol*.3);});
export type Cue="pick"|"drop"|"deny"|"deal"|"slide"|"slam"|"flip"|"ask"|"hit"|"miss"|"peek"|"clash"|"shield"|"toss"|"swap"|"petals"|"shadow"|"out"|"seal"|"favor"|"turn"|"drum"|"win"|"final";
export function cue(k:Cue){
 if(!audio())return;
 switch(k){
  case "pick":sample("casino_cardSlide1",.32,1.25);tone(620,0,.05,.03,"triangle");break;
  case "drop":sample("casino_cardPlace1",.3,1.1);break;
  case "deny":tone(190,0,.13,.12,"triangle",140);break;
  case "deal":sample("casino_cardSlide1",.4,1.15);break;
  case "slide":sample("casino_cardSlide1",.55,.95);break;
  case "slam":sample("casino_cardPlace1",.9,.85);tone(120,0,.16,.32,"sine",52);break;
  case "flip":sample("bookFlip2",.4,1.2);break;
  case "ask":tone(440,0,.16,.07,"triangle");tone(554,.12,.26,.07,"triangle");tone(82,.05,.12,.25,"sine",55);tone(82,.3,.12,.25,"sine",55);break;
  case "hit":sample("drawKnife2",.5);tone(98,.05,.5,.36,"sine",40);tone(311,.05,.5,.06,"sawtooth",150);break;
  case "miss":tone(1480,0,.3,.07);tone(2210,0,.22,.04);tone(988,.05,.35,.05);break;
  case "peek":harp([523,622,784,932],.07,.035,.7);hiss(0,.6,.05,600,2600);break;
  case "clash":sample("drawKnife1",.5);for(const f of [1870,2790,3910])tone(f,.02,.55,.05);tone(105,.02,.2,.34,"sine",48);break;
  case "shield":harp([392,523,659,1047],.05,.05,1.1);break;
  case "toss":hiss(0,.28,.2,700,3200);sample("casino_cardSlide1",.4,.8);break;
  case "swap":hiss(0,.36,.15,500,2400);hiss(.24,.36,.15,2400,500);break;
  case "petals":harp([587,740,880,1175],.09,.03,.9);break;
  case "shadow":hiss(0,.7,.16,900,180);tone(147,.05,.7,.09,"sine",98);break;
  case "out":tone(220,0,.7,.11,"triangle",98);tone(165,.12,.8,.11,"triangle",73);hiss(0,.25,.2,2600,700);break;
  case "seal":tone(140,0,.18,.4,"sine",50);sample("dropLeather",.7);break;
  case "favor":harp([784,988,1319],.06,.05,.8);break;
  case "turn":tone(659,0,.35,.06,"triangle");tone(880,.12,.55,.06,"triangle");break;
  case "drum":for(let i=0;i<22;i++)hiss(i*.045,.05,.05+i*.006,240,190,1.4);break;
  case "win":harp([523,659,784,1047],.1,.07,1.1);break;
  case "final":harp([392,523,659,784,1047,1319],.13,.075,1.6);harp([262,392],.4,.05,2);break;
 }
}
