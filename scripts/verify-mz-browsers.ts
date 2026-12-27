import {chromium,type Page} from 'playwright'
import {folder,serve,chrome} from './hg-server.ts'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {createServer} from 'vite'
const dir=folder(),server=await serve(dir,{MZ_DATA_DIR:join(dir,'mz'),NODE_ENV:'test',MZ_FAST:'6'})
const dev=process.env.MZ_DEV?await createServer({configFile:'apps/web/vite.config.ts',root:'apps/web',cacheDir:join(dir,'..','mz-vite-cache'),esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:5427,fs:{allow:[process.cwd()]},proxy:{'/socket.io':{target:server.base,ws:true},'/api':server.base}}}):null
await dev?.listen()
const base=dev?.resolvedUrls?.local[0]?.replace(/\/$/,'')||server.base
const browser=await chromium.launch(chrome()),errors:string[]=[]
const frame=(p:Page)=>p.frameLocator('iframe[title="似帽非帽"]')
const button=(p:Page,type:string)=>frame(p).locator('[data-action="'+type+'"]').first()
async function device(name:string){
const p=await browser.newPage({viewport:{width:390,height:844}})
p.setDefaultTimeout(16000);p.setDefaultNavigationTimeout(75000)
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
p.on('response',r=>{if(r.status()>=400&&r.url().includes('/mz/'))errors.push(r.url())})
await p.addInitScript(n=>localStorage.setItem('zl:nickname',n),name)
return p
}
async function play(edition:string,party:boolean){
const a=await device('小河'),b=await device('阿七')
try{
if(party){
 await a.goto(base+'/?party=new');await a.locator('.party-lobby').waitFor()
 await b.goto(base+'/?party='+new URL(a.url()).searchParams.get('party'));await b.locator('.party-lobby').waitFor()
 await a.locator('.party-games button[data-game="mz"]').click()
 await a.locator('.party-detail .party-start-button').click()
}else{
 await a.goto(base+'/?game=mz&new=1')
 await button(a,'ADD_BOT').waitFor({timeout:60000})
 await b.goto(a.url());await button(b,'JOIN').click()
}
for(const p of [a,b]){
 const intro=p.getByRole('button',{name:'我看懂了'})
 if(await intro.isVisible())await intro.click()
}
await frame(a).locator('.guests>div').nth(1).waitFor()
await frame(a).locator('summary').click()
await frame(a).locator('select[name=edition]').selectOption(edition)
// 改完玩法马上发牌，中间不等：网慢时这一下曾被悄悄丢掉
await button(a,'START').click()
await button(a,'READY').waitFor({timeout:60000})
await b.reload();await button(b,'READY').waitFor({timeout:60000})
let claims=0,denials=0,accepts=0
for(let t=0;t<600;t++){
 if(party?await a.locator('.party-result').isVisible():await button(a,'START').isVisible())break
 for(const p of [a,b]){
 if(await button(p,'READY').isVisible())await button(p,'READY').click()
 else if(await button(p,'TARGET').isVisible())await button(p,'TARGET').click()
 else if(await button(p,'BIND').isVisible()){
 await frame(p).locator('input').fill('访客'+(++claims));await button(p,'BIND').click()
 }else if(await button(p,'SEND').isVisible()){
 await frame(p).locator('input').fill(edition==='incognito'?'访客1':'茶杯');await button(p,'SEND').click()
 }else if(await button(p,'DENY').isVisible()){
 if(!accepts){await button(p,'ACCEPT').click();accepts++}else{await button(p,'DENY').click();denials++}
 }else if(await button(p,'YES').isVisible())await button(p,'YES').click()
 }
 await a.waitForTimeout(90)
}
assert(denials>=3)
if(party)await a.locator('.party-result').waitFor()
else{await button(a,'START').click();await button(a,'READY').waitFor()}
console.log(edition,party?'party':'normal',{claims,denials,accepts})
}catch(e){for(const p of [a,b])console.log(p.url(),(await p.locator('body').innerText()).slice(-180),await frame(p).locator('body').innerText({timeout:500}).catch(()=>''));throw e}
finally{await a.close();await b.close()}
}
try{
for(const e of (process.env.MZ_SET||'base,pop,incognito,mixed').split(','))for(const party of [false,true]){
if(process.env.MZ_KIND&&process.env.MZ_KIND!==(party?'party':'normal'))continue
await play(e,party)
}
assert.deepEqual(errors,[])
}finally{await browser.close();await dev?.close();await server.stop()}

