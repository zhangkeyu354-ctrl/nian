// 刷新 / 重连不该多出人（2026-12-13，玩家反馈刷新后变成「柚子2」、多出第二第三个用户）。
// 模拟：普通刷新；微信「刷新回到最初链接」；微信清掉了 localStorage（只剩 cookie）；回首页后用游戏房号再进。
// 用法：先 npm run build 并启动服务器（PORT=3400），然后 npx tsx scripts/verify-refresh-rejoin.mts [游戏代号,…]
import {chromium, type Page, type BrowserContext} from 'playwright';
const base=process.env.ENTRY_TEST_URL??'http://127.0.0.1:3400', only=process.argv[2]?.split(',');
if(!['127.0.0.1','localhost','[::1]'].includes(new URL(base).hostname)) throw Error('只对本地测试服务器跑完整刷新验收');
const workers=Math.max(1,Math.min(4, Math.floor(Number(process.env.ENTRY_REFRESH_CONCURRENCY))||1));
const b=await chromium.launch({...(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:process.platform==='win32'?{}:{executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'}),args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
const mk=async(name:string)=>{const c=await b.newContext({viewport:{width:390,height:740},isMobile:true,hasTouch:true});await c.grantPermissions(['microphone']);await c.addInitScript(n=>{try{if(!localStorage.getItem('zl:nickname')&&!localStorage.getItem('party-name'))localStorage.setItem('party-name',n)}catch{}},name);const p=await c.newPage();p.setDefaultTimeout(9000);return {c,p}};
const brief=async(p:Page)=>{try{await p.getByRole('button',{name:'我看懂了'}).click({timeout:5000})}catch{}};
const members=async(p:Page)=>{try{const l=await p.locator('.party-people-toggle').first().getAttribute('aria-label',{timeout:8000});return Number(l?.split('/')[1]??-1)}catch{return -1}};
const dup=async(p:Page)=>(await p.evaluate(()=>document.body.innerText)).match(/(客人乙|房主甲) ?[2-9]/g)??[];
const wipeLocal=async(c:BrowserContext,p:Page)=>{await p.evaluate(()=>localStorage.clear());void c};
let fails=0;
const probe=await mk('探');await probe.p.goto(base+'/?party=new');await probe.p.locator('.party-lobby').waitFor();
const games=only??await probe.p.$$eval('.party-games button[data-game]',bs=>bs.map(x=>x.getAttribute('data-game')!));await probe.c.close();
async function checkGame(g:string){const r:string[]=[];let bad=false;const H=await mk('房主甲'),G=await mk('客人乙');
 const check=async(step:string)=>{const n=await members(H.p),d=[...await dup(H.p),...await dup(G.p)],asked=await G.p.getByText(/已经有人在用|名字已经有人/).count();if(n!==2||d.length||asked){bad=true;r.push(`${step}✗(人数${n}${d.length?' '+[...new Set(d)].join(','):''}${asked?' 被问同名':''})`)}};
 try{
  // 房主在大厅点「开房间」（链接带一次性 t），记下最初的地址
  await H.p.goto(base);await H.p.getByRole('link',{name:'开房间'}).click();await H.p.getByRole('button',{name:'创建文字房'}).click();await H.p.locator('.party-lobby').waitFor();
  const firstUrl=await H.p.evaluate(()=>performance.getEntriesByType('navigation')[0]?.name??location.href);
  const code=new URL(H.p.url()).searchParams.get('party')!;const invite=base+'/?party='+code;
  await G.p.goto(invite);await G.p.locator('.party-lobby').waitFor({timeout:12000});await check('加入');
  // 房主微信刷新：回到最初的 /?party=new&t=…，应回原房间
  await H.p.goto(firstUrl);await H.p.locator('.party-lobby').waitFor();const again=new URL(H.p.url()).searchParams.get('party');
  if(again!==code){bad=true;r.push(`房主刷新回最初链接✗(新开了 ${again})`)}else await check('房主刷新回最初链接');
  const C=g==='sc'?await mk('丙'):null;if(C){await C.p.goto(invite);await C.p.locator('.party-lobby').waitFor()}
  await H.p.locator('.party-games button[data-game="'+g+'"]').click();
  const bots=H.p.locator('.party-detail input[type=checkbox]');if(await bots.count())await bots.first().check().catch(()=>{});
  await H.p.locator('.party-detail .party-start-button').click();await Promise.all([brief(H.p),brief(G.p)]);
  if(C){await C.p.locator('.sc-app').waitFor();for(const s of [H,G,C])await s.p.getByRole('button',{name:'我准备好了'}).click();await H.p.getByRole('button',{name:'开始游戏'}).click()}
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
  if(g==='rt'){
   // 先旋转手机再点候场操作，符合大富翁的横屏引导。
   for(const x of [H,G]){await x.p.setViewportSize({width:740,height:390});await x.p.getByTestId('rt-lobby').waitFor({timeout:20000});}
   await G.p.getByTestId('rt-ready').click();
   await H.p.locator('[data-testid="rt-start"]:enabled').click();
   await Promise.all([H,G].map(x=>x.p.locator('.rt-app[data-playing]').waitFor()));
  }
  if(g==='gh'){
   await Promise.all([H,G].map(x=>x.p.locator('.gh-lobby').waitFor()));
   await H.p.getByTestId('gh-start').click();
   await Promise.all([H,G].map(x=>x.p.locator('.gh-play').waitFor()));
  }
  if(g==='scout'){
   await H.p.locator('.mc-lobby').waitFor();await G.p.getByRole('button',{name:'我准备好了'}).click();
   await H.p.getByRole('button',{name:'开始演出'}).click();
   await Promise.all([H,G].map(x=>x.p.locator('.mc-layout[data-phase="orient"]').waitFor()));
  }
  await H.p.waitForTimeout(2000);
  if(C){/* 3 人局人数按 3 算 */}
  const expect=C?3:2;const chk=async(s:string)=>{const n=await members(H.p),d=[...await dup(H.p),...await dup(G.p)],asked=await G.p.getByText(/已经有人在用|名字已经有人/).count();if(n!==expect||d.length||asked){bad=true;r.push(`${s}✗(人数${n}${d.length?' '+[...new Set(d)].join(','):''}${asked?' 被问同名':''})`)}};
  for(let i=0;i<2;i++){await G.p.reload();await brief(G.p);await G.p.waitForTimeout(1200)}await chk('局中刷新×2');
  await G.p.goto(invite);await brief(G.p);await G.p.waitForTimeout(1500);await chk('局中回最初链接');
  await wipeLocal(G.c,G.p);await G.p.goto(invite);await brief(G.p);await G.p.waitForTimeout(2000);await chk('清掉本地存储后回来');
  // 微信刷新回到首页后，用游戏房号（不是派对房号）再进去：要回到派对房原座位，不能单独进游戏变成新玩家
  const gameCode=new URL(G.p.url()).searchParams.get('room');
  if(gameCode){await G.p.goto(base);await G.p.getByTestId('hall-code').fill(gameCode);await G.p.getByTestId('hall-join').click();await G.p.waitForTimeout(2500);await brief(G.p);
   if(!new URL(G.p.url()).searchParams.get('party')){bad=true;r.push('用游戏房号再进✗(没回房间)')}else await chk('用游戏房号再进')}
  await H.p.reload();await brief(H.p);await H.p.waitForTimeout(2000);await chk('房主局中刷新');
  if(C)await C.c.close();
 }catch(e){bad=true;r.push('出错:'+String(e).split('\n')[0].slice(0,140));console.error(`[${g}] 完整错误：`,e)}
 if(bad)fails++;console.log((bad?'✗ ':'✓ ')+g.padEnd(5),r.join(' '));await H.c.close();await G.c.close()}
// One invocation and one result for the entire list; workers do not drop any game's original checks.
let next=0;
console.log(`刷新重连验收：${games.length} 款，${workers} 并发${only ? '（定向）' : '（全站）'}`);
await Promise.all(Array.from({length:workers},async()=>{while(next<games.length){const g=games[next++]!;await checkGame(g)}}));
await b.close();
console.log(fails?`\n${fails} / ${games.length} 款有问题`:`\n刷新重连检查全部通过（${games.length} 款）`);process.exit(fails?1:0);
