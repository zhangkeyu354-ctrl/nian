// 从仓库已有 Kenney CC0 采样生成本地酒馆音效。运行 node scripts/render-lt-audio.cjs。
const fs=require("fs"),{chromium}=require("playwright");
const root="apps/web/public/assets/", rate=32000;
const clip=(secs)=>new Float32Array(Math.round(rate*secs));
function save(file,a){
 const out=Buffer.alloc(44+a.length*2);
 out.write("RIFF");out.writeUInt32LE(out.length-8,4);out.write("WAVEfmt ",8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);out.write("data",36);out.writeUInt32LE(out.length-44,40);a.forEach((v,i)=>out.writeInt16LE(Math.round(32767*Math.max(-1,Math.min(1,v))),44+2*i));fs.writeFileSync(file,out);
}
function mix(a,b,start,vol,speed=1){
 for(let i=0,k=Math.round(start*rate);i*speed<b.length-1&&k<a.length;i++,k++){
 const j=Math.floor(i*speed);a[k]+=vol*(b[j]+(b[j+1]-b[j])*(i*speed-j))
 }
}
(async()=>{
 const samples={};
 const b=await chromium.launch(),p=await b.newPage();
 for(const file of ["dice-throw-1","dice-throw-2","dice-throw-3","dice-shake-1","die-throw-1","chip-lay-1","chip-lay-2","chips-collide-1","card-place-1","card-slide-1","card-shove-1","casino_cardShuffle","bookPlace2","bookClose","dropLeather","handleCoins2"]){
 const src=root+((file.includes("-")?"spots/sfx/":"cc0/sfx/")+file+".mp3");
 const data=await p.evaluate(async d=>{
 const c=new OfflineAudioContext(1,32000,32000);
 const x=await c.decodeAudioData(Uint8Array.from(atob(d),s=>s.charCodeAt()).buffer);
 let out="";const raw=new Uint8Array(x.getChannelData(0).buffer);
 for(let i=0;i<raw.length;i+=8192)out+=String.fromCharCode(...raw.slice(i,i+8192));
 return btoa(out);
 },fs.readFileSync(src).toString("base64"));
 const bin=Buffer.from(data,"base64"),a=new Float32Array(bin.buffer,bin.byteOffset,bin.length/4);
 const peak=a.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
 const trim=Math.max(0,a.findIndex(v=>Math.abs(v)>peak*.035)-120);
 samples[file]=a.slice(trim).map(x=>x/peak);
 console.log(file,(samples[file].length/rate).toFixed(2),peak.toFixed(2));
 }
 await b.close();
 const S=samples;
let rng=17273;
const noise=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/2147483648-1);
function body(a,t,hz,amount,decay){
 for(let i=0;i<rate*decay*6;i++){
 const s=i/rate,k=Math.floor(t*rate)+i;
 if(k>=a.length)break;
 a[k]+=Math.min(1,s*1250)*amount*Math.exp(-s/decay)*Math.sin(2*Math.PI*hz*s);
 }}
function wood(a,t,v){
 [[116,.52,.066],[197,.27,.048],[311,.2,.03],[485,.14,.02],[781,.08,.014]].forEach(([f,g,d])=>body(a,t,f,v*g,d));
}
function glass(a,t,v,hz=1405){
 [[1,.32,.22],[1.007,.24,.16],[2.28,.14,.085],[3.73,.08,.032]].forEach(([r,g,d])=>body(a,t,hz*r,v*g,d));
}

function cue(name,seconds,peak,layers,extras=()=>{}){
 const a=clip(seconds);
 for(const [key,t,v,r=1,length=seconds] of layers){
 const src=S[key].slice(0,Math.floor(length*rate)).map((v,i)=>v*Math.max(0,Math.min(1,(length-i/rate)*60)));
 mix(a,src,t,v,r);
 }
 extras(a);
 // Lightly damp the upper transients, add short early reflections and a diffuse tail.
 const dry=a.slice();let lp=0,hp=0;
 for(let i=0;i<a.length;i++){lp+=.71*(dry[i]-lp);hp+=.012*(lp-hp);dry[i]=lp-hp;}
 a.set(dry);
 for(const [ms,v] of [[12,.084],[21,-.065],[32,.046],[49,.032],[68,-.025]])mix(a,dry,ms/1000,v);
 for(let i=0;i<32;i++)mix(a,dry,.026+i*.005+noise()*.002,noise()*.021*Math.exp(-i/14));
 const max=a.reduce((m,x)=>Math.max(m,Math.abs(x)),.001);
 const final=a.map((v,i)=>peak*Math.tanh(1.6*v/max)/.922*Math.min(1,(a.length-i)/1500,i/10));

 save(root+"lt/sound/"+name+".wav",final);
}
fs.mkdirSync(root+"lt/sound",{recursive:true});
for(let n=0;n<2;n++){
 cue("cast"+n,.91,.58,[["dice-shake-1",0,.62,1.14+n*.06,.39],["dice-throw-"+(n+1),.31,.78,.98],["die-throw-1",.34,.38,1.07+n*.09],["dice-throw-3",.393,.35,1.1]],a=>wood(a,.31,.22));
 cue("paper"+n,.27,.34,[[n?"card-slide-1":"card-place-1",0,.75,1.21],["card-shove-1",.006,.25,1.45,.16]]);
 cue("place"+n,.49,.56,[["card-shove-1",0,.4,1.18,.22],["card-place-1",.083,.72,.89+n*.05],["bookClose",.082,.23,1.15]],a=>wood(a,.084,.25));
}
cue("deal",1.05,.49,[["casino_cardShuffle",0,.65,1.29,.82],["card-slide-1",.54,.32,1.15],["card-place-1",.61,.43,1.08],["card-slide-1",.72,.32,1.24]]);
cue("tap",.18,.22,[["chip-lay-2",0,.76,.78]],a=>wood(a,0,.17));
cue("tick",.13,.15,[["chip-lay-1",0,.55,.68]],a=>body(a,0,611,.18,.016));
cue("bid",.32,.43,[["chip-lay-1",0,.42,.81],["chip-lay-2",.069,.32,.92]],a=>{wood(a,0,.28);wood(a,.068,.16)});
cue("open",.52,.48,[["die-throw-1",.023,.46,.91],["dice-throw-2",.014,.67,1.1]],a=>wood(a,0,.34));
cue("slam",.64,.68,[["bookClose",0,.66,.81],["bookPlace2",.004,.29,.74],["chips-collide-1",.063,.12,.84]],a=>{wood(a,0,.72);glass(a,.081,.025,1210)});
cue("glass",.83,.29,[["chip-lay-2",.004,.48,.94],["chips-collide-1",.092,.14,.87]],a=>{glass(a,.003,.21);glass(a,.091,.085,1702);wood(a,.002,.13)});
cue("safe",.65,.46,[["bookPlace2",0,.24,1.29],["chip-lay-1",.007,.12,.64]],a=>{wood(a,0,.32);glass(a,.008,.055,1163)});
cue("loss",1.12,.60,[["dropLeather",.016,.43,.67],["bookClose",.09,.31,.64]],a=>{wood(a,.09,.55);body(a,.08,79,.27,.29);body(a,.107,112,.14,.22);glass(a,.14,.022,921)});
cue("win",1.2,.46,[["handleCoins2",0,.2,.93],["chips-collide-1",.19,.15,.94]],a=>{glass(a,.041,.24,1046);glass(a,.163,.23,1319);glass(a,.31,.22,1568)});
})();
