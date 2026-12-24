/** 情书粒子：玫瑰花瓣、火星、蜡屑、碎纸、烟，全画在一张画布上；没有粒子时不跑帧。坐标相对牌桌左上角。 */
export type Bit="petal"|"ember"|"spark"|"wax"|"paper"|"smoke"|"ring";
type P={k:Bit;x:number;y:number;vx:number;vy:number;r:number;vr:number;s:number;c:string;t:number;life:number;g:number;drag:number;w:number};
export type Burst={count:number;colors:string[];speed?:number;angle?:number;spread?:number;size?:number;life?:number;gravity?:number;width?:number;height?:number;drag?:number};
const MAX=240,sprites=new Map<string,HTMLCanvasElement>();
function soft(c:string,ring=false){
 const key=c+ring;let s=sprites.get(key);if(s)return s;
 s=document.createElement("canvas");s.width=s.height=64;
 const g=s.getContext("2d")!,r=g.createRadialGradient(32,32,0,32,32,32);
 for(const [at,a] of (ring?[[0,"00"],[.62,"00"],[.85,"ee"],[1,"00"]]:[[0,"ff"],[.35,"8c"],[1,"00"]]) as [number,string][])r.addColorStop(at,c+a);
 g.fillStyle=r;g.fillRect(0,0,64,64);sprites.set(key,s);return s;
}
export class Particles{
 private ps:P[]=[];private raf=0;private last=0;private g:CanvasRenderingContext2D|null;
 constructor(private canvas:HTMLCanvasElement){this.g=canvas.getContext("2d");}
 burst(k:Bit,x:number,y:number,o:Burst){
  if(!this.g)return;
  const speed=o.speed??200,angle=o.angle??-Math.PI/2,spread=o.spread??Math.PI*2;
  for(let i=0;i<o.count&&this.ps.length<MAX;i++){
   const a=angle+(Math.random()-.5)*spread,v=speed*(.4+Math.random()*.8);
   this.ps.push({k,x:x+(Math.random()-.5)*(o.width??0),y:y+(Math.random()-.5)*(o.height??0),vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:Math.random()*6.3,vr:(Math.random()-.5)*(k==="petal"?4:12),
    s:(o.size??6)*(.65+Math.random()*.7),c:o.colors[i%o.colors.length]!,t:0,life:(o.life??900)*(.7+Math.random()*.6),g:o.gravity??(k==="ember"||k==="smoke"?-60:k==="petal"?90:560),drag:o.drag??(k==="petal"?1.4:k==="spark"?3:2),w:Math.random()*6.3});
  }
  this.start();
 }
 ring(x:number,y:number,size:number,color:string,life=520){
  if(!this.g)return;
  this.ps.push({k:"ring",x,y,vx:0,vy:0,r:0,vr:0,s:size,c:color,t:0,life,g:0,drag:0,w:0});this.start();
 }
 stop(){cancelAnimationFrame(this.raf);this.raf=0;this.ps=[];this.g?.clearRect(0,0,this.canvas.width,this.canvas.height);}
 /** 画布跟着牌桌大小走；转屏后不重设，旧画面会留在新尺寸擦不到的地方 */
 private fitSize(){
  const d=Math.min(2,devicePixelRatio||1),w=Math.round(this.canvas.clientWidth*d),h=Math.round(this.canvas.clientHeight*d);
  if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  this.g!.setTransform(d,0,0,d,0,0);
 }
 private start(){
  if(this.raf)return;
  this.fitSize();this.last=performance.now();this.raf=requestAnimationFrame(this.frame);
 }
 private frame=(now:number)=>{
  const g=this.g!,ms=Math.min(40,now-this.last),dt=ms/1000;this.last=now;this.fitSize();
  g.clearRect(0,0,this.canvas.clientWidth,this.canvas.clientHeight);
  this.ps=this.ps.filter(p=>(p.t+=ms)<p.life);
  for(const p of this.ps){
   const f=p.t/p.life,k=Math.exp(-p.drag*dt);
   p.vx=p.vx*k+(p.k==="petal"?Math.sin(p.t/260+p.w)*70*dt:0);p.vy=p.vy*k+p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;
   g.globalAlpha=f>.65?(1-f)/.35:Math.min(1,p.t/60);g.fillStyle=g.strokeStyle=p.c;
   if(p.k==="ring"){const e=1-(1-f)**3,r=p.s*(.35+e*.95);g.globalAlpha=.8*(1-f)**1.5;g.drawImage(soft(p.c,true),p.x-r,p.y-r*.62,r*2,r*1.24);continue;}
   if(p.k==="smoke"){const r=p.s*(1+f*2.6);g.globalAlpha*=.34;g.drawImage(soft(p.c),p.x-r,p.y-r,r*2,r*2);continue;}
   if(p.k==="ember"){const r=p.s*(1.2-f*.6)*(.8+.3*Math.sin(p.t/45+p.w));g.globalCompositeOperation="lighter";g.drawImage(soft(p.c),p.x-r,p.y-r,r*2,r*2);g.globalCompositeOperation="source-over";continue;}
   g.save();g.translate(p.x,p.y);
   if(p.k==="spark"){g.rotate(Math.atan2(p.vy,p.vx));g.globalCompositeOperation="lighter";const l=p.s*(1+Math.hypot(p.vx,p.vy)/90);g.fillRect(-l,-p.s*.13,l*2,p.s*.26);}
   else{
    g.rotate(p.r);
    if(p.k==="petal"){const s=p.s;g.scale(1,.45+.55*Math.abs(Math.cos(p.t/330+p.w)));g.beginPath();g.moveTo(0,s);g.bezierCurveTo(-s*1.15,s*.35,-s*.8,-s,0,-s*.62);g.bezierCurveTo(s*.8,-s,s*1.15,s*.35,0,s);g.fill();g.globalAlpha*=.3;g.fillStyle="#ffd9cf";g.beginPath();g.ellipse(-s*.25,-s*.1,s*.2,s*.5,.4,0,7);g.fill();}
    else if(p.k==="wax"){g.beginPath();g.ellipse(0,0,p.s*.6,p.s*.42,0,0,7);g.fill();g.globalAlpha*=.6;g.fillStyle="#ff9d92";g.beginPath();g.ellipse(-p.s*.15,-p.s*.12,p.s*.16,p.s*.08,0,0,7);g.fill();}
    else{g.scale(1,Math.cos(p.t/100+p.w));g.beginPath();g.moveTo(-p.s*.6,-p.s*.4);g.lineTo(p.s*.5,-p.s*.5);g.lineTo(p.s*.6,p.s*.35);g.lineTo(-p.s*.4,p.s*.5);g.fill();}
   }
   g.restore();
  }
  g.globalAlpha=1;this.raf=this.ps.length?requestAnimationFrame(this.frame):0;
 };
}
