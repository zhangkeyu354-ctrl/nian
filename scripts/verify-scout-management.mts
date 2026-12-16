import assert from "node:assert/strict";
import { chromium,type Page } from "playwright";

const base=new URL(process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400");
assert(["127.0.0.1","localhost"].includes(base.hostname));
const b=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]});
const btn=(p:Page,n:string)=>p.getByRole("button",{name:n,exact:true});
const getPage=async(name:string)=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce"});const p=await c.newPage();await p.addInitScript(n=>{localStorage.setItem("zl:nickname",n);localStorage.setItem("party-name",n);localStorage.setItem("scout-sound","off")},name);return p};
const go=async(p:Page,q:string)=>p.goto(base.origin+"/?"+q);
const lobby=async(p:Page)=>p.locator(".mc-lobby").waitFor();
async function ordinarySeat(p:Page,code:string,name:string){
 await go(p,"game=scout&room="+code);await p.getByLabel("入座昵称").fill(name);await btn(p,"加入本桌").tap();
 await lobby(p);
}
async function scoutRoomMenuOpen(p:Page){
 const d=p.getByRole("dialog",{name:"房间管理"});
 if(!(await d.isVisible()))await btn(p,"房间管理").tap();
 await d.waitFor();
 return d;
}
async function partyMember(p:Page,name:string){
 const panel=p.getByRole("region",{name:"派对成员"});
 if(!(await panel.isVisible()))await p.getByRole("button",{name:/^成员 \d+\/\d+/}).tap();
 await p.getByRole("button",{name:"管理"+name,exact:true}).tap();
 return panel
}
async function readParty(p:Page){
 const brief=btn(p,"我看懂了"), l=p.locator(".mc-lobby");
 await brief.or(l).first().waitFor();
 if(await brief.isVisible())await brief.tap();
 await l.waitFor();
}
try{
 const host=await getPage("甲"),a=await getPage("乙"),g=await getPage("丙");
 await go(host,"game=scout");await host.getByLabel("你的昵称").fill("甲");await btn(host,"创建马戏房").tap();
 const code=await host.getByTestId("scout-code").innerText();
 await ordinarySeat(a,code,"乙");await ordinarySeat(g,code,"丙");
 const originalHost=await scoutRoomMenuOpen(host);
 await originalHost.getByRole("button",{name:"乙",exact:true}).tap();
 host.once("dialog",d=>d.accept());await originalHost.getByRole("button",{name:"转让房主",exact:true}).tap();
 const newHost=await scoutRoomMenuOpen(a);
 await newHost.getByText("管理座位",{exact:true}).waitFor();
 await originalHost.getByText("管理座位",{exact:true}).waitFor({state:"hidden"});
 assert.equal(await originalHost.getByRole("button",{name:"解散房间",exact:true}).count(),0);
 assert.equal(await g.getByRole("button",{name:"移出玩家",exact:true}).isVisible(),false);
 await newHost.getByRole("button",{name:"丙",exact:true}).tap();
 a.once("dialog",d=>d.accept());await newHost.getByRole("button",{name:"移出玩家",exact:true}).tap();
 await g.getByRole("alert").filter({hasText:"原座位凭证已失效"}).waitFor();
 assert.equal(await g.evaluate(c=>!!localStorage.getItem("scout-seat-"+c)||document.cookie.includes("scout-seat-"+c+"="),code),false);
 await go(g,"game=scout&room="+code);await g.getByRole("button",{name:"加入本桌",exact:true}).waitFor();
 assert.equal(await g.getByTestId("scout-hand").count(),0);
 a.once("dialog",d=>d.accept());await newHost.getByRole("button",{name:"解散房间",exact:true}).tap();
 await a.getByText("房间已解散",{exact:true}).waitFor();
 await host.getByText("房间已解散",{exact:true}).waitFor();
 await Promise.all([host,a,g].map(p=>p.context().close()));
 console.log(JSON.stringify({type:"normal",transfer:true,guestNoManagement:true,kickedCredential:false,manualReentryRequiresEmptySeat:true,dissolvedAll:true}));

 const h=await getPage("房主"),m=await getPage("伙伴"),late=await getPage("候场");
 await go(h,"party=new");await h.locator(".party-lobby").waitFor();const pcode=new URL(h.url()).searchParams.get("party")!;
 for(const p of [m,late]){await go(p,"party="+pcode);await p.locator(".party-lobby").waitFor()}
 await h.locator('.party-games button[data-game="scout"]').tap();
 await h.locator(".party-start-button").tap();await Promise.all([h,m,late].map(readParty));
 await partyMember(h,"候场");await btn(h,"移出成员").tap();await btn(h,"确认移出").tap();
 await late.locator(".mc-app").waitFor({state:"hidden"});
 await h.locator(".mc-lobby-person").filter({hasText:"候场"}).waitFor({state:"hidden"});
 if(await h.getByRole("region",{name:"派对成员"}).isVisible())await btn(h,"关闭成员列表").tap();
 await btn(m,"我准备好了").tap();await btn(h,"开始演出").tap();
 await Promise.all([h,m].map(p=>btn(p,"锁定方向").tap()));
 await h.locator('.mc-layout[data-phase="play"]').waitFor();
 await partyMember(h,"伙伴");await btn(h,"移出成员").tap();await btn(h,"确认移出").tap();
 await h.getByText(/马戏正在演出，不能移出本局玩家/).first().waitFor();
 await m.getByTestId("scout-hand").waitFor();
 if(await h.getByRole("region",{name:"派对成员"}).isVisible())await btn(h,"关闭成员列表").tap();
 await partyMember(h,"伙伴");await btn(h,"转让房主").tap();
 await h.getByRole("button",{name:"管理伙伴",exact:true}).waitFor({state:"hidden"});
 await m.getByTestId("scout-hand").waitFor();
 assert.equal(new URL(m.url()).searchParams.get("party"),pcode);
 console.log(JSON.stringify({type:"party",waitingRemovedFromBothRosters:true,playingKickDenied:true,ownershipTransferred:true,privateHandStillPresentForActualSeat:true,codeUnchanged:true}));
}finally{await b.close()}
