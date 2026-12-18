/** Real HTML/SVG gallery with the production component, plus a separate two-client slow-network test.
 * Gallery is fulfilled by this single QA browser only. No test route or seeded state in the game.
 * With --structure-only, exercise catalog enumeration and render all geometry, NOT picture approval. */
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {createElement as h} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {chromium,type Page} from "playwright";
import {BASE_CATALOG} from "../packages/shared/src/ca/ca-catalog.ts";
import type {Tile} from "../packages/shared/src/ca/types.ts";
import {HexFace,Token,Cone,fauna,lands,type Beast} from "../apps/web/src/ca/ca-art.tsx";
import index from "../apps/web/src/ca/ca-illustration-index.json" with {type:"json"};
const base=new URL(process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400").origin;
assert(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname),"只允许本机测试");
const faces=[...BASE_CATALOG.tiles,...BASE_CATALOG.starters.flatMap(s=>s.cells.map(c=>c.tile))];assert.equal(faces.length,100);assert.equal(new Set(faces.map(r=>r.id)).size,100);
const all=Object.keys(fauna) as Beast[];
const spelling=(t:Tile)=>[...new Set(t.edges)].map(x=>lands[x]).join(" / ")+" · "+t.allows.map(x=>fauna[x]).join("、");
const chunks=Array.from({length:5},(_,i)=>faces.slice(i*20,i*20+20));
function contact(list:Tile[]){return "<!doctype html><html lang=zh-CN><meta charset=utf-8><title>内部插画核对</title><style>*{box-sizing:border-box}body{background:#f4f0e1;color:#213e33;font:14px sans-serif;margin:16px}.row{display:grid;grid-template-columns:200px repeat(6,1fr);align-items:center;border-top:1px solid #bdc9b2;gap:6px;margin:8px 0}svg{display:block}.row>svg{width:100%;height:85px}</style><main>"+renderToStaticMarkup(h("section",null,
 h("header",null,h("h1",null,"栖息地与动物 · 逐格绘图校样"),h("p",null,"每行依次展示真实地块顺时针旋转六十度后的六个方向。")),
 h("div",{style:{display:"flex",gap:14,alignItems:"center"}},...all.flatMap(a=>[24,48,96].map(w=>h("svg",{key:a+w,viewBox:"0 0 64 64",width:w,height:w,"data-key":a},h(Token,{animal:a,x:32,y:32,size:64})))),h("svg",{viewBox:"0 0 24 26",width:24,height:26},h(Cone))),
 ...list.map(t=>h("div",{className:"row",key:t.id,"data-tile":t.id},h("div",null,h("b",null,t.id),h("p",null,spelling(t))),...Array.from({length:6},(_,r)=>h("svg",{viewBox:"-35 -35 70 70",key:r,"data-rotation":r},h(HexFace,{tile:t,rotation:r})))))))+"</main></html>";}
