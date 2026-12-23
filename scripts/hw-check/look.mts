import { chromium } from "playwright";
import { Bot, random } from "./bots.ts";
const URL=process.env.HW_URL??"http://127.0.0.1:3420", N=+(process.env.N??4), VAR=process.env.VARIANT??"classic", OUT=process.env.OUT??"/tmp/shots", ROUNDS=+(process.env.ROUNDS??2);
const VPS=(process.env.VPS??"390x844,1440x900").split(",").map(x=>x.split("x").map(Number));
import {mkdirSync} from "node:fs"; mkdirSync(OUT,{recursive:true});
const b=await chromium.launch({executablePath:"/opt/pw-browsers/chromium"});
const p=await (await b.newContext({viewport:{width:VPS[0][0],height:VPS[0][1]},hasTouch:true})).newPage();
p.on("pageerror",e=>console.log("ERR",e.message)); p.on("console",m=>{if(m.type()==="error"&&!/ERR_|404/.test(m.text()))console.log("CON",m.text().slice(0,300))});
let k=0; const shot=async(n:string)=>{for(const [w,h] of VPS){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(VPS.length>1?450:50);await p.screenshot({path:`${OUT}/${w}x${h}-${n}.jpg`,type:"jpeg",quality:80})} await p.setViewportSize({width:VPS[0][0],height:VPS[0][1]});};
await p.goto(URL+"/?game=hw");await p.waitForSelector(".hw-form");await p.waitForTimeout(800);await shot("00entry");
await p.fill(".hw-form input","小红");await p.click("text=创建房间");await p.waitForSelector(".hw-code");
const code=(await p.textContent(".hw-code b"))!.trim(),r=random(+(process.env.SEED??5));
if(VAR!=="classic"){await p.click(`.hw-seg.two >> text=${({double:"双票",party:"派对",teams:"组队"} as any)[VAR]}`);await p.waitForTimeout(300)}
for(;;){const c=parseInt((await p.textContent(".hw-stepper span"))!);if(c===N)break;await p.click(c<N?'[aria-label^="增加"]':'[aria-label^="减少"]');await p.waitForTimeout(200)}
const names=["阿明","大黄先生","青青","老周","米粒","阿豆","七七","毛毛","小鱼","阿杰","糖糖"];const bots:Bot[]=[];
for(let i=1;i<N;i++)bots.push(await Bot.join(URL,code,names[i-1],r));
await shot("01lobby");
await p.click("text=20 分");for(const x of bots)await x.act({type:"READY"});await p.click("text=我准备好了");await p.click("text=发牌开局");
await p.waitForSelector(".hw-game");await p.waitForTimeout(900);await p.screenshot({path:`${OUT}/02turn.jpg`,type:"jpeg"});
const seen=new Set<string>();const once=async(n:string)=>{if(!seen.has(n)){seen.add(n);await shot(n)}};
const has=(s:string)=>p.locator(s).count();
const hold=(x:boolean)=>bots.forEach(q=>{q.hold=x;if(!x)void q.think()});
let reveals=0;const t0=Date.now();
while(Date.now()-t0<+(process.env.MS??80000)){
 await p.waitForTimeout(120);
 if(await has(".hw-final")){await p.waitForTimeout(3200);await once("90final");await p.screenshot({path:`${OUT}/90finalfull.jpg`,type:"jpeg",fullPage:true});break}
 if(await has(".phase-tell .hw-input")){await p.waitForTimeout(1800);hold(true);await once("10tell");if(await has(".hw-hand .hw-card"))await p.locator(".hw-hand .hw-card").nth(1).click();await p.waitForTimeout(500);await p.fill(".hw-input input","回不去的夏天");await once("11tellpicked");hold(false);await p.click(".hw-dock .hw-primary");await p.waitForTimeout(300)}
 else if(await has(".phase-tell .hw-think")){hold(true);await p.waitForTimeout(2300);await once("12tellwait");hold(false);await p.waitForTimeout(500)}
 else if(await has(".phase-submit .hw-dock .hw-primary")){hold(true);await p.waitForTimeout(700);await once("20submit");const q=await p.locator(".hw-slot").count();for(let i=0;i<q;i++){await p.locator(".hw-hand .hw-card").nth(2+i).click();await p.waitForTimeout(400)}await once("21picked");await p.click(".hw-dock .hw-primary");await p.waitForTimeout(700);await once("22submitted");hold(false)}
 else if(await has(".phase-submit")){hold(true);await p.waitForTimeout(700);await once("23submitwait");hold(false);await p.waitForTimeout(300)}
 else if(await has(".phase-vote .hw-tray")){hold(true);if(!seen.has("v")){seen.add("v");for(const ms of [350,900,500]){await p.waitForTimeout(ms);await p.screenshot({path:`${OUT}/30open${ms}.jpg`,type:"jpeg"})}}await p.waitForTimeout(2600);await once("31vote");
  for(let g=0;g<3&&await has(".hw-tray [data-token]");g++){const c=p.locator(".hw-cell:not(.mine) .hw-card");await c.nth((g+1)%await c.count()).click({timeout:3000});await p.waitForTimeout(250);if(await has(".hw-preview")){await p.waitForTimeout(250);await once("32zoom");await p.click(".hw-preview-actions .hw-primary")}await p.waitForTimeout(400)}
  await once("33placed");await p.click(".hw-dock .hw-primary");await p.waitForTimeout(500);await once("34voted");hold(false)}
 else if(await has(".phase-vote")){await p.waitForTimeout(200)}
 else if(await has(".phase-reveal")){hold(true);if(reveals===0&&VPS.length===1||process.env.REV){for(let i=0;i<14;i++){await p.screenshot({path:`${OUT}/40r${String(i).padStart(2,"0")}.jpg`,type:"jpeg"});await p.waitForTimeout(420)}}
  if(await has("text=跳过演出")){if(reveals<9){await p.locator("text=跳过演出").waitFor({state:"detached",timeout:20000})}}
  await p.waitForTimeout(600);await once("50reveal"+(reveals<3?reveals:""));reveals++;await p.locator(".hw-dock .hw-primary:not([disabled])").click({timeout:1500}).catch(()=>{});hold(false);await p.waitForTimeout(300);if(reveals>=ROUNDS)break}
}
await b.close();bots.forEach(x=>x.socket.close());console.log("done",reveals,[...seen].join(" "));process.exit(0);
