// 生成自然和弦的桌面风景和蝴蝶翅（全部自绘矢量，画法取自我们动物卡下半截的层层山丘）。
// 用法：node scripts/gen-hm-scene.mjs [forest|autumn]  → apps/web/public/assets/hm/table/*.svg
import { mkdirSync, writeFileSync } from "node:fs";
const out = new URL("../apps/web/public/assets/hm/table/", import.meta.url);
mkdirSync(out, { recursive: true });
let seed=11;const rnd=(a=0,b=1)=>{seed=(seed*16807)%2147483647;return a+seed/2147483647*(b-a)};const f=n=>+n.toFixed(1);
const mix=(a,b,t)=>"#"+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,"0")).join("");
const PAL={
 forest:{sky:["#2c5a5c","#6f8a68"],sun:"#e9cf8e",mount:["#3a6266","#2d5057"],near:"#132e2c",far:"#3d6a55",crest:"#7f9a55",trunk:"#3a2b22",leaf:["#5d8a4c","#35633f"],warm:["#c98a3e","#94592b"],river:["#2f7f80","#7fc2b4"],stone:["#7b8077","#525a57"],grass:"#a9b45c"},
 autumn:{sky:["#6a4433","#b07a48"],sun:"#f3cd8a",mount:["#7a5140","#5f3d33"],near:"#2a1a15",far:"#7c5535",crest:"#a87c44",trunk:"#2f1e18",leaf:["#b87436","#87492a"],warm:["#d39a45","#a0602e"],river:["#3d6d6c","#8fbcae"],stone:["#8d7a69","#5f4d43"],grass:"#c89c50"}};
