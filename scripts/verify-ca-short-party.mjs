// Two real browser seats plus 1/2 bots; never inject a game snapshot. Only the local candidate may be tested.
import fs from "node:fs"; import path from "node:path"; import assert from "node:assert/strict"; import {chromium} from "playwright";
const base=process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400",out=path.resolve(process.env.CA_GROUP_SCREENS??".ca-qa-local/多人短屏");
assert(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname),"只在本机建测试房");
fs.mkdirSync(out,{recursive:true});const problems=[],record=[];
const B=await chromium.launch({args:["--no-sandbox","--disable-dev-shm-usage","--no-zygote"],executablePath:process.env.PW_CHROME,headless:true});
function watch(p) {p.setDefaultTimeout(10000);p.setDefaultNavigationTimeout(20000);
 p.on("response",r=>{if(r.status()>=400)problems.push({test:"http:"+r.status(),asset:new URL(r.url()).pathname})});
 p.on("pageerror",e=>problems.push({test:"pageerror",error:e.message}));
 p.on("console",m=>{if(m.type()==="error")problems.push({test:"console",error:m.text().slice(0,200)})});}
const ck=(a,b,c={})=>{record.push({test:a,ok:!!b,...c});if(!b)problems.push({test:a,...c})};
async function person(n){const c=await B.newContext({viewport:{width:390,height:844},locale:'zh-CN',hasTouch:true,deviceScaleFactor:1});await c.addInitScript(n=>{localStorage.setItem('zl:nickname',n);localStorage.setItem('ca:sound','off')},n);const p=await c.newPage();watch(p);return p}
async function hitMap(pg,sel,order=0){
 const els=pg.locator(sel);const viable=await els.evaluateAll(ee=>ee.map((e,i)=>{const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;const on=x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&e.contains(document.elementFromPoint(x,y));return {i,on,x,y,w:b.width,h:b.height,coord:e.getAttribute('data-open')||e.getAttribute('data-point')}}).filter(a=>a.on));
 if(!viable.length){await pg.getByRole('button',{name:'展开大地图'}).click();await pg.getByRole('button',{name:/选这里/}).click();return null}
 const ans=viable[(order+viable.length)%viable.length];await els.nth(ans.i).tap();return ans}
async function shortParty(N){
 const names=['山谷苔原漫游相知拾陆名把茶言欢安','河水北流千里云海独立测算夏至旅人'];const hs=await person(names[0]),gu=await person(names[1]),ps=[hs,gu];
 await hs.goto(base+'/?party=new',{waitUntil:'domcontentloaded'});await hs.locator('.party-lobby').waitFor();const code=new URL(hs.url()).searchParams.get('party');await gu.goto(base+'/?party='+code,{waitUntil:'domcontentloaded'});await gu.locator('.party-lobby').waitFor();await hs.locator('.party-games [data-game=ca]').click();await hs.locator('.party-detail .party-start-button').click();
 await gu.locator('.ca-camp').waitFor();await hs.waitForFunction(()=>document.querySelectorAll('.ca-seats>div').length===2);
 for(let i=2;i<N;i++){await hs.getByRole('button',{name:'加练习搭档'}).click();await hs.waitForFunction(n=>document.querySelectorAll('.ca-seats>div').length===n,i+1)}
 for(const pg of ps)await pg.setViewportSize({width:360,height:640});await hs.getByRole('button',{name:'开始探访'}).tap();await gu.locator('.ca-desk').waitFor();
 let selected=0;
 for(let i=0;i<11;i++){const a=await Promise.any(ps.map(async z=>{await z.locator('.ca-offer:enabled').first().waitFor({timeout:9000});return z;}));await a.locator('.ca-offer:enabled').nth(i%4).tap();if(i===10){
 for(const onboarding of ['首次说明','已读说明']){for(const [w,h]of [[360,640],[390,753],[390,844],[844,390],[1366,768]]){await a.setViewportSize({width:w,height:h});await a.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const measure=await a.evaluate(()=>{const rect=e=>{const b=e?.getBoundingClientRect();return b&&[b.x,b.y,b.width,b.height].map(n=>Math.round(n*10)/10)},vis=e=>{if(!e)return null;const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {dims:rect(e),hit:x>=0&&y>=0&&x<innerWidth&&y<innerHeight&&e.contains(document.elementFromPoint(x,y))}},ts=[...document.querySelectorAll('[data-open]')].map(vis),actual=ts.filter(t=>t.hit);
 const read=[...document.querySelectorAll('button')].filter(x=>x.textContent==='我看懂了');
 return {viewport:[innerWidth,innerHeight],map:rect(document.querySelector('.ca-map-frame')),stage:rect(document.querySelector('.ca-desk')),rootWidth:document.documentElement.scrollWidth,onboarding:read.some(e=>e.getBoundingClientRect().width>0),frontier:ts.length,visible:actual.length,minInteractive:actual.length?[Math.min(...actual.map(t=>t.dims[2])),Math.min(...actual.map(t=>t.dims[3]))]:null,tools:[...document.querySelectorAll('.ca-toolset button,.ca-tools button,.ca-tray button,.ca-kept button')].filter(e=>!e.disabled).map(e=>[e.getAttribute('aria-label')||e.innerText,vis(e)]),assets:performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname).filter(x=>/cascadia|\/ca\//i.test(x)).slice(0,36)}});
 const id='派对'+N+'人-'+onboarding+'-'+w+'x'+h;ck(id+'可实际选格',measure.rootWidth===w&&measure.visible>0&&measure.minInteractive.every(n=>n>=43.5)&&(!(w===360&&h===640)||measure.map[3]>=220),{id,...measure});
 await a.screenshot({path:out+'/'+id+'.png'});}
 if(onboarding==='首次说明'){const clear=a.getByRole('button',{name:'我看懂了',exact:true});if(await clear.isVisible())await clear.tap();}}
 await a.setViewportSize({width:360,height:640});await a.getByRole('button',{name:'展开大地图'}).tap();await a.getByRole('dialog',{name:'保护地大地图'}).getByRole('button',{name:/选这里拼地/}).tap();}else await hitMap(a,'[data-open]',i);
 await a.getByRole('button',{name:'去放动物'}).tap();if(await a.locator('[data-target]').count()){await hitMap(a,'[data-target]',i);await a.getByRole('button',{name:'确认安置'}).tap()}else{await a.getByRole('button',{name:'放归动物'}).tap();await a.getByRole('button',{name:'确认放归'}).tap()}selected++}
 ck('派对'+N+'人实走而非快照注入',selected===11,{humanTurns:selected});for(const z of ps)await z.context().close();
}
try{for(const n of [3,4])await shortParty(n)}catch(e){problems.push({test:'中断',error:e.stack});console.error(e);process.exitCode=1}finally{await B.close();fs.writeFileSync(out+'/short-party.json',JSON.stringify({record,problems},null,2));console.log(JSON.stringify({rows:record.length,problems}));if(problems.length)process.exitCode=1}
