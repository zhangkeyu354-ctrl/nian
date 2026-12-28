import {TpBot,ART} from './art.ts'
import {gameScope} from '../../packages/drawing-party/src/index.ts'
import take from './take.cjs'
const {setup,chromium,base,wait,D,games,register,save}=take
let b=await chromium.launch()
try{
let t=await setup('tp'),arr=[]
let p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true})
await p.addInitScript(({code,token})=>localStorage.setItem('party:'+code,token),{code:t.code,token:t.token})
await p.goto(base+'/?party='+t.code)
await p.getByText('我看懂了',{exact:true}).first().click({timeout:3500}).catch(()=>{})
for(let [i,s] of t.sockets.entries()){
 let {code,token}=t.seats[i],a=new TpBot(s,'',code,i);arr.push(a);a.token=token;s.on('dp:update',v=>a.take(v));a.take((await a.req('dp:join',{code,token})).snapshot)
}
let act=async(type,o)=>{for(let a of arr)await a.act({type,...o});await wait(300)}
console.log((await p.innerText('body')).slice(-180))
await p.getByText('自由出题',{exact:true}).first().click({timeout:1200}).catch(()=>{});await wait(250);if(!arr[0].s.view)await arr[0].act({type:'START'})
await wait(300)
await act('THEME_VOTE',{theme:6})
await wait(4600);console.log(arr[0].s.view.phase);if(arr[0].s.view.phase==='PROMPT')await act('TEXT',{text:'一只小猫'})
let v=arr[0].s.view
console.log(v.phase,v.task.kind)
let frames=[],start=Date.now(),snap=async()=>{let i=frames.length;frames.push(Date.now()-start);await p.screenshot({path:D+'.tmp/motion-tp/'+i+'.jpg',quality:95})}
let a=arr[0];a.n=(300-Number(v.task.id.split('-').at(-1)))%3
let box=await p.locator(".tp-pad").boundingBox();let drawing=(async()=>{for(let s of ART[0]){let first=true;for(let [x,y] of s.p){await p.mouse.move(box.x+x/1024*box.width,box.y+y/1024*box.height);if(first)await p.mouse.down();first=false}await p.mouse.up()}})()
await wait(420);await snap();await drawing;await snap();await wait(1200);await snap()
save('.tmp/motion-tp.json',JSON.stringify(frames))
console.log((await p.innerText('body')).slice(-180))
let g=games.find(x=>x.id==='tp');g.candidates='.tmp/motion-tp/';register(g,'画猫候选')
}catch(e){console.log(e)}finally{await b.close();process.exit()}