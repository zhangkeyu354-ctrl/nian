// 造几个局面存成房间，截各种屏幕和人数，并检查有没有重叠、溢出。先 npm run build，再 npx tsx docs/flip7/check/各尺寸截图.mts
// 只看几张：ONLY=turn4:w,turn10:s（w 电脑、t 平板竖、tl 平板横、p 手机、s 小手机、l 手机横）；图在 OUT（默认 /tmp/fl-check）
import { chromium } from "playwright";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
const OUT=process.env.OUT??"/tmp/fl-check";
import { createFL, reduceFL, waiting, bustChance } from "../../../packages/flip7/src/index.ts";
import { botMove } from "../../../packages/flip7/src/bot.ts";
const only=(process.env.ONLY??"").split(",").filter(Boolean);
const dir=OUT+"/rooms"; mkdirSync(dir,{recursive:true});
const names=["小张","🤖小七","🤖赌神","🤖稳稳","阿明","🤖算盘","🤖幸运星","🤖翻翻","🤖冻冻","🤖三连"];
type W="turn"|"pick";
function find(n:number,want:W){ for(let seed=1;seed<4000;seed++){ let s=createFL(names.slice(0,n),{seed}); for(let k=0;k<400&&s.phase!=="FINISHED";k++){ const w=waiting(s); const me=s.players[0];
  if(want==="turn"&&w[0]===0&&!s.pending&&s.phase==="PLAY"&&s.round>=2&&me.line.length>=4&&!me.second&&me.mods.length>=1&&s.players.filter(p=>p.status!=="active").length>=Math.min(2,n-2)&&s.players.some(p=>p.second)) return s;
  if(want==="pick"&&s.pending?.seat===0&&s.pending.card!=="second"&&s.pending.options.length>=Math.min(n,3)&&me.line.length>=2) return s;
  const a=w[0]; const c=s.phase==="PLAY"&&a===0&&!s.pending?{type:s.players[0].line.length<5?"HIT":"STAY",actor:0} as any:botMove(s,a)??{type:"ACK",actor:a}; s=reduceFL(s,c);} } throw Error("no "+n+want); }
const codes:Record<string,string>={}; let k=0;
for(const n of [2,4,6,10]) for(const w of ["turn","pick"] as W[]){ const s=find(n,w); const code="AB"+"CDEFGHJK"[k]+"2"; k++; codes[w+n]=code;
 writeFileSync(`${dir}/${code}.json`,JSON.stringify({schema:1,game:"flip7",code,version:1,count:n,deadline:Date.now()+43000+(s.pending?-14000:0),deadlineKey:"x",players:names.slice(0,n).map((name,i)=>({id:"p"+i,name,token:i?"bot"+i:"tok",ready:true,bot:name.startsWith("🤖")})),state:s,seq:{},createdAt:Date.now(),updatedAt:Date.now()})); }
const srv=spawn("npx",["tsx","apps/server/src/main.ts"],{cwd:process.cwd(),env:{...process.env,PORT:"3411",FL_DATA_DIR:dir,DBD_DATA_DIR:OUT+"/dbd"},stdio:"ignore",detached:true});
for(let i=0;i<60;i++){ if(await fetch("http://127.0.0.1:3411/api/health").then(r=>r.ok).catch(()=>false))break; await new Promise(r=>setTimeout(r,300)); }
const b=await chromium.launch({executablePath:process.env.PW_CHROME||undefined});
const S:Record<string,[number,number]>={p:[390,844],s:[360,640],w:[1440,900],t:[820,1180],l:[844,390],tl:[1180,820]};
const jobs:[string,string][]=(only.length?only.map(x=>x.split(":") as [string,string]):[["turn4","p"],["pick4","p"],["turn10","p"],["turn10","s"],["turn4","s"],["turn4","w"],["pick10","w"],["turn6","t"],["turn2","p"],["turn4","l"],["turn10","l"],["turn4","tl"]]);
const err:string[]=[];
for(let i=0;i<jobs.length;i+=4) await Promise.all(jobs.slice(i,i+4).map(async([c,z])=>{ const ctx=await b.newContext({viewport:{width:S[z][0],height:S[z][1]}}); await ctx.addInitScript(([k])=>localStorage.setItem("fl:"+k,"tok"),[codes[c]]); await ctx.addInitScript("globalThis.__name=(f)=>f");const p=await ctx.newPage(); p.on("pageerror",e=>err.push(c+z+e)); await p.goto(`http://127.0.0.1:3411/?game=fl&room=${codes[c]}`); await p.waitForSelector(".fl-game"); await p.waitForTimeout(1800);
 const o=await p.evaluate(()=>{const g=document.querySelector(".fl-game")!,w=document.querySelector(".fl-stagewrap")!;const r=(s:string)=>{const x=document.querySelector(s)?.getBoundingClientRect();return x?[x.left,x.top,x.right,x.bottom].map(Math.round):null};const ov:string[]=[];const els=[...document.querySelectorAll(".fl-opps,.fl-status,.fl-me,.fl-actbar,.fl-topbar,.fl-play")].map(e=>[e.className,e.getBoundingClientRect()] as const);for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){const[a,x]=els[i],[b,y]=els[j];if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>2&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>2)ov.push(a+" x "+b)}return{over:[w.scrollHeight-w.clientHeight,w.scrollWidth-w.clientWidth],ov,center:r(".fl-center"),act:r(".fl-actbar")}});
 console.log(c,z,JSON.stringify(o)); await p.screenshot({path:`${OUT}/${c}-${z}.png`}); await ctx.close(); }));
console.log("err",err); await b.close(); process.kill(-srv.pid!); process.exit(0);
