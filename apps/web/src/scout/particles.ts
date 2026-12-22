/**
 * 舞台粒子：一张画布画完所有彩纸、星星、灰尘和彩带。
 * 只有粒子活着时才跑帧；减少动态时不创建。坐标都相对画布左上角（.mc-layout）。
 */
import {calm} from "./fx.ts";
type P={x:number;y:number;vx:number;vy:number;r:number;vr:number;s:number;c:string;k:Kind;t:number;life:number;g:number;drag:number};
type Kind="paper"|"star"|"dust"|"streamer"|"ring";
export type BurstOptions={count:number;colors:string[];kind?:Kind;speed?:number;angle?:number;spread?:number;size?:number;life?:number;gravity?:number;width?:number};
const MAX=260;
/** 柔边烟尘和落地光圈先画成小图，逐帧只贴图，不现场算模糊 */
const sprites=new Map<string,HTMLCanvasElement>();
function sprite(key:string,stops:[number,string][]){
 let c=sprites.get(key);if(c)return c;
 c=document.createElement("canvas");c.width=c.height=96;
 const g=c.getContext("2d")!,r=g.createRadialGradient(48,48,0,48,48,48);
 for(const [at,color] of stops)r.addColorStop(at,color);
 g.fillStyle=r;g.fillRect(0,0,96,96);sprites.set(key,c);return c;
}
const puff=(c:string)=>sprite("puff"+c,[[0,c],[.45,c+"80"],[1,c+"00"]]);
const halo=(c:string)=>sprite("halo"+c,[[0,c+"00"],[.55,c+"14"],[.84,c],[1,c+"00"]]);

export class Particles{
 private ps:P[]=[];private raf=0;private last=0;private readonly g:CanvasRenderingContext2D|null;
 private readonly timers=new Set<number>();
 constructor(private readonly canvas:HTMLCanvasElement){this.g=canvas.getContext("2d")}
 burst(x:number,y:number,o:BurstOptions){
  if(!this.g||calm())return;
  const kind=o.kind??"paper",speed=o.speed??260,angle=o.angle??-Math.PI/2,spread=o.spread??Math.PI*2,life=o.life??900;
  for(let i=0;i<o.count&&this.ps.length<MAX;i++){
   const a=angle+(Math.random()-.5)*spread,v=speed*(.45+Math.random()*.75);
   this.ps.push({x:x+(Math.random()-.5)*(o.width??0),y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:Math.random()*6.28,vr:(Math.random()-.5)*14,
    s:(o.size??7)*(.7+Math.random()*.6),c:o.colors[i%o.colors.length]!,k:kind,t:0,life:life*(.7+Math.random()*.6),g:o.gravity??620,drag:kind==="dust"?4:1.9});
  }
  this.start();
 }
 ring(x:number,y:number,size:number,color:string){
  if(!this.g||calm())return;
  this.ps.push({x,y,vx:0,vy:0,r:0,vr:0,s:size,c:color,k:"ring",t:0,life:560,g:0,drag:0});this.start();
 }
 later(ms:number,f:()=>void){const t=window.setTimeout(()=>{this.timers.delete(t);f()},ms);this.timers.add(t)}
 stop(){cancelAnimationFrame(this.raf);this.raf=0;this.ps=[];this.timers.forEach(t=>clearTimeout(t));this.timers.clear();this.g?.clearRect(0,0,this.canvas.width,this.canvas.height)}
 private start(){
  if(this.raf)return;
  const d=Math.min(2,devicePixelRatio||1),w=this.canvas.clientWidth,h=this.canvas.clientHeight;
  if(this.canvas.width!==Math.round(w*d)||this.canvas.height!==Math.round(h*d)){this.canvas.width=Math.round(w*d);this.canvas.height=Math.round(h*d)}
  this.g!.setTransform(d,0,0,d,0,0);this.last=performance.now();this.raf=requestAnimationFrame(this.frame);
 }
 private readonly frame=(now:number)=>{
  const g=this.g!,ms=Math.min(40,now-this.last),dt=ms/1000;this.last=now;
  g.clearRect(0,0,this.canvas.clientWidth,this.canvas.clientHeight);
  this.ps=this.ps.filter(p=>(p.t+=ms)<p.life);
  for(const p of this.ps){
   const f=p.t/p.life,k=Math.exp(-p.drag*dt);
   p.vx*=k;p.vy=p.vy*k+p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;
   g.globalAlpha=f>.7?(1-f)/.3:1;g.fillStyle=g.strokeStyle=p.c;
   if(p.k==="ring"){const e=1-(1-f)**3,r=p.s*(.5+e*1.1);g.globalAlpha=.55*(1-f)**1.6;g.drawImage(halo(p.c),p.x-r,p.y-r*.26,r*2,r*.52);continue}
   g.save();g.translate(p.x,p.y);g.rotate(p.r);
   if(p.k==="dust"){g.globalAlpha*=.3;const r=p.s*(1.6+f*2.4);g.drawImage(puff(p.c),-r,-r*.6,r*2,r*1.2)}
   else if(p.k==="star"){
    g.beginPath();for(let i=0;i<10;i++){const q=i*Math.PI/5-Math.PI/2,r=i%2?p.s*.45:p.s;g.lineTo(Math.cos(q)*r,Math.sin(q)*r)}g.closePath();g.fill();
   }else if(p.k==="streamer"){
    g.lineWidth=p.s*.5;g.beginPath();for(let i=0;i<=8;i++)g.lineTo((i-4)*p.s*.8,Math.sin(i*1.2+p.t/70)*p.s*.7);g.stroke();
   }else{g.scale(1,Math.cos(p.t/90+p.s));g.fillRect(-p.s/2,-p.s*.35,p.s,p.s*.7)}
   g.restore();
  }
  g.globalAlpha=1;
  this.raf=this.ps.length?requestAnimationFrame(this.frame):0;
 };
}
