/**
 * 情书演出：按公开记录逐张演出牌、猜牌、比牌、换牌、退席和轮末揭牌。
 * 只用已经画在桌上的牌面做复制件；别人的牌在规则公开之前始终是牌背，只有服务器发给本人的私函才会翻开给本人看。
 */
import type {LLSnapshot} from "../../../../packages/love-letter/src/protocol.ts";
import type {Story} from "../../../../packages/love-letter/src/engine.ts";
import type {PremiumStory} from "../../../../packages/love-letter/src/premium.ts";
import {haptic} from "../feel/haptic.ts";
import {Particles} from "./particles.ts";
import {cue} from "./sfx.ts";

type Note=Story|PremiumStory;
type Box={x:number;y:number;w:number;h:number};
type Move={ms?:number;arc?:number;spin?:[number,number];delay?:number;slam?:boolean;ease?:"out"|"in"|"io";fade?:boolean;from?:number};
export const calm=()=>typeof matchMedia!=="function"||matchMedia("(prefers-reduced-motion: reduce)").matches||typeof Element.prototype.animate!=="function";
const GOLD=["#ffd98a","#ffb84f","#fff0c4"],ROSE=["#b3122f","#d8324b","#8d0f26","#e4677a"],WAX=["#a3172e","#c42d44","#7c0f22"],PAPER=["#f0ddb6","#d9bd8c","#fff3d6"];
const EASE={out:(u:number)=>1-(1-u)**3,in:(u:number)=>u**2.2,io:(u:number)=>u<.5?4*u**3:1-(2-2*u)**3/2};
const seen=(s:LLSnapshot)=>s.self?.intel??[];

export class Director{
 private live=new Set<Animation>();private hid:HTMLElement[]=[];private bits:Particles|null=null;private speed=1;private epoch=0;private timers=new Set<()=>void>();
 /** 轮末揭牌前后，由牌桌决定何时亮出结算信。 */
 onCurtain:(open:boolean)=>void=()=>{};
 constructor(private root:()=>HTMLElement|null,private who:(s:LLSnapshot,i:number)=>string,private label:(s:LLSnapshot,card:number)=>{name:string;value:number}){}

