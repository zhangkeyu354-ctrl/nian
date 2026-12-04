import {chromium} from 'playwright'; import assert from 'node:assert/strict';
import {solve} from '../packages/reflex-race/src/engine.ts';
const base=process.env.HALL_TEST_URL ?? 'http://127.0.0.1:3204', b=await chromium.launch();
try {
const h=await b.newPage({viewport:{width:390,height:844}}), g=await b.newPage({viewport:{width:360,height:740}});
await h.goto(base);const start=performance.now();await h.getByRole('link',{name:'开派对房'}).click();
await h.locator('.party-lobby').waitFor();const party=new URL(h.url()).searchParams.get('party');await g.goto(base+'/?party='+party);await g.locator('.party-lobby').waitFor();
async function enter(game){await h.locator('.party-games button[data-game="'+game+'"]').click();await h.locator('.party-detail .party-start-button').click();await brief();}
async function brief(){await Promise.all([h,g].map(p=>p.getByRole('button',{name:'我看懂了'}).click()));}
async function play(){
await h.locator('.rr-quick button',{hasText:/^3$/}).click();await h.getByTestId('rr-start').click(); await Promise.all([h,g].map(p=>p.getByTestId('rr-items').waitFor())); console.log('both players in game ms',Math.round(performance.now()-start));
for(let last=-1,n=0;n<3;n++){await h.waitForFunction(last=>!!document.querySelector('[data-testid=rr-items]')&&Number(document.querySelector('[data-testid=rr-game]')?.getAttribute('data-card'))>last,last);
const card=await h.evaluate(()=>({no:Number(document.querySelector('[data-testid=rr-game]')?.getAttribute('data-card')),items:[...document.querySelectorAll('.rr-item')].map(e=>({obj:Number(e.getAttribute('data-obj')),color:Number(e.getAttribute('data-color'))}))}));last=card.no;
await h.getByTestId('rr-btn-'+solve(card.items as Parameters<typeof solve>[0])).click();}
await Promise.all([h,g].map(p=>p.locator('.party-result').waitFor()));
}
await enter('rr');await play();console.log('first result ms',Math.round(performance.now()-start));
for(const [width,height] of [[360,740],[390,844],[390,660]]){await h.setViewportSize({width,height});await h.screenshot({path:'docs/handoff/screenshots/hall-v2-revised/05-result-'+width+'x'+height+'.png',animations:'disabled'});}
const prev=new URL(h.url()).searchParams.get('room');await h.getByRole('button',{name:'同一批人再来'}).click();await brief();assert.notEqual(new URL(h.url()).searchParams.get('room'),prev);assert.equal(new URL(h.url()).searchParams.get('room'),new URL(g.url()).searchParams.get('room'));
await play();await g.getByRole('button',{name:'换一款',exact:true}).click();await Promise.all([h,g].map(p=>p.locator('.party-lobby').waitFor()));await enter('tc');assert.equal(new URL(g.url()).searchParams.get('game'),'tc');
console.log('PASS replay and switch');
}finally{await b.close();}