if(process.argv.includes("--structure-only")){for(const rows of chunks){const s=contact(rows);assert.equal((s.match(/data-rotation=/g)??[]).length,120)}console.log("结构预检：85地块+15个起始格×6方向=600；不测视觉、不批准素材。");process.exit(0)}
const controlsOnly=process.argv.includes("--interaction-only");
if(!controlsOnly){assert.deepEqual([...index.terrain].sort(),Object.keys(lands).sort(),"缺五种高清栖息地，未运行美术终验");assert.deepEqual([...index.wildlife].sort(),Object.keys(fauna).sort(),"缺五种高清动物，未运行美术终验");assert(index.park,"缺正式原野横幅");}
const result=resolve(process.env.CA_ART_QA??"docs/audit/screens/ca-art");mkdirSync(result,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME,args:["--no-sandbox","--no-zygote","--disable-dev-shm-usage"]});
const evidence:any={componentFaces:0,distinctTerrain:new Set<string>(),issues:[],missing:[],slowNetwork:null},suggestions=(t:Tile,r:number)=>{
 const e=Array.from({length:6},(_,i)=>t.edges[(6+i-r)%6]);return Object.fromEntries([...new Set(e)].sort().map(land=>[land,e.flatMap((v,i)=>v===land?[i]:[])]));
};
async function decoded(p:Page){await p.evaluate(async()=>{const paths=[...new Set([...document.querySelectorAll("image[href]")].map(n=>n.getAttribute("href")!).filter(s=>s.startsWith("/assets/ca/")))];await Promise.all(paths.map(src=>new Promise<void>((resolve,reject)=>{const i=new Image();i.onload=()=>i.naturalWidth>=384?resolve():reject(new Error("分辨率不足："+src));i.onerror=()=>reject(new Error("无法载图："+src));i.src=src})))});}
function observe(p:Page){p.on("pageerror",e=>evidence.issues.push(e.message));p.on("response",r=>{const u=new URL(r.url());if(u.origin===base&&u.pathname.startsWith("/assets/ca/")&&r.status()>=400)evidence.issues.push(u.pathname+" "+r.status())});}
try{
 if(!controlsOnly){const ctx=await browser.newContext({viewport:{width:1120,height:820},reducedMotion:"reduce"}),p=await ctx.newPage();observe(p);
 await p.route(base+"/__ca-local-art-sheet/*",async route=>{const n=Number(new URL(route.request().url()).pathname.split("/").pop());await route.fulfill({contentType:"text/html; charset=utf-8",body:contact(chunks[n])})});
 for(let n=0;n<chunks.length;n++){await p.goto(base+"/__ca-local-art-sheet/"+n);await decoded(p);const cells=await p.locator(".row > svg").evaluateAll(xs=>xs.map(x=>{
  const top=x.querySelector("[data-ca-painted=true]");const ims=[...x.querySelectorAll("image")];
  const segments=Object.fromEntries([...x.querySelectorAll("[data-ca-terrain]")].map(n=>[n.getAttribute("data-ca-terrain"),[...(n.querySelector("clipPath path")?.getAttribute("d")??"").matchAll(/M0 0 L([^ ,]+),([^ ]+) L([^ ,]+),([^Z]+)Z/g)].map(m=>{const a=Math.atan2((Number(m[2])+Number(m[4]))/2,(Number(m[1])+Number(m[3]))/2);return (Math.round(a/(Math.PI/3))+6)%6}).sort((a,b)=>a-b)]));
  return{segments,animals:[...x.querySelectorAll("[data-ca-wildlife]")].map(n=>n.getAttribute("data-ca-wildlife")),hasPaint:!!top,clipped:ims.every(im=>!!im.closest("[clip-path]")),spin:ims.filter(im=>im.getAttribute("href")?.includes("/terrain/")).map(im=>im.getAttribute("transform"))}
 }));assert.equal(cells.length,120);
 for(let j=0;j<cells.length;j++){const t=chunks[n][Math.floor(j/6)],r=j%6,c=cells[j];assert(c.hasPaint&&c.clipped,t.id+" 没有实际绘图裁框");assert.deepEqual(c.segments,suggestions(t,r),t.id+" 六角地貌边界方向不符");assert.deepEqual(c.animals,[...t.allows]);assert(c.spin.every(s=>s==="rotate("+r*60+")"));for(const land of Object.keys(c.segments))evidence.distinctTerrain.add(land!);evidence.componentFaces++}
 await p.screenshot({path:join(result,"组件校样-"+(n+1)+".png"),fullPage:true});
 }
 assert.equal(evidence.componentFaces,600);assert.equal(evidence.distinctTerrain.size,5);await ctx.close();}
 const launch=async(name:string)=>{const c=await browser.newContext({viewport:{width:360,height:640},locale:"zh-CN",reducedMotion:"reduce"});await c.addInitScript(n=>localStorage.setItem("zl:nickname",n),name);const tab=await c.newPage();observe(tab);tab.setDefaultTimeout(11000);return tab},host=await launch("野外慢速复核"),guest=await launch("溪谷");
 let release:()=>void=()=>{},stalled=0;const gate=new Promise<void>(r=>release=r);
 await Promise.all([host,guest].map(q=>q.route("**/assets/ca/**",async route=>{stalled++;await gate;await route.continue().catch(()=>{})})));
 try{await host.goto(base+"/?game=ca",{waitUntil:"domcontentloaded"});await host.getByRole("button",{name:"创建房间",exact:true}).click();await host.locator(".ca-camp").waitFor();const code=new URL(host.url()).searchParams.get("room");assert(code);
 await guest.goto(base+"/?game=ca",{waitUntil:"domcontentloaded"});await guest.getByLabel("已有房间号").fill(code);await guest.getByRole("button",{name:"加入房间",exact:true}).click();await guest.locator(".ca-camp").waitFor();await host.getByRole("button",{name:"开始探访",exact:true}).click();await Promise.all([host,guest].map(q=>q.locator(".ca-desk").waitFor()));
 const active=await host.locator(".ca-offer:enabled").count()?host:guest;
 const read=()=>active.evaluate(()=>{const [map,offer]=[".ca-map-frame",".ca-offer"].map(s=>{const r=document.querySelector(s)!.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});return{map,offer,names:[...document.querySelectorAll(".ca-offer")].map(el=>el.getAttribute("aria-label")),visible:[...document.querySelectorAll(".ca-offer")].map(el=>el.textContent?.trim()),overflow:document.documentElement.scrollWidth>innerWidth+1};});
 const before=await read();if(!controlsOnly){for(let poll=0;poll<40&&stalled<2;poll++)await active.waitForTimeout(25);assert(stalled>=2)}assert(before.offer[2]>=44&&before.offer[3]>=44);assert.equal(before.overflow,false);assert.equal(before.names.length,4);assert(before.names.every(t=>t&&/选择第.+组/.test(t)));assert(before.visible.every(t=>t&&Object.values(fauna).some(a=>t.includes(a))));await active.getByRole("button",{name:"计分卡",exact:true}).click();await active.locator("dialog[open]").waitFor();await active.getByLabel("关闭面板").click();if(!controlsOnly)await active.screenshot({path:join(result,"慢网扣留绘图_操作及中文仍在.png")});
 await active.locator(".ca-offer:enabled").first().click();await active.getByRole("button",{name:"展开大地图"}).click();await active.getByRole("button",{name:/选这里拼地/}).click();
 const rotate=active.getByRole("button",{name:/顺时针旋转/});await rotate.click();
 const selected=()=>active.evaluate(()=>{const [map,piece,control]=[".ca-map-frame",".ca-kept",".ca-actions"].map(s=>{const b=document.querySelector(s)!.getBoundingClientRect();return [b.x,b.y,b.width,b.height]});return{map,piece,control,slot:document.querySelector('[data-point][aria-label^="新拼块"]')?.getAttribute("data-point"),hint:document.querySelector(".ca-kept")?.textContent,focus:document.activeElement?.getAttribute("aria-label"),overflow:document.documentElement.scrollWidth>innerWidth+1}});
 const choice=await selected();assert(choice.slot&&choice.hint&&choice.focus?.includes("旋转"));assert(await active.locator('[data-ca-next="animal"]').isEnabled());
 release();if(!controlsOnly)await decoded(active);await active.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const after=await selected();
 const shift=Math.max(...choice.map.map((v,i)=>Math.abs(v-after.map[i])),...choice.piece.map((v,i)=>Math.abs(v-after.piece[i])),...choice.control.map((v,i)=>Math.abs(v-after.control[i])));
 assert(shift<=1,"绘图到达后排版偏移 "+shift);assert.equal(after.overflow,false);assert.equal(choice.slot,after.slot);assert.equal(choice.hint,after.hint);assert.equal(choice.focus,after.focus);
 const resources=await active.evaluate(()=>performance.getEntriesByType("resource").filter(e=>new URL(e.name).pathname.startsWith("/assets/ca/")).map(e=>({path:new URL(e.name).pathname,transferBytes:(e as PerformanceResourceTiming).transferSize,decodedBytes:(e as PerformanceResourceTiming).decodedBodySize})));
 if(!controlsOnly)await active.screenshot({path:join(result,"慢网绘图到达_原位成图.png")});evidence.slowNetwork={stalled,shift,market:before,choice,after,resources,mode:controlsOnly?"交互预检：无正式图，未测美术或真实图下载":"只扣留媒体的真实本地响应；不是实测运营商网络"};
 }finally{release();await Promise.all([host,guest].map(q=>q.context().close()))}
 assert.deepEqual(evidence.issues,[]);console.log(controlsOnly?"真实双客户端交互预检：未提交落点、旋转、文字与焦点保持；没有正式图，没验美术，不保存旧图。":"600格实际绘图、五种圆牌三种尺寸成图、真实双客户端慢网延迟及布局稳定性：通过");
}finally{evidence.distinctTerrain=[...evidence.distinctTerrain];writeFileSync(join(result,"绘图验收读数.json"),JSON.stringify(evidence,null,2));await browser.close()}
