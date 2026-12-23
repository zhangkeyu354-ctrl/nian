// 每种演出录一段。先 npm run build，再 PT=3431 ONLY=flip7,bust,saved,freeze,flip3 npx tsx docs/flip7/check/演出录像.mts；电脑尺寸加 SIZE=w
// 每段是一串 jpg 和 list.txt，用 ffmpeg -f concat -safe 0 -i list.txt 合成录像；放在 OUT/film
import { chromium } from "playwright";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
const OUT=process.env.OUT??"/tmp/fl-check";
import { createFL, reduceFL, waiting, isNumber } from "../../../packages/flip7/src/index.ts";
import { botMove } from "../../../packages/flip7/src/bot.ts";
const names=["小张","🤖小七","🤖赌神","🤖稳稳"]; const dir=OUT+"/rooms"+process.env.PT; rmSync(dir,{recursive:true,force:true}); mkdirSync(dir,{recursive:true});
const top=(s:any,cs:string[])=>{for(const c of [...cs].reverse()){const i=s.deck.indexOf(c);if(i<0)throw Error("no "+c);s.deck.splice(i,1);s.deck.push(c);}return s;};
function find(ok:(s:any)=>boolean){for(let seed=1;seed<9000;seed++){let s=createFL(names,{seed});for(let k=0;k<300&&s.phase!=="FINISHED";k++){const w=waiting(s),me=s.players[0];if(s.phase==="PLAY"&&!s.pending&&w[0]===0&&ok(s))return structuredClone(s);const a=w[0];const c=s.phase==="PLAY"&&a===0&&!s.pending?{type:"HIT",actor:0} as any:botMove(s,a)??{type:"ACK",actor:a};s=reduceFL(s,c);}}throw Error("none");}
const L=(s:any)=>s.players[0].line.length, me=(s:any)=>s.players[0];
const fresh=(s:any)=>["n0","n1","n2","n3","n4","n5","n6","n7","n8","n9","n10","n11","n12"].filter(c=>!me(s).line.includes(c)&&s.deck.includes(c));
const dup=(s:any)=>me(s).line.find((c:string)=>s.deck.includes(c));
const C:Record<string,()=>any>={
 bust:()=>{const s=find(s=>L(s)>=4&&!me(s).second&&!!dup(s));return top(s,[dup(s)!]);},
 saved:()=>{const s=find(s=>L(s)>=3&&me(s).second&&!!dup(s));return top(s,[dup(s)!]);},
 flip7:()=>{const s=find(s=>L(s)===6&&fresh(s).length>0);return top(s,[fresh(s)[0]]);},
 freeze:()=>{const s=find(s=>L(s)>=2&&s.deck.includes("freeze")&&s.players.filter((p:any)=>p.status==="active").length>=3);return top(s,["freeze"]);},
 flip3:()=>{const s=find(s=>L(s)>=1&&L(s)<=3&&s.deck.includes("flip3")&&s.deck.includes("p8")&&fresh(s).length>5&&s.players.filter((p:any)=>p.status==="active").length>=3);const f=fresh(s);return top(s,["flip3",f[0],"p8",f[1]]);},
};
const pick=(process.env.ONLY??Object.keys(C).join()).split(",");const Z=process.env.SIZE==="w"?{width:1440,height:900}:{width:390,height:844};
const code:Record<string,string>={};let k=0;for(const c of pick){const s=C[c]();code[c]="PL"+"CDEFGHJK"[k++]+"2";writeFileSync(`${dir}/${code[c]}.json`,JSON.stringify({schema:1,game:"flip7",code:code[c],version:1,count:4,deadline:Date.now()+43000,deadlineKey:"x",players:names.map((name,i)=>({id:"p"+i,name,token:i?"b"+i:"tok",ready:true,bot:i>0})),state:s,seq:{},createdAt:Date.now(),updatedAt:Date.now()}));}
const srv=spawn("npx",["tsx","apps/server/src/main.ts"],{cwd:process.cwd(),env:{...process.env,PORT:process.env.PT!,FL_DATA_DIR:dir,DBD_DATA_DIR:OUT+"/dbd"},stdio:"ignore",detached:true});
for(let i=0;i<80;i++){if(await fetch(`http://127.0.0.1:${process.env.PT}/api/health`).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,300));}
const b=await chromium.launch({executablePath:process.env.PW_CHROME||undefined});const err:string[]=[];
for(const c of pick){const ctx=await b.newContext({viewport:Z,deviceScaleFactor:process.env.SIZE==="w"?1:2});await ctx.addInitScript(([k])=>localStorage.setItem("fl:"+k,"tok"),[code[c]]);const p=await ctx.newPage();p.on("pageerror",e=>err.push(c+e));p.on("console",m=>m.type()==="error"&&!/Failed to load/.test(m.text())&&err.push(c+m.text()));
 await p.goto(`http://127.0.0.1:${process.env.PT}/?game=fl&room=${code[c]}`);await p.waitForSelector("[data-testid=fl-hit]");await p.waitForTimeout(700);
 const cdp=await ctx.newCDPSession(p);const fr:string[]=[];const fd=`${OUT}/film/${Z.width}-${c}`;rmSync(fd,{recursive:true,force:true});mkdirSync(fd,{recursive:true});
 cdp.on("Page.screencastFrame",(e:any)=>{const n=String(fr.length).padStart(4,"0")+".jpg";writeFileSync(fd+"/"+n,Buffer.from(e.data,"base64"));fr.push(n+" "+e.metadata.timestamp);cdp.send("Page.screencastFrameAck",{sessionId:e.sessionId}).catch(()=>{});});
 await cdp.send("Page.startScreencast",{format:"jpeg",quality:88,everyNthFrame:1});await p.waitForTimeout(900);
 const snap=p.waitForTimeout(c==="flip3"?9000:c==="flip7"?6800:c==="freeze"?5200:4200);
 if(c==="saved"){const d=(await p.locator("[data-testid=fl-deck]").boundingBox())!;await p.mouse.move(d.x+40,d.y+60);await p.mouse.down();await p.mouse.move(d.x+120,d.y+110,{steps:5});await p.waitForTimeout(250);await p.mouse.up();}else if(c==="bust")await p.click("[data-testid=fl-deck]");else await p.click("[data-testid=fl-hit]");
 if(c==="freeze"){await p.waitForSelector(".fl-stagecard.mine",{timeout:9000});const d=(await p.locator(".fl-stagecard.mine").boundingBox())!,o=(await p.locator(".fl-opp.can").first().boundingBox())!;await p.mouse.move(d.x+d.width/2,d.y+d.height/2);await p.mouse.down();await p.mouse.move(o.x+o.width/2,o.y+o.height/2,{steps:8});await p.waitForTimeout(350);await p.mouse.up();}
 if(c==="flip3"){await p.waitForSelector(".fl-target.self",{timeout:9000});await p.click(".fl-target.self");}
 await snap;await cdp.send("Page.stopScreencast");let L="";for(let i=0;i<fr.length;i++){const[n,t]=fr[i].split(" ");const d=i+1<fr.length?+fr[i+1].split(" ")[1]-+t:.2;L+=`file '${fd}/${n}'\nduration ${d.toFixed(4)}\n`;}writeFileSync(fd+"/list.txt",L);console.log(c,fr.length);await ctx.close();}
console.log("err",err);await b.close();process.kill(-srv.pid!);process.exit(0);
