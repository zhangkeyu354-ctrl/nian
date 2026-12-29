import {ART,TpBot} from '../art.ts'
export default {
 frames:144,probe:true,key:132,delay:100,
 async live(c){
 const {p,take,sockets,wait}=c,t=await take.setup('tp')
 sockets.push(...t.sockets)
 await p.addInitScript(({code,token})=>localStorage.setItem('party:'+code,token),{code:t.code,token:t.token})
 await p.goto(c.base+'/?party='+t.code)
 await p.getByText('我看懂了',{exact:true}).first().click({timeout:4000}).catch(()=>{})
 const arr=[]
 for(let [i,s] of sockets.entries()){
  let {code,token}=t.seats[i],a=new TpBot(s,'',code,i);arr.push(a);a.token=token
  s.on('dp:update',v=>a.take(v));a.take((await a.req('dp:join',{code,token})).snapshot)
 }
 const act=async(type,o)=>{for(let a of arr)await a.act({type,...o});await wait(300)}
 await p.getByText('自由出题',{exact:true}).first().click({timeout:1200}).catch(()=>{})
 await wait(250);if(!arr[0].s.view)await arr[0].act({type:'START'})
 await wait(300);await act('THEME_VOTE',{theme:6})
 await wait(4600);if(arr[0].s.view.phase==='PROMPT')await act('TEXT',{text:'一只小猫'})
 let box=await p.locator('.tp-pad').boundingBox()
 const points=ART[0].flatMap(s=>s.p.map(([x,y],i)=>[box.x+x/1024*box.width,box.y+y/1024*box.height,i===0,i===s.p.length-1]))
 c.points=points
 },
 async frame({p,points},i){
 for(const [x,y,first,end] of points.slice(Math.floor(points.length*i/137),Math.floor(points.length*(i+1)/137))){
  await p.mouse.move(x,y)
  if(first)await p.mouse.down()
  if(end)await p.mouse.up()
 }
 }
}
