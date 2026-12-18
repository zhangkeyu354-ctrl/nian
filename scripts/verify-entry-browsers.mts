import {chromium, type Page} from 'playwright';import {readFileSync, appendFileSync, mkdirSync} from 'node:fs';
const base=process.env.ENTRY_TEST_URL??'http://127.0.0.1:3400', out=process.argv[2], js=readFileSync(process.argv[3],'utf8'), only=process.argv[4]?.split(',');
mkdirSync(out,{recursive:true});
const log=(s:string)=>{console.log(s);appendFileSync(out+'/entry-browsers.log',s+'\n')};
const b=await chromium.launch({...(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:process.platform==='win32'?{}:{executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'}),args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:740},isMobile:true,hasTouch:true});await c.grantPermissions(['microphone']);const p=await c.newPage();p.setDefaultTimeout(9000);const errs:string[]=[];p.on('pageerror',e=>errs.push(e.message.slice(0,80)));return {c,p,errs}};
const brief=async(p:Page)=>{const btn=p.getByRole('button',{name:'我看懂了'});try{await btn.click({timeout:12000})}catch{}};
const inGame=async(p:Page,t=12000)=>{try{await p.locator('.party-game, .party-wait').first().waitFor({timeout:t});return true}catch{return false}};
const probe=await mk();await probe.p.goto(base+'/?party=new');await probe.p.locator('.party-lobby').waitFor();
const games=(only??await probe.p.$$eval('.party-games button[data-game]',bs=>bs.map(x=>x.getAttribute('data-game')!)));await probe.c.close();
for(const g of games){
 const r:string[]=[];
 const H=await mk(),G=await mk();
 try{
  await H.p.goto(base+'/?party=new');await H.p.locator('.party-lobby').waitFor();
  const code=new URL(H.p.url()).searchParams.get('party')!;
  // 客人在大厅输入派对房号加入
  await G.p.goto(base);await G.p.getByTestId('hall-code').fill(code);await G.p.getByTestId('hall-join').click();
  await G.p.locator('.party-lobby').waitFor({timeout:12000});r.push('房号加入✓');
  const C=g==='sc'?await mk():null;
  if(C){await C.p.goto(base);await C.p.getByTestId('hall-code').fill(code);await C.p.getByTestId('hall-join').click();await C.p.locator('.party-lobby').waitFor({timeout:12000})}
  await H.p.locator('.party-games button[data-game="'+g+'"]').click();
  const bots=H.p.locator('.party-detail input[type=checkbox]');if(await bots.count())await bots.first().check().catch(()=>{});
  await H.p.locator('.party-detail .party-start-button').click();
  await Promise.all([brief(H.p),brief(G.p)]);
  if(C){await C.p.locator('.sc-app').waitFor();for(const seat of [H,G,C])await seat.p.getByRole('button',{name:'我准备好了'}).click();await H.p.getByRole('button',{name:'开始游戏'}).click()}
  if(g==='cr'){
   await Promise.all([H,G].map(x=>x.p.locator('[data-cr-stage=lobby] .cr-lobby').waitFor()));
   await H.p.getByRole('button',{name:'开门营业'}).click();
   await Promise.all([H,G].map(x=>x.p.locator('[data-cr-stage=place]').waitFor()));
  }
  if(g==='ca'){
   await Promise.all([H,G].map(x=>x.p.locator('.ca-camp').waitFor()));
   await H.p.getByRole('button',{name:'开始探访',exact:true}).click();
   await Promise.all([H,G].map(x=>x.p.locator('.ca-desk').waitFor()));
  }
  if(g==='pkm'){
   await Promise.all([H,G].map(x=>x.p.getByTestId("pkm-waiting").waitFor()));
   for(const s of [H,G]){const ready=s.p.getByRole("button",{name:"我准备好了",exact:true});if(await ready.count())await ready.click();}
   await H.p.getByLabel("先手玩家").selectOption({index:1});
   await H.p.getByRole("button",{name:"开始游戏",exact:true}).click();
   await Promise.all([H,G].map(x=>x.p.getByTestId("pkm-table").waitFor()));
  }
  if(g==='ek'){
   await H.p.getByTestId("ek-start").waitFor();
   await H.p.getByTestId("ek-start").click();
   await Promise.all([H,G].map(x=>x.p.getByTestId("ek-hand").waitFor()));
  }
  if(g==='ll'){
   await H.p.getByTestId("ll-lobby").waitFor();
   await H.p.getByRole("button",{name:"开始送信",exact:true}).click();
   await Promise.all([H,G].map(x=>x.p.getByTestId("ll-table").waitFor()));
  }
  if(g==='scout'){
   await H.p.locator('.mc-lobby').waitFor();await G.p.getByRole('button',{name:'我准备好了'}).click();
   await H.p.getByRole('button',{name:'开始演出'}).click();
   await Promise.all([H,G].map(x=>x.p.locator('.mc-layout[data-phase="orient"]').waitFor()));
  }
  r.push(await inGame(H.p)&&await inGame(G.p)?'进游戏✓':'进游戏✗');
  await H.p.waitForTimeout(1500);
  const low=await H.p.evaluate(js) as string[];if(low.length)r.push('低对比['+low.join('|')+']');
  await H.p.screenshot({path:out+'/'+g+'.png'});
  // 刷新
  await G.p.reload();await brief(G.p);r.push(await inGame(G.p,15000)?'刷新✓':'刷新✗');
  // 关页后从大厅「回去」
  await G.p.close();const gp=await G.c.newPage();gp.setDefaultTimeout(9000);await gp.goto(base);
  try{await gp.locator('.hall-resume').click({timeout:10000});await brief(gp);r.push(await inGame(gp,15000)?'回房✓':'回房✗(进不去)')}catch{r.push('回房✗(没提示)')}
  const G3=g==="pkm"||g==="ca" ? null : await mk(); // 宝可梦的晚入人数由协议测试覆盖，浏览器保持两真人。
  if(G3){
  // 局中第三人用邀请链接加入
  await G3.p.goto(base+'/?party='+code);await brief(G3.p);
  const ok3=await inGame(G3.p,15000)||await G3.p.locator('.party-lobby').isVisible();r.push(ok3?'局中加入✓':'局中加入✗');
  if(G3.errs.length)r.push('G3报错:'+G3.errs.join('|'));
  await G3.c.close();
  }
  if(C)await C.c.close();
 }catch(e){r.push('ERR '+String(e).split('\n')[0].slice(0,100));await H.p.screenshot({path:out+'/'+g+'-err.png'}).catch(()=>{})}
 if(H.errs.length)r.push('H报错:'+H.errs.join('|'));if(G.errs.length)r.push('G报错:'+G.errs.join('|'));
 log(g+'  '+r.join(' '));
 await H.c.close().catch(()=>{});await G.c.close().catch(()=>{});
}
await b.close();
