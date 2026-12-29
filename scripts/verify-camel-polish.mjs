// Default-speed responsiveness test, normal and reduced motion. Real browser clicks, no server test hooks.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const url=process.env.CU_URL||'http://127.0.0.1:3311', out=process.env.CU_OUT||'evidence';
mkdirSync(out,{recursive:true});
const b=await chromium.launch();
try {
for(const motion of ['no-preference','reduce']){
  const P=[], errors=[];
  for(const [i,v] of [[0,[390,844]],[1,[360,640]],[2,[844,390]],[3,[1366,768]]]){
    const c=await b.newContext({viewport:{width:v[0],height:v[1]},hasTouch:i<3,reducedMotion:motion});
    await c.addInitScript(()=>localStorage.setItem('camel-muted','1'));
    const p=await c.newPage(); p.on('pageerror',e=>errors.push(String(e)));
    await p.goto(url+'/camel.html?'+(i?'room='+P.code:'')); await p.fill('input.nick','测速'+i);
    await p.click(i?'text=入座':'text=开一桌'); await p.waitForSelector('#gate .seat'); if(!i) P.code=await p.evaluate(()=>room.code); P.push(p);
  }
  await P[0].waitForFunction(()=>room.names.length===4);
  await P[0].click('#gate .go .hot');
  await Promise.all(P.map(p=>p.waitForSelector('#py')));
  for(const [i,p] of P.entries()) await p.screenshot({path:out+'/default-'+motion+'-'+i+'.png'});
  const timings=[];
  for(let j=0;j<6;j++){
    const p=P[await P[0].evaluate(()=>room.state.turn)];
    await p.waitForFunction(()=>canAct(),null,{timeout:15000});
    const before=await p.evaluate(()=>g.v);
    await p.evaluate(()=>{
      const retained=document.querySelector('#py'), panel=document.querySelector('#ui');
      window.testFeedback=null; window.testFrames=[];
      let last=performance.now(); const start=last;
      const frame=t=>{window.testFrames.push(t-last);last=t;if(t-start<6000&&busy)requestAnimationFrame(frame)};
      new MutationObserver((_,observer)=>{if(panel.classList.contains('sending')){window.testFeedback={retained:retained.isConnected&&retained===document.querySelector('#py'),say:document.querySelector('#say b').textContent,at:performance.now()};requestAnimationFrame(frame);observer.disconnect();}}).observe(panel,{attributes:true,attributeFilter:['class']});
    });
    await p.click('#py');
    await p.waitForFunction(()=>window.testFeedback!==null);
    const feedback=await p.evaluate(()=>window.testFeedback);
    assert.equal(feedback.retained,true,'send must keep existing UI');
    assert.equal(feedback.say,'正在确认…');
    // Skip an optional leg sheet promptly; full settlement regression is in verify-camel.
    await p.waitForFunction(v=>g.v>v||document.querySelector('#sheet .btn'),before,{timeout:12000});
    if(await p.locator('#sheet .btn').count()) await p.locator('#sheet .btn').click();
    await p.waitForFunction(v=>g.v>v&&!busy&&!pending,before,{timeout:13000});
    timings.push(await p.evaluate(()=>Math.round(performance.now()-window.testFeedback.at)));
  }
  assert.equal(errors.length,0,errors.join('\n'));
  console.log(motion+' immediate feedback and preserved board 6/6; authoritative roll-to-ready (ms): '+timings.join(', '));
  for(const p of P)await p.context().close();
}
}finally{await b.close()}
