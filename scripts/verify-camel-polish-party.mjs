import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const url=process.env.CU_URL||'http://127.0.0.1:3311', out=process.env.CU_OUT||'evidence';
mkdirSync(out,{recursive:true});
const b=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const roomType=(p,mode)=>p.locator('.party-visibility').filter({hasText:mode==='voice'?'语音房':'文字房'}).waitFor();
async function frame(p){
  for(let i=0;i<150;i++){const f=p.frames().find(f=>f.url().includes('/camel.html')); if(f) return f; await p.waitForTimeout(100);}
  throw Error('骆驼牌桌 iframe 未出现');
}
try {
  for(const mode of ['text','voice']){
    const P=[],errors=[];
    for(const [i,v] of [[0,[390,844]],[1,[360,640]],[2,[844,390]]]){
      const c=await b.newContext({viewport:{width:v[0],height:v[1]},hasTouch:true,isMobile:true});
      await c.addInitScript(name=>localStorage.setItem('party-name',name),'骆驼测试'+i);
      await c.addInitScript(()=>localStorage.setItem('camel-muted','1'));
      const p=await c.newPage(); p.on('pageerror',e=>errors.push(String(e))); p.setDefaultTimeout(16000);
      await p.goto(url+(i?'/?party='+P.code+'&invite=1':'/?party=new&choose=1'),{waitUntil:'domcontentloaded'});
      await p.getByRole('button',{name:i?'加入文字房':'创建文字房',exact:true}).click();
      await roomType(p,'text'); if(!i)P.code=new URL(p.url()).searchParams.get('party');P.push(p);
    }
    if(mode==='voice'){
      const host=P[0];await host.getByRole('button',{name:'房间设置',exact:true}).click();
      const pane=host.getByRole('dialog',{name:'房间设置'});
      await pane.getByLabel('房间类型').selectOption('voice');
      await pane.getByRole('button',{name:'保存房间信息'}).click();
      for(const p of P){await roomType(p,'voice');await p.locator('.party-voice-choice-inline').getByRole('button',{name:'闭麦加入（只听）',exact:true}).click();}
    }
    await P[0].locator('.party-games button').filter({hasText:'骆驼大赛'}).first().click();
    await P[0].locator('.party-start-button').click();
    for(const p of P){const intro=p.getByRole('button',{name:'我看懂了',exact:true}); await Promise.race([intro.waitFor({timeout:20000}),p.locator('iframe[title="骆驼大赛"]').waitFor({timeout:20000})]); if(await intro.isVisible())await intro.click();}
    const F=await Promise.all(P.map(frame));
    await Promise.all(F.map(f=>f.waitForSelector('#gate .seat',{timeout:15000})));
    await F[0].waitForFunction(()=>room.names.length===3);
    await F[0].click('#gate .go .hot');
    await Promise.all(F.map(f=>f.waitForSelector('#py',{timeout:15000})));
    for(const [i,p] of P.entries())await p.screenshot({path:out+'/party-'+mode+'-'+i+'.png'});
    const turn=await F[0].evaluate(()=>room.state.turn), idx=await Promise.all(F.map(f=>f.evaluate(()=>room.me)));
    const f=F[idx.indexOf(turn)], before=await f.evaluate(()=>g.v);
    await f.evaluate(()=>{const node=document.querySelector('#py');window.feedback=null;const panel=document.querySelector('#ui');new MutationObserver((_,obs)=>{if(panel.classList.contains('sending')){window.feedback={retained:node.isConnected,say:document.querySelector('#say b').textContent};obs.disconnect()}}).observe(panel,{attributes:true,attributeFilter:['class']})});
    await f.click('#py');await f.waitForFunction(()=>window.feedback!==null);
    assert.deepEqual(await f.evaluate(()=>window.feedback),{retained:true,say:'正在确认…'});
    await Promise.all(F.map(f=>f.waitForFunction(v=>g.v>v&&!busy&&!pending,before,{timeout:14000})));
    const guest=P[1], saved=await F[1].evaluate(()=>({seat,code:room.code,v:g.v}));
    await guest.context().setOffline(true);await guest.waitForTimeout(1500);await guest.context().setOffline(false);
    // Re-enter through the actual party shell on reload to exercise seat token recovery.
    await guest.reload({waitUntil:'domcontentloaded'});
    const restore=guest.getByRole('button',{name:'闭麦加入（只听）',exact:true});
    if(mode==='voice'&&await restore.isVisible())await restore.click();
    const intro=guest.getByRole('button',{name:'我看懂了',exact:true});
    if(await intro.isVisible())await intro.click();
    const re=await frame(guest);await re.waitForFunction(()=>!!g&&live&&!busy,null,{timeout:22000});
    assert.deepEqual(await re.evaluate(()=>({seat,code:room.code,v:g.v})),saved);
    await guest.screenshot({path:out+'/party-'+mode+'-reconnected.png'});
    assert.equal(errors.length,0,errors.join('\n'));
    console.log('PASS '+mode+' 3 browsers: actual party creation, join, start, immediate action feedback, synchronized state, refresh/seat recovery, no page errors');
    for(const p of P)await p.context().close();
  }
}catch(e){for(const [i,c] of b.contexts().entries())for(const [j,p] of c.pages().entries()){console.log('FAIL UI',i,j,(await p.locator('body').innerText().catch(()=>'' )).slice(0,1500));await p.screenshot({path:out+'/fail-'+i+'-'+j+'.png'}).catch(()=>{});}throw e;}finally{await b.close();}