function scene(W,H,c,layers){
 let s="";const unit=Math.min(W,H)/390;
 s+=`<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="${f(W*.72)}" cy="${f(H*.075)}" r="${f(46*unit)}" fill="${c.sun}" opacity=".3"/><circle cx="${f(W*.72)}" cy="${f(H*.075)}" r="${f(74*unit)}" fill="${c.sun}" opacity=".12"/>`;
 // 远山：亮面、暗面
 for(let k=0;k<7;k++){const x=W*(k/6)+rnd(-30,30)*unit,h=rnd(46,92)*unit,w=rnd(80,130)*unit,b=H*.17;s+=`<path d="M${f(x-w)} ${f(b)}L${f(x)} ${f(b-h)}L${f(x+w)} ${f(b)}Z" fill="${c.mount[1]}"/><path d="M${f(x-w)} ${f(b)}L${f(x)} ${f(b-h)}L${f(x+w*.12)} ${f(b-h*.5)}L${f(x-w*.1)} ${f(b)}Z" fill="${c.mount[0]}"/>`;}
 const tree=(x,y,k,t)=>{const z=k*(.8+rnd()*.5),dark=t*.62;const col=(p)=>mix(p,c.near,dark);
  if(rnd()<.42){let a="";for(let j=0;j<4;j++){const w=(17-j*3.4)*z,yy=y-(8+j*10)*z,h=17*z;a+=`<path d="M${f(x-w)} ${f(yy)}L${f(x)} ${f(yy-h)}L${f(x+w)} ${f(yy)}Z" fill="${col(c.leaf[1])}"/><path d="M${f(x-w)} ${f(yy)}L${f(x)} ${f(yy-h)}L${f(x)} ${f(yy)}Z" fill="${col(c.leaf[0])}"/>`;}return `<path d="M${f(x-2*z)} ${f(y+3)}V${f(y-10*z)}H${f(x+2*z)}V${f(y+3)}Z" fill="${col(c.trunk)}"/>`+a;}
  const p=rnd()<.35?c.warm:c.leaf,L=(dx,dy,rx,ry,q)=>`<ellipse cx="${f(x+dx*z)}" cy="${f(y-dy*z)}" rx="${f(rx*z)}" ry="${f(ry*z)}" fill="${col(q)}"/>`;
  return `<path d="M${f(x-2.6*z)} ${f(y+3)}Q${f(x)} ${f(y-14*z)} ${f(x-10*z)} ${f(y-30*z)}L${f(x-6*z)} ${f(y-30*z)}L${f(x)} ${f(y-22*z)}L${f(x+8*z)} ${f(y-31*z)}L${f(x+11*z)} ${f(y-30*z)}Q${f(x+3*z)} ${f(y-14*z)} ${f(x+3*z)} ${f(y+3)}Z" fill="${col(c.trunk)}"/>`+L(-12,34,15,9.5,p[1])+L(12,35,16,10,p[1])+L(0,44,17,11,p[1])+L(-14,37,11,6,p[0])+L(8,38.500,11,6,p[0])+L(-3,48,12,6.500,p[0]);};
 const bush=(x,y,k,t)=>{const col=p=>mix(p,c.near,t*.62),p=rnd()<.3?c.warm:c.leaf;return `<path d="M${f(x-15*k)} ${f(y+3)}Q${f(x-15*k)} ${f(y-9*k)} ${f(x-5*k)} ${f(y-9*k)}Q${f(x)} ${f(y-16*k)} ${f(x+7*k)} ${f(y-9*k)}Q${f(x+17*k)} ${f(y-8*k)} ${f(x+15*k)} ${f(y+3)}Z" fill="${col(p[1])}"/><path d="M${f(x-13*k)} ${f(y-2*k)}Q${f(x-10*k)} ${f(y-8*k)} ${f(x-4*k)} ${f(y-7.5*k)}Q${f(x)} ${f(y-14*k)} ${f(x+5*k)} ${f(y-8*k)}Q${f(x-2*k)} ${f(y-8*k)} ${f(x-13*k)} ${f(y-2*k)}Z" fill="${col(p[0])}"/>`;};
 const stone=(x,y,k,t)=>{const col=p=>mix(p,c.near,t*.6);return `<path d="M${f(x-13*k)} ${f(y+3)}L${f(x-9*k)} ${f(y-7*k)}L${f(x+2*k)} ${f(y-10*k)}L${f(x+12*k)} ${f(y-4*k)}L${f(x+15*k)} ${f(y+3)}Z" fill="${col(c.stone[1])}"/><path d="M${f(x-9*k)} ${f(y-7*k)}L${f(x+2*k)} ${f(y-10*k)}L${f(x+4*k)} ${f(y-3*k)}L${f(x-6*k)} ${f(y)}Z" fill="${col(c.stone[0])}"/>`;};
 const tuft=(x,y,k,t)=>{let a="";for(const d of [-7,-3,1,5,8])a+=`<path d="M${f(x+d*.3*k)} ${f(y+2)}Q${f(x+d*.5*k)} ${f(y-9*k)} ${f(x+d*1.3*k)} ${f(y-(17-Math.abs(d))*k)}Q${f(x+d*.8*k)} ${f(y-7*k)} ${f(x+(d*.3+2)*k)} ${f(y+2)}Z" fill="${mix(c.grass,c.near,t*.6)}"/>`;return a;};
 for(let l=0;l<layers;l++){const t=l/(layers-1),y0=H*(.15+.8*Math.pow(t,.92)),amp=(10+16*t)*unit,p1=rnd(0,6),p2=rnd(0,6),wave=x=>y0+Math.sin(x/W*Math.PI*(W>H?3.4:2)+p1)*amp+Math.sin(x/W*Math.PI*(W>H?7:4.3)+p2)*amp*.4;
  const pts=[];for(let k=0;k<=28;k++)pts.push([W*k/28,wave(W*k/28)]);const d="M"+pts.map(p=>f(p[0])+" "+f(p[1])).join("L");
  const base=mix(c.far,c.near,Math.pow(t,.7));let deco="";const n=Math.round(W/unit/(W>H?82:74));
  for(let k=0;k<n;k++){const x=W*(k+rnd(.1,.9))/n,y=wave(x)+2,z=(.62+t*.85)*unit,q=rnd();deco+=q<.44?tree(x,y,z,t):q<.64?bush(x,y,z*1.1,t):q<.76?stone(x,y,z,t):tuft(x,y,z*1.2,t);}
  s+=deco+`<path d="${d}V${H}H0Z" fill="${base}"/><path d="${d}L${pts.slice().reverse().map(p=>f(p[0])+" "+f(p[1]+(5+8*t)*unit+Math.sin(p[0]/W*9+p1)*3*unit)).join("L")}Z" fill="${mix(c.crest,base,.45+.3*t)}"/><path d="${"M"+pts.map(p=>f(p[0])+" "+f(p[1]+(34+20*t)*unit+Math.sin(p[0]/W*7+p2)*9*unit)).join("L")}V${H}H0Z" fill="${mix(base,c.near,.28)}"/>`;
  for(let k=0;k<n;k++)if(rnd()<.6){const x=rnd(0,W),y=wave(x)+rnd(26,60)*unit;s+=tuft(x,y,(.35+t*.4)*unit,Math.min(1,t+.35));}
  if(l===Math.floor(layers*.45)){// 一道河湾
   const y=y0+46*unit,h=24*unit;s+=`<path d="M0 ${f(y)}C${f(W*.25)} ${f(y-h)} ${f(W*.4)} ${f(y+h*1.4)} ${f(W*.62)} ${f(y+h*.5)}S${f(W*.9)} ${f(y-h*.6)} ${W} ${f(y)}V${f(y+h*1.1)}C${f(W*.85)} ${f(y+h*.6)} ${f(W*.75)} ${f(y+h*2)} ${f(W*.58)} ${f(y+h*2)}S${f(W*.2)} ${f(y+h*.5)} 0 ${f(y+h*1.2)}Z" fill="${mix(c.river[0],c.near,.3)}"/>`;for(let k=0;k<9;k++){const x=W*(k+.3)/9;s+=`<path d="M${f(x)} ${f(y+h*.7+Math.sin(k*1.3)*5*unit)}q${f(12*unit)} ${f(-4*unit)} ${f(26*unit)} 0" stroke="${c.river[1]}" stroke-width="${f(1.6*unit)}" stroke-linecap="round" opacity=".45" fill="none"/>`;}}
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><linearGradient id="sky" x2="0" y2=".22"><stop stop-color="${c.sky[0]}"/><stop offset="1" stop-color="${c.sky[1]}"/></linearGradient></defs>${s}</svg>`;}
const pal = PAL[process.argv[2] ?? "autumn"];
seed = 11; writeFileSync(new URL("scene-tall.svg", out), scene(780, 1688, pal, 9));
seed = 23; writeFileSync(new URL("scene-wide.svg", out), scene(1920, 1080, pal, 7));

// 蝴蝶的左翅（右翅由样式镜像）
writeFileSync(new URL("wing.svg", out), `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="104" viewBox="0 0 15 26"><path d="M15 12C12 4 6 0 1.5 1.5C-.6 5 2 12 8 13.5C3 14 2 19 5 23.5C9 25 13.500 20 15 14Z" fill="#33211a"/><path d="M14 11.800C11 5 6 1.600 2.600 2.700C1.400 6 4 11 9 12.300Z" fill="#f0a03c"/><path d="M14 13.800L8.400 14.300C4.600 15 3.800 19 5.900 22.300C9 23 12.500 19 14 13.800Z" fill="#d9713a"/><path d="M14 11.800C11 8 8 5.500 4.500 4.600L3.600 6.200C5 9 7 11.500 9 12.300Z" fill="#ffc768"/><circle cx="3.800" cy="4.300" r=".8" fill="#fff3d2"/><circle cx="6.300" cy="20.500" r=".9" fill="#ffe0a0"/></svg>\n`);
