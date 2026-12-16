// Uses only a freshly created local fixture store; production is never a destination.
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {createServer} from "node:net";
import {chromium,type Page} from "playwright";
import {premiumSetup,type PCard} from "../packages/love-letter/src/premium.ts";
import {setup} from "../packages/love-letter/src/engine.ts";
import type {LLRoomData} from "../packages/love-letter/src/protocol.ts";
const evidence=process.env.LL_EVIDENCE??join(tmpdir(),"ll-receipt-evidence");mkdirSync(evidence,{recursive:true});
const store=mkdtempSync(join(tmpdir(),"ll-receipt-fixture-"));
const seed=(code:string,mode:LLRoomData["edition"],state:NonNullable<LLRoomData["state"]>)=>{
 const names=["松枝","梨雨","棠叶","青杏","北星","白芷","晚霞","青荷"];
 const local=state.seats.map((_,i)=>({id:"fixture-id-"+i,name:names[i],token:"local-test-only-seat-"+i}));
 const record:LLRoomData={schema:1,code,version:1,match:1,updatedAt:Date.now(),party:false,hostId:local[0].id,edition:mode,players:local,state};
 writeFileSync(join(store,code+".json"),JSON.stringify(record),{mode:0o600});
};
const fixture=(hands:PCard[][],discard:PCard[][]=[],draw:PCard[]=[])=>{
 const g=premiumSetup(5,0,n=>n-1);g.deck=[...draw];
 g.seats.forEach((s,i)=>{s.hand=[...hands[i]];s.discard=[...(discard[i]??[])];s.alive=!!s.hand.length;});return g;
};
seed("BNSX","premium",fixture([[4,8],[9],[2],[3],[]],[[15,15]]));
seed("DSCX","premium",fixture([[4,7],[16],[2],[3],[]],[[],[8]]));
seed("BSPX","premium",fixture([[4,18],[9],[2],[3],[]]));
seed("SYCP","premium",fixture([[14,1],[4],[2],[3],[7]],[],[2,3,5]));
const big=setup(8,0,n=>n-1,undefined,"big");big.round=8;big.deck=[];
big.seats.forEach((s,i)=>{s.hand=i===0?[4,8]:i===1?[9]:[];s.alive=i<2;s.favor=i===0?5:i===1?2:0;});
seed("BGFX","big",big);
const modern=setup(2,0,n=>n-1);modern.deck=[];modern.seats[0].hand=[4,7];modern.seats[1].hand=[2];seed("STDX","modern",modern);
const pick=createServer();await new Promise<void>(r=>pick.listen(0,"127.0.0.1",r));
const port=(pick.address() as {port:number}).port;await new Promise<void>(r=>pick.close(()=>r()));
const base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,PORT:String(port),HOST:"127.0.0.1",ASSET_CDN_BASE:"off",LL_DATA_DIR:store,DBD_DATA_DIR:join(store,"data"),PARTY_DATA_DIR:join(store,"party")},stdio:["ignore","ignore","inherit"]});
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox"]});
const errors:string[]=[];
try{
 let ready=false;for(let i=0;i<100;i++){
  try{if((await fetch(base+"/api/health")).ok){ready=true;break;}}catch{ /* starts asynchronously */ }
  await new Promise(r=>setTimeout(r,150));
 }
 assert(ready,"local instance did not start");
 const page=async(code:string,seat:number|null,size:{width:number;height:number})=>{
  const p=await browser.newPage({viewport:size,hasTouch:size.width<600,isMobile:size.width<600});p.on("pageerror",e=>errors.push(e.message));
  if(seat!==null)await p.addInitScript(({code,seat})=>localStorage.setItem("ll-seat-"+code,"local-test-only-seat-"+seat),{code,seat});
  await p.goto(base+"/?game=ll&room="+code);await p.getByTestId("ll-table").waitFor();return p;
 };
 const mobile={width:360,height:640},desktop={width:1366,height:768};
 const action=async(p:Page,id:number,target?:string)=>{
  await p.locator(".ll-hand button[data-ll-card='"+id+"']").click();
  if(target){const seat=p.locator("[data-ll-seat-action]").filter({hasText:target});await seat.click();assert.equal(await seat.getAttribute("aria-pressed"),"true");}
  await p.getByTestId("ll-confirm").click();
 };
 const artwork=async(p:Page,pattern:RegExp)=>{
  const paths=await p.locator(".ll-hand .ll-portrait-painting image").evaluateAll(es=>es.map(e=>e.getAttribute("href")));
  assert(paths.some(x=>x&&pattern.test(x)),"expected original atlas on the live court card");
  for(const path of new Set(paths)){assert(path);const res=await p.request.get(new URL(path,p.url()).toString());assert(res.ok()&&/^image\/jpeg/.test(res.headers()["content-type"]??""),"sprite request is a real JPEG");}
 };
 const bonus=await page("BNSX",0,mobile);
 const guest=await page("BNSX",null,desktop);assert.equal(await guest.locator(".ll-hand .ll-card").count(),0);
 await action(bonus,4);
 await bonus.getByText("印值 7 ＋ 伯爵 2 ＝ 实算 9",{exact:true}).waitFor();
 await guest.getByText("印值 8 · 实算 8",{exact:true}).waitFor();
 assert.match(await bonus.getByTestId("ll-result").innerText(),/你 赢了这轮/);
 assert.equal(await bonus.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 const undo=bonus.getByRole("button",{name:"洗牌，开始下一轮",exact:true});await undo.scrollIntoViewIfNeeded();
 assert(await undo.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
 await bonus.getByTestId("ll-result").scrollIntoViewIfNeeded();await bonus.screenshot({path:join(evidence,"豪华_伯爵加成_360.png")});
 await guest.screenshot({path:join(evidence,"豪华_伯爵加成_桌面旁观.png")});
 const tie=await page("DSCX",0,mobile);await action(tie,4);
 await tie.getByTestId("ll-discard-tie").waitFor();assert.match(await tie.getByTestId("ll-result").innerText(),/梨雨 赢了这轮/);
 assert.equal(await tie.getByText(/弃牌总点 [47]/).count(),2);
 await tie.getByTestId("ll-result").scrollIntoViewIfNeeded();await tie.screenshot({path:join(evidence,"豪华_弃牌总点_360.png")});
 const bishop=await page("BSPX",0,desktop);await artwork(bishop,/court-premium/);await bishop.screenshot({path:join(evidence,"豪华_新肖像桌面.png")});await action(bishop,4);
 await bishop.getByTestId("ll-princess-precedence").waitFor();assert.match(await bishop.getByTestId("ll-result").innerText(),/梨雨 赢了这轮/);
 await bishop.screenshot({path:join(evidence,"豪华_公主优先_桌面.png")});
 await bishop.getByRole("button",{name:"规则",exact:true}).click();
 await bishop.getByText("怎么算 · 角色与牌数",{exact:true}).click();
 await bishop.getByText(/主教只猜其他玩家，不能猜 1。原版规则书对这两点没写明/).waitFor();
 await bishop.getByText(/本站房规.*刺客自动亮牌反制.*剩两人也不换小牌组.*循环互克，先排除主教/).waitFor();
 await bishop.screenshot({path:join(evidence,"豪华_本站房规_桌面.png")});
 const syc=await page("SYCP",0,mobile),target=await page("SYCP",1,desktop);
 await action(syc,14,"梨雨");
 await syc.locator(".ll-public-receipt[data-kind=forced]").waitFor();assert.match(await syc.locator(".ll-public-receipt[data-kind=forced]").innerText(),/只对紧接着打出的一张生效/);
 await syc.screenshot({path:join(evidence,"豪华_谄臣提示_360.png")});
 await action(target,4);await target.locator(".ll-public-receipt").filter({hasText:"你 打出 侍女"}).waitFor();
 assert.equal(await syc.getByText("指定目标",{exact:true}).count(),0);
 const bigGame=await page("BGFX",0,desktop);
 await bigGame.getByRole("button",{name:"规则",exact:true}).click();
 await bigGame.getByText("怎么算 · 角色与牌数",{exact:true}).click();
 await bigGame.getByText(/原版单轮比牌并列最高者各得一枚好感/).waitFor();
 await bigGame.getByText(/本站推断.*原版未明确整局同分.*由房主在这些玩家中确认最年轻者/).waitFor();
 await bigGame.screenshot({path:join(evidence,"多人_区分原版与本站推断_桌面.png")});
 await bigGame.getByRole("button",{name:"关闭规则",exact:true}).click();
 await action(bigGame,4);
 const match=bigGame.getByTestId("ll-match-result"),round=bigGame.getByTestId("ll-round-result");
 await match.waitFor();assert.match(await match.innerText(),/八轮总好感/);assert.match(await match.innerText(),/你 获胜[\s\S]*5 枚/);
 assert.match(await round.innerText(),/梨雨 赢了这轮/);assert.match(await round.innerText(),/公主 · 8/);
 assert(await round.locator(".ll-winning-cards").getByText("公主 · 8",{exact:true}).isVisible());
 assert(await match.evaluate(el=>!!el.previousElementSibling?.matches('[data-testid=ll-round-result]')),"the public round reveal comes before match standings");
 await bigGame.screenshot({path:join(evidence,"多人_八轮总分与本轮_桌面.png"),animations:"disabled"});
 const baseGame=await page("STDX",0,mobile);await artwork(baseGame,/court-original/);await baseGame.screenshot({path:join(evidence,"现代_新肖像360.png")});await action(baseGame,4);await baseGame.getByTestId("ll-result").waitFor();
 assert.doesNotMatch(await baseGame.getByTestId("ll-result").innerText(),/实算|弃牌总点|基础牌序/);
 await baseGame.getByTestId("ll-result").scrollIntoViewIfNeeded();await baseGame.screenshot({path:join(evidence,"现代_简洁结算_360.png")});
 assert.deepEqual(errors,[]);
 console.log("Verified real served modern/Premium art, Count math on mobile and desktop, discard tie, Princess priority, visible Bishop ruling, Sycophant consumed, Big standings distinct from round, compact modern result; no unhandled page errors.");
}finally{await browser.close();server.kill();}
