import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {chromium,type Page} from "playwright";
const base=new URL(process.env.ENTRY_TEST_URL!);assert.equal(base.hostname,"127.0.0.1");
const out=process.env.SCOUT_EVIDENCE!;mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox"]});
const btn=(p:Page,name:string)=>p.getByRole("button",{name,exact:true});
try{
 for(const mode of ["dropSend","dropAck","dropAckAndRead"] as const){
  const host=await b.newContext({viewport:{width:1366,height:768}});
  const guest=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  let armed=false,sendLost=0,ackLost=0,readLost=0;
  try{
   const h=await host.newPage(),g=await guest.newPage();
   await g.routeWebSocket(u=>u.hostname===base.hostname&&u.pathname==="/socket.io/",ws=>{
    const server=ws.connectToServer();let receipt:string|undefined;
    ws.onMessage(frame=>{
     const text=typeof frame==="string"?frame:"";
     const action=/^42(\d+)\["scout:action",/.exec(text);
     if(armed&&action&&text.includes('"type":"LEAVE"')){
      if(mode==="dropSend"){armed=false;sendLost++;return}
      receipt=action[1];
     }
     if(mode==="dropAckAndRead"&&ackLost&&/^42(\d+)\["scout:join",/.test(text)){readLost++;return}
     server.send(frame);
    });
    server.onMessage(frame=>{
     const ack=typeof frame==="string"?/^43(\d+)\[/.exec(frame):null;
     if(receipt&&ack?.[1]===receipt){receipt=undefined;ackLost++;return}
     ws.send(frame);
    });
   });
   await h.goto(base.origin+"/?game=scout");
   await h.getByLabel("你的昵称").fill("候场房主");await btn(h,"创建马戏房").click();
   const code=(await h.getByTestId("scout-code").innerText()).trim();
   await g.goto(base.origin+"/?game=scout&room="+code);
   await g.getByLabel("入座昵称").fill("等候演员");await btn(g,"加入本桌").tap();
   const listed=h.locator(".mc-lobby-person").getByText("等候演员",{exact:true});
   await listed.waitFor();
   const credential=()=>g.evaluate(r=>[!!localStorage.getItem("scout-seat-"+r),document.cookie.includes("scout-seat-"+r+"=")],code);
   assert.deepEqual(await credential(),[true,true]);
   await btn(g,"房间管理").tap();g.once("dialog",d=>d.accept());armed=true;
   const dialog=g.getByRole("dialog",{name:"房间管理"});
   await dialog.getByRole("button",{name:"退出候场并让座"}).tap();
   if(mode==="dropAck"){
    await listed.waitFor({state:"hidden"});await dialog.waitFor({state:"hidden",timeout:23000});
    await btn(g,"创建马戏房").waitFor();
    assert.equal(new URL(g.url()).searchParams.has("room"),false);
    assert.deepEqual(await credential(),[false,false]);
    await g.goto(base.origin+"/?game=scout&room="+code);
    await g.getByLabel("入座昵称").waitFor();
   }else{
    if(mode==="dropAckAndRead")await listed.waitFor({state:"hidden"});
    await g.locator(".mc-error").filter({hasText:"还不能确认是否已让座"}).waitFor({state:"attached",timeout:24000});
    assert.equal(new URL(g.url()).searchParams.get("room"),code);
    assert(await dialog.isVisible());assert.deepEqual(await credential(),[true,true]);
    if(mode==="dropSend")await listed.waitFor();
    await g.screenshot({path:out+"/退出-"+mode+".png"});
   }
   assert.equal(sendLost,mode==="dropSend"?1:0);assert.equal(ackLost,mode==="dropSend"?0:1);
   assert.equal(readLost>0,mode==="dropAckAndRead");
   console.log(JSON.stringify({mode,sendLost,ackLost,readLost,credentialCleared:mode==="dropAck",dialogClosed:mode==="dropAck",roomActuallyStillSeated:mode==="dropSend"}));
  }finally{await Promise.all([host.close(),guest.close()])}
 }
}finally{await b.close()}
