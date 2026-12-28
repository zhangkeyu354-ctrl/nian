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
let box=await p.locator(".tp-pad").boundingBox()
const ellipse=(x,y,w,h)=>Array.from({length:24},(_,i)=>[x+w*Math.cos(i/23*6.284),y+h*Math.sin(i/23*6.284)])
let drawing=(async()=>{
 async function pen(i,...strokes){
 await p.locator('.tp-pencils button').nth(i).click()
 for(let path of strokes){
 let first=true
 for(let [x,y] of path){
 await p.mouse.move(box.x+x/1024*box.width,box.y+y/1024*box.height)
 if(first){await p.mouse.down();first=false}
 }
 await p.mouse.up()
 }}
 await pen(6,[[599,808],[705,810],[746,762],[729,691],[730,619],[764,583],[798,598],[781,649],[800,727],[795,786],[756,839],[650,854],[598,847]],[[337,500],[287,637],[253,769],[275,853],[409,861],[524,857],[669,862],[696,777],[651,621],[594,501]])
 await pen(11,[[186,308],[176,86],[334,190],[409,171],[508,169],[584,189],[745,75],[721,300],[754,384],[745,449],[689,506],[576,544],[467,556],[350,550],[244,521],[177,477],[155,406],[162,358],[186,308]],[[360,709],[366,830]],[[582,712],[574,834]],ellipse(374,851,65,33),ellipse(563,850,65,33))
 await pen(6,[[374,205],[407,279],[410,208]],[[447,193],[465,304],[483,191]],[[514,209],[510,282],[554,220]],[[294,643],[365,680],[287,664]],[[651,655],[578,690],[664,682]])
 await pen(8,[[214,164],[220,269],[292,222],[214,164]],[[697,159],[632,219],[690,258],[697,159]],ellipse(286,431,28,13),ellipse(636,431,28,13))
 await pen(0,ellipse(344,353,23,35),ellipse(575,353,23,35),[[338,330],[350,369],[351,327],[337,369]],[[572,324],[577,375],[580,328],[570,369]],[[438,392],[480,392],[460,410],[438,392]],[[460,410],[460,429],[432,449],[418,451],[391,431]],[[460,429],[483,445],[506,446],[527,427]],[[218,399],[82,377]],[[226,424],[71,443]],[[688,401],[842,377]],[[694,426],[855,453]])
 await pen(4,[[351,552],[447,584],[556,552],[557,619],[463,591],[354,617],[351,552]],ellipse(454,594,26,21))
 await pen(2,ellipse(455,650,42,38),[[427,652],[487,652]])
 await pen(1,[[810,204],[841,171],[870,185],[881,217],[911,177],[944,195],[947,231],[889,299],[810,204]])
 await p.mouse.move(7,77)
})()
await wait(420);await snap();await drawing;await snap();await wait(1200);await snap()
save('.tmp/motion-tp.json',JSON.stringify(frames))
console.log((await p.innerText('body')).slice(-180))
let g=games.find(x=>x.id==='tp');g.candidates='.tmp/motion-tp/';register(g,'画猫候选')
}catch(e){console.log(e)}finally{await b.close();process.exit()}