 /* —— 基础 —— */
 private q<T extends HTMLElement>(sel:string){return this.root()?.querySelector<T>(sel)??null;}
 private get layer(){return this.q(".ll-fx");}
 private box(el:Element|null|undefined):Box|null{
  const r=this.root();if(!el||!r)return null;const a=el.getBoundingClientRect(),b=r.getBoundingClientRect();
  return a.width?{x:a.left+a.width/2-b.left,y:a.top+a.height/2-b.top,w:a.width,h:a.height}:null;
 }
 private get dust(){if(!this.bits){const c=this.q<HTMLCanvasElement>(".ll-bits");if(c)this.bits=new Particles(c);}return this.bits;}
 rush(on:boolean){this.speed=on?2.4:1;}
 hurry(){this.speed=3.2;for(const a of this.live)a.playbackRate=3.2;}
 reset(){
  this.epoch++;this.live.forEach(a=>a.cancel());this.live.clear();this.timers.forEach(f=>f());this.timers.clear();this.layer?.replaceChildren();this.show();this.bits?.stop();
  const r=this.root();if(r){delete r.dataset.dim;delete r.dataset.acting;}this.onCurtain(true);
 }
 dispose(){this.reset();this.bits=null;}
 /** 演到一半屏幕换了大小（转屏、收起浏览器栏）：飞在半路的牌还按旧尺寸停着，会压住别的字，这一段不再画 */
 private stale=false;
 resized(){this.bits?.stop();if(!this.layer?.childElementCount)return;this.stale=true;this.layer.style.visibility="hidden";this.show();this.hurry();}
 private fresh(){this.stale=false;if(this.layer)this.layer.style.visibility="";}
 private hide(el:HTMLElement|null|undefined){if(el&&!this.stale){el.style.visibility="hidden";this.hid.push(el);}}
 private show(){for(const e of this.hid){e.style.visibility="";e.style.transform="";}this.hid=[];}
 private wait(ms:number){return new Promise<void>(ok=>{const done=()=>{clearTimeout(t);this.timers.delete(done);ok();},t=setTimeout(done,ms/this.speed);this.timers.add(done);});}
 private play(el:Element|null,frames:Keyframe[],ms:number,o:KeyframeAnimationOptions={}){
  if(!el)return Promise.resolve();
  const a=el.animate(frames,{duration:ms,fill:"both",easing:"linear",...o});a.playbackRate=this.speed;this.live.add(a);
  return new Promise<void>(ok=>{a.onfinish=a.oncancel=()=>{this.live.delete(a);ok();};});
 }
 /** 真实元素上的小动作，播完不留样式 */
 private nudge(el:Element|null,frames:Keyframe[],ms:number){return this.play(el,frames,ms,{fill:"none",easing:"ease-out"});}
 private face(card:number|"back"){return this.q(`.ll-faces [data-face="${card}"]`)?.firstElementChild?.cloneNode(true) as HTMLElement|undefined;}
 /** 一张可翻面的牌：card 不给就只有牌背 */
 private card(w:number,card?:number,up=false){
  const g=document.createElement("div");g.className="ll-ghost";g.style.width=w+"px";
  const t=document.createElement("div");t.className="ll-ghost-turn";t.style.transform=up?"rotateY(180deg)":"none";
  const b=this.face("back");if(b)t.append(b);
  if(card!==undefined){const f=this.face(card);if(f){f.classList.add("ll-ghost-front");t.append(f);}}
  g.append(t);this.layer?.append(g);return g;
 }
 private reveal(g:HTMLElement,card:number){
  const t=g.firstElementChild as HTMLElement;if(!t.querySelector(".ll-ghost-front")){const f=this.face(card);if(f){f.classList.add("ll-ghost-front");t.append(f);}}
  cue("flip");return this.play(t,[{transform:"rotateY(0) scale(1)"},{transform:"rotateY(90deg) scale(1.1)"},{transform:"rotateY(180deg) scale(1)"}],340,{easing:"cubic-bezier(.4,0,.3,1)"});
 }
 private at(g:HTMLElement,b:Box,rot=0,k=1){g.style.transform=`translate(${b.x}px,${b.y}px) translate(-50%,-50%) rotate(${rot}deg) scale(${k})`;}
 private fly(g:HTMLElement,a:Box,b:Box,o:Move={}){
  const w=g.offsetWidth||b.w,n=22,ease=EASE[o.ease??"io"],[r0,r1]=o.spin??[0,0],k0=(o.from??a.w)/w,k1=b.w/w,arc=o.arc??22;
  const frames=Array.from({length:n+1},(_,i)=>{
   const u=i/n,f=o.slam?EASE.out(Math.min(1,u/.76)):ease(u),lift=Math.sin(Math.PI*(o.slam?Math.min(1,u**.85):u));
   return {transform:`translate(${a.x+(b.x-a.x)*f}px,${a.y+(b.y-a.y)*f-arc*lift}px) translate(-50%,-50%) perspective(700px) rotateX(${o.slam?26*lift:0}deg) rotate(${r0+(r1-r0)*f}deg) scale(${(k0+(k1-k0)*f)*(1+(o.slam?.26:.1)*lift)})`,opacity:o.fade?1-f**3:1};
  });
  return this.play(g,frames,o.ms??380,{delay:o.delay??0});
 }
 private tag(b:Box,text:string,kind:string,dy=0){
  const t=document.createElement("span");t.className="ll-say";t.dataset.kind=kind;t.textContent=text;this.layer?.append(t);
  const w=this.root()?.clientWidth??360,half=t.offsetWidth/2+6;
  t.style.left=Math.max(half,Math.min(w-half,b.x))+"px";t.style.top=Math.max(18,b.y+dy)+"px";
  void this.play(t,[{transform:"translate(-50%,-50%) scale(.6)",opacity:0},{transform:"translate(-50%,-50%) scale(1.06)",opacity:1,offset:.55},{transform:"translate(-50%,-50%) scale(1)",opacity:1}],240,{easing:"ease-out"});return t;
 }
 /** 落印：火漆重重盖下 */
 private async stamp(b:Box,size:number,text?:string){
  const s=document.createElement("div");s.className="ll-stamp";s.style.width=s.style.height=size+"px";if(text){const i=document.createElement("b");i.textContent=text;s.append(i);}
  s.style.left=b.x-size/2+"px";s.style.top=b.y-size/2+"px";this.layer?.append(s);
  await this.play(s,[{transform:"translateY(-70px) scale(2.2) rotate(-24deg)",opacity:0},{transform:"translateY(-40px) scale(1.7) rotate(-18deg)",opacity:1,offset:.35},{transform:"scale(.92) rotate(-8deg)",opacity:1,offset:.8},{transform:"scale(1) rotate(-8deg)",opacity:1}],300,{easing:"ease-in"});
  cue("seal");this.dust?.burst("wax",b.x,b.y,{count:14,colors:WAX,speed:210,size:6,life:620});return s;
 }
 private dim(kind:"focus"|"dark"|"gold"|null,b?:Box|null){
  const r=this.root();if(!r)return;if(b){r.style.setProperty("--fx-x",b.x+"px");r.style.setProperty("--fx-y",b.y+"px");}
  if(kind)r.dataset.dim=kind;else delete r.dataset.dim;
 }
 /** 烛火被牌风带动：先一亮，再回稳；退席时几乎吹灭 */
 private candle(kind:"flare"|"gutter"){
  const el=this.root()?.closest(".ll-app")?.querySelector(".ll-study-glow")??null;
  void this.nudge(el,kind==="flare"?[{opacity:.95},{opacity:1.0,offset:.1},{opacity:.45,offset:.35},{opacity:.85}]:[{opacity:.8},{opacity:.08,offset:.18},{opacity:.3,offset:.45},{opacity:.12,offset:.6},{opacity:.85}],kind==="flare"?520:1100);
 }
 private shake(px=5){void this.nudge(this.q(".ll-board"),[{transform:"none"},{transform:`translate(${px}px,${px*.6}px)`},{transform:`translate(${-px*.8}px,${-px*.3}px)`},{transform:`translate(${px*.4}px,0)`},{transform:"none"}],240);}

