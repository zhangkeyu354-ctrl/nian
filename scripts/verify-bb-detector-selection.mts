/** 本地测试：实际游戏组件、Socket.IO 房间与两种确定残局。
 * 在项目根目录运行 node --import tsx scripts/verify-bb-detector-selection.mts。
 * 测普通桌和派对嵌入；不模拟真实通话或外网。只读项目静态图片，只写临时对局。 */
import {readFileSync,existsSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";import {join,extname} from "node:path";
import {createServer} from "node:http";import assert from "node:assert/strict";import {Server} from "socket.io";
import {chromium} from "playwright";import {build} from "esbuild";
import {attachBb} from "../apps/server/src/bb-rooms.ts";import {setup} from "../packages/bomb-busters/src/engine.ts";
const dir=mkdtempSync(join(tmpdir(),"bb-tool-e2e-")), assets=process.env.BB_ASSETS??join(process.cwd(),"apps/web/public/assets/bb");
await build({stdin:{contents:`import {createRoot} from "react-dom/client";import {jsx} from "react/jsx-runtime";import {BombBusters} from "./apps/web/src/bb/BombBusters.tsx"; const q=new URLSearchParams(location.search);createRoot(document.getElementById("root")).render(jsx(BombBusters,q.has('party') ? {code:q.get("room"),token:sessionStorage.getItem("local-test-party-seat")} : {}))`,resolveDir:process.cwd()},entryNames:"app",bundle:true,jsx:"automatic",format:"esm",external:["/assets/*"],loader:{".woff2":"file"},outdir:join(dir,"dist"),logLevel:"silent","define":{"process.env.NODE_ENV":'"production"'}});
const mime:Record<string,string>={".js":"text/javascript",".css":"text/css",".webp":"image/webp",".woff2":"font/woff2",".mp3":"audio/mpeg"};
const http=createServer((req,res)=>{ const p=new URL(req.url!,"http://localhost").pathname;
 if(p==="/"){res.writeHead(200,{"content-type":"text/html"});res.end('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{margin:0}</style><link rel=stylesheet href=/app.css><div id=root></div><script type=module src=/app.js></script>');return;}
 const base=p.startsWith("/assets/bb/")?join(assets,p.slice(11)): p==="/app.js"||p==="/app.css"?join(dir,"dist",p):"";if(!base||!existsSync(base)){res.writeHead(404);res.end();return;}res.setHeader("content-type",mime[extname(base)]||"application/octet-stream");res.end(readFileSync(base));});
const io=new Server(http);const store=attachBb(io,join(dir,"rooms"));await new Promise<void>(r=>http.listen(0,"127.0.0.1",r));const port=(http.address() as any).port;
const browser=await chromium.launch({executablePath:process.env.PW_CHROME});
const errors:string[]=[];
try{
for(const [kind,width,height] of [["普通",390,844],["派对嵌入（横屏）",844,390],["派对嵌入（桌面）",1366,768]] as const){
 for(const yellow of [false,true]){
 const party=kind!=="普通";const room=party?store.get(store.createParty(["本机","队友"],0).code)!:store.create();if(!party){room.claim("本机");room.claim("队友");}
 const st=setup(2,{mission:4,captain:0},()=>0);
 const wire=(id:number,c:"y"|"b",v:number)=>({id,c,v,tags:[]});const blue={...wire(11,"b",2),...(yellow?{cut:true as const}:{})};
 st.stands=[{seat:0,side:[],links:[],wires:[wire(10,"y",1.1),blue]},{seat:0,side:[],links:[],wires:[{...wire(12,"b",3),cut:true}]},{seat:1,side:[],links:[],wires:[wire(20,"y",7.1),wire(21,"b",2)]},{seat:1,side:[],links:[],wires:[wire(22,"b",2),wire(23,"b",2)]}];st.players[0].stands=[0,1];st.players[1].stands=[2,3];
 Object.assign(st,{step:"turn",queue:[],ask:null,doer:0,actor:0,turn:1,ready:[0,1],yellows:2});Object.assign(room.file,{match:1,state:st});room.save();const seat=room.file.players[0].token;
 const ctx=await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,deviceScaleFactor:1,reducedMotion:"reduce"});const p=await ctx.newPage();p.setDefaultTimeout(6300);p.on("pageerror",e=>errors.push(e.message));
 await p.addInitScript(({seat,code})=>{window.localStorage.setItem("bb-seat-"+code,seat);window.sessionStorage.setItem("local-test-party-seat",seat);(window as any).__bbPace=.1;},{seat,code:room.code});
 await p.goto("http://127.0.0.1:"+port+"/?game=bb&room="+room.code+(party?"&party=1":""));await p.getByTestId("bb-table").waitFor();
 const tile=(id:number)=>p.locator('[data-wire="'+id+'"]');const tap=async(id:number)=>{const b=await tile(id).boundingBox();assert(b);const x=b.x+b.width/2,y=b.y+b.height/2;if(width<1000) await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);};
 const before=JSON.stringify(room.file.state);
 if(!yellow){await tap(10);}
 await p.locator('[data-gear=role]').click();
 if(yellow){assert(await p.getByRole("button",{name:/不能报黄线/}).isDisabled());await p.getByRole("button",{name:"关闭"}).click();}
 else{
 await p.getByRole("button",{name:"现在用"}).click();assert.equal(await tile(10).getAttribute("aria-pressed"),"false");assert(await p.getByTestId("bb-go").isDisabled());
 const cancel=p.getByRole("button",{name:"取消探测"});await cancel.click();assert.equal(JSON.stringify(room.file.state),before);
 await p.locator('[data-gear=role]').click();await p.getByRole("button",{name:"现在用"}).click();await tap(11);await tap(21);
 await cancel.click();assert.equal(JSON.stringify(room.file.state),before);
 await p.locator('[data-gear=role]').click();await p.getByRole("button",{name:"现在用"}).click();await p.reload();await p.getByTestId("bb-table").waitFor();assert.equal(await cancel.count(),0);assert.equal(JSON.stringify(room.file.state),before);
 }
 await tap(10);await tap(20);await p.getByTestId("bb-go").click();await p.waitForFunction(()=>document.querySelector('[data-wire="10"]')?.getAttribute("data-cut")==="true");assert.equal(room.file.state?.players[0].used,false);assert(room.file.state?.stands[2].wires[0].cut);
 console.log("PASS",kind,width+"x"+height,yellow?"仅黄线不能开启但能正常行动":"取消两次、预选过滤、重新加载、正常行动");await ctx.close();
 }}
 assert.deepEqual(errors,[]);console.log("pageerror 0");
}finally{await browser.close();await new Promise<void>(r=>io.close(()=>r()));if(http.listening)await new Promise<void>(r=>http.close(()=>r()));rmSync(dir,{recursive:true,force:true});}

