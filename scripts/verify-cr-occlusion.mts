// 胡闹咖啡厅遮挡检查：11 种屏幕（含微信内置浏览器常见的 390×753、375×603） × 各阶段，逐个检查按钮和关键文字的中点和两侧是否被别的元素盖住、是否超出屏幕。
import {chromium,type Page} from "playwright";
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3493";
const sizes=[[390,844],[390,753],[375,603],[360,640],[375,667],[414,896],[844,390],[740,360],[1366,768],[768,1024],[1024,768]];
const b=await chromium.launch({executablePath:process.env.CHROMIUM??"/usr/bin/chromium",args:["--no-sandbox"]});
const tap=(p:Page,t:string)=>p.getByRole("button",{name:t,exact:true}).click();
// checks: every visible button/label text: sample 5 points; covered if topmost element not inside it (ignoring pointer-events:none overlays). Also text overflow clipped.
const check=async(p:Page,tag:string)=>{
 return p.evaluate((tag)=>{
  const out:string[]=[];
  const vw=innerWidth,vh=innerHeight;
  const sheet=document.querySelector<HTMLElement>(".cr-cake-sheet");const sr=sheet?.getBoundingClientRect();
  const els=sheet?[...sheet.querySelectorAll<HTMLElement>("button, strong, small, b")].filter(e=>{const r=e.getBoundingClientRect();return r.top>=sr!.top&&r.bottom<=sr!.bottom;}):[...document.querySelectorAll<HTMLElement>("main.cr-app button, main.cr-app a, .cr-cell .mc-vessel-label, .cr-ticket strong, .cr-cup>strong, .cr-status h2, .cr-guests strong, .cr-tray b, .mc-pickup-action>span, .cr-actions p")];
  const name=(e:HTMLElement)=>(e.getAttribute("aria-label")||e.innerText||e.className).replace(/\s+/g," ").slice(0,24);
  for(const e of els){
   const r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;
   const cs=getComputedStyle(e);if(cs.visibility==="hidden"||cs.display==="none")continue;
   if(r.bottom<=0||r.top>=vh||r.right<=0||r.left>=vw)continue; // offscreen (scroll) ignore
   const rail=e.closest(".cr-tickets,.cr-upgrades");
   if(!rail&&(r.left<-1||r.right>vw+1))out.push(`${tag} 超出屏幕左右: ${name(e)}`);
   // inside a horizontally scrolling rail? skip partial
   const pts=[[.5,.5],[.15,.5],[.85,.5]];
   let bad=0;const by=new Set<string>();
   for(const [fx,fy] of pts){
     const x=r.left+r.width*fx,y=r.top+r.height*fy;if(x<0||x>=vw||y<0||y>=vh)continue;
     if(rail){const rr=rail.getBoundingClientRect();if(x<rr.left||x>rr.right)continue;}
     // 在可上下滑的小票区里被滚出去的部分不算被挡
     let sc=e.parentElement;while(sc&&sc!==document.body){const o=getComputedStyle(sc).overflowY;if(/(auto|scroll)/.test(o)&&sc.scrollHeight>sc.clientHeight+1)break;sc=sc.parentElement;}
     if(sc&&sc!==document.body&&sc.tagName!=="MAIN"){const sr2=sc.getBoundingClientRect();if(y<sr2.top||y>sr2.bottom)continue;}
     const t=document.elementFromPoint(x,y) as HTMLElement|null;
     if(t&&!e.contains(t)&&!t.contains(e)){bad++;by.add((t.className&&typeof t.className==="string"?t.className:t.tagName).slice(0,40));}
   }
   if(bad)out.push(`${tag} 被挡(${bad}/3): ${name(e)} ← ${[...by].join(",")}`);
   if(e.scrollWidth>e.clientWidth+2&&cs.textOverflow!=="ellipsis"&&cs.overflow!=="visible"&&!rail)out.push(`${tag} 文字被截: ${name(e)}`);
  }
  // 一屏锁死时，按钮挤到屏幕下面又滑不动（微信里分杯按钮被切掉那次）
  const se=document.scrollingElement!,main=document.querySelector<HTMLElement>("main.cr-app");
  const canScroll=se.scrollHeight>vh+1||(!!main&&main.scrollHeight>main.clientHeight+1&&/(auto|scroll)/.test(getComputedStyle(main).overflowY));
  if(!canScroll)for(const e of document.querySelectorAll<HTMLElement>("main.cr-app button")){const r=e.getBoundingClientRect();if(r.width>2&&r.bottom>vh+1&&!e.closest("details:not([open])")&&getComputedStyle(e).position!=="fixed")out.push(`${tag} 挤出屏幕且滑不动: ${name(e)}`);}
  if(document.documentElement.scrollWidth>vw+1)out.push(`${tag} 页面横向溢出 ${document.documentElement.scrollWidth}`);
  return out;
 },tag);
};
const all:string[]=[];const cake=!!process.env.CR_CAKE;
for(const [w,h] of sizes){
 const mob=w<900;
 const mk=async()=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:mob,hasTouch:mob});await c.addInitScript("window.__name=(f)=>f");const p=await c.newPage();p.setDefaultTimeout(15000);return p;};
 const a=await mk(),g=await mk();const T=`${w}x${h}`;
 try{
 await a.goto(base+"/?game=cr");await tap(a,"创建普通房");await a.waitForURL(/room=/);const url=a.url();
 await a.getByLabel("昵称",{exact:true}).fill("阿央长名字");await tap(a,"加入房间");
 await g.goto(url);await g.getByLabel("昵称",{exact:true}).fill("小满也很长");await tap(g,"加入房间");
 await a.getByText("门铃响了。").waitFor();await a.getByRole("checkbox",{name:/公平起手/}).click();await a.waitForTimeout(400);
 if(cake){await a.getByRole("checkbox",{name:/蛋糕扩展/}).click();await a.getByRole("checkbox",{name:/两杯一蛋糕/}).waitFor();await a.waitForTimeout(300);}
 all.push(...await check(a,T+" 门厅房主"),...await check(g,T+" 门厅玩家"));
 await tap(a,"开门营业");await a.locator("[data-cr-stage='place']").waitFor();await a.waitForTimeout(400);
 all.push(...await check(g,T+" 放棋(轮到)"),...await check(a,T+" 放棋(等待)"));
 for(const [p,c] of [[g,15],[a,4],[g,12],[a,1]] as const){await p.locator("[data-cr-stage='place']").waitFor();await p.waitForTimeout(250);if(p===a&&c===1)await a.getByRole("button",{name:/^杯 2/}).click();await p.locator(".cr-cell").nth(c).click();}
 await a.locator("[data-cr-stage='route']").waitFor();await a.waitForTimeout(400);
 all.push(...await check(a,T+" 取料空"),...await check(g,T+" 等待"));
 if(cake){await a.locator(".cr-cake-dock").click();await a.locator(".cr-cake-sheet").waitFor();await a.waitForTimeout(400);all.push(...await check(a,T+" 蛋糕卡面板"));await a.getByRole("button",{name:"收起"}).click();await a.waitForTimeout(300);}
 await tap(a,"2");await a.locator(".cr-cell").nth(2).click();await a.locator(".cr-cell").nth(3).click();await a.waitForTimeout(300);
 all.push(...await check(a,T+" 取料已规划"));
 await tap(a,"走这条路");await a.locator("[data-cr-stage='pour']").waitFor();await a.waitForTimeout(3000);
 all.push(...await check(a,T+" 分杯"),...await check(g,T+" 对手分杯时"));
 await a.getByRole("button",{name:/^杯 1/}).click();await tap(a,"加一份蒸汽");await tap(a,"完成分杯");await a.locator("[data-cr-stage='order']").waitFor();await a.waitForTimeout(400);
 all.push(...await check(a,T+" 出单"));
 await a.locator(".cr-ticket").filter({hasText:/芮斯崔朵|意式浓缩/}).first().click();await a.waitForTimeout(300);
 all.push(...await check(a,T+" 出单已选"));
 await a.getByRole("button",{name:/^送出 杯\d · /}).click();await g.locator("[data-cr-stage='route']").waitFor();await g.waitForTimeout(6000);
 all.push(...await check(g,T+" 收单后"));
 }catch(e:any){all.push(T+" 脚本出错 "+e.message.split("\n")[0]);}
 await a.context().close();await g.context().close();
}
console.log(all.join("\n")||"无遮挡");if(all.length)process.exitCode=1;
await b.close();