 /* —— 位置 —— */
 private seat(i:number){return this.q(`.ll-seat[data-seat-index="${i}"]`);}
 private medal(i:number){return this.box(this.seat(i)?.querySelector(".ll-seat-initial"));}
 /** 某人手牌的位置和元素；自己是手里的大牌，别人是名牌后的小牌背 */
 private hold(s:LLSnapshot,i:number,card?:number){
  const own=i===s.mySeat;
  const el=own?(card!==undefined?this.q(`.ll-hand [data-ll-card="${card}"]`):this.q(".ll-hand .ll-card:last-child")):this.seat(i)?.querySelector<HTMLElement>(".ll-hold")??null;
  return {el,box:this.box(el)??this.medal(i),own};
 }
 private pile(){return this.box(this.q(".ll-drop"));}
 private deck(){return this.box(this.q(".ll-deck-prop"));}

 /* —— 出牌前半：旧桌面还在 —— */
 ready=()=>{const r=this.root();return !!r&&!calm()&&!document.hidden&&r.offsetWidth>0;};
 before=async(old:LLSnapshot,next:LLSnapshot)=>{
  const a=old.table,b=next.table;if(!a||!b)return;
  this.fresh();const run=this.epoch,same=old.match===next.match&&a.round===b.round;if(!same)return;
  const last=a.log.at(-1)?.id??-1,events=(b.log as Note[]).filter(e=>e.id>last);
  // 大臣留牌没有公开记录，只看得到有人把余牌压回牌堆底
  if(a.phase==="chancellor"&&b.phase!=="chancellor")await this.tuck(old,b.deckCount-a.deckCount);
  const at=events.findIndex(e=>e.kind==="played");
  this.root()!.dataset.acting="play";
  if(at>=0){await this.throwCard(old,events[at]!);if(run!==this.epoch)return;await this.effect(old,next,events[at]!,events.slice(at+1));}
  else for(const e of events){if(e.kind==="discarded")await this.fling(old,next,e.seat,e.card!);if(e.kind==="out")await this.out(old,next,e);}
  if(run!==this.epoch)return;
  if(b.result&&!a.result){this.onCurtain(false);await this.showdown(old,next);}
  this.dim(null);
 };
 private slip:HTMLElement|null=null;
 private async throwCard(s:LLSnapshot,e:Note){
  const from=this.hold(s,e.seat,e.card),to=this.pile();if(!from.box||!to||e.card===undefined)return;
  const g=this.card(to.w,e.card,from.own);this.slip=g;if(from.own)this.hide(from.el);
  cue("slide");const spin:[number,number]=from.own?[0,3]:[from.box.x>to.x?18:-18,3];
  if(!from.own)void this.wait(110).then(()=>{if(g.isConnected)void this.reveal(g,e.card!);});
  await this.fly(g,from.box,to,{ms:from.own?400:500,arc:from.own?18:-20,spin,slam:true});
  cue("slam");haptic("tap");this.dust?.ring(to.x,to.y+to.h*.42,to.w*1.15,"#ffd9a0");this.dust?.burst("smoke",to.x,to.y+to.h*.46,{count:7,colors:["#c9a07a"],speed:120,spread:3.4,size:12,life:520,width:to.w,gravity:-10});
  this.shake(4);this.candle("flare");this.dim("focus",to);
 }
 private async effect(old:LLSnapshot,next:LLSnapshot,e:Note,rest:Note[]){
  const p=this.pile();if(!p)return;
  const card=e.card!,targets=("targets" in e&&e.targets)||(e.target!==undefined?[e.target]:[]),t=targets[0];
  const out=rest.filter(x=>x.kind==="out"),mine=seen(next).filter(n=>n.event===e.id);
  if(rest.some(x=>x.kind==="blocked")){this.tag(p,"没有人可选，不发动","miss",-p.h*.62);cue("miss");await this.wait(520);}
  else if((card===1||card===18)&&t!==undefined)await this.ask(old,next,e,t,rest);
  else if((card===2||card===13)&&t!==undefined)await this.peek(old,e.seat,targets,mine);
  else if((card===3||card===17)&&t!==undefined)await this.duel(old,next,e.seat,t,mine,out[0]?.seat);
  else if(card===4)await this.shield(e.seat);
  else if(card===5&&t!==undefined){const d=rest.find(x=>x.kind==="discarded");if(d)await this.fling(old,next,t,d.card!);}
  else if(card===6)await this.draw2(old,e.seat,next.table!);
  else if((card===7||card===12)&&t!==undefined)await this.swap(old,card===7?e.seat:t,card===7?t:targets[1]??t);
  else if(card===8){cue("petals");this.dust?.burst("petal",p.x,p.y-p.h*.3,{count:22,colors:ROSE,speed:230,spread:2.4,size:9,life:1500});await this.wait(620);}
  else if(card===9){this.dim("gold",p);cue("petals");this.dust?.burst("petal",p.x,p.y,{count:34,colors:ROSE,speed:330,size:10,life:1500});await this.wait(480);}
  else if(card===0||card===10){cue("shadow");for(let i=0;i<3;i++)this.dust?.burst("smoke",p.x,p.y+p.h*.2,{count:9,colors:["#322a4d","#4a3f70"],speed:150,size:24,life:1000,gravity:-30});await this.wait(560);}
  else if((card===11||card===14)&&t!==undefined)await this.point(e.seat,t,card===11?"押 "+this.who(old,t)+" 赢":"下一张必须带上 "+this.who(old,t));
  else {this.dust?.burst("ember",p.x,p.y,{count:16,colors:GOLD,speed:150,size:7,life:900});await this.wait(420);}
  for(const x of rest){
   if(x.kind==="out")await this.out(old,next,x);
   else if(x.kind==="discarded"&&card!==5)await this.fling(old,next,x.seat,x.card!);
   else if(x.kind==="favor")await this.award(p,x.seat);
  }
 }
 /** 侍卫、主教：把猜的角色亮到对方面前，停一拍，再揭晓 */
 private async ask(old:LLSnapshot,next:LLSnapshot,e:Note,t:number,rest:Note[]){
  const p=this.pile()!,to=this.medal(t),number="guessNumber" in e&&!!e.guessNumber;if(!to||e.guess===undefined)return;
  const hit=!rest.some(x=>x.kind==="miss"||x.kind==="out"&&x.reason==="assassin"),w=Math.min(92,p.w*.86),root=this.root()!;
  const own=t===old.mySeat,hold=this.hold(old,t).box??to;
  const y=own?hold.y-hold.h*.18:Math.min(to.y+to.h*.75+w*.7,p.y),b:Box={x:Math.max(w*.62,Math.min(root.clientWidth-w*.62,own?hold.x:to.x)),y,w,h:w*1.4};
  const g=number?this.numeral(w,e.guess):this.card(w,e.guess,true);
  cue("toss");await this.fly(g,{...p,w:w*.5},b,{ms:330,arc:30,spin:[-14,0]});
  this.dim("focus",b);cue("ask");haptic(own?"turn":"tap");
  const say=this.tag(b,(own?"你":this.who(old,t))+"是"+(number?e.guess+" 点":this.label(old,e.guess).name)+"吗？","ask",-w*.86);
  await this.play(g,[0,1,2].flatMap(()=>[{scale:"1"},{scale:"1.06"}]).concat({scale:"1"}),640,{easing:"ease-in-out"});
  say.remove();
  if(hit){
   cue("hit");this.candle("gutter");await this.stamp(b,w*.92,"中");haptic(own?"error":"success");this.shake(8);this.dim("dark",b);
   this.dust?.burst("spark",b.x,b.y,{count:18,colors:["#ffb27a","#ffe0a6"],speed:420,size:6,life:420,gravity:200});await this.wait(420);
   void this.play(g,[{opacity:1},{opacity:0}],200);this.layer?.querySelectorAll(".ll-stamp").forEach(n=>void this.play(n,[{opacity:1},{opacity:0}],240).then(()=>n.remove()));
  }else{
   cue("miss");const no=this.tag(b,"不是","miss",-w*.86);this.dust?.ring(b.x,b.y,w*.9,"#b9c8e6");
   await this.play(g,[{translate:"0 0",filter:"none"},{translate:"-9px 0"},{translate:"9px 0"},{translate:"-6px 0"},{translate:"0 0",filter:"grayscale(1) brightness(.7)"}],330);
   await this.wait(300);no.remove();await this.play(g,[{translate:"0 0",rotate:"0deg",opacity:1},{translate:"14px 120px",rotate:"24deg",opacity:0}],300,{easing:"ease-in"});
  }
  g.remove();void next;
 }
 private numeral(w:number,n:number){const g=this.card(w);const d=document.createElement("b");d.className="ll-ghost-num";d.textContent=String(n);g.append(d);return g;}
 /** 神官、男爵夫人：灯光照过去，对方的牌被抬起来看一眼 */
 private async peek(s:LLSnapshot,actor:number,targets:number[],mine:{seat:number;seen:number}[]){
  cue("peek");
  await Promise.all(targets.map(async t=>{
   const h=this.hold(s,t),from=h.box,a=actor===s.mySeat?this.box(this.q(".ll-hand")):this.medal(actor);if(!from||!a)return;
   this.dim("focus",from);const eye=this.sign("eye",from,h.own?92:54);
   if(actor===s.mySeat){
    const known=mine.find(m=>m.seat===t),p=this.pile()!,g=this.card(p.w*1.25);if(!h.own)this.hide(h.el);
    await this.fly(g,from,{...p,w:p.w*1.25},{ms:430,arc:16});if(known)await this.reveal(g,known.seen);await this.wait(420);eye.remove();
    await this.play(g,[{opacity:1},{opacity:0}],140);g.remove();
   }else{
    void this.nudge(h.el,[{transform:"none"},{transform:"translateY(-14px) rotate(-5deg) scale(1.08)",offset:.3},{transform:"translateY(-14px) rotate(3deg) scale(1.08)",offset:.75},{transform:"none"}],820);
    if(h.own){haptic("turn");this.tag(from,this.who(s,actor)+"看了你的牌","ask",-from.h*.6);}
    await this.wait(860);eye.remove();
   }
  }));
 }
 private sign(kind:"eye"|"shield",b:Box,size:number){
  const d=document.createElement("div");d.className="ll-sign";d.dataset.kind=kind;d.style.cssText=`left:${b.x-size/2}px;top:${b.y-size/2}px;width:${size}px;height:${size}px`;
  d.innerHTML=kind==="eye"?'<svg viewBox="0 0 64 64"><path d="M4 32Q32 6 60 32 32 58 4 32Z" fill="#1b1436cc" stroke="#ffe3a8" stroke-width="2.4"/><circle cx="32" cy="32" r="11" fill="#ffc861"/><circle cx="32" cy="32" r="5" fill="#2a1430"/><circle cx="35.500" cy="28.500" r="2.200" fill="#fff"/></svg>':'<svg viewBox="0 0 64 64"><path d="M32 4 56 12v19c0 15-10 24-24 30C18 55 8 46 8 31V12Z" fill="#ffd98a40" stroke="#ffe7b4" stroke-width="2.600"/><path d="M32 13v38M16 29h32" stroke="#ffe7b4" stroke-width="2.200" opacity=".8"/></svg>';
  this.layer?.append(d);void this.play(d,[{transform:"scale(.3)",opacity:0},{transform:"scale(1.15)",opacity:1,offset:.6},{transform:"scale(1)",opacity:1}],300,{easing:"ease-out"});return d;
 }
 /** 男爵、王太后：两张牌撞在一起；只有参与的人看得见牌面，输的一方由退席公开 */
 private async duel(old:LLSnapshot,next:LLSnapshot,a:number,t:number,mine:{seen:number;own?:number}[],loser?:number){
  const p=this.pile()!,A=this.hold(old,a,a===old.mySeat?mine[0]?.own:undefined),B=this.hold(old,t);if(!A.box||!B.box)return;
  if(this.slip)void this.play(this.slip,[{opacity:1},{opacity:.12}],200);
  const w=p.w*.94,gap=w*.56,L:Box={...p,x:p.x-gap,w},R:Box={...p,x:p.x+gap,w},ga=this.card(w),gb=this.card(w);this.hide(A.el);this.hide(B.el);
  cue("swap");await Promise.all([this.fly(ga,A.box,{...L,x:L.x-w*.4},{ms:400,spin:[0,-8]}),this.fly(gb,B.box,{...R,x:R.x+w*.4},{ms:400,spin:[0,8]})]);
  await Promise.all([this.fly(ga,{...L,x:L.x-w*.4},L,{ms:150,arc:0,ease:"in",spin:[-8,5]}),this.fly(gb,{...R,x:R.x+w*.4},R,{ms:150,arc:0,ease:"in",spin:[8,-5]})]);
  cue("clash");haptic("tap");this.shake(7);this.candle("flare");this.dust?.ring(p.x,p.y,w,"#ffe3a8",380);this.dust?.burst("spark",p.x,p.y,{count:26,colors:GOLD,speed:460,size:6,life:430,gravity:240});
  const me=old.mySeat,info=mine[0],cards:[number|undefined,number|undefined]=info&&(me===a||me===t)?(me===a?[info.own,info.seen]:[info.seen,info.own]):[undefined,undefined];
  const lost=loser===undefined?undefined:next.table!.seats[loser]!.discard.at(-1);
  if(loser===a)cards[0]??=lost;if(loser===t)cards[1]??=lost;
  await Promise.all([cards[0]!==undefined?this.reveal(ga,cards[0]):null,cards[1]!==undefined?this.reveal(gb,cards[1]):null]);
  const names=([[a,L],[t,R]] as const).map(([i,b])=>this.tag(b,this.who(old,i),"name",w*.7+13));
  if(loser===undefined){this.tag(p,"一样大，都留下","miss",-w*.86);await this.wait(720);}
  else{
   const x=loser===a?ga:gb,y=loser===a?gb:ga,xb=loser===a?L:R,yb=loser===a?R:L;await this.wait(info?420:200);
   void this.play(y,[{filter:"none"},{filter:"drop-shadow(0 0 16px #ffcf73) brightness(1.08)"}],240);cue("hit");
   await this.tear(x,xb,lost);this.dim("dark",yb);await this.wait(200);
  }
  names.forEach(n=>n.remove());
  await Promise.all([this.fly(ga,L,A.box,{ms:300,arc:10,fade:loser===a}),this.fly(gb,R,B.box,{ms:300,arc:10,fade:loser===t})]);
  ga.remove();gb.remove();if(this.slip)void this.play(this.slip,[{opacity:.12},{opacity:1}],160);
 }
 /** 一张牌从中间撕开落下 */
 private async tear(g:HTMLElement,b:Box,card?:number){
  const cut="polygon(0 0,100% 0,100% 38%,82% 46%,64% 41%,45% 54%,26% 49%,0 60%)",low="polygon(0 60%,26% 49%,45% 54%,64% 41%,82% 46%,100% 38%,100% 100%,0 100%)";
  g.style.visibility="hidden";
  const halves=[cut,low].map(c=>{const h=document.createElement("div");h.className="ll-ghost";h.style.width=b.w+"px";const f=this.face(card??"back");if(f)h.append(f);h.style.clipPath=c;this.at(h,b);this.layer?.append(h);return h;});
  this.dust?.burst("paper",b.x,b.y,{count:16,colors:PAPER,speed:200,size:6,life:800});
  const base=`translate(${b.x}px,${b.y}px) translate(-50%,-50%)`;
  await Promise.all(halves.map((h,i)=>this.play(h,[{transform:base,opacity:1},{transform:`${base} translate(${i?8:-6}px,${i?6:-12}px) rotate(${i?6:-7}deg)`,opacity:1,offset:.35},{transform:`${base} translate(${i?34:-30}px,${i?130:96}px) rotate(${i?28:-34}deg)`,opacity:0}],560,{easing:"ease-in"}).then(()=>h.remove())));
 }
 private async shield(i:number){
  const m=this.medal(i);if(!m)return;const size=m.w*2;this.dim("gold",m);cue("shield");haptic("tap");
  const d=this.sign("shield",m,size);this.dust?.ring(m.x,m.y,size*.8,"#ffe3a8",700);this.dust?.burst("ember",m.x,m.y+m.h*.3,{count:22,colors:GOLD,speed:130,size:6,life:1100,width:size});
  await this.wait(640);await this.play(d,[{transform:"scale(1)",opacity:1},{transform:"scale(.6)",opacity:0}],180);d.remove();
 }
 /** 王子：手里那张被迫亮出来甩到桌上，再补一张 */
 private async fling(old:LLSnapshot,next:LLSnapshot,i:number,card:number){
  const h=this.hold(old,i),p=this.pile();if(!h.box||!p)return;
  // 自己被弃的是「另一张」：刚打出的那张已经藏起来了
  const real=h.own?[...this.root()!.querySelectorAll<HTMLElement>(`.ll-hand [data-ll-card="${card}"]`)].find(e=>e.style.visibility!=="hidden")??h.el:h.el,from=this.box(real)??h.box;
  const g=this.card(p.w*.9,card,h.own);this.hide(real);cue("toss");const to={...p,x:p.x+p.w*.62,y:p.y+8,w:p.w*.9};
  if(!h.own)void this.wait(90).then(()=>{if(g.isConnected)void this.reveal(g,card);});
  await this.fly(g,from,to,{ms:470,arc:46,spin:[0,h.own?20:380],slam:true});cue("slam");this.shake(5);haptic("tap");
  this.dust?.burst("paper",to.x,to.y,{count:9,colors:PAPER,speed:170,size:5,life:600});await this.wait(300);
  const d=this.deck(),alive=next.table!.seats[i]!.alive;
  if(d&&alive&&!h.own){const n=this.card(from.w);cue("deal");await this.fly(n,d,from,{ms:320});n.remove();this.show();}
  await this.play(g,[{opacity:1},{opacity:0}],170);g.remove();
 }
 private async draw2(s:LLSnapshot,i:number,t:NonNullable<LLSnapshot["table"]>){
  const d=this.deck(),h=this.hold(s,i),n=Math.min(2,s.table!.deckCount-t.deckCount);if(!d||!h.box)return;
  const to=h.own?(this.box(this.q(".ll-hand"))??h.box):h.box,w=h.own?90:Math.max(38,h.box.w);
  await Promise.all(Array.from({length:n},async(_,k)=>{const g=this.card(w);await this.wait(k*130);cue("deal");await this.fly(g,d,{x:to.x+(k?1:-1)*w*(h.own?.7:.3),y:to.y,w,h:0},{ms:380,spin:[0,k?9:-9]});await this.wait(h.own?0:220);g.remove();}));
 }
 private async tuck(s:LLSnapshot,n:number){
  const d=this.deck(),h=this.hold(s,s.table!.turn);if(!d||!h.box||n<1)return;
  const w=h.own?84:Math.max(34,h.box.w),b=h.own?this.box(this.q(".ll-hand"))??h.box:h.box;
  await Promise.all(Array.from({length:n},async(_,k)=>{const g=this.card(w);await this.wait(k*120);cue("slide");await this.fly(g,{...b,w,x:b.x+(k?12:-12)},{...d,y:d.y+d.h*.24},{ms:360,arc:-26,spin:[0,-8],fade:true});g.remove();}));
 }
 private async swap(s:LLSnapshot,a:number,b:number){
  const A=this.hold(s,a),B=this.hold(s,b);if(!A.box||!B.box)return;
  // 自己出的国王已离手，交出去的是另一张
  for(const x of [A,B])if(x.own){const rest=[...this.root()!.querySelectorAll<HTMLElement>(".ll-hand .ll-card")].find(e=>e.style.visibility!=="hidden");if(rest){x.el=rest;x.box=this.box(rest)??x.box;}}
  this.hide(A.el);this.hide(B.el);const w=(q:Box)=>Math.min(104,Math.max(44,q.w)),ga=this.card(w(A.box)),gb=this.card(w(B.box));cue("swap");
  const p=this.pile()!;this.dim("gold",p);
  const trail=setInterval(()=>{for(const g of [ga,gb]){const q=this.box(g);if(q)this.dust?.burst("ember",q.x,q.y,{count:2,colors:GOLD,speed:30,size:6,life:520});}},45);
  await Promise.all([this.fly(ga,A.box,B.box,{ms:720,arc:64,spin:[0,360]}),this.fly(gb,B.box,A.box,{ms:720,arc:-64,spin:[0,-360]})]);clearInterval(trail);
  cue("drop");haptic("tap");ga.remove();gb.remove();
 }
 private async point(from:number,t:number,text:string){
  const a=this.medal(from),b=this.medal(t);if(!a||!b)return;cue("toss");
  const s=document.createElement("div");s.className="ll-stamp ll-stamp-token";s.style.width=s.style.height="38px";this.layer?.append(s);
  await this.play(s,Array.from({length:16},(_,i)=>{const u=i/15;return {transform:`translate(${a.x+(b.x-a.x)*u-19}px,${a.y+(b.y-a.y)*u-19-40*Math.sin(Math.PI*u)}px) rotate(${360*u}deg)`};}),460);
  cue("seal");this.dust?.ring(b.x,b.y,b.w,"#ffd98a");const say=this.tag(b,text,"ask",b.h*1.1);await this.wait(620);say.remove();s.remove();
 }
 /** 退席：亮出手牌，撕成两半，烛火一暗 */
 private async out(old:LLSnapshot,next:LLSnapshot,e:Note){
  const h=this.hold(old,e.seat),m=this.medal(e.seat);if(!h.box||!m)return;
  const card=next.table!.seats[e.seat]!.discard.at(-1),me=e.seat===old.mySeat,root=this.root()!;this.dim("dark",m);cue("out");this.candle("gutter");haptic(me?"error":"tap");
  const torn=e.reason==="baron"||e.reason==="queen"||e.reason==="princess";
  if(!torn){
   const w=me?h.box.w*.8:78,b:Box={x:Math.max(w*.6,Math.min(root.clientWidth-w*.6,h.box.x)),y:me?h.box.y:m.y+m.h*.5+w*.62,w,h:w*1.4},g=this.card(w,card,me);
   const real=me?[...root.querySelectorAll<HTMLElement>(".ll-hand .ll-card")].find(x=>x.style.visibility!=="hidden"):h.el;this.hide(real);
   await this.fly(g,h.box,b,{ms:260,arc:8});if(!me&&card!==undefined)await this.reveal(g,card);await this.wait(260);await this.tear(g,b,card);g.remove();
  }
  void this.nudge(this.seat(e.seat),[{transform:"none"},{transform:"translateX(-5px)"},{transform:"translateX(5px)"},{transform:"translateX(-3px)"},{transform:"none"}],300);
  const say=this.tag(m,"退席","out");this.dust?.burst("smoke",m.x,m.y,{count:10,colors:["#3a2a3a","#59414a"],speed:70,size:14,life:900,gravity:-50});
  await this.wait(420);say.remove();
 }
 /** 好感印章飞到某人名下 */
 private async award(from:Box,i:number){
  const to=this.box(this.seat(i)?.querySelector(".ll-favor"));if(!to)return;
  const s=document.createElement("div");s.className="ll-stamp ll-stamp-token";s.style.width=s.style.height="58px";this.layer?.append(s);
  await this.play(s,Array.from({length:18},(_,k)=>{const u=k/17,f=EASE.io(u);return {transform:`translate(${from.x+(to.x-from.x)*f-29}px,${from.y+(to.y-from.y)*f-29-50*Math.sin(Math.PI*f)}px) rotate(${-20+20*f}deg) scale(${1.15-.75*f})`};}),620);
  cue("favor");haptic("success");this.dust?.burst("ember",to.x,to.y,{count:18,colors:GOLD,speed:170,size:6,life:800});s.remove();void this.nudge(this.seat(i),[{transform:"scale(1)"},{transform:"scale(1.12)"},{transform:"scale(1)"}],320);
 }
 /** 轮末：在场的人依次翻开手牌，最高的那张装进信封、盖印，好感送到赢家手里 */
 private async showdown(old:LLSnapshot,next:LLSnapshot){
  const r=next.table!.result!,p=this.pile(),root=this.root(),run=this.epoch;if(!p||!root)return;
  this.layer?.querySelectorAll(".ll-ghost").forEach(n=>{if(n!==this.slip)n.remove();});
  if(this.slip)void this.play(this.slip,[{opacity:1},{opacity:0}],240);
  root.dataset.acting="show";this.dim("dark",p);const rows=r.revealed,w=Math.min(p.w,(root.clientWidth-28)/Math.max(1,rows.length)-8),step=w+10;
  let from=p;
  if(rows.length>1){
   cue("drum");
   const cards=rows.map((d,k)=>{
    const rest=d.seat===old.mySeat?[...root.querySelectorAll<HTMLElement>(".ll-hand .ll-card")].find(e=>e.style.visibility!=="hidden"):undefined,h=this.hold(old,d.seat);if(rest)h.el=rest;
    const b:Box={...p,x:root.clientWidth/2+(k-(rows.length-1)/2)*step,w,h:w*1.4},g=this.card(w,d.card);const start=this.box(h.el)??h.box??p;this.hide(h.el);
    return {d,b,g,done:this.fly(g,start,b,{ms:460,delay:k*70})};
   });
   await Promise.all(cards.map(c=>c.done));if(run!==this.epoch)return;
   const say=cards.map(c=>this.tag({...c.b,y:c.b.y+w*.7+14},this.who(next,c.d.seat),"name"));
   await this.wait(260);
   for(const c of [...cards].sort((x,y)=>this.label(next,x.d.card).value-this.label(next,y.d.card).value)){await this.reveal(c.g,c.d.card);haptic("tap");await this.wait(130);if(run!==this.epoch)return;}
   for(const c of cards){const win=r.roundWinners.includes(c.d.seat);void this.play(c.g,win?[{filter:"none",scale:"1"},{filter:"drop-shadow(0 0 20px #ffcb66) brightness(1.06)",scale:"1.12"}]:[{filter:"none",scale:"1"},{filter:"brightness(.45) saturate(.5)",scale:".92"}],320);}
   cue("win");const best=cards.find(c=>r.roundWinners.includes(c.d.seat));if(best){from=best.b;this.dim("gold",best.b);this.dust?.burst("petal",best.b.x,best.b.y,{count:26,colors:ROSE,speed:300,size:9,life:1600});}
   await this.wait(780);say.forEach(s=>s.remove());cards.forEach(c=>void this.play(c.g,[{opacity:1},{opacity:0}],260).then(()=>c.g.remove()));
  }else cue("win");
  if(run!==this.epoch||!r.roundWinners.length&&r.spyWinner===null)return;
  // 信封合上，盖火漆
  const ew=Math.min(210,root.clientWidth*.5),env=document.createElement("div");env.className="ll-envelope";env.style.width=ew+"px";env.innerHTML="<i></i><u></u><s></s>";
  env.style.left=p.x-ew/2+"px";env.style.top=p.y-ew*.33+"px";this.layer?.append(env);this.dim("gold",p);
  await this.play(env,[{transform:"translateY(26px) scale(.8)",opacity:0},{transform:"none",opacity:1}],260,{easing:"ease-out"});
  cue("flip");await this.play(env.querySelector("s"),[{transform:"rotateX(180deg)"},{transform:"rotateX(0)"}],340,{easing:"ease-in-out"});
  const seal=await this.stamp({...p,y:p.y+ew*.02},ew*.32);haptic("success");this.shake(6);this.candle("flare");await this.wait(260);
  void this.play(env,[{transform:"none",opacity:1},{transform:"translateY(-30px) scale(.7)",opacity:0}],360,{easing:"ease-in"}).then(()=>env.remove());seal.remove();
  await Promise.all(r.roundWinners.map(i=>this.award(from,i)));if(r.spyWinner!==null&&r.spyWinner!==undefined)await this.award(p,r.spyWinner);
 }

 /* —— 后半：新桌面已经画好 —— */
 after=async(old:LLSnapshot,next:LLSnapshot)=>{
  this.slip=null;this.show();this.layer?.replaceChildren();this.fresh();delete this.root()?.dataset.acting;
  const a=old.table,b=next.table;if(!b)return;
  if(b.result){if(!a?.result||a.round!==b.round||old.match!==next.match){this.onCurtain(true);if(b.phase==="finished"&&a?.phase!=="finished"){cue("final");this.rain();}}return;}
  if(!a||old.match!==next.match||a.round!==b.round){this.onCurtain(true);await this.deal(next);return;}
  if(b.phase==="play"&&(a.turn!==b.turn||a.phase==="reply"))await this.take(next,b.turn);
 };
 /** 轮到谁，谁从牌堆摸一张；自己的牌飞到手里再翻开 */
 private async take(s:LLSnapshot,i:number){
  const d=this.deck(),h=this.hold(s,i);if(!d||!h.box)return;
  if(h.own){
   const card=Number(h.el?.dataset.llCard);this.hide(h.el);cue("deal");const g=this.card(h.box.w,Number.isFinite(card)?card:undefined);
   await this.fly(g,d,h.box,{ms:400,arc:-10,spin:[-10,0],from:d.w});await this.reveal(g,card);cue("turn");haptic("turn");this.show();g.remove();
  }else{const g=this.card(Math.max(34,h.box.w));cue("deal");await this.fly(g,d,h.box,{ms:330});g.remove();}
 }
 deal=async(s:LLSnapshot)=>{
  const d=this.deck(),n=s.players.length;if(!d||!s.table)return;
  const seats=Array.from({length:n},(_,k)=>(s.table!.turn+k)%n).filter(i=>s.table!.seats[i]!.alive),own=[...(this.root()?.querySelectorAll<HTMLElement>(".ll-hand .ll-card")??[])];
  own.forEach(e=>this.hide(e));seats.forEach(i=>{if(i!==s.mySeat)this.hide(this.hold(s,i).el);});
  await Promise.all(seats.map(async(i,k)=>{
   await this.wait(k*110);const mine=i===s.mySeat,el=mine?own[0]:this.hold(s,i).el,b=this.box(el);if(!b)return;cue("deal");
   const c=mine?Number(el!.dataset.llCard):undefined,g=this.card(b.w,c);await this.fly(g,d,b,{ms:400,spin:[-12,0],from:d.w});if(mine&&c!==undefined)await this.reveal(g,c);if(el)el.style.visibility="";g.remove();
  }));
  if(s.table.turn===s.mySeat)for(const e of own.slice(1))e.style.visibility="hidden";
  await this.take(s,s.table.turn);this.show();
 };
 /** 整局结束：花瓣从上方落下一会儿 */
 private rain(){const run=this.epoch,w=this.root()?.clientWidth??360;const drop=(k:number)=>{if(k>15||run!==this.epoch||calm())return;this.dust?.burst("petal",w/2,-16,{count:6,colors:ROSE,speed:40,angle:Math.PI/2,spread:1.6,size:10,life:4200,gravity:60,width:w});setTimeout(()=>drop(k+1),260);};drop(0);}
 /** 拖牌松手没中：轻响一下 */
 refuse(el:Element|null){cue("deny");void this.nudge(el,[{translate:"0"},{translate:"-6px"},{translate:"6px"},{translate:"-3px"},{translate:"0"}],220);}
}